---
type: concept
domain: RTOS
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [RTOS, FreeRTOS, 队列, IPC, 中断]
source: FreeRTOS Kernel 源码 queue.c（xQueueGenericSend、xQueueReceive、prvUnlockQueue）、tasks.c（vTaskPlaceOnEventList、xTaskRemoveFromEventList）、event_groups.c、stream_buffer.c；《Mastering the FreeRTOS Real Time Kernel》Queue Management 章节
---
# FreeRTOS 队列唤醒与摇尾操作

> [!summary] 一句话
> 任务阻塞在队列上时同时挂在两条链表。一条是队列的等待链表（按优先级排序），另一条是延时链表（管超时）。发送成功时 `xTaskRemoveFromEventList()` 把等待者摘下来、再挂到就绪链表（调度器挂起时先挂到 `xPendingReadyList`），只有它的优先级更高才请求切换。“摇尾操作”不是 FreeRTOS 的正式术语，指的就是这一串“摘链—挂链”。

> [!note] 关于“摇尾操作”这个词
> 它不是 FreeRTOS 源码或官方文档里的名字，中文资料里也没有统一的出处。这篇按它描述的现象（把任务从链表移除再插入）对应到源码里的 `xTaskRemoveFromEventList()`。如果你是在某本书或课程里看到这个词，以那边的说法为准，再回来核对机制是否一致。

## 为什么重要

- 队列是 FreeRTOS 任务间通信的基础设施：信号量、互斥量、邮箱都建立在它之上，事件组和任务通知是它的变体。
- 看懂它才能解释：优先级反转、“中断到任务的延迟偶尔多 1 ms”、`FromISR` 为什么非要一个 `pxHigherPriorityTaskWoken`。
- 这是读 FreeRTOS 源码里最难啃的一段，啃下来之后其它 IPC 机制都是重复。

## 适用条件

- FreeRTOS Kernel v10.x；函数名随版本略有差异，机制不变
- Cortex-M3 / M4 / M7（涉及中断的部分以 `ARM_CM4F` port 为准）

## 1. 队列长什么样

```c
typedef struct QueueDefinition {          /* Queue_t */
    int8_t          *pcHead;              /* 存储区起点 */
    int8_t          *pcTail;              /* 存储区终点，指针到这里就绕回 */
    int8_t          *pcWriteTo;           /* 写指针 */
    int8_t          *pcReadFrom;          /* 读指针 */
    List_t           xTasksWaitingToSend;    /* 等"有空位"的任务 */
    List_t           xTasksWaitingToReceive; /* 等"有数据"的任务 */
    volatile UBaseType_t uxMessagesWaiting;
    UBaseType_t      uxLength;            /* 队列能放几项 */
    UBaseType_t      uxItemSize;          /* 每项几字节 */
    volatile int8_t  cRxLock, cTxLock;    /* 中断访问期间的锁计数 */
} Queue_t;
```

- 存储区是一块 `uxLength × uxItemSize` 的环形缓冲。
- 队列**按拷贝**传数据：`xQueueSend()` 把你给的内容 `memcpy` 进存储区。传大对象时传指针，但指向的内存在接收方读完之前不能释放或改写。
- 两条等待链表是这篇的主角。

## 2. 阻塞：任务被挂到哪两条链表

`xQueueReceive()` 发现队列空、且 `xTicksToWait > 0` 时：

```c
vTaskPlaceOnEventList( &pxQueue->xTasksWaitingToReceive, xTicksToWait );
```

这个函数做三件事：

1. `uxListRemove( &pxCurrentTCB->xStateListItem )`——从就绪链表摘下。
2. `prvAddCurrentTaskToDelayedList()`——挂到延时链表，按唤醒时刻升序。
3. `vListInsert( pxEventList, &pxCurrentTCB->xEventListItem )`——挂到队列的等待链表。排序键是 `configMAX_PRIORITIES - uxPriority`，优先级越高键越小，排得越靠前。

下面是任务被挂上这两条链表之后的样子：

```
                 ┌──────────────────── TCB ────────────────────┐
                 │  xStateListItem ──► xDelayedTaskList        │  管"什么时候超时"
                 │  xEventListItem ──► xTasksWaitingToReceive  │  管"等哪个事件"
                 └─────────────────────────────────────────────┘
```

发送端阻塞（队列满）是对称的：挂到 `xTasksWaitingToSend`。永久等待（`portMAX_DELAY` 且 `INCLUDE_vTaskSuspend = 1`）的任务不进延时链表，只进事件链表。

## 3. 唤醒：摘链再挂链（所谓“摇尾操作”）

`xQueueGenericSend()` 把数据拷进队列后：

```c
if( listLIST_IS_EMPTY( &( pxQueue->xTasksWaitingToReceive ) ) == pdFALSE )
{
    if( xTaskRemoveFromEventList( &( pxQueue->xTasksWaitingToReceive ) )
        != pdFALSE )
    {
        queueYIELD_IF_USING_PREEMPTION();     /* 被唤醒者优先级更高才走到这里 */
    }
}
```

