// 站点规模：页脚那句「27 篇嵌入式笔记，6 个主题」在构建时算出来，不写死在文案里。
// 口径按设计文档 6.2：只数有 domain 的公开笔记。领域地图（type: moc）不是一篇领域笔记，
// 《知识库使用指南》没有 domain，两者都不计入；主题数取这些笔记的 domain 去重值。
// 不读地图的 `##` 小节：地图与笔记本来就在构建前被 astro.config.mjs 要求一一对应，
// 而 Base 布局要为数页脚读一次集合，不必再解析一遍地图。

export type StatsEntry = {
  draft?: boolean;
  type?: string;
  domain?: string;
};

export type SiteStats = {
  /** 领域笔记的篇数 */
  notes: number;
  /** 主题数：这些笔记的 domain 去重后的个数 */
  topics: number;
};

export function siteStats(entries: readonly StatsEntry[]): SiteStats {
  const topicNotes = entries.filter((entry) => {
    const domain = entry.domain?.trim();
    return entry.draft !== true && entry.type !== 'moc' && domain !== undefined && domain !== '';
  });
  const domains = new Set(topicNotes.map((entry) => entry.domain?.trim()));
  return { notes: topicNotes.length, topics: domains.size };
}
