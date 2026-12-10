import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { classify } from '../scripts/build/list-publish.mjs';

const roots: string[] = [];

const makeBase = () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'list-publish-'));
  roots.push(base);
  return base;
};

const write = (base: string, relative: string, text = '# 内容\n') => {
  const full = path.join(base, relative);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
};

afterAll(() => {
  for (const base of roots) fs.rmSync(base, { recursive: true, force: true });
});

describe('classify', () => {
  it('收件箱与草稿对文章同样不公开，隐藏目录两边都不出现', () => {
    const base = makeBase();
    write(base, 'src/content/notes/公开.md');
    write(base, 'src/content/notes/草稿.md', '---\ndraft: true\n---\n');
    write(base, 'src/content/notes/模板/模板.md');
    write(base, 'src/content/notes/收件箱/想法.md');
    write(base, 'src/content/notes/首页.md');
    write(base, 'src/content/notes/.trash/旧笔记.md');
    write(base, 'src/content/notes/.obsidian/工作区.md');
    write(base, 'src/content/articles/公开文章.md');
    write(base, 'src/content/articles/草稿文章.md', '---\ndraft: true\n---\n');
    write(base, 'src/content/articles/收件箱/草稿文章.md');
    write(base, 'src/content/articles/.trash/旧文章.md');

    const { public: published, private: unpublished } = classify(base);
    expect(published.map(({ file }) => file)).toEqual([
      'src/content/articles/公开文章.md',
      'src/content/notes/公开.md',
    ]);

    const reasons = new Map(unpublished.map(({ file, reason }) => [file, reason]));
    expect(reasons.get('src/content/articles/收件箱/草稿文章.md')).toBe('收件箱（草稿）');
    expect(reasons.get('src/content/articles/草稿文章.md')).toBe('草稿（draft: true）');
    expect(reasons.get('src/content/notes/草稿.md')).toBe('草稿（draft: true）');
    expect(reasons.get('src/content/notes/模板/模板.md')).toBe('模板目录');
    expect(reasons.get('src/content/notes/收件箱/想法.md')).toBe('收件箱（草稿）');
    expect(reasons.get('src/content/notes/首页.md')).toBe('首页.md 不发布');

    const listed = [...published, ...unpublished].map(({ file }) => file);
    expect(listed.some((file) => file.includes('/.trash/') || file.includes('/.obsidian/'))).toBe(
      false,
    );
  });

  it('draft 的大小写与引号都算草稿', () => {
    const base = makeBase();
    write(base, 'src/content/notes/上.md', '---\ndraft: True\n---\n');
    write(base, 'src/content/notes/下.md', '---\ndraft: "true"\n---\n');
    const { private: unpublished } = classify(base);
    expect(unpublished.map(({ reason }) => reason)).toEqual([
      '草稿（draft: true）',
      '草稿（draft: true）',
    ]);
  });
});