`xTaskRemoveFromEventList()` 的骨架（略去细节）：

```c
BaseType_t xTaskRemoveFromEventList( const List_t * const pxEventList )
{
    /* 1. 取队首：优先级最高的等待者 */
    pxUnblockedTCB = ( TCB_t * ) listGET_OWNER_OF_HEAD_ENTRY( pxEventList );

    /* 2. 从事件链表摘下 */
    ( void ) uxListRemove( &( pxUnblockedTCB->xEventListItem ) );

    if( uxSchedulerSuspended == pdFALSE )
    {
        /* 3. 从延时链表摘下 */
        ( void ) uxListRemove( &( pxUnblockedTCB->xStateListItem ) );
        /* 4. 挂到就绪链表尾 */
        prvAddTaskToReadyList( pxUnblockedTCB );
        /* 5. 它比当前任务优先级高吗？ */
        xReturn = ( pxUnblockedTCB->uxPriority > pxCurrentTCB->uxPriority );
    }
    else
    {
        /* 调度器挂起中：先挂在待就绪链表上，等 xTaskResumeAll() 处理 */
        vListInsertEnd( &( xPendingReadyList ),
                        &( pxUnblockedTCB->xEventListItem ) );
    }
    return xReturn;
}
```

**为什么要“先摘再挂”**：链表项是嵌在 TCB 里的节点（侵入式链表），同一个节点同一时刻只能在一条链表上。而“状态”和“等的事件”分给了两个节点，是为了让超时和事件两条路径都能找到这个任务——谁先到谁摘，另一边看到节点已经不在自己链表上，就知道不用重复处理。超时那条路径是对称的：tick 扫到到期的任务，把它从延时链表和事件链表都摘下，再挂到就绪链表。

### 唤醒顺序怎么保证

- **高优先级先**：事件链表按优先级排好序，队首就是最高的。
- **同优先级先来先得**：`vListInsert` 把新节点插在所有“键值不大于自己”的节点之后，同优先级按进入顺序排。
- **被唤醒后不会立刻抢同优先级任务的 CPU**：它挂在就绪链表尾，要等当前任务的时间片到期或阻塞。

### 发送成功后要不要立刻切换

只看一件事：被唤醒的任务优先级是否**严格高于**当前任务。相等或更低就只让它进就绪链表，不切换。所以 `xQueueSend()` 之后紧接着的代码通常会继续执行完当前时间片。

接收方取走数据时也会对称地看一眼 `xTasksWaitingToSend`，唤醒最高优先级的发送者；发送者恢复运行后自己重试把数据拷进队列。

## 4. ISR 里发送：FromISR 与任务里的区别

| | 任务上下文 | 中断上下文（`...FromISR`） |
| --- | --- | --- |
| 队列满 / 空 | 可以阻塞等 | 不能阻塞，超时参数必须为 0，直接返回 `errQUEUE_FULL` / `errQUEUE_EMPTY` |
| 保护方式 | `taskENTER_CRITICAL()` | `portSET_INTERRUPT_MASK_FROM_ISR()` + 队列锁 |
| 唤醒等待者 | 直接移到就绪链表 | 同左（调度器挂起时进 pending list） |
| 请求切换 | 内部直接 `portYIELD_WITHIN_API()` | 内核**不**切换，只把 `*pxHigherPriorityTaskWoken` 置为 `pdTRUE` |
| 可调用的中断优先级 | — | 必须在数值上不低于 `configMAX_SYSCALL_INTERRUPT_PRIORITY` |

**为什么 ISR 里不直接切换**：一个 ISR 可能调好几次 `...FromISR`，每次都挂起 PendSV 没有必要。内核只报告“有更高优先级任务被唤醒了”，由 ISR 在最后一刻统一决定：

```c
void UART_ISR( void )
{
    BaseType_t xHigherPriorityTaskWoken = pdFALSE;

    xQueueSendFromISR( g_rxq, &byte, &xHigherPriorityTaskWoken );
    /* 必须初始化为 pdFALSE */
    xQueueSendFromISR( g_rxq, &byte2, &xHigherPriorityTaskWoken );
    /* 同一个变量可以累积 */
    /* ... 其它工作 ... */

    portYIELD_FROM_ISR( xHigherPriorityTaskWoken );
    /* 末尾只切一次 */
}
```

**队列锁**（`cRxLock` / `cTxLock`）：任务正在操作某条队列时被 ISR 打断，ISR 不会去动它的等待链表，只给锁计数加一或减一。之后 `prvUnlockQueue()` 按计数把欠下的唤醒补上。调度器挂起期间 ISR 访问队列也是同样的处理。

## 5. 队列、信号量、事件组、任务通知的异同

