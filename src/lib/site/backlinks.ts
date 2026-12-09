// “引用这篇的笔记”：把指向同一篇的链接按来源合并计数，再排成稳定顺序。
// 草稿不算；顺序优先照领域地图的阅读顺序（`order`），不在地图里的排在后面、
// 按 id 排。调用方把地图笔记的 id 放在 `order` 末尾，地图那篇就自然排在最后。

export interface LinkLike {
  /** 来源内容 id。 */
  from: string;
  /** 目标笔记 id。 */
  to: string;
}

export interface Backlink {
  /** 来源内容 id。 */
  id: string;
  /** 这个来源指向目标笔记的链接处数。 */
  count: number;
}

export function backlinksOf(
  noteId: string,
  links: LinkLike[],
  drafts: Set<string>,
  order: string[],
): Backlink[] {
  const counts = new Map<string, number>();
  for (const { from, to } of links) {
    if (to !== noteId || drafts.has(from)) continue;
    counts.set(from, (counts.get(from) ?? 0) + 1);
  }

  const rank = new Map<string, number>();
  order.forEach((id, index) => {
    if (!rank.has(id)) rank.set(id, index);
  });

  return [...counts]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => {
      const rankA = rank.get(a.id);
      const rankB = rank.get(b.id);
      if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
      if (rankA !== undefined) return -1;
      if (rankB !== undefined) return 1;
      return a.id.localeCompare(b.id);
    });
}
