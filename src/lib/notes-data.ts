// 笔记列表与 /notes-data.js 共用的数据形状：一篇笔记的 id、标题、主题、标签、地址与正文纯文本。
// 列表页的筛选脚本读端点里的 text；首页的示例窗口读同一份。所以形状只在这里定义一次，
// 页面与端点都从 noteGroups() / noteRecords() 取数。本模块不依赖 Astro，vitest 直接测。

import type { ParsedMap } from './map';
import { isDraft, slug } from './slug';
import { titleOf } from './title';

/** 领域地图（type: moc）在列表页里的组名。 */
export const MAP_TOPIC = '领域地图';
/** 没有 domain 的笔记在列表页里的组名。 */
export const UNFILED_TOPIC = '未标领域';

/** 集合里的一篇笔记，字段已经过页面/端点的 frontmatter 解析。 */
export interface NoteSource {
  id: string;
  /** 相对集合根目录的路径（正斜杠），地图里只写文件名，这里取最后一段比对。 */
  file: string;
  title: string;
  /** `moc` 是领域地图；其余照常归入 domain。 */
  type?: string;
  domain?: string;
  tags?: string[];
  draft?: boolean;
  /** Markdown 正文（不含 frontmatter）。 */
  body?: string;
}

/** /notes-data.js 里一条记录的形状。 */
export interface NoteRecord {
  id: string;
  /** 标题 */
  t: string;
  /** 所在主题：domain、领域地图或未标领域 */
  topic: string;
  /** 原始标签（不做 slug） */
  tags: string[];
  /** 站内地址，例如 /blogs/notes/<id>/ */
  href: string;
  /** 正文纯文本，空白已压平 */
  text: string;
}

export interface NoteGroup {
  /** 组的锚点（slug 后的 domain；领域地图与未标领域用组名）。 */
  id: string;
  label: string;
  notes: NoteRecord[];
}

/** 内容集合里一条笔记的最小形状；页面与端点都把 getCollection() 的结果换成 NoteSource。 */
export interface NoteEntryLike {
  id: string;
  body?: string;
  filePath?: string;
  data: {
    title?: string;
    type?: string;
    domain?: string;
    tags?: string[];
    draft?: boolean;
  };
}

/** 集合条目 → NoteSource：标题、草稿与文件名的口径与笔记页一致。 */
export function noteSources(entries: readonly NoteEntryLike[]): NoteSource[] {
  return entries.map((entry) => ({
    id: entry.id,
    file: entry.filePath ?? entry.id,
    title: titleOf(entry),
    type: entry.data.type,
    domain: entry.data.domain,
    tags: entry.data.tags ?? [],
    draft: isDraft(entry.data, entry.filePath ?? entry.id),
    body: entry.body ?? '',
  }));
}

