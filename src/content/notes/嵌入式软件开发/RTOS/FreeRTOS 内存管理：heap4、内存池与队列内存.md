---
type: concept
domain: RTOS
status: 成长
created: 2026-12-04
updated: 2026-12-04
tags: [RTOS, FreeRTOS, 堆, 内存池, 栈溢出]
source: FreeRTOS Kernel 源码 portable/MemMang/heap_1.c ~ heap_5.c、queue.c 的 xQueueGenericCreate、tasks.c 的 xTaskCreate 与栈检查、portable/GCC/ARM_CM4F/port.c；FreeRTOS 官方文档 Memory Management；GCC 文档 -fstack-usage
---
# FreeRTOS 内存管理：heap4、内存池与队列内存

> [!summary] 一句话
> FreeRTOS 内核自己不 `malloc`，所有对象都经 `pvPortMalloc()` / `vPortFree()`，由 `heap_1`～`heap_5` 之一实现。`heap_4` 是“首次适应 + 相邻空闲块合并”，管的是一块 static 数组 `ucHeap[]`（所以它其实在 `.bss` 里）；队列的控制块和存储区由**一次** `pvPortMalloc()` 分配。运行期不再分配、改用静态创建或固定大小内存池，比“换一个更聪明的堆”可靠得多。

## 为什么重要

- 嵌入式里堆的三个老问题——碎片、分配失败、耗时不定——在 RTOS 里会被放大：创建失败可能发生在上线几个月后。
- 知道每个 RTOS 对象从哪来、占多少，才能做 RAM 预算，也才能定位“运行几天后创建任务失败”。
- 任务栈在堆里，栈溢出踩到的往往是隔壁任务，症状和“内存分配”完全不像。

## 适用条件

- FreeRTOS Kernel v10.x；`configSUPPORT_DYNAMIC_ALLOCATION = 1`
- Cortex-M3 / M4 / M7（`portBYTE_ALIGNMENT = 8`，`StackType_t` 为 4 字节）
- 具体结构体大小随编译器和内核版本变化，以你的 map 为准

## 1. 五种 heap 方案

| 文件 | 算法 | 能否释放 | 合并相邻空闲块 | 支持不连续内存 | 适用场景 |
| --- | --- | --- | --- | --- | --- |
| `heap_1` | 简单数组，只分配不释放 | 否 | — | 否 | 对象在启动时创建完、之后不再删除（多数安全认证推荐的用法） |
| `heap_2` | 首次适应 | 是 | **否** | 否 | 遗留，不推荐 |
| `heap_3` | 包装 C 库的 `malloc` / `free` | 是 | 取决于 C 库 | 取决于 C 库 | 需要和第三方库共用堆 |
| `heap_4` | 首次适应 + 合并 | 是 | 是 | 否 | **最常用**；一块连续 RAM |
| `heap_5` | 同 `heap_4` | 是 | 是 | **是** | RAM 不连续（DTCM + 多块 SRAM） |

- `heap_5` 用 `vPortDefineHeapRegions()` 登记多个区，每个区可以指定不同的起始地址和大小。
- `configTOTAL_HEAP_SIZE` 是堆的总大小（字节），对 `heap_3` 无效。
- 和动态分配并列的是静态创建：`configSUPPORT_STATIC_ALLOCATION = 1` 后，每个对象都有 `...CreateStatic()` 版本，完全不碰堆。此时要自己提供 `vApplicationGetIdleTaskMemory()`（和用软件定时器时的 `vApplicationGetTimerTaskMemory()`）。

## 2. heap_4 怎么工作

整个堆是一块 static 数组：

```c
static uint8_t ucHeap[ configTOTAL_HEAP_SIZE ]
    __attribute__( ( aligned( 8 ) ) );
```

每个块前面有一个头 `BlockLink_t`：指向下一个空闲块的指针 + 块大小（最高位是“已分配”标志）。块头和有效载荷都按 8 字节对齐。

### 空闲块链表

空闲块串成一条**按地址升序**排列的单链表，`xStart` 哨兵指向最小地址，`xEnd` 哨兵在最高地址。按地址排序而不是按大小排序，是为了释放时能直接看前后邻居、就地合并。

### 分配：首次适应

`pvPortMalloc( size )`：

1. 把 `size` 对齐到 8 字节，再加上块头的大小。
2. 从 `xStart` 往后遍历，找到**第一个**够大的空闲块。
3. 如果切走之后还剩得下一个最小块（两个头的大小），就把它劈成两块。
4. 更新 `xFreeBytesRemaining` 和历史最低值；找不到就返回 `NULL`，**不阻塞**。

全程在 `vTaskSuspendAll()` + 临界区里完成。最坏时间与空闲块的数量成正比，不是常数。

### 释放：和邻居合并

`vPortFree()` 清掉“已分配”位，然后按地址找到它该插回的位置，检查两边：

```
前一块末地址 == 本块地址   → 向前合并
本块末地址 == 后一块地址   → 向后合并
```

### 碎片是怎么来的

