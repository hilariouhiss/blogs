---
type: concept
domain: MCU 基础
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [MCU, 内存布局, 链接, 启动流程]
source: GNU ld 手册 Linker Scripts 章节；ARM AAPCS（栈与对齐约定）；C99 6.7.8（初始化规则）；S32K3xx Reference Manual 存储映射；工程 map 文件
---
# C 变量存放在哪里：text data bss 栈与堆

> [!summary] 一句话
> 全局和静态变量按"有没有非零初值、是不是只读"落到 `.data` / `.bss` / `.rodata`，局部变量在栈（或被优化进寄存器），`malloc` 在堆。段只是名字，真正决定地址的是链接脚本，真正让变量"初值正确"的是启动代码——拷 `.data`、清 `.bss`。

## 为什么重要

- 变量的位置决定四件事：占不占 Flash、复位后初值对不对、Bootloader 跳转或低功耗唤醒后还在不在、栈会不会撞上它。
- 排查"变量值莫名被改""开机概率性异常""RAM 不够"时，第一步几乎都是看 map，而看 map 的前提是知道变量应该落在哪。

## 适用条件

- 芯片：以 S32K3（Cortex-M7）的存储映射为例，规则对任何 Cortex-M 通用
- 工具链：GCC（S32 Design Studio）+ GNU ld 链接脚本；GHS / IAR 的 scatter 文件和段名不同，概念相同
- C 标准：C99。段名（`.text` / `.data` / `.bss`）是工具链约定，C 标准本身没有规定段

## 1. 五类存储区：先看地图

S32K3 的几块存储器（地址沿用 [[S32K3 上电启动流程：从 SBAF 与 IVT 到 main|启动流程笔记]]，以 RM 和链接脚本为准）：

| 存储器 | 起始地址 | 特点 | 典型用途 |
| --- | --- | --- | --- |
| ITCM | `0x0000_0000` | 内核私有，零等待 | 热点代码 |
| Code Flash | `0x0040_0000` | 掉电保持，取指有等待周期 | IVT、向量表、代码、常量、`.data` 初值 |
| Data Flash | `0x1000_0000` | 掉电保持，可擦写 | 参数、标定、Bootloader 状态 |
| DTCM | `0x2000_0000` | 内核私有，零等待 | 栈、热点数据 |
| SRAM | `0x2040_0000` | 可被 DMA 等其它主设备访问，带 Cache | `.data`、`.bss`、堆、RTOS 对象 |

编译器把变量分进"段"，链接脚本再把段放进存储器：

| 段 | 内容 | 运行位置 | 占 Flash 镜像 | 谁在启动时处理 |
| --- | --- | --- | --- | --- |
| `.text` | 机器码 | Flash（或搬到 ITCM） | 是 | 不用处理（搬 ITCM 时要拷） |
| `.rodata` | `const` 全局量、字符串字面量、常量表 | Flash | 是 | 不用处理 |
| `.data` | 有非零初值的全局 / 静态变量 | RAM | 是（存初值） | 从 Flash 拷到 RAM |
| `.bss` | 初值为 0 或未初始化的全局 / 静态变量 | RAM | 否 | 清零 |
| heap | `malloc` / `pvPortMalloc` | RAM | 否 | 运行时分配 |
| stack | 局部变量、调用栈、中断现场 | RAM | 否 | 设好栈顶指针即可 |

注意 `.data` 是"占两份"的：Flash 里存初值，RAM 里才是变量本体。算容量时 Flash 和 RAM 都要算它。

## 2. 判定规则：一个变量落在哪个段

| 变量写法 | 落到的段 | 说明 |
| --- | --- | --- |
| `int g;`（全局，未初始化） | `.bss` | 值为 0，这是标准要求的 |
| `int g = 0;` | `.bss` | GCC 把零初值当未初始化处理 |
| `int g = 1;` | `.data` | 初值 1 存在 Flash |
| `const int g = 1;` | `.rodata` | 见下文"一定在 Flash 吗" |
| `static int s;`（函数内） | `.bss` | 存储期变成整个程序生命周期 |
| `static int s = 1;`（函数内） | `.data` | 只在启动时初始化一次 |
| 函数内 `int x;` | 栈（或寄存器） | 每次进函数都是新的一份，值不确定 |
| `malloc(n)` / `new` | 堆 | 运行时才确定地址 |

### 为什么未初始化的全局变量在 .bss

C99 6.7.8 规定：静态存储期的对象如果没有显式初始化，指针为空指针、算术类型为 0、聚合类型逐成员按此规则递归——**一句话，必须是 0**。

但"是 0"不需要存在镜像里。既然全是 0，就没必要在 Flash 里放一堆 0，只要启动时把这段 RAM 清零。`.bss` 就是为这个而生的：它在镜像里不占空间，只记录"起点、终点"两个地址。

