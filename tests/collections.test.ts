import { describe, it, expect } from 'vitest';
import { contentSchema } from '../src/lib/content/schema';
import { buildIds, frontmatterSlug, isDraft } from '../src/lib/content/slug';

describe('buildIds', () => {
  it('去掉路径和 .md，按 slug() 生成标识', () => {
    const files = [{ file: '嵌入式软件开发/RTOS/FreeRTOS 任务切换：PendSV 与现场出入栈.md' }];
    expect(buildIds(files).get(files[0].file)).toBe('freertos-任务切换-pendsv-与现场出入栈');
  });

  it('不同文件夹里的同名笔记报错，并指出两个文件', () => {
    expect(() => buildIds([{ file: 'a/x.md' }, { file: 'b/x.md' }])).toThrow(
      /同名.*a\/x\.md.*b\/x\.md/s,
    );
  });

  it('Windows 路径分隔符也能取到文件名', () => {
    const files = [{ file: 'a\\b\\知识库使用指南.md' }];
    expect(buildIds(files).get(files[0].file)).toBe('知识库使用指南');
  });

  it('frontmatter 的 slug 覆盖文件名；两个文件写同一个 slug 同样报错', () => {
    const pinned = [{ file: 'a/x.md', slug: 'pinned-固定网址' }];
    expect(buildIds(pinned).get(pinned[0].file)).toBe('pinned-固定网址');
    expect(() =>
      buildIds([
        { file: 'a/x.md', slug: 'same-id' },
        { file: 'b/y.md', slug: 'same-id' },
      ]),
    ).toThrow(/同名.*a\/x\.md.*b\/y\.md/s);
  });

  it('文件名的 id 和别的文件 pin 的 slug 撞了也报错', () => {
    expect(() => buildIds([{ file: 'a/pinned.md' }, { file: 'b/y.md', slug: 'pinned' }])).toThrow(
      /同名.*a\/pinned\.md.*b\/y\.md/s,
    );
  });
});

describe('frontmatterSlug', () => {
  it('读简单标量，去掉引号和行内注释', () => {
    expect(frontmatterSlug('---\nslug: same-id\n---\n# 标题')).toBe('same-id');
    expect(frontmatterSlug('---\nslug: "固定-网址"\n---\n')).toBe('固定-网址');
    expect(frontmatterSlug('---\nslug: foo # 注释\n---\n')).toBe('foo');
  });

  it('没有 frontmatter、没有 slug 或值为空时返回 undefined', () => {
    expect(frontmatterSlug('# 只有正文\n')).toBeUndefined();
    expect(frontmatterSlug('---\ntitle: 标题\n---\n')).toBeUndefined();
    expect(frontmatterSlug('---\nslug:   \n---\n')).toBeUndefined();
  });
});

describe('isDraft', () => {
  it('属性里写了 draft: true', () => {
    expect(isDraft({ draft: true }, 'notes/a.md')).toBe(true);
  });

  it('文件在收件箱目录下', () => {
    expect(isDraft({}, 'notes/收件箱/b.md')).toBe(true);
  });

  it('普通笔记不是草稿', () => {
    expect(isDraft({}, 'notes/a.md')).toBe(false);
    expect(isDraft({ draft: false }, 'notes/收件箱/b.md')).toBe(true);
  });
});

describe('contentSchema', () => {
  it('type 缺省是 concept，draft 缺省是 false', () => {
    const data = contentSchema.parse({});
    expect(data.type).toBe('concept');
    expect(data.draft).toBe(false);
  });

  it('moc 之外的 type 值也收下（其他值第一版不做区分）', () => {
    expect(contentSchema.parse({ type: 'moc' }).type).toBe('moc');
    expect(contentSchema.parse({ type: 'project' }).type).toBe('project');
  });

  it('tags 单个字符串转成数组，列表原样保留', () => {
    expect(contentSchema.parse({ tags: '单独标签' }).tags).toEqual(['单独标签']);
    expect(contentSchema.parse({ tags: ['a', 'b'] }).tags).toEqual(['a', 'b']);
  });

  it('slug 属性原样保留，用来固定网址', () => {
    expect(contentSchema.parse({ slug: 'pinned-固定网址' }).slug).toBe('pinned-固定网址');
  });

  it('YAML 的 Date 转成 YYYY-MM-DD，字符串日期原样保留', () => {
    expect(contentSchema.parse({ created: new Date('2026-12-04T00:00:00.000Z') }).created).toBe(
      '2026-12-04',
    );
    expect(contentSchema.parse({ created: '2026-12-04' }).created).toBe('2026-12-04');
  });

  it('没有列出的属性被忽略', () => {
    expect('foo' in contentSchema.parse({ foo: 'bar' })).toBe(false);
  });
});
