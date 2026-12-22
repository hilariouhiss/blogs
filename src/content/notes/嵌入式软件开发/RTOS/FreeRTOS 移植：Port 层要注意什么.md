---
type: concept
domain: RTOS
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [RTOS, FreeRTOS, 移植, 中断优先级, SysTick]
source: FreeRTOS Kernel 源码 portable/GCC/ARM_CM4F/port.c、portmacro.h 及其它 port 目录；FreeRTOSConfig.h 模板；FreeRTOS 官方文档（RTOS Cortex-M3/M4/M7 port、interrupt priority）；ARMv7-M Architecture Reference Manual（NVIC 优先级与 BASEPRI）
---
# FreeRTOS 移植：Port 层要注意什么

> [!summary] 一句话
> Port 层就是四样东西——上下文切换的汇编（PendSV / SVC）、临界区宏、堆（`heap_x.c`）和系统节拍配置，再加一个 `FreeRTOSConfig.h`。在 Cortex-M3 / M4 / M7 上最关键的是三件事。PendSV 和 SysTick 必须是最低优先级；`configMAX_SYSCALL_INTERRUPT_PRIORITY` 要写成“左移后的寄存器格式”。比它高的中断不能调 FreeRTOS API；向量表里的 SVC / PendSV / SysTick 必须指向 FreeRTOS 的处理函数。

## 为什么重要

- 移植错了几乎都不是必现问题，而是“偶发 HardFault、偶尔丢一次中断、某些路径上临界区不生效”。
- S32DS 的 RTD 工程自带启动文件和中断配置，往里塞 FreeRTOS 时，向量表挂钩和中断优先级是最容易冲突的两处。
- 读懂 Port 层，才能回答“这个中断能不能调 API”、“tick 设多少合适”这类日常问题。

## 适用条件

- FreeRTOS Kernel v10.x；以 `portable/GCC/ARM_CM4F` 为主要对象（S32K3 的 Cortex-M7 通常用它）
- 工具链：GCC（S32DS）；换编译器必须换对应的 port 目录（内联汇编语法不同）
- 中断优先级位数由器件头文件的 `__NVIC_PRIO_BITS` 决定，以 S32K3 的头文件为准

## 1. Port 层由哪些文件组成

| 文件 | 职责 |
| --- | --- |
| `portable/GCC/ARM_CM4F/port.c` | `pxPortInitialiseStack()`（伪造初始栈帧）、`xPortStartScheduler()`、`vPortSetupTimerInterrupt()`、`vPortEnterCritical()` / `vPortExitCritical()`、`vPortValidateInterruptPriority()` |
| `portmacro.h` | `portYIELD()`、`portENTER_CRITICAL()`、`portDISABLE_INTERRUPTS()`、`portTICK_PERIOD_MS` 等宏，以及 NVIC / SCB 寄存器地址 |
| `portasm.c`（较新版本把汇编拆出来） | SVC 和 PendSV 的处理函数 |
| `portable/MemMang/heap_x.c` | `pvPortMalloc()` / `vPortFree()` |
| `FreeRTOSConfig.h`（用户编写） | 所有 `config*` 开关 |

不管哪个 port，内核要求的接口是同一套：

| 类别 | 必须提供 |
| --- | --- |
| 上下文 | `pxPortInitialiseStack()`、启动首个任务、`portYIELD()`、PendSV 处理函数 |
| 临界区 | `portENTER_CRITICAL()` / `portEXIT_CRITICAL()`、`portSET_INTERRUPT_MASK_FROM_ISR()` / `portCLEAR_INTERRUPT_MASK_FROM_ISR()` |
| 中断合法性检查 | `portASSERT_IF_INTERRUPT_PRIORITY_INVALID()` |
| 节拍 | `vPortSetupTimerInterrupt()`、`configTICK_RATE_HZ` |
| 堆 | `pvPortMalloc()` / `vPortFree()`，或全部静态创建 |
| 类型和常量 | `portSTACK_TYPE`、`portBASE_TYPE`、`portTICK_PERIOD_MS`、`portBYTE_ALIGNMENT` |

**把三个处理函数挂到向量表**：SVC、PendSV、SysTick 的异常处理函数必须指向 FreeRTOS 的实现。两种做法，只能选一种：

```c
/* 做法一（推荐）：FreeRTOSConfig.h 里用宏改名，启动文件不动 */
#define vPortSVCHandler      SVC_Handler
#define xPortPendSVHandler   PendSV_Handler
#define xPortSysTickHandler  SysTick_Handler
```

做法二是直接改启动文件的向量表。RTD 工程里 SysTick 可能已被别的模块占用，三份实现抢同一个向量表项时，后链接进来的那个生效，另一个静默失效。

