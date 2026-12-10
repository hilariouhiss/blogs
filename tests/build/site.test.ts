import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scanText } from '../../scripts/build/scan-secrets.mjs';

// 这些断言看的是整站构建产物：先 `pnpm build`，再 `pnpm vitest run tests/build/site.test.ts`。
const root = fileURLToPath(new URL('../../', import.meta.url));
const dist = path.join(root, 'dist');

const read = (file: string) => {
  const full = path.join(dist, file);
  if (!existsSync(full)) {
    throw new Error(
      `没有找到构建产物 ${full}：先运行 pnpm build（生成 dist/），再运行 pnpm vitest run tests/build/site.test.ts。`,
    );
  }
  return readFileSync(full, 'utf8');
};

/** 某个路径下带 index.html 的页面目录数；不含 prefix 自己的 index.html。 */
const countHtml = (prefix = '') =>
  readdirSync(path.join(dist, prefix), { withFileTypes: true }).filter(
    (entry) => entry.isDirectory() && existsSync(path.join(dist, prefix, entry.name, 'index.html')),
  ).length;

/** 递归列出目录下的所有文件。 */
const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesIn(full) : [full];
  });

const htmlFiles = () =>
  filesIn(dist)
    .filter((file) => file.endsWith('.html'))
    .sort();

const relative = (file: string) => path.relative(dist, file).split(path.sep).join('/');

/** 用构建前那道脱敏扫描的规则看 dist；十六进制常量不在规则里，不算命中。 */
const scanDir = (dir: string) => {
  const hits: string[] = [];
  for (const file of filesIn(path.join(root, dir)).sort()) {
    for (const hit of scanText(readFileSync(file, 'utf8'))) {
      hits.push(`${path.relative(root, file).split(path.sep).join('/')}:${hit.line} ${hit.rule}`);
    }
  }
  return hits;
};

describe('整站', () => {
  it('notes/ 下 35 个页面目录：33 篇领域笔记、领域地图与使用指南', () => {
    expect(countHtml('notes/')).toBe(35);
  });

  it('列表页有「未标领域」一组', () => {
    expect(read('notes/index.html')).toContain('未标领域');
  });

  it('RSS 里没有草稿', () => {
    expect(read('rss.xml')).not.toContain('草稿');
  });

  it('dist 里没有脱敏扫描的命中（十六进制常量不在规则里）', () => {
    expect(scanDir('dist')).toEqual([]);
  });

  it('每个页面都没有残留的 [!summary] 与未渲染的 [[ 双链', () => {
    const bad = htmlFiles()
      .map((file) => ({ file: relative(file), text: readFileSync(file, 'utf8') }))
      .filter(({ text }) => text.includes('[!summary]') || text.includes('[['))
      .map(({ file }) => file);
    expect(bad).toEqual([]);
  });

  it('每个页面恰好一个 <h1>', () => {
    const bad = htmlFiles()
      .map((file) => ({
        file: relative(file),
        count: (readFileSync(file, 'utf8').match(/<h1\b/g) ?? []).length,
      }))
      .filter(({ count }) => count !== 1)
      .map(({ file, count }) => `${file}: ${count}`);
    expect(bad).toEqual([]);
  });
});
