---
type: concept
domain: 工具链与调试
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [工具链, GDB, HardFault, 调试, 故障分析]
source: ARMv7-M Architecture Reference Manual（故障状态寄存器 CFSR / HFSR / BFAR / MMFAR、异常进入）；Cortex-M7 Devices Generic User Guide（系统控制块寄存器）；GNU GDB 手册；SEGGER Wiki（J-Link 命令与 RTT）；CMSIS-Core 文档
---
# 如何用 GDB 分析 Cortex-M 的 HardFault：栈帧、CFSR 与出错地址

> [!summary] 一句话
> HardFault 发生时，硬件已经把 8 个寄存器压到了出事现场的栈上，其中第 6 个就是出错的 PC、第 7 个是 xPSR；再读 `SCB->CFSR` 就知道是哪一类错误（取指、访存、未定义指令、非法状态、除零……），读 `SCB->BFAR` 就是出错的地址。分析流程固定为三步：找栈帧 → 读状态寄存器 → 把 PC 对回源码。

## 为什么重要

- HardFault 是 Cortex-M 上最常见的"死机"，没有这套路数只能盯着一个死循环发呆。
- 偶发 faults 没有调试器在场时，得靠固件自己把现场记下来，重启后再分析。
- 调试器本身也会制造问题：实时观察寄存器、断点数超限、Cache 导致的内存视图不一致。

## 适用条件

- Cortex-M3 / M4 / M7；寄存器地址由 ARMv7-M 规定，所有 Cortex-M 一样
- GDB 配 J-Link（GDB Server）、OpenOCD 或 S32DS 的调试配置
- 前置阅读：[[FreeRTOS 任务切换：PendSV 与现场出入栈]]（异常进入时的硬件压栈）

## 1. 连接与基本命令

| 目的 | 做法 |
| --- | --- |
| 连接 | 先启动调试探针的服务程序（如 J-Link GDB Server），再在 GDB 里 `target remote :2331`；S32DS 里直接建 Debug Configuration |
| 烧录 | `load` |
| 复位并停在入口 | `monitor reset` 后 `b Reset_Handler`、`c` |
| 暂停运行中的目标 | `Ctrl-C`（或 IDE 的暂停按钮） |
| 断点 | `b main`、`b app.c:120`、`b *0x00401234`、`b func if x > 10`（条件断点） |
| 数据断点 | `watch g_flag`（变量被改时停）、`rwatch`（被读时停） |
| 看数据 | `p/x var`、`p *(uint32_t *)0x40020000`、`x/16wx 0x20400000`（16 个字，十六进制） |
| 看寄存器 | `info registers`、`p/x $sp`、`p/x $lr`、`p/x $psp` |
| 反查地址 | `info symbol 0x00401234`、`x/8i $pc - 8`（出错指令附近） |
| 地址转行号 | 命令行 `arm-none-eabi-addr2line -e x.elf 0x00401234` |
| 修改后继续 | `set var x = 0`、`set $pc = ...`、`return`、`finish` |
| 批量操作 | 断点命令 `commands … end`，或写进 `.gdbinit` |
| 调试器侧命令 | `monitor` 开头，如 `monitor reset`、`monitor halt`、`monitor reg` |

两个每次都该设的选项：`set print pretty on`、`set pagination off`。

## 2. 找栈帧：出事的 PC 在哪

任何异常进入时，硬件把 8 个寄存器压到**当时用的栈**上：用了 PSP 就压 PSP，用了 MSP 就压 MSP（FreeRTOS 的任务用 PSP）。顺序固定：

```
frame[0]  R0
frame[1]  R1
frame[2]  R2
frame[3]  R3
frame[4]  R12
frame[5]  LR    （返回地址）
frame[6]  PC    ← 出错的那条指令
frame[7]  xPSR
```

在调试器里手动找：

1. 暂停在 `HardFault_Handler`。
2. 看 `LR`：它是 EXC_RETURN，bit 2 为 1 表示现场在 PSP，为 0 表示在 MSP。
3. 读对应的栈指针（`$psp` 或 `$msp`），往高地址数第 6、7 个字就是 PC 和 xPSR。
4. `info symbol <PC>`、`x/8i <PC> - 8`、`addr2line`。

## 3. 读故障状态寄存器：CFSR

| 寄存器 | 地址 | 内容 |
| --- | --- | --- |
| `SCB->CFSR` | `0xE000_ED28` | 三个状态字节的合体：低 8 位 MemManage、中 8 位 BusFault、高 16 位 UsageFault |
| `SCB->HFSR` | `0xE000_ED2C` | bit 30 FORCED（其它 fault 被升级成了 HardFault）、bit 1 VECTTBL（取向量失败） |
| `SCB->MMFAR` | `0xE000_ED34` | MemManage 的出错地址 |
| `SCB->BFAR` | `0xE000_ED38` | BusFault 的出错地址（`BFARVALID` 置位时才有效） |
| `SCB->SHCSR` | `0xE000_ED24` | 各 fault 处理函数的使能位和激活状态 |

