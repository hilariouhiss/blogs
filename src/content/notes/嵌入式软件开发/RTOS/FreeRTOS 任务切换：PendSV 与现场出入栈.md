---
type: concept
domain: RTOS
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [RTOS, FreeRTOS, Cortex-M, PendSV, 上下文切换]
source: FreeRTOS Kernel 源码 portable/GCC/ARM_CM4F（port.c、portasm.c、portmacro.h）与 tasks.c 的 pxPortInitialiseStack；ARMv7-M Architecture Reference Manual（异常进入与返回、EXC_RETURN）；《Mastering the FreeRTOS Real Time Kernel》
---
# FreeRTOS 任务切换：PendSV 与现场出入栈

> [!summary] 一句话
> Cortex-M 上任务用 PSP、异常用 MSP。`portYIELD()` 只是把 ICSR 的 PENDSVSET 置 1，真正的切换在 PendSV（优先级最低的异常）里完成。硬件自动把 8 个寄存器压到任务的 PSP 栈，软件再压 R4–R11（用了 FPU 的任务再加 S16–S31），把栈顶存进 TCB。`vTaskSwitchContext()` 选出下一个任务，再逆序弹出。

## 为什么重要

- 任务切换是 RTOS 和裸机最本质的区别，也是“偶发 HardFault、浮点结果错乱、栈溢出”这类问题的源头。
- 调试 RTOS 问题时，看懂一个任务的栈帧，就知道它被切出去时停在哪、用了多少栈。
- 移植、栈大小估算、上下文切换耗时评估，都建立在这篇的基础上。

## 适用条件

- 内核：Cortex-M3 / M4 / M7，以 `portable/GCC/ARM_CM4F` port 为准（S32K3 的 M7 通常也用它）
- FreeRTOS Kernel v10.x（具体行号和变量名随版本略有差异）
- 工具链：GCC（S32DS）；寄存器名沿用 CMSIS

## 1. 为什么用 PendSV，而不在 SysTick 里直接切

三个理由，一个比一个重要：

1. **切换必须发生在所有中断处理完之后。** 在 SysTick 里直接切，切换可能打断正在执行的 ISR。中断嵌套还没返回就换了任务，未完成的 ISR 和新任务的栈对不上，异常返回链就乱了。
2. **PendSV 是可挂起的。** 置 PENDSVSET 之后，如果还有别的中断在跑或在排队，它就一直等着，等全部结束才执行。多个中断都请求切换，只切一次。
3. **PendSV 优先级最低。** 它执行期间中断是开着的（BASEPRI 只挡住系统调用级），高优先级中断照常嵌套，不会因为切换而增加中断延迟。

`portYIELD()` 的实质就是往 ICSR（`0xE000_ED04`）的 bit 28 写 1：

```c
#define portNVIC_INT_CTRL_REG   ( *( ( volatile uint32_t * ) 0xe000ed04 ) )
#define portNVIC_PENDSVSET_BIT  ( 1UL << 28UL )

#define portYIELD()                                      \
    {                                                    \
        portNVIC_INT_CTRL_REG = portNVIC_PENDSVSET_BIT;  \
        __dsb( portSY_FULL_READ_WRITE );                 \
        __isb( portSY_FULL_READ_WRITE );                 \
    }
```

SVC 只在启动第一个任务时用一次（`prvPortStartFirstTask()` 里的 `svc 0`）。

## 2. 硬件自动压栈：8 个寄存器

任何异常进入时，硬件自动把 8 个寄存器压进**当前使用的栈**（任务用 PSP 就压 PSP）。压完之后任务的栈长这样：

```
高地址
┌───────────────────────┐  ← PSP（进入异常前）
│  xPSR                 │
│  PC（返回地址）        │
│  LR（被改写为 EXC_RETURN）│
│  R12                  │
│  R3                   │
│  R2                   │
│  R1                   │
│  R0                   │  ← PSP（进入异常后）
└───────────────────────┘
低地址
```

四个要点：

- **LR 被硬件改写成 EXC_RETURN**，一个高地址形式的特殊值，告诉异常返回时该回到哪种模式、用哪个栈：

  | EXC_RETURN | 含义 |
  | --- | --- |
  | `0xFFFFFFF1` | 回 Handler 模式，用 MSP |
  | `0xFFFFFFF9` | 回 Thread 模式，用 MSP |
  | `0xFFFFFFFD` | 回 Thread 模式，用 PSP（FreeRTOS 的任务就是这种） |
  | bit 4 = 0 | 扩展帧，带 FPU 寄存器 |

- **8 字节对齐**由硬件保证：进入前 SP 不在 8 字节边界上时，硬件垫一个字，并在 xPSR 的 bit 9 记录“垫过”。
- **FPU 是惰性压栈**：任务用过 FPU 后，硬件会在栈帧里多留出 S0–S15 和 FPSCR 的位置，但先不真的写，等 ISR 里真用了 FPU 再写。多数中断不碰浮点，省下了这段时间。
- 这 8 个是“调用者保存”的寄存器。硬件只保它们，是因为异常对被中断的代码必须透明。

