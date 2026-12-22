---
type: concept
domain: AUTOSAR
status: 成长
created: 2026-12-10
updated: 2026-12-10
tags: [AUTOSAR, 分层架构, BSW, MCAL, Classic Platform]
source: AUTOSAR EXP_LayeredSoftwareArchitecture（分层软件架构）；SWS_BSWGeneral、SWS_RTE、SWS_OS；AUTOSAR Adaptive Platform 文档（EXP_ARA、SWS_ExecutionManagement）；NXP S32K3 RTD 用户手册
---
# AUTOSAR 是什么：分层架构、BSW 与 Classic 与 Adaptive 的分界

> [!summary] 一句话
> AUTOSAR 是一套汽车软件的“分层 + 标准接口 + 配置生成代码”的规范：应用软件只面对 RTE，基础软件按服务层、ECU 抽象层、MCAL 分层，换芯片或换供应商时改的是配置和底层驱动，不重写应用逻辑。Classic 面向深嵌入式实时控制（C 语言、静态配置、OSEK 式 OS），Adaptive 面向高算力域控制器（C++、POSIX、面向服务），两者共用方法论，但代码和运行时并不通用。

## 为什么重要

- 分工：车厂定义应用与整车网络，Tier1 做 ECU，芯片厂交付 MCAL。层与层之间的标准接口，就是三方协作的合同。
- 复用：同一套应用软件组件换 MCU 只换 MCAL 与配置；通信、诊断、存储这些“每辆车都要有”的栈由 BSW 提供，不必每个项目重写。
- 可配置：周期、超时、路由、故障码这些行为都在配置里，改行为是改配置（ARXML / 配置工具），不是翻源码。
- 可验证：静态配置加上有限的状态机，让时序分析和功能安全论证有确定的边界。
- 对写应用的人：不懂 BSW，就解释不了“我发的信号为什么晚了两帧”，也解释不了“诊断为什么进不去”，更解释不了“改一个周期为什么整条链路都变了”。

## 适用条件

- Classic Platform（下称 Classic），以 AUTOSAR 4.x（R20-11 及以后）为准；平台假设同领域地图：S32K3 + NXP RTD（按 MCAL 接口交付）+ GCC。
- 具体模块的 API 名、配置参数、生成文件，以对应的 SWS（Software Specification）为准。工程配置工具的导出也是依据，本篇只讲结构与关系。
- Adaptive Platform（下称 Adaptive）只讲分界，对象是 Classic。ara::com、UCM 等细节不覆盖。

## 1. 三个层次，一条虚拟总线

自下而上依次是微控制器与外设、MCAL、ECU 抽象层、服务层、RTE 和应用层；RTE 是虚拟功能总线（VFB）的落地。

```
┌──────────────────────────────────────────────────────────────┐
│ 应用层：SWC（应用、传感器/执行器、服务、CDD）                 │
├──────────────────────────────────────────────────────────────┤
│ RTE：虚拟功能总线（VFB）的落地，SWC 与 BSW 之间的生成代码     │
├──────────────────────────────────────────────────────────────┤
│ 服务层：OS、Com、PduR、CanTp、Dcm、Dem、NvM、EcuM、BswM、E2E   │
│ ECU 抽象层：CanIf、IoHwAb、Fee、Ea                            │
│ MCAL：Can、Spi、Adc、Pwm、Dio、Port、Mcu、Gpt、Fls            │
├──────────────────────────────────────────────────────────────┤
│ 微控制器与外设                                                │
└──────────────────────────────────────────────────────────────┘
```

三个容易混的点：

- **SWC 不知道数据从哪来。** 它读写的是端口（port），由 RTE 决定这个端口连到 CAN 信号、另一个 SWC，还是本地的 NvM 块。
- **RTE 大部分是编译期生成的代码**，不是一个运行时框架：端口按配置展开成函数、结构体、队列，任务映射也在生成时就定死。
- **BSW 内部也分层。** Com 不直接碰 CAN 控制器，发下去要经过 PduR、CanIf，最后才是 Can 驱动。把四层当成一个“通信栈”会漏掉真正出问题的参数。

## 2. 每层放什么

