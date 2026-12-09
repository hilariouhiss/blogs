# 任务

### T1 · 删除原型目录并改结构测试
- [x] T1 删除 docs/prototype 并让结构测试断言它不存在
- 文件: `docs/prototype/`、`tests/structure.test.ts`
- 动作: git rm 入库文件，删除本机 ignored 文件；结构测试改为断言 docs/prototype 不存在
- 完成标准: `pnpm vitest run tests/structure.test.ts -t 原型` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: `git checkout 66280c5 -- docs/prototype`；本机 ignored 文件不可恢复

### T2 · 清理引用
- [x] T2 移除 .gitignore、README、注释与历史文档里的原型引用
- 文件: `.gitignore`、`README.md`、`src/styles/site.css`、`docs/superpowers/plans/2026-12-07-knowledge-base-site.md`、`docs/superpowers/specs/2026-12-05-knowledge-base-design.md`
- 动作: 删 ignore 块与 README 一行，注释去掉路径，历史文档加说明
- 完成标准: `pnpm vitest run tests/structure.test.ts` 通过
- 依赖: T1
- 预期挡位: S
- 回滚: 还原这些文件

### T3 · 全量验证
- [x] T3 重新构建并跑完整测试
- 文件: `dist/`、`tests/`
- 动作: 重新构建并跑完整 vitest，失败则修到绿
- 完成标准: `pnpm build && pnpm test` 通过
- 依赖: T2
- 预期挡位: M
- 回滚: 重新构建即可