## 2. PendSV / SysTick 的优先级：为什么必须是最低

`xPortStartScheduler()` 里有这么几行：

```c
portNVIC_SYSPRI2_REG |= portNVIC_SVC_PRI;      /* SVC：  SHPR2[31:24] */
portNVIC_SYSPRI3_REG |= portNVIC_PENDSV_PRI;   /* PendSV：SHPR3[23:16] */
portNVIC_SYSPRI3_REG |= portNVIC_SYSTICK_PRI;  /* SysTick：SHPR3[31:24] */
```

三个都写成 `configKERNEL_INTERRUPT_PRIORITY`，即最低优先级（数值最大）。

| 异常 | 为什么最低 | 设高了会怎样 |
| --- | --- | --- |
| PendSV | 任务切换必须等所有 ISR 结束；运行期间还要允许高优先级中断嵌套 | 抢占正在执行的 ISR，在中断嵌套中途切任务，现场错乱 |
| SysTick | tick 只是“请求切换”，和 PendSV 同级即可 | tick 抢占系统调用级的 ISR，延长那些中断的延迟 |
| SVC | 只在启动时用一次，惯例上同级 | 影响不大 |

用“或”赋值而不是直接赋值，是因为寄存器里只有高几位有效，低位读回为 0。

## 3. 临界区：BASEPRI、PRIMASK 与 `configMAX_SYSCALL_INTERRUPT_PRIORITY`

### 两个关键配置值

| 配置 | 含义 | 用在哪 |
| --- | --- | --- |
| `configKERNEL_INTERRUPT_PRIORITY` | 最低优先级（数值最大） | PendSV / SysTick |
| `configMAX_SYSCALL_INTERRUPT_PRIORITY` | **能调 FreeRTOS API 的中断里，优先级最高的那个** | 临界区屏蔽的门槛 |

规则只有一句：**优先级数值小于它的中断，不受 FreeRTOS 临界区影响，也不能调任何 FreeRTOS API（包括 `...FromISR`）。**

### 必须写成“左移后的寄存器格式”

NVIC 的优先级寄存器是 8 位，只有高 `__NVIC_PRIO_BITS` 位有效。两个配置值都要按寄存器里的实际位模式来写，标准写法：

```c
/* configPRIO_BITS 来自器件头文件 */
#define configPRIO_BITS                                __NVIC_PRIO_BITS
#define configLIBRARY_LOWEST_INTERRUPT_PRIORITY         15
#define configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY     5

#define configKERNEL_INTERRUPT_PRIORITY \
    ( configLIBRARY_LOWEST_INTERRUPT_PRIORITY << ( 8 - configPRIO_BITS ) )

#define configMAX_SYSCALL_INTERRUPT_PRIORITY \
    ( configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY << ( 8 - configPRIO_BITS ) )
```

4 位优先级时，逻辑优先级 5 要写成 `5 << 4 = 0x50`。直接写 `5` 是最常见的错误，而且不会报任何错。

### 两种屏蔽方式

| 内核 | 临界区用的寄存器 | 效果 |
| --- | --- | --- |
| Cortex-M3 / M4 / M7（`ARM_CM4F`） | **BASEPRI** 抬到 `configMAX_SYSCALL_INTERRUPT_PRIORITY` | 只屏蔽系统调用级及以下，更高优先级的中断照常运行 |
| Cortex-M0 / M0+（`ARM_CM0`） | **PRIMASK**（关全部中断） | 没有 BASEPRI 可用 |

CM4F port 的 `taskENTER_CRITICAL()` 还带一个嵌套计数 `uxCriticalNesting`，可以嵌套，退出到最外层才恢复中断。

### 优先级分组

Cortex-M 的 `AIRCR.PRIGROUP` 把优先级位拆成“抢占”和“子优先级”两部分。NVIC 嵌套只看抢占部分，FreeRTOS 的比较也只对“全部位都是抢占位”的情况成立，所以**把实现的位全设成抢占优先级、不划分子优先级**。`vPortValidateInterruptPriority()` 会检查这一点。

优先级位数少的芯片要提前规划：如果只实现 2 位，一共 4 级，留给“可调 API”和“不可调 API”的档位很少，所有外设中断都得挤在门槛之下。

### ISR 里的临界区

```c
UBaseType_t saved = taskENTER_CRITICAL_FROM_ISR();
/* ... */
taskEXIT_CRITICAL_FROM_ISR( saved );
```

任何形式的临界区都要短：不要在里面 `printf`、延时或调用可能阻塞的 API。

## 4. 系统节拍：SysTick 怎么配、频率怎么选

`vPortSetupTimerInterrupt()` 做的事：

