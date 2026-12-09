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

export interface LinkLike {
  from: string;
  to: string;
}

/**
 * 首页「双链和标签」里的双链数：只数两端都是领域笔记（concept）的链接。
 * 领域地图那篇的 27 条是它列的阅读清单，不是笔记之间的引用，不算；
 * 《知识库使用指南》没有 domain，它的链接也不算。现在这个数是 255。
 */
export function conceptLinkCount(
  links: readonly LinkLike[],
  conceptIds: ReadonlySet<string>,
): number {
  return links.filter(({ from, to }) => conceptIds.has(from) && conceptIds.has(to)).length;
}