| | 队列 | 二值 / 计数信号量 | 互斥量 | 事件组 | 任务通知 |
| --- | --- | --- | --- | --- | --- |
| 传什么 | 拷贝 N × 项大小 字节 | 只计数 | 只计数 | N 个 bit | 32 位值 + 状态 |
| 等待链表 | 两条（发 / 收） | 两条（give / take） | 两条 | 一条 | 没有链表，直接写目标 TCB |
| 唤醒谁 | 一个（最高优先级） | 一个 | 一个 | 所有等的 bit 已满足的任务 | 只能指定一个任务 |
| 优先级继承 | 无 | 无 | **有** | 无 | 无 |
| 额外 RAM | `sizeof( Queue_t )` + 存储区 | 同队列（存储区为 0） | 同队列 + 持有者信息 | 较小 | 0（字段在 TCB 里） |
| 典型用途 | 任务间传数据 | ISR → 任务同步、资源计数 | 保护共享资源 | 多条件组合、广播 | 轻量点对点同步 |

- **信号量和互斥量就是存储区为 0 的队列**：`xSemaphoreCreateBinary()` 内部调的是 `xQueueGenericCreate( 1, 0, ... )`。
- **事件组是广播**：`xEventGroupSetBits()` 遍历等待链表，把所有“等的 bit 已经凑齐”的任务都唤醒。队列和信号量一次只唤醒一个。
- **任务通知快在哪**：不经链表、不拷贝数据，直接改目标 TCB 里的 `ulNotifiedValue` 和 `ucNotifyState`。限制是只能点对点、只有一个 32 位值（缓冲不了多个数据）、不能广播。

## 常见坑

- **ISR 末尾忘了 `portYIELD_FROM_ISR()`**：被唤醒的任务要等到下一个 tick 才跑。现象是“中断到任务的延迟偶尔多 1 ms”。
- **`pxHigherPriorityTaskWoken` 没初始化为 `pdFALSE`**：栈上的随机值，行为不定。
- **在优先级高于 `configMAX_SYSCALL_INTERRUPT_PRIORITY` 的中断里调了 API**。开了 `configASSERT` 会停在 `vPortValidateInterruptPriority()`；没开则静默破坏内核数据。
- **用二值信号量做互斥**：没有优先级继承，会发生优先级反转。互斥要用 `xSemaphoreCreateMutex()`。
- **以为队列是广播**：多个任务等同一个队列，一条数据只被其中一个拿走。
- **ISR 里 `xQueueSendFromISR` 返回 `errQUEUE_FULL`**：数据就丢了，没有任何记录。必须检查返回值并计数。
- **传了局部变量的地址**：队列拷贝的是指针本身，函数返回后指针指向的栈已失效。
- **在 ISR 里调了非 `FromISR` 的 API**：见 [[FreeRTOS 移植：Port 层要注意什么]]。

## 如何验证

- 在 `xTaskRemoveFromEventList()` 下断点：看 `pxUnblockedTCB->pcTaskName` 是不是预期的任务。
- GDB 看 `pxQueue->xTasksWaitingToReceive.uxNumberOfItems`，确认有没有任务在等。
- `uxQueueMessagesWaiting()` 和 `uxQueueSpacesAvailable()` 做运行期监控。
- GPIO 打点量中断到任务的实际延迟：ISR 入口翻转一次，被唤醒任务开头翻转一次。
- 内核感知调试器配合 `vQueueAddToRegistry()` 给队列起名字后可以直接查看。

## 与已有知识的联系

- 相关：[[FreeRTOS 调度过程与调度链表]]——“挂到就绪链表”之后的事：怎么被选中、怎么轮转
- 相关：[[FreeRTOS 任务切换：PendSV 与现场出入栈]]——`queueYIELD_IF_USING_PREEMPTION()` 最终落到 PendSV
- 相关：[[FreeRTOS 内存管理：heap4、内存池与队列内存]]——队列的控制块和存储区从哪来
- 相关：FreeRTOS 移植：Port 层要注意什么——`configMAX_SYSCALL_INTERRUPT_PRIORITY` 的含义
- 相关：[[volatile 的作用与边界：为什么解决不了缓存一致性]]——用队列同步之后，数据不需要 volatile
- 区别：队列传数据、信号量传“发生了”、互斥量传“谁在用”、事件组传“哪几件发生了”、通知是“直接戳某个任务”。

## 还没搞懂的问题

- [ ] “摇尾操作”这个词的原始出处是哪份资料？它的描述和本篇的 `xTaskRemoveFromEventList()` 是否完全对应？
- [ ] 我们工程里有多少 ISR 用了 `...FromISR`？有没有漏掉 `portYIELD_FROM_ISR` 的？
- [ ] 有没有用二值信号量做互斥的地方？实测有没有优先级反转？

## 参考

- FreeRTOS Kernel 源码：`queue.c`、`tasks.c`（`vTaskPlaceOnEventList`、`xTaskRemoveFromEventList`）、`event_groups.c`、`stream_buffer.c`
- 《Mastering the FreeRTOS Real Time Kernel》：Queue Management、Semaphores、Event Groups、Task Notifications 章节
- FreeRTOS 官方文档：Inter-Task Communication
