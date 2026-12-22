import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// 这些断言读的是构建产物：先 `pnpm build`，再 `pnpm vitest run tests/build/note.test.ts`。
const dist = fileURLToPath(new URL('../../dist/', import.meta.url));

const html = (file: string) => {
  const full = path.join(dist, file);
  if (!existsSync(full)) {
    throw new Error(
      `没有找到构建产物 ${full}：先运行 pnpm build（生成 dist/），再运行 pnpm vitest run tests/build/note.test.ts。`,
    );
  }
  return readFileSync(full, 'utf8');
};

describe('笔记页', () => {
  const page = () => html('notes/freertos-任务切换-pendsv-与现场出入栈/index.html');

  it('底部有「引用这篇的笔记」，句子里是构建时算出的链接数与来源数', () => {
    const p = page();
    expect(p).toContain('引用这篇的笔记');
    expect(p).toMatch(/引用这篇的笔记[\s\S]*11 处链接来自 11 篇笔记/);
  });

  it('二级标题带 Astro 生成的 id，目录指向它们', () => {
    const p = page();
    expect(p).toContain('id="为什么重要"');
    expect(p).toMatch(/<a href="#为什么重要">为什么重要<\/a>/);
  });

  it('一句话是正文里的提示框，只出现一次，标记本身不显示', () => {
    const p = page();
    expect(p).not.toContain('[!summary]');
    expect(p.match(/class="callout callout--summary"/g)).toHaveLength(1);
  });

  it('代码块：字符画加 code--diagram，标了语言的走高亮', () => {
    const p = page();
    expect(p).toMatch(/<pre class="code code--diagram"/);
    // 深色模式跟着系统走：shiki 给两套主题，深色下由 site.css 换用 --shiki-dark 变量。
    expect(p).toContain('class="shiki astro-code-themes github-light github-dark"');
    expect(p).toContain('--shiki-dark');
  });

  it('表格包在可横向滚动的容器里，表头带 scope', () => {
    const p = page();
    expect(p).toContain('<div class="note-table">');
    expect(p).toContain('<th scope="col">');
  });

  it('目录是 details：窄屏可折叠，标题是 summary', () => {
    const p = page();
    expect(p).toContain('<details class="note-toc" data-pagefind-ignore open>');
    expect(p).toContain('<summary class="t-label">本页目录</summary>');
  });

  it('正文之后有上下篇与回到顶部', () => {
    const p = page();
    expect(p).toContain('<nav class="wrap note-pager" aria-label="上下篇">');
    expect(p).toContain('<p class="wrap note-top"><a href="#top">回到顶部</a></p>');
  });

  it('正文用站内链接，双链换成了 /notes/ 地址', () => {
    const p = page();
    expect(p).toContain('href="/blogs/notes/');
    // 正文里的《FreeRTOS 移植》双链（百分号编码）；面包屑指向 #rtos，反向链接是未编码的地址。
    expect(p).toContain(
      'href="/blogs/notes/freertos-%E7%A7%BB%E6%A4%8D-port-%E5%B1%82%E8%A6%81%E6%B3%A8%E6%84%8F%E4%BB%80%E4%B9%88/"',
    );
  });

  it('只有正文带 data-pagefind-body，目录、反向链接、导航与页脚不进索引', () => {
    const p = page();
    expect(p).toContain('data-pagefind-body');
    expect(p).toContain('class="note-toc" data-pagefind-ignore');
    expect(p).toContain('class="wrap note-backlinks" data-pagefind-ignore');
    expect(p).toMatch(/<header class="nav" data-pagefind-ignore/);
    expect(p).toMatch(/<footer class="footer" data-pagefind-ignore/);
  });

  it('标题按「笔记标题｜非易失」的格式', () => {
    expect(page()).toContain(
      '<title>FreeRTOS 任务切换：PendSV 与现场出入栈｜非易失</title>',
    );
  });

  it('页头的信息行、标签与面包屑', () => {
    const p = page();
    expect(p).toMatch(/主题<\/span>RTOS/);
    expect(p).toMatch(/写于<\/span>2026-12-04/);
    expect(p).toMatch(/状态<\/span>成长/);
    expect(p).toMatch(/正文<\/span>[\d,]+ 字/);
    // created 与 updated 相同的笔记不显示「最后更新」。
    expect(p).not.toContain('最后更新');

    expect(p).toContain('<a href="/blogs/notes/">笔记</a>');
    expect(p).toContain('href="/blogs/tags/rtos/"');
  });

  it('来源显示在正文之后、反向链接之前', () => {
    const p = page();
    expect(p).toContain('<div class="wrap note-source"><p><span class="note-source__k">来源</span>');
    expect(p).toContain('FreeRTOS Kernel 源码');
    expect(p.indexOf('note-source')).toBeLessThan(p.indexOf('note-backlinks'));
  });

  it('领域地图的面包屑是「笔记 / 领域地图」，不链接主题', () => {
    const map = html('notes/嵌入式软件开发地图/index.html');
    expect(map).toContain(
      '<span aria-hidden="true">/</span><span class="note-crumb__current">领域地图</span>',
    );
    expect(map).not.toContain('href="/blogs/notes/#嵌入式软件开发"');
  });
});
