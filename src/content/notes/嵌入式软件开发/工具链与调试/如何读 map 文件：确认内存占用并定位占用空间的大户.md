---
type: concept
domain: 工具链与调试
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [工具链, map文件, 链接器, 内存布局, GCC]
source: GNU ld 手档（`-Map`、`--print-memory-usage`、map 文件格式）；GNU binutils 文档（size、nm、objdump、readelf、addr2line）；GCC 文档（size 相关选项）；S32DS 生成的工程 map 文件
---
# 如何读 map 文件：确认内存占用并定位占用空间的大户

> [!summary] 一句话
> map 文件是链接器的"账本"：先看内存区用量确认"够不够"，再在主体里按"输出段 → 输入段 → 目标文件"逐层往下找"谁占的"，最后用 `size`、`nm`、`objdump` 交叉验证。记两条公式就不会算错：Flash 占用 ≈ text + data，RAM 占用 ≈ data + bss + 堆 + 栈——`.data` 是占两份的。

## 为什么重要

- RAM 不够、Flash 溢出、变量地址不对、想知道谁把固件撑大了，这些问题只能靠 map 回答。
- IDE 不直接展示 map，很多人从来没打开过它，结果靠猜。
- 读完 map 需要十分钟，盲猜可能要两天。

## 适用条件

- GCC 的 GNU ld（S32DS 默认工具链）；IAR、GHS 的 map 格式不同，思路相同
- 工程开了 `-ffunction-sections -fdata-sections`（RTD 工程默认开），map 里每个函数、变量都有独立条目

## 1. 怎么生成、在哪找

- GCC 链接选项 `-Wl,-Map=输出路径.map`；S32DS 工程默认生成在构建目录（`Debug/` 或 `Release/`）下，和 `.elf` 同名。
- 加 `-Wl,--print-memory-usage`，链接时在控制台直接打印每个区的用量和百分比。

## 2. map 文件的结构

```
Archive member included to satisfy reference by file (symbol)   ← ① 哪个库成员被拉进来
Discarded input sections                                          ← ② 被 --gc-sections 删掉的
Memory Configuration                                              ← ③ 内存区的定义
Name             Origin             Length             Attributes
pflash           0x00404200         0x003fbe00         xr
sram             0x20400000         0x00020000         xrw

Linker script and memory map                                      ← ④ 主体
.text             0x00404200     0x3a00
                  0x00404200                        __TEXT_START__ = .
 *(.text)
 .text.main       0x00404200        0x180  ./app/src/main.o
                  0x00404200                        main
 .text.memcpy     0x00404380         0x2a0  ./libc.a(lib_a-memcpy.o)
 *(.rodata*)
 .rodata.str1.1   0x00407c00         0x140  ./app/src/log.o
 *fill*           0x00407d40           0x4        ← 对齐填充
 .data            0x20400000     0x200    0x00407d44
                   └──VMA──┘     └─大小─┘  └───LMA───┘   （有 AT> 时才有第三列）
 *(.data*)
 .data.g_cfg      0x20400000          0x20  ./app/src/cfg.o
.bss              0x20400200     0x1000
 .bss.ucHeap      0x20400200        0x1000  ./Middlewares/heap_4.o
```

四块的用法：

| 区块 | 回答什么问题 |
| --- | --- |
| ① Archive member | "为什么这个 `.a` 被链接进来了"——右边写着是被哪个符号引用的 |
| ② Discarded input sections | "我的函数去哪了"——被 `--gc-sections` 回收的都在这里 |
| ③ Memory Configuration | 有哪些区、起始和大小（**注意：没有用量**） |
| ④ Linker script and memory map | 每个输出段、每个输入段、每个符号的地址和大小 |

主体里的缩进层级：最外层是输出段（`.text`、`.data`），往里一层是输入段（`.text.main`），再往里是符号（`main`）。每行从左到右：地址、大小、来自哪个目标文件。

## 3. 先看总量：内存够不够

map 里的 Memory Configuration 只有区的大小，没有用量。三个办法：

