// 笔记的筛选：标题、标签、正文，大小写不敏感。
// 列表页的筛选脚本与首页的示例窗口共用这一个函数；它不读文件、不碰构建，
// 所以在浏览器里直接跑。查询为空时视为全部命中。

import { slug } from '../content/slug';

export interface MatchNote {
  /** 标题 */
  t: string;
  /** 原始标签（不做 slug） */
  tags: readonly string[];
  /** 正文的纯文本（空白已压平） */
  text: string;
}

export function match(note: MatchNote, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q === '') return true;
  return (
    note.t.toLowerCase().includes(q) ||
    note.tags.some((tag) => tag.toLowerCase().includes(q)) ||
    note.text.toLowerCase().includes(q)
  );
}

/** HTML 转义：片段里只有自己加的 <mark> 是标签，正文里的尖括号都当字。 */
const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * 搜索结果里的一行片段：命中处前后各取 `radius` 个字，命中处包上 <mark>。
 * 两端被截断的地方加省略号。首页的示例结果在构建时用它生成片段；查不到时取开头一段。
 * 截断点落在词中间时（`…tYIELD()`、`…t 层`），先退/进到空白或中英文标点，
 * 让片段从一个完整的标识符开始、在一个完整的词后结束。
 */
const BOUNDARY = /[\s，。；、：！？,.;:!?]/;

export function excerptAround(text: string, query: string, radius = 20): string {
  const q = query.trim();
  const flat = text.replace(/\s+/g, ' ').trim();
  if (q === '') return escapeHtml(flat.slice(0, radius * 2));

  const index = flat.toLowerCase().indexOf(q.toLowerCase());
  if (index === -1) {
    return `${escapeHtml(flat.slice(0, radius * 2))}${flat.length > radius * 2 ? '…' : ''}`;
  }

  let start = Math.max(0, index - radius);
  let end = Math.min(flat.length, index + q.length + radius);

  // 起点：往回找到词首（前一个字符是边界），而不是从标识符中间开始；
  // 找不到边界就保留原来的截断点（例如一整串没有空格的汉字，切在哪里都不算切断标识符）。
  const limit = Math.max(radius * 2, 8);
  const originalStart = start;
  if (start > 0) {
    let steps = 0;
    while (
      start > 0 &&
      steps < limit &&
      !BOUNDARY.test(flat[start - 1]) &&
      !BOUNDARY.test(flat[start])
    ) {
      start -= 1;
      steps += 1;
    }
    if (start === 0) {
      start = originalStart;
    } else {
      if (BOUNDARY.test(flat[start])) start += 1;
      if (start > index) start = index;
    }
  }

  // 终点：往后找到词尾（当前字符是边界），而不是把标识符切成两半；找不到边界同样保留原截断点。
  const originalEnd = end;
  for (let steps = 0; end < flat.length && steps < limit; steps += 1) {
    if (BOUNDARY.test(flat[end - 1]) || BOUNDARY.test(flat[end])) break;
    end += 1;
  }
  if (end < flat.length && !BOUNDARY.test(flat[end - 1]) && !BOUNDARY.test(flat[end])) {
    end = originalEnd;
  }

  const window = flat.slice(start, end);
  const lower = window.toLowerCase();
  const needle = q.toLowerCase();

  let html = '';
  let cursor = 0;
  for (;;) {
    const at = lower.indexOf(needle, cursor);
    if (at === -1) break;
    html += escapeHtml(window.slice(cursor, at));
    html += `<mark>${escapeHtml(window.slice(at, at + q.length))}</mark>`;
    cursor = at + q.length;
  }
  html += escapeHtml(window.slice(cursor));

  return `${start > 0 ? '…' : ''}${html}${end < flat.length ? '…' : ''}`;
}

export interface TagFilterState {
  /** 地址栏里写的标签原文（去掉两端空白）；没有就是 null。 */
  source: string | null;
  /** 行上 data-tags 用的值：slug(source)。 */
  slug: string | null;
  /** 输入框仍原样保留地址栏的标签时为 true。 */
  active: boolean;
}

/**
 * 地址栏的 ?tag= → 用来比对行上 data-tags 的状态。
 * 原始标签（RTOS、CAN_FD、通信协议）与已经是 slug 的形式（rtos、can-fd）都接受；
 * 编辑输入框后（field 与原文不同）active 变成 false，交回普通的关键词匹配。
 */
export function tagFilter(source: string | null | undefined, field: string): TagFilterState {
  const raw = source?.trim() ? source.trim() : null;
  const normalized = raw === null ? null : slug(raw) || null;
  return {
    source: raw,
    slug: normalized,
    active: normalized !== null && field.trim() === raw,
  };
}
