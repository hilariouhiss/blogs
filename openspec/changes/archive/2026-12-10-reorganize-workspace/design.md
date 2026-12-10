# 设计

<!-- sdd:section id=1 status=confirmed -->
## 一、现状

### Requirement: 三处职责重叠

#### Scenario: scripts

- 根 `scripts/` 同时放构建检查（fonts、scan-secrets、list-publish）和笔记工具（new-content、note-tool）。

#### Scenario: 同名与旧名

- `src/scripts/` 是浏览器端脚本，与根 `scripts/` 重名；`docs/superpowers/` 是旧工作流名；`src/fonts/` 只剩 `strings.ts`。

<!-- sdd:section id=2 status=confirmed -->
## 二、目标布局

### Requirement: 按职责分层

#### Scenario: scripts

- `scripts/build/` 放构建与发布检查，`scripts/notes/` 放新建/维护笔记的命令；字体文案与 fonts 脚本同目录。

#### Scenario: src 与 docs

- 浏览器脚本在 `src/client/`；历史设计文档在 `docs/plans/` 与 `docs/specs/`；`src/fonts/` 与 `docs/superpowers/` 不再存在。

#### Scenario: 命令不变

- pnpm 命令名不变（build/fonts/publish:list/new/move/rename），只改内部路径。

<!-- sdd:section id=3 status=confirmed -->
## 三、验收

### Requirement: 结构可验证

#### Scenario: 结构测试

- `tests/structure.test.ts` 断言新目录存在、旧目录消失。

#### Scenario: 不回归

- `pnpm build` 与 `pnpm test` 通过。
