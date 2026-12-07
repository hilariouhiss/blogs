import { describe, it, expect } from 'vitest';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { callouts } from '../src/remark/callouts';
import { stripFirstH1, stripTaskCheckboxes } from '../src/remark/strip-h1';
import { wikilinks } from '../src/remark/wikilinks';

type AnyNode = {
  type: string;
  value?: string;
  url?: string;
  depth?: number;
  checked?: boolean | null;
  data?: { hName?: string; hProperties?: { className?: string[] } };
  children?: AnyNode[];
};

const walk = (node: AnyNode, visit: (node: AnyNode) => void): void => {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
};

/** 段落/标题里的纯文字（链接、强调里的文字也算，代码原样不算）。 */
const inlineText = (node: AnyNode): string => {
  if (node.type === 'text' && typeof node.value === 'string') return node.value;
  let text = '';
  for (const child of node.children ?? []) text += inlineText(child);
  return text;
};

/** 把块级节点按行拼起来，列表的每一项各占一行。 */
const textOf = (node: AnyNode): string => {
  if (node.type === 'paragraph' || node.type === 'heading') return inlineText(node);
  const parts: string[] = [];
  for (const child of node.children ?? []) {
    if (child.type === 'code') continue;
    const part = textOf(child);
    if (part !== '') parts.push(part);
  }
  return parts.join('\n');
};

const headingsOf = (tree: AnyNode): string[] => {
  const headings: string[] = [];
  walk(tree, (node) => {
    if (node.type === 'heading') headings.push(`${'#'.repeat(node.depth ?? 1)} ${textOf(node)}`);
  });
  return headings;
};

type Callout = { type: string; title: string; text: string };

const calloutOf = (tree: AnyNode): Callout | null => {
  let found: Callout | null = null;
  walk(tree, (node) => {
    if (found !== null) return;
    if (node.type !== 'blockquote' || node.data?.hName !== 'aside') return;

    const className = node.data.hProperties?.className ?? [];
    const type = className.find((name) => name.startsWith('callout--'))?.slice('callout--'.length) ?? '';
    const [title, ...body] = node.children ?? [];
    found = {
      type,
      title: title === undefined ? '' : textOf(title),
      text: body.map(textOf).join('\n'),
    };
  });
  return found;
};

const linkUrlsOf = (tree: AnyNode): string[] => {
  const urls: string[] = [];
  walk(tree, (node) => {
    if (node.type === 'link' && typeof node.url === 'string') urls.push(node.url);
  });
  return urls;
};

describe('callouts', () => {
  const run = (md: string): AnyNode => {
    const tree = fromMarkdown(md) as AnyNode;
    callouts()(tree);
    return tree;
  };

  it('把 Obsidian 提示框换成 aside，标题单独一段', () => {
    const tree = run('> [!summary] 一句话\n>\n> 正文。');
    expect(calloutOf(tree)).toMatchObject({ type: 'summary', title: '一句话', text: '正文。' });

    let blockquote: AnyNode | undefined;
    walk(tree, (node) => {
      if (node.type === 'blockquote') blockquote = node;
    });
    expect(blockquote?.data).toMatchObject({
      hName: 'aside',
      hProperties: { className: ['callout', 'callout--summary'] },
    });
    expect(blockquote?.children?.[0]).toMatchObject({
      type: 'paragraph',
      data: { hProperties: { className: ['callout__title'] } },
    });
    expect(textOf(blockquote?.children?.[0] ?? { type: 'paragraph' })).toBe('一句话');
  });

  it('没有写标题时用类型的中文名', () => {
    expect(calloutOf(run('> [!warning]\n> 小心。'))).toMatchObject({
      type: 'warning',
      title: '注意',
      text: '小心。',
    });
  });

  it('各类型的中文标题', () => {
    const titles: [string, string][] = [
      ['summary', '一句话'],
      ['note', '说明'],
      ['info', '说明'],
      ['tip', '提示'],
      ['warning', '注意'],
      ['caution', '小心'],
      ['important', '重要'],
      ['danger', '危险'],
      ['question', '问题'],
    ];

    for (const [type, title] of titles) {
      expect(calloutOf(run(`> [!${type}]\n> 正文。`))).toMatchObject({ type, title, text: '正文。' });
    }
  });

  it('写了标题时用作者写的标题', () => {
    expect(calloutOf(run('> [!note] 自定义标题\n>\n> 正文。'))).toMatchObject({
      type: 'note',
      title: '自定义标题',
      text: '正文。',
    });
  });

  it('普通引用不动', () => {
    expect(calloutOf(run('> 普通引用'))).toBeNull();
    expect(textOf(run('> 普通引用'))).toBe('普通引用');
  });

  it('不认识的类型不动', () => {
    expect(calloutOf(run('> [!custom] 标题\n> 正文。'))).toBeNull();
  });

  it('原型上的名字不当成类型', () => {
    expect(calloutOf(run('> [!constructor] 标题\n>\n> 正文。'))).toBeNull();
    expect(calloutOf(run('> [!toString]\n> 正文。'))).toBeNull();
  });

  it('CRLF 的提示框也能识别', () => {
    expect(calloutOf(run('> [!warning]\r\n> 小心。'))).toMatchObject({
      type: 'warning',
      title: '注意',
      text: '小心。',
    });
    expect(calloutOf(run('> [!summary] 一句话\r\n>\r\n> 正文。'))).toMatchObject({
      type: 'summary',
      title: '一句话',
      text: '正文。',
    });
  });

  it('代码块里的标记不算', () => {
    const tree = run('```\n> [!summary] 一句话\n```');
    expect(calloutOf(tree)).toBeNull();
    expect(tree.children?.[0]).toMatchObject({ type: 'code' });
    expect(tree.children?.[0]?.value).toBe('> [!summary] 一句话');
  });

  it('提示框里的多段正文都保留', () => {
    expect(calloutOf(run('> [!tip] 提示\n>\n> 第一段。\n>\n> 第二段。'))).toMatchObject({
      title: '提示',
      text: '第一段。\n第二段。',
    });
  });
});