反过来，自动存储期（局部变量）没有初始化时值是不确定的，读它是未定义行为。开 `-Wall` 时编译器会提示。

### const 一定在 Flash 吗

不一定。`const` 在 C 里只表示"不允许通过这个名字修改"，不保证编译器把它放进只读存储。几种常见例外：

1. **局部 `const` 变量**在栈上（或直接被优化成立即数），不在 Flash。
2. **链接脚本可以把 `.rodata` 放到 RAM**：Flash 等待周期大时，有人把常量表搬到 RAM 提速。
3. **指针本身不是 const**：全局的 `const char *p = "abc";` 里，字符串 `"abc"` 在 `.rodata`，指针 `p` 在 `.data`。写成 `const char * const p = "abc";` 后 `p` 也进 `.rodata`。
4. **编译器把小常量优化成立即数**，变量在产物里根本不存在。

真正的判别方法还是看 map（第 5 节）。另外注意 C 里文件作用域的 `const` 全局量默认是外部链接，和 C++ 不同。

### static 的两层含义

| 用法 | 作用 | 对存储位置的影响 |
| --- | --- | --- |
| 修饰全局变量 / 函数 | 作用域限定在本 `.c` 文件（内部链接） | 没有，仍是 `.data` / `.bss` |
| 修饰局部变量 | 存储期变成静态：整个程序生命周期存在 | 从栈搬到 `.data` / `.bss` |

函数内 `static int cnt = 0; cnt++;` 跨调用保持计数，且只在启动时初始化一次，不是每次进函数都清零。

## 3. 栈和堆：谁分配、谁释放、大小何时确定

| | 栈 | 堆 |
| --- | --- | --- |
| 谁分配 | 编译器生成的函数序言 / 尾声（`push` / `pop`、调整 SP） | 库函数或程序员（`malloc` / `pvPortMalloc`） |
| 谁释放 | 函数返回时自动 | 必须显式 `free`，忘了就是泄漏 |
| 大小何时确定 | 链接时固定：`__StackTop - __StackLimit` | 运行时决定，上限由链接脚本或 RTOS 配置给出 |
| 生长方向 | Cortex-M 是满递减栈：向低地址长，SP 指向最后一个入栈的字 | 取决于分配器 |
| 速度 | 一条指令 | 要查找空闲块，还会产生碎片 |
| 出错表现 | 溢出：踩坏相邻数据，随机 HardFault | 分配失败返回 NULL，或碎片导致"总量够但连不成块" |

三个容易混的点：

- **Cortex-M 有两个栈指针**：MSP 和 PSP。上电默认用 MSP；RTOS 让任务用 PSP、中断用 MSP（见 [[FreeRTOS 任务切换：PendSV 与现场出入栈|任务切换笔记]]）。
- **"堆"可能不止一个**：C 库的 `malloc`（newlib 的 `_sbrk`）和 FreeRTOS 的 `pvPortMalloc`（heap_4 的 `ucHeap[]`）是两个互不相干的堆。`ucHeap` 本身是个 static 数组，所以它其实待在 `.bss` 里（见 [[FreeRTOS 内存管理：heap4、内存池与队列内存|内存管理笔记]]）。
- **中断不占任务栈**（Cortex-M 上中断始终用 MSP），但中断进入时硬件压的 8 个寄存器和 ISR 自己的局部变量都压在 MSP 栈上。所以 MSP 那块栈要按"最深中断嵌套"来算。

## 4. 启动代码如何处理这些段

`.data` 的初值在 Flash，变量本体在 RAM——两者地址不同（加载地址 LMA 与运行地址 VMA，见 [[分散加载与链接文件]]）。启动代码做两件事：

```c
/* 符号由链接脚本生成：_sidata 是 .data 在 Flash 中的加载地址 */
extern uint32_t _sidata, _sdata, _edata, _sbss, _ebss;
uint32_t *src = &_sidata;
uint32_t *dst;

for (dst = &_sdata; dst < &_edata; ) {
    *dst++ = *src++;              /* 拷初值：Flash → RAM */
}
for (dst = &_sbss; dst < &_ebss; ) {
    *dst++ = 0;                   /* 清零 .bss */
}
```

RTD 的 `startup_cm7.s` 用拷贝表 / 清零表描述区间，符号名不同，做的事一样。

两点补充：

- **S32K3 的 SRAM 带 ECC**，启动代码要先初始化 ECC 再做这些拷贝，否则首次访问可能触发 ECC 错误（见 [[S32K3 上电启动流程：从 SBAF 与 IVT 到 main|启动流程笔记]]第 3 节）。
- **不希望被清零的数据**（跨复位保留的崩溃现场、Bootloader 传给 APP 的参数）放到单独的 noinit 段：`__attribute__((section(".noinit")))`，并在链接脚本里把它排除在清零范围外。复位后内容是否还在，取决于复位类型和 RAM 是否掉电（见 [[电源与复位如何工作：BOR、低功耗模式与复位原因]]）。

