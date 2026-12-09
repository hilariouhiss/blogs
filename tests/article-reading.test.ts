import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Reading from '../src/layouts/Reading.astro';
import { articleReadingProps } from '../src/lib/content/articles';

// 文章详情页没有内容时构建不出页面，这里用 Astro 的容器 API 渲染同一个 Reading，
// 属性来自 articleReadingProps（文章路由正是把这份属性原样展开传给 Reading）。
describe('文章阅读页', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('标签渲染成 /blogs/tags/<slug>/ 的链接', async () => {
    vi.stubEnv('BASE_URL', '/blogs/');
    const container = await AstroContainer.create();
    const html = await container.renderToString(Reading, {
      props: articleReadingProps(
        {
          id: 'test-article',
          body: '正文 有 空格',
          data: {
            title: '测试文章',
            created: '2026-12-07',
            updated: '2026-12-08',
            tags: ['RTOS', 'FreeRTOS'],
          },
        },
        [{ depth: 2, slug: '第一节', text: '第一节' }],
      ),
      slots: { default: '<p>正文</p>' },
    });

    expect(html).toContain('<ul class="note-tags" aria-label="标签">');
    expect(html).toContain('<a href="/blogs/tags/rtos/">#RTOS</a>');
    expect(html).toContain('<a href="/blogs/tags/freertos/">#FreeRTOS</a>');
    expect(html).toContain('href="/blogs/tags/rtos/"');
    expect(html).toContain('href="/blogs/tags/freertos/"');
  });

  it('文章的信息行与面包屑：写于、最后更新、字数，没有主题/状态/来源/反向链接', async () => {
    vi.stubEnv('BASE_URL', '/blogs/');
    const container = await AstroContainer.create();
    const html = await container.renderToString(Reading, {
      props: articleReadingProps(
        {
          id: 'test-article',
          body: '正文 有 空格',
          data: {
            title: '测试文章',
            created: '2026-12-07',
            updated: '2026-12-08',
          },
        },
        [],
      ),
      slots: { default: '<p>正文</p>' },
    });

    expect(html).toContain('<title>测试文章｜非易失</title>');
    expect(html).toContain('<a href="/blogs/articles/">文章</a>');
    expect(html).toContain('写于</span>2026-12-07');
    expect(html).toContain('最后更新</span>2026-12-08');
    expect(html).toContain('正文</span>5 字');
    expect(html).not.toContain('主题</span>');
    expect(html).not.toContain('状态</span>');
    expect(html).not.toContain('note-source');
    expect(html).not.toContain('note-backlinks');
  });

  it('正文字数带千位分隔符：5398 显示成 5,398 字', async () => {
    vi.stubEnv('BASE_URL', '/blogs/');
    const container = await AstroContainer.create();
    const html = await container.renderToString(Reading, {
      props: articleReadingProps(
        {
          id: 'test-article',
          body: '字'.repeat(5398),
          data: { title: '测试文章' },
        },
        [],
      ),
      slots: { default: '<p>正文</p>' },
    });

    expect(html).toContain('正文</span>5,398 字');
  });
});
