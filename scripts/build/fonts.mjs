// 字体流水线：检查字符覆盖（check）与重新生成子集（build）。
//
//   字符集合 = src/content/**/*.md + scripts/build/ui-text.ts 的界面文字 + 制表线白名单
//   检查读 public/fonts/ 里两个 woff2 的 cmap：单个字体缺的字只打印（它会落到另一个
//   网页字体或系统字体上）；两个字体的字符表里都没有的字也打印，其中只有 emoji
//   白名单（✅❌）允许，其余让构建停下。
//   发现缺字时，所有者在本机跑 pnpm fonts:build 重新生成子集（源字体下载到 .local/fonts-src/，
//   不进 git）。
//
// 用法：node scripts/build/fonts.mjs check
//       node scripts/build/fonts.mjs build
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

// 代码块里画树和表用的字符，即使内容目录还没有笔记也要保留。
export const BOX_DRAWING = '─│┌┐└┘├┤┬┴┼╔╗╚╝═║←→↑↓▼►';
// 两个字体都没有、但允许由系统字体画出来的字。
export const ALLOWED_MISSING = new Set(['✅', '❌']);

export const FONTS = [
  { label: 'WenKai', file: 'public/fonts/lxgw-wenkai-screen-subset.woff2' },
  { label: 'Maple', file: 'public/fonts/maple-mono-subset.woff2' },
];

// ---------------------------------------------------------------- 字符集合

const markdownFiles = dir => {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return []; // 内容目录可能还不存在（Task 3 之前）
  }
  return entries.flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '.obsidian' ? [] : markdownFiles(full);
    return entry.name.endsWith('.md') ? [full] : [];
  });
};

export function collectChars(contentDirs = [], extraStrings = []) {
  const chars = new Set(BOX_DRAWING);
  for (const dir of contentDirs) {
    for (const file of markdownFiles(path.resolve(dir))) {
      for (const ch of fs.readFileSync(file, 'utf8')) chars.add(ch);
    }
  }
  for (const text of extraStrings) {
    for (const ch of text) chars.add(ch);
  }
  // 换行和制表符不是字形，cmap 里通常没有它们。
  for (const ch of ['\r', '\n', '\t']) chars.delete(ch);
  return chars;
}

// ---------------------------------------------------------------- 读 woff2 的 cmap
// fontverter 的 woff2 解码是异步的（wasm 初始化），而覆盖检查要在测试里同步调用。
// woff2 把所有表的数据放进同一个 Brotli 流，cmap 原样存放（只有 glyf/loca 另有变换），
// 所以这里按 woff2 规范读表目录，用 node:zlib 同步解开，只解析 cmap。
const WOFF2_TAGS = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf',
  'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT',
  'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT',
  'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar',
  'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd',
  'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill',
];

const readBase128 = (buf, offset) => {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    const byte = buf[offset++];
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) return { value: value >>> 0, offset };
  }
  throw new Error('woff2 表目录里的 UIntBase128 不合法');
};

const woff2Tables = buf => {
  if (buf.toString('latin1', 0, 4) !== 'wOF2') throw new Error('不是 woff2 文件');
  const numTables = buf.readUInt16BE(12);
  const compressedSize = buf.readUInt32BE(20);
  let offset = 48; // woff2 头是 48 字节
  const tables = [];
  for (let i = 0; i < numTables; i++) {
    const flags = buf[offset++];
    const tagIndex = flags & 0x3f;
    const version = flags >> 6;
    let tag;
    if (tagIndex === 0x3f) {
      tag = buf.toString('latin1', offset, offset + 4);
      offset += 4;
    } else {
      tag = WOFF2_TAGS[tagIndex];
    }
    const orig = readBase128(buf, offset);
    offset = orig.offset;
    // glyf/loca 的变换版本 0 表示“已变换”，3 表示原样；其它表非 0 表示已变换。
    const transformed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0;
    let length = orig.value;
    if (transformed) {
      const t = readBase128(buf, offset);
      offset = t.offset;
      length = t.value;
    }
    tables.push({ tag, length });
  }
  const stream = zlib.brotliDecompressSync(buf.subarray(offset, offset + compressedSize));
  let tableOffset = 0;
  for (const table of tables) {
    table.offset = tableOffset;
    tableOffset += table.length;
  }
  return { tables, stream };
};

