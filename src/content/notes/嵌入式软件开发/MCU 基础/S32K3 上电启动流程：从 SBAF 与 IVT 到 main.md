---
type: concept
domain: MCU 基础
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [MCU, S32K3, 启动流程]
source: NXP S32K3xx Reference Manual（Boot/IVT/HSE 章节）；AN13388；AN13414；RTD startup_cm7.s 与链接脚本
---
# S32K3 上电启动流程：从 SBAF / IVT 到 main

> [!summary] 一句话
> S32K3 复位后先由 HSE 内的 SBAF 读取并校验 IVT（常见位于 `0x0040_0400`，标记 `0x5AA55AA5`），再释放 CM7；CM7 从应用向量表取 MSP 和 Reset_Handler，启动代码初始化 FPU / ECC、拷贝 `.data`、清零 `.bss`、重定位 VTOR 后进入 `main`。

## 为什么重要

- S32K3 的启动链和经典 Cortex-M（从 0 地址取向量）不同：IVT、SBAF、HSE、BootConfig、VTOR 重定位任何一环错，表现都是"J-Link 能烧录、上电不跑"。
- 后面的链接脚本、Bootloader 跳 APP、OTA 的 AB Swap、HSE 密钥管理，全都建立在这条链上。

## 适用条件

- 芯片：NXP S32K3 系列（Cortex-M7，单核 / 双核 / lockstep 视型号）
- 工具链：S32 Design Studio + GCC，NXP RTD（Real-Time Drivers）；AUTOSAR MCAL 或 GHS 工程的符号名略有差异
- 启动方案：SBAF + IVT 固定布局，应用直接启动；带 Bootloader 的方案见第 6 节
- 地址：以你的链接脚本、`boot_header.c` / `.ivt` 段和 map 文件为最终依据

## 1. S32K3 的复位链：SBAF → IVT → CM7

### 和经典 Cortex-M 的差别

经典 Cortex-M 复位时，内核直接从地址 0 的向量表取 MSP 和 Reset 向量。S32K3 不是这样：

1. 复位后，**HSE-B 内的 Cortex-M0+ 先运行 SBAF**（Secure Boot Assist Firmware）；除 Standby 唤醒等特殊路径外，每次复位都会执行。
2. SBAF 在 Flash 块中查找**有效 IVT**（Image Vector Table），从低地址块开始扫描，取第一个有效 IVT。
3. 根据 IVT 里的 BootConfig 决定：使能哪些 CM7 核、是否安全启动（BOOT_SEQ）、是否使能 SWT 看门狗。
4. 安全启动时，由 HSE 固件校验镜像，然后释放 CM7。
5. CM7 从 IVT 指定的启动地址（应用向量表）取 MSP 和 Reset_Handler，开始执行应用启动代码。

关键点：**S32K3 上电时，应用不是"硬件直接从 0 地址启动"，而是被 SBAF 选择并交接的**。所以 IVT 是否有效、BootConfig 是否正确，决定芯片会不会启动你的应用。

### IVT 在哪里、长什么样

- IVT 标记固定为 `0x5AA55AA5`，结构体 256 字节。
- 常见 RTD 工程把 IVT 放在应用 Flash 块基址 + `0x400`（Code Flash 基址 `0x0040_0000` → IVT `0x0040_0400`）；应用向量表和代码通常从 +`0x1000` 开始（`0x0040_1000`）。不同 RTD 版本、直接启动 / Bootloader 方案会不同，**以 map 为准**。
- IVT 的主要字段：

| 偏移 | 字段 | 作用 |
| --- | --- | --- |
| 0x00 | Header | 固定 `0x5AA55AA5`，标识有效 IVT |
| 0x04 | BootConfig | 核心使能、BOOT_SEQ 安全启动、SWT 看门狗等 |
| 0x0C | CM7_0 启动地址 | 指向应用向量表（需满足 VTOR 对齐） |
| 0x14 / 0x1C | CM7_1 / CM7_2 | 双核 / 多核型号使用 |
| 0x24 | LCConfig | 生命周期配置字地址（安全启动 / 量产） |

- 若 IVT 无效、BootConfig 禁止启动，SBAF 会进入恢复模式，不运行应用。这是"能连、能烧、上电不跑"的第一嫌疑人。

## 2. 向量表与 VTOR

- 应用向量表第 0 项是初始 MSP，第 1 项是 Reset_Handler 地址（bit0 = 1，Thumb）。
- S32K3 的 CM7 有 VTOR（`SCB->VTOR`，地址 `0xE000_ED08`）。**VTOR 必须指向向量表，并按表大小做 2 的幂对齐**（常见按 `0x1000` 对齐；S32K3 向量表约 `0x408` 字节，以器件头文件为准）。
- RTD 启动代码常把向量表**从 Flash 复制到 RAM**（符号如 `__RAM_INTERRUPT_START`），再把 VTOR 指向 RAM 副本，目的是运行时能改中断处理函数。复制源和目的地址都要满足对齐要求，否则 VTOR 写入看似成功，异常入口却会 fault。
- 双核型号每个 CM7 核有自己的向量表和 VTOR，启动代码按核分别设置。

