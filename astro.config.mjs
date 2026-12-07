// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { checkMap, parseMap } from './src/lib/map.ts';
import { buildIds, frontmatterSlug } from './src/lib/slug.ts';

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
    .filter((file) => !file.split('/').includes('.obsidian') && !ignored(file))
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
buildIds(markdownFiles('src/content/articles'));

const NOTES = 'src/content/notes';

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
for (const { file } of noteFiles) {
  const markdown = fs.readFileSync(path.join(root, NOTES, file), 'utf8');
  if (frontmatterValue(markdown, 'type') === 'moc') {
    mapFiles.push({ file, markdown });
    continue;
  }
  // 草稿不进地图，也不要求列进地图；《知识库使用指南》没有 domain，不归任何主题。
  const isDraft = frontmatterValue(markdown, 'draft') === 'true' || file.includes('收件箱/');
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
  markdown: {
    remarkPlugins: [],
  },
});
