# 任务

### T1 · 移动笔记
- [x] T1 实现 moveNote 与地图维护并补测试
- 文件: `scripts/note-tool.mjs`、`tests/note-tool.test.ts`、`scripts/new-content.mjs`
- 动作: 查找笔记、改 domain、移文件、删旧地图条目、插新条目（保留勾选）
- 完成标准: `pnpm vitest run tests/note-tool.test.ts -t 移动` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: 删掉新增文件

### T2 · 重命名笔记
- [x] T2 实现 renameNote：文件、标题、地图与双链
- 文件: `scripts/note-tool.mjs`、`tests/note-tool.test.ts`
- 动作: 改名、改 frontmatter title/H1、跳过代码块重写双链、冲突报错
- 完成标准: `pnpm vitest run tests/note-tool.test.ts -t 重命名` 通过
- 依赖: T1
- 预期挡位: L
- 回滚: 从 git 恢复被改的笔记

### T3 · CLI 与文档
- [x] T3 接上 pnpm move / pnpm rename 与 README
- 文件: `scripts/note-tool.mjs`、`package.json`、`README.md`
- 动作: 命令行参数、交互选笔记、--help、README 用法
- 完成标准: `pnpm move --help` 通过
- 依赖: T2
- 预期挡位: S
- 回滚: 还原 package.json 与 README，删掉 CLI 部分

### T4 · 全量验证
- [x] T4 跑完整构建与测试
- 文件: `dist/`、`tests/`
- 动作: pnpm build 与 pnpm test，失败则修到绿
- 完成标准: `pnpm build && pnpm test` 通过
- 依赖: T3
- 预期挡位: M
- 回滚: 重新构建即可
