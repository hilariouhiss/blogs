// 笔记的筛选：标题、标签、正文，大小写不敏感。
// 列表页的筛选脚本与首页的示例窗口共用这一个函数；它不读文件、不碰构建，
// 所以在浏览器里直接跑。查询为空时视为全部命中。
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
