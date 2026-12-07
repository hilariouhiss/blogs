import { describe, it, expect } from 'vitest';
import { checkCoverage, collectChars } from '../scripts/fonts.mjs';
import path from 'node:path';

const FONTS = [
  { label: 'wenkai', file: 'public/fonts/lxgw-wenkai-screen-subset.woff2' },
  { label: 'maple', file: 'public/fonts/maple-mono-subset.woff2' },
];

describe('collectChars', () => {
  it('内容目录还不存在时，只返回额外文字和制表线', () => {
    const chars = collectChars([path.resolve('src/content')], ['非易失', '✅']);
    expect(chars.has('非')).toBe(true);
    expect(chars.has('─')).toBe(true);
    expect(chars.has('✅')).toBe(true);
    expect(chars.has('\n')).toBe(false);
  });
});

describe('checkCoverage', () => {
  it('每个字至少有一个字体能画；两边都没有的只有两个 emoji', () => {
    // src/content 到 Task 3 才复制笔记进来；先用 ✅ ❌ 代表正文里会出现、
    // 两个字体都没有的字。有内容之后这两个字仍然在笔记里，断言不变。
    const chars = collectChars([path.resolve('src/content')], ['非易失', '搜索笔记', '✅', '❌']);
    const { missingEverywhere } = checkCoverage({ fonts: FONTS, chars });
    expect(missingEverywhere.sort()).toEqual(['✅', '❌'].sort());
  });
  it('单个字体缺字单独列出，不算致命', () => {
    const { missing } = checkCoverage({ fonts: [FONTS[1]], chars: new Set(['中', '≈']) });
    expect(missing.maple).toContain('≈'); // Maple 没有 ≈，WenKai 有
    expect(missing.maple).not.toContain('中');
  });
});