```
初始：                       [ 空闲 ……………………………………………… ]
分配 A=100、B=200、C=50：    [A][  B  ][C][ 空闲 …………………… ]
释放 B：                     [A][ 空闲200 ][C][ 空闲 …………… ]
分配 D=250：                 [A][ 空闲200 ][C][  D  ][ 空闲 … ]
```

现在再要 300 字节：空闲总量（200 + 后面的）也许够，但**最大连续块**不够，分配失败。这就是外部碎片——合并只能解决“邻居恰好也空着”的情况，空闲块之间隔着一个在用的 C 就没办法了。

诱因是**运行期反复分配和释放大小不同的对象**。判断方法：`vPortGetHeapStats()` 里 `xNumberOfFreeBlocks` 持续增长。而 `xSizeOfLargestFreeBlockInBytes` 远小于 `xFreeBytes` 时，就是碎片化了。

## 3. 队列的内存从哪来

```
QueueHandle_t xQueueCreate( UBaseType_t uxQueueLength, UBaseType_t uxItemSize )
  └─ xQueueGenericCreate( uxQueueLength, uxItemSize, queueQUEUE_TYPE_BASE )
       ├─ xQueueSizeInBytes = uxQueueLength * uxItemSize
       ├─ pxNewQueue = pvPortMalloc( sizeof( Queue_t ) + xQueueSizeInBytes )   ← 一次分配
       ├─ pucQueueStorage = ( uint8_t * ) pxNewQueue + sizeof( Queue_t )        ← 存储区紧跟控制块
       └─ 初始化头尾指针、两条等待链表、锁计数，然后 xQueueGenericReset()
```

控制块和存储区**一次分配、连续摆放**，所以 `xQueueCreate()` 返回的句柄既是 `Queue_t *`，往前走 `sizeof( Queue_t )` 就是数据区。

各个对象的分配情况：

| 对象 | 创建函数 | 分配次数与大小 | 静态版本 |
| --- | --- | --- | --- |
| 任务 | `xTaskCreate()` | **2 次**：栈（`usStackDepth` 个**字**）+ TCB | `xTaskCreateStatic()` |
| 队列 / 信号量 / 互斥量 | `xQueueCreate()` 等 | 1 次：`sizeof( Queue_t )` + `长度 × 项大小`（信号量的项大小为 0） | `xQueueCreateStatic()` |
| 软件定时器 | `xTimerCreate()` | 1 次：`sizeof( Timer_t )` | `xTimerCreateStatic()` |
| 事件组 | `xEventGroupCreate()` | 1 次 | `xEventGroupCreateStatic()` |
| 流缓冲 / 消息缓冲 | `xStreamBufferCreate()` 等 | 1 次：结构体 + 存储区 | `...CreateStatic()` |

每个创建函数都可能返回 `NULL`（或 `errCOULD_NOT_ALLOCATE_REQUIRED_MEMORY`），启动时必须逐个检查。

## 4. 内存池与 heap_4 的取舍

| | heap_4 | 固定大小内存池 |
| --- | --- | --- |
| 分配 / 释放时间 | 与空闲块数有关 | O(1) |
| 外部碎片 | 会 | 不会 |
| 内部碎片 | 小 | 有（块按最大需求分） |
| 灵活性 | 任意大小 | 每个池一种块大小 |
| 适用 | 对象在启动时创建完、之后基本不动 | 运行期频繁收发的通信帧、消息 |

FreeRTOS **没有**内存池 API。最常见的做法是“队列 + 预分配块”：队列里放的是块指针。

```c
/* 初始化：把每个块的指针放进队列 */
for ( i = 0; i < N; i++ ) {
    xQueueSend( g_pool, &g_block[ i ], 0 );
}

/* 申请：从队列拿，可以带超时 */
uint8_t *buf;
if ( xQueueReceive( g_pool, &buf, pdMS_TO_TICKS( 10 ) ) == pdTRUE ) {
    /* 拿到 */
}

/* 释放：放回去 */
xQueueSend( g_pool, &buf, 0 );
```

队列操作本身是线程安全的，所以池也是；但重复释放同一个块不会被检测，需要自己在块里加“在用”标记。

**建议**：RTOS 对象（任务、队列、信号量、定时器）全部在启动阶段创建完，或者干脆全部静态创建；运行期只从固定大小的池里拿。功能安全相关标准一般不允许初始化之后的动态分配，这个习惯也省掉一整类问题。

## 5. 分配失败与栈溢出：怎么检测、怎么处理

### 分配失败

- 返回值：`pvPortMalloc()` → `NULL`。`xTaskCreate()` → `errCOULD_NOT_ALLOCATE_REQUIRED_MEMORY`。`xQueueCreate()` → `NULL`。
- 钩子：`configUSE_MALLOC_FAILED_HOOK = 1` 后提供 `vApplicationMallocFailedHook()`，分配失败时被调用。
- 运行期监控：`xPortGetFreeHeapSize()`（当前剩余）、`xPortGetMinimumEverFreeHeapSize()`（历史最低）。还有 `vPortGetHeapStats()`，给出空闲块数、最大块、成功次数等。上线前把历史最低值量出来，留足余量。

