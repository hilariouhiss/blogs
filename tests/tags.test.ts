import { describe, expect, it } from 'vitest';
import {
  buildTagIndex,
  checkTagSlugs,
  frontmatterTags,
  tagScreens,
  TAG_ROWS_PER_SCREEN,
  type TagEntry,
  type TagSource,
} from '../src/lib/content/tags';

// 标签页的数据与构建前检查都是纯函数：页面、astro.config 与这里读同一份。

const note = (over: Partial<TagSource> & { id: string }): TagSource => ({
  title: over.id,
  topic: 'RTOS',
  href: `/blogs/notes/${over.id}/`,
  tags: [],
  ...over,
});

describe('buildTagIndex', () => {
  it('按原始标签合并笔记与文章，次数是两边之和', () => {
    const tags = buildTagIndex(
      [
        note({ id: 'a', tags: ['RTOS', 'FreeRTOS'] }),
        note({ id: 'b', tags: ['RTOS'] }),
        note({ id: 'c', tags: ['CAN_FD'] }),
      ],
      [
        note({ id: 'art', topic: '文章', href: '/blogs/articles/art/', tags: ['RTOS', 'OTA'] }),
      ],
    );

    const rtos = tags.find((tag) => tag.name === 'RTOS');
    expect(rtos?.notes.map((item) => item.id)).toEqual(['a', 'b']);
    expect(rtos?.articles.map((item) => item.id)).toEqual(['art']);
    expect(rtos?.count).toBe(3);

    expect(tags.map((tag) => tag.name)).toEqual(['RTOS', 'CAN_FD', 'FreeRTOS', 'OTA']);
  });

  it('次数降序，次数相同按名字排', () => {
    const tags = buildTagIndex([
      note({ id: 'a', tags: ['B', 'A'] }),
      note({ id: 'b', tags: ['B', 'C'] }),
      note({ id: 'c', tags: ['C'] }),
    ]);
    expect(tags.map((tag) => [tag.name, tag.count])).toEqual([
      ['B', 2],
      ['C', 2],
      ['A', 1],
    ]);
  });

  it('草稿不计入；同一篇里重复的标签只算一次；空标签跳过', () => {
    const tags = buildTagIndex([
      note({ id: 'a', tags: ['RTOS', 'RTOS', '  ', ''] }),
      note({ id: 'draft', tags: ['only-draft'], draft: true }),
    ]);
    expect(tags.map((tag) => tag.name)).toEqual(['RTOS']);
    expect(tags[0].count).toBe(1);
  });

  it('slug 是网址里的那一段：英文转小写，汉字原样', () => {
    const tags = buildTagIndex([note({ id: 'a', tags: ['CAN_FD', '通信协议', 'MCU'] })]);
    expect(Object.fromEntries(tags.map((tag) => [tag.name, tag.slug]))).toEqual({
      'CAN_FD': 'can-fd',
      '通信协议': '通信协议',
      MCU: 'mcu',
    });
  });

  it('没有标签时是空数组', () => {
    expect(buildTagIndex([])).toEqual([]);
  });
});

describe('checkTagSlugs', () => {
  it('两个原始标签生成同一个网址时，报错并点出两个名字', () => {
    expect(() => checkTagSlugs(['CAN FD', 'CAN-FD'])).toThrow('CAN FD');
    expect(() => checkTagSlugs(['CAN FD', 'CAN-FD'])).toThrow('CAN-FD');
    expect(() => checkTagSlugs(['RTOS', 'rtos'])).toThrow('rtos');
  });

  it('不冲突时通过', () => {
    expect(() => checkTagSlugs(['RTOS', 'FreeRTOS', 'CAN_FD', '通信协议'])).not.toThrow();
    // 同一个标签出现两次不是冲突。
    expect(() => checkTagSlugs(['RTOS', ' RTOS '])).not.toThrow();
  });
});

describe('tagScreens', () => {
  const entries = (count: number): TagEntry[] =>
    Array.from({ length: count }, (_, index) => ({
      name: `T${index}`,
      slug: `t${index}`,
      notes: [],
      articles: [],
      count: 1,
    }));

  it('101 个标签分成两屏，每屏四列，第一屏每列 13 行', () => {
    const screens = tagScreens(entries(101));
    expect(screens).toHaveLength(2);
    expect(screens[0]).toHaveLength(4);
    expect(screens[0].map((column) => column.length)).toEqual([13, 13, 13, 13]);
    expect(screens[1].map((column) => column.length)).toEqual([13, 13, 13, 10]);
    expect(TAG_ROWS_PER_SCREEN).toBe(13);
  });

  it('列内顺序就是入参顺序（先第一列往下，再第二列）', () => {
    const tags = entries(101);
    const [first] = tagScreens(tags);
    expect(first[0].map((tag) => tag.name)).toEqual(
      Array.from({ length: 13 }, (_, index) => `T${index}`),
    );
    expect(first[1][0].name).toBe('T13');
    expect(tagScreens(tags)[1][0][0].name).toBe('T52');
  });

  it('不到一屏时只有一屏', () => {
    expect(tagScreens(entries(5))).toHaveLength(1);
    expect(tagScreens([])).toEqual([]);
  });
});

describe('frontmatterTags', () => {
  it('读行内列表、块列表与单个值', () => {
    expect(frontmatterTags('---\ntags: [RTOS, FreeRTOS]\n---\n正文')).toEqual([
      'RTOS',
      'FreeRTOS',
    ]);
    expect(frontmatterTags('---\ntags:\n  - 通信协议\n  - DMA\n---\n')).toEqual([
      '通信协议',
      'DMA',
    ]);
    expect(frontmatterTags('---\ntags: OTA\n---\n')).toEqual(['OTA']);
  });

  it('没有 frontmatter 或没有 tags 时是空数组', () => {
    expect(frontmatterTags('# 标题\n')).toEqual([]);
    expect(frontmatterTags('---\ntitle: 无标签\n---\n')).toEqual([]);
  });

  it('去掉引号与行尾注释', () => {
    expect(frontmatterTags('---\ntags: ["CAN_FD", \'RTOS\']\n---\n')).toEqual([
      'CAN_FD',
      'RTOS',
    ]);
    expect(frontmatterTags('---\ntags: OTA # 升级\n---\n')).toEqual(['OTA']);
  });
});
