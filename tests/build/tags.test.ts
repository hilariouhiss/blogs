import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// 这些断言读的是构建产物：先 `pnpm build`，再 `pnpm vitest run tests/build/tags.test.ts`。
const dist = fileURLToPath(new URL('../../dist/', import.meta.url));

const html = (file: string) => {
  const full = path.join(dist, file);
  if (!existsSync(full)) {
    throw new Error(
      `没有找到构建产物 ${full}：先运行 pnpm build（生成 dist/），再运行 pnpm vitest run tests/build/tags.test.ts。`,
    );
  }
  return readFileSync(full, 'utf8');
};

describe('标签索引页', () => {
  const page = () => html('tags/index.html');

  it('标题是「标签｜非易失」，导航里只有「标签」带 aria-current', () => {
    const p = page();
    expect(p).toContain('<title>标签｜非易失</title>');
    expect(p.match(/aria-current="page"/g)).toHaveLength(1);
    expect(p).toContain('<a class="nav__link" href="/blogs/tags/" aria-current="page">标签</a>');
  });

  it('写出标签总数（构建时算），整页不进搜索索引', () => {
    const p = page();
    expect(p).toContain('128 个标签');
    expect(p).toContain('data-pagefind-ignore');
  });

  it('每个标签一行：名字链到 tags/<slug>/，右边是篇数', () => {
    const p = page();
    expect(p).toContain('<a class="rows__name" href="/blogs/tags/rtos/">RTOS</a>');
    expect(p).toContain('<span class="rows__value">5 篇</span>');
    expect(p).toContain('<a class="rows__name" href="/blogs/tags/通信协议/">通信协议</a>');
    expect(p.match(/class="rows__name"/g)).toHaveLength(128);
  });

  it('按次数降序：5 次的排在 4 次前面，4 次的排在 1 次前面', () => {
    const p = page();
    const at = (tag: string) => p.indexOf(`>${tag}</a>`);
    expect(at('FreeRTOS')).toBeGreaterThan(-1);
    expect(at('FreeRTOS')).toBeLessThan(at('DMA')); // 5 次 vs 4 次
    expect(at('DMA')).toBeLessThan(at('CAN_FD')); // 4 次 vs 1 次
  });

  it('四列三屏：三个 .tags-grid，每个四列，每列 13 行（最后不足）', () => {
    const p = page();
    expect(p.match(/class="tags-grid"/g)).toHaveLength(3);

    expect(p.match(/<ul class="rows rows--tags">/g)).toHaveLength(12);
    expect(p.match(/class="rows__name"/g)).toHaveLength(128);
  });
});

describe('单个标签页', () => {
  it('/tags/rtos/：h1 是 #RTOS，一行 5 篇笔记，列出带这个标签的笔记', () => {
    const p = html('tags/rtos/index.html');
    expect(p).toContain('<title>#RTOS｜非易失</title>');
    expect(p).toContain('<h1 id="tag-h">#RTOS</h1>');
    expect(p).toContain('<p>5 篇笔记</p>');
    expect(p).toContain('FreeRTOS 任务切换');
    expect(p.match(/class="note" data-id="/g)).toHaveLength(5);
    expect(p).toContain('<li class="note" data-id="freertos-任务切换-pendsv-与现场出入栈">');
    expect(p).toContain('href="/blogs/notes/freertos-任务切换-pendsv-与现场出入栈/"');
    expect(p).toContain('data-pagefind-ignore');
    // 导航的当前页仍是「标签」。
    expect(p).toContain('<a class="nav__link" href="/blogs/tags/" aria-current="page">标签</a>');
  });

  it('/tags/通信协议/：汉字目录名原样写出，列出 CAN 与 CAN FD 那篇', () => {
    const p = html('tags/通信协议/index.html');
    expect(p).toContain('<h1 id="tag-h">#通信协议</h1>');
    expect(p).toContain('<p>5 篇笔记</p>');
    expect(p).toContain('CAN 与 CAN FD 如何工作');
  });

  it('/tags/can-fd/：网址是 slug，标题与 h1 仍是原始写法 #CAN_FD', () => {
    const p = html('tags/can-fd/index.html');
    expect(p).toContain('<h1 id="tag-h">#CAN_FD</h1>');
    expect(p).toContain('CAN 与 CAN FD 如何工作');
    expect(p).toContain('<p>1 篇笔记</p>');
  });

  it('只有笔记时没有「篇文章」那一句', () => {
    expect(html('tags/rtos/index.html')).not.toContain('篇文章');
  });

  it('128 个标签各有一个页面，没有空标签页', () => {
    const dirs = readdirSync(path.join(dist, 'tags')).filter((name) =>
      statSync(path.join(dist, 'tags', name)).isDirectory(),
    );
    expect(dirs).toHaveLength(128);
    expect(dirs).toContain('rtos');
    expect(dirs).toContain('通信协议');
    expect(dirs).toContain('can-fd');
  });
});
