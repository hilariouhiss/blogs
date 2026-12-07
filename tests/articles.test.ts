import { describe, expect, it } from 'vitest';
import {
  absoluteUrl,
  articleHref,
  entryDate,
  feedDescription,
  feedItems,
  noteHref,
  sortByDateDesc,
  truncate,
  type FeedEntry,
} from '../src/lib/articles';

describe('站内地址', () => {
  it('base 结尾有没有斜杠都得到同一条地址', () => {
    expect(articleHref('/blogs/', 'freertos-任务切换')).toBe(
      '/blogs/articles/freertos-任务切换/',
    );
    expect(articleHref('/blogs', 'freertos-任务切换')).toBe('/blogs/articles/freertos-任务切换/');
    expect(noteHref('/blogs', 'freertos-任务切换')).toBe('/blogs/notes/freertos-任务切换/');
  });

  it('base 是根时不多出斜杠', () => {
    expect(articleHref('/', 'x')).toBe('/articles/x/');
    expect(noteHref('/', 'x')).toBe('/notes/x/');
  });

  it('绝对网址用 site + 站内地址，汉字不被百分号编码', () => {
    expect(absoluteUrl('/blogs/notes/中文-标识/', 'https://example.github.io/blogs')).toBe(
      'https://example.github.io/blogs/notes/中文-标识/',
    );
    expect(absoluteUrl('/blogs/articles/a/', new URL('https://example.github.io/blogs'))).toBe(
      'https://example.github.io/blogs/articles/a/',
    );
  });
});

describe('entryDate', () => {
  it('优先 updated，其次 created，都没有时返回 undefined', () => {
    expect(entryDate({ created: '2026-01-01', updated: '2026-02-01' })).toBe('2026-02-01');
    expect(entryDate({ created: '2026-01-01' })).toBe('2026-01-01');
    expect(entryDate({})).toBeUndefined();
  });
});

describe('sortByDateDesc', () => {
  it('按 updated ?? created 倒序，没有日期的排最后', () => {
    const entries = [
      { id: 'a', created: '2026-01-01' },
      { id: 'b', created: '2026-01-03' },
      { id: 'c', created: '2026-01-02', updated: '2026-01-04' },
      { id: 'd' },
      { id: 'e', created: '2026-01-04' },
    ];
    expect(sortByDateDesc(entries).map((entry) => entry.id)).toEqual([
      'c',
      'e',
      'b',
      'a',
      'd',
    ]);
  });

  it('同一天保持传入顺序', () => {
    const entries = [
      { id: 'first', created: '2026-01-01' },
      { id: 'second', created: '2026-01-01' },
      { id: 'third', created: '2026-01-01' },
    ];
    expect(sortByDateDesc(entries).map((entry) => entry.id)).toEqual([
      'first',
      'second',
      'third',
    ]);
  });

  it('不改动传进来的数组', () => {
    const entries = [
      { id: 'old', created: '2026-01-01' },
      { id: 'new', created: '2026-01-02' },
    ];
    sortByDateDesc(entries);
    expect(entries.map((entry) => entry.id)).toEqual(['old', 'new']);
  });
});

describe('truncate', () => {
  it('不超过上限时原样返回，空白压平', () => {
    expect(truncate('  a\n b  ', 10)).toBe('a b');
    expect(truncate('一二三', 3)).toBe('一二三');
  });

  it('超过上限时按字符截断并加省略号', () => {
    expect(truncate('一二三四', 3)).toBe('一二三…');
    // 按码位而不是 UTF-16 单元：一个 emoji 算一个字。
    expect(truncate('😀😀', 1)).toBe('😀…');
  });
});

describe('feedDescription', () => {
  it('取一句话提示框里的第一句', () => {
    const body = '> [!summary]\n> Cortex-M 上任务用 PSP、异常用 MSP。\n\n正文接着写。';
    expect(feedDescription(body, '兜底句')).toBe('Cortex-M 上任务用 PSP、异常用 MSP。');
  });

  it('没有 summary 时用兜底句', () => {
    expect(feedDescription(undefined, '兜底句')).toBe('兜底句');
    expect(feedDescription('# 只有标题\n\n没有一句话。', '兜底句')).toBe('兜底句');
  });

  it('很长的一句话截到 120 个字', () => {
    const long = `> [!summary]\n> ${'字'.repeat(130)}。`;
    const description = feedDescription(long, '兜底句');
    expect(description).toHaveLength(121);
    expect(description.endsWith('…')).toBe(true);
  });
});

describe('feedItems', () => {
  const notes: FeedEntry[] = Array.from({ length: 22 }, (_, index) => ({
    id: `note-${index}`,
    kind: 'note',
    title: `笔记 ${index}`,
    created: `2026-01-${String((index % 28) + 1).padStart(2, '0')}`,
  }));

  const entries: FeedEntry[] = [
    { id: 'draft-note', kind: 'note', title: '草稿新笔记', created: '2026-12-09', draft: true },
    { id: 'draft-article', kind: 'article', title: '草稿文章', created: '2026-12-09', draft: true },
    {
      id: 'article-一',
      kind: 'article',
      title: '文章一',
      created: '2026-12-08',
      body: '> [!summary]\n> 文章的一句话。',
    },
    ...notes,
  ];

  it('草稿排除，按日期倒序取最近 20 条', () => {
    const items = feedItems(entries, {
      base: '/blogs/',
      site: 'https://example.github.io/blogs',
    });
    expect(items).toHaveLength(20);
    expect(items[0].title).toBe('文章一');
    expect(items.map((item) => item.title)).not.toContain('草稿新笔记');
    expect(items.map((item) => item.title)).not.toContain('草稿文章');
  });

  it('链接是绝对网址，汉字原样保留', () => {
    const items = feedItems(entries, {
      base: '/blogs/',
      site: 'https://example.github.io/blogs',
    });
    expect(items[0].link).toBe('https://example.github.io/blogs/articles/article-一/');
    for (const item of items) {
      expect(item.link.startsWith('https://example.github.io/blogs/')).toBe(true);
      expect(item.link).not.toContain('%');
    }
  });

  it('标题、描述与日期：summary 当描述，pubDate 是 UTC 零点', () => {
    const items = feedItems(entries, {
      base: '/blogs/',
      site: new URL('https://example.github.io/blogs'),
    });
    expect(items[0].description).toBe('文章的一句话。');
    expect(items[0].pubDate?.toISOString()).toBe('2026-12-08T00:00:00.000Z');
    expect(items[1].description).toContain('：非易失的嵌入式笔记。');
  });

  it('limit 可调，默认 20', () => {
    expect(
      feedItems(entries, { base: '/blogs/', site: 'https://example.github.io/blogs', limit: 3 }),
    ).toHaveLength(3);
  });
});
