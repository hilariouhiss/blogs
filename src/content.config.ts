import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { buildIds, isDraft, slug } from './lib/slug';

// 标识与草稿判断的纯函数在这里再导出一次，页面统一从内容集合这边取用。
export { buildIds, isDraft, slug };

// YAML 里不带引号的日期会被 Astro 的 frontmatter 解析器读成 Date，
// 统一转成 YYYY-MM-DD 字符串：显示、排序都按字符串来，不受时区影响。
const dateString = z.preprocess(
  (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value),
  z.string().optional(),
);

// tags 可以是单个字符串，也可以是一个列表；统一成列表。
const tagList = z.preprocess(
  (value) => (typeof value === 'string' ? [value] : value),
  z.array(z.string()).optional(),
);

const schema = z.object({
  title: z.string().optional(),
  created: dateString,
  updated: dateString,
  tags: tagList,
  type: z.enum(['concept', 'moc']).default('concept'),
  domain: z.string().optional(),
  status: z.string().optional(),
  source: z.string().optional(),
  draft: z.boolean().default(false),
  slug: z.string().optional(),
});

// 笔记和文章的 id 都只看文件名，不看文件夹：挪动笔记不会改网址。
// 属性里写了 slug 就用它，固定网址。
const idOf = (entry: string, data: Record<string, unknown>): string => {
  const pinned = data.slug;
  if (typeof pinned === 'string' && pinned.trim() !== '') return pinned.trim();
  const file = entry.replace(/\\/g, '/');
  return slug(file.slice(file.lastIndexOf('/') + 1).replace(/\.md$/i, ''));
};

const notes = defineCollection({
  loader: glob({
    pattern: ['**/*.md', '!模板/**', '!首页.md'],
    base: './src/content/notes',
    generateId: ({ entry, data }) => idOf(entry, data),
  }),
  schema,
});

const articles = defineCollection({
  loader: glob({
    pattern: ['**/*.md'],
    base: './src/content/articles',
    generateId: ({ entry, data }) => idOf(entry, data),
  }),
  schema,
});

export const collections = { notes, articles };
