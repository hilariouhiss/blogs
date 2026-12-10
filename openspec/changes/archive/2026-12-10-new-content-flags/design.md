# 设计

<!-- sdd:section id=1 status=confirmed -->
## 一、现状

### Requirement: 现有向导的边界

#### Scenario: 只支持问答

- `pnpm new` 必须逐个回答问题，无法用一条命令带参数创建。

#### Scenario: 属性与打开

- 只写模板自带的属性；tags/status/source 等要创建后手填；创建完打印路径，需要自己打开。

<!-- sdd:section id=2 status=confirmed -->
## 二、参数模式

### Requirement: 参数与向导并存

#### Scenario: 参数创建

- 标题作为位置参数，`--type`、`--domain`/`--inbox`、`--tags`、`--status`、`--source`、`--platform`、`--source-type` 可选。

#### Scenario: 文章与互斥

- `--article` 走文章；与 `--type`/`--domain`/`--inbox` 等互斥；`--domain` 与 `--inbox` 互斥。

#### Scenario: 兼容

- 不带参数时仍是原来的向导；向导多问一个可留空的标签。

<!-- sdd:section id=3 status=confirmed -->
## 三、属性与打开

### Requirement: 生成内容完整、可继续编辑

#### Scenario: 属性写入

- 传入的属性写进 frontmatter；tags 用 JSON 引号列表，避免逗号与空格问题。

#### Scenario: 打开编辑器

- 按 `$VISUAL`、`$EDITOR`、`code` 的顺序打开；失败时打印手动路径，不影响创建。

#### Scenario: 默认行为

- 向导在终端里创建后自动打开；参数模式只有 `--open` 才打开，`--no-open` 关闭。

<!-- sdd:section id=4 status=confirmed -->
## 四、验收

### Requirement: 不回归

#### Scenario: 测试

- `tests/new-content.test.ts` 覆盖参数解析、互斥、属性渲染、参数模式创建。

#### Scenario: 构建与全量测试

- `pnpm build` 与 `pnpm test` 通过。
