import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// 这些断言读的是构建产物：先 `pnpm build`，再 `pnpm vitest run tests/build/articles.test.ts`。
const dist = fileURLToPath(new URL('../../dist/', import.meta.url));

const read = (file: string) => {
  const full = path.join(dist, file);
  if (!existsSync(full)) {
    throw new Error(
      `没有找到构建产物 ${full}：先运行 pnpm build（生成 dist/），再运行 pnpm vitest run tests/build/articles.test.ts。`,
    );
  }
  return readFileSync(full, 'utf8');
};

const html = (file: string) => read(file);

/** XML 里的字符实体换回字，比较标题与链接用。 */
const decodeXml = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

const tagOf = (block: string, tag: string): string => {
  const match = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return decodeXml(match?.[1] ?? '');
};

describe('文章页（还没有文章）', () => {
  const page = () => html('articles/index.html');

  it('h1、说明句与空态文案，链到笔记列表', () => {
    const p = page();
    expect(p).toContain('<h1 id="articles-h">文章</h1>');
    expect(p).toContain('<p>从笔记里整理出来、可以对外分享的完整内容。</p>');
    expect(p).toContain('<p>还没有文章。写好后会出现在这里。</p>');
    expect(p).toContain('<a class="link" href="/blogs/notes/">查看笔记</a>');
  });

  it('标题是「文章｜非易失」，导航里只有「文章」带 aria-current', () => {
    const p = page();
    expect(p).toContain('<title>文章｜非易失</title>');
    expect(p.match(/aria-current="page"/g)).toHaveLength(1);
    expect(p).toContain('<a class="nav__link" href="/blogs/articles/" aria-current="page">文章</a>');
  });

  it('整页不进搜索索引：data-pagefind-ignore 在 <main> 上', () => {
    expect(page()).toContain('<main id="top" data-pagefind-ignore>');
  });

  it('没有文章时不生成文章详情页', () => {
    const dirs = readdirSync(path.join(dist, 'articles')).filter((name) =>
      statSync(path.join(dist, 'articles', name)).isDirectory(),
    );
    expect(dirs).toEqual([]);
  });
});

describe('关于页', () => {
  const page = () => html('about/index.html');

  it('标题用原型里的「非易失：关于这个知识库」', () => {
    const p = page();
    expect(p).toContain('<title>非易失：关于这个知识库</title>');
    expect(p).toContain('name="description"');
    expect(p).toContain('content="非易失是什么、笔记怎么写、东西怎么找，以及它用什么搭起来。"');
  });

  it('h1 是「关于非易失」，五段照原型写', () => {
    const p = page();
    expect(p).toContain('<h1 id="about-h">关于非易失</h1>');
    expect(p).toContain(
      '<p>非易失是一个嵌入式软件开发知识库，目前有 27 篇笔记和 1 篇领域地图，分在 6 个主题里。读者是写笔记的人自己和做嵌入式的同行。</p>',
    );
    expect(p).toContain(
      '<p>每篇笔记只讲一件事，标题写成一句完整的话，开头有一句话总结，并带上芯片、工具链和版本。</p>',
    );
    expect(p).toContain('<p>笔记之间用双链连起来，找东西靠搜索、标签和领域地图。</p>');
    expect(p).toContain('<p>从笔记整理出来的完整文章放在“文章”一栏。</p>');
    expect(p).toContain('<p>这个站用 Astro 生成静态页面，托管在 GitHub Pages。</p>');
  });

  it('整页不进搜索索引', () => {
    expect(page()).toContain('<main id="top" data-pagefind-ignore>');
  });
});

describe('订阅源 /rss.xml', () => {
  const xml = () => read('rss.xml');

  const itemBlocks = () => [...xml().matchAll(/<item>([\s\S]*?)<\/item>/g)].map((match) => match[1]);

  it('是 RSS 2.0，中文、站名与站点一句话说明', () => {
    const feed = xml();
    expect(feed).toContain('<rss version="2.0">');
    expect(feed).toContain('<language>zh-CN</language>');
    expect(feed).toContain('<title>非易失</title>');
    expect(feed).toContain('<description>非易失：嵌入式软件开发知识库。</description>');
  });

  it('最近 20 条，笔记与文章混在一起', () => {
    expect(itemBlocks()).toHaveLength(20);
  });

  it('链接都是基于 site + base 的绝对网址', () => {
    const links = itemBlocks().map((block) => tagOf(block, 'link'));
    for (const link of links) {
      expect(link.startsWith('https://example.github.io/blogs/')).toBe(true);
      expect(link).toMatch(/\/(notes|articles)\/[^/]+\/$/);
    }
  });

  it('包含 PendSV 那篇笔记，标题取自属性或正文一级标题', () => {
    const blocks = itemBlocks();
    const links = blocks.map((block) => tagOf(block, 'link'));
    expect(links).toContain(
      'https://example.github.io/blogs/notes/freertos-任务切换-pendsv-与现场出入栈/',
    );
    expect(blocks.map((block) => tagOf(block, 'title'))).toContain(
      'FreeRTOS 任务切换：PendSV 与现场出入栈',
    );
  });

  it('描述是一句话提示框里的句子，不出现标记本身', () => {
    const feed = xml();
    expect(feed).not.toContain('[!summary]');
    const pendsv = itemBlocks().find((block) =>
      tagOf(block, 'link').includes('freertos-任务切换-pendsv-与现场出入栈'),
    );
    expect(pendsv).toBeDefined();
    expect(tagOf(pendsv ?? '', 'description')).toBe('Cortex-M 上任务用 PSP、异常用 MSP。');
  });

  it('草稿不进订阅源', () => {
    expect(xml()).not.toContain('草稿');
  });
});
