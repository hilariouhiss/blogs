import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';
import { feedEntries, feedItems } from '../lib/content/articles';
import { siteStats } from '../lib/site/site-stats';
import { isDraft } from '../lib/content/slug';

// 订阅源：已发布的笔记与文章混在一起，按 updated ?? created 取最近 20 条（设计文档 6.2）。
// 条目链接是绝对网址：site（astro.config）+ base，草稿在任何情况下都不进。
const DESCRIPTION = '非易失：嵌入式软件开发知识库。';

export const GET: APIRoute = async (context) => {
  const site = context.site;
  if (site === undefined) {
    throw new Error('订阅源需要 astro.config 里的 site：没有它拼不出绝对链接。');
  }

  const base = import.meta.env.BASE_URL;
  const [notes, articles] = await Promise.all([
    getCollection('notes'),
    getCollection('articles'),
  ]);
  const publishedNotes = notes.filter(
    (entry) => !isDraft(entry.data, entry.filePath ?? entry.id),
  );

  // 领域地图没有 `> [!summary]`（它用普通引用写总览），单独给一句说明。
  const stats = siteStats(
    publishedNotes.map((entry) => ({
      draft: false,
      type: entry.data.type,
      domain: entry.data.domain,
    })),
  );
  const mapDescription = `按主题排列的 ${stats.notes} 篇笔记，写了阅读顺序、还没覆盖的主题和每篇的状态。`;
  // 提示框、标题与日期的取法与页面一致：标题 titleOf，日期用 schema 收好的字符串。
  const entries = feedEntries(publishedNotes, articles, { mapDescription });

  // 频道链接落在站点根（base）上；站点本身已经带 base 时不重复拼。
  const home = new URL(base, site);

  return rss({
    title: '非易失',
    description: DESCRIPTION,
    site: home,
    customData: '<language>zh-CN</language>',
    items: feedItems(entries, { base, site: home }),
  });
};
