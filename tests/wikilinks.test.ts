import { describe, it, expect } from 'vitest';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { wikilinks } from '../src/remark/wikilinks';
import { extractLinks } from '../src/lib/links';

type AnyNode = { type: string; value?: string; url?: string; children?: AnyNode[] };

const walk = (node: AnyNode, visit: (node: AnyNode) => void): void => {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
};

const linkHrefs = (tree: AnyNode): string[] => {
  const hrefs: string[] = [];
  walk(tree, (node) => {
    if (node.type === 'link' && typeof node.url === 'string') hrefs.push(node.url);
  });
  return hrefs;
};

const textOf = (tree: AnyNode): string => {
  let text = '';
  walk(tree, (node) => {
    if (node.type === 'text' && typeof node.value === 'string') text += node.value;
  });
  return text;
};

const resolve = (target: string): string | null => (target === '甲' ? '/notes/甲/' : null);

describe('wikilinks', () => {
  const run = (md: string, broken: string[] = [], resolver = resolve): AnyNode => {
    const tree = fromMarkdown(md);
    wikilinks(resolver, broken.push.bind(broken))(tree);
    return tree;
  };

  it('把能解析的目标换成链接，别名只出现在链接文字里', () => {
    const broken: string[] = [];
    const tree = run('见 [[甲]] 与 [[乙|乙的写法]] 与 [[丙#一节]]', broken);

    expect(linkHrefs(tree)).toEqual(['/notes/甲/']);
    expect(broken).toEqual(['乙', '丙']);
    expect(textOf(tree)).toBe('见 甲 与 乙的写法 与 丙');
  });

  it('别名不参与解析，链接文字用别名', () => {
    const broken: string[] = [];
    const tree = run('[[甲|显示的甲]]', broken);

    expect(linkHrefs(tree)).toEqual(['/notes/甲/']);
    expect(textOf(tree)).toBe('显示的甲');
    expect(broken).toEqual([]);
  });

  it('没有目标时是普通文字', () => {
    expect(textOf(run('见 [[乙]]'))).toBe('见 乙');
  });

  it('没有目标但有别名时显示别名', () => {
    expect(textOf(run('见 [[乙|另一个说法]]'))).toBe('见 另一个说法');
  });

  it('标题部分不参与解析，报失效时也不带标题', () => {
    const broken: string[] = [];
    run('[[丁#一节|显示丁]]', broken);

    expect(broken).toEqual(['丁']);
  });

  it('代码里的不是链接', () => {
    expect(linkHrefs(run('`[[甲]]` 是代码'))).toEqual([]);
  });

  it('代码块里的也不是', () => {
    expect(linkHrefs(run('```\n[[甲]]\n```'))).toEqual([]);
  });

  it('一段文字里的多处双链都换掉，顺序不变', () => {
    const tree = run('[[甲]] 和 [[丁]] 和 [[甲|再来一次]]');
    expect(linkHrefs(tree)).toEqual(['/notes/甲/', '/notes/甲/']);
    expect(textOf(tree)).toBe('甲 和 丁 和 再来一次');
  });

  it('强调里的双链也能换掉', () => {
    expect(linkHrefs(run('**[[甲]]**'))).toEqual(['/notes/甲/']);
  });

  it('普通 Markdown 链接里的 [[…]] 不再嵌套成链接', () => {
    expect(linkHrefs(run('[看 [[甲]]](https://example.com/)'))).toEqual([
      'https://example.com/',
    ]);
  });

  it('路径和 .md 原样交给解析器处理', () => {
    const targets: string[] = [];
    run('[[子目录/甲.md|甲]]', [], (target) => {
      targets.push(target);
      return '/notes/甲/';
    });
    expect(targets).toEqual(['子目录/甲.md']);
  });
});

describe('extractLinks', () => {
  const linksOf = (md: string, from: string): { from: string; to: string }[] => {
    const tree = fromMarkdown(md);
    wikilinks(resolve, () => {})(tree);
    return extractLinks(tree, from);
  };

  it('收集指向笔记的链接，带上来源，重复出现都保留', () => {
    expect(linksOf('见 [[甲]] 和 [[甲|又一处]] 与 [[乙]]', 'note-b')).toEqual([
      { from: 'note-b', to: '甲' },
      { from: 'note-b', to: '甲' },
    ]);
  });

  it('普通外部链接与不是笔记的站内链接都不算', () => {
    expect(
      linksOf('[外站](https://example.com/notes/甲/) [列表](/notes/) [标签](/tags/甲/)', 'a'),
    ).toEqual([]);
  });

  it('带 base 前缀、百分号编码和锚点的站内链接也归到笔记 id', () => {
    expect(
      linksOf('[甲](/blogs/notes/甲/) [乙](/blogs/notes/%E4%B9%99/#一节)', 'a'),
    ).toEqual([
      { from: 'a', to: '甲' },
      { from: 'a', to: '乙' },
    ]);
  });

  it('代码里的 [[…]] 不产生记录', () => {
    expect(linksOf('`[[甲]]`\n\n```\n[[甲]]\n```', 'a')).toEqual([]);
  });
});
