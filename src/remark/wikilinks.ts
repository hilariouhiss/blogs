// 双链插件：把 Markdown 文本里的 [[笔记名]] 换成站内链接，找不到目标的换成普通文字。
// 规则见设计文档 6.1。目标怎么解析由调用方注入（resolve），这里不碰 Astro、
// 内容集合或文件系统，vitest 可以直接测。

/** mdast 里用得上的字段；插件只依赖这个最小结构，不引入 @types/mdast。 */
export interface MarkdownNode {
  type: string;
  value?: string;
  url?: string;
  children?: MarkdownNode[];
}

export type Resolve = (target: string) => string | null;
export type OnBroken = (target: string) => void;

// [[…]] 不跨行，目标里不放方括号。`code`/`inlineCode` 不是 text 节点，天然不处理。
const WIKILINK = /\[\[([^\[\]\n]+)\]\]/g;

// 不往里找 text 的节点：代码、原始 HTML、图片，以及已有的链接
// （链接里再套链接不合法，所以 [[…]] 留在原来的 Markdown 链接文字里不动）。
const OPAQUE = new Set([
  'code',
  'inlineCode',
  'html',
  'image',
  'imageReference',
  'link',
  'linkReference',
]);

/**
 * 拆开 [[…]] 里的内容：`|` 后是显示文字，`#` 后是标题。
 * 只有标题时仍指向笔记页，所以目标截掉 `#` 之后；解析器只看目标。
 */
const parseTarget = (inner: string): { target: string; shown: string } => {
  const bar = inner.indexOf('|');
  const beforeAlias = bar === -1 ? inner : inner.slice(0, bar);
  const alias = bar === -1 ? '' : inner.slice(bar + 1);
  const hash = beforeAlias.indexOf('#');
  const target = hash === -1 ? beforeAlias : beforeAlias.slice(0, hash);
  return { target, shown: alias.trim() === '' ? target : alias };
};

/** 把一个 text 节点的值拆成 text/link 节点；没有双链时原样返回一个 text。 */
const splitText = (value: string, resolve: Resolve, onBroken: OnBroken): MarkdownNode[] => {
  const nodes: MarkdownNode[] = [];
  let end = 0;

  for (const match of value.matchAll(WIKILINK)) {
    const start = match.index;
    if (start > end) nodes.push({ type: 'text', value: value.slice(end, start) });

    const { target, shown } = parseTarget(match[1]);
    const href = resolve(target);
    if (href !== null) {
      nodes.push({ type: 'link', url: href, children: [{ type: 'text', value: shown }] });
    } else {
      onBroken(target);
      nodes.push({ type: 'text', value: shown });
    }

    end = start + match[0].length;
  }

  if (end < value.length) nodes.push({ type: 'text', value: value.slice(end) });
  return nodes;
};

const transform = (parent: MarkdownNode, resolve: Resolve, onBroken: OnBroken): void => {
  const children = parent.children;
  if (children === undefined) return;

  const next: MarkdownNode[] = [];
  let replaced = false;

  for (const child of children) {
    if (child.type === 'text' && child.value !== undefined && child.value.includes('[[')) {
      const parts = splitText(child.value, resolve, onBroken);
      // 没有匹配到时 splitText 会原样返回一个 text，保留原节点（连带位置数据）。
      if (parts.length !== 1 || parts[0].value !== child.value) {
        next.push(...parts);
        replaced = true;
        continue;
      }
    }

    if (!OPAQUE.has(child.type)) transform(child, resolve, onBroken);
    next.push(child);
  }

  if (replaced) parent.children = next;
};

/**
 * remark 插件：`resolve` 把双链目标（文件名，可带路径、`.md` 和 `#标题`）映射成
 * href 或 null；`onBroken` 在目标解析不到时被调用一次，参数是去掉 `#标题` 的目标。
 */
export function wikilinks(resolve: Resolve, onBroken: OnBroken) {
  return (tree: MarkdownNode): void => {
    transform(tree, resolve, onBroken);
  };
}
