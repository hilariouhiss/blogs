---
type: concept
domain: MCU 基础
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [MCU, 内存映射, 外设寄存器, 总线]
source: ARMv7-M Architecture Reference Manual（内存映射、内存类型）；Cortex-M7 Technical Reference Manual（默认内存属性）；CMSIS-Core 头文件（寄存器定义方式）；S32K3xx Reference Manual（存储映射与外设章节）
---
# CPU 如何访问外设：总线、地址映射与外设寄存器

> [!summary] 一句话
> Cortex-M 用统一编址（内存映射 I/O，MMIO）：外设寄存器和内存共享同一个 4GB 地址空间，芯片厂把每个外设的寄存器块映射到固定地址，CPU 用普通的 load / store 指令、经片上互连和桥去读写。和内存的差别在于"读写有副作用、宽度与顺序有约束、不可缓存"，所以寄存器必须 volatile，而且要按手册访问。

## 为什么重要

- 看懂 CMSIS 头文件里的 `((LPSPI_Type *)LPSPI0_BASE)`，才知道 `LPSPI0->CR = x` 到底在写哪里。
- BusFault 的出错地址、DMA 能访问哪些寄存器、MPU 怎么配、链接脚本的地址从哪来，都建立在这一层。
- 外设"读不到值""写不进去"的问题，一半是地址错，另一半是时钟没开。

## 适用条件

- 内核：Cortex-M7；地址分区是 ARMv7-M 规定的，对 M3 / M4 同样适用
- 芯片：S32K3；具体外设地址以 `S32K3xx.h` 的 `xxx_BASE` 宏和 RM 为准
- 工具链：GCC（S32DS），CMSIS 头文件

## 1. 地址映射：4GB 空间的分区

### 架构规定的分区

ARMv7-M 把 2^32 的地址空间固定划成几块，所有 Cortex-M 都一样：

| 地址范围 | 名称 | 默认属性 | 用途 |
| --- | --- | --- | --- |
| `0x0000_0000`–`0x1FFF_FFFF` | Code | 可执行 | 代码、向量表（S32K3 把 ITCM 和 Flash 放在这里） |
| `0x2000_0000`–`0x3FFF_FFFF` | SRAM | 可执行 | 片内 RAM（S32K3：DTCM、SRAM） |
| `0x4000_0000`–`0x5FFF_FFFF` | Peripheral | Device，不可执行 | 片上外设 |
| `0x6000_0000`–`0x9FFF_FFFF` | External RAM | 可执行 | 外部存储器 |
| `0xA000_0000`–`0xDFFF_FFFF` | External Device | Device | 外部设备 |
| `0xE000_0000`–`0xE00F_FFFF` | PPB（私有外设总线） | Device | NVIC、SCB、SysTick、DWT、MPU |
| `0xE010_0000` 以上 | Device / 厂商自定义 | Device | 厂商扩展 |

两点值得记住：

- **PPB 区**里的 NVIC、SysTick、`SCB->VTOR` 是内核自己的寄存器，地址在所有 Cortex-M 上都一样（`0xE000_E100`、`0xE000_E010`、`0xE000_ED08`）。
- **Peripheral 区默认是 Device 内存**：不可缓存、不可重排、访问必须对齐。MPU 可以覆盖这些属性，具体以 Cortex-M7 TRM 的默认内存映射表为准。

### 芯片厂商的映射：从 BASE 宏到寄存器结构体

ARM 只规定大分区，每个外设在分区里的具体地址由芯片厂决定。CMSIS 头文件用三层宏把它变成 C 代码能用的东西：

```c
#define LPSPI0_BASE      (某个固定地址)        /* 1. 基地址：查器件头文件，不要凭记忆写 */
#define LPSPI0            ((LPSPI_Type *)LPSPI0_BASE)   /* 2. 强转成结构体指针 */

typedef struct {                                /* 3. 结构体布局 = RM 里的寄存器偏移 */
    __IO uint32_t CR;
    __IO uint32_t SR;
    __I  uint32_t RSR;
    __IO uint32_t TCR;
    /* ... */
} LPSPI_Type;
```

- `__IO`、`__I`、`__O` 展开后都带 volatile，`__I` 再加 const。
- 结构体里保留的地址用 `uint8_t RESERVED_x[N]` 填充，保证偏移和 RM 一致。
- 所以 `LPSPI0->CR |= 1;` 展开就是"对 `LPSPI0_BASE` 做一次读改写"。