GDB 里直接读：

```gdb
p/x *(uint32_t *)0xE000ED28      # CFSR
p/x *(uint32_t *)0xE000ED2C      # HFSR
p/x *(uint32_t *)0xE000ED38      # BFAR
```

## 4. 从现象到原因：一张判断表

| CFSR 的位 | 含义 | 常见原因 | 下一步 |
| --- | --- | --- | --- |
| IBUSERR | 取指时总线错误 | PC 跳到了没有代码的地方（没拷过去的 RAM、没烧录的 Flash） | 看 PC 是否落在有效的代码区 |
| PRECISERR | 精确的数据总线错误 | 访问了不存在的地址、**时钟没开的外设**、未对齐的 Device 访问 | 看 BFAR，和内存映射对照 |
| IMPRECISERR | 不精确的数据总线错误 | 写操作出错，出错指令比停下的位置早几条 | 见第 5 节 |
| UNSTKERR / STKERR | 异常返回或进入时压栈出错 | **栈溢出**、栈指针非法 | 看 MSP / PSP 的值是否还在栈的范围内 |
| UNDEFINSTR | 未定义指令 | PC 跳到垃圾上：函数指针错、栈被踩、向量表项错 | 看 PC 和 LR |
| INVSTATE | 非法的状态：Thumb 位不对 | 函数指针 bit 0 为 0；初始 xPSR 错；`bx` 到了偶地址 | 看 PC 的 bit 0、LR 的值 |
| INVCOP | 非法协处理器访问 | **FPU 没使能就执行了浮点指令**（中断里用了浮点、惰性压栈相关） | 读 `SCB->CPACR`，看 ISR 是否用了 `float` |
| UNALIGNED | 非对齐访问（开了陷阱时） | 把字节缓冲区强转成 `uint32_t *` 来访问 | 看出错指令的操作数地址 |
| DIVBYZERO | 整数除零（开了陷阱时） | 除数为 0 且没有检查 | 看出错指令的寄存器 |
| IACCVIOL / DACCVIOL | MPU 拒绝了访问 | MPU 配置和访问区域不符 | 看 MMFAR |
| HFSR: VECTTBL | 取向量表失败 | `SCB->VTOR` 指向了无效的表或没对齐 | 读 VTOR |
| HFSR: FORCED | 上述 fault 被升级为 HardFault | 对应的 fault 处理函数没使能，或优先级不高于当前异常 | 见第 6 节，把各类 fault 分开 |

几条经验：

- **PC 等于 `0x00000000` 或落在弱符号的默认处理函数里**：调了空的函数指针，或者进了一个没实现的中断（向量表里指向默认的死循环）。
- **LR 看起来像 `0xFFFFFFF9` / `0xFFFFFFFD`**：说明是在中断处理过程中出的错。
- **PC 在 Flash 的擦除态区域（全是 `0xFF`）**：跳转地址算错，见 [[Bootloader 如何跳转到 APP]]。
- **UNSTKERR 加上 PSP 不在任务栈范围内**：任务栈溢出，见 [[FreeRTOS 内存管理：heap4、内存池与队列内存]]。

## 5. 不精确的总线错误怎么定位

Cortex-M 的写操作经过写缓冲，出错时真正出错的指令已经执行过去了，停下来的 PC 通常是错的。两种办法：

- **二分加屏障**：在怀疑的代码段里每隔几句插一个 `__DSB()`，屏障会把写缓冲排空，错误就落在正确的位置附近。缩小范围直到找到那一句。
- **看 BFAR 没用**（不精确错误时 `BFARVALID` 不置位），只能靠上面的办法。

## 6. 把分析固化成代码：Fault 处理函数

量产固件不能依赖调试器。处理函数要把现场存进 noinit RAM，复位后再上报：

```c
/* 用裸函数取到栈帧指针，再进 C 函数 */
__attribute__( ( naked ) ) void HardFault_Handler( void )
{
    __asm volatile (
        "tst   lr, #4        \n"     /* EXC_RETURN bit 2：为 0 表示用的是 MSP */
        "ite   eq            \n"
        "mrseq r0, msp       \n"     /* r0 = 栈帧指针 */
        "mrsne r0, psp       \n"
        "mov   r1, lr        \n"     /* r1 = EXC_RETURN */
        "b     HardFault_C   \n"
    );
}

void HardFault_C( uint32_t *frame, uint32_t excReturn )
{
    g_fault.r0  = frame[ 0 ];  g_fault.r1  = frame[ 1 ];
    g_fault.r2  = frame[ 2 ];  g_fault.r3  = frame[ 3 ];
    g_fault.r12 = frame[ 4 ];  g_fault.lr  = frame[ 5 ];
    g_fault.pc  = frame[ 6 ];  g_fault.xpsr = frame[ 7 ];
    g_fault.cfsr = SCB->CFSR;
    g_fault.hfsr = SCB->HFSR;
    g_fault.bfar = SCB->BFAR;
    g_fault.mmfar = SCB->MMFAR;
    g_fault.spUsed = ( excReturn & 0x4u ) ? __get_PSP() : __get_MSP();
    g_fault.magic = FAULT_MAGIC;         /* g_fault 放在 noinit 段 */
    NVIC_SystemReset();                  /* 重启，由启动代码检查 magic 并上报 */
}
```