## 3. MSP、栈、堆与 TCM

- **MSP 初值**来自向量表第 0 项。RTD 工程通常把栈放在 **DTCM**（`0x2000_0000`）或 SRAM 顶部，具体看链接脚本的 `__StackTop` / `__StackLimit`。
- S32K3 有 ITCM（`0x0000_0000`）和 DTCM（`0x2000_0000`）：TCM 延迟低、不过 Cache，适合放栈、频繁访问的数据和中断代码；容量有限（以型号为准）。
- **堆**从 `.bss` 结束处开始（SRAM 中），边界由链接脚本符号决定。裸机尽量少用 `malloc`；FreeRTOS 用独立 heap（如 heap_4），和 C 库堆分开。
- S32K3 的 SRAM 带 ECC，启动代码需要先初始化 ECC，否则首次访问可能触发 ECC 错误；这一步在 RTD 的 `startup_cm7.s` / `system.c` 里完成，自己写启动代码时不要漏。
- Cortex-M7 有 I-Cache / D-Cache。栈和普通变量在 CPU 视角下没问题，但 **DMA 缓冲区涉及 Cache 一致性**：`volatile` 不能解决，需要 cache clean / invalidate，或把缓冲区放到 non-cacheable 区域（见 [[volatile 的作用与边界：为什么解决不了缓存一致性]]）。

## 4. 重定位：.data、.bss 与变量位置

S32K3 的段语义和通用 Cortex-M 一致，但地址换成 S32K3 的存储映射：

| 区域 | 起始地址 | 用途 |
| --- | --- | --- |
| ITCM | `0x0000_0000` | 指令 TCM（可选，放热代码） |
| Code Flash | `0x0040_0000` | IVT、向量表、代码、`.rodata`、`.data` 初值 |
| Data Flash | `0x1000_0000` | 参数、日志、Bootloader 状态等 |
| DTCM | `0x2000_0000` | 数据 TCM（常放栈 / 热数据） |
| SRAM | `0x2040_0000` | `.data`、`.bss`、堆、RTOS 对象 |

> HSE 固件会占用部分资源：最后一个 Code Flash 块的末尾 128 KB、SRAM_1 末尾约 48 KB、Data Flash 末尾 128 KB（以 AN13388 和你的链接脚本为准）。链接脚本不扣除这些区域，可能出现"链接通过、运行踩到 HSE"的问题。

段与变量的对应关系不变：

| 段 | 内容 | 运行时位置 | Flash 镜像 |
| --- | --- | --- | --- |
| `.text` | 代码 | Flash / ITCM | 有 |
| `.rodata` | `const` 全局、字符串字面量 | Flash | 有 |
| `.data` | 有非零初值的全局 / 静态变量 | SRAM / DTCM | 有（初值在 Flash） |
| `.bss` | 零初始化 / 未初始化的全局、静态变量 | SRAM / DTCM | 无 |
| heap | `malloc` 动态分配 | SRAM | 无 |
| stack | 局部变量、函数调用帧 | DTCM / SRAM | 无 |

变量归属表（和通用 C 一致）：

| 变量写法 | 存放段 |
| --- | --- |
| `int g;`（全局未初始化） | `.bss` |
| `int g = 0;` | 通常 `.bss` |
| `int g = 1;` | `.data` |
| `const int g = 1;` | `.rodata`（Flash），除非链接脚本改到 RAM |
| `static int s;`（函数内） | `.bss` |
| `static int s = 1;`（函数内） | `.data` |
| 函数内局部变量 | 栈 |
| `malloc` / `new` | 堆 |

启动代码做的事：把 `.data` 从 Flash 的加载地址拷到 RAM 的运行地址，把 `.bss` 清零。RTD 用 `init_table` / 链接脚本符号描述这些区间；符号与段不匹配，就会出现变量初值随机。

## 5. 从 Reset_Handler 到 main

S32K3 RTD 工程的典型启动链（`startup_cm7.s` + `system.c`）：

```
复位
  └─ HSE Cortex-M0+ 执行 SBAF
       ├─ 扫描 Flash，校验 IVT（0x5AA55AA5）
       ├─ 读 BootConfig：核心使能 / BOOT_SEQ / SWT
       ├─ 安全启动时由 HSE 校验镜像
       └─ 释放 CM7，启动地址 / VTOR 指向应用向量表
            └─ CM7 取 MSP、Reset_Handler
                 ├─ 关闭 / 处理看门狗，初始化 FPU
                 ├─ SRAM ECC 初始化
                 ├─ 拷贝 .data、清零 .bss
                 ├─ 拷贝向量表到 RAM，设置 VTOR
                 ├─ SystemInit()（时钟、Cache、MPU 等）
                 └─ main()
```

要点：

