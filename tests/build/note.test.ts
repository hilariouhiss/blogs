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
    expect(p).toMatch(/引用这篇的笔记[\s\S]*14 处链接来自 10 篇笔记/);
  });

  it('二级标题带 Astro 生成的 id，目录指向它们', () => {
    const p = page();
    expect(p).toContain('id="为什么重要"');
    expect(p).toMatch(/<a href="#为什么重要">为什么重要<\/a>/);
  });

  it('一句话是正文里的提示框，标记本身不显示', () => {
    const p = page();
    expect(p).not.toContain('[!summary]');
    expect(p).toContain('class="callout callout--summary"');
  });

  it('代码块：字符画加 code--diagram，标了语言的走高亮', () => {
    const p = page();
    expect(p).toMatch(/<pre class="code code--diagram"/);
    expect(p).toMatch(/class="shiki/);
  });

  it('正文用站内链接，双链换成了 /notes/ 地址', () => {
    const p = page();
    expect(p).toContain('href="/blogs/notes/');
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
    expect(p).toMatch(/正文<\/span>\d+ 字/);

    expect(p).toContain('<a href="/blogs/notes/">笔记</a>');
    expect(p).toContain('href="/blogs/tags/rtos/"');
  });
});
