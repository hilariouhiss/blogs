// one-off look at the three source fonts' metrics (dev aid; deleted when the subsetting script is final)
import fs from 'node:fs';
import fontverter from 'fontverter';
import opentype from 'opentype.js';

const [wk, mapleLatin, cn] = process.argv.slice(2);
const load = async file => {
  const buf = fs.readFileSync(file);
  const sfnt = await fontverter.convert(buf, 'sfnt');
  return opentype.parse(sfnt.buffer.slice(sfnt.byteOffset, sfnt.byteOffset + sfnt.byteLength));
};
const cmapOf = font => {
  const t = font.tables.cmap;
  if (t.glyphIndexMap) return t.glyphIndexMap;
  return (t.encodingRecords || []).map(r => r.platformTable).find(p => p && p.glyphIndexMap).glyphIndexMap;
};
const report = (name, font) => {
  const map = cmapOf(font);
  const codes = Object.keys(map).map(Number);
  console.log('==', name, 'upm', font.unitsPerEm, 'glyphs', font.glyphs.length, 'cmap entries', codes.length, 'tables', Object.keys(font.tables).join(','));
  const names = font.tables.name;
  console.log('  name records', JSON.stringify(Object.keys(names || {})));
  for (const key of Object.keys(names || {})) if (/^(fontFamily|fullName|postScriptName|fontSubfamily|license)$/.test(key)) console.log('   ', key, '=', JSON.stringify(names[key]));
  const adv = cp => { const id = map[cp]; if (!id) return null; const g = font.glyphs.get(id); return g ? g.advanceWidth : null; };
  const line = [];
  for (const [label, cp] of [['0', 0x30], ['A', 0x41], ['space', 0x20], ['中', 0x4e2d], ['，', 0xff0c], ['（', 0xff08], ['、', 0x3001], ['“', 0x201c], ['…', 0x2026], ['—', 0x2014], ['→', 0x2192], ['←', 0x2190], ['↑', 0x2191], ['▼', 0x25bc], ['─', 0x2500], ['│', 0x2502], ['┌', 0x250c], ['└', 0x2514], ['├', 0x251c], ['≥', 0x2265], ['≤', 0x2264], ['×', 0xd7], ['·', 0xb7], ['μ', 0x3bc], ['Ω', 0x3a9], ['é', 0xe9], ['™', 0x2122], ['✓', 0x2713]]) {
    const a = adv(cp); line.push(label + ':' + (a === null ? 'MISSING' : (a / font.unitsPerEm).toFixed(3)));
  }
  console.log('  advances (em)', line.join(' '));
  const blocks = {};
  for (const code of codes) { const b = Math.floor(code / 0x100); blocks[b] = (blocks[b] || 0) + 1; }
  console.log('  blocks', Object.entries(blocks).map(([b, n]) => (+b * 0x100).toString(16).toUpperCase().padStart(4, '0') + 'x:' + n).join(' '));
  // advance histogram of Han glyphs
  const hist = {};
  for (const code of codes) if (code >= 0x4e00 && code < 0xa000) { const a = adv(code); hist[a] = (hist[a] || 0) + 1; }
  console.log('  Han advance histogram', JSON.stringify(hist));
};
report('WenKai Screen', await load(wk));
report('Maple Mono latin (fontsource)', await load(mapleLatin));
report('Maple Mono CN Regular', await load(cn));
