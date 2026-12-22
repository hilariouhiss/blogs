---
type: concept
domain: RTOS
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [RTOS, FreeRTOS, 调度, 链表, 时间片]
source: FreeRTOS Kernel 源码 tasks.c（xTaskIncrementTick、vTaskSwitchContext、taskSELECT_HIGHEST_PRIORITY_TASK）、task.h、list.c；portmacro.h 的 portGET_HIGHEST_PRIORITY；《Mastering the FreeRTOS Real Time Kernel》
---
# FreeRTOS 调度过程与调度链表

> [!summary] 一句话
> FreeRTOS 给每个优先级维护一条就绪链表。链表数组是 `pxReadyTasksLists[]`，再用 `uxTopReadyPriority` 记录“哪些优先级有就绪任务”。选下一个任务是“找最高位 → 取该链表的下一项”，和任务数无关。同优先级靠每次 tick 把链表游标往前挪一步实现时间片轮转，高优先级任务一变就绪就抢占。

## 为什么重要

- 解释三类现象都要靠它：高优先级任务为什么没“立刻”跑、`vTaskDelay(1)` 为什么有时不到 1 ms、空闲任务为什么被饿死。
- RTOS 出问题时，看懂任务挂在哪条链表上，就知道它处于什么状态、在等什么。
- 给任务分配优先级和栈大小之前，得先知道调度器是怎么选任务的。

## 适用条件

- FreeRTOS Kernel v10.x；`configUSE_PREEMPTION = 1`、`configUSE_TIME_SLICING = 1`（默认）
- 与内核无关的通用部分对任何 port 成立；位图优化依赖 Cortex-M3 / M4 / M7 的 CLZ 指令

## 1. 数据结构：任务怎么被串起来

### 链表和链表项

FreeRTOS 的所有调度状态都用同一种双向循环链表表示：

```c
typedef struct xLIST {                /* 链表 */
    volatile UBaseType_t uxNumberOfItems;
    ListItem_t *          pxIndex;    /* 游标：轮转时每次走一步 */
    MiniListItem_t        xListEnd;   /* 哨兵节点 */
} List_t;

typedef struct xLIST_ITEM {           /* 链表项：嵌在 TCB 里的节点 */
    TickType_t   xItemValue;          /* 排序键 */
    ListItem_t * pxNext, *pxPrevious;
    void *       pvOwner;             /* 指回所属的 TCB */
    void *       pvContainer;         /* 当前挂在哪条链表上 */
} ListItem_t;
```

### TCB 里的两个链表项

每个任务控制块里有**两个**链表项，分工明确：

| 链表项 | 表示 | 会挂在哪 |
| --- | --- | --- |
| `xStateListItem` | 任务处于什么状态 | 就绪链表、延时链表、挂起链表 |
| `xEventListItem` | 任务在等什么事件 | 队列 / 信号量的等待链表、事件组的等待链表 |

一个阻塞在队列上、带超时的任务同时在两条链表上：延时链表管“什么时候超时”，队列的等待链表管“事件来了叫我”。谁先到谁摘，另一边一看节点已经不在链表上，就知道任务已经被唤醒了。

调试技巧：v10.x 的 TCB 没有“状态枚举”，任务的状态完全由 `xStateListItem.pvContainer` 指向谁决定。GDB 里看这个指针，比看任何标志都准。

### 几条关键的链表

| 链表 | 用途 | 排序方式 |
| --- | --- | --- |
| `pxReadyTasksLists[prio]` | 每个优先级一条就绪链表 | 不排序，尾插 |
| `pxDelayedTaskList` / `pxOverflowDelayedTaskList` | 延时中、或带超时阻塞的任务 | 按唤醒时刻升序 |
| `xPendingReadyList` | 调度器挂起期间变就绪的任务 | 不排序 |
| `xSuspendedTaskList` | 被 `vTaskSuspend()` 的任务 | 不排序 |
| `xTasksWaitingTermination` | 已删除、等空闲任务回收的任务 | 不排序 |

### 优先级位图

`uxTopReadyPriority` 有两种实现，取决于 `configUSE_PORT_OPTIMISED_TASK_SELECTION`：

| | 通用实现（0） | 优化实现（1，Cortex-M3 / M4 / M7） |
| --- | --- | --- |
| `uxTopReadyPriority` 的含义 | 一个数：当前最高的“有就绪任务”的优先级 | 一个位图：每一位对应一个优先级 |
| 任务入就绪 | 取 max | 置位：`uxTopReadyPriority \|= ( 1 << prio )` |
| 该优先级链表清空 | 向下找下一个非空的 | 清位：`uxTopReadyPriority &= ~( 1 << prio )` |
| 选最高优先级 | 从当前值往下逐级试 | 一条 CLZ：`( 31 - __clz( uxTopReadyPriority ) )` |
| 限制 | 无 | `configMAX_PRIORITIES ≤ 32` |

优化实现把“找最高优先级”压成一条指令，调度时间和任务数量无关。

## 2. 下一个任务怎么选

