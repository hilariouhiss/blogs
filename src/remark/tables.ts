// 表格：包一层可横向滚动的容器，给表头补 scope。
//
// 窄屏下含长标识符的单元格会把表格撑出正文栏，而 body 是 overflow-x: clip，
// 溢出部分直接被裁掉、滚不到。包一层容器后只有表格自己横向滚动。
// 表头的 scope 让读屏器能报出「这一列的表头是哪个」（WCAG 1.3.1）。

export interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const scopeHeaders = (table: HastNode): void => {
  for (const section of table.children ?? []) {
    if (section.type !== 'element' || section.tagName !== 'thead') continue;
    for (const row of section.children ?? []) {
      for (const cell of row.children ?? []) {
        if (cell.type === 'element' && cell.tagName === 'th') {
          cell.properties = { ...cell.properties, scope: 'col' };
        }
      }
    }
  }
};

const classList = (node: HastNode): string[] => {
  const value = node.properties?.className ?? node.properties?.class;
  if (typeof value === 'string') return value.split(/\s+/).filter(Boolean);
  if (Array.isArray(value)) return value.filter((name): name is string => typeof name === 'string');
  return [];
};

const wrap = (node: HastNode): void => {
  const children = node.children;
  if (children === undefined) return;
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];
    if (child.type !== 'element') continue;
    if (child.tagName === 'table') {
      scopeHeaders(child);
      children[index] = {
        type: 'element',
        tagName: 'div',
        properties: { className: ['note-table'] },
        children: [child],
      };
      continue;
    }
    // 已经包好的容器不重复套（与 fence-kind 一样，重复运行结果不变）。
    if (child.tagName === 'div' && classList(child).includes('note-table')) continue;
    wrap(child);
  }
};

/** rehype 插件：table 包进 div.note-table，thead 里的 th 加 scope="col"。 */
export function tables() {
  return (tree: HastNode): void => {
    wrap(tree);
  };
}
