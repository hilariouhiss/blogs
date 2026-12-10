# 提案：新增 AUTOSAR 学习笔记

## Why

现有 27 篇笔记覆盖 MCU 原理、RTOS、存储与升级、通信协议、工具链与调试、硬件基础，
领域地图的「还没覆盖的主题」里一直列着「AUTOSAR MCAL 与 RTD：和裸机 / FreeRTOS 工程的差异」。
S32K3 工程里这一层绕不开：RTD 以 MCAL 接口交付，通信栈、诊断栈、操作系统都按 AUTOSAR 的
分层和配置方式组织。缺这一块，已有的 CAN、启动、时钟笔记和真实工程之间断着。

## What Changes

- 新增 6 篇 AUTOSAR 主题笔记（Classic Platform 语境），放进 `src/content/notes/嵌入式软件开发/AUTOSAR/`。
  - 分层架构总览、OS 调度、RTE 与 SWC、通信栈、诊断栈、MCAL 与 ECU 抽象。
- 领域地图新增第 7 个主题「AUTOSAR」；从「还没覆盖的主题」里删掉 AUTOSAR 那一行。
- 全站计数与文案同步：`src/content/about.md`、`scripts/build/ui-text.ts`、`README.md`。
- 构建测试里的「当前内容」数字按实测更新（篇数、主题数、标签数、双链数、反向链接数、页数）。

## 不改什么

- 不改站点代码、不新增依赖。
- 不写 Adaptive Platform 的深入笔记，只在总览里讲清它与 Classic 的分界。
- 不为了凑篇数放草稿或占位：六篇都要是完整、可检索的长文。

## Capabilities

### New Capabilities

- `autosar-notes`：AUTOSAR 主题笔记、地图登记与全站计数同步。

### Modified Capabilities

无：站点行为不变，只是内容从 27 篇变成 33 篇、主题从 6 个变成 7 个。

## Impact

- 新增 6 个笔记页与 1 个主题；首页与列表页的主题数、篇数、标签数、双链数随之变化。
- 新正文可能引入字体子集里没有的字，按 README 的流程重新生成子集（源字体已缓存在 `.local/fonts-src/`）。
