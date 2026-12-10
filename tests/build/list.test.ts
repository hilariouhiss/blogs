import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// 这些断言读的是构建产物：先 `pnpm build`，再 `pnpm vitest run tests/build/list.test.ts`。
const dist = fileURLToPath(new URL('../../dist/', import.meta.url));

const read = (file: string) => {
  const full = path.join(dist, file);
  if (!existsSync(full)) {
    throw new Error(
      `没有找到构建产物 ${full}：先运行 pnpm build（生成 dist/），再运行 pnpm vitest run tests/build/list.test.ts。`,
    );
  }
  return readFileSync(full, 'utf8');
};

const html = (file: string) => read(file);

describe('笔记列表页', () => {
  const page = () => html('notes/index.html');

  it('先「领域地图」，再七个主题（锚点是 slug 后的 domain），最后「未标领域」', () => {
    const p = page();
    expect(p).toContain('领域地图');
    expect(p).toContain('未标领域');

    const anchors = ['领域地图', 'mcu-基础', 'rtos', '存储与升级', '通信协议', '工具链与调试', '硬件基础', 'autosar', '未标领域'].map(
      (id) => p.indexOf(`id="${id}"`),
    );
    anchors.forEach((at, index) => expect(at, `第 ${index + 1} 组没有找到`).toBeGreaterThan(-1));
    expect(anchors).toEqual([...anchors].sort((a, b) => a - b));
  });

  it('行带 data-id、data-tags（slug 值）与原始标签', () => {
    const p = page();
    expect(p).toContain('class="note" data-id="freertos-任务切换-pendsv-与现场出入栈"');
    expect(p).toContain('data-tags="rtos|freertos');
    expect(p).toContain(
      '<a class="rows__name" href="/blogs/notes/freertos-任务切换-pendsv-与现场出入栈/">FreeRTOS 任务切换：PendSV 与现场出入栈</a>',
    );
    expect(p).toContain('#RTOS');
    expect(p).toContain('#FreeRTOS');
  });

  it('35 行：33 篇领域笔记、地图与使用指南各一行', () => {
    const p = page();
    expect(p.match(/class="note" data-id="/g)).toHaveLength(35);
    expect(p).toContain('data-id="嵌入式软件开发地图"');
    expect(p).toContain('data-id="知识库使用指南"');
  });

  it('筛选框、篇数与空结果的那句话；没有脚本时所有行照常显示', () => {
    const p = page();
    expect(p).toContain('<label for="filter-q">按标题、正文和标签筛选</label>');
    expect(p).toContain('<input id="filter-q" name="q" type="search"');
    expect(p).toContain('data-filter-count');
    expect(p).toContain('<p class="list-filter__count" data-filter-count role="status">35 篇笔记</p>');
    expect(p).toContain(
      '<p class="list-filter__empty" data-filter-empty hidden>没有匹配的笔记。换个词，或者只写标识符的一部分。</p>',
    );
    // 列表页不进搜索索引。
    expect(p).toContain('data-pagefind-ignore');
  });

  it('说明句按领域笔记计数，与状态行的 35 行分开', () => {
    const p = page();
    expect(p).toContain(
      '<p>33 篇领域笔记，分在 7 个主题里；另有领域地图与使用指南各一条。</p>',
    );
    expect(p).toContain(
      'content="非易失的 33 篇领域笔记，分在 7 个主题里；另有领域地图与使用指南各一条。可以按标题、正文和标签筛选。"',
    );
    expect(p).toContain('data-filter-count role="status">35 篇笔记</p>');
  });

  it('标题是「笔记｜非易失」，导航里只有「笔记」带 aria-current', () => {
    const p = page();
    expect(p).toContain('<title>笔记｜非易失</title>');
    expect(p.match(/aria-current="page"/g)).toHaveLength(1);
    expect(p).toContain('<a class="nav__link" href="/blogs/notes/" aria-current="page">笔记</a>');
  });

  it('加载数据端点与筛选脚本（列表页自己的脚本）', () => {
    const p = page();
    expect(p).toContain('src="/blogs/notes-data.js"');
    expect(p).toContain('<script type="module">');
    expect(p).toContain('篇笔记匹配');
    expect(p).toContain('篇笔记带标签');
  });
});

describe('notes-data.js', () => {
  const data = () => {
    const js = read('notes-data.js');
    expect(js.startsWith('window.NOTES_DATA = ')).toBe(true);
    return JSON.parse(js.slice('window.NOTES_DATA = '.length).replace(/;\s*$/, '')) as {
      notes: { id: string; t: string; topic: string; tags: string[]; href: string; text: string }[];
    };
  };

  it('有 35 篇笔记，形状是 { id, t, topic, tags, href, text }', () => {
    const { notes } = data();
    expect(notes).toHaveLength(35);
    for (const note of notes) {
      expect(Object.keys(note).sort()).toEqual(['href', 'id', 't', 'tags', 'text', 'topic']);
      expect(note.href).toBe(`/blogs/notes/${note.id}/`);
      expect(Array.isArray(note.tags)).toBe(true);
      expect(note.text).not.toMatch(/\s{2,}|\n/);
    }
  });

  it('标题、主题、标签与正文取自内容；endpoint 不写死', () => {
    const pendsv = data().notes.find(
      (note) => note.id === 'freertos-任务切换-pendsv-与现场出入栈',
    );
    expect(pendsv?.t).toBe('FreeRTOS 任务切换：PendSV 与现场出入栈');
    expect(pendsv?.topic).toBe('RTOS');
    expect(pendsv?.tags).toContain('FreeRTOS');
    expect(pendsv?.text).toContain('PendSV');
    expect(pendsv?.text).not.toContain('[!summary]');
  });

  it('地图与未标领域的主题名', () => {
    const { notes } = data();
    expect(notes.find((note) => note.id === '嵌入式软件开发地图')?.topic).toBe('领域地图');
    expect(notes.find((note) => note.id === '知识库使用指南')?.topic).toBe('未标领域');
  });
});
