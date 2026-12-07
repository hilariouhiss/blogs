// 页面标题：属性里的 title → 正文第一个一级标题 → 文件名（id）。
// 设计文档 6.1：三者都按顺序找，前面的空着才用后面的。

export function titleOf(entry: { data: { title?: string }; body?: string; id?: string }): string {
  const fromFrontmatter = entry.data.title?.trim();
  if (fromFrontmatter) return fromFrontmatter;

  const heading = entry.body?.match(/^#[ \t]+(.+)$/m)?.[1].trim();
  if (heading) return heading;

  return entry.id?.trim() ?? '';
}
