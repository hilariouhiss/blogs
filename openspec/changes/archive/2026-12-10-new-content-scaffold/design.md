# 设计

<!-- sdd:section id=1 status=confirmed -->
## 一、现状

### Requirement: 手工新建步骤与构建约束

#### Scenario: 模板与位置

- 四套笔记模板在 `src/content/notes/模板/`；主题笔记放在 `src/content/notes/嵌入式软件开发/<主题>/`。

#### Scenario: 地图同步

- `astro.config.mjs` 在构建前要求有 domain 的非草稿笔记与领域地图一一对应，漏登记会直接失败。

<!-- sdd:section id=2 status=confirmed -->
## 二、向导

### Requirement: 一条命令完成脚手架

#### Scenario: 交互流程

- `pnpm new` 先选笔记/文章，再输入标题；笔记再选模板类型与主题（含收件箱）。

#### Scenario: 主题笔记

- 选主题时替换模板里的 domain、放进对应文件夹，并把文件名登记到领域地图对应小节。

#### Scenario: 草稿与文章

- 选收件箱时去掉 domain，文件进 `收件箱/`，按站点规则当草稿；文章生成骨架放进 `src/content/articles/`。

#### Scenario: 文件名

- 标题直接当文件名；重名报错；标题含 `[ ] # |` 时报错，避免破坏双链。

<!-- sdd:section id=3 status=confirmed -->
## 三、验收

### Requirement: 创建结果可验证

#### Scenario: 测试

- `tests/new-content.test.ts` 覆盖文件名清理、模板填充、地图插入、主题推导与创建。

#### Scenario: 不回归

- `pnpm build` 与 `pnpm test` 通过。
