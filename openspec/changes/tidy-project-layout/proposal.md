# 提案：整理项目目录

## Why

根目录堆着误建目录、本机浏览器配置与旧日志；界面原型 350MB 直接挂在根上；`src/lib` 平铺 16 个模块，内容解析、站点索引与搜索辅助混在同一层。只移动文件、删死代码与本机产物，站点行为不变。

## What Changes

- 删除误建的 `%SystemDrive%`、根 `.taste-skill` 浏览器配置与 `.preview.log`。
- 原型整体移入 `docs/prototype/`，同步 .gitignore、README、工具内硬编码路径与两份历史设计文档里的路径。
- `src/lib` 分 `src/lib/content/`、`src/lib/site/`、`src/lib/search/` 三层，删除只被测试引用的 links.ts。
- 新增 `openspec/` 记录本次规格与任务。

## Capabilities

### New Capabilities

无：纯文件移动与目录整理，站点行为不变（`skip_specs: true`）。

### Modified Capabilities

无。

## Impact

- 构建配置与内容配置的 import 路径。
- 页面、组件、布局、浏览器脚本与测试的 import 路径。
- 根目录清单与文档中的原型路径。
