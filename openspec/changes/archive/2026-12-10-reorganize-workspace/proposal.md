# 提案：按职责重排工作目录

## Why

`scripts/` 混着构建脚本和笔记工具；`src/scripts` 与根 `scripts` 同名但一个是浏览器端、一个是 Node；`docs/superpowers` 是旧工具名；`src/fonts` 只剩一个字体检查用的文案文件。

## What Changes

- `scripts/build/`：fonts、scan-secrets、list-publish、ui-text.ts。
- `scripts/notes/`：new-content、note-tool。
- `src/scripts/` → `src/client/`（浏览器端脚本）。
- `docs/superpowers/plans|specs` → `docs/plans|specs`。
- 原 `src/fonts/strings.ts` → `scripts/build/ui-text.ts`，`src/fonts/` 消失。
- 同步 package.json、页面 import、测试 import、README 与结构测试。

## Capabilities

### New Capabilities

无：只移动文件与更新引用，站点行为不变（`skip_specs: true`）。

### Modified Capabilities

无。

## Impact

- 5 个脚本、3 个浏览器脚本、2 份历史文档、1 个文案文件的位置。
- 所有引用这些路径的 import、命令与文档。
