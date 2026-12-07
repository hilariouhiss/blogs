---
type: concept
domain: 存储与升级
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [Bootloader, 启动流程, VTOR, Cortex-M]
source: ARMv7-M Architecture Reference Manual（VTOR、异常进入、CONTROL）；CMSIS-Core 文档（__set_MSP、NVIC 与 SCB 寄存器）；S32K3xx Reference Manual（Boot、IVT、复位章节）；NXP 的 S32K3 Bootloader 示例工程
---
# Bootloader 如何跳转到 APP

> [!summary] 一句话
> Bootloader 跳 APP，是在软件里模拟一次"复位后的交接"：关中断并清掉所有挂起的中断 → 停掉用过的外设 → 切回 MSP → 把 MSP 设成 APP 向量表第 0 项、VTOR 指向 APP 向量表 → 跳到第 1 项（`Reset_Handler`），剩下的 `.data` / `.bss` 初始化由 APP 自己的启动代码完成。软跳转和真复位的差别在于：真复位时硬件顺手把所有寄存器恢复成默认值，软跳转得自己清。

## 为什么重要

- "APP 单独烧录能跑，经 Bootloader 跳转就 HardFault 或偶发死机"是 Bootloader 最常见的问题，原因几乎都是下面清单里的某一项漏了或顺序错了。
- Bootloader → APP → OTA 的信任链，每一环的交接都是这个动作。
- 它是理解"上电启动"的镜子：对照着看，就知道硬件在复位时替你做了哪几件事。

## 适用条件

- 内核：Cortex-M3 / M4 / M7；S32K3 有 SBAF / HSE 的特殊性，在第 5 节单独说
- 工具链：GCC（S32DS），CMSIS 内联函数
- 地址：APP 向量表地址以链接脚本和 map 为准，文中数值只是示例

## 1. 跳转前的清单

| 步骤 | 不做的后果 |
| --- | --- |
| 关全局中断 | 跳转途中进来一个中断，处理函数用的是 Bootloader 的栈和向量表 |
| 清掉所有已挂起、已使能的中断 | **最隐蔽的一个**：APP 还没初始化，旧中断一触发就跳进 APP 向量表里错位的处理函数 |
| 关 SysTick，清 PendSV / SysTick 挂起位 | APP 一启动就进 Bootloader 的 SysTick 处理函数 |
| 停掉并复位 Bootloader 用过的外设 | UART 还在发、DMA 还在搬、CAN 控制器还在总线上，APP 初始化时状态不对 |
| 时钟恢复默认，或和 APP 约定由谁恢复 | APP 的时钟初始化假设从复位态开始，可能卡在等 PLL 锁定 |
| 关 Cache（开过的话），脏数据先写回 | APP 对 Cache 的假设不一致；共享数据没真正落到 RAM |
| 切回 MSP、CONTROL 清零 | Bootloader 跑着 RTOS 时线程模式用的是 PSP，APP 拿不到正确的栈 |
| 解除 MPU 配置（配过的话） | APP 一访问内存就被拒 |
| 喂看门狗，或和 APP 约定接管时间 | APP 初始化期间看门狗超时，被复位回 Bootloader |
| 等串口发送完再跳 | 日志被截断，误以为没跳过去 |
| 设 VTOR | `Reset_Handler` 到 APP 自己设 VTOR 之间，来一个中断就跑飞 |
| 设 MSP，再跳转 | APP 的栈指针还指向 Bootloader 的栈 |

顺序原则：**先用 Bootloader 的栈把清理做完，最后两步才是换栈和跳转。**

## 2. 跳转代码怎么写

```c
typedef void ( *pFunction )( void );

#define APP_VECTOR_TABLE   0x00420000u   /* 以链接脚本和 map 为准 */
#define RAM_BASE           0x20000000u
#define RAM_END            0x20480000u

static void JumpToApp( uint32_t vectorTable )
{
    uint32_t sp = *( volatile uint32_t * )( vectorTable + 0u );
    uint32_t pc = *( volatile uint32_t * )( vectorTable + 4u );
    uint32_t i;

    /* 1. 合法性检查：栈顶在 RAM 里且 8 字节对齐，入口是 Thumb 地址 */
    if ( ( sp & 7u ) != 0u )                              { return; }
    if ( ( sp < RAM_BASE ) || ( sp > RAM_END ) )          { return; }
    if ( ( pc & 1u ) == 0u )                              { return; }

    /* 2. 关中断，清掉所有已使能和已挂起的中断 */
    __disable_irq();
    for ( i = 0u; i < 8u; i++ ) {
        NVIC->ICER[ i ] = 0xFFFFFFFFu;
        NVIC->ICPR[ i ] = 0xFFFFFFFFu;
    }
    SCB->ICSR = SCB_ICSR_PENDSTCLR_Msk | SCB_ICSR_PENDSVCLR_Msk;

    /* 3. 停 SysTick，复位外设，恢复时钟，关 Cache，解除 MPU，切回 MSP */
    SysTick->CTRL = 0u;
    SysTick->VAL   = 0u;
    /* ... 这一段因工程而异 ... */

    /* 4. VTOR 指向 APP 的向量表 */
    SCB->VTOR = vectorTable;

    /* 5. 换栈并跳转 */
    CallWithNewStack( sp, pc );     /* 见下 */
}
```

