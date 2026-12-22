import { describe, expect, it } from 'vitest';
import { tables } from '../src/remark/tables';

type Node = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
};

const cell = (tagName: string, text: string): Node => ({
  type: 'element',
  tagName,
  properties: {},
  children: [{ type: 'text', value: text }],
});

const row = (tagName: string, cells: Node[]): Node => ({
  type: 'element',
  tagName,
  properties: {},
  children: [{ type: 'element', tagName: 'tr', properties: {}, children: cells }],
});

const table = (): Node => ({
  type: 'element',
  tagName: 'table',
  properties: {},
  children: [
    row('thead', [cell('th', '文件'), cell('th', '作用')]),
    row('tbody', [cell('td', 'port.c'), cell('td', '任务切换')]),
  ],
});

const root = (children: Node[]): Node => ({ type: 'root', children });

describe('tables', () => {
  const run = (node: Node): Node => {
    tables()(node);
    return node;
  };

  it('表格包进 div.note-table，表头加 scope="col"', () => {
    const node = run(root([table()]));
    const box = node.children?.[0];
    expect(box?.tagName).toBe('div');
    expect(box?.properties?.className).toEqual(['note-table']);
    expect(box?.children?.[0]?.tagName).toBe('table');
    const headers = box?.children?.[0]?.children?.[0]?.children?.[0]?.children ?? [];
    expect(headers.map((th) => th.properties?.scope)).toEqual(['col', 'col']);
  });

  it('重复运行不套两层容器', () => {
    const node = root([table()]);
    const transform = tables();
    transform(node);
    transform(node);
    expect(node.children).toHaveLength(1);
    expect(node.children?.[0]?.tagName).toBe('div');
    expect(node.children?.[0]?.children?.[0]?.tagName).toBe('table');
  });

  it('没有表格的树不动', () => {
    const node = run(
      root([{ type: 'element', tagName: 'p', properties: {}, children: [{ type: 'text', value: 'x' }] }]),
    );
    expect(node.children?.[0]?.tagName).toBe('p');
  });
});