`vTaskSwitchContext()` 每次切换做四件事：断言不在中断里、栈溢出检查、选出下一个任务、调用 trace 钩子。选任务那一步是：

```c
taskSELECT_HIGHEST_PRIORITY_TASK();       /* 位图找最高优先级 */
listGET_OWNER_OF_NEXT_ENTRY( pxCurrentTCB, &( pxReadyTasksLists[ prio ] ) );
```

`listGET_OWNER_OF_NEXT_ENTRY` 就是“游标走一步”：

```c
pxList->pxIndex = pxList->pxIndex->pxNext;
if ( pxList->pxIndex == &( pxList->xListEnd ) ) {      /* 跳过哨兵 */
    pxList->pxIndex = pxList->pxIndex->pxNext;
}
pxCurrentTCB = pxList->pxIndex->pvOwner;
```

而新变就绪的任务用 `vListInsertEnd` 插在**游标前面**，也就是“队尾”——它要等游标转一圈才轮到自己。两件事合起来就是时间片轮转。

抢占式调度体现在每个让任务变就绪的地方：

```c
prvAddTaskToReadyList( pxTCB );                         /* 挂到就绪链表尾 */
if( pxTCB->uxPriority > pxCurrentTCB->uxPriority ) {    /* 比当前任务高 */
    xYieldPending = pdTRUE;                             /* 请求切换 */
}
```

时间片则体现在 tick 里：`xTaskIncrementTick()` 发现当前优先级的就绪链表里有不止一个任务、且开了 `configUSE_TIME_SLICING`，就请求一次切换。

## 3. 从 SysTick 到切换的完整链路

下面这张图把 SysTick 中断到 PendSV 切换的每一步都列出来：

```
SysTick 中断
  └─ xPortSysTickHandler()
       └─ xTaskIncrementTick()
            ├─ 调度器挂起中？→ uxPendedTicks++，直接返回
            ├─ xTickCount++；回绕时交换两条延时链表
            ├─ 把到期的任务从延时链表摘下，挂到就绪链表
            │     └─ 优先级高于当前任务 → xSwitchRequired = pdTRUE
            └─ 当前优先级有多个就绪任务（时间片到期）→ xSwitchRequired = pdTRUE
       └─ 返回 pdTRUE → portYIELD() → 挂起 PendSV
            └─ PendSV_Handler → vTaskSwitchContext() → 切换（见任务切换笔记）
```

两条对应的路径：

```
任务主动阻塞：vTaskDelay(n)
  → vTaskSuspendAll() → 挂到延时链表 → xTaskResumeAll() → portYIELD_WITHIN_API()

事件唤醒：xQueueSend() 发现有人在等数据
  → xTaskRemoveFromEventList() → 对方进就绪链表 → 若优先级更高 → 挂起 PendSV
```

## 4. 任务状态与迁移

FreeRTOS 没有给任务存“状态”字段，状态是“挂在哪条链表上”的自然结果：

```
                xTaskCreate()
                     │
                     ▼
      ┌─────────► 就绪 ◄───────────────┐
      │            │ ▲                 │
  被抢占 /        │ │ 被更高优先级       │ 超时到期 /
  时间片到        ▼ │ 抢占             │ 等的事件发生
               运行 ─┴──► 阻塞 ────────┘
                 │       （延时链表 + 事件链表）
                 │ vTaskSuspend           ▲ vTaskSuspend（任何状态都可）
                 ▼                        │
               挂起 ◄────────────────────┘
                 │ vTaskResume
                 └──────► 就绪

  运行 ──vTaskDelete()──► 删除（栈和 TCB 由空闲任务回收）
```

| 状态 | 挂在哪 | 何时离开 |
| --- | --- | --- |
| 运行 | 就绪链表上，且 `pxCurrentTCB` 指向它 | 被抢占、阻塞、挂起 |
| 就绪 | `pxReadyTasksLists[prio]` | 被选中 |
| 阻塞 | `pxDelayedTaskList`（+ 某个事件链表） | 超时或事件发生 |
| 挂起 | `xSuspendedTaskList` | `vTaskResume()` |

**空闲任务**优先级为 0，没有任何任务可跑时运行。它负责回收被删除任务的栈和 TCB、执行空闲钩子。如果某个高优先级任务一直不阻塞，空闲任务就一直跑不了：被删的内存收不回、空闲钩子不执行、低功耗也进不去。

## 5. 调度器挂起与恢复

```c
vTaskSuspendAll();      /* uxSchedulerSuspended++：不关中断，只是不许切换 */
/* ... 一段不希望被别的任务插手的操作 ... */
xTaskResumeAll();       /* 恢复，并视情况切换 */
```

