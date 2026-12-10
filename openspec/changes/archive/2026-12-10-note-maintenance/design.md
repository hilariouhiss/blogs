# 设计

<!-- sdd:section id=1 status=confirmed -->
## 一、现状

### Requirement: 手工维护的成本

#### Scenario: 换主题

- 笔记换主题要同时改 frontmatter 的 domain、移动文件、删旧地图条目、加新条目；少一步构建就停。

#### Scenario: 改名

- 文件名是网址和双链目标；改名会改网址，并让地图和别的笔记里的 `[[旧名]]` 失效。

<!-- sdd:section id=2 status=confirmed -->
## 二、移动

### Requirement: pnpm move 保持地图与 domain 一致

#### Scenario: 主题之间

- 文件移到目标主题文件夹，domain 改成目标主题，旧地图条目删除、新小节插入，保留 `[x]` 勾选状态。

#### Scenario: 进出收件箱

- 移到收件箱时删掉 domain 与地图条目；从收件箱移到主题时补 domain 并登记地图。

<!-- sdd:section id=3 status=confirmed -->
## 三、重命名

### Requirement: pnpm rename 同步标题与双链

#### Scenario: 标题与文件

- 文件改名；frontmatter 有 title 就改，第一个 H1 是旧标题时也改。

#### Scenario: 地图与双链

- 地图条目的目标与全站 `[[旧名]]`、`[[旧名|别名]]`、`[[路径/旧名#标题]]` 都改成新名；代码块与行内代码不动。

#### Scenario: 冲突

- 新文件名已存在或会生成同一网址时直接报错，不覆盖。

<!-- sdd:section id=4 status=confirmed -->
## 四、验收

### Requirement: 可验证

#### Scenario: 测试

- `tests/note-tool.test.ts` 覆盖移动、重命名、地图勾选、代码块跳过与冲突。

#### Scenario: 不回归

- `pnpm build` 与 `pnpm test` 通过。
