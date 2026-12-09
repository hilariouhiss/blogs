import { describe, expect, it } from 'vitest';
import type { ParsedMap } from '../src/lib/content/map';
import type { NoteSource } from '../src/lib/content/notes-data';
import {
  MAP_TOPIC,
  UNFILED_TOPIC,
  noteGroups,
  noteRecords,
  plainText,
  serializeNotesData,
} from '../src/lib/content/notes-data';

// 地图里的主题名与笔记的 domain 可以不一样（现在地图写「MCU 原理」，笔记写「MCU 基础」），
// 分组按地图出现顺序走，组的名字与锚点用 domain。
const map: ParsedMap = {
  topics: [
    { name: 'MCU 原理', notes: ['启动流程', '变量在哪'] },
    { name: 'RTOS', notes: ['任务切换'] },
  ],
  order: ['启动流程', '变量在哪', '任务切换'],
};

const sources: NoteSource[] = [
  {
    id: '地图',
    file: '嵌入式软件开发/嵌入式软件开发地图.md',
    title: '嵌入式软件开发地图',
    type: 'moc',
    domain: '嵌入式软件开发',
    tags: ['嵌入式软件开发', 'MOC'],
    body: '# 嵌入式软件开发地图\n\n## MCU 原理\n\n- [x] [[启动流程]]\n',
  },
  {
    id: '任务切换',
    file: '嵌入式软件开发/RTOS/任务切换.md',
    title: '任务切换',
    domain: 'RTOS',
    tags: ['RTOS', 'FreeRTOS', 'Cortex-M', 'PendSV'],
    body: '# 任务切换\n\nPendSV   里完成切换。\n\n```c\n  portYIELD();\n```\n',
  },
  {
    id: '启动流程',
    file: '嵌入式软件开发/MCU 基础/启动流程.md',
    title: '启动流程',
    domain: 'MCU 基础',
    tags: ['MCU'],
    body: '# 启动流程\n\n从 0 地址取向量。\n',
  },
  {
    id: '变量在哪',
    file: '嵌入式软件开发/MCU 基础/变量在哪.md',
    title: '变量在哪',
    domain: 'MCU 基础',
    tags: ['MCU', '内存布局'],
    body: '# 变量在哪\n\n`.data` 与 `.bss`。\n',
  },
  {
    id: '指南',
    file: '知识库使用指南.md',
    title: '知识库使用指南',
    tags: [],
    body: '# 知识库使用指南\n\n## 一、为谁而建\n\n为你三个月后的自己建。\n',
  },
  {
    id: '草稿',
    file: '收件箱/草稿.md',
    title: '草稿',
    domain: 'RTOS',
    draft: true,
    tags: ['RTOS'],
    body: '还没写完。',
  },
];

describe('plainText', () => {
  it('去掉 Markdown 标记，压平空白，代码里的字也留着', () => {
    const text = plainText(sources[1].body ?? '');
    expect(text).toBe('任务切换 PendSV 里完成切换。 portYIELD();');
  });

  it('双链留显示文字，图片留说明，链接留文字', () => {
    expect(plainText('见 [[目标|显示文字]]、[[目标]] 与 ![图](a.png)、[链接](b.html)。')).toBe(
      '见 显示文字、目标 与 图、链接。',
    );
  });

  it('没有 frontmatter 时原样读正文', () => {
    expect(plainText('正文。')).toBe('正文。');
  });

  it('加粗里带 * 或行内代码时只去掉标记，不留星号', () => {
    expect(plainText('- **把 `*(base + 4)` 当地址直接 `bx`**：忘了 Thumb 位。')).toBe(
      '把 *(base + 4) 当地址直接 bx：忘了 Thumb 位。',
    );
    expect(plainText('- **`*fill*` 行被忽略**：每个 ALIGN 都可能留下空洞。')).toBe(
      'fill 行被忽略：每个 ALIGN 都可能留下空洞。',
    );
    expect(plainText('- **对比法**：同一个 APP。')).toBe('对比法：同一个 APP。');
  });

  it('行内代码里的尖括号标识符保留，不被当成 HTML 标签删掉', () => {
    expect(plainText('见 C11 的 `<stdatomic.h>`、`<optimized out>`、`<PC>`、`<ETag>`。')).toBe(
      '见 C11 的 <stdatomic.h>、<optimized out>、<PC>、<ETag>。',
    );
  });

  it('列表项之间不跨行配对加粗标记', () => {
    expect(plainText('- **上一条**：说明。\n- **对比法**：下一条。')).toBe(
      '上一条：说明。 对比法：下一条。',
    );
  });
});

