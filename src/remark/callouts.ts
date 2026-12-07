// Obsidian 提示框插件：把 `> [!type] 标题` 开头的引用块换成 <aside class="callout ...">，
// 标题单独成段（第一段），正文留在后面。规则见设计文档 6.2。
// 只处理 mdast，不依赖 Astro；`code` 节点没有 text 子节点，代码块里的标记天然不处理。

/** mdast 里用得上的字段；插件只依赖这个最小结构，不引入 @types/mdast。 */
export interface MarkdownNode {
  type: string;
  value?: string;
  data?: {
    hName?: string;
    hProperties?: { className?: string[] };
  };
  children?: MarkdownNode[];
}

/** 类型 → 没写标题时使用的中文标题。 */
const TITLES: Record<string, string> = {
  summary: '一句话',
  note: '说明',
  info: '说明',
  tip: '提示',
  warning: '注意',
  caution: '小心',
  important: '重要',
  danger: '危险',
  question: '问题',
};

// 行首的 `[!type]`，后面可以跟中文标题；只认第一段的第一处文字。
// 行尾同时接受 LF 与 CRLF（mdast 的 text 值里会保留 `\r\n`）。
const MARKER = /^\[!([A-Za-z][\w-]*)\](?:[ \t]+([^\r\n]*))?(?:\r?\n|$)/;

const transformCallout = (node: MarkdownNode): void => {
  const paragraph = node.children?.[0];
  if (paragraph === undefined || paragraph.type !== 'paragraph') return;

  const first = paragraph.children?.[0];
  if (first === undefined || first.type !== 'text' || first.value === undefined) return;

  const match = MARKER.exec(first.value);
  if (match === null) return;

  const type = match[1].toLowerCase();
  // TITLES 是普通对象，`[!constructor]` 会命中原型上的 constructor；用 hasOwn 挡住。
  const defaultTitle = Object.hasOwn(TITLES, type) ? TITLES[type] : undefined;
  if (defaultTitle === undefined) return;

  const title = (match[2] ?? '').trim() || defaultTitle;

  // 去掉标记本身；`[!tip]` 独占一行时，后面换行留下的空文字也一并处理。
  const rest = first.value.slice(match[0].length);
  if (rest === '') {
    paragraph.children?.shift();
  } else {
    first.value = rest;
  }
  if (paragraph.children !== undefined && paragraph.children.length === 0) {
    node.children?.shift();
  }

  node.data = {
    ...node.data,
    hName: 'aside',
    hProperties: { className: ['callout', `callout--${type}`] },
  };
  node.children?.unshift({
    type: 'paragraph',
    data: { hProperties: { className: ['callout__title'] } },
    children: [{ type: 'text', value: title }],
  });
};

const transform = (parent: MarkdownNode): void => {
  for (const child of parent.children ?? []) {
    if (child.type === 'blockquote') transformCallout(child);
    // 代码块没有子节点，这个判断只是让意图更清楚。
    if (child.type !== 'code') transform(child);
  }
};

/** remark 插件：把 Obsidian 提示框转成 aside。 */
export function callouts() {
  return (tree: MarkdownNode): void => {
    transform(tree);
  };
}
