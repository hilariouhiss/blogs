// 全站的笔记索引：文件名 → id、双链记录、领域地图的顺序。
// 在构建时读一遍 src/content 下的 Markdown（页面与 astro.config 都用这一份），
// 结果缓存在模块级变量里，同一进程只读一次。
//
// 这里直接扫原始 Markdown 而不是走 mdast：mdast-util-from-markdown 是 devDependency，
// 页面渲染时要能拿到同一份链接数据。扫描跳过围栏代码块与行内代码，规则与 wikilinks 插件一致。
// 双链只指向笔记；文章可以作为来源，但不能被双链指向。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMap } from '../content/map';
import { buildIds, entryId, frontmatterSlug, isDraft } from '../content/slug';
import { titleOf } from '../content/title';

export interface SourceFile {
  /** 相对集合根目录的路径，正斜杠，例如 `嵌入式软件开发/RTOS/笔记.md`。 */
  file: string;
  markdown: string;
}

export interface SourceMeta {
  id: string;
  title: string;
  /** 相对集合根目录的路径。 */
  file: string;
  /** 去掉路径与 `.md` 的文件名，双链用它找目标。 */
  name: string;
  draft: boolean;
}

export interface LinkRecord {
  /** 来源内容 id。 */
  from: string;
  /** 目标笔记 id。 */
  to: string;
}

export interface BrokenLink {
  from: string;
  /** 双链里写的目标（去掉路径、`.md`、别名与 `#标题`）。 */
  target: string;
}

export interface SiteIndex {
  notes: SourceMeta[];
  articles: SourceMeta[];
  noteById: Map<string, SourceMeta>;
  articleById: Map<string, SourceMeta>;
  /** 文件名 → 笔记；双链靠它解析目标。 */
  noteByName: Map<string, SourceMeta>;
  links: LinkRecord[];
  broken: BrokenLink[];
  /** 领域地图的阅读顺序（id），地图那篇在最后，其余笔记按 id 排在中间。 */
  order: string[];
  /** 草稿 id：反向链接里要把它们去掉。 */
  drafts: Set<string>;
}

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

const bodyOf = (markdown: string): string => markdown.replace(FRONTMATTER, '');

