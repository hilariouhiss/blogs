// 搜索结果的两种小处理，构建时（首页的示例）与浏览器里（Pagefind 的结果）共用：
// - markText：标题里的命中词包上 <mark>（设计文档 6.3：命中的词加下划线），其余文字转义；
// - topicOfUrl：Pagefind 的 data.url 是百分号编码的（/notes/ota-%E6%...），
//   而 /notes-data.js 里的 href 是原样的汉字，两边解码后再比，才找得到主题。
//
// 这个模块不能 import match.ts：列表页的筛选脚本引 match.ts，首页的搜索脚本若也引它，
// Vite 会把 match.ts 拆成两个页面共用的 chunk，列表页的脚本就不再内联（见 tests/build/list.test.ts）。
// 所以转义在这里留一份自己的实现（几行，不值得为它拆共享 chunk）。

/** HTML 转义：只有自己加的标记是标签，其余尖括号与引号都当字。 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 大小写不敏感地把 `query` 的每一处在 `text` 里包成 <mark>；查不到时原样转义。 */
export function markText(text: string, query: string): string {
  const q = query.trim();
  if (q === '') return escapeHtml(text);

  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  let html = '';
  let cursor = 0;
  for (;;) {
    const at = lower.indexOf(needle, cursor);
    if (at === -1) break;
    html += escapeHtml(text.slice(cursor, at));
    html += `<mark>${escapeHtml(text.slice(at, at + q.length))}</mark>`;
    cursor = at + q.length;
  }
  return html + escapeHtml(text.slice(cursor));
}

/** 去掉百分号编码；坏的 `%` 原样留下，不让一条链接把整次搜索弄坏。 */
export function decodeUrl(url: string): string {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}

export interface NoteLink {
  /** /notes-data.js 里的站内地址（原样的汉字）。 */
  href: string;
  topic: string;
}

/**
 * Pagefind 的结果地址 → 主题。两边的地址都解码后再比：Pagefind 写
 * /notes/ota-%E6%80%BB...（也可能带 base），笔记数据写 /blogs/notes/OTA 总体流程...。
 * 地址对不上时返回空串（窗口里那一行就不写主题）。
 */
export function topicOfUrl(url: string, notes: readonly NoteLink[]): string {
  const target = decodeUrl(url);
  if (target === '') return '';
  const hit = notes.find((note) => {
    const href = decodeUrl(note.href);
    return href === target || href.endsWith(target) || target.endsWith(href);
  });
  return hit?.topic ?? '';
}
