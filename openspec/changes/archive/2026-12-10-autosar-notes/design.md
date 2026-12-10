# 设计

<!-- sdd:section id=1 status=confirmed -->
## 1. 目标与边界

- 写 6 篇 AUTOSAR 笔记，Classic Platform 语境，沿用地图里的平台假设（S32K3、RTD、GCC）。
- AUTOSAR 作为领域地图的第 7 个主题；地图的「还没覆盖的主题」相应少一条。
- Adaptive Platform 只在总览里讲分界（语言、部署、通信模型、实时性），不单独成篇。
- 不动站点代码、不加依赖；内容按现有笔记的篇幅与结构写，不写占位草稿。

<!-- sdd:section id=2 status=confirmed -->
## 2. 笔记内容规格

- 属性：`type: concept`、`domain: AUTOSAR`、`status: 成长`、`created`/`updated` 为 2026-12-10、`tags`、`source`。
- 结构：一句话摘要（`> [!summary]`）→ 为什么重要 → 适用条件 → 编号正文 → 常见坑 → 如何验证 → 与已有知识的联系 → 还没搞懂的问题 → 参考。
- 每篇至少链接 2 篇现有笔记；六篇之间互相链接，地图里按阅读顺序排。
- 术语用 AUTOSAR 官方写法（如 `Rte_Write`、`Dem_SetEventStatus`、`CanIf_Transmit`）；
  具体的配置参数名、地址、时序一律写「以对应 SWS 与工程配置为准」，不编造数字。
- 正文不出现密钥样式、内网地址，也不使用两个字体都没有的字（`✅`、`❌` 除外）。


### Requirement: 六篇 AUTOSAR 笔记的结构
#### Scenario: 每篇笔记可检索且结构完整
- 每篇位于 `src/content/notes/嵌入式软件开发/AUTOSAR/`，属性含 `type: concept`、`domain: AUTOSAR`、`status: 成长`、`tags` 与 `source`。
- 正文以 `> [!summary]` 开头，随后是「为什么重要 / 适用条件 / 编号正文 / 常见坑 / 如何验证 / 与已有知识的联系 / 还没搞懂的问题 / 参考」。
- 每篇至少链接 2 篇现有笔记，六篇互相链接；不出现两个字体都没有的字。

### Requirement: 领域地图登记
#### Scenario: 地图与文件一一对应
- 地图新增 `## AUTOSAR` 一节，按阅读顺序列出并勾选六篇。
- 「还没覆盖的主题」里不再出现 AUTOSAR 条目。
- 构建前的地图检查（`astro.config.mjs`）不报缺口。

<!-- sdd:section id=3 status=confirmed -->
## 3. 同步与验收

- 地图、`about.md`、`scripts/build/ui-text.ts`、`README.md` 的篇数与主题数同步成实测值。
- 构建测试里锁定「当前内容」的数字按构建产物实测更新，不凭估算。
- 验收：`pnpm fonts`、`pnpm build`、`pnpm test` 全绿；地图与笔记一一对应的检查不报缺口。

### Requirement: 全站计数同步
#### Scenario: 计数由内容算出
- `src/content/about.md`、`scripts/build/ui-text.ts`、`README.md` 的篇数、主题数与公开篇数为 33 / 7 / 35，与构建产物一致。

### Requirement: 构建与完整测试通过
#### Scenario: 全量验证
- `pnpm fonts` 通过，`pnpm build` 无失效双链且 Pagefind 索引 35 页，`pnpm test` 全部通过。
