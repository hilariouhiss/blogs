import { describe, expect, it } from 'vitest';
import { backlinksOf } from '../src/lib/site/backlinks';
import { buildSiteIndex, isHiddenPath, scanWikiLinks, siteIndex } from '../src/lib/site/site-index';

describe('scanWikiLinks', () => {
  it('收集双链的目标，别名和标题截掉，路径和 .md 去掉', () => {
    expect(
      scanWikiLinks('见 [[甲]]、[[子目录/乙.md|乙的写法]] 与 [[丙#一节]]。'),
    ).toEqual(['甲', '乙', '丙']);
  });

  it('代码块与行内代码里的不算', () => {
    const markdown = ['`[[行内]]` 是代码', '', '```', '[[代码块]]', '```', '', '[[正文]]'].join(
      '\n',
    );
    expect(scanWikiLinks(markdown)).toEqual(['正文']);
  });

  it('未闭合、括号嵌套与中间带右括号的写法与渲染器一致', () => {
    expect(scanWikiLinks('看 [[PendSV')).toEqual([]);
    expect(scanWikiLinks('[[a [[b]]')).toEqual(['b']);
    expect(scanWikiLinks('[[a]b]]')).toEqual([]);
  });

  it('CRLF 与多反引号行内代码', () => {
    const crlf = ['---', 'title: 甲', '---', '```', '[[代码块]]', '```', '[[正文]]', ''].join('\r\n');
    expect(scanWikiLinks(crlf)).toEqual(['正文']);
    expect(scanWikiLinks('``[[行内]]`` 与 [[正文]]')).toEqual(['正文']);
  });

  it('frontmatter 里的不算', () => {
    expect(scanWikiLinks('---\ntitle: "[[标题]]"\n---\n[[正文]]')).toEqual(['正文']);
  });
});

describe('buildSiteIndex', () => {
  const note = (file: string, markdown = '') => ({ file, markdown });

  it('以 . 开头的目录（.obsidian、.trash）里的文件不算站点内容', () => {
    expect(isHiddenPath('.trash/旧笔记.md')).toBe(true);
    expect(isHiddenPath('嵌入式软件开发/.obsidian/工作区.md')).toBe(true);
    expect(isHiddenPath('嵌入式软件开发/RTOS/笔记.md')).toBe(false);
  });

  it('draft 写成 True / TRUE 也算草稿，与集合的判断一致', () => {
    const index = buildSiteIndex([
      note('甲.md', '[[乙]] [[丙]]'),
      note('乙.md', '---\ndraft: True\n---\n'),
      note('丙.md', '---\ndraft: TRUE\n---\n'),
    ]);

    expect(index.links).toEqual([]);
    expect(index.broken).toEqual([
      { from: '甲', target: '乙' },
      { from: '甲', target: '丙' },
    ]);
    expect(index.drafts.has('乙')).toBe(true);
    expect(index.drafts.has('丙')).toBe(true);
  });

  it('按文件名生成 id，草稿目标算失效链接', () => {
    const index = buildSiteIndex([
      note('甲.md', '[[乙]] [[丙]]'),
      note('乙.md'),
      note('收件箱/丙.md'),
    ]);

    expect(index.links).toEqual([{ from: '甲', to: '乙' }]);
    expect(index.broken).toEqual([{ from: '甲', target: '丙' }]);
    expect(index.drafts.has('丙')).toBe(true);
  });

  it('order 是地图里的顺序（换成 id），其余笔记随后，地图那篇最后', () => {
    const map = [
      '---',
      'type: moc',
      '---',
      '',
      '## 主题甲',
      '- [x] [[乙]]',
      '- [x] [[甲]]',
      '',
      '## 使用说明',
      '- [[不算]]',
    ].join('\n');
    const index = buildSiteIndex([
      note('甲.md'),
      note('乙.md'),
      note('地图.md', map),
      note('其余.md'),
    ]);

    expect(index.order).toEqual(['乙', '甲', '其余', '地图']);
  });
});

describe('真实内容', () => {
  const index = siteIndex();

  it('35 篇笔记、254 处双链、0 处失效', () => {
    expect(index.notes).toHaveLength(35);
    expect(index.links).toHaveLength(254); // 清理同页重复双链后 336 → 254
    expect(index.broken).toEqual([]);
  });

  it('PendSV 笔记有 11 处链接来自 11 篇笔记，地图那篇最后', () => {
    const backlinks = backlinksOf(
      'freertos-任务切换-pendsv-与现场出入栈',
      index.links,
      index.drafts,
      index.order,
    );

    expect(backlinks).toHaveLength(11);
    expect(backlinks.reduce((sum, link) => sum + link.count, 0)).toBe(11);
    expect(backlinks.at(-1)?.id).toBe('嵌入式软件开发地图');
  });
});