## 3. 软件保存：R4–R11 和 FPU 寄存器

R4–R11 是“被调用者保存”的寄存器，编译器假定它们跨函数调用不变。硬件不压它们，但切换到新任务后新任务会覆盖，所以必须由 PendSV 的软件压：

- **压什么**：R4–R11。用了 FPU 的任务还要压 S16–S31，也就是 FPU 里“被调用者保存”的那一半。判断依据是 `EXC_RETURN` 的 bit 4 为 0。
- **压到哪**：压在**任务自己的栈**上，紧挨着硬件帧的下方，不是什么全局数组。压完把新的栈顶写回 `pxCurrentTCB->pxTopOfStack`。
- **不用管的**：MSP（中断栈独立，切换不碰它）、CONTROL（任务保持用 PSP）。

ARM_CM4F port 的 PendSV 骨架（略去细节，保留结构）：

```asm
xPortPendSVHandler:
    mrs    r0, psp
    ldr    r3, =pxCurrentTCB
    ldr    r2, [r3]
    tst    r14, #0x10              ; EXC_RETURN bit 4：这个任务用 FPU 吗
    it     eq
    vstmdbeq r0!, {s16-s31}        ; 用：先压 S16–S31
    stmdb  r0!, {r4-r11}           ; 压 R4–R11
    str    r0, [r2]                ; 栈顶写回 TCB

    stmdb  sp!, {r3, r14}          ; 在 MSP 上暂存 TCB 指针和 EXC_RETURN
    mov    r0, #configMAX_SYSCALL_INTERRUPT_PRIORITY
    msr    basepri, r0             ; 屏蔽系统调用级中断
    dsb
    isb
    bl     vTaskSwitchContext      ; 选出下一个任务
    mov    r0, #0
    msr    basepri, r0             ; 恢复
    ldmia  sp!, {r3, r14}

    ldr    r1, [r3]                ; 新任务的栈顶
    ldr    r0, [r1]
    ldmia  r0!, {r4-r11}           ; 弹 R4–R11
    tst    r14, #0x10
    it     eq
    vldmiaeq r0!, {s16-s31}
    msr    psp, r0
    bx     r14                     ; 异常返回：硬件弹出 R0–R3、R12、LR、PC、xPSR
```

切换的开销就是两次访存：不用 FPU 时每次 16 个字（64 字节）；用 FPU 时约 50 个字（200 字节）。估算任务栈时，除了任务自己的调用深度，还要加上这一份。

## 4. 完整流程：从 yield 到新任务运行

```
任务 A：vTaskDelay(n)
  └─ A 被挂到延时链表，置为阻塞
  └─ portYIELD_WITHIN_API() → ICSR.PENDSVSET = 1
        │
        ▼  （此刻没有别的中断在跑，或都跑完了）
PendSV_Handler
  ├─ 压 A 的硬件帧（其实进入时已压）、R4–R11 → 存进 A 的 TCB
  ├─ vTaskSwitchContext()：选出任务 B
  └─ 弹 B 的 R4–R11、设 PSP = B 的栈顶
        │
        ▼  bx r14（异常返回）
硬件弹出 B 的 R0–R3、R12、LR、PC、xPSR
  └─ B 从它上次被切出的那条指令继续执行
```

几秒后 n 个 tick 到期，SysTick 把 A 重新挂回就绪链表并请求切换，同样的流程再走一遍，只是方向反过来。

## 5. 第一个任务：栈是“伪造”出来的

新任务从来没被中断过，没有“硬件帧”可弹。所以 `xTaskCreate()` 调用 `pxPortInitialiseStack()` 手工搭一个**长得像被切出过**的栈：

```
高地址（分配时的栈顶，8 字节对齐）
┌──────────────────────────┐
│  R11 … R4（初值 0）       │
│  xPSR = 0x01000000       │  ← Thumb 位必须为 1
│  PC   = 任务函数地址       │
│  LR   = prvTaskExitError │  ← 任务函数"返回"时的落点
│  R12 = 0                 │
│  R3–R0 = 0               │
└──────────────────────────┘  ← pxTopOfStack
低地址
```

然后 PendSV 的后半段对这个栈“恢复”：弹 R4–R11、设 PSP、`bx r14`，硬件弹出 PC 和 xPSR，任务就开始跑了。

两个容易忽略的初值：

- **xPSR 的 bit 24（Thumb 位）必须是 1**，否则异常返回时 PC 的地址被当成 ARM 指令，立刻 INVSTATE（UsageFault）。
- **LR 指向一个错误处理函数**。任务函数不应该 `return`，万一返回了就掉进那里（死循环或断言），而不是跳到不知道哪里去。

