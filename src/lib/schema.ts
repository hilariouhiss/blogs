import { z } from 'astro/zod';

// 集合的属性 schema。放在这里而不是 content.config.ts：后者导入虚拟模块
// `astro:content`，vitest 里跑不起来；纯 schema 不依赖它，单测可以直接 parse。
//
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

export const contentSchema = z.object({
  title: z.string().optional(),
  created: dateString,
  updated: dateString,
  tags: tagList,
  // 只有 moc 是特殊的（领域地图）；其它值第一版不做区分，照常收下。
  type: z.string().default('concept'),
  domain: z.string().optional(),
  status: z.string().optional(),
  source: z.string().optional(),
  draft: z.boolean().default(false),
  slug: z.string().optional(),
});