S32K3 的外设分散在多个桥（AIPS）上，基址落在 `0x4000_0000` 起始的 Peripheral 区内的好几段里。找一个外设的地址，最快的办法是在器件头文件里搜 `#define.*_BASE`。

## 2. 一次寄存器读写在汇编层长什么样

```c
LPSPI0->CR = LPSPI0->CR | 1u;
```

```asm
    ldr  r0, =LPSPI0          ; 基地址（链接期常量）从文字池加载
    ldr  r1, [r0]             ; 读 CR
    orr  r1, r1, #1
    str  r1, [r0]             ; 写回 CR
```

和访问 RAM 的指令完全相同，区别只在地址落在哪个区。这条指令的路径是：

```
Cortex-M7 ──AXI──► 片上互连（总线矩阵）──► AIPS 桥 ──► 外设寄存器块
```

- 每过一级就有延迟，所以访问外设比访问 TCM 慢得多（相差一个数量级是常态）。
- **外设时钟门控没开时访问寄存器**，可能得到 BusFault，也可能读回 0 或访问被忽略。S32K3 通过 PCC（外设时钟控制）给每个外设开时钟，这是"读寄存器全是 0"的头号原因。
- 访问宽度由指令决定：`LDRB` / `LDRH` / `LDR` 对应字节 / 半字 / 字。有的寄存器只支持 32 位访问，用字节写可能无效，以 RM 的寄存器说明为准。

## 3. 从 CPU 视角看，外设和内存的异同

| | 内存 | 外设寄存器 |
| --- | --- | --- |
| 访问方式 | load / store | load / store（相同） |
| 读 | 无副作用 | 可能有：读清、FIFO 弹出 |
| 写 | 幂等 | 可能不幂等：写 1 清零、写触发 |
| 访问宽度 | 任意（未对齐也可配置支持） | 必须按手册规定的宽度 |
| 缓存 | 可缓存 | 不可缓存（Device） |
| 对齐 | 可配置是否陷阱 | 必须对齐，未对齐一定出错 |
| 其它主设备能否访问 | 能 | 通常能（DMA 可以直接写 UART 数据寄存器） |

"读有副作用"和"写不幂等"这两条，就是寄存器必须 volatile 的根源，也是调试时不能随手 `print` 整个外设结构体的原因。

## 4. 为什么外设寄存器必须用 volatile

没有 volatile 时，编译器会把寄存器当普通变量优化掉（机制见 [[volatile 的作用与边界：为什么解决不了缓存一致性]]第 1 节）。三个典型场景：

```c
/* 场景 1：轮询状态位 */
while ((LPUART0->STAT & LPUART_STAT_TDRE_MASK) == 0u) { }
/* 没有 volatile：条件只算一次，之后死循环 */

/* 场景 2：连发两个字节 */
LPUART0->DATA = 0xAA;
LPUART0->DATA = 0x55;
/* 没有 volatile：第一句被删，只发出 0x55 */

/* 场景 3：读数据寄存器 */
a = LPUART0->DATA;
b = LPUART0->DATA;
/* 没有 volatile：第二次读消失，a == b */
```

volatile 解决不了的一个寄存器陷阱——**"写 1 清零"（W1C）寄存器**：

```c
LPSPI0->SR |= LPSPI_SR_TDF_MASK;     /* 错：读改写会把其它已置位的标志也写回去，全部清掉 */
LPSPI0->SR = LPSPI_SR_TDF_MASK;      /* 对：只写要清的那一位 */
```

CMSIS 驱动里到处是 `~` 和 `=` 的组合而不是 `|=`，原因就在这里。

## 5. 位带：Cortex-M3/M4 的技巧，M7 上没有

位带（bit-band）把一个地址区（SRAM 低 1MB、外设低 1MB）里的每一个 bit 映射到"别名区"的一个字，对别名地址写 1 / 0 就等于原地址的某一位置 1 / 清 0：

```
别名地址 = 别名区基址 + 字节偏移 × 32 + 位号 × 4
SRAM   别名区：0x2200_0000
外设   别名区：0x4200_0000
```

它解决的问题是：**用一条普通 store 原子地改一个 bit**，不需要"读—改—写三步 + 关中断"。

**Cortex-M7 移除了位带**，S32K3 上不能用。查旧代码（Kinetis、STM32 F1/F4 时代）里的位带宏时要留意。M7 上的替代：

