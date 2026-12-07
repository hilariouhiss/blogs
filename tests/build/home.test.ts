import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// 这些断言读的是构建产物：先 `pnpm build`，再 `pnpm vitest run tests/build/home.test.ts`。
const root = fileURLToPath(new URL('../../', import.meta.url));
const dist = path.join(root, 'dist');

const html = (file: string) => {
  const full = path.join(dist, file);
  if (!existsSync(full)) {
    throw new Error(
      `没有找到构建产物 ${full}：先运行 pnpm build（生成 dist/），再运行 pnpm vitest run tests/build/home.test.ts。`,
    );
  }
  return readFileSync(full, 'utf8');
};

/** 地图建议的阅读顺序，前六篇（标题是笔记正文的一级标题）。 */
const FIRST_SIX = [
  'S32K3 上电启动流程：从 SBAF / IVT 到 main',
  'C 变量存放在哪里：text data bss 栈与堆',
  'volatile 的作用与边界：为什么解决不了缓存一致性',
  'CPU 如何访问外设：总线、地址映射与外设寄存器',
  'FreeRTOS 移植：Port 层要注意什么',
  'FreeRTOS 任务切换：PendSV 与现场出入栈',
];

describe('首页', () => {
  const page = () => html('index.html');

  it('第一屏：标题、构建时算出来的篇数与主题数、搜索框', () => {
    const p = page();
    expect(p).toContain('<title>非易失：嵌入式软件开发知识库</title>');
    expect(p).toContain('嵌入式软件开发知识库');
    expect(p).toContain('27 篇笔记，6 个主题');
    expect(p).toContain('查看领域地图');
  });

  it('四个锚点：搜索、领域地图、双链和标签、先读这 6 篇', () => {
    const p = page();
    expect(p).toMatch(/id="search"/);
    expect(p).toMatch(/id="map"/);
    expect(p).toMatch(/id="tags"/);
    expect(p).toMatch(/id="latest"/);
  });

  it('搜索表单：标签、输入框、按钮与回车进入笔记列表的地址', () => {
    const p = page();
    expect(p).toContain('<div class="hero-search" id="search" role="search"');
    expect(p).toContain('<label for="hero-q">搜索标题、正文和标签</label>');
    expect(p).toContain('id="hero-q"');
    expect(p).toContain('id="hero-go"');
    expect(p).toContain('href="/blogs/notes/"');
  });

  it('搜索结果窗口：构建时先放 PendSV 的示例结果（8 篇匹配，列出 6 条）', () => {
    const p = page();
    expect(p).toContain('data-search-q');
    expect(p).toContain('PendSV');
    expect(p).toContain('8 篇笔记匹配');
    expect(p.match(/class="kb-row"/g)).toHaveLength(6);
    expect(p).toMatch(/<mark>PendSV<\/mark>/);
    // 第一行就是那篇讲切换的笔记，带标题、片段与主题。
    expect(p).toContain('FreeRTOS 任务切换：PendSV 与现场出入栈');
    expect(p.match(/class="kb-row__m">RTOS</g)).not.toBeNull();
  });

  it('领域地图：六个主题按地图顺序、带篇数，画框里是与六个主题同名的示意图', () => {
    const p = page();
    const topics = ['MCU 基础', 'RTOS', '存储与升级', '通信协议', '工具链与调试', '硬件基础'];
    let last = p.indexOf('id="map"');
    for (const topic of topics) {
      const at = p.indexOf(`>${topic}</a>`, last);
      expect(at).toBeGreaterThan(last);
      last = at;
    }
    expect(p).toContain('href="/blogs/notes/#mcu-基础"');
    expect(p).toContain('href="/blogs/notes/#存储与升级"');
    expect(p.match(/class="rows__value">\d+ 篇/g)).not.toBeNull();

    expect(p).toContain('<svg');
    expect(p).toMatch(/role="img"[^>]*aria-label="嵌入式软件开发分六个主题/);
    // 读地图那篇笔记。
    expect(p).toContain('href="/blogs/notes/嵌入式软件开发地图/"');
    expect(p).toContain('读领域地图这篇笔记');
  });

  it('双链和标签：最常用的 24 个标签连到标签页，三个数字由集合算出来', () => {
    const p = page();
    expect(p.match(/<a class="rows__name" href="\/blogs\/tags\/[^"]+">/g)).toHaveLength(24);
    expect(p).toContain('href="/blogs/tags/rtos/"');
    expect(p).toContain('href="/blogs/tags/通信协议/"');

    expect(p).toContain('<p class="t-stat">101</p>');
    expect(p).toContain('<p class="t-stat">255</p>');
    expect(p).toContain('<p class="t-stat">0</p>');
    expect(p).toContain('个标签');
    expect(p).toContain('处双链');
    expect(p).toContain('处断链');
  });

  it('先读这 6 篇：按地图顺序排，预览卡片是最后一篇（主题、日期、一句话、栈图）', () => {
    const p = page();
    const latest = p.indexOf('id="latest"');
    let last = latest;
    for (const title of FIRST_SIX) {
      const at = p.indexOf(title, last);
      expect(at).toBeGreaterThan(last);
      last = at;
    }

    const card = p.slice(p.indexOf('class="note-card"'));
    expect(card).toContain('RTOS · 写于 2026-12-04');
    expect(card).toContain('FreeRTOS 任务切换：PendSV 与现场出入栈');
    expect(card).toContain('Cortex-M 上任务用 PSP、异常用 MSP。');
    // 字符画的栈图来自那篇笔记里没标语言的代码块。
    expect(card).toContain('note-card__code');
    expect(card).toContain('高地址');
    expect(card).toContain('EXC_RETURN');
    expect(card).toContain('低地址');
  });

  it('页脚：一句总结、搜索按钮、站名大字与两列导航', () => {
    const p = page();
    expect(p).toContain('记住一个词，就能找到那篇笔记');
    expect(p).toContain('标题、正文和标签一起搜，中文和英文标识符都行。');
    expect(p).toContain('class="close__word"');
    expect(p).toContain('href="/blogs/#search"');
    expect(p).toContain('先读这 6 篇');
  });

  it('整页不进搜索索引', () => {
    const p = page();
    expect(p).toContain('data-pagefind-ignore');
  });

  it('Pagefind 在构建之后生成索引：dist/pagefind/pagefind.js 存在，build 脚本串上了它', () => {
    expect(existsSync(path.join(dist, 'pagefind', 'pagefind.js'))).toBe(true);

    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts.build).toBe('astro build && pagefind --site dist');
  });
});
