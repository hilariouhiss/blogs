# 任务

### T1 · 建立 change 与红测试
- [x] T1 写 change 文档，先建立 AUTOSAR 主题测试并确认它因笔记缺失而失败
- 文件: `openspec/changes/autosar-notes/`、`tests/autosar-notes.test.ts`
- 动作: 提案、设计与任务分三段确认；测试断言地图有 AUTOSAR 一节、六篇笔记的结构成立
- 完成标准: `pnpm vitest run tests/autosar-notes.test.ts` 失败，失败原因是笔记文件缺失
- 依赖: 无
- 预期挡位: M
- 回滚: 删除 `openspec/changes/autosar-notes/` 与 `tests/autosar-notes.test.ts`

### T2 · 写六篇 AUTOSAR 笔记
- [x] T2 写分层总览、OS、RTE 与 SWC、通信栈、诊断栈、MCAL 六篇笔记
- 文件: `src/content/notes/嵌入式软件开发/AUTOSAR/`
- 动作: 每篇按设计第 2 段的结构写，链接已有笔记并互相链接
- 完成标准: `pnpm vitest run tests/autosar-notes.test.ts` 通过
- 依赖: T1
- 预期挡位: M
- 回滚: 删除 `src/content/notes/嵌入式软件开发/AUTOSAR/`

### T3 · 登记地图并同步全站文案
- [x] T3 地图加 AUTOSAR 一节，删掉「还没覆盖的主题」里的旧条目，改 about、界面文字与 README 的计数
- 文件: `src/content/notes/嵌入式软件开发/嵌入式软件开发地图.md`、`src/content/about.md`、`scripts/build/ui-text.ts`、`README.md`
- 动作: 地图条目按阅读顺序勾选；计数改成实测的 33 篇 / 7 个主题 / 35 篇公开
- 完成标准: `node scripts/build/list-publish.mjs` 打印的公开篇数为 35
- 依赖: T2
- 预期挡位: M
- 回滚: 还原这四个文件

### T4 · 按构建产物同步构建测试
- [x] T4 更新锁定当前内容的构建测试数字（篇数、主题数、标签数、双链数、反向链接数、页数）
- 文件: `tests/build/`、`tests/site-stats.test.ts`、`tests/site-index.test.ts`
- 动作: 先 `pnpm build`，再按实际产物改断言，不改断言意图
- 完成标准: `pnpm vitest run` 全绿
- 依赖: T3
- 预期挡位: M
- 回滚: 还原这些测试文件

### T5 · 字体与全量验证
- [x] T5 缺字时重新生成字体子集，然后跑完整构建与测试
- 文件: `public/fonts/`、`dist/`
- 动作: `pnpm fonts` 列出缺字就 `pnpm fonts:build`；最后跑完整构建与测试
- 完成标准: `pnpm build && pnpm test` 通过
- 依赖: T4
- 预期挡位: S
- 回滚: 还原 `public/fonts/` 并重新构建