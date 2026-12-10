# 任务

### T1 · 参数解析与属性写入
- [x] T1 实现 parseOptions/属性渲染并补测试
- 文件: `scripts/new-content.mjs`、`tests/new-content.test.ts`
- 动作: 参数解析、tags 归一化、frontmatter 字段写入、createContent 透传
- 完成标准: `pnpm vitest run tests/new-content.test.ts` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: 删掉新增的解析与字段代码，保留原向导

### T2 · 参数模式接入与打开编辑器
- [x] T2 让 runCli 支持参数模式、向导标签、打开编辑器，并更新 README
- 文件: `scripts/new-content.mjs`、`README.md`
- 动作: 非交互分支、$EDITOR 打开、--help、README 参数示例
- 完成标准: `pnpm new --help` 通过
- 依赖: T1
- 预期挡位: S
- 回滚: 还原 README 与 CLI 分支

### T3 · 全量验证
- [x] T3 跑完整构建与测试
- 文件: `dist/`、`tests/`
- 动作: pnpm build 与 pnpm test，失败则修到绿
- 完成标准: `pnpm build && pnpm test` 通过
- 依赖: T2
- 预期挡位: M
- 回滚: 重新构建即可
