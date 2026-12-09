# 任务

### T1 · 清理根目录垃圾
- [x] T1 删除 %SystemDrive%、根 .taste-skill 浏览器配置与 .preview.log
- 文件: `%SystemDrive%`、`.taste-skill`、`.preview.log`
- 动作: 删除误建目录、根上的浏览器配置与旧日志
- 完成标准: `pnpm vitest run tests/structure.test.ts -t 根目录` 通过
- 依赖: 无
- 预期挡位: S
- 回滚: 目录与日志都是本机产物，重新生成即可

### T2 · 原型移入 docs/prototype
- [x] T2 移动原型目录并修正所有路径引用
- 文件: `原型/`、`.gitignore`、`原型/tools/_css.mjs`、`docs/superpowers/plans/2026-12-07-knowledge-base-site.md`、`docs/superpowers/specs/2026-12-05-knowledge-base-design.md`
- 动作: git mv 原型到 docs/prototype；.gitignore 改路径；_css.mjs 用 import.meta.url 推导 assets；两份历史设计文档里的原型路径同步
- 完成标准: `pnpm vitest run tests/structure.test.ts -t 原型` 通过
- 依赖: T1
- 预期挡位: M
- 回滚: git mv docs/prototype 原型，还原 .gitignore 与 _css.mjs

### T3 · src/lib 分目录并删死代码
- [x] T3 把 lib 按 content/site/search 分组，删除 links.ts 并更新全部 import
- 文件: `src/lib/`、`src/pages/`、`src/components/`、`src/layouts/`、`src/scripts/`、`src/content.config.ts`、`astro.config.mjs`、`tests/`
- 动作: 移动 15 个模块到三个分组目录，删除 links.ts 及其测试块，重写所有相对 import
- 完成标准: `pnpm vitest run tests/structure.test.ts -t src/lib` 通过
- 依赖: T2
- 预期挡位: L
- 回滚: 把三个目录里的模块移回 src/lib，恢复 import；删除的 links.ts 从 git 历史取回

### T4 · 文档与目录说明
- [x] T4 在 README 写目录结构，确认 .gitignore 与新布局一致
- 文件: `README.md`、`.gitignore`
- 动作: README 增加目录结构一节，说明 docs/prototype、openspec 与本机产物；.gitignore 只保留仍然有效的规则
- 完成标准: `pnpm vitest run tests/structure.test.ts` 通过
- 依赖: T3
- 预期挡位: S
- 回滚: 还原 README 与 .gitignore

### T5 · 全量构建与测试
- [x] T5 重新构建并跑完整测试，修掉落差
- 文件: `dist/`、`tests/`
- 动作: 重新构建 dist，跑完整 vitest；失败则修到绿
- 完成标准: `pnpm build && pnpm test` 通过
- 依赖: T4
- 预期挡位: L
- 回滚: 重新构建即可；代码改动按上一个任务回滚
