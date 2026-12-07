// 标签页的数据：从已发布的笔记与文章聚合标签，按次数排，再分成四列两屏。
// 这里只放不依赖 Astro 的纯函数：页面、astro.config 的构建前检查与 vitest 读同一份。

import { slug } from './slug';

/** 标签页里的一行：一篇笔记或文章。 */
export interface TagItem {
  /** 笔记／文章的 id */
  id: string;
  title: string;
  /** 所在主题：domain、领域地图、未标领域或「文章」。 */
  topic: string;
  /** 站内地址，例如 /blogs/notes/<id>/ */
  href: string;
}

/** 聚合的输入：一行加上原始标签与草稿标记。 */
export interface TagSource extends TagItem {
  /** 原始标签（不做 slug） */
  tags: readonly string[];
  draft?: boolean;
}

export interface TagEntry {
  /** 原始标签名，标题与 h1 用它 */
  name: string;
  /** 网址里的那一段 */
  slug: string;
  notes: TagItem[];
  articles: TagItem[];
  /** 笔记 + 文章的篇数 */
  count: number;
}

const itemOf = ({ id, title, topic, href }: TagItem): TagItem => ({ id, title, topic, href });

/**
 * 笔记与文章 → 标签列表。草稿不算；同一篇里重复写的标签只算一次；
 * 按次数降序，次数相同按名字排（中文按拼音）。没有标签时返回空数组。
 */
export function buildTagIndex(
  notes: readonly TagSource[],
  articles: readonly TagSource[] = [],
): TagEntry[] {
  const byName = new Map<string, TagEntry>();

  const add = (source: TagSource, kind: 'notes' | 'articles'): void => {
    if (source.draft === true) return;
    const seen = new Set<string>();
    for (const raw of source.tags) {
      const name = raw.trim();
      if (name === '' || seen.has(name)) continue;
      seen.add(name);
      // 只有标点的标签不会有可用的网址，留给重名检查去报，这里不进列表。
      const key = slug(name);
      if (key === '') continue;
      let entry = byName.get(name);
      if (entry === undefined) {
        entry = { name, slug: key, notes: [], articles: [], count: 0 };
        byName.set(name, entry);
      }
      entry[kind].push(itemOf(source));
      entry.count += 1;
    }
  };

  for (const source of notes) add(source, 'notes');
  for (const source of articles) add(source, 'articles');

  return [...byName.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh'),
  );
}

/**
 * 构建前的检查：两个不同的原始标签生成同一个网址（`CAN FD` 与 `CAN-FD`、`RTOS` 与 `rtos`），
 * 标签页会互相覆盖，直接停下并点出两个名字。与 astro.config.mjs 里的地图检查一样在配置阶段跑。
 */
export function checkTagSlugs(names: Iterable<string>): void {
  const bySlug = new Map<string, string>();
  for (const raw of names) {
    const name = raw.trim();
    if (name === '') continue;
    const key = slug(name);
    if (key === '') continue;
    const first = bySlug.get(key);
    if (first !== undefined && first !== name) {
      throw new Error(
        `标签网址冲突：「${first}」与「${name}」都生成网址 tags/${key}/，请统一这两个标签的写法。`,
      );
    }
    bySlug.set(key, name);
  }
}

/**
 * 一屏放 13 行：原型里 101 个标签正好排成「四列 × 13 行」的两屏，1440 宽度下每屏一屏高。
 * 行数按标签总数算，不写死列数——列数由页面与样式决定（桌面四列、窄屏两列或一列）。
 */
export const TAG_ROWS_PER_SCREEN = 13;

/**
 * 标签 → 屏 → 列。每屏最多 `columns * rows` 个，列内先往下排（第一列的前 `rows` 个，
 * 再第二列），与原型一致；最后一列可以不满。少于 `columns * rows` 个时只有一屏。
 */
export function tagScreens(
  tags: readonly TagEntry[],
  columns = 4,
  rows = TAG_ROWS_PER_SCREEN,
): TagEntry[][][] {
  if (tags.length === 0) return [];
  const perScreen = columns * rows;
  const screens: TagEntry[][][] = [];
  for (let start = 0; start < tags.length; start += perScreen) {
    const chunk = tags.slice(start, start + perScreen);
    const perColumn = Math.ceil(chunk.length / columns);
    const columnsOut: TagEntry[][] = [];
    for (let index = 0; index < columns; index += 1) {
      const column = chunk.slice(index * perColumn, (index + 1) * perColumn);
      if (column.length > 0) columnsOut.push(column);
    }
    screens.push(columnsOut);
  }
  return screens;
}

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

const unquote = (value: string): string => {
  const quoted = value.match(/^(['"])([\s\S]*)\1$/);
  if (quoted) return quoted[2].trim();
  return value.replace(/[ \t]+#.*$/, '').trim();
};

/**
 * 从 Markdown 的 frontmatter 读 `tags`。只认网站内容用的简单写法：
 * `tags: [A, B]`、`tags: A`、以及每行一个 `- A` 的块列表。构建前查询标签网址冲突用；
 * 页面上的标签走内容集合（Astro 的 YAML 解析器），不经过这里。
 */
export function frontmatterTags(markdown: string): string[] {
  const frontmatter = markdown.match(FRONTMATTER)?.[1];
  if (frontmatter === undefined) return [];

  const lines = frontmatter.split(/\r?\n/);
  const index = lines.findIndex((line) => /^tags:[ \t]*(.*)$/.test(line));
  if (index === -1) return [];

  const inline = lines[index].match(/^tags:[ \t]*(.*)$/)?.[1]?.trim() ?? '';
  if (inline.startsWith('[')) {
    return inline
      .replace(/^\[/, '')
      .replace(/\]$/, '')
      .split(',')
      .map((item) => unquote(item.trim()))
      .filter((item) => item !== '');
  }
  if (inline !== '' && !inline.startsWith('#')) {
    const value = unquote(inline);
    return value === '' ? [] : [value];
  }

  const tags: string[] = [];
  for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
    const line = lines[cursor];
    if (line.trim() === '') continue;
    const item = line.match(/^[ \t]*-[ \t]+(.*)$/);
    if (item === null) break;
    const value = unquote(item[1].trim());
    if (value !== '') tags.push(value);
  }
  return tags;
}
