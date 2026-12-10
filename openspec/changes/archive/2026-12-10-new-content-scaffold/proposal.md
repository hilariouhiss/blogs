# 提案：新建笔记/文章向导

## Why

新建一篇笔记现在要手动复制模板、填日期、选文件夹；如果写了 domain 还得手动登记领域地图，漏登记会让构建失败。文章则要自己拼 frontmatter。

## What Changes

- 新增 `pnpm new` 向导：选笔记/文章 → 标题 → 笔记再选模板类型与主题。
- 选主题时自动填 domain、放进对应文件夹，并把 `- [ ] [[标题]]` 登记到领域地图；收件箱当草稿。
- 文章生成带标题、摘要提示与正文骨架的文件。
- 标题直接当文件名；重名或标题含 `[ ] # |` 时停下报错。

## Capabilities

### New Capabilities

无：本地开发工具，站点行为不变（`skip_specs: true`）。

### Modified Capabilities

无。

## Impact

- 新增 `scripts/new-content.mjs` 与 `tests/new-content.test.ts`。
- `package.json` 增加 `new` 脚本；README 增加使用说明。
