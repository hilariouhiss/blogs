import { describe, expect, it } from 'vitest';
import { fenceKind } from '../src/remark/fence-kind';

type Node = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
};

const tree = (text: string, pre: Record<string, unknown> = {}, code: Record<string, unknown> = {}): Node => ({
  type: 'root',
  children: [
    {
      type: 'element',
      tagName: 'pre',
      properties: pre,
      children: [
        {
          type: 'element',
          tagName: 'code',
          properties: code,
          children: [{ type: 'text', value: text }],
        },
      ],
    },
  ],
});

const classes = (node: Node): unknown => node.children?.[0]?.properties?.className;

describe('fenceKind', () => {
  const run = (node: Node): Node => {
    const transform = fenceKind();
    transform(node);
    return node;
  };

  it('字符画加 code code--diagram，普通块只加 code', () => {
    expect(classes(run(tree('A─B')))).toEqual(['code', 'code--diagram']);
    expect(classes(run(tree('ld r0, [r1]')))).toEqual(['code']);
  });

  it('重复运行不会叠加类名', () => {
    const node = tree('┌──┐\n└──┘');
    const transform = fenceKind();
    transform(node);
    transform(node);
    expect(classes(node)).toEqual(['code', 'code--diagram']);

    const plain = tree('ld r0, [r1]');
    transform(plain);
    transform(plain);
    expect(classes(plain)).toEqual(['code']);
  });

  it('标了语言的块不碰', () => {
    const node = run(tree('int x;', {}, { className: ['language-c'] }));
    expect(classes(node)).toBeUndefined();
  });

  it('shiki 块把 astro-code 换回 shiki，重复运行不变', () => {
    const node = tree('int x;', { class: 'astro-code github-light', dataLanguage: 'c' });
    const transform = fenceKind();
    transform(node);
    transform(node);
    expect(classes(node)).toEqual(['shiki', 'github-light']);
  });
});
