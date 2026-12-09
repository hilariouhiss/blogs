# 提案：笔记维护命令

## Why

换主题要改 frontmatter、挪文件夹、删旧地图条目、加新条目；改名还要同步地图和全站双链。手改容易漏，漏了构建才报错。

## What Changes

- 新增 `pnpm move`：把笔记换到另一个主题或收件箱，自动改 domain、移文件、维护领域地图，保留勾选状态。
- 新增 `pnpm rename`：改文件名（标题），同步 frontmatter title、第一个 H1、领域地图与全站双链；跳过代码块和行内代码。
- 两条命令都支持交互选择和参数，`--help`。

## Capabilities

### New Capabilities

无：本地工具，站点行为不变（`skip_specs: true`）。

### Modified Capabilities

无。

## Impact

- 新增 `scripts/note-tool.mjs`、`tests/note-tool.test.ts`、package.json 两个脚本、README。
- 复用 `scripts/new-content.mjs` 的路径常量、主题推导与 frontmatter 写入。
