import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// 这些断言读的是构建产物：先 `pnpm build`，再 `pnpm vitest run tests/build/pages.test.ts`。
const dist = fileURLToPath(new URL('../../dist/', import.meta.url));

const html = (file: string) => {
  const full = path.join(dist, file);
  if (!existsSync(full)) {
    throw new Error(
      `没有找到构建产物 ${full}：先运行 pnpm build（生成 dist/），再运行 pnpm vitest run tests/build/pages.test.ts。`,
    );
  }
  return readFileSync(full, 'utf8');
};

describe('关于页（临时占位）', () => {
  const about = () => html('about/index.html');

  it('是中文文档，并且引了站内字体与样式', () => {
    const page = about();
    expect(page).toContain('lang="zh-CN"');
    expect(page).toContain('href="/blogs/fonts/fonts.css"');
    expect(page).toContain('<link rel="stylesheet"');
  });

  it('标题按“页面｜非易失”的格式', () => {
    const page = about();
    expect(page).toMatch(/<title>关于｜非易失<\/title>/);
    expect(page).toContain('name="description"');
  });

  it('正文放在 <main id="top"> 里，第一件事是跳到正文的链接', () => {
    const page = about();
    expect(page).toContain('<main id="top">');
    expect(page).toContain('<h1 id="about-h">关于非易失</h1>');

    const skip = page.indexOf('class="skip-link" href="#top"');
    expect(skip).toBeGreaterThan(-1);
    expect(skip).toBeLessThan(page.indexOf('class="nav__logo"'));
  });

  it('导航有四个词，并且只有当前页带 aria-current="page"', () => {
    const page = about();
    expect(page).toContain('href="/blogs/notes/"');
    expect(page).toContain('href="/blogs/articles/"');
    expect(page).toContain('href="/blogs/tags/"');
    expect(page).toContain('href="/blogs/about/"');
    expect(page).toContain('>搜索笔记</a>');

    expect(page.match(/aria-current="page"/g)).toHaveLength(1);
    expect(page).toContain(
      '<a class="nav__link" href="/blogs/about/" aria-current="page">关于</a>',
    );
  });

  it('页脚是暗色的一栏：品牌、两列链接、订阅源与版权行', () => {
    const page = about();
    expect(page).toContain('<footer class="footer"');
    expect(page).toContain('class="mark" data-mark="dots"');
    expect(page).toContain('href="/blogs/#map"');
    expect(page).toContain('href="/blogs/#latest"');
    expect(page).toContain('href="/blogs/rss.xml"');
    expect(page).toContain('订阅源');
    expect(page).toContain('© 2026 非易失');
  });
});
