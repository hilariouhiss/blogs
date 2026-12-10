# 提案：归并本机隐藏目录

## Why

根目录有 4 个本机产物目录：`.audit`（4MB 截图）、`.fonts-src`（40MB 源字体）、`.superpowers`（2.1MB 旧工作流）、`.sdd`（当前工作流状态）。前三个用途不同却都占根目录，`.superpowers` 与 `.sdd` 还是同一类工作流状态。

## What Changes

- `.audit` → `.local/audit`；`.fonts-src` → `.local/fonts-src`。
- `.superpowers` 的旧项目记录并入 `.sdd/archive/2026-12-07-knowledge-base-site/`，删掉重复的 `.superpowers`。
- `.local/audit` 里被最新一组取代的中间 `tiles3` 删除；保留第一组与最新一组。
- `.gitignore` 用 `.local/` 代替 `.audit/` 与 `.fonts-src/`；字体脚本、README、历史文档、结构测试同步。

## Capabilities

### New Capabilities

无：只移动本机目录与更新引用，站点行为不变（`skip_specs: true`）。

### Modified Capabilities

无。

## Impact

- 根目录少 3 个隐藏目录；`.sdd`、`.astro`、`.git/.github/.vscode` 保持原位。
- `scripts/build/fonts.mjs` 的源字体目录；README 与两份历史文档；`tests/structure.test.ts`。