- 链接输出里看 `--print-memory-usage` 的结果（最直接）。
- 在 map 里把同一个区里的输出段大小加起来。
- 用 `arm-none-eabi-size x.elf` 看 text / data / bss 三个汇总数。

两条公式：

```
Flash 占用 ≈ text + rodata + data（data 的初值存在 Flash 里）
RAM  占用 ≈ data + bss + 堆 + 栈
```

`size` 输出里的 `text` 列已经包含 `.rodata` 和向量表，`data` 列是 `.data`，`bss` 列是 `.bss`。**堆和栈不在里面**，它们是链接脚本预留的、没有内容的空间。

链接报 `region 'xxx' overflowed by N bytes` 时，报的是哪个区就查哪个区的公式：

- 报 Flash 区溢出，却没看到明显的代码增长 → 查 `.data` 是否变大（它也占 Flash）。
- 报 RAM 区溢出 → 查 `.bss` 里的大数组和堆的大小。

## 4. 再找大户：段 → 文件 → 符号

### 第一步：按输出段排

哪个输出段异常大就先看哪个。常见的"体积大户"：

| 输出段 | 常见来源 |
| --- | --- |
| `.text` | `printf` 家族（开浮点支持后明显变大）、大数组操作、库函数、生成的协议栈代码 |
| `.rodata` | 字符串（日志、断言信息）、常量表、CRC 表、配置工具生成的表 |
| `.data` | 有非零初值的大数组 |
| `.bss` | RTOS 的堆（`ucHeap`）、全局缓冲区、静态分配的任务栈 |
| `.ARM.exidx` | C++ 异常处理和栈展开用的索引表；纯 C 工程常常可以用编译选项去掉 |

### 第二步：按目标文件排

在同一个输出段里，看行尾的 `.o` 和 `.a`。库文件（`libc.a`、`libm.a`、`libgcc.a`）的单个成员如果很大，多半是某个高级功能被拉了进来：

- 浮点版 `printf` / `scanf`：不带 nano 规范时体积可观，改用 `--specs=nano.specs`（newlib-nano）能明显减小。
- 64 位除法、软浮点：`libgcc.a` 里的例程。
- 在 ① 区块里顺着 "Archive member included … by file (symbol)" 能看到是谁把它拉进来的。

### 第三步：按符号排

命令行比翻 map 快：

```bash
# 最大的 30 个符号（按大小降序）
arm-none-eabi-nm -S --size-sort -r x.elf | head -30

# 只看 .bss 里的
arm-none-eabi-nm -S --size-sort -r x.elf | grep -i ' [bB] '
```

## 5. 验证布局：地址对不对

| 要确认的 | 在 map 里看什么 |
| --- | --- |
| 向量表、IVT 在预期地址 | 搜输出段名，看第一列；IVT 要在块基址 + `0x400`，见 [[S32K3 上电启动流程：从 SBAF 与 IVT 到 main]] |
| 向量表对齐 | 地址低几位为 0（对齐到表的大小） |
| `.data` 的加载地址 | 第三列（LMA）落在 Flash 区，且紧跟 `.rodata` 之后 |
| `.bss` 范围 | `_sbss`、`_ebss` 两个符号 |
| 栈顶、栈底 | `__StackTop`、`__StackLimit`，栈顶应该在 RAM 区的末端 |
| 堆 | `__HeapStart`、`__HeapLimit`（或 FreeRTOS 的 `ucHeap`） |
| 放 RAM 运行的函数 | 该输出段的 VMA 在 RAM 区、LMA 在 Flash 区 |
| HSE 保留区 | 没有任何输出段落在保留区的地址范围内 |
| 自定义段 | 搜段名，确认没被别的通配符收走 |

关于最后一条的通配符规则，见 [[分散加载与链接文件]] 第 3 节。

## 6. 配套的命令行工具

