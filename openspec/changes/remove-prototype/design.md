# 设计

<!-- sdd:section id=1 status=confirmed -->
## 一、现状

### Requirement: 删除目标与引用现状

#### Scenario: 目录

- 界面原型在 docs/prototype，34 个入库文件，外加本机 ignored 的 assets、shots 与浏览器配置。

#### Scenario: 引用

- `.gitignore` 的原型 ignore 块、`README.md` 的目录结构、`src/styles/site.css` 的注释、两份历史设计文档与 `tests/structure.test.ts` 都还提到原型。

<!-- sdd:section id=2 status=confirmed -->
## 二、删除与清理

### Requirement: 目录删除且引用清零

#### Scenario: 删除目录

- 先 git rm 入库文件，再删除本机 ignored 文件，整个 docs/prototype 消失。

#### Scenario: 清引用

- `.gitignore` 的原型 ignore 块移除；`README.md` 的目录结构去掉 prototype 一行；`src/styles/site.css` 注释不再指向路径。

#### Scenario: 历史文档

- 两份历史设计文档顶部加一行说明：原型已在后续整理中删除，路径只作历史记录。

#### Scenario: 结构测试

- `tests/structure.test.ts` 改为断言 docs/prototype 不存在。

<!-- sdd:section id=3 status=confirmed -->
## 三、验收

### Requirement: 站点不回归

#### Scenario: 构建与测试

- `pnpm build` 与 `pnpm test` 通过。

#### Scenario: 引用清零

- 仓库内不再有指向 docs/prototype 的路径引用，历史说明除外。
