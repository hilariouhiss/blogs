---
type: concept
domain: MCU 基础
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [MCU, C语言, 编译器优化, Cache, DMA]
source: C99 标准 6.7.3（volatile 限定符）；ARMv7-M Architecture Reference Manual（内存类型与屏障指令）；Cortex-M7 Technical Reference Manual（Cache）；CMSIS-Core 文档（Cache 维护函数）；GCC 文档（优化选项）
---
# volatile 的作用与边界：为什么解决不了缓存一致性

> [!summary] 一句话
> volatile 只约束**编译器**：对它的访问不许删、不许合并、不许缓存到寄存器，每次都要生成真实的访存指令。它不约束 CPU——挡不住读改写被打断、挡不住多字节数据被撕裂、更管不到 CPU 和内存之间的 Cache，所以不能当原子操作、内存屏障或缓存一致性的手段用。

## 为什么重要

- 中断、任务、DMA 共享数据出错时，很多人第一反应是加 volatile。有时"碰巧"好了，但真正的问题（竞态、重入、Cache 不一致）还在，只是被掩盖到更高优化等级或更换芯片后才暴露。
- S32K3 的 Cortex-M7 带 I-Cache / D-Cache，DMA 缓冲区的一致性是必答题，而 volatile 在这里完全帮不上忙。

## 适用条件

- 芯片：Cortex-M7（S32K3）；第 4 节的 Cache 内容只适用于带 Cache 的内核（M7、以及开了 Cache 的场景）
- 工具链：GCC（S32DS），以 `-O2` / `-Os` 为观察对象；`-O0` 下很多问题看不出来
- 标准：C99；C11 的 `_Atomic` 和 `<stdatomic.h>` 是另一套工具，本篇只在第 3 节提及

## 1. 没有 volatile 时，编译器会做什么

编译器的默认假设是：**内存里的值只会因为当前代码的写入而改变**。在这个假设下，它做了四种"优化"，对普通变量是正确的，对外设寄存器和共享变量是灾难：

| 优化 | 例子 | 后果 |
| --- | --- | --- |
| 循环内重复读折叠成一次读 | `while (g_done == 0) { }` | 只读一次，之后死循环 |
| 连续写只留最后一次 | `*reg = 1; *reg = 2;` | 第一句被删，对"写 1 清标志"的寄存器是 bug |
| 读到的值缓存到寄存器 | `a = *reg; b = *reg;` | 第二次读消失，FIFO 数据丢一个 |
| 没有副作用的循环被整体删除 | `for (i = 0; i < 10000; i++);` | 延迟消失 |

`while (g_done == 0)` 在 `-O2` 下的典型产物（示意）：

```
    ldr  r3, =g_done
    ldr  r2, [r3]        ; 只读这一次
    cmp  r2, #0
    bne  done
loop:
    b    loop            ; 再也不回内存读
```

加上 volatile 后，编译器保证三件事：

1. 源代码里每一次读写，都对应一条真实的 load / store 指令。
2. volatile 访问之间不删除、不合并、不重排。
3. volatile 访问不会被移到另一个 volatile 访问的另一边。

**注意没有保证的事**：非 volatile 访问可以越过 volatile 访问移动（C / C++ 标准不禁止，编译器也常这么做）。这是 volatile 和内存屏障的分界线。

## 2. 哪些场景必须用 volatile（哪些不该用）

| 场景 | 要不要 volatile | 原因 |
| --- | --- | --- |
| 外设寄存器（头文件里的 `__IO` / `__I` / `__O`） | 要 | 读写有副作用，见 [[CPU 如何访问外设：总线、地址映射与外设寄存器]] |
| 中断与主循环共享的变量 | 要 | 写者在"编译器看不见的地方" |
| 中断与 RTOS 任务共享的变量 | 必要不充分 | 还需要同步原语，见第 3 节 |
| `setjmp` 返回后要用的局部变量、信号处理函数修改的变量 | 要 | 标准明确要求 |
| DMA 缓冲区 | 要（但远远不够） | 只解决编译器优化，不解决 Cache，见第 4 节 |
| 只在一个上下文里访问的变量 | 不要 | 滥用让优化失效、代码变慢 |
| 已经在临界区 / 互斥量保护下访问的数据 | 一般不要 | 同步原语已经包含了必要的屏障 |

## 3. 为什么 volatile 不能替代内存屏障和原子操作

### 复合操作不原子

```c
volatile uint32_t g_ticks;

void SysTick_Handler(void) { g_ticks++; }
void idle(void)            { g_ticks++; }     /* 错：和中断竞争 */
```