关键在最后一步。**`__set_MSP()` 之后不能有任何使用栈的操作**——C 函数调用的序言会压栈，局部变量可能在那一刻被溢出到栈上，而新栈此刻还是"APP 的栈"。最稳的是用不生成序言的裸函数：

```c
__attribute__( ( naked ) ) static void CallWithNewStack( uint32_t sp, uint32_t pc )
{
    __asm volatile (
        "msr  msp, %0    \n"     /* 参数在 r0、r1：先换栈 */
        "dsb              \n"
        "isb              \n"
        "bx   %1          \n"     /* 再跳到 Reset_Handler */
        : : "r" ( sp ), "r" ( pc ) );
}
```

几个细节：

- 向量表第 0 项是初始 MSP，第 1 项是 `Reset_Handler`，bit 0 为 1 表示 Thumb。跳转前检查这一位，否则是 INVSTATE（UsageFault）。
- `__DSB()` + `__ISB()` 保证对 VTOR 和 MSP 的写入立即生效，并清空流水线。
- VTOR 要按向量表大小做 2 的幂对齐（常见按 `0x1000`，见 [[S32K3 上电启动流程：从 SBAF 与 IVT 到 main]]第 2 节）。
- 如果 Bootloader 运行在非特权模式或 PSP 下，要先回到特权模式并用一块有效的 MSP 栈把清理做完，才能做最后的换栈。

## 3. APP 端需要配合什么

| 项目 | 要做的事 |
| --- | --- |
| 链接地址 | APP 的向量表和代码起始地址等于 Bootloader 约定的地址，向量表对齐；见 [[分散加载与链接文件]] |
| 启动代码 | APP 的启动代码照常拷 `.data`、清 `.bss`、设 VTOR。Bootloader 也设 VTOR，是为了覆盖 `Reset_Handler` 之前那个时间窗 |
| MSP | 有些启动文件第一句就自己加载 MSP（`ldr r0, =__StackTop; msr msp, r0`），有些不加载。不要依赖这一点，两边都设 |
| 时钟 | 要么 Bootloader 恢复默认，要么 APP 的时钟驱动能处理任意初始状态。RTD 的驱动通常假设复位态，要实测 |
| 交接数据 | 需要传递启动原因、升级结果时，用固定地址的共享结构（单独的 noinit 段，两个镜像都映射到同一地址）。Bootloader 写完要 clean D-Cache，或把它放 non-cacheable 区 |
| 看门狗 | S32K3 的 SWT 可能被 SBAF 按 BootConfig 使能。两边都要明确谁来喂、喂多久 |
| 双核 | 从核由谁启动、何时释放，两边要约定 |

验证时钟问题的一个简单办法：同一个 APP，冷启动直接运行、经 Bootloader 跳转运行，各读一次内核时钟和串口波特率，两者不一致就是 Bootloader 没清理干净。

## 4. 校验失败、跳转失败怎么办

### 跳转之前

| 检查 | 不通过时 |
| --- | --- |
| 栈顶合法、入口是 Thumb 地址 | 判定镜像无效 |
| 镜像头：长度不超过槽位、加载地址匹配 | 判定镜像无效 |
| 完整性：哈希 / CRC | 判定镜像损坏 |
| 真实性：签名（安全启动或 Bootloader 自验） | 判定镜像未授权 |
| 版本策略：不低于允许的最低版本 | 判定为降级攻击 |

任何一项不过，都**停在 Bootloader**：进恢复模式（等 UART / CAN / USB 重传）、点灯或闪烁指示、把错误码记到非易失存储。绝不能"校验不过也试着跳一下"。

### 跳转之后

APP 启动即跑飞，Bootloader 是救不了的——CPU 已经不在它手里。唯一的办法是让硬件把它拉回来：

1. Bootloader 跳转前，把"试启动计数"加一并持久化。
2. APP 正常跑起来、自检通过后，清除试启动状态（确认）。
3. 如果 APP 跑飞导致看门狗或 HardFault 复位，Bootloader 重新拿到控制权，看到"计数超限且未确认"，就回滚到另一个分区。

完整流程见 [[OTA 总体流程与断电处理]] 和 [[AB 分区、回滚与掉电安全]]。要区分"复位是谁引起的"，读复位原因寄存器，见 [[电源与复位如何工作：BOR、低功耗模式与复位原因]]。

## 5. 和上电启动流程是什么关系

真复位时硬件做了什么，软跳转就要手工做什么：