- **挂起期间**：变就绪的任务进 `xPendingReadyList` 而不是就绪链表；tick 中断只累计 `uxPendedTicks`，不处理延时到期。
- **恢复时**：把 pending list 里的任务搬进就绪链表，补处理欠下的 tick，若有更高优先级任务就绪则切换。
- **用途**：让一段多步操作对其它任务原子，又不像关中断那样打断中断。内核内部的队列操作、软件定时器命令队列都大量使用它。
- **代价**：挂起期间再高优先级的任务也跑不了，挂起多久就人为制造多长的调度延迟。
- **禁止**：挂起期间调用可能阻塞的 API（`vTaskDelay`、带超时的 `xQueueReceive` 等），`configASSERT` 会抓到。

## 6. 四种“独占”手段的对比

| 手段 | 挡住谁 | 高优先级中断 | 能否用于 ISR | 典型用途 |
| --- | --- | --- | --- | --- |
| `taskENTER_CRITICAL()`（BASEPRI） | 其它任务 + 系统调用级中断 | 照常运行 | 否（ISR 用 `_FROM_ISR` 版本） | 保护几行共享数据 |
| `vTaskSuspendAll()` | 只挡任务切换 | 全部照常 | 否 | 多步操作不希望被任务打断 |
| 互斥量 | 其它任务（拿不到会阻塞等待） | 全部照常 | 否 | 长时间独占某个资源 |
| `__disable_irq()`（PRIMASK） | 一切 | 不行 | — | 极短的、和中断共享的操作 |

## 常见坑

- **`vTaskDelay(1)` 的实际延时是 0 到 1 个 tick**：取决于调用时刻离下一个 tick 多远。想至少延时 1 ms 写 `vTaskDelay(2)`；想固定周期用 `vTaskDelayUntil()`。
- **`vTaskDelay(0)` 等价于 `taskYIELD()`**，只让出 CPU，不延时。
- **关掉 `configUSE_TIME_SLICING`** 后同优先级不再轮转，先跑的任务不阻塞就一直跑。
- **`configUSE_PREEMPTION = 0`** 变成协作式，只在任务主动让出时切换。
- **空闲任务被饿死**：高优先级任务必须有为空等待的阻塞点。
- **挂起调度器期间调用阻塞 API**：断言。
- **tick 计数回绕**：32 位 tick 在 1 kHz 下约 49.7 天回绕一次。FreeRTOS 自己的超时用无符号减法，是安全的；自己写的超时判断必须写成 `( now - start ) >= timeout`，不能直接比较大小。
- **在 ISR 里调用了非 `FromISR` 的 API**：数据结构被破坏，且不一定立刻暴露。
- **自己换算 tick**：一律用 `pdMS_TO_TICKS()`，否则换了 `configTICK_RATE_HZ` 全错。

## 如何验证

- `vTaskList()`：一张表看每个任务的状态、优先级、栈余量。它需要 `configUSE_TRACE_FACILITY` 和 `configUSE_STATS_FORMATTING_FUNCTIONS`。状态字母：`X` 运行、`B` 阻塞、`R` 就绪、`S` 挂起。
- `uxTaskGetSystemState()`：同样信息的程序可读版本，适合上报和记录。
- GDB：看 `pxCurrentTCB->pcTaskName`、`pxCurrentTCB->uxPriority` 和 `pxReadyTasksLists[n].uxNumberOfItems`。某任务的 `xStateListItem.pvContainer` 也要看。
- 外部观测：每个任务里翻转一个 GPIO，用逻辑分析仪看轮转和抢占的真实时序。

## 与已有知识的联系

- 相关：[[FreeRTOS 任务切换：PendSV 与现场出入栈]]——本篇讲“切给谁”，那篇讲“怎么切”
- 相关：[[FreeRTOS 队列唤醒与摇尾操作]]——事件唤醒是任务从阻塞回到就绪的主要通道
- 相关：[[FreeRTOS 移植：Port 层要注意什么]]——SysTick 的频率和优先级决定了 tick 何时到
- 相关：[[FreeRTOS 内存管理：heap4、内存池与队列内存]]——空闲任务负责回收，被饿死会“内存泄漏”
- 相关：[[时钟树怎么读：时钟源、PLL、分频与外设功能时钟]]——tick 的准确性取决于内核时钟
- 区别：调度笔记回答“调度器的规则是什么”；任务切换回答“规则落地时 CPU 做了哪些动作”。

## 还没搞懂的问题

- [ ] 我们工程的 `configTICK_RATE_HZ` 是多少？各任务的优先级是怎么分配的？有没有任务可能饿死空闲任务？
- [ ] 有没有代码在挂起调度器期间做了耗时操作？最长挂起了多久？
- [ ] 时间片轮转对我们的实时性指标有没有影响？是否需要关掉 `configUSE_TIME_SLICING`？

## 参考

- FreeRTOS Kernel 源码：`tasks.c`（`xTaskIncrementTick`、`vTaskSwitchContext`、`taskSELECT_HIGHEST_PRIORITY_TASK`、`prvAddCurrentTaskToDelayedList`）、`list.c`
- `portmacro.h`：`portGET_HIGHEST_PRIORITY`、`portRECORD_READY_PRIORITY`
- 《Mastering the FreeRTOS Real Time Kernel》：Task Management、Scheduling 章节
