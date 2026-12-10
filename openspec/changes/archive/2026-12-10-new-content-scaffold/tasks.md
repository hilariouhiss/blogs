# 任务

### T1 · 向导纯函数与创建逻辑
- [x] T1 实现文件名、模板、地图、创建逻辑并配测试
- 文件: `scripts/new-content.mjs`、`tests/new-content.test.ts`
- 动作: 导出 safeFileName/renderNoteTemplate/insertMapEntry/topicChoices/createContent，测试覆盖纯函数与临时目录创建
- 完成标准: `pnpm vitest run tests/new-content.test.ts` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: 删除这两个文件

### T2 · CLI 与文档
- [x] T2 接上 pnpm new、交互提示与 README
- 文件: `scripts/new-content.mjs`、`package.json`、`README.md`
- 动作: 加 readline 交互与 --help，package.json 增加 new 脚本，README 写用法
- 完成标准: `node scripts/new-content.mjs --help` 通过
- 依赖: T1
- 预期挡位: S
- 回滚: 还原 package.json 与 README，删掉 CLI 部分

### T3 · 全量验证
- [x] T3 跑完整构建与测试
- 文件: `dist/`、`tests/`
- 动作: pnpm build 与 pnpm test，失败则修到绿
- 完成标准: `pnpm build && pnpm test` 通过
- 依赖: T2
- 预期挡位: M
- 回滚: 重新构建即可