### 栈溢出检测

`configCHECK_FOR_STACK_OVERFLOW`：

| 值 | 做法 | 盲区 |
| --- | --- | --- |
| 0 | 不检测 | — |
| 1 | 每次任务切换时检查栈末尾 16 字节是否还是初始化时的填充值 | 溢出发生在两次切换之间又缩回去；恰好跳过末尾 16 字节的溢出 |
| 2 | 方法 1 + 检查栈指针是否越出栈范围 | 仍然是采样式的 |

发现后调用 `vApplicationStackOverflowHook()`。注意两点：触发时**已经溢出**，它是事后补救（记录现场 + 复位），不是预防；方法 2 检查的是 TCB 里保存的栈顶，中断嵌套压在 MSP 上，不会让任务栈的检测误报。

### 预防

- **栈水位**：`uxTaskGetStackHighWaterMark()` 返回历史最小剩余（单位是字）。跑完最坏用例再量，然后留三到五成余量。它测不到没执行过的深路径，所以测试要覆盖最深的那条。
- **静态分析**：GCC 加 `-fstack-usage`，每个 `.c` 生成 `.su` 文件列出每个函数的栈用量，顺着调用链累加。
- **硬件保护**：`ARM_CM4F_MPU` port 给每个任务划栈边界，越界立刻触发 MemManage fault，比水位可靠。
- 栈溢出的典型表现：随机 HardFault、别的任务变量被改、`pxCurrentTCB` 损坏——因为 heap_4 里相邻任务的栈和 TCB 紧挨着分配。

## 常见坑

- **`xTaskCreate()` 的 `usStackDepth` 单位是字**（`StackType_t`，Cortex-M 上 4 字节）：128 是 512 字节。
- **`printf` 的栈很深**，带 `%f` 的 newlib 实现可能超过 1 KB。小栈的任务里别直接调。
- **运行期反复创建 / 删除任务**：产生碎片；而且被删任务的栈要等空闲任务回收，空闲任务被饿死时堆“只减不增”。
- **`configTOTAL_HEAP_SIZE` 开太大**：`.bss` 撑爆 RAM，链接报 region overflow，或者挤掉了 MSP 的栈空间。
- **两个堆**：C 库的 `malloc` 和 `pvPortMalloc` 互不相干。newlib 的 `printf` 第一次调用可能 `malloc` 一块缓冲区，C 库的堆要有空间；不用时可以 `setvbuf( stdout, NULL, _IONBF, 0 )`。
- **heap_5 跨区分配到不合适的地方**：DMA 缓冲区被分到 DMA 访问不到的区或可缓存区。见 [[片上总线如何工作：AHB、APB、AXI 与等待周期从哪来]] 和 [[volatile 的作用与边界：为什么解决不了缓存一致性]]。
- **双核**：heap_4 不是跨核安全的。两个核各跑一个 RTOS 实例、各有一个堆。
- **`-fstack-usage` 的数字不含中断**：中断用 MSP，见 [[FreeRTOS 任务切换：PendSV 与现场出入栈]]。

## 如何验证

- map 里搜 `ucHeap`，确认它的大小和所在的 RAM 区。
- 启动各阶段打印 `xPortGetFreeHeapSize()`，得到“谁用了多少”。
- 跑过最坏用例后调 `vPortGetHeapStats()` 和每个任务的 `uxTaskGetStackHighWaterMark()`。
- GDB 看某个任务：`pxCurrentTCB->pxStack`（栈底）和 `pxTopOfStack`（当前栈顶）之差就是当前用量。

## 与已有知识的联系

- 相关：[[C 变量存放在哪里：text data bss 栈与堆]]——`ucHeap` 就在 `.bss`；C 库堆和 FreeRTOS 堆是两回事
- 相关：[[FreeRTOS 队列唤醒与摇尾操作]]——队列的两条等待链表就住在那次分配来的控制块里
- 相关：FreeRTOS 任务切换：PendSV 与现场出入栈——任务栈要为切换帧留出余量
- 相关：[[分散加载与链接文件]]——堆、栈、`.bss` 的边界符号都来自链接脚本
- 相关：[[如何读 map 文件：确认内存占用并定位占用空间的大户]]——RAM 不够时怎么找大户

## 还没搞懂的问题

- [ ] 我们的 `configTOTAL_HEAP_SIZE` 是多少？历史最低剩余是多少？谁是大户？
- [ ] 工程里有没有运行期创建 / 删除任务或队列的代码？
- [ ] C 库堆留了多大？`printf` 实际会不会 `malloc`？
- [ ] 各任务栈的历史最低水位是多少？有没有任务接近警戒线？

## 参考

- FreeRTOS Kernel 源码：`portable/MemMang/heap_1.c`～`heap_5.c`、`queue.c`、`tasks.c`、`portable/GCC/ARM_CM4F/port.c`
- FreeRTOS 官方文档：Memory Management、Stack Overflow Detection
- GCC 文档：`-fstack-usage`、`-Wstack-usage`