/** 读 frontmatter 里的简单标量（与 slug.ts、astro.config.mjs 的写法一致）。 */
const scalarOf = (markdown: string, key: string): string | undefined => {
  const frontmatter = markdown.match(FRONTMATTER)?.[1];
  if (frontmatter === undefined) return undefined;
  let value = frontmatter.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'))?.[1]?.trim();
  if (!value || value.startsWith('#')) return undefined;
  const quoted = value.match(/^(['"])([\s\S]*)\1$/);
  if (quoted) value = quoted[2].trim();
  else value = value.replace(/[ \t]+#.*$/, '').trim();
  return value || undefined;
};

const nameOf = (file: string): string =>
  file.slice(file.lastIndexOf('/') + 1).replace(/\.md$/i, '').trim();

/** 路径里有以 `.` 开头的段（`.obsidian`、`.trash` 等）：这些文件不是站点内容。 */
export const isHiddenPath = (file: string): boolean =>
  file.split('/').some((segment) => segment.startsWith('.'));

/** 双链目标：去掉路径和 `.md`；别名与 `#标题` 由调用方的正则截掉。 */
const targetName = (target: string): string => nameOf(target.trim());

const FENCE = /^[ \t]*(`{3,}|~{3,})/;
// 与 src/remark/wikilinks.ts 的 WIKILINK 一致：里面不能有方括号或换行。
const WIKILINK = /\[\[([^\[\]\n]+)\]\]/g;

/** 去掉 `|别名` 与 `#标题`，只留目标；与 wikilinks 的 parseTarget 一致。 */
const linkTarget = (inner: string): string => {
  const bar = inner.indexOf('|');
  const beforeAlias = bar === -1 ? inner : inner.slice(0, bar);
  const hash = beforeAlias.indexOf('#');
  return (hash === -1 ? beforeAlias : beforeAlias.slice(0, hash)).trim();
};

/** 把一行里的行内代码（含 ``…`` 这种多反引号写法）替换掉，避免把代码里的双链当链接。 */
const withoutInlineCode = (line: string): string => {
  let out = '';
  let index = 0;
  while (index < line.length) {
    if (line[index] !== '`') {
      out += line[index];
      index += 1;
      continue;
    }
    let run = 0;
    while (line[index + run] === '`') run += 1;
    let close = index + run;
    while (close < line.length) {
      if (line[close] !== '`') {
        close += 1;
        continue;
      }
      let length = 0;
      while (line[close + length] === '`') length += 1;
      if (length === run) break;
      close += length;
    }
    // 没有闭合的行内代码：剩下的原样留下（Markdown 也会把它当普通文字）。
    if (close >= line.length) {
      out += line.slice(index);
      break;
    }
    index = close + run;
  }
  return out;
};

/**
 * 扫一篇 Markdown 里的双链目标，按出现顺序返回。
 * 跳过 frontmatter、围栏代码块与行内代码；`[[目标|别名]]`、`[[目标#标题]]` 只留目标。
 */
export function scanWikiLinks(markdown: string): string[] {
  const links: string[] = [];
  const body = bodyOf(markdown);
  let fence: { char: string; length: number } | undefined;

  for (const line of body.split(/\r?\n/)) {
    const marker = line.match(FENCE);
    if (fence !== undefined) {
      if (marker !== null && marker[1][0] === fence.char && marker[1].length >= fence.length) {
        fence = undefined;
      }
      continue;
    }
    if (marker !== null) {
      fence = { char: marker[1][0], length: marker[1].length };
      continue;
    }

    for (const match of withoutInlineCode(line).matchAll(WIKILINK)) {
      const target = targetName(linkTarget(match[1]));
      if (target !== '') links.push(target);
    }
  }

  return links;
}

const metaOf = (file: string, markdown: string, id: string): SourceMeta => ({
  id,
  title: titleOf({ data: { title: scalarOf(markdown, 'title') }, body: bodyOf(markdown), id }),
  file,
  name: nameOf(file),
  // YAML 的布尔值大小写都合法（True / TRUE）；与集合里的 draft 判断保持一致。
  draft: isDraft({ draft: scalarOf(markdown, 'draft')?.toLowerCase() === 'true' }, file),
});

const indexOf = (files: SourceFile[]): SourceMeta[] => {
  const ids = buildIds(files.map(({ file, markdown }) => ({ file, slug: frontmatterSlug(markdown) })));
  return files.map(({ file, markdown }) => {
    const id = ids.get(file) ?? entryId(file, frontmatterSlug(markdown));
    return metaOf(file, markdown, id);
  });
};

/**
 * 从已读出的 Markdown 建立索引。纯函数，测试可以直接喂夹具；页面用下面的 siteIndex()。
 */
export function buildSiteIndex(notes: SourceFile[], articles: SourceFile[] = []): SiteIndex {
  const noteList = indexOf(notes);
  const articleList = indexOf(articles);

  const noteById = new Map(noteList.map((note) => [note.id, note]));
  const articleById = new Map(articleList.map((article) => [article.id, article]));
  const noteByName = new Map(noteList.map((note) => [note.name, note]));
  const drafts = new Set(
    [...noteList, ...articleList].filter((item) => item.draft).map((item) => item.id),
  );

  const mapNote = notes
    .map(({ file, markdown }, index) => ({ file, markdown, meta: noteList[index] }))
    .find(({ markdown }) => scalarOf(markdown, 'type') === 'moc');

  const order: string[] = [];
  const ranked = new Set<string>();
  if (mapNote !== undefined) {
    for (const name of parseMap(mapNote.markdown).order) {
      const note = noteByName.get(targetName(name));
      if (note === undefined || note.id === mapNote.meta.id || ranked.has(note.id)) continue;
      ranked.add(note.id);
      order.push(note.id);
    }
  }
  // 不在（或没来得及写进）地图里的笔记排在中间，按 id 排。
  for (const note of [...noteList].sort((a, b) => a.id.localeCompare(b.id))) {
    if (ranked.has(note.id) || note.id === mapNote?.meta.id) continue;
    ranked.add(note.id);
    order.push(note.id);
  }
  // 地图那篇永远最后。
  if (mapNote !== undefined) order.push(mapNote.meta.id);

  const links: LinkRecord[] = [];
  const broken: BrokenLink[] = [];
  const sources = [
    ...notes.map((source, index) => ({ meta: noteList[index], markdown: source.markdown })),
    ...articles.map((source, index) => ({ meta: articleList[index], markdown: source.markdown })),
  ];
  for (const { meta: source, markdown } of sources) {
    if (source.draft) continue;
    for (const target of scanWikiLinks(markdown)) {
      const note = noteByName.get(target);
      if (note === undefined || note.draft) {
        broken.push({ from: source.id, target });
        continue;
      }
      links.push({ from: source.id, to: note.id });
    }
  }

  return {
    notes: noteList,
    articles: articleList,
    noteById,
    articleById,
    noteByName,
    links,
    broken,
    order,
    drafts,
  };
}

// 构建时页面跑在 Vite 的 SSR 运行时里，import.meta.url 可能指向打包后的临时文件；
// 指不到 src/content 就退回到项目根目录（astro build / astro dev / vitest 都从根目录跑）。
const CONTENT_ROOT = (() => {
  const besideModule = fileURLToPath(new URL('../content/', import.meta.url));
  if (fs.existsSync(path.join(besideModule, 'notes'))) return besideModule;
  return path.resolve(process.cwd(), 'src/content');
})();

const readCollection = (dir: string, ignored: (file: string) => boolean = () => false): SourceFile[] => {
  const root = path.join(CONTENT_ROOT, dir);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) =>
      path
        .relative(root, path.join(entry.parentPath ?? entry.path, entry.name))
        .split(path.sep)
        .join('/'),
    )
    .filter((file) => !isHiddenPath(file) && !ignored(file))
    .sort()
    .map((file) => ({ file, markdown: fs.readFileSync(path.join(root, file), 'utf8') }));
};

let cached: SiteIndex | undefined;

/** 全站索引：读一遍 src/content，缓存到模块级变量。 */
export function siteIndex(): SiteIndex {
  if (cached === undefined) {
    cached = buildSiteIndex(
      readCollection('notes', (file) => file.startsWith('模板/') || file === '首页.md'),
      readCollection('articles'),
    );
  }
  return cached;
}