| 层 | 放什么 | 典型模块 | 谁负责配置 |
| --- | --- | --- | --- |
| 应用层 | 业务逻辑与算法 | 电机控制、车身逻辑、诊断回调 | 车厂 / Tier1 的 SWC 描述与 ECU 映射 |
| RTE | SWC 与 BSW 的胶水、任务映射 | `Rte_Write`、`Rte_Call`、`Rte_Switch` | 由工具从 SWC 描述与 ECU 配置生成 |
| 服务层 | 与硬件无关的系统服务 | OS、Com、PduR、Dcm、Dem、NvM、EcuM、BswM、WdgM、E2E | ECU 配置（ECUC） |
| ECU 抽象层 | 把外设与驱动“翻译”成统一模型 | CanIf、IoHwAb、Fee、Ea、FrIf、EthIf | ECU 配置 + 少量手写代码 |
| MCAL | 唯一直接操作寄存器和中断的层 | Mcu、Port、Dio、Adc、Pwm、Spi、Can、Fls、Gpt、Wdg | 配置工具 + 芯片厂驱动 |

三个常见归类错误：**Fls 属于 MCAL**（它操作 Flash 控制器）；**Fee 属于 ECU 抽象层**（用 Fls 模拟 EEPROM 的行为）。**CanIf 属于 ECU 抽象层**，不是 MCAL；**CanTp 属于服务层**，不是 ECU 抽象层。

## 3. 分层换来了什么，付出了什么

换来的：

- **可替换**：`Can_Write` 的签名在每个芯片上一致，应用与大部分服务层不接触寄存器；换 MCU 时主要换 MCAL、Port、Mcu 的配置。
- **不变量沉到下层**：字节序、位时序、邮箱、DMA 只在一处解决；上层看到的是“PDU”和“信号”这种稳定的概念。
- **分工清晰**：车厂改应用，Tier1 改 ECU 配置，芯片厂修驱动，三方在同一份接口文档上工作。

付出的：

- **层数多，调用链长**：一次发送要穿过四到五层，每层都有缓冲和回调。
- **RAM / ROM / 栈开销**：配置表、队列、生成代码都占空间，深度嵌入式的型号要认真算。
- **实时性靠配置保证**：任务优先级、主函数周期、队列长度是设计出来的，不是框架自动调优的。

## 4. 配置即代码：ARXML 进，生成代码出

典型的输入有四种描述，通常由不同工具、不同角色维护：

| 输入 | 内容 | 常见来源 |
| --- | --- | --- |
| System Description | 整车网络、ECU 实例、信号与 PDU 的映射 | 车厂 / 网络设计工具 |
| SWC Description | 软件组件的端口、runnable、数据类型 | 应用建模工具 |
| ECU Resource Description | 这个 ECU 有哪些硬件资源、引脚、外设实例 | ECU 集成方 |
| ECU Configuration Values（ECUC） | 每个 BSW 模块的具体参数 | ECU 集成方 |

输出是代码与配置：`Rte.c` / `Rte.h`、各模块的 `*_Cfg.h` 和 `*_Lcfg.c`、`Os_Cfg.h`、`Com_Cfg.c`、`CanIf_Cfg.c`、初始化序列，以及链接脚本片段。

工程纪律上只有两条必须做到：

- **生成代码与手写代码分目录**，生成目录不手改，改配置重新生成。
- **生成物要么进版本库、要么构建时生成，二选一**，并且同一份产物可复现；两边都改是最难查的一类问题。

## 5. 一个信号从应用到总线

发送方向（细节见 [[AUTOSAR 通信栈如何收发一帧：COM、PduR 与 CanIf]]）：

1. 应用的 runnable 里调 `Rte_Write_<port>_<data>()`；
2. RTE 把数据交给 Com，`Com_SendSignal` 写入信号的影子缓冲；
3. Com 在主函数里把信号打包成 I-PDU；
4. `PduR_ComTransmit` 按路由表交给 CanIf；
5. `CanIf_Transmit` 选一个硬件对象，`Can_Write` 写邮箱；
6. 中断或轮询确认后，`CanIf_TxConfirmation` 逐层回上去。

接收方向反过来：CAN 接收中断 → CanIf 交给 PduR → Com 解包，检查更新位与超时。RTE 写队列，或用 DataReceivedEvent 激活 runnable。

每一跳都有配置：周期、最小间隔、队列长度、超时阈值、更新位、路由方向。**看起来像 bug 的时序，十有八九是这一串参数中的一个。**

## 6. Classic 与 Adaptive 的分界