三个要点：

- **把各类 fault 分开**：把 `SCB->SHCSR` 的 USGFAULTENA、BUSFAULTENA、MEMFAULTENA 置位，并给它们各自的处理函数设一个足够高的优先级。这样出错时直接进对应的处理函数，不会被升级成 HardFault 混在一起。
- **处理函数自己别再出错**：栈溢出导致的 fault，处理函数再用同一个栈会二次 fault，直接锁死。先切到一小块专用的栈再做事，或者把保存现场的汇编写得尽量不占栈。
- **现场放 noinit 段**，重启后读出来；用 magic 标记"这次复位之前出过 fault"，见 [[C 变量存放在哪里：text data bss 栈与堆]] 第 4 节。

## 7. S32K3 上的注意事项

| 事项 | 说明 |
| --- | --- |
| 调试连接 | SWD 两根线；上电后先跑 SBAF 再进应用，"复位后暂停"能否停在 `Reset_Handler` 取决于探针和配置 |
| 双核 | 两个 CM7 要分别连接、分别下断点，S32DS 的调试配置里选核 |
| 生命周期 | 开发期调试全开；量产件要求调试认证，或直接连不上。开发板留在开发期 |
| 低功耗 | 进入低功耗模式后调试器可能掉线；调试时先禁用低功耗 |
| 看门狗 | 调试暂停时看门狗仍在跑，会把目标复位。配置成调试时暂停，或调试时关闭 |
| 硬件断点数量有限 | Flash 里的程序只能用硬件断点，数量是个位数；更多的断点要往 Flash 里写断点指令 |
| **Cache 与内存视图** | 运行中通过调试器读内存，可能绕过 CPU 的 Cache 看到 RAM 里的旧值；暂停后经内核读到的才是 CPU 看到的 |
| 实时观察外设寄存器 | IDE 的表达式窗口会真的去读寄存器，读清型、FIFO 型寄存器的数据会被"偷走"，见 [[CPU 如何访问外设：总线、地址映射与外设寄存器]] |
| HSE 的保留区 | 调试器对这些区域的访问受限 |

## 常见坑

- **编译没带 `-g`**，或带了但被优化掉：变量显示 `<optimized out>`。关键变量临时加 `volatile`，或用 `-Og` 在调试期替代 `-O2`。
- **断点位置漂移**：优化之后一条语句对应多条指令或不对应任何指令，断点落在下一行。
- **在 HardFault 处理函数里 `printf`**：二次 fault。
- **误判为软件 bug**：供电不稳、时钟超频、Flash 等待周期不够也会随机 fault，要先排除硬件。
- **忽略了 FORCED 位**：只看 CFSR 低字节，忘了 UsageFault 在高 16 位。
- **把 IMPRECISERR 的 PC 当真**。
- **FreeRTOS 下看错了栈**：任务用 PSP，要去 PSP 找栈帧。

## 与已有知识的联系

- 相关：[[FreeRTOS 任务切换：PendSV 与现场出入栈]]——硬件压栈的 8 个寄存器从哪来
- 相关：[[FreeRTOS 内存管理：heap4、内存池与队列内存]]——栈溢出是 HardFault 的头号来源
- 相关：[[CPU 如何访问外设：总线、地址映射与外设寄存器]]——BFAR 指向了哪一类地址，决定了排查方向
- 相关：[[volatile 的作用与边界：为什么解决不了缓存一致性]]——调试器读内存与 Cache
- 相关：[[如何读 map 文件：确认内存占用并定位占用空间的大户]]——把地址对回符号
- 相关：[[电源与复位如何工作：BOR、低功耗模式与复位原因]]——fault 之后记录复位原因
- 相关：[[如何用逻辑分析仪抓偶发问题：采样率、协议解码与 GPIO 打点]]——调试器会干扰时序时改用 GPIO 打点
- 区别：GDB 看"CPU 停下来那一刻的内部状态"；逻辑分析仪看"外部引脚上的行为"；map 看"链接期的布局"。

## 还没搞懂的问题

- [ ] 工程里的 `HardFault_Handler` 现在是怎么写的？有没有保存现场？
- [ ] 调试时看门狗会冻结吗？
- [ ] 最近一次 HardFault 的 CFSR 值是多少？定位到了吗？

## 参考

- ARMv7-M Architecture Reference Manual：Fault status registers、Exception entry
- Cortex-M7 Devices Generic User Guide：System Control Block
- GNU GDB 手册
- CMSIS-Core 文档：`__get_MSP`、`__get_PSP`、`SCB` 寄存器定义