const parseCmap = cmap => {
  const codePoints = new Set();
  const numTables = cmap.readUInt16BE(2);
  for (let i = 0; i < numTables; i++) {
    const platform = cmap.readUInt16BE(4 + i * 8);
    const encoding = cmap.readUInt16BE(6 + i * 8);
    const offset = cmap.readUInt32BE(8 + i * 8);
    // 只看 Unicode 子表，避免把 Mac 或 symbol 编码的码位算进来。
    if (platform !== 0 && !(platform === 3 && (encoding === 1 || encoding === 10))) continue;
    const format = cmap.readUInt16BE(offset);
    if (format === 4) {
      const segCountX2 = cmap.readUInt16BE(offset + 6);
      const endOff = offset + 14;
      const startOff = endOff + segCountX2 + 2;
      const deltaOff = startOff + segCountX2;
      const rangeOff = deltaOff + segCountX2;
      for (let seg = 0; seg < segCountX2 / 2; seg++) {
        const end = cmap.readUInt16BE(endOff + seg * 2);
        const start = cmap.readUInt16BE(startOff + seg * 2);
        const delta = cmap.readInt16BE(deltaOff + seg * 2);
        const idRangeOffset = cmap.readUInt16BE(rangeOff + seg * 2);
        for (let cp = start; cp <= end && cp !== 0xffff; cp++) {
          let glyph;
          if (idRangeOffset === 0) {
            glyph = (cp + delta) & 0xffff;
          } else {
            const glyphOffset = rangeOff + seg * 2 + idRangeOffset + (cp - start) * 2;
            if (glyphOffset + 2 > cmap.length) continue;
            glyph = cmap.readUInt16BE(glyphOffset);
            if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
          }
          if (glyph !== 0) codePoints.add(cp);
        }
      }
    } else if (format === 12) {
      const groups = cmap.readUInt32BE(offset + 12);
      for (let group = 0; group < groups; group++) {
        const base = offset + 16 + group * 12;
        const start = cmap.readUInt32BE(base);
        const end = cmap.readUInt32BE(base + 4);
        const firstGlyph = cmap.readUInt32BE(base + 8);
        for (let cp = start; cp <= end; cp++) {
          if (firstGlyph + (cp - start) !== 0) codePoints.add(cp);
        }
      }
    } else if (format === 6) {
      const first = cmap.readUInt16BE(offset + 6);
      const count = cmap.readUInt16BE(offset + 8);
      for (let i = 0; i < count; i++) {
        if (cmap.readUInt16BE(offset + 10 + i * 2) !== 0) codePoints.add(first + i);
      }
    } else if (format === 0) {
      for (let cp = 0; cp < 256; cp++) {
        if (cmap[offset + 6 + cp] !== 0) codePoints.add(cp);
      }
    }
  }
  return codePoints;
};

export function readWoff2CodePoints(file) {
  const { tables, stream } = woff2Tables(fs.readFileSync(file));
  const cmap = tables.find(table => table.tag === 'cmap');
  if (!cmap) throw new Error(`${file} 里没有 cmap 表`);
  return parseCmap(stream.subarray(cmap.offset, cmap.offset + cmap.length));
}

// ---------------------------------------------------------------- 覆盖检查

const byCodePoint = (a, b) => a.codePointAt(0) - b.codePointAt(0);

export function checkCoverage({ fonts, chars }) {
  const coverage = fonts.map(font => ({
    label: font.label,
    codePoints: readWoff2CodePoints(path.resolve(root, font.file)),
  }));
  const missing = {};
  for (const { label, codePoints } of coverage) {
    missing[label] = [...chars].filter(ch => !codePoints.has(ch.codePointAt(0))).sort(byCodePoint);
  }
  const missingEverywhere = [...chars]
    .filter(ch => coverage.every(({ codePoints }) => !codePoints.has(ch.codePointAt(0))))
    .sort(byCodePoint);
  return { missing, missingEverywhere };
}

// ---------------------------------------------------------------- CLI

const loadInterfaceText = async () => {
  const file = path.join(here, 'ui-text.ts');
  const module = await import(pathToFileURL(file).href);
  if (typeof module.UI_TEXT !== 'string') throw new Error(`${file} 没有导出字符串 UI_TEXT`);
  return module.UI_TEXT;
};

const siteChars = async () =>
  collectChars([path.join(root, 'src/content')], [await loadInterfaceText()]);

// ---------------------------------------------------------------- 字体元数据（build 用）
// opentype.js 1.x 把 name 记录平铺在 font.tables.name 上，2.0 改成按平台分组
// （names.windows.copyright.en）；两种形状都读，语言取 en 或第一个。
const pickName = value =>
  (typeof value === 'string' ? value : (value && (value.en || Object.values(value)[0])) || '').trim();