- **向量表可能在启动早期被复制到 RAM**；在这之前和之后，VTOR 指向不同地址，调试时注意断点位置。
- **SystemInit 负责时钟和 Cache**；S32K3 的时钟树（PLL、分频）比经典 MCU 复杂，配置错误的表现是"能调试，但跑不快 / 外设不对"。
- **SWT 看门狗**可能被 SBAF 根据 BootConfig 使能；启动代码必须在超时窗口内初始化或关闭它，否则会反复复位。
- 双核型号：从核由主核或 SBAF 释放，从核有自己的向量表和栈，需要单独初始化。

## 6. 和 Bootloader / OTA 的关系

S32K3 的 Bootloader 方案通常利用 IVT 和 Flash 块结构：

- Bootloader 自己带一个 IVT，放在最低地址的 Flash 块；SBAF 先启动它。
- Bootloader 校验 APP、决定跳转；跳 APP 时要设置 MSP、VTOR、关闭中断和外设（见 [[Bootloader 如何跳转到 APP]]）。
- S32K3 支持**硬件 A/B Swap**：以物理 PFlash 块为单位，HSE 提供 AB_SWAP 服务；新镜像写入被动块，复位时硬件交换地址映射，支持回滚。它不是"软件分区表 + 拷贝"，链接脚本、Bootloader 布局和 HSE 服务要一起设计（见 [[AB 分区、回滚与掉电安全]]、[[OTA 总体流程与断电处理]]）。
- 安全启动（BOOT_SEQ = 1）由 HSE 校验镜像签名；密钥存放在 HSE Key Store，生命周期（LC）推进不可逆。OTA 的密钥管理要围绕 HSE 设计（见 [[OTA 密钥存储与管理：从密钥保护到 PKI]]）。

## 常见坑（S32K3 版）

- **IVT 缺失 / 地址不对 / 标记错**：J-Link 能烧录，上电不启动，SBAF 进恢复模式。先查 map 里 `.ivt` 的地址和内容。
- **VTOR 没设或没对齐**：中断不进 handler 或直接 HardFault；向量表复制到 RAM 时，RAM 地址也要对齐。
- **忘了 SRAM ECC 初始化**：访问未初始化 ECC 的 SRAM 触发异常。
- **SWT 看门狗未处理**：启动几毫秒后反复复位，像是"程序没跑"。
- **链接脚本没扣除 HSE 保留区**：链接通过，运行踩到 HSE 固件占用的 Flash / SRAM。
- **Cache 与 DMA 不一致**：CPU 看到旧数据，或 DMA 读到旧缓冲；`volatile` 不解决，需 cache maintenance 或 non-cacheable 区。
- **Bootloader 跳 APP 漏设 VTOR / MSP**：APP 单独烧录能跑，经 Bootloader 跳转就 HardFault。
- **双核启动顺序错误**：从核先跑、共享资源未初始化，出现随机异常。

## 如何验证

- 看 map：`.ivt` 是否在预期地址、向量表是否对齐、`.data` 的 LMA / VMA、`__StackTop`、HSE 保留区是否被排除。
- 用调试器读 `0x0040_0400` 附近，确认 IVT 标记 `0x5AA55AA5`；读 `0xE000_ED08` 确认 VTOR 的值。
- 在 `Reset_Handler`、`SystemInit`、`main` 打断点，确认执行顺序；双核型号分别看两个核。
- 关闭 / 打开 Cache、调整 SWT、修改链接脚本做对照实验，建立对启动链的直觉。

## 与已有知识的联系

- 相关：[[C 变量存放在哪里：text data bss 栈与堆|C 变量的存放位置]]
- 相关：[[分散加载与链接文件]]
- 相关：[[Bootloader 如何跳转到 APP]]
- 相关：[[FreeRTOS 任务切换：PendSV 与现场出入栈|FreeRTOS 任务切换（MSP/PSP）]]
- 相关：[[volatile 的作用与边界：为什么解决不了缓存一致性|volatile 与 Cache 一致性]]
- 区别：S32K3 由 SBAF / IVT 交接启动；经典 Cortex-M 由硬件直接从 0 地址取向量。Bootloader 跳 APP 则是软件手动设置 MSP / VTOR。

## 还没搞懂的问题

- [ ] 我们用的 RTD 版本里，IVT 的固定偏移和 `.ivt` 段布局具体是什么？向量表复制到 RAM 的开关在哪？
- [ ] S32K3 的 HSE 安全启动流程中，镜像签名校验和 LC 推进的边界在哪里？
- [ ] 双核型号的从核启动 / 调试流程与单核有哪些坑？
- [ ] AB Swap 与 Bootloader 的放置策略（双份 Bootloader vs DFlash）在实际项目中怎么选？

## 参考

- NXP S32K3xx Reference Manual：Boot、IVT、HSE 章节
- AN13388《S32K3 Memories Guide》：Flash / SRAM 映射与 HSE 保留区
- AN13414《S32K1 to S32K3 Migration Guidelines》：启动差异
- NXP RTD 包：`startup_cm7.s`、`system.c`、链接脚本、`boot_header.c`
- 工程 map 文件与 `.ivt` / 向量表段（最直接的依据）
