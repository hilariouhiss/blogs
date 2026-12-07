// 未标语言的代码块分类。
// 笔记里五十多处用制表线画的图：这类块行高要收紧、不折行，折了图就散了；
// 其余没标语言的块（汇编片段、链接脚本）按普通代码排。
//
// 这是 rehype 插件而不是 remark：类名要落在 <pre> 上，remark 的 data.hProperties
// 在 mdast-util-to-hast 里只作用于内层 <code>。shiki 已经处理过的块带 astro-code 类名
// 与 data-language，标了语言的块内层有 language-*，两种都跳过。
// shiki 的类名顺手改回 shiki（Astro 7 叫 astro-code，原型与设计文档都写 shiki）。

export interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

/** 划线、箭头：出现任意一个就按字符画处理。 */
const DIAGRAM = /[─│┌┐└┘├┤┬┴┼╔╗╚╝═║←→↑↓▼►]/;

const classList = (value: unknown): string[] => {
  if (typeof value === 'string') return value.split(/\s+/).filter(Boolean);
  if (Array.isArray(value)) return value.filter((name): name is string => typeof name === 'string');
  return [];
};

/** shiki 的 hast 用 `class`（字符串），mdast 转出来的用 `className`（数组），两种都认。 */
const classesOf = (node: HastNode): string[] =>
  classList(node.properties?.className ?? node.properties?.class);

const setClasses = (node: HastNode, classes: string[]): void => {
  const properties = { ...node.properties };
  delete properties.class;
  node.properties = { ...properties, className: classes };
};

const textOf = (node: HastNode): string => {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(textOf).join('');
};

const classify = (node: HastNode): void => {
  for (const child of node.children ?? []) {
    if (child.type !== 'element' || child.tagName !== 'pre') {
      classify(child);
      continue;
    }

    const code = child.children?.length === 1 ? child.children[0] : undefined;
    if (code?.type !== 'element' || code.tagName !== 'code') continue;

    const classes = classesOf(child);
    const language = child.properties?.dataLanguage ?? child.properties?.['data-language'];
    const highlighted =
      classes.includes('astro-code') || classes.includes('shiki') || typeof language === 'string';

    // shiki 高亮过的块：保留主题类名，把 Astro 的 astro-code 换回 shiki（与原型一致）。
    if (highlighted) {
      const rest = classes.filter((name) => name !== 'astro-code' && name !== 'shiki');
      setClasses(child, ['shiki', ...rest]);
      continue;
    }

    const tagged = classesOf(code).some((name) => name.startsWith('language-'));
    if (tagged || classes.includes('code')) continue;

    setClasses(child, [...classes, 'code', ...(DIAGRAM.test(textOf(code)) ? ['code--diagram'] : [])]);
  }
};

/** rehype 插件：给没标语言的 <pre> 加 code（字符画再加 code--diagram）。 */
export function fenceKind() {
  return (tree: HastNode): void => {
    classify(tree);
  };
}