export const fontName = (font, key) => {
  const names = (font && font.tables && font.tables.name) || {};
  if (names[key]) return pickName(names[key]);
  for (const platform of ['windows', 'macintosh', 'unicode']) {
    if (names[platform] && names[platform][key]) return pickName(names[platform][key]);
  }
  return '';
};

export const licenceLines = font => ({
  copyright: fontName(font, 'copyright'),
  licence: [fontName(font, 'license'), fontName(font, 'licenseURL')].filter(Boolean).join('  '),
});

export const advanceOrThrow = (font, codePoint) => {
  const value = font.advance(codePoint);
  if (!value) {
    const ch = String.fromCodePoint(codePoint);
    const hex = codePoint.toString(16).toUpperCase().padStart(4, '0');
    throw new Error(`字体里没有「${ch}」(U+${hex}) 的字宽`);
  }
  return value;
};

const check = async () => {
  const chars = await siteChars();
  const { missing, missingEverywhere } = checkCoverage({ fonts: FONTS, chars });
  console.log(`字符 ${chars.size} 个（内容 + 界面文字 + 制表线）`);
  for (const { label } of FONTS) {
    const list = missing[label];
    console.log(list.length ? `${label} 缺：${list.join(' ')}` : `${label} 缺：无`);
  }
  console.log(missingEverywhere.length ? `两边都没有：${missingEverywhere.join(' ')}` : '两边都没有：无');
  const fatal = missingEverywhere.filter(ch => !ALLOWED_MISSING.has(ch));
  if (fatal.length) {
    console.error(
      `字体覆盖检查失败：${fatal.join(' ')} 两个字体都没有，也不在 emoji 白名单里。` +
        '在本机跑 pnpm fonts:build 重新生成子集。',
    );
    process.exitCode = 1;
  }
};

const WENKAI_URL =
  'https://github.com/lxgw/LxgwWenKai-Screen/releases/download/v1.530/LXGWWenKaiScreen.ttf';
const MAPLE_PACKAGE = '@fontpkg/maple-mono-cn@7.0.0';
const MAPLE_IN_TARBALL = 'package/MapleMono-CN-Regular.ttf';

const download = async (url, file) => {
  if (fs.existsSync(file)) {
    console.log(`已有 ${path.relative(root, file)}`);
    return;
  }
  console.log(`下载 ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}：${url}`);
  fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
};

// 只从 npm 包里取一个文件，不引入 tar 依赖：ustar 头 + 512 字节块。
const extractTarballEntry = (tgz, wanted, outFile) => {
  const tar = zlib.gunzipSync(fs.readFileSync(tgz));
  for (let offset = 0; offset + 512 <= tar.length; ) {
    const header = tar.subarray(offset, offset + 512);
    const name = header.toString('utf8', 0, 100).replace(/\0.*$/s, '');
    if (!name) break;
    const prefix = header.toString('utf8', 345, 500).replace(/\0.*$/s, '');
    const full = prefix ? `${prefix}/${name}` : name;
    const size = parseInt(header.toString('ascii', 124, 136).replace(/[\0 ]/g, ''), 8) || 0;
    const dataStart = offset + 512;
    if (full === wanted) {
      fs.writeFileSync(outFile, tar.subarray(dataStart, dataStart + size));
      return;
    }
    offset = dataStart + size + ((512 - (size % 512)) % 512);
  }
  throw new Error(`${tgz} 里没有 ${wanted}`);
};

const fetchMapleSource = dir => {
  const target = path.join(dir, 'MapleMono-CN-Regular.ttf');
  if (fs.existsSync(target)) {
    console.log(`已有 ${path.relative(root, target)}`);
    return;
  }
  const output = execFileSync(
    'npm',
    ['pack', MAPLE_PACKAGE, '--pack-destination', dir],
    // Windows 上 npm 是 npm.cmd，不经 shell 不能直接启动；参数是常量，没有注入面。
    { encoding: 'utf8', shell: true, stdio: ['ignore', 'pipe', 'inherit'] },
  ).trim();
  const tgz = path.join(dir, path.basename(output.split(/\r?\n/).pop()));
  extractTarballEntry(tgz, MAPLE_IN_TARBALL, target);
  fs.rmSync(tgz, { force: true });
};

