// 文章页、文章列表与订阅源共用的纯函数：站内地址、按日期排序、摘要截断。
// 不依赖 Astro / 内容集合，vitest 直接测；页面与 /rss.xml 只做取数与渲染。

import { firstSentence, summaryOf } from './note-preview';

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
 * 按 `updated ?? created` 倒序。同一天保持传入顺序（Array.prototype.sort 是稳定的），
 * 没有日期的排最后。
 */
export function sortByDateDesc<T extends { created?: string; updated?: string }>(
  entries: readonly T[],
): T[] {
  return [...entries].sort((a, b) => {
    const left = entryDate(a);
    const right = entryDate(b);
    if (left === right) return 0;
    if (left === undefined) return 1;
    if (right === undefined) return -1;
    return left < right ? 1 : -1;
  });
}

/** 按字符（码位）截断，超过上限时补一个省略号；空白先压平。 */
export function truncate(text: string, limit = 120): string {
  const chars = [...text.replace(/\s+/g, ' ').trim()];
  return chars.length <= limit ? chars.join('') : `${chars.slice(0, limit).join('')}…`;
}

/**
 * 订阅源条目的一句话：`> [!summary]` 的第一句；没有提示框或第一句为空时用兜底句。
 * 两段都很长时截到 120 个字，阅读器里不至于占满一屏。
 */
export function feedDescription(body: string | undefined, fallback: string): string {
  const summary = summaryOf(body ?? '');
  const sentence = summary === undefined ? '' : firstSentence(summary);
  return truncate(sentence || fallback, 120);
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
}

export interface FeedItem {
  title: string;
  link: string;
  description: string;
  pubDate?: Date;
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
 * 订阅源条目：草稿排除，按 `updated ?? created` 倒序取前 limit 条。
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
        description: feedDescription(entry.body, fallback),
        ...(pubDate === undefined ? {} : { pubDate }),
      };
    });
}