describe('noteGroups', () => {
  const groups = noteGroups(sources, map, '/blogs/');

  it('先领域地图、再按地图顺序分主题、最后未标领域；草稿不出现', () => {
    expect(groups.map((group) => group.label)).toEqual([
      MAP_TOPIC,
      'MCU 基础',
      'RTOS',
      UNFILED_TOPIC,
    ]);
    expect(groups.map((group) => group.id)).toEqual(['领域地图', 'mcu-基础', 'rtos', '未标领域']);
    const ids = groups.flatMap((group) => group.notes.map((note) => note.id));
    expect(ids).not.toContain('草稿');
    expect(ids).toHaveLength(5);
  });

  it('组内按地图里的顺序；地图主题名与 domain 不同也归到同一个组', () => {
    const mcu = groups.find((group) => group.id === 'mcu-基础');
    expect(mcu?.notes.map((note) => note.id)).toEqual(['启动流程', '变量在哪']);
  });

  it('每篇笔记的 topic、href 与原始标签', () => {
    const rtos = groups.find((group) => group.id === 'rtos');
    expect(rtos?.notes[0]).toMatchObject({
      id: '任务切换',
      t: '任务切换',
      topic: 'RTOS',
      tags: ['RTOS', 'FreeRTOS', 'Cortex-M', 'PendSV'],
      href: '/blogs/notes/任务切换/',
    });
    expect(groups[0].notes[0].topic).toBe(MAP_TOPIC);
    expect(groups[3].notes[0].topic).toBe(UNFILED_TOPIC);
  });

  it('base 结尾没有斜杠时补上', () => {
    const records = noteRecords(sources, map, '/blog');
    expect(records.every((note) => note.href.startsWith('/blog/notes/'))).toBe(true);
  });
});

describe('noteRecords', () => {
  it('按列表页的顺序摊平，每篇一条', () => {
    const records = noteRecords(sources, map, '/blogs/');
    expect(records.map((note) => note.id)).toEqual([
      '地图',
      '启动流程',
      '变量在哪',
      '任务切换',
      '指南',
    ]);
  });
});

describe('serializeNotesData', () => {
  it('写出可执行的一行 JS，形状是 window.NOTES_DATA = { notes: [...] }', () => {
    const js = serializeNotesData(noteRecords(sources, map, '/blogs/'));
    expect(js.startsWith('window.NOTES_DATA = {"notes":[')).toBe(true);
    expect(js.endsWith(';')).toBe(true);
    const parsed = JSON.parse(js.slice('window.NOTES_DATA = '.length).replace(/;\s*$/, ''));
    expect(parsed.notes).toHaveLength(5);
    expect(Object.keys(parsed.notes[0]).sort()).toEqual(['href', 'id', 't', 'tags', 'text', 'topic']);
  });

  it('转义 <、U+2028 与 U+2029，正文不能提前结束 <script>', () => {
    const js = serializeNotesData([
      { id: 'x', t: '</script>', topic: 'RTOS', tags: [], href: '/blogs/notes/x/', text: 'a\u2028b\u2029c' },
    ]);
    expect(js).not.toContain('</script>');
    expect(js).toContain('\\u003C/script>');
    expect(js).toContain('\\u2028');
    expect(js).toContain('\\u2029');
    expect(JSON.parse(js.slice('window.NOTES_DATA = '.length).replace(/;\s*$/, '')).notes[0].text).toBe(
      'a\u2028b\u2029c',
    );
  });
});