const build = async () => {
  const { default: subsetFont } = await import('subset-font');
  const { default: fontverter } = await import('fontverter');
  const { default: opentype } = await import('opentype.js');

  const sourceDir = path.join(root, '.local/fonts-src');
  const outDir = path.join(root, 'public/fonts');
  fs.mkdirSync(sourceDir, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });

  const wenkaiFile = path.join(sourceDir, 'LXGWWenKaiScreen.ttf');
  await download(WENKAI_URL, wenkaiFile);
  fetchMapleSource(sourceDir);
  const mapleFile = path.join(sourceDir, 'MapleMono-CN-Regular.ttf');

  const chars = await siteChars();
  const codePoints = [...chars].map(ch => ch.codePointAt(0)).sort((a, b) => a - b);

  const openFont = async file => {
    const sfnt = await fontverter.convert(fs.readFileSync(file), 'sfnt');
    const font = opentype.parse(sfnt.buffer.slice(sfnt.byteOffset, sfnt.byteOffset + sfnt.byteLength));
    const cmap = font.tables.cmap;
    const map = cmap.glyphIndexMap;
    const has = cp => !!map[cp];
    const advance = cp => {
      const glyph = font.glyphs.get(map[cp]);
      return glyph ? glyph.advanceWidth / font.unitsPerEm : null;
    };
    return { has, advance, font };
  };

  const wenkai = await openFont(wenkaiFile);
  const maple = await openFont(mapleFile);

  // 子集里的汉字在代码里要正好占两格：Maple 一格 0.6em，汉字 1.2em。
  const han = advanceOrThrow(maple, 0x4e2d);
  const cell = advanceOrThrow(maple, 0x30);
  if (Math.abs(han / cell - 2) > 1e-6) {
    throw new Error(`Maple 的汉字宽度不是两格：中 ${han} em，0 ${cell} em`);
  }
  console.log(
    `汉字 中：WenKai ${advanceOrThrow(wenkai, 0x4e2d).toFixed(3)} em，` +
      `Maple Mono CN ${han.toFixed(3)} em（一格 ${cell.toFixed(3)} em，两格 ${(cell * 2).toFixed(3)} em）`,
  );

  const writeSubset = async (fileName, file, font) => {
    const text = codePoints
      .filter(cp => font.has(cp))
      .map(cp => String.fromCodePoint(cp))
      .join('');
    const woff2 = await subsetFont(fs.readFileSync(file), text, { targetFormat: 'woff2' });
    fs.writeFileSync(path.join(outDir, fileName), woff2);
    console.log(`${fileName} ${(woff2.length / 1024).toFixed(1)} KB，${[...text].length} 个字符`);
  };

  console.log(`字符 ${codePoints.length} 个`);
  await writeSubset('lxgw-wenkai-screen-subset.woff2', wenkaiFile, wenkai);
  await writeSubset('maple-mono-subset.woff2', mapleFile, maple);

  const wenkaiLicence = licenceLines(wenkai.font);
  const mapleLicence = licenceLines(maple.font);
  if (!wenkaiLicence.copyright) {
    throw new Error('LXGW WenKai Screen 的 name 表里读不到 copyright，拒绝写缺署名的 LICENCES.txt');
  }

  fs.writeFileSync(
    path.join(outDir, 'LICENCES.txt'),
    [
      'Fonts of 非易失 (this site). Both are licensed under the SIL Open Font License, Version 1.1,',
      'and each is a subset holding only the characters this site shows (built by scripts/build/fonts.mjs).',
      'The licence permits subsetting and web embedding; its full text is at',
      'https://openfontlicense.org/open-font-license-official-text/',
      '',
      `1. LXGW WenKai Screen (霞鹜文楷屏幕阅读版) v1.530. Source: ${WENKAI_URL}`,
      `   ${wenkaiLicence.copyright}`,
      `   ${wenkaiLicence.licence}`,
      '',
      '2. Maple Mono CN 7.0, Regular. Source: npm package @fontpkg/maple-mono-cn@7.0.0 (upstream: github.com/subframe7536/maple-font).',
      `   ${mapleLicence.copyright}`,
      `   ${mapleLicence.licence}`,
      '',
    ].join('\n'),
  );
  console.log(`写出 ${path.relative(root, outDir)}／LICENCES.txt`);
};

const main = async argv => {
  const [command] = argv;
  if (command === 'check') return check();
  if (command === 'build') return build();
  console.error('用法：node scripts/build/fonts.mjs check|build');
  process.exitCode = 2;
};

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message ?? error);
    process.exitCode = 2;
  });
}