| | 真复位 | 软复位后由 Bootloader 跳转 | Bootloader 直接软跳转 |
| --- | --- | --- | --- |
| 谁加载 MSP | 硬件，从向量表第 0 项 | Bootloader | Bootloader |
| 谁设 VTOR | APP 的启动代码 | Bootloader + APP 启动代码 | 同左 |
| 中断、外设、时钟、Cache | 全部复位态 | 复位态（但 Bootloader 重新初始化后又有了状态，仍要清） | Bootloader 自己清 |
| SBAF / HSE 参与 | 是 | 是 | 否 |
| 耗时 | 最长 | 较长 | 最短 |

S32K3 的特殊性：SBAF 总是启动**最低地址 Flash 块里的第一个有效 IVT**，通常就是 Bootloader。所以"Bootloader 写个标志再软复位"并不能让芯片直接起 APP——复位后还是先跑 Bootloader，由它读标志决定跳哪里。软复位能代替的是"复位外设、时钟、Cache"这一大块清理；代替不了"关中断、设 MSP、设 VTOR、跳转"，因为 Bootloader 自己又跑了一遍。

想让**硬件**直接启动另一个镜像，靠的是 HSE 的 AB Swap（交换 Flash 地址映射），或者把 APP 也做成一个可以被 SBAF 选中的 IVT。见 [[AB 分区、回滚与掉电安全]] 和 [[S32K3 上电启动流程：从 SBAF 与 IVT 到 main]]。

## 常见坑

- **没关中断、没清挂起位**：APP 启动阶段偶发 HardFault，复现概率取决于中断频率。
- **设置 MSP 之后还调了 C 函数**（比如想打个日志）：栈已经换了，写坏的是 APP 的栈顶。
- **把 `*(base + 4)` 当地址直接 `bx`**：忘了 Thumb 位，或者读了错误偏移。
- **Bootloader 跑着 RTOS**：CONTROL 还是 PSP 模式，APP 的线程模式跟着用 PSP，而 PSP 指向 Bootloader 的任务栈。
- **VTOR 没对齐**：写进去不报错，中断一来就错位。
- **Bootloader 改过 Flash 等待周期或时钟**：APP 的时序假设全错，最常见的是串口波特率漂移。
- **Bootloader 开了 D-Cache**：共享数据只写到 Cache 没落到 RAM；或 APP 启动时 invalidate 把它丢了。见 [[volatile 的作用与边界：为什么解决不了缓存一致性]]。
- **看门狗没交接**：跳转后 APP 初始化太久，被复位回 Bootloader，无限循环。
- **调试器在 APP 的 `Reset_Handler` 下的断点不命中**：软跳转不是复位，调试器的"复位后暂停"不会触发，要在跳转函数里下断点。

## 如何验证

- 跳转前打印四个值：`sp`、`pc`、`SCB->VTOR`、`SCB->ICSR`。
- 在 APP 的 `Reset_Handler` 第一条指令打断点，读 `SP`、`VTOR`、`PRIMASK`、`CONTROL`、`0xE000_ED04`（ICSR，看有没有残留的挂起位），确认 VECTACTIVE 为 0（Thread 模式）。
- **对比法**：同一个 APP，"直接烧录后复位运行"和"经 Bootloader 跳转运行"，各在 `Reset_Handler` 入口导出一份系统寄存器和外设寄存器快照，差异就是 Bootloader 需要还原的。方法见 [[如何用 GDB 分析 Cortex-M 的 HardFault：栈帧、CFSR 与出错地址]]。
- 压力测试：反复上下电上千次、跨温度，确认没有偶发失败。

## 与已有知识的联系

- 相关：[[S32K3 上电启动流程：从 SBAF 与 IVT 到 main]]——真复位时硬件做的事，本篇是它的软件版本
- 相关：[[AB 分区、回滚与掉电安全]]——决定"跳哪个分区"
- 相关：[[分散加载与链接文件]]——APP 的链接地址必须等于跳转目标
- 相关：[[OTA 总体流程与断电处理]]——跳转在整个升级流程里的位置
- 相关：[[FreeRTOS 任务切换：PendSV 与现场出入栈]]——如果 Bootloader 用了 RTOS，为什么要先切回 MSP
- 区别：启动流程是"硬件和芯片固件把 CPU 交给 APP"；本篇是"上一段软件把 CPU 交给下一段软件"，责任全在软件。

## 还没搞懂的问题

- [ ] 我们的 Bootloader 是裸机还是 RTOS？用到了哪些外设、有没有开 Cache？
- [ ] APP 和 Bootloader 之间要传什么数据？放在哪个地址？
- [ ] RTD 的 `startup_cm7.s` 第一句会不会自己加载 MSP？
- [ ] 时钟是 Bootloader 恢复默认，还是 APP 的时钟驱动自己处理非复位态？

## 参考

- ARMv7-M Architecture Reference Manual：VTOR、Exception Entry、CONTROL
- CMSIS-Core 文档：`__set_MSP`、`__set_CONTROL`、`SCB->VTOR`、`SCB->ICSR`、`NVIC->ICPR` / `ICER`
- S32K3xx Reference Manual：Boot、IVT、复位章节
- NXP 的 S32K3 Bootloader 与 HSE 示例工程
