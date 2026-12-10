# 任务

### T1 · scripts 按职责拆分
- [x] T1 移动 scripts 与字体文案，更新命令、import 与构建断言
- 文件: `scripts/`、`src/fonts/strings.ts`、`package.json`、`tests/`
- 动作: build/ 与 notes/ 分组，ui-text.ts 放到 build/，同步 package.json、测试 import 与 home.test 的构建命令断言
- 完成标准: `pnpm vitest run tests/fonts.test.ts tests/scan.test.ts tests/list-publish.test.ts tests/new-content.test.ts tests/note-tool.test.ts tests/build/home.test.ts` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: 把脚本移回根 scripts，恢复 import

### T2 · src/client 与 docs 扁平化
- [x] T2 改名 src/scripts 与 docs/superpowers，更新页面 import
- 文件: `src/scripts/`、`src/pages/`、`docs/`、`tests/structure.test.ts`
- 动作: src/scripts → src/client；docs/superpowers/plans|specs → docs/plans|specs；更新 3 处页面 import
- 完成标准: `pnpm vitest run tests/structure.test.ts` 通过
- 依赖: T1
- 预期挡位: S
- 回滚: 反向 git mv，恢复 import

### T3 · README 与全量验证
- [x] T3 更新目录结构与命令说明，跑完整构建与测试
- 文件: `README.md`、`dist/`、`tests/`
- 动作: 更新 README 目录树与 node 脚本路径；pnpm build 与 pnpm test 修到绿
- 完成标准: `pnpm build && pnpm test` 通过
- 依赖: T2
- 预期挡位: M
- 回滚: 还原 README；重新构建