| 替代 | 说明 |
| --- | --- |
| 外设自带的 set / clear 寄存器 | 部分外设提供置位 / 清零寄存器，看 RM |
| `LDREX` / `STREX` | 独占访问，配合 `DMB` |
| 临界区 | `__disable_irq()` 或 `taskENTER_CRITICAL()` |

## 6. MMIO 与端口 I/O

| | 内存映射 I/O（Cortex-M） | 端口 I/O（x86 等） |
| --- | --- | --- |
| 地址空间 | 与内存共用 | 独立 |
| 访问指令 | 普通 load / store | 专用 `in` / `out` |
| C 语言支持 | 直接用指针 | 需要编译器扩展或内联汇编 |
| DMA 能否访问外设 | 能 | 需要特殊机制 |
| 风险 | 野指针可能正好打到外设区 | 不会误伤外设 |

Cortex-M 选 MMIO 的代价就是最后一行：一个算错的指针写到 `0x4xxx_xxxx`，轻则改了外设配置，重则 BusFault。

## 常见坑

- **访问时钟未使能的外设**：BusFault，或读回 0。先查 PCC 的时钟门控位。
- **未对齐访问 Device 内存**：必定出错，和 `UNALIGN_TRP` 的设置无关。
- **W1C 寄存器用 `|=`**：误清其它标志。
- **调试器实时观察外设结构体**：Expressions 窗口轮询读寄存器，FIFO 和读清型寄存器的数据被偷走。
- **把偏移当基址**：`#define REG (*(uint32_t *)0x10)` 少写了基址，直接 HardFault。
- **`memcpy` 访问寄存器**：非 volatile 访问，且逐字节拷贝的宽度可能不被外设支持。
- **在 Cortex-M7 上沿用位带代码**：编译能过，行为不对。
- **Cache 的误判**：外设区本身不可缓存，没有一致性问题；有问题的是 SRAM 里的 DMA 缓冲区（Normal 内存、可缓存）。

## 如何验证

- **BusFault 地址**：在 BusFault / HardFault 处理函数里读 `SCB->CFSR` 和 `SCB->BFAR`。`BFARVALID` 为 1 时 `BFAR` 就是出错的地址（不精确错误除外）。方法见 [[如何用 GDB 分析 Cortex-M 的 HardFault：栈帧、CFSR 与出错地址]]。
- **核对地址**：`arm-none-eabi-nm out.elf | grep LPSPI0`，或 GDB 的 `p/x LPSPI0`，和头文件、RM 对一遍。
- **确认时钟**：GDB 读对应 PCC 寄存器，或看该外设寄存器的值是否"全 0 且写不进"。
- **看真实访存**：`objdump -d -S` 反汇编，确认对寄存器的访问宽度、次数和源代码一致。

## 与已有知识的联系

- 相关：[[volatile 的作用与边界：为什么解决不了缓存一致性]]——寄存器为什么要 volatile、volatile 为什么不够
- 相关：[[片上总线如何工作：AHB、APB、AXI 与等待周期从哪来]]——访存指令从内核到外设经过什么
- 相关：[[分散加载与链接文件]]——Flash / RAM 的地址来自链接脚本，必须和这里讲的分区一致
- 相关：[[S32K3 上电启动流程：从 SBAF 与 IVT 到 main]]——VTOR 本身就是 PPB 区里的一个寄存器
- 区别：本篇讲"地址怎么对应到寄存器"；[[时钟树怎么读：时钟源、PLL、分频与外设功能时钟]]讲"寄存器有了地址之后，为什么还要有时钟才能工作"。

## 还没搞懂的问题

- [ ] 我们用的型号上，每个用到的外设各在哪个桥、哪个基址？PCC 时钟在 RTD 工程里是谁开的？
- [ ] 工程的 MPU 配置有没有改过外设区的默认属性？
- [ ] 有没有沿用自 Kinetis / M4 工程的位带代码？

## 参考

- ARMv7-M Architecture Reference Manual：Memory Model、默认内存映射与属性
- Cortex-M7 Technical Reference Manual：接口与默认内存属性
- CMSIS-Core 文档：寄存器定义约定（`__IO` / `__I` / `__O`）
- S32K3xx Reference Manual：存储映射、各外设章节
- 器件头文件 `S32K3xx.h` 中的 `xxx_BASE` 宏
