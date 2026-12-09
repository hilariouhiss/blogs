# 设计

<!-- sdd:section id=1 status=confirmed -->
## 一、现状

### Requirement: 现状引用与目录

现状按可核对的证据记录，改动前后都不改变站点行为。

#### Scenario: 平铺引用

- 构建配置 `astro.config.mjs` 与页面 `src/pages/index.astro` 按级联路径 import `src/lib` 下的模块，平铺布局把职责推到文件名上。

#### Scenario: 根目录本机产物

- 根目录有误建的 `%SystemDrive%`、54MB 的 `.taste-skill` 浏览器配置与旧的 `.preview.log`。

#### Scenario: 原型入库范围

- 界面原型是 350MB 的目录，页面与生成脚本入库，浏览器配置、截图与组件库拷贝留在本机。
- 工具里写死了 `E:/blogs` 盘符路径。

#### Scenario: 死代码

- links.ts 已无生产引用，只剩 `tests/wikilinks.test.ts` 在使用。

<!-- sdd:section id=2 status=confirmed -->
## 二、根目录与本机产物

### Requirement: 根目录只留项目文件

#### Scenario: 删除清单

- 删除 `%SystemDrive%`、根 `.taste-skill` 与 `.preview.log`。

#### Scenario: 保留的本机产物

- `.audit/`、`.superpowers/`、`.sdd/`、`.fonts-src/` 保持 ignore，不随本次删除。

<!-- sdd:section id=3 status=confirmed -->
## 三、原型归入 docs

### Requirement: 原型位置与引用同步

#### Scenario: 目录位置

- 原型在 `docs/prototype/`，根上不再有原型目录。

#### Scenario: 工具路径

- `docs/prototype/tools/_css.mjs` 用 `import.meta.url` 推导 assets，不再出现 `E:/blogs`。

#### Scenario: 引用同步

- `.gitignore`、两份历史设计文档与 `src/styles/site.css` 的注释都指向新位置。

<!-- sdd:section id=4 status=confirmed -->
## 四、lib 分层

### Requirement: lib 按职责分三个目录

#### Scenario: 分组

- `src/lib/content/`、`src/lib/site/`、`src/lib/search/`；`src/lib` 下没有平铺的 `.ts`。

#### Scenario: 死代码删除

- links.ts 与其测试块删除，`tests/wikilinks.test.ts` 保留 `linkHrefs` 覆盖。

#### Scenario: import 更新

- `astro.config.mjs`、`src/content.config.ts`、页面、组件、布局、浏览器脚本与测试的 import 全部指向新位置。

<!-- sdd:section id=5 status=confirmed -->
## 五、验收

### Requirement: 构建与测试不回归

#### Scenario: 结构测试

- `pnpm vitest run tests/structure.test.ts` 通过。

#### Scenario: 构建

- `pnpm build` 通过（脱敏扫描、字体检查、Astro、Pagefind）。

#### Scenario: 测试

- `pnpm test` 271 个测试全绿，包含 `tests/build/`。

#### Scenario: 硬编码清除

- 原型工具中不再出现 `E:/blogs`。

#### Scenario: 重命名可追溯

- `git status` 中原型显示为 rename。

<!-- sdd:section id=6 status=confirmed -->
## 六、决策与不做

### Requirement: 范围边界

#### Scenario: 保留项

- `src/scripts/` 不改名；`src/content/notes/` 不重排。

#### Scenario: 本地产物

- `.audit/`、`.superpowers/`、`.sdd/`、`.fonts-src/` 保留。

- 决策：lib 只分一层、三个目录（content 9 / site 4 / search 2），因为现有模块依赖是单向的（site、search 依赖 content），再细分只会增加 import 噪音。
- 决策：links.ts 直接删除而不是搬到 tests/，因为它已无生产调用方，测试断言的也是死代码。
