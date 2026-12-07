// 标签页的数据来源：读内容集合，取已发布的笔记与文章，交给 tags.ts 聚合。
// 笔记的顺序与列表页一致（地图顺序、主题分组），所以标签页上的行也按这个顺序排。

import { getCollection } from 'astro:content';
import { parseMap } from './map';
import { noteRecords, noteSources } from './notes-data';
import { isDraft } from './slug';
import { buildTagIndex, type TagEntry, type TagSource } from './tags';
import { titleOf } from './title';

/** 全部标签（按次数降序）。草稿不进：草稿的标签不生成页面。 */
export async function siteTags(): Promise<TagEntry[]> {
  const base = import.meta.env.BASE_URL;
  const entries = await getCollection('notes');
  const articles = await getCollection('articles');

  const map = parseMap(entries.find((entry) => entry.data.type === 'moc')?.body ?? '');
  const notes: TagSource[] = noteRecords(noteSources(entries), map, base).map((record) => ({
    id: record.id,
    title: record.t,
    topic: record.topic,
    href: record.href,
    tags: record.tags,
  }));

  const published: TagSource[] = articles
    .filter((entry) => !isDraft(entry.data, entry.filePath ?? entry.id))
    .map((entry) => ({
      id: entry.id,
      title: titleOf(entry),
      topic: '文章',
      href: `${base}articles/${entry.id}/`,
      tags: entry.data.tags ?? [],
    }));

  return buildTagIndex(notes, published);
}