```c
portNVIC_SYSTICK_LOAD_REG =
    ( configSYSTICK_CLOCK_HZ / configTICK_RATE_HZ ) - 1UL;
portNVIC_SYSTICK_CURRENT_VALUE_REG = 0UL;
portNVIC_SYSTICK_CTRL_REG = ( portNVIC_SYSTICK_CLK_BIT
                            | portNVIC_SYSTICK_INT_BIT
                            | portNVIC_SYSTICK_ENABLE_BIT );
```

- SysTick 是 **24 位**向下计数器，重载值不能超过 `0xFFFFFF`。
- `configCPU_CLOCK_HZ` 必须等于调度器启动那一刻的内核时钟。时钟树要在 `vTaskStartScheduler()` **之前**配好，否则所有延时按比例偏差。见 [[时钟树怎么读：时钟源、PLL、分频与外设功能时钟]]。
- `configSYSTICK_CLOCK_HZ` 默认等于 `configCPU_CLOCK_HZ`（SysTick 用内核时钟）。

### 节拍频率怎么选

| `configTICK_RATE_HZ` | 好处 | 代价 |
| --- | --- | --- |
| 100 Hz | tick 开销小 | 延时分辨率只有 10 ms |
| 1000 Hz（最常见） | 1 ms 分辨率，开销通常可接受 | tick 是固定开销，与负载无关 |
| 更高（几 kHz 以上） | 细粒度超时 | 中断开销线性上升，可能明显占用 CPU |

- 换算一律用 `pdMS_TO_TICKS()`，`portTICK_PERIOD_MS` 是 `1000 / configTICK_RATE_HZ`。
- `configUSE_16_BIT_TICKS = 0`（用 32 位）：16 位 tick 在 1 kHz 下约 65 秒就回绕。
- **低功耗**：低功耗模式下 SysTick 可能停走。用 `configUSE_TICKLESS_IDLE = 2` 并自己实现 `portSUPPRESS_TICKS_AND_SLEEP()`。唤醒通常用 LPTMR 或 RTC，见 [[电源与复位如何工作：BOR、低功耗模式与复位原因]]。

### 调度器启动的顺序

从 `vTaskStartScheduler()` 到第一个任务开始运行，依次做下面这几件事：

```
vTaskStartScheduler()
  ├─ 创建空闲任务（和定时器任务）
  └─ xPortStartScheduler()
       ├─ 检查 configMAX_SYSCALL_INTERRUPT_PRIORITY 的合法性
       ├─ 设 SVC / PendSV / SysTick 为最低优先级
       ├─ vPortSetupTimerInterrupt()
       └─ prvPortStartFirstTask()  → svc 0 → 第一个任务开始运行
```

## 5. 堆的对接

选 `heap_1`～`heap_5` 中的一个加入工程，提供 `pvPortMalloc()` / `vPortFree()`；或者全静态创建。细节见 [[FreeRTOS 内存管理：heap4、内存池与队列内存]]。和移植直接相关的只有三点：

- `configTOTAL_HEAP_SIZE` 要和链接脚本的 RAM 预算对得上。
- 静态创建时必须提供 `vApplicationGetIdleTaskMemory()`（以及用到软件定时器时的 `vApplicationGetTimerTaskMemory()`）。
- `portBYTE_ALIGNMENT` 是 8，静态创建的栈缓冲区必须 8 字节对齐。

## 6. 不同内核的移植差异

| 内核 | Port 目录（GCC） | 临界区 | 软件保存的寄存器 | 要点 |
| --- | --- | --- | --- | --- |
| Cortex-M0 / M0+ | `ARM_CM0` / `ARM_CM0+` | PRIMASK | R4–R11（v6-M 不能一次压多个，逐个压） | 没有 BASEPRI、没有独占访问指令 |
| Cortex-M3 | `ARM_CM3` | BASEPRI | R4–R11 | 无 FPU；可用位图优化选任务 |
| Cortex-M4F / M7 | `ARM_CM4F`；`ARM_CM7/r0p1` 针对早期版本的勘误 | BASEPRI | R4–R11 + S16–S31 | FPU：惰性压栈、8 字节栈对齐、`vPortTaskUsesFPU()` |
| Cortex-M23 / M33（v8-M） | `ARM_CM23` / `ARM_CM33`（有 TrustZone 变体） | BASEPRI | 同上，多出安全 / 非安全两套栈 | 栈界限寄存器 `MSPLIM` / `PSPLIM` |
| RISC-V | `GCC/RISC-V`（按指令集扩展再分子目录） | 清 `mstatus.MIE` | 全部由软件保存，没有硬件自动压栈 | 目录必须和 RV32I / M / A / C 扩展匹配 |
| POSIX 模拟 | `ThirdParty/GCC/Posix` | 互斥量 / 条件变量 | 不需要 | 桌面上的单元测试 |

