import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import fontverter from 'fontverter';
import opentype from 'opentype.js';
import { advanceOrThrow, checkCoverage, collectChars, licenceLines } from '../scripts/fonts.mjs';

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

describe('licenceLines', () => {
  it('opentype.js 2 的按平台 name 表也读得出版权行', () => {
    const font = { tables: { name: { windows: { copyright: { en: 'X' } } } } };
    expect(licenceLines(font).copyright).toBe('X');
  });
  it('提交的 WenKai 子集读得出非空版权行', async () => {
    const buffer = fs.readFileSync('public/fonts/lxgw-wenkai-screen-subset.woff2');
    const sfnt = await fontverter.convert(buffer, 'sfnt');
    const font = opentype.parse(sfnt.buffer.slice(sfnt.byteOffset, sfnt.byteOffset + sfnt.byteLength));
    expect(licenceLines(font).copyright.length).toBeGreaterThan(0);
  });
});

describe('advanceOrThrow', () => {
  it('缺字时报出是哪个字', () => {
    expect(() => advanceOrThrow({ advance: () => null }, 0x4e2d)).toThrow('中');
  });
  it('有字宽时原样返回', () => {
    expect(advanceOrThrow({ advance: () => 1.2 }, 0x4e2d)).toBe(1.2);
  });
});
