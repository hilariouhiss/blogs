// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import { checkMap, parseMap } from './src/lib/content/map.ts';
import { isHiddenPath, siteIndex } from './src/lib/site/site-index.ts';
import { buildIds, frontmatterSlug } from './src/lib/content/slug.ts';
import { checkTagSlugs, frontmatterTags } from './src/lib/content/tags.ts';
import { callouts } from './src/remark/callouts.ts';
import { fenceKind } from './src/remark/fence-kind.ts';
import { stripFirstH1, stripTaskCheckboxes } from './src/remark/strip-h1.ts';
import { tables } from './src/remark/tables.ts';
import { wikilinks } from './src/remark/wikilinks.ts';

const root = path.dirname(fileURLToPath(import.meta.url));

/**
 * 收集内容目录下的 .md（相对路径，正斜杠），连同 frontmatter 里的 slug，
 * 给 buildIds 查重名。排除项与 content.config.ts 里的 glob 保持一致：
 * 笔记不读 模板/ 和 首页.md。
 */
const markdownFiles = (base, ignored = () => false) => {
  const dir = path.join(root, base);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) =>
      path
        .relative(dir, path.join(entry.parentPath ?? entry.path, entry.name))
        .split(path.sep)
        .join('/'),
    )
    .filter((file) => !isHiddenPath(file) && !ignored(file))
    .map((file) => ({
      file,
      slug: frontmatterSlug(fs.readFileSync(path.join(dir, file), 'utf8')),
    }));
};

// 构建前查一遍：不同文件夹里的同名笔记会抢同一个网址，直接停下并指出两个文件。
const noteFiles = markdownFiles(
  'src/content/notes',
  (file) => file.startsWith('模板/') || file === '首页.md',
);
buildIds(noteFiles);
const articleFiles = markdownFiles('src/content/articles');
buildIds(articleFiles);

const NOTES = 'src/content/notes';
const ARTICLES = 'src/content/articles';

