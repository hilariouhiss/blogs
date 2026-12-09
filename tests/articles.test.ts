import { describe, expect, it } from 'vitest';
import {
  ARTICLE_PAGE_SIZE,
  absoluteUrl,
  articleHref,
  articleReadingProps,
  articleRows,
  entryDate,
  feedDescription,
  feedEntries,
  feedItems,
  noteHref,
  sortByDateDesc,
  truncate,
  truncateAtClause,
  type FeedEntry,
} from '../src/lib/content/articles';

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

  it('同一天按 id 排，与传入顺序无关', () => {
    const entries = [
      { id: 'third', created: '2026-01-01' },
      { id: 'first', created: '2026-01-01' },
      { id: 'second', created: '2026-01-01' },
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

describe('articleRows', () => {
  it('先按日期排好再映射：较新的文章排在前面（不按 id、不按传入顺序）', () => {
    const rows = articleRows(
      [
        { id: 'z-older', body: '', data: { title: '旧文章', created: '2026-01-01' } },
        {
          id: 'a-newer',
          body: '',
          data: { title: '新文章', created: '2026-11-01', updated: '2026-12-09' },
        },
      ],
      '/blogs/',
    );
    expect(rows.map((row) => row.id)).toEqual(['a-newer', 'z-older']);
    expect(rows.map((row) => row.href)).toEqual([
      '/blogs/articles/a-newer/',
      '/blogs/articles/z-older/',
    ]);
  });

  it('草稿不进列表；日期与篇数保留', () => {
    const rows = articleRows(
      [
        { id: 'live', body: '', data: { created: '2026-01-01' } },
        { id: 'draft', body: '', data: { created: '2026-02-01', draft: true } },
      ],
      '/blogs',
    );
    expect(rows.map((row) => row.id)).toEqual(['live']);
    expect(rows[0].date).toBe('2026-01-01');
  });

  it('每页 20 篇', () => {
    expect(ARTICLE_PAGE_SIZE).toBe(20);
  });
});

describe('articleReadingProps', () => {
  it('带上标签、日期、字数与二级标题，标题与描述由内容算', () => {
    const props = articleReadingProps(
      {
        id: 'x',
        body: '正文 有 空格',
        data: {
          title: '文章标题',
          created: '2026-12-01',
          updated: '2026-12-02',
          tags: ['RTOS', 'FreeRTOS'],
        },
      },
      [
        { depth: 1, slug: '一', text: '一' },
        { depth: 2, slug: '二', text: '二' },
      ],
    );
    expect(props.title).toBe('文章标题');
    expect(props.desc).toBe('文章标题：非易失的文章。');
    expect(props.tags).toEqual(['RTOS', 'FreeRTOS']);
    expect(props.words).toBe(5);
    expect(props.headings.map((heading) => heading.slug)).toEqual(['二']);
    expect(props.draft).toBe(false);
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

describe('truncateAtClause', () => {
  it('不超过上限时原样返回', () => {
    expect(truncateAtClause('第一句，第二句。', 20)).toBe('第一句，第二句。');
  });

  it('优先断在句号、分号，其次逗号、顿号、冒号', () => {
    expect(truncateAtClause(`${'甲'.repeat(10)}；${'乙'.repeat(20)}`, 15)).toBe(
      `${'甲'.repeat(10)}；…`,
    );
    expect(truncateAtClause(`${'甲'.repeat(10)}，${'乙'.repeat(20)}`, 15)).toBe(
      `${'甲'.repeat(10)}，…`,
    );
  });

  it('没有标点时硬截', () => {
    expect(truncateAtClause('字'.repeat(30), 10)).toBe(`${'字'.repeat(10)}…`);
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

  it('超过上限时断在分句边界，不切在词中间', () => {
    const long = `> [!summary]\n> ${'甲'.repeat(60)}，${'乙'.repeat(100)}。`;
    const description = feedDescription(long, '兜底句');
    expect(description).toBe(`${'甲'.repeat(60)}，…`);
  });
});

describe('feedEntries', () => {
  it('领域地图带上地图说明，其余条目留给 summary', () => {
    const entries = feedEntries(
      [
        {
          id: '嵌入式软件开发地图',
          body: '# 地图',
          data: { title: '嵌入式软件开发地图', type: 'moc', created: '2026-12-04' },
        },
        { id: 'note', body: '> [!summary]\n> 普通笔记。', data: { created: '2026-12-04' } },
      ],
      [{ id: 'a', body: '> [!summary]\n> 文章。', data: { created: '2026-12-04', draft: true } }],
      { mapDescription: '按主题排列的 27 篇笔记。' },
    );
    expect(entries).toHaveLength(3);
    expect(entries[0].description).toBe('按主题排列的 27 篇笔记。');
    expect(entries[0].kind).toBe('note');
    expect(entries[1].description).toBeUndefined();
    expect(entries[2].kind).toBe('article');
    // 草稿标记跟着条目走，feedItems 统一排除。
    expect(entries[2].draft).toBe(true);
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

  it('同一天的条目按 id 排：打乱输入也得到同一个顺序', () => {
    const tied: FeedEntry[] = [
      { id: 'b', kind: 'note', title: 'B', created: '2026-12-04' },
      { id: 'a', kind: 'note', title: 'A', created: '2026-12-04' },
      { id: 'c', kind: 'note', title: 'C', updated: '2026-12-04' },
    ];
    const options = { base: '/blogs/', site: 'https://example.github.io/blogs' };
    const forward = feedItems(tied, options).map((item) => item.title);
    const reversed = feedItems([...tied].reverse(), options).map((item) => item.title);
    expect(forward).toEqual(['A', 'B', 'C']);
    expect(reversed).toEqual(forward);
  });

  it('显式描述优先：领域地图用单独的一句话', () => {
    const items = feedItems(
      [
        {
          id: '嵌入式软件开发地图',
          kind: 'note',
          title: '嵌入式软件开发地图',
          created: '2026-12-04',
          description: '按主题排列的 27 篇笔记，写了阅读顺序。',
        },
      ],
      { base: '/blogs/', site: 'https://example.github.io/blogs' },
    );
    expect(items[0].description).toBe('按主题排列的 27 篇笔记，写了阅读顺序。');
  });
});
