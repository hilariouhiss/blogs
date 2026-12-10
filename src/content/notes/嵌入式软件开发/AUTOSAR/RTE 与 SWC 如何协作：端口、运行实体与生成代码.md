---
type: concept
domain: AUTOSAR
status: 成长
created: 2026-12-10
updated: 2026-12-10
tags: [AUTOSAR, RTE, SWC, 端口, 通信]
source: AUTOSAR SWS_RTE；EXP_VFB（虚拟功能总线）；SWS_BSWGeneral；Vector DaVinci Developer/Configurator 与 EB tresos 的生成代码文档
---
# RTE 与 SWC 如何协作：端口、运行实体与生成代码

> [!summary] 一句话
> RTE 是虚拟功能总线（VFB）在 ECU 上的落地：它把软件组件的端口（发送接收、客户端服务端、模式）生成成一组 API、结构体和队列，并把 runnable 映射到 OS 任务上。写应用的人只面对端口和 runnable，不面对 CAN、队列和任务；通信的语义——隐式还是显式、排队还是不排队——在配置里定死。

## 为什么重要

- 应用与总线解耦：同一个 SWC 的端口可以连到 CAN 信号、另一个 SWC 或 NvM，改的是配置，不是应用代码。
- 数据一致性、队列行为、激活时机都由 RTE 语义决定；这些是最常见的“偶发数据不对”的来源。
- runnable 映射到哪个任务、由什么事件触发，决定了应用的实际优先级和抖动。
- 读懂生成的 `Rte_*.h`，才能回答“这个值是从哪来的、什么时候更新、会不会被覆盖”。

## 适用条件

- Classic AUTOSAR，RTE 由配置工具生成；平台假设同领域地图（S32K3 + RTD）。
- 生成 API 的具体名字随工具与配置变化（`Rte_Write` 还是带组件前缀），本篇用 SWS_RTE 的通用形式，工程里以生成的 `Rte_<组件>.h` 为准。
- 不展开多核 IOC 的生成细节，只在需要时提一句。

## 1. SWC 与端口

软件组件（SWC）按角色分几类：

| 类型 | 干什么 | 例子 |
| --- | --- | --- |
| Application SWC | 业务逻辑 | 电机控制、车身逻辑 |
| Sensor / Actuator SWC | 传感器采集、执行器输出的抽象 | 轮速采集、继电器输出 |
| Service SWC | 提供服务给别的 SWC | 诊断服务、存储服务 |
| CDD | 复杂设备驱动，直接访问硬件 | 专用芯片驱动、复杂时序外设 |
| NvBlock SWC | 非易失数据块 | 标定值、故障码存储 |

端口按语义分族：

| 端口 | 方向 | 语义 |
| --- | --- | --- |
| Sender-Receiver（S/R） | P-Port 发、R-Port 收 | 数据传递，有队列/不排队、隐式/显式之分 |
| Client-Server（C/S） | P-Port 提供服务，R-Port 调用 | 操作调用，可同步或异步 |
| Mode-Switch | 提供模式或使用模式 | 模式切换，触发 runnable |
| Parameter | 读写标定参数 | 只读或可写参数 |
| NvData | 非易失数据 | 与 NvM 关联的块 |
| Trigger | 触发事件 | 不携带数据，只表示“发生了” |

多个 SWC 组合成 Composition：内部用装配连接（assembly connector）连端口，对外用委托端口（delegation port）暴露。**应用代码里看不到这些连接**，全在 RTE 生成的绑定里。

## 2. runnable 与 RTE 事件

runnable 是 SWC 里最小可调度单元，入口由 RTE 调用。它由哪些事件触发，在配置里定：

| RTE 事件 | 何时触发 |
| --- | --- |
| Initialization Event | RTE 启动时调用一次，做初始化 |
| Timing Event | 周期触发，通常由 OS 报警或调度表驱动 |
| Data Received Event | 收到 S/R 数据（队列非空或被写入） |
| Data Receive Error Event | 接收出错或超时（如果配置了） |
| Operation Invoked Event | 有人调用 C/S 操作 |
| Mode Switch Event | 模式端口切换 |
| Background Event | 空闲时执行，优先级最低 |
| Data Send Completed Event | 异步发送完成 |

runnable 与任务的映射是另一张表：一个任务可以承载多个 runnable，RTE 生成的 task body 按配置顺序依次调用。**runnable 的优先级就是它所在任务的优先级**，不是它自己的属性。

```text
OS 任务（10ms）
  └─ Rte_Runnable_控制_10ms()
       ├─ 读输入端口（隐式访问在边界搬运）
       ├─ 控制算法
       └─ 写输出端口
```

## 3. 通信语义：隐式 / 显式、排队 / 不排队

S/R 端口有两种正交的语义，配置时各选一种：

| 语义 | 行为 | 生成 API（通用形式） |
| --- | --- | --- |
| 隐式（implicit） | RTE 在 runnable 开始/结束时复制一份一致的数据，runnable 内多次读同一个值 | `Rte_IRead_<port>_<data>`、`Rte_IWrite_<port>_<data>` |
| 显式（explicit） | 每次调用都真正访问缓冲区，读到的是“调用那一刻”的值 | 不排队：`Rte_Read` / `Rte_Write`；排队：`Rte_Receive` / `Rte_Send` |
| 不排队（last-is-best） | 只保留最新值，读不到就保持初值 | 与显式组合 |
| 排队（queued） | 先进先出，队列长度在配置里定 | 与显式组合 |

