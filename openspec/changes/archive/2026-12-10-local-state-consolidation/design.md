# 设计

<!-- sdd:section id=1 status=confirmed -->
## 一、现状

### Requirement: 本机目录分散

#### Scenario: 体量与用途

- `.audit` 是 4MB 审计截图，`.fonts-src` 是 40MB 源字体，`.superpowers` 是 2.1MB 旧工作流，`.sdd` 是当前工作流状态。

#### Scenario: 工具占用

- `.sdd` 被 se 工具硬编码在根目录，`.astro` 由 Astro 生成，`.git/.github/.vscode` 是仓库目录，都不能移。

<!-- sdd:section id=2 status=confirmed -->
## 二、归并与去重

### Requirement: 根目录只留工具目录

#### Scenario: .local

- `.local/audit` 与 `.local/fonts-src` 收纳本机截图与源字体；根 `.audit`、`.fonts-src` 消失。

#### Scenario: 工作流状态

- `.superpowers` 的旧记录并入 `.sdd/archive/2026-12-07-knowledge-base-site/`，只留 `.sdd` 一处工作流状态。

#### Scenario: 去重

- `.local/audit` 里中间一次审计的 `tiles3` 被最新 `tiles4` 取代，删除；保留第一组 `tiles` 与最新 `tiles4`。

<!-- sdd:section id=3 status=confirmed -->
## 三、验收

### Requirement: 不回归

#### Scenario: 结构测试

- `tests/structure.test.ts` 断言根目录不再有 `.audit`、`.fonts-src`、`.superpowers`。

#### Scenario: 字体与构建

- `pnpm fonts` 使用 `.local/fonts-src`；`pnpm build` 与 `pnpm test` 通过。
