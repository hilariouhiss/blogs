# 任务

### T1 · 归并本机目录
- [x] T1 移动 audit/fonts-src 到 .local，合并 superpowers 到 .sdd，删掉 tiles3
- 文件: `.audit/`、`.fonts-src/`、`.superpowers/`、`.sdd/`
- 动作: 本机目录移动与去重，保持 .sdd/.astro 不变
- 完成标准: `pnpm vitest run tests/structure.test.ts` 通过
- 依赖: 无
- 预期挡位: S
- 回滚: 把目录移回根；.superpowers 从 .sdd/archive 取回

### T2 · 同步 ignore、字体脚本与文档
- [x] T2 更新 .gitignore、fonts.mjs、README、历史文档与结构测试
- 文件: `.gitignore`、`scripts/build/fonts.mjs`、`README.md`、`docs/plans/`、`docs/specs/`、`tests/structure.test.ts`
- 动作: `.local/` 忽略；源字体路径改为 `.local/fonts-src`；文档同步
- 完成标准: `pnpm fonts` 通过
- 依赖: T1
- 预期挡位: S
- 回滚: 还原这些文件

### T3 · 全量验证
- [x] T3 跑完整构建与测试
- 文件: `dist/`、`tests/`
- 动作: pnpm build 与 pnpm test，失败则修到绿
- 完成标准: `pnpm build && pnpm test` 通过
- 依赖: T2
- 预期挡位: M
- 回滚: 重新构建即可
