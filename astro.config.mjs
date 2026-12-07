// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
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
buildIds(markdownFiles('src/content/notes', (file) => file.startsWith('模板/') || file === '首页.md'));
buildIds(markdownFiles('src/content/articles'));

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