FPU 相关的三个要点（都在 `ARM_CM4F` port）：

- `configUSE_TASK_FPU_SUPPORT = 1`：任务用浮点之前要调 `vPortTaskUsesFPU()`；`2`：任何任务都可以直接用。
- 编译选项 `-mfpu`、`-mfloat-abi` 决定了编译器会不会偷偷用 FPU（hard-float ABI 下 `printf("%f")` 的参数走浮点寄存器）。
- 任务栈要多留约 50 个字给浮点上下文，见 [[FreeRTOS 任务切换：PendSV 与现场出入栈]]。

## 常见坑

- **三个处理函数没挂上向量表**：第一个任务能跑，但 `vTaskDelay()` 之后再也不醒，或者任务根本不切换。
- **PendSV / SysTick 不是最低优先级**：偶发 HardFault，或某些中断的响应时间莫名变长。
- **`configMAX_SYSCALL_INTERRUPT_PRIORITY` 写成未左移的值**：门槛完全不对，且不报错。
- **高优先级中断里调了 API**：开了 `configASSERT` 会停在 `vPortValidateInterruptPriority()`；没开就静默破坏内核。
- **`configCPU_CLOCK_HZ` 和实际时钟不符**：先启动调度器再改时钟是典型原因。
- **FPU 任务没按 port 要求声明**：浮点寄存器偶发丢失。
- **`configASSERT` 没定义**：上面所有错误都变成静默的。移植阶段一定要打开：
  ```c
  #define configASSERT( x )  if( ( x ) == 0 ) { __disable_irq(); for( ;; ); }
  ```
- **静态栈缓冲区没对齐到 8 字节**。
- **低功耗下 SysTick 停走**：时间丢失，超时全部错乱。

## 如何验证

- 读系统异常优先级寄存器：`SCB->SHP[10]`（PendSV）、`SCB->SHP[11]`（SysTick）、`SCB->SHP[12]`（SVC），都应该等于最低优先级。也可以直接看 `0xE000_ED20` 和 `0xE000_ED24`。
- 读 `SysTick->LOAD`，乘以 `configTICK_RATE_HZ` 是否等于 `configSYSTICK_CLOCK_HZ`；再用 GPIO 翻转量一个 tick 的真实周期。
- 打开 `configASSERT`，把每条用到 FreeRTOS API 的中断都触发一遍。
- 在 `vPortValidateInterruptPriority()` 下断点，触发各 ISR，确认没有命中。
- 用逻辑分析仪量中断到任务的最大延迟，确认 tick 频率和节拍配置对实时性指标的影响。

## 与已有知识的联系

- 相关：FreeRTOS 任务切换：PendSV 与现场出入栈——PendSV 里具体做了什么
- 相关：[[FreeRTOS 调度过程与调度链表]]——tick 到了之后调度器做什么
- 相关：FreeRTOS 内存管理：heap4、内存池与队列内存——堆的选型和 RAM 预算
- 相关：[[FreeRTOS 队列唤醒与摇尾操作]]——ISR 里为什么需要 `pxHigherPriorityTaskWoken`
- 相关：[[S32K3 上电启动流程：从 SBAF 与 IVT 到 main]]——向量表、VTOR，以及 SysTick 的时钟来自内核时钟
- 相关：[[CPU 如何访问外设：总线、地址映射与外设寄存器]]——NVIC、SCB、SysTick 都在 PPB 区
- 区别：移植讲“让 RTOS 在这颗芯片上正确地跑起来”；调度和切换讲“跑起来之后它怎么工作”。

## 还没搞懂的问题

- [ ] S32K3 的 `__NVIC_PRIO_BITS` 是多少？工程里各中断的优先级怎么分配的？有没有落在门槛之上的？
- [ ] RTD 工程的 SysTick 给谁用了？和 FreeRTOS 的节拍有没有冲突？
- [ ] S32K3 用的 Cortex-M7 版本需不需要 `ARM_CM7/r0p1` 那个 port？
- [ ] 低功耗模式下 SysTick 的行为是什么？需不需要 tickless？

## 参考

- FreeRTOS Kernel 源码：`portable/GCC/ARM_CM4F/port.c`、`portmacro.h`、`portasm.c`，以及 `portable/` 下其它 port
- FreeRTOS 官方文档：RTOS Cortex-M3 / M4 / M7 port、Interrupt Priority、FreeRTOSConfig.h
- ARMv7-M Architecture Reference Manual：NVIC 优先级、BASEPRI、PRIGROUP
- 器件头文件中的 `__NVIC_PRIO_BITS`