/** 读 frontmatter 里的简单标量（与 frontmatterSlug 的写法一致）。 */
const frontmatterValue = (markdown, key) => {
  const frontmatter = markdown.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  if (frontmatter === undefined) return undefined;
  let value = frontmatter.match(new RegExp(`^${key}:[ \t]*(.*)$`, 'm'))?.[1]?.trim();
  if (!value || value.startsWith('#')) return undefined;
  const quoted = value.match(/^(['"])([\s\S]*)\1$/);
  if (quoted) value = quoted[2].trim();
  else value = value.replace(/[ \t]+#.*$/, '').trim();
  return value || undefined;
};

const noteName = (file) => file.slice(file.lastIndexOf('/') + 1).replace(/\.md$/i, '');

// 领域地图（type: moc）里列出的笔记必须和盘上的笔记一一对应：
// 地图里勾了但文件不在、或新加了一篇却没列进地图，都在构建前带着文件名停下。
const mapFiles = [];
const topicNotes = [];
const tagNames = [];
for (const { file } of noteFiles) {
  const markdown = fs.readFileSync(path.join(root, NOTES, file), 'utf8');
  tagNames.push(...frontmatterTags(markdown));
  if (frontmatterValue(markdown, 'type') === 'moc') {
    mapFiles.push({ file, markdown });
    continue;
  }
  // 草稿不进地图，也不要求列进地图；《知识库使用指南》没有 domain，不归任何主题。
  // YAML 的布尔值大小写都合法（True / TRUE），比较前先转小写。
  const isDraft =
    frontmatterValue(markdown, 'draft')?.toLowerCase() === 'true' || file.includes('收件箱/');
  if (isDraft || frontmatterValue(markdown, 'domain') === undefined) continue;
  topicNotes.push({ file: noteName(file) });
}

if (mapFiles.length !== 1) {
  throw new Error(
    mapFiles.length === 0
      ? '没有找到领域地图：src/content/notes 下需要一篇 frontmatter 写了 type: moc 的笔记。'
      : `领域地图只能有一篇，现在是：${mapFiles.map(({ file }) => file).join('、')}。`,
  );
}

const map = parseMap(mapFiles[0].markdown);
const { missingInMap, missingFiles } = checkMap(topicNotes, map);
if (missingInMap.length > 0 || missingFiles.length > 0) {
  const problems = [];
  if (missingInMap.length > 0) {
    problems.push(`地图里列了但没有文件：${missingInMap.join('、')}`);
  }
  if (missingFiles.length > 0) {
    problems.push(`有笔记但没有列进地图：${missingFiles.join('、')}`);
  }
  throw new Error(`领域地图与笔记不同步：\n- ${problems.join('\n- ')}`);
}

// 标签页的网址是 slug(标签)：两个不同的原始标签生成同一个 slug（`CAN FD` 与 `CAN-FD`）
// 会互相覆盖，与地图检查一样在这里停下并点出两个名字。
for (const { file } of articleFiles) {
  tagNames.push(...frontmatterTags(fs.readFileSync(path.join(root, ARTICLES, file), 'utf8')));
}
checkTagSlugs(tagNames);

// 全站索引在这里建一次：双链的解析、失效收集与反向链接都读同一份。
const index = siteIndex();
const publicBase = `${(process.env.BASE_PATH ?? '/blogs').replace(/\/+$/, '')}/`;

/** 双链目标 → 站内地址；草稿与找不到的目标返回 null。 */
const resolveHref = (target) => {
  const trimmed = target.trim();
  const name = trimmed.slice(trimmed.lastIndexOf('/') + 1).replace(/\.md$/i, '').trim();
  const note = index.noteByName.get(name);
  if (note === undefined || note.draft) return null;
  return `${publicBase}notes/${note.id}/`;
};

// 失效双链在构建结束时汇总成一行，方便所有者修。
const brokenTargets = [];
const onBroken = (target) => {
  const trimmed = target.trim();
  const name = trimmed.slice(trimmed.lastIndexOf('/') + 1).replace(/\.md$/i, '').trim();
  if (name !== '' && !brokenTargets.includes(name)) brokenTargets.push(name);
};

const brokenLinkReport = {
  name: 'broken-wikilinks',
  hooks: {
    'astro:build:done': ({ logger }) => {
      logger.info(
        brokenTargets.length === 0
          ? '失效双链：无'
          : `失效双链：${brokenTargets.join('、')}`,
      );
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: process.env.SITE_URL ?? 'https://example.github.io/blogs',
  base: process.env.BASE_PATH ?? '/blogs',
  output: 'static',
  trailingSlash: 'always',
  // 两条内容生成同一个 id（文件名相同，或 slug 属性相同）时直接构建失败，不悄悄丢一条。
  prerenderConflictBehavior: 'error',
  build: {
    format: 'directory',
  },
  integrations: [brokenLinkReport],
  markdown: {
    // Astro 7 默认的 Sätteri 处理器不跑 remark/rehype 插件；这里显式用 unified 处理器，
    // 双链、提示框、正文清理与代码块分类都挂上去。shiki 配置照旧。
    processor: unified({
      remarkPlugins: [
        () => wikilinks(resolveHref, onBroken),
        callouts,
        stripFirstH1,
        stripTaskCheckboxes,
      ],
      rehypePlugins: [fenceKind, tables],
      // 正文里成对的 ASCII 引号保持原样；中文里被换成 ”…” 不是设计稿的样子。
      smartypants: false,
    }),
    // 深色模式跟着系统走：shiki 给两套主题，深色下由 site.css 换用 --shiki-dark 变量。
    shikiConfig: { themes: { light: 'github-light', dark: 'github-dark' } },
    // 没标语言的代码块留给 fenceKind 分类；否则 shiki 会把它们当 plaintext 高亮，
    // 生成的 <pre> 已经有 shiki 类名，就没法再加 code--diagram 了。
    syntaxHighlight: { type: 'shiki', excludeLangs: ['plaintext'] },
  },
});