`g_ticks++` 是"读—加—写"三条指令。中断可以插在读和写之间，中断里的自增被主循环的写覆盖，丢一次计数。volatile 保证的是"每一步都真的访问内存"，保证不了"三步之间没人插队"。

### 多字节数据被撕裂

```c
volatile uint64_t g_stamp;       /* 32 位 MCU 上读它是两条 ldr */
uint64_t s = g_stamp;            /* 可能读到"低 32 位是新的、高 32 位是旧的" */
```

单个对齐的 32 位访问在 Cortex-M 上是原子的，64 位、结构体、多个相关字段都不是。

### 重排分两层

- **编译器层面**：volatile 访问之间不重排，但普通访问可以越过它。
- **CPU 层面**：volatile 完全管不到。Cortex-M 对普通内存（Normal memory）的访问允许乱序到达，对外设（Device memory）不同外设之间的访问也不保证顺序，需要 `DMB` / `DSB` / `ISB`。

### 同步手段对照

| 手段 | 解决的问题 | 不解决的问题 | 开销 |
| --- | --- | --- | --- |
| `volatile` | 编译器优化 | 原子性、重排、Cache | 很小 |
| 编译器屏障 `asm volatile("" ::: "memory")` | 编译器重排 | CPU 侧重排、原子性 | 很小 |
| CPU 屏障 `__DMB()` / `__DSB()` / `__ISB()` | CPU 侧重排与完成顺序 | 原子性 | 几个周期到几十个周期 |
| 关中断 / `taskENTER_CRITICAL()` | 单核上的原子性 | 多核 | 关中断期间的延迟 |
| `LDREX` / `STREX`、C11 `_Atomic` | 单变量的读改写原子性 | 多变量的一致性 | 小 |
| 互斥量 / 队列 | 多变量、多步操作的互斥 | 无 | 最大，但最不易错 |

实用的判断口诀：**共享数据的安全性来自同步原语，volatile 只负责"轮询的时候真的去读"。** 典型的正确用法是单写者、单个 32 位以内的标志：

```c
volatile uint32_t g_done;                /* 中断置 1，主循环轮询 */
while (g_done == 0) { }                  /* 对 */
g_count++;                               /* 错：主循环和中断都写，需要临界区 */
```

## 4. 为什么 volatile 解决不了 Cache 一致性

### 问题怎么发生

Cache 夹在 CPU 和内存之间，对软件透明——**访存指令到的是 Cache，不是 RAM**。而 DMA 直接读写 RAM，不经过 CPU 的 Cache。于是：

```
发送（CPU → DMA）                       接收（DMA → CPU）
CPU 写缓冲区 → 数据停在 D-Cache（脏行）   DMA 写 RAM
DMA 去 RAM 读 → 读到旧数据               CPU 读 → Cache 里还有旧行 → 读到旧数据
```

volatile 让 CPU "真的发了一条 store"，但这条 store 命中 Cache 就结束了，数据根本没到 RAM。

### 三种解法

| 解法 | 做法 | 优缺点 |
| --- | --- | --- |
| Cache 维护（软件） | 发送前 `SCB_CleanDCache_by_Addr(buf, len)` 把脏行写回 RAM；接收前 `SCB_InvalidateDCache_by_Addr(buf, len)` 丢弃旧行 | 灵活，但每个缓冲区都要记得做，漏一处就出错 |
| Non-cacheable 区（MPU） | 用 MPU 把一段 SRAM 设为不可缓存，DMA 缓冲区放这里 | 最省心，代价是这段 RAM 访问慢；RTD 的链接脚本通常预留了这样的区（如 `int_sram_no_cacheable`，以工程文件为准） |
| 硬件一致性 | 多核 SoC 带一致性互连 | Cortex-M7 的 L1 Cache 是每核私有的，S32K3 上没有 |

### 使用 Cache 维护时的两条硬规则

1. **缓冲区按 Cache 行对齐、长度是 Cache 行的整数倍**。Cortex-M7 的 Cache 行是 32 字节：`__attribute__((aligned(32)))`。invalidate 以整行为单位，缓冲区没对齐就会把相邻变量的脏数据一起丢掉。
2. **传输期间 CPU 不碰缓冲区**。启动 DMA 前先 invalidate（并确保没有脏行），传输完成后再读；如果期间读过，完成后再 invalidate 一次。

双核型号的核间共享内存是同一个问题的翻版：两个 CM7 各有自己的 L1 Cache，共享数据同样要 clean / invalidate 或放到 non-cacheable 区，并配 `__DMB()`。

### 自修改代码与 I-Cache

运行时改代码（或把中断处理函数搬到 RAM 后修改）时，要：clean D-Cache → invalidate I-Cache → `__DSB()` → `__ISB()`。否则 CPU 取到的还是 I-Cache 里的旧指令。

