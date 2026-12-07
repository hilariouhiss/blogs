// The prototype's two self-hosted font files. Run from any folder (needs tools/node_modules):
//
//   node tools/subset-fonts.mjs --wenkai <LXGWWenKaiScreen.ttf> --maple <MapleMono-CN-Regular.ttf> [page.html ...]
//
// Sources (never written into the repository), both under the SIL Open Font License 1.1:
//   LXGW WenKai Screen v1.530  https://github.com/lxgw/LxgwWenKai-Screen/releases/download/v1.530/LXGWWenKaiScreen.ttf
//   Maple Mono CN 7.0          npm @fontpkg/maple-mono-cn@7.0.0 (package/MapleMono-CN-Regular.ttf)
//
// What it writes into ../assets/fonts/:
//   lxgw-wenkai-screen-subset.woff2  "LXGW WenKai Screen" 400: the Chinese of every page
//   maple-mono-subset.woff2          "Maple Mono" 400, ONE file holding Latin, symbols and the Han glyphs
//                                    of the CN build. Its cell is 0.6 em and its Han glyphs are 1.2 em, so a
//                                    Chinese character in a code block is exactly two cells wide and the
//                                    vault's trees and aligned tables drawn with characters stay straight.
//   LICENCES.txt                     each font's own copyright and licence lines
//
// Characters kept: every character of the vault's Markdown, of the interface strings below and of any page
// named on the command line, plus the ranges a technical page needs. The whole vault uses about 1,270
// distinct characters, so each file stays far below the sliced web packages.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';
import fontverter from 'fontverter';
import opentype from 'opentype.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..', 'assets', 'fonts');
const VAULT = 'E:/Knowledge base';
const WENKAI_URL = 'https://github.com/lxgw/LxgwWenKai-Screen/releases/download/v1.530/LXGWWenKaiScreen.ttf';

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1]; };
const sources = { wenkai: opt('--wenkai'), maple: opt('--maple') };
const pages = args.filter((a, i) => /\.html?$/i.test(a) && args[i - 1] !== '--wenkai' && args[i - 1] !== '--maple');
for (const [key, file] of Object.entries(sources)) {
  if (!file || !fs.existsSync(file)) { console.error(`missing --${key} <font file>`); process.exit(2); }
}

// ---------------------------------------------------------------- the character set
// Every interface string a page can show. Pages named on the command line add their own.
const INTERFACE = [
  '非易失 嵌入式软件开发知识库 笔记 文章 标签 关于', '搜索标题、正文和标签 搜索笔记 查看领域地图 跳到正文 打开菜单',
  '嵌入式软件开发地图 主题 篇 双链和标签 处双链 记下来的东西，掉电也不丢。', '先读这 6 篇 全部笔记写于，这里按领域地图建议的顺序排。',
  '查看全部 27 篇笔记 查看全部标签 查看笔记 返回笔记列表', '记住一个词，就能找到那篇笔记 标题、正文和标签一起搜，中文和英文标识符都行。',
  '还没有文章。文章是从笔记里整理出来、可以对外分享的完整内容，写好后会出现在这里。',
  '目前有 1 篇领域地图，分在 6 个主题里。读者是写的人自己和做嵌入式的同行。每篇只讲一件事，标题写成一句完整的话，' +
  '开头有一句话总结，并带上芯片、工具链和版本。笔记之间用双链连起来，找东西靠搜索、标签和领域地图。从笔记整理出来的完整文章放在“文章”一栏。' +
  '这个站用 Astro 生成静态页面，托管在 GitHub Pages。',
  '没有匹配的笔记。换个词，或者只写标识符的一部分。匹配到', '写下 最后更新 来源 引用这篇的笔记 一句话 成长 幼苗 草稿 目录 复制 已复制',
  '暂停滚动 继续滚动 关闭 菜单 页脚 导航 标签页 首页 年 月 日 个结果',
].join('\n');
const RANGES = [
  [0x20, 0x7e], [0xa0, 0xff], [0x100, 0x17f], [0x370, 0x3ff],
  [0x2000, 0x206f], [0x2190, 0x21ff], [0x2200, 0x22ff], [0x2460, 0x24ff],
  [0x2500, 0x259f], [0x25a0, 0x25ff], [0x3000, 0x303f], [0xff00, 0xffef],
];
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) return e.name === '.obsidian' ? [] : walk(p);
  return e.name.endsWith('.md') ? [p] : [];
});
const vaultFiles = walk(VAULT);
const chars = new Set(INTERFACE);
for (const [from, to] of RANGES) for (let c = from; c <= to; c++) chars.add(String.fromCodePoint(c));
for (const file of [...vaultFiles, ...pages]) for (const ch of fs.readFileSync(file, 'utf8')) chars.add(ch);
for (const c of ['\r', '\n', '\t']) chars.delete(c);
const cps = [...chars].map(c => c.codePointAt(0)).sort((a, b) => a - b);
const text = cps.map(cp => String.fromCodePoint(cp)).join('');