启动第一个任务走的是 SVC：`vPortSVCHandler()` 取出 0 号任务的栈，恢复 R4–R11，把 CONTROL 切到 PSP，异常返回。

## 6. 切换过程中来了中断怎么办

- PendSV 里只把 BASEPRI 抬到系统调用级，**更高优先级的中断照常运行**（但它们不能调 FreeRTOS API）。
- 嵌套进来的中断压 MSP，任务的现场在 PSP 栈里，两边互不干扰；中断返回后 PendSV 从断的地方继续。
- ISR 里 `portYIELD_FROM_ISR()` 只是置 PENDSVSET。ISR 返回时若 PendSV 还挂着，硬件用**尾链**（tail-chaining）直接进 PendSV，省掉一次出栈入栈。
- **调度器被挂起时**（`vTaskSuspendAll()`），`vTaskSwitchContext()` 不换任务，切换推迟到恢复之后。
- **在临界区里 yield**，PendSV 被 BASEPRI 挡住，出了临界区才切。看到“yield 没立刻生效”是正常现象。

## 常见坑

- **自己改 port 或初始栈时 Thumb 位没置**：第一个任务一跑就 UsageFault。
- **栈没 8 字节对齐**：不用 FPU 时可能没事，一开 FPU 或用到 64 位访问就偶发 HardFault。
- **任务用了浮点却没按 port 的要求声明**：S16–S31 没保存，浮点结果偶发出错。hard-float ABI 下 `printf("%f")` 这种隐式使用也算。见 [[FreeRTOS 移植：Port 层要注意什么]]。
- **在任务里把 CONTROL 改回 MSP**：任务和中断共用一个栈，切换时现场全乱。
- **PendSV 被饿死**：某个高优先级 ISR 一直不停，PendSV 没机会跑，低优先级任务“卡死”但中断看起来正常。
- **在 PendSV 里打断点**：此刻正在切换，调试器显示的调用栈是乱的。看 PSP、R14 和 `pxCurrentTCB->pcTaskName` 更可靠。
- **栈溢出**：压栈压到了相邻任务的栈或 TCB。heap_4 里相邻任务的栈和 TCB 是紧挨着分配的，见 [[FreeRTOS 内存管理：heap4、内存池与队列内存]]。

## 如何验证

- 在 PendSV 入口打断点：R0 是 PSP，R14 是 EXC_RETURN，`pxCurrentTCB->pxTopOfStack` 是刚被切出任务的栈顶。两次命中之间打印 `pxCurrentTCB->pcTaskName`，看切换顺序对不对。
- 手动解析一个任务的栈：从它 TCB 的 `pxTopOfStack` 往高地址读 8 个字，第 6、7 个是它被切出时的 PC 和 xPSR，用 `info symbol` 查它停在哪。
- 量切换耗时：PendSV 入口拉高一个 GPIO、出口拉低，用逻辑分析仪测脉宽，见 [[如何用逻辑分析仪抓偶发问题：采样率、协议解码与 GPIO 打点]]。
- 栈水位：`uxTaskGetStackHighWaterMark()`，跑完最坏路径后看余量。

## 与已有知识的联系

- 相关：FreeRTOS 移植：Port 层要注意什么——PendSV 的优先级为什么必须最低，handler 怎么挂到向量表
- 相关：[[FreeRTOS 调度过程与调度链表]]——`vTaskSwitchContext()` 是怎么选出下一个任务的
- 相关：[[C 变量存放在哪里：text data bss 栈与堆]]——MSP 和 PSP 分别在哪、谁用
- 相关：[[S32K3 上电启动流程：从 SBAF 与 IVT 到 main]]——向量表里的 PendSV_Handler 项必须指向 FreeRTOS 的处理函数
- 区别：本篇讲“怎么切”；调度笔记讲“切给谁”；移植笔记讲“切换依赖哪些配置才对”。

## 还没搞懂的问题

- [ ] 我们用的内核版本里，PendSV 汇编在 `port.c` 还是 `portasm.c`？和这篇的骨架有没有差别？
- [ ] 工程的 `configUSE_TASK_FPU_SUPPORT` 设的多少？哪些任务实际用了浮点？
- [ ] 实测的上下文切换耗时是多少？对最坏中断延迟的贡献有多大？

## 参考

- FreeRTOS Kernel 源码：`portable/GCC/ARM_CM4F/port.c`、`portasm.c`、`portmacro.h`，`tasks.c` 的 `pxPortInitialiseStack()`
- ARMv7-M Architecture Reference Manual：Exception Entry 与 Exception Return、EXC_RETURN
- 《Mastering the FreeRTOS Real Time Kernel》：上下文切换章节
- Cortex-M7 Generic User Guide：惰性压栈（Lazy context save）
