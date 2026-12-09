# 提案：删除界面原型

## Why

站点已上线，原型只作设计参照；它占 350MB（其中只在本地、由 ignore 排除的组件库拷贝、截图与浏览器配置占大头），且它的路径已经写进 README、.gitignore、注释与两份历史设计文档。所有者决定不再保留。

## What Changes

- 删除 docs/prototype 整个目录（34 个入库文件 + 本机 ignored 文件）。
- 移除 .gitignore 的原型 ignore 块，README 目录结构去掉原型一行。
- src/styles/site.css 的注释不再指向原型路径；两份历史设计文档加一行说明。
- 结构测试从“原型在 docs/prototype”改为“原型不存在”。

## Capabilities

### New Capabilities

无：只删文档目录与引用，站点行为不变（`skip_specs: true`）。

### Modified Capabilities

无。

## Impact

- 仓库少 34 个入库文件；本机的原型 assets/shots/浏览器配置一并删除。
- README、.gitignore、site.css 注释与两份历史设计文档的引用。