// ---------------------------------------------------------------- what a source font holds
async function openFont(file) {
  const sfnt = await fontverter.convert(fs.readFileSync(file), 'sfnt');
  const font = opentype.parse(sfnt.buffer.slice(sfnt.byteOffset, sfnt.byteOffset + sfnt.byteLength));
  const t = font.tables.cmap;
  const map = t.glyphIndexMap || (t.encodingRecords || []).map(r => r.platformTable).find(p => p && p.glyphIndexMap).glyphIndexMap;
  const has = cp => !!map[cp];
  const advance = cp => { const g = font.glyphs.get(map[cp]); return g ? g.advanceWidth / font.unitsPerEm : null; };
  const name = key => { const n = font.tables.name; const v = n && n[key]; return typeof v === 'string' ? v : (v && (v.en || Object.values(v)[0])) || ''; };
  return { has, advance, name };
}

// ---------------------------------------------------------------- the run
const wk = await openFont(sources.wenkai);
const mp = await openFont(sources.maple);
console.log(`characters kept: ${cps.length} (${vaultFiles.length} vault files, ${pages.length} page files named)`);
console.log(`Han glyph 中: WenKai ${wk.advance(0x4e2d).toFixed(3)} em, Maple Mono CN ${mp.advance(0x4e2d).toFixed(3)} em; Maple Mono cell ${mp.advance(0x30).toFixed(3)} em (two cells ${(2 * mp.advance(0x30)).toFixed(3)} em)`);
const hex = cp => 'U+' + cp.toString(16).toUpperCase().padStart(4, '0') + ' ' + String.fromCodePoint(cp);
const inNeither = cps.filter(cp => !wk.has(cp) && !mp.has(cp));
console.log(`in neither font (${inNeither.length}, a system face draws them): ${inNeither.map(hex).join(' | ') || 'none'}`);
const notInWenKai = cps.filter(cp => !wk.has(cp));
console.log(`not in WenKai (${notInWenKai.length}): ${notInWenKai.map(hex).join(' | ') || 'none'}`);

fs.mkdirSync(outDir, { recursive: true });
const build = async (name, file, keep) => {
  const out = await subsetFont(fs.readFileSync(file), cps.filter(keep).map(cp => String.fromCodePoint(cp)).join(''), { targetFormat: 'woff2' });
  fs.writeFileSync(path.join(outDir, name), out);
  console.log(`${name.padEnd(34)} ${(out.length / 1024).toFixed(1)} KB`);
};
await build('lxgw-wenkai-screen-subset.woff2', sources.wenkai, cp => wk.has(cp));
await build('maple-mono-subset.woff2', sources.maple, cp => mp.has(cp));

fs.writeFileSync(path.join(outDir, 'LICENCES.txt'), [
  'Fonts of the 非易失 prototype. Both are licensed under the SIL Open Font License, Version 1.1,',
  'and each is a subset holding only the characters this site shows (built by tools/subset-fonts.mjs).',
  'The licence permits subsetting and web embedding; its full text is at',
  'https://openfontlicense.org/open-font-license-official-text/',
  '',
  `1. LXGW WenKai Screen (霞鹜文楷屏幕阅读版) v1.530. Source: ${WENKAI_URL}`,
  `   ${wk.name('copyright')}`,
  `   ${[wk.name('license'), wk.name('licenseURL')].filter(Boolean).join('  ')}`,
  '',
  '2. Maple Mono CN 7.0, Regular. Source: npm package @fontpkg/maple-mono-cn@7.0.0 (upstream: github.com/subframe7536/maple-font).',
  `   ${mp.name('copyright')}`,
  `   ${[mp.name('license'), mp.name('licenseURL')].filter(Boolean).join('  ')}`,
  '',
].join('\n'));
console.log('files in assets/fonts:', fs.readdirSync(outDir).sort().map(f => `${f} ${(fs.statSync(path.join(outDir, f)).size / 1024).toFixed(1)} KB`).join(' | '));