| 命令 | 看什么 |
| --- | --- |
| `arm-none-eabi-size -A x.elf` | 每个段的大小和总计 |
| `arm-none-eabi-size x.elf` | text / data / bss 三个汇总数 |
| `arm-none-eabi-nm -S --size-sort -r x.elf` | 按大小排的符号表 |
| `arm-none-eabi-objdump -h x.elf` | 段头：VMA、LMA、文件偏移、大小 |
| `arm-none-eabi-readelf -S -l x.elf` | 节头和程序头 |
| `arm-none-eabi-objcopy -O binary -S x.elf x.bin` | 生成烧录文件 |
| `arm-none-eabi-addr2line -e x.elf 0x00401234` | 地址 → 源文件行号（分析 HardFault 时用） |

`.bin` 的大小和 Flash 占用不是一回事：`bin` 是按 LMA 顺序铺开的镜像，如果 LMA 之间有空隙（比如向量表之后的对齐、`.data` 的加载地址不连续），空隙也算在 `bin` 里；调试信息则不计入 `bin`。

## 7. 两个版本对比：谁把固件撑大了

- 两个版本各导一份 `nm -S --size-sort -r`，做差集，新增或变大的符号一目了然。
- 对比两个 map 的 Memory Configuration 和各输出段大小。
- 常见原因：换工具链版本、改了优化等级、日志字符串增加、某个库升级后多拉了符号。

## 常见坑

- **只看 `.text` 忘了 `.data` 占两份**：一个 4 KB 的有初值数组，Flash 和 RAM 各 4 KB。
- **以为 `size` 的 bss 包含栈**：栈是预留的空白，没有符号。
- **变量在 map 里找不到**：被内联或常量折叠后不存在；`static` 变量带数字后缀（`g_cnt.12345`）；或者它在 ② 区块（Discarded）里——没人引用，被回收了。
- **`*fill*` 行被忽略**：每个 `ALIGN` 都可能留下空洞，几十个按 32 字节对齐的缓冲区加起来可观。
- **LTO 之后符号名和 map 都变了**：函数被内联到别的文件里，按文件找会扑空，按符号找。
- **预编译库的段名特殊**：没被链接脚本覆盖到，落到了默认位置，在 map 里表现为"意料之外的输出段"。
- **只看 map 不看运行时**：map 是链接期的结果，运行时的栈使用和堆使用要另外量，见 [[FreeRTOS 内存管理：heap4、内存池与队列内存]]。

## 实践：三个典型任务

**任务 A：RAM 不够。** `--print-memory-usage` 确认是哪个区 → `nm` 看 `.bss` 前几名 → 通常是 `ucHeap`、几个大缓冲区、newlib 的重入结构 → 决定缩小谁、或者挪到另一块 RAM。

**任务 B：变量地址不是我想要的。** 搜变量名 → 看它在哪个输入段、被哪个输出段收走 → 对照链接脚本的通配符顺序 → 见 [[分散加载与链接文件]]。

**任务 C：固件比上一版大了 20 KB。** 两份 `nm` 输出做差 → 定位到具体符号 → 在 map 的 ① 区块里看它是被谁拉进来的。

## 与已有知识的联系

- 相关：[[分散加载与链接文件]]——map 是链接脚本的执行结果
- 相关：[[C 变量存放在哪里：text data bss 栈与堆]]——每个变量应该落在哪一段
- 相关：[[FreeRTOS 内存管理：heap4、内存池与队列内存]]——`ucHeap` 在 `.bss` 里的占比
- 相关：[[如何用 GDB 分析 Cortex-M 的 HardFault：栈帧、CFSR 与出错地址]]——GDB 里用 `info symbol` 反查地址
- 相关：[[S32K3 上电启动流程：从 SBAF 与 IVT 到 main]]——IVT 和向量表的地址从哪来
- 区别：本篇是"看账本"；GDB 是"看现场"；逻辑分析仪是"看外部行为"。

## 还没搞懂的问题

- [ ] 我们工程各内存区的用量和余量是多少？谁排前三？
- [ ] 用的是 newlib 还是 newlib-nano？`.ARM.exidx` 有多大？
- [ ] 有没有做两个版本的 map 对比？

## 参考

- GNU ld 手册：`-Map`、`--print-memory-usage`、map 文件的格式说明
- GNU binutils 文档：`size`、`nm`、`objdump`、`readelf`、`addr2line`
- 工程构建目录下的 `.map` 文件（最直接的依据）
