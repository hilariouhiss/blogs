import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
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
    expect(p).toContain('33 篇笔记，7 个主题');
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
    expect(p).toContain('9 篇笔记匹配');
    expect(p.match(/class="kb-row"/g)).toHaveLength(6);
    // 命中的词在标题里也加下划线（设计文档 6.3），片段里有 <mark>。
    expect(p).toContain('<span class="kb-row__t">FreeRTOS 任务切换：<mark>PendSV</mark> 与现场出入栈</span>');
    expect(p).toMatch(/<mark>PendSV<\/mark>/);
    // 真实输入之后的行才是活的：列表是 polite 的 live region，示例行 inert。
    expect(p).toContain('<ul class="kb-window__list" data-search-list aria-live="polite" aria-label="匹配的笔记">');
    expect(p).toMatch(/class="kb-row" tabindex="-1"/);
    expect(p).toContain('role="region"');
    expect(p).toContain('搜索结果：左边是 7 个主题');
    expect(p).not.toContain('搜索结果示意');
    expect(p.match(/class="kb-row__m">RTOS</g)).not.toBeNull();
  });

  it('领域地图：七个主题按地图顺序、带篇数，画框里是与七个主题同名的示意图', () => {
    const p = page();
    const topics = ['MCU 基础', 'RTOS', '存储与升级', '通信协议', '工具链与调试', '硬件基础', 'AUTOSAR'];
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
    expect(p).toMatch(/role="img"[^>]*aria-label="嵌入式软件开发分 7 个主题/);
    // 桌面与手机各一张图，读屏文字相同；手机上换 330×300 的紧凑版，标签不再缩到 8px。
    expect(p.match(/class="map-svg map-svg--(?:wide|compact)"/g)).toHaveLength(2);
    expect(p).toContain('class="map-svg map-svg--wide" viewBox="0 0 560 400"');
    expect(p).toContain('class="map-svg map-svg--compact" viewBox="0 0 330 300"');
    expect(p.match(/aria-label="嵌入式软件开发分 7 个主题/g)).toHaveLength(2);
    // 读地图那篇笔记。
    expect(p).toContain('href="/blogs/notes/嵌入式软件开发地图/"');
    expect(p).toContain('读领域地图这篇笔记');
  });

  it('双链和标签：最常用的 24 个标签连到标签页，三个数字由集合算出来', () => {
    const p = page();
    expect(p.match(/<a class="rows__name" href="\/blogs\/tags\/[^"]+">/g)).toHaveLength(24);
    expect(p).toContain('href="/blogs/tags/rtos/"');
    expect(p).toContain('href="/blogs/tags/通信协议/"');

    expect(p).toContain('<p class="t-stat" data-count="128">128</p>');
    expect(p).toContain('<p class="t-stat" data-count="303">303</p>');
    expect(p).toContain('<p class="t-stat" data-count="0">0</p>');
    expect(p).toContain('个标签');
    expect(p).toContain('处双链');
    expect(p).toContain('处断链：每个链接都有目标');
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

  it('整页不进搜索索引：data-pagefind-ignore 在 <main> 上', () => {
    const p = page();
    expect(p).toContain('<main id="top" data-pagefind-ignore>');
  });

  it('Pagefind 在构建之后生成索引：pagefind.js、35 篇笔记、没有别页', () => {
    expect(existsSync(path.join(dist, 'pagefind', 'pagefind.js'))).toBe(true);

    const entry = JSON.parse(
      readFileSync(path.join(dist, 'pagefind', 'pagefind-entry.json'), 'utf8'),
    ) as { languages: Record<string, { page_count: number }> };
    expect(entry.languages['zh-cn'].page_count).toBe(35);

    // 每个片段都是一个被索引的页面：解码后都是 /notes/<标识>/，没有首页、列表页、标签页、关于页。
    const fragments = readdirSync(path.join(dist, 'pagefind', 'fragment'));
    expect(fragments).toHaveLength(35);
    const urls = fragments.map((file) => {
      const raw = gunzipSync(readFileSync(path.join(dist, 'pagefind', 'fragment', file))).toString('utf8');
      const payload = raw.slice(raw.indexOf('{'));
      return decodeURI((JSON.parse(payload) as { url: string }).url);
    });
    expect(new Set(urls).size).toBe(35);
    for (const url of urls) {
      expect(url).toMatch(/^\/notes\/[^/]+\/$/);
      expect(url).not.toBe('/notes/');
      expect(url.startsWith('/tags/')).toBe(false);
      expect(url.startsWith('/about/')).toBe(false);
    }

    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts.build).toBe(
      'node scripts/build/scan-secrets.mjs && node scripts/build/fonts.mjs check && astro build && pagefind --site dist',
    );
  });
});
