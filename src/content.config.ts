import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { contentSchema } from './lib/content/schema';
import { buildIds, entryId, isDraft, slug } from './lib/content/slug';

// 标识与草稿判断的纯函数在这里再导出一次，页面统一从内容集合这边取用。
export { buildIds, isDraft, slug };

// 笔记和文章的 id 都只看文件名，不看文件夹：挪动笔记不会改网址。
// 属性里写了 slug 就用它，固定网址。
const idOf = (entry: string, data: Record<string, unknown>): string => entryId(entry, data.slug);

const notes = defineCollection({
  loader: glob({
    pattern: ['**/*.md', '!模板/**', '!首页.md'],
    base: './src/content/notes',
    generateId: ({ entry, data }) => idOf(entry, data),
  }),
  schema: contentSchema,
});

const articles = defineCollection({
  loader: glob({
    pattern: ['**/*.md'],
    base: './src/content/articles',
    generateId: ({ entry, data }) => idOf(entry, data),
  }),
  schema: contentSchema,
});

// 关于页的正文由所有者直接改 Markdown（设计文档 6.2），页面只负责套版式。
const about = defineCollection({
  loader: glob({
    pattern: 'about.md',
    base: './src/content',
  }),
});

export const collections = { notes, articles, about };
