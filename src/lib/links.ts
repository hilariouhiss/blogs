// 从 Markdown 语法树里收集指向笔记的链接，供“引用这篇的笔记”用。
// 只认站内 /notes/<标识>/ 形式的 href（可以带 base 前缀、百分号编码、查询串和锚点）；
// 外部链接和别的站内页面不算。同一个来源指向同一篇的多次链接都保留，反向链接要数“多少处”。

export interface MarkdownNode {
  type: string;
  url?: string;
  children?: MarkdownNode[];
}

export interface LinkRecord {
  /** 来源内容 id。 */
  from: string;
  /** 目标笔记 id。 */
  to: string;
}

const NOTE_HREF = /(?:^|\/)notes\/([^/?#]+)\/?$/;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** href → 笔记 id；不是站内笔记链接时返回 null。 */
const noteIdOf = (href: string): string | null => {
  if (HAS_SCHEME.test(href) || href.startsWith('//')) return null;

  const match = href.split(/[?#]/)[0].match(NOTE_HREF);
  if (match === null) return null;

  try {
    return decodeURIComponent(match[1]);
  } catch {
    // 不是合法的百分号编码就按原样用，别让一个坏链接中断整个构建。
    return match[1];
  }
};

/**
 * 收集树里所有指向笔记的链接，按文档顺序返回 `{ from, to }`。
 * `from` 是来源内容的 id（笔记或文章），调用方传入。
 */
export function extractLinks(tree: MarkdownNode, from = ''): LinkRecord[] {
  const links: LinkRecord[] = [];

  const visit = (node: MarkdownNode): void => {
    if (node.type === 'link' && typeof node.url === 'string') {
      const to = noteIdOf(node.url);
      if (to !== null) links.push({ from, to });
    }
    for (const child of node.children ?? []) visit(child);
  };

  visit(tree);
  return links;
}
