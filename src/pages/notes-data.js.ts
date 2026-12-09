import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { parseMap } from '../lib/content/map';
import { noteRecords, noteSources, serializeNotesData } from '../lib/content/notes-data';

// 列表页筛选与首页示例窗口共用的数据：window.NOTES_DATA = { notes: [...] }。
// 草稿不写进来；形状见 src/lib/notes-data.ts 的 NoteRecord。
export const prerender = true;

export const GET: APIRoute = async () => {
  const entries = await getCollection('notes');
  const map = parseMap(entries.find((entry) => entry.data.type === 'moc')?.body ?? '');
  const body = serializeNotesData(
    noteRecords(noteSources(entries), map, import.meta.env.BASE_URL),
  );

  return new Response(body, {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
  });
};
