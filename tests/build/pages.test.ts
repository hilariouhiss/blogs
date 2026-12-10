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

describe('关于页', () => {
  const about = () => html('about/index.html');

  it('是中文文档，并且引了站内字体与打包后的样式', () => {
    const page = about();
    expect(page).toContain('lang="zh-CN"');
    expect(page).toContain('href="/blogs/fonts/fonts.css"');
    expect(page).toMatch(/<link rel="stylesheet" href="\/blogs\/_astro\/[^"]+\.css"/);
  });

  it('标题用原型里的「非易失：关于这个知识库」', () => {
    const page = about();
    expect(page).toMatch(/<title>非易失：关于这个知识库<\/title>/);
    expect(page).toContain('name="description"');
  });

  it('正文放在 <main id="top"> 里，第一件事是跳到正文的链接', () => {
    const page = about();
    expect(page).toContain('<main id="top" data-pagefind-ignore>');
    expect(page).toContain('<h1 id="about-h">关于非易失</h1>');

    const skip = page.indexOf('<a class="skip-link" href="#top">跳到正文</a>');
    expect(skip).toBeGreaterThan(-1);
    expect(skip).toBeLessThan(page.indexOf('class="nav__logo"'));
  });

  it('导航有四个词和一个「搜索笔记」按钮，只有当前页带 aria-current="page"', () => {
    const page = about();
    expect(page).toContain('href="/blogs/notes/"');
    expect(page).toContain('href="/blogs/articles/"');
    expect(page).toContain('href="/blogs/tags/"');
    expect(page).toContain('href="/blogs/about/"');
    expect(page).toContain('<a class="btn btn--primary" href="/blogs/#search">搜索笔记</a>');

    expect(page.match(/aria-current="page"/g)).toHaveLength(1);
    expect(page).toContain(
      '<a class="nav__link" href="/blogs/about/" aria-current="page">关于</a>',
    );
  });

  it('手机导航有菜单按钮，四个栏目的链接都在', () => {
    const page = about();
    expect(page).toContain(
      '<button class="nav__toggle" type="button" aria-expanded="false" aria-label="打开菜单">',
    );
    expect(page).toContain('<a class="nav__link" href="/blogs/notes/">笔记</a>');
    expect(page).toContain('<a class="nav__link" href="/blogs/articles/">文章</a>');
    expect(page).toContain('<a class="nav__link" href="/blogs/tags/">标签</a>');
    expect(page).toContain('<a class="nav__link" href="/blogs/about/" aria-current="page">关于</a>');
  });

  it('五段正文来自 src/content/about.md，三个数字仍是字面量', () => {
    const page = about();
    expect(page).toContain('<p>非易失是一个嵌入式软件开发知识库，目前有 33 篇笔记和 1 篇领域地图，分在 7 个主题里。读者是写笔记的人自己和做嵌入式的同行。</p>');
    expect(page).toContain('<p>每篇笔记只讲一件事，标题写成一句完整的话，开头有一句话总结，并带上芯片、工具链和版本。</p>');
    expect(page).toContain('<p>笔记之间用双链连起来，找东西靠搜索、标签和领域地图。</p>');
    expect(page).toContain('<p>从笔记整理出来的完整文章放在“文章”一栏。</p>');
    expect(page).toContain('<p>这个站用 Astro 生成静态页面，托管在 GitHub Pages。</p>');
  });

  it('页脚是暗色的一栏：品牌、两列链接、订阅源与版权行', () => {
    const page = about();
    expect(page).toContain('<footer class="footer"');
    expect(page).toContain('class="mark" data-mark="dots"');
    expect(page).toContain('<h3>笔记</h3>');
    expect(page).toContain('<h3>浏览</h3>');

    expect(page).toContain('<a href="/blogs/#map">领域地图</a>');
    expect(page).toContain('<a href="/blogs/#latest">先读这 6 篇</a>');
    expect(page).toContain('<a href="/blogs/notes/">全部笔记</a>');
    expect(page).toContain('<a href="/blogs/tags/">标签</a>');
    expect(page).toContain('<a href="/blogs/articles/">文章</a>');
    expect(page).toContain('<a href="/blogs/about/">关于</a>');

    expect(page).toContain('<a href="/blogs/rss.xml">订阅源</a>');
    expect(page).toContain('© 2026 非易失');
  });

  it('页脚那句话里的篇数与主题数是构建时算出来的', () => {
    const page = about();
    expect(page).toMatch(/<p class="footer__lede">\d+ 篇嵌入式笔记，\d+ 个主题。<\/p>/);
    // 当前内容：33 篇领域笔记、7 个主题（地图与使用指南不计入）。
    expect(page).toContain('<p class="footer__lede">33 篇嵌入式笔记，7 个主题。</p>');
  });
});