几条实用的判断：

- **控制算法的输入用隐式**：一次执行内所有输入来自同一时刻，避免“前半段用新值、后半段用旧值”。
- **事件型数据用排队**：每个事件都要处理，不能丢；队列长度要按最坏突发算。
- **状态型数据用不排队**：只关心最新值，丢中间值无所谓。
- **队列溢出行为要确认**：丢弃新值还是旧值，取决于配置与实现，不能想当然。

C/S 端口则要区分同步与异步：同步调用会阻塞到服务端返回（相当于跨 runnable 的函数调用）；异步调用发出请求后，结果用另一套 API 取，中间可以继续做别的事。

## 4. 一次数据流的完整路径

本地两个 SWC 之间：

```text
SWC A（任务 10ms）          SWC B（任务 5ms）
  Rte_Write_P_D()  ───────►  Rte_Read_P_D()
        │                          ▲
        └── RTE 缓冲区/队列 ────────┘
```

跨到总线时（细节见 [[AUTOSAR 通信栈如何收发一帧：COM、PduR 与 CanIf]]）：

```text
Rte_Write → Com_SendSignal → Com 主函数打包 → PduR → CanIf → Can
Can 中断 → CanIf → PduR → Com 主函数解包 → RTE → DataReceivedEvent → runnable
```

注意：本地连接和跨总线连接的**应用代码完全一样**，差别只在配置与生成物里。这正是 VFB 的意义，也是“看起来没改代码，时序却变了”的原因。

## 5. 生成物里有什么

通常会有这些文件（名字随工具变化）：

- `Rte.c` / `Rte.h`：RTE 主体、启动与停止、任务映射到的 runnable 包装。
- `Rte_<组件>.c` / `.h`：每个 SWC 的端口 API、局部缓冲区、隐式访问的搬运。
- `Rte_Type.h`：端口数据类型与常量。
- 队列与缓冲区定义，大小来自配置。

看生成代码的三个用途：确认语义（隐式还是显式）、确认队列长度、确认 runnable 是否真的在预期的任务里。**不要手改生成代码**，改配置。

## 常见坑

- **隐式访问里调用了别的 runnable**：隐式语义的“一致快照”只在当前 runnable 内成立，跨 runnable 不能假设。
- **排队队列太短**：突发时丢事件，表现为“偶发漏处理一个命令”。
- **不排队的接收不检查更新**：生产者没更新，消费者读到的还是旧值。
- **runnable 映射到低优先级任务**：激活延迟被任务优先级和阻塞时间放大，看起来像“算法变慢了”。
- **周期 runnable 和 DataReceivedEvent 混用**：同一份数据可能被处理两次，也可能漏一次。
- **端口方向或初值配错**：编译能过，运行时读到 0 或未初始化值。
- **异步 C/S 的结果没取**：请求发出去了，结果被下一个请求覆盖。

## 如何验证

- 读 `Rte_<组件>.h`，确认每个端口用的是哪套 API（IRead/IWrite 还是 Read/Write/Send/Receive）。
- 在 runnable 入口和出口打点，测执行时间与调用抖动，和任务周期对账。
- 注入队列满：确认溢出策略符合预期，且应用能发现丢数据。
- 端到端测量：从 A 写端口到 B 读到值，统计最坏延迟。
- 用配置工具重新生成一次，`git diff` 生成物应为空——不为空说明有人手改了。

## 与已有知识的联系

- 相关：[[AUTOSAR 是什么：分层架构、BSW 与 Classic 与 Adaptive 的分界]]——RTE 在分层里的位置。
- 相关：[[AUTOSAR OS 如何调度：任务、调度表与优先级天花板]]——runnable 的优先级由任务决定。
- 相关：[[AUTOSAR 通信栈如何收发一帧：COM、PduR 与 CanIf]]——端口连到总线时，数据要穿过的那几层。
- 相关：[[CAN 与 CAN FD 如何工作：帧格式、位时序、仲裁与 Bus-Off 恢复]]——最底下的总线和帧。
- 相关：[[FreeRTOS 队列唤醒与摇尾操作]]——排队语义的另一种实现方式，对照着看更容易理解“队列长度”这件事。
- 区别：直接调 BSW 的 API（比如 `Com_SendSignal`）绕过 RTE，会把应用绑死在具体配置上，通常只允许在 CDD 或服务 SWC 里做。

## 还没搞懂的问题

- [ ] 我们工程里哪些端口用隐式、哪些用显式？当初的选择理由还成立吗？
- [ ] 队列长度是按什么算的，突发场景压测过吗？
- [ ] 异步 C/S 的错误路径（超时、取消）在应用里处理了吗？
- [ ] runnable 到任务的映射表是谁维护的，改过之后回归了哪些场景？

## 参考

- AUTOSAR SWS_RTE：RTE 的 API 与语义
- AUTOSAR EXP_VFB：虚拟功能总线
- Vector DaVinci / EB tresos 的代码生成说明（以工程实际工具版本为准）