## 5. 在 map 文件里验证一个变量的位置

GCC 用 `-Wl,-Map=xxx.map` 生成 map（S32DS 默认生成在 `Debug/` 下），加 `-Wl,--print-memory-usage` 还会在编译输出里直接打印各区的使用率。

map 里一段典型的 `.bss`：

```
.bss            0x20400100     0x1014
                0x20400100                __bss_start__ = .
 *(.bss*)
 .bss.g_counter
                0x20400100        0x4 ./app/src/app.o
 .bss.ucHeap    0x20400104     0x1000 ./Middlewares/heap_4.o
                0x20411104                __bss_end__ = .
```

读法：第一列是地址，第二列是大小，第三列是它来自哪个目标文件。步骤：

1. 在 map 里搜变量名。开了 `-fdata-sections` 后每个变量独占一个输入段，名字是 `.段名.变量名`，很好认。
2. 搜不到时看三种情况：
   - `static` 变量在 GCC 的 map 里可能带数字后缀（`g_counter.12345`），按"段名.变量名前缀"搜。
   - 变量被内联或常量折叠后**在产物里不存在**——map 里没有它，也不占内存。
   - 用 `nm` 交叉确认：`arm-none-eabi-nm -S -n out.elf | grep g_counter`。
3. 对照规则判断是否符合预期：全局 `int g = 1;` 应该在 `.data`，map 里同时给出 RAM 地址和 Flash 加载地址（两个地址列）。

更多 map 读法见 [[如何读 map 文件：确认内存占用并定位占用空间的大户]]。

## 常见坑

- **大数组写成局部变量**：`uint8_t buf[4096];` 在函数里，栈当场溢出。改成 static、全局或从堆分配。
- **初值"莫名"丢失**：启动代码没拷 `.data`（自己写启动文件、Bootloader 跳转后没重新初始化），或 `.data` 的加载地址被别的段覆盖。
- **修改字符串字面量**：`char *s = "abc"; s[0] = 'x';` 写的是 Flash，结果是 HardFault 或被静默忽略。要改就用数组初始化 `char s[] = "abc";`。
- **估算栈用量时算错 static**：函数内 static 大缓冲区常驻 `.bss`，不占栈——算栈时别重复算，算 RAM 时别漏。
- **忘了 `.data` 占两份**：一个 4 KB 的有初值数组，Flash 和 RAM 各占 4 KB。
- **`-fno-common` 带来的重复定义报错**：GCC 10 起默认开启，之前未初始化的全局变量是 COMMON 符号，多个 `.c` 里同名也不会报错；现在会报重复定义。移植旧代码时容易撞上。
- **未初始化的局部变量**：`int x;` 读到的值不确定。开 `-Wall -Wuninitialized`，关键变量显式初始化。

## 如何验证

- map + `size`：`arm-none-eabi-size out.elf` 给出 text / data / bss 三个数；Flash 占用 ≈ text + data，RAM 占用 ≈ data + bss（不含链接脚本预留的栈和堆）。
- `objdump -h out.elf`：看每个段的 VMA、LMA 和大小。
- GDB 运行时确认：`p &g_var`、`info address g_var`，和 map 对照。
- 对照实验：把变量初值从 0 改成非 0，重新编译看它是否从 `.bss` 移到 `.data`，建立对规则的直觉。

## 与已有知识的联系

- 相关：[[S32K3 上电启动流程：从 SBAF 与 IVT 到 main|启动流程]]——`.data` 拷贝和 `.bss` 清零发生在 `Reset_Handler` 里
- 相关：[[分散加载与链接文件]]——段的地址由链接脚本决定，LMA / VMA 的概念在那里展开
- 相关：[[FreeRTOS 内存管理：heap4、内存池与队列内存]]——`ucHeap` 就在 `.bss`；任务栈在堆里
- 相关：[[如何读 map 文件：确认内存占用并定位占用空间的大户]]——系统性地读 map
- 区别：本篇讲"变量落在哪一段"；链接文件讲"段放在哪个地址"；map 是这两件事的最终结果

## 还没搞懂的问题

- [ ] 我们工程的链接脚本里，栈和 C 库堆各留了多大？`printf` 第一次调用会不会 `malloc`？会不会和 FreeRTOS 的堆争 RAM？
- [ ] 有没有需要跨复位保留的数据（崩溃现场、Bootloader 交接参数）？现在放在哪，实测复位后还在吗？
- [ ] 开 `-fno-common` 后工程有没有重复定义的告警？

## 参考

- GNU ld 手册：Linker Scripts（`SECTIONS`、`AT`、`LOADADDR`）
- ARM Architecture Procedure Call Standard（AAPCS）：栈类型与对齐
- C99 标准 6.7.8：Initialization
- S32K3xx Reference Manual：存储映射章节
- 工程的链接脚本与 map 文件（最直接的依据）
