// 正文清理：去掉笔记自己的第一个一级标题（页面标题由布局给），
// 以及任务清单的勾选框（地图笔记里 `- [x] [[笔记]]` 只留文字和链接）。
// 规则见设计文档 6.3。

/** mdast 里用得上的字段；插件只依赖这个最小结构，不引入 @types/mdast。 */
export interface MarkdownNode {
  type: string;
  value?: string;
  depth?: number;
  checked?: boolean | null;
  children?: MarkdownNode[];
}

/** 删掉文档里第一个一级标题。 */
const removeFirstH1 = (node: MarkdownNode): boolean => {
  const children = node.children;
  if (children === undefined) return false;

  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];
    if (child.type === 'heading' && child.depth === 1) {
      children.splice(index, 1);
      return true;
    }
    if (removeFirstH1(child)) return true;
  }

  return false;
};

/** remark 插件：只删第一个一级标题，后面的一级标题保留（正文里可能有）。 */
export function stripFirstH1() {
  return (tree: MarkdownNode): void => {
    removeFirstH1(tree);
  };
}

// 没有 GFM 解析器时，`- [x]` 会原样留在文字里；有解析器时它已经变成 checked，这段是兜底。
const TASK_MARKER = /^\[[ xX]\][ \t]+/;

const stripMarker = (item: MarkdownNode): void => {
  const paragraph = item.children?.find((child) => child.type === 'paragraph');
  const first = paragraph?.children?.[0];
  if (first === undefined || first.type !== 'text' || first.value === undefined) return;

  const rest = first.value.replace(TASK_MARKER, '');
  if (rest === first.value) return;

  if (rest === '') {
    paragraph?.children?.shift();
  } else {
    first.value = rest;
  }
};

const transform = (parent: MarkdownNode): void => {
  const children = parent.children;
  if (children === undefined) return;

  // GFM 的 checkbox 在 mdast 里通常是 listItem.checked，转成 HAST 时才生成节点；
  // 这里也顺手清掉已经存在的 checkbox 节点，两种形态都安全。
  parent.children = children.filter((child) => child.type !== 'checkbox');

  for (const child of parent.children) {
    if (child.type === 'listItem') {
      // 删掉 checked，mdast-util-to-hast 就不会再生成勾选框和 task-list 的类名。
      delete child.checked;
      stripMarker(child);
    }
    transform(child);
  }
};

/** remark 插件：去掉任务清单的勾选框，文字和链接留下。 */
export function stripTaskCheckboxes() {
  return (tree: MarkdownNode): void => {
    transform(tree);
  };
}