const FRONTMATTER = /^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/;
const FENCE = /^[ \t]*(`{3,}|~{3,})/;
const TABLE_RULE = /^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(\|[ \t]*:?-{3,}:?[ \t]*)*\|?[ \t]*$/;
const RULE = /^[ \t]*(?:[-*_][ \t]*){3,}$/;

/** 文件路径的最后一段，去掉 `.md`。地图里的双链目标按这个比对。 */
const nameOf = (file: string): string => {
  const normalized = file.replace(/\\/g, '/');
  return normalized
    .slice(normalized.lastIndexOf('/') + 1)
    .replace(/\.md$/i, '')
    .trim();
};

/**
 * 一行正文的纯文本：去掉行内标记，字都留着。按行做，避免一行的 `**` 与下一行配对。
 */
const inlineText = (line: string): string =>
  line
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // 图片留说明
    .replace(
      /\[\[([^\]|\n]+?)(?:#[^\]|\n]*)?(?:\|([^\]\n]*))?\]\]/g,
      (_match, target: string, alias?: string) => (alias ?? '').trim() || target.trim(),
    )
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // 链接留文字
    .replace(/(`+)([\s\S]*?)\1/g, '$2') // 行内代码去掉反引号，字留着
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,，。；：])/g, '$1$2')
    .replace(/(^|[\s(])__([^_\n]+)__(?=$|[\s).,，。；：])/g, '$1$2')
    .replace(/\\([\\`*_{}\[\]()#+\-.!|>])/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (entity: string, name: string) => {
      const named: Record<string, string> = {
        amp: '&',
        lt: '<',
        gt: '>',
        quot: '"',
        '#39': "'",
        nbsp: ' ',
      };
      return named[name] ?? entity;
    });

/**
 * 正文的纯文本：去掉 frontmatter 与 Markdown 标记，保留每个字（代码也算），
 * 再把所有空白压成一个空格。搜索只在这份文本上做子串匹配。
 */
export function plainText(markdown: string): string {
  const body = markdown.replace(FRONTMATTER, '');
  const lines: string[] = [];
  let fence: { char: string; length: number } | undefined;

  for (const raw of body.split(/\r?\n/)) {
    const marker = raw.match(FENCE);
    if (fence !== undefined) {
      const closes =
        marker !== null && marker[1][0] === fence.char && marker[1].length >= fence.length;
      if (closes) fence = undefined;
      else lines.push(raw); // 代码块里的内容照样留着，搜索要能命中标识符
      continue;
    }
    if (marker !== null) {
      fence = { char: marker[1][0], length: marker[1].length };
      continue;
    }
    if (TABLE_RULE.test(raw) || RULE.test(raw)) continue;

    let line = raw;
    line = line.replace(/^[ \t]*(?:>[ \t]?)+/, ''); // 引用块
    line = line.replace(/^[ \t]{0,3}#{1,6}[ \t]+/, ''); // 标题
    line = line.replace(/^\[![^\]\n]+\][ \t]*/, ''); // 提示框标记 [!summary]
    line = line.replace(/^[ \t]*[-*+][ \t]+\[[ xX]\][ \t]+/, ''); // 任务清单
    line = line.replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/, ''); // 列表符号
    // 表格行（以 | 开头）去掉竖线；双链的 | 是别名分隔符，不能动。
    if (line.trimStart().startsWith('|')) line = line.replace(/\|/g, ' ');
    lines.push(inlineText(line));
  }

  return lines.join(' ').replace(/\s+/g, ' ').trim();
}

const recordOf = (source: NoteSource, topic: string, base: string): NoteRecord => ({
  id: source.id,
  t: source.title,
  topic,
  tags: [...(source.tags ?? [])],
  href: `${base}notes/${source.id}/`,
  text: plainText(source.body ?? ''),
});

/**
 * 列表页的分组：先「领域地图」（type: moc），再按地图里主题出现的顺序分 domain 组，
 * 最后「未标领域」。组的锚点用 slug(domain)——地图的小节名与笔记的 domain 可以不同名
 * （现在地图写「MCU 原理」，笔记写「MCU 基础」），所以组名取笔记的 domain。
 * 组内按地图里列出的顺序；草稿不进列表。
 */
export function noteGroups(sources: NoteSource[], map: ParsedMap, base: string): NoteGroup[] {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  const published = sources.filter((source) => source.draft !== true);
  const groups: NoteGroup[] = [];
  const byDomain = new Map<string, NoteGroup>();
  const seen = new Set<string>();

  const maps = published.filter((source) => source.type === 'moc');
  if (maps.length > 0) {
    groups.push({
      id: slug(MAP_TOPIC),
      label: MAP_TOPIC,
      notes: maps.map((source) => recordOf(source, MAP_TOPIC, prefix)),
    });
    for (const source of maps) seen.add(source.id);
  }

  const add = (source: NoteSource): void => {
    if (source.type === 'moc' || seen.has(source.id)) return;
    const domain = source.domain?.trim();
    if (!domain) return;
    seen.add(source.id);
    let group = byDomain.get(domain);
    if (group === undefined) {
      group = { id: slug(domain), label: domain, notes: [] };
      byDomain.set(domain, group);
      groups.push(group);
    }
    group.notes.push(recordOf(source, domain, prefix));
  };

  // 地图里只写文件名（可能还带路径、别名），按最后一段比对。
  const byName = new Map<string, NoteSource>();
  for (const source of published) byName.set(nameOf(source.file), source);
  for (const topic of map.topics) {
    for (const name of topic.notes) {
      const source = byName.get(nameOf(name));
      if (source !== undefined) add(source);
    }
  }
  // 地图里没列出的领域笔记（构建前会被 astro.config 拦下）按集合顺序补进所属主题。
  for (const source of published) add(source);

  const unfiled = published
    .filter((source) => source.type !== 'moc' && !source.domain?.trim())
    .sort((a, b) => a.title.localeCompare(b.title, 'zh'));
  if (unfiled.length > 0) {
    groups.push({
      id: slug(UNFILED_TOPIC),
      label: UNFILED_TOPIC,
      notes: unfiled.map((source) => recordOf(source, UNFILED_TOPIC, prefix)),
    });
  }

  return groups;
}

/** 按列表页的顺序摊平成记录数组，端点直接用。 */
export function noteRecords(sources: NoteSource[], map: ParsedMap, base: string): NoteRecord[] {
  return noteGroups(sources, map, base).flatMap((group) => group.notes);
}

/** 写成一行可执行的 JS：window.NOTES_DATA = { notes: [...] }; */
export function serializeNotesData(notes: NoteRecord[]): string {
  const json = JSON.stringify({ notes })
    .replace(/</g, '\\u003C')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return `window.NOTES_DATA = ${json};`;
}