## 5. volatile int *p 与 int * volatile p

```c
volatile uint32_t *p;              /* 指向 volatile 的指针：p 指的东西是 volatile */
uint32_t * volatile p;             /* volatile 修饰指针变量本身：p 的值可能被别人改 */
volatile uint32_t * volatile p;    /* 两者都是 */
```

读法：从变量名出发，`*` 右边是"变量本身"的限定符，`*` 左边是"指向对象"的限定符。

- 映射寄存器用第一种：`volatile uint32_t *reg = (volatile uint32_t *)SOME_PERIPH_BASE;`（地址来自头文件，不手写）
- 中断里会被改写的函数指针、缓冲区指针用第二种：`uint8_t * volatile p_rx;`

一个隐蔽的坑：把 volatile 对象的地址强转成非 volatile 指针后访问，限定符丢失，行为未定义：

```c
volatile uint32_t g_flag;
uint32_t *q = (uint32_t *)&g_flag;    /* 之后通过 q 访问是未定义行为 */
```

`memcpy` 的参数不是 volatile，把 volatile 缓冲区交给它也有同样的问题——拷贝过程可能被优化掉。

## 常见坑

- **`-O0` 正常、`-O2` 死循环**：中断里改的标志忘加 volatile，几乎是 volatile 的"入门症状"。
- **volatile 计数器 `++` 丢数**：两个上下文都写，改成进临界区或用 `_Atomic`。
- **volatile 的 64 位时间戳读到"半个新值"**：进临界区读，或读两遍序号确认一致（seqlock 风格）。
- **DMA 缓冲区加了 volatile 还是旧数据**：那是 Cache 问题，按第 4 节处理。
- **`*reg |= mask` 用在"写 1 清零"寄存器上**：读回来的其它已置位标志被原样写回，等于把它们全清了。这种寄存器要直接写 `*reg = mask;`。
- **软件延时循环被删**：用定时器或 DWT 的周期计数器，不要写空循环。
- **在调试器里实时观察寄存器**：GDB 的 expressions 窗口会真的去读寄存器，读清型寄存器、FIFO 的数据被调试器"偷走"。见 [[如何用 GDB 分析 Cortex-M 的 HardFault：栈帧、CFSR 与出错地址]]。

## 如何验证

- 看反汇编：`arm-none-eabi-objdump -d -S out.elf`，确认源代码里的每次 volatile 访问都对应一条 `ldr` / `str`，确认轮询循环里读指令在循环体内。
- 对照实验：同一段代码在 `-O0` 和 `-O2` 下行为不同，先怀疑 volatile，再怀疑未定义行为。
- DMA 对照实验：加 / 去掉 clean / invalidate，观察数据是否陈旧；关掉 D-Cache 再试，问题消失就是 Cache。
- 用 GDB 暂停后看内存：运行中通过调试器读 RAM 可能绕过 Cache 看到旧值，暂停后经内核读到的才是 CPU 看到的。

## 与已有知识的联系

- 相关：[[CPU 如何访问外设：总线、地址映射与外设寄存器]]——寄存器是 Device 内存，头文件用 `__IO` 标成 volatile
- 相关：[[S32K3 上电启动流程：从 SBAF 与 IVT 到 main]]——启动代码开启 Cache，DMA 缓冲区的一致性从这里开始有效
- 相关：[[FreeRTOS 移植：Port 层要注意什么]]——`taskENTER_CRITICAL()` 用 BASEPRI 做单核互斥
- 相关：[[片上总线如何工作：AHB、APB、AXI 与等待周期从哪来]]——DMA 和 CPU 是两个主设备，各自走自己的路径访问 RAM
- 区别：volatile 管编译器，屏障管 CPU，临界区管"没人插队"，Cache 维护管"数据真的到了 RAM"。四件事，四把钥匙。

## 还没搞懂的问题

- [ ] 我们工程的 DMA 缓冲区现在放在哪一段？是靠 clean / invalidate 还是 non-cacheable 区？有没有对齐到 32 字节？
- [ ] 中断和任务共享的数据里，有没有超过 32 位、或需要读改写的？现在靠什么保护？
- [ ] RTD 的 Cache 驱动（`Cache_Ip`）和 MPU 配置在工程里是怎么配合的？

## 参考

- C99 标准 6.7.3：类型限定符（volatile 的访问规则）
- ARMv7-M Architecture Reference Manual：内存类型、`DMB` / `DSB` / `ISB`
- Cortex-M7 Technical Reference Manual：Cache 结构、Cache 行大小
- CMSIS-Core：`SCB_CleanDCache_by_Addr` 等函数
- GCC 文档：`-O` 选项与 `-fstrict-volatile-bitfields` 等相关开关
