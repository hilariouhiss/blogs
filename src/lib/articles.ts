// 文章页、文章列表与订阅源共用的纯函数：站内地址、按日期排序、摘要截断。
// 不依赖 Astro / 内容集合，vitest 直接测；页面与 /rss.xml 只做取数与渲染。

import { firstSentence, summaryOf } from './note-preview';
import { isDraft } from './slug';
import { titleOf } from './title';

/** 文章列表每页的篇数（设计文档 6.2：每页 20 篇）。 */
export const ARTICLE_PAGE_SIZE = 20;

/** 内容在站内的地址（base 结尾有没有斜杠都行），例如 /blogs/articles/<id>/。 */
export function contentHref(base: string, kind: 'notes' | 'articles', id: string): string {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}${kind}/${id}/`;
}

export const noteHref = (base: string, id: string): string => contentHref(base, 'notes', id);
export const articleHref = (base: string, id: string): string =>
  contentHref(base, 'articles', id);

/**
 * 绝对网址：站内地址拼到 site 上。订阅源里的链接要能直接点开，
 * 而汉字在 XML 里比百分号编码好读，所以把 URL 规范化后的编码换回字。
 */
export function absoluteUrl(path: string, site: string | URL): string {
  return decodeURI(new URL(path, site).href);
}

/** 排序与订阅源用的日期：最后更新优先，其次写下的日期。 */
export function entryDate(entry: { created?: string; updated?: string }): string | undefined {
  return entry.updated?.trim() || entry.created?.trim() || undefined;
}

/**
 * 按 `updated ?? created` 倒序；同一天按 id 排（不用 localeCompare，换台机器结果一样），
 * 没有日期的排最后。不改动传进来的数组。
 */
export function sortByDateDesc<T extends { id: string; created?: string; updated?: string }>(
  entries: readonly T[],
): T[] {
  return [...entries].sort((a, b) => {
    const left = entryDate(a);
    const right = entryDate(b);
    if (left !== right) {
      if (left === undefined) return 1;
      if (right === undefined) return -1;
      return left < right ? 1 : -1;
    }
    if (a.id === b.id) return 0;
    return a.id < b.id ? -1 : 1;
  });
}

/** 按字符（码位）截断，超过上限时补一个省略号；空白先压平。 */
export function truncate(text: string, limit = 120): string {
  const chars = [...text.replace(/\s+/g, ' ').trim()];
  return chars.length <= limit ? chars.join('') : `${chars.slice(0, limit).join('')}…`;
}

/**
 * 按句子/分句的边界截断：先在窗口里找句号、问号、感叹号、分号，找不到再找逗号、
 * 顿号、冒号；都没有才硬截。订阅源的一句话常常带上几个分句，免得断在词中间。
 */
export function truncateAtClause(text: string, limit = 120): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const chars = [...clean];
  if (chars.length <= limit) return clean;
  const window = chars.slice(0, limit);
  for (const marks of [
    ['。', '！', '？', '；'],
    ['，', '、', '：'],
  ]) {
    for (let index = window.length - 1; index >= 0; index -= 1) {
      if (marks.includes(window[index])) return `${window.slice(0, index + 1).join('')}…`;
    }
  }
  return `${window.join('')}…`;
}

/**
 * 订阅源条目的一句话：`> [!summary]` 的第一句；没有提示框或第一句为空时用兜底句。
 * 第一次截断到 120 个字时尽量落在分句边界上。
 */
export function feedDescription(body: string | undefined, fallback: string): string {
  const summary = summaryOf(body ?? '');
  const sentence = summary === undefined ? '' : firstSentence(summary);
  return truncateAtClause(sentence || fallback, 120);
}

/** 集合里一篇内容的字段（页面已把 frontmatter 解析成这些类型）。 */
export interface ContentEntryLike {
  id: string;
  filePath?: string;
  body?: string;
  data: {
    title?: string;
    created?: string;
    updated?: string;
    tags?: string[];
    type?: string;
    draft?: boolean;
  };
}

/** 文章列表里的一行。日期只用来决定顺序，也顺手显示在行尾。 */
export interface ArticleRow {
  id: string;
  title: string;
  href: string;
  date?: string;
}

/**
 * 文章列表的行：草稿排除，按 `updated ?? created` 倒序，同一天按 id 排。
 * 先排序再映射——映射时把日期丢掉的话，后面的比较就全是 0 了。
 */
export function articleRows(
  entries: readonly ContentEntryLike[],
  base: string,
): ArticleRow[] {
  const rows = entries
    .filter((entry) => !isDraft(entry.data, entry.filePath ?? entry.id))
    .map((entry) => ({
      id: entry.id,
      title: titleOf(entry),
      href: articleHref(base, entry.id),
      created: entryDate(entry.data),
    }));
  return sortByDateDesc(rows).map(({ id, title, href, created }) => ({
    id,
    title,
    href,
    date: created,
  }));
}

/** 阅读页的目录项（Astro 的 headings 里也只取 depth 2）。 */
export interface ReadingHeading {
  depth: number;
  slug: string;
  text: string;
}

/** 文章阅读页要传给 Reading 的全部属性；route 直接展开，免得漏掉某一项。 */
export interface ArticleReadingProps {
  title: string;
  desc: string;
  kind: 'article';
  created?: string;
  updated?: string;
  words: number;
  draft: boolean;
  tags: string[];
  headings: ReadingHeading[];
}

/** 内容条目 + 渲染出的标题 → Reading 的属性。标签、字数与草稿口径与笔记页一致。 */
export function articleReadingProps(
  entry: ContentEntryLike,
  headings: readonly ReadingHeading[],
): ArticleReadingProps {
  const title = titleOf(entry);
  return {
    title,
    desc: `${title}：非易失的文章。`,
    kind: 'article',
    created: entry.data.created,
    updated: entry.data.updated,
    words: [...(entry.body ?? '').replace(/\s/g, '')].length,
    draft: isDraft(entry.data, entry.filePath ?? entry.id),
    tags: entry.data.tags ?? [],
    headings: headings.filter((heading) => heading.depth === 2),
  };
}

/** 订阅源里的一条内容：笔记或文章，字段已经过页面的 frontmatter 解析。 */
export interface FeedEntry {
  id: string;
  kind: 'note' | 'article';
  title: string;
  body?: string;
  created?: string;
  updated?: string;
  draft?: boolean;
  /** 显式给出的一句话（例如领域地图），优先于从 summary 推导。 */
  description?: string;
}

export interface FeedItem {
  title: string;
  link: string;
  description: string;
  pubDate?: Date;
}

/**
 * 集合条目 → 订阅源条目。领域地图用调用方给的地图说明（它没有 `> [!summary]`）；
 * 其余条目由 feedItems 从 summary 推。草稿留给 feedItems 统一排除。
 */
export function feedEntries(
  notes: readonly ContentEntryLike[],
  articles: readonly ContentEntryLike[],
  options: { mapDescription?: string } = {},
): FeedEntry[] {
  const map = (entry: ContentEntryLike, kind: 'note' | 'article'): FeedEntry => ({
    id: entry.id,
    kind,
    title: titleOf(entry),
    body: entry.body,
    created: entry.data.created,
    updated: entry.data.updated,
    draft: isDraft(entry.data, entry.filePath ?? entry.id),
    ...(entry.data.type === 'moc' && options.mapDescription !== undefined
      ? { description: options.mapDescription }
      : {}),
  });
  return [
    ...notes.map((entry) => map(entry, 'note')),
    ...articles.map((entry) => map(entry, 'article')),
  ];
}

export interface FeedOptions {
  /** Astro 的 base（结尾带斜杠）。 */
  base: string;
  /** astro.config 里的 site；条目链接拼成绝对网址。 */
  site: string | URL;
  /** 最多几条，默认 20（设计文档 6.2：最近 20 条）。 */
  limit?: number;
}

/**
 * 订阅源条目：草稿排除，按 `updated ?? created` 倒序（同一天按 id）取前 limit 条。
 * 日期写成 UTC 零点，避免本地时区让日期差一天。
 */
export function feedItems(entries: readonly FeedEntry[], options: FeedOptions): FeedItem[] {
  const { base, site, limit = 20 } = options;
  return sortByDateDesc(entries.filter((entry) => entry.draft !== true))
    .slice(0, limit)
    .map((entry) => {
      const date = entryDate(entry);
      const pubDate =
        date === undefined || Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())
          ? undefined
          : new Date(`${date}T00:00:00Z`);
      const fallback =
        entry.kind === 'article'
          ? `${entry.title}：非易失的文章。`
          : `${entry.title}：非易失的嵌入式笔记。`;
      return {
        title: entry.title,
        link: absoluteUrl(
          entry.kind === 'article' ? articleHref(base, entry.id) : noteHref(base, entry.id),
          site,
        ),
        description: entry.description ?? feedDescription(entry.body, fallback),
        ...(pubDate === undefined ? {} : { pubDate }),
      };
    });
}
