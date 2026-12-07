// 笔记的筛选：标题、标签、正文，大小写不敏感。
// 列表页的筛选脚本与首页的示例窗口共用这一个函数；它不读文件、不碰构建，
// 所以在浏览器里直接跑。查询为空时视为全部命中。

import { slug } from './slug';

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