| 维度 | Classic | Adaptive |
| --- | --- | --- |
| 目标场景 | 深嵌入式实时控制：动力、底盘、车身 | 高算力域控制器、集中式计算节点 |
| 语言与运行时 | C，静态链接，OSEK/VDX 式 OS | C++14 及以上，POSIX PSE51，进程模型 |
| 部署方式 | 编译期静态配置，启动即固定 | 运行期动态部署软件包，服务发现 |
| 通信模型 | 信号 + I-PDU（CAN、LIN、FlexRay、以太网） | 面向服务（SOME/IP、DDS），ara::com |
| 隔离与更新 | OS-Application、MPU、时间保护 | 进程隔离、资源限制、UCM 更新管理 |
| 典型硬件 | MCU，如 S32K3 | 带 MMU 的 SoC，如车载 SoC |

结论：两个平台共享方法论（ARXML、接口标准化、配置生成），但**代码、OS、通信模型不通用**。选型看算力、实时性、更新方式和使用场景，不是“新版本更先进”。

## 常见坑

- **把 AUTOSAR 当成一个操作系统**：OS 只是 BSW 的一个模块，Dcm、Com、NvM 都不归 OS 管。
- **把 MCAL 当 HAL 用**：绕开 MCAL 直接写寄存器，会破坏初始化顺序和配置一致性；确有理由时用 CDD，并把原因写进设计说明。
- **手改生成代码**：下一次生成就覆盖，问题在配置里，不在生成物里。
- **忽略 RTE 的通信语义**：implicit 与 explicit、queued 与 unqueued 的数据一致性行为不同，配置时没选清楚，应用会写出“偶尔读到半个旧值”的代码。
- **以为分层没有成本**：多一层调用、多一份配置、多一倍 RAM；嵌入式选型时要先量，不要默认“上 AUTOSAR 更稳”。
- **工具链版本漂移**：ARXML schema 与生成器版本不匹配，升级要整链升级并回归生成物。

## 如何验证

- 检查生成物是否齐全：`Rte.c`、`Os_Cfg.h`、`Com_Cfg.c`、`CanIf_Cfg.c`，且与当前配置版本一致。
- 在启动流程里看初始化顺序：先是 `Mcu_Init` → 时钟 → `Port_Init` → 各驱动 Init。然后是 `EcuM` 状态机 → `Os_Start`。见 [[S32K3 上电启动流程：从 SBAF 与 IVT 到 main]]。
- 在 `CanIf_TxConfirmation` 下断点，或在 `Com_MainFunctionTx` 下断点。追一个信号从 RTE 到总线的完整路径。
- 用总线分析仪抓周期与抖动，和 Com 配置的周期、最小间隔逐项对账。

## 与已有知识的联系

- 相关：S32K3 上电启动流程——AUTOSAR 工程同样从复位向量走到 `main`，再由 EcuM 拉起初初始化与 OS。
- 相关：[[FreeRTOS 调度过程与调度链表]]——AUTOSAR OS 是静态配置的另一类调度器，对照着看更容易理解它的取舍。
- 相关：[[CAN 与 CAN FD 如何工作：帧格式、位时序、仲裁与 Bus-Off 恢复]]——通信栈最底下那一层。
- 相关：[[CPU 如何访问外设：总线、地址映射与外设寄存器]]——MCAL 之下就是这些寄存器，分层只是把细节包了起来。
- 相关：[[分散加载与链接文件]]——生成代码、配置表和栈都要在链接脚本里各就各位。
- 展开：[[AUTOSAR OS 如何调度：任务、调度表与优先级天花板]]、[[RTE 与 SWC 如何协作：端口、运行实体与生成代码]]、[[MCAL 与 ECU 抽象：从寄存器到标准驱动接口]]。
- 展开：AUTOSAR 通信栈如何收发一帧：COM、PduR 与 CanIf、[[AUTOSAR 诊断栈如何工作：DCM、DEM 与 UDS]]。
- 区别：裸机 / FreeRTOS 工程是“自己写 main 和驱动”，AUTOSAR 是“配置工具生成 main 的骨架和驱动接口”，自由度换成了可替换性。

## 还没搞懂的问题

- [ ] 我们项目用的是 Classic 的哪个版本？RTD 的 MCAL 与对应 SWS 版本差多少？
- [ ] 生成代码进版本库还是构建时生成？谁负责回归和审计？
- [ ] 应用 SWC 的模型由谁维护，ARXML 的所有权在车厂还是 Tier1？
- [ ] 同一个 BSW 版本在不同 ECU 上的配置差异，怎么管理才不至于失控？

## 参考

- AUTOSAR EXP_LayeredSoftwareArchitecture：分层软件架构说明
- AUTOSAR SWS_BSWGeneral、SWS_RTE、SWS_OS
- AUTOSAR Adaptive Platform：EXP_ARA、SWS_ExecutionManagement
- NXP S32K3 Real-Time Drivers 用户手册与示例工程