describe('stripFirstH1', () => {
  it('只删第一个一级标题', () => {
    const tree = fromMarkdown('# 标题\n\n正文\n\n# 另一个') as AnyNode;
    stripFirstH1()(tree);

    expect(headingsOf(tree)).toEqual(['# 另一个']);
    expect(textOf(tree)).toContain('正文');
  });

  it('没有一级标题时不动', () => {
    const tree = fromMarkdown('## 标题\n\n正文') as AnyNode;
    stripFirstH1()(tree);

    expect(headingsOf(tree)).toEqual(['## 标题']);
    expect(textOf(tree)).toBe('标题\n正文');
  });

  it('引用里的标题不当作文档标题', () => {
    const tree = fromMarkdown('> # 引用标题\n\n# 真标题') as AnyNode;
    stripFirstH1()(tree);

    expect(headingsOf(tree)).toEqual(['# 引用标题']);
    expect(textOf(tree)).toBe('引用标题');
  });

  it('列表项里的标题不删', () => {
    const tree = fromMarkdown('- # 列表标题') as AnyNode;
    stripFirstH1()(tree);

    expect(headingsOf(tree)).toEqual(['# 列表标题']);
  });
});

describe('stripTaskCheckboxes', () => {
  const parseWithLinks = (md: string): AnyNode => {
    const tree = fromMarkdown(md) as AnyNode;
    wikilinks((target) => `/notes/${target}/`, () => {})(tree);
    return tree;
  };

  it('去掉勾选框，保留文字和链接', () => {
    const list = parseWithLinks('- [x] [[启动流程]]\n- [ ] 待写');
    stripTaskCheckboxes()(list);

    expect(textOf(list)).toBe('启动流程\n待写');
    expect(linkUrlsOf(list)).toEqual(['/notes/启动流程/']);
  });

  it('GFM 解析出的 checked 与 checkbox 节点也清掉', () => {
    const tree: AnyNode = {
      type: 'root',
      children: [
        {
          type: 'list',
          children: [
            {
              type: 'listItem',
              checked: true,
              children: [
                { type: 'checkbox', checked: true, children: [] },
                { type: 'paragraph', children: [{ type: 'text', value: '启动流程' }] },
              ],
            },
            {
              type: 'listItem',
              checked: false,
              children: [
                { type: 'checkbox', checked: false, children: [] },
                { type: 'paragraph', children: [{ type: 'text', value: '待写' }] },
              ],
            },
          ],
        },
      ],
    };

    stripTaskCheckboxes()(tree);

    expect(textOf(tree)).toBe('启动流程\n待写');
    const items: AnyNode[] = [];
    walk(tree, (node) => {
      if (node.type === 'listItem') items.push(node);
    });
    expect(items.map((item) => item.checked)).toEqual([undefined, undefined]);
    expect(items.flatMap((item) => item.children ?? []).some((child) => child.type === 'checkbox')).toBe(
      false,
    );
  });

  it('没有文字的任务项去掉标记和空段落', () => {
    const list = parseWithLinks('- [x]\n- [ ]');
    stripTaskCheckboxes()(list);

    expect(textOf(list)).toBe('');
    const items: AnyNode[] = [];
    walk(list, (node) => {
      if (node.type === 'listItem') items.push(node);
    });
    expect(items).toHaveLength(2);
    expect(items.every((item) => (item.children ?? []).length === 0)).toBe(true);
  });

  it('普通列表不动', () => {
    const tree = fromMarkdown('- 一\n- 二') as AnyNode;
    stripTaskCheckboxes()(tree);

    expect(textOf(tree)).toBe('一\n二');
  });
});
