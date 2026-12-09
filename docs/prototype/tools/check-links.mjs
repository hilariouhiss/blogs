// Checks every link and asset reference in the prototype's pages: does the file exist, does the anchor
// exist in it, does every local asset resolve. Judges nothing about looks.
//   node tools/check-links.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pages = fs.readdirSync(SITE).filter(f => f.endsWith('.html'));
const ids = new Map();
for (const p of pages) {
  const html = fs.readFileSync(path.join(SITE, p), 'utf8');
  ids.set(p, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1])));
}

let bad = 0;
for (const p of pages) {
  const html = fs.readFileSync(path.join(SITE, p), 'utf8');
  const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m => m[1]);
  for (const ref of new Set(refs)) {
    if (/^(https?:|mailto:|data:|#)/.test(ref)) {
      if (ref.startsWith('#') && ref.length > 1 && !ids.get(p).has(ref.slice(1))) { console.log(`${p}: missing anchor ${ref}`); bad++; }
      continue;
    }
    const [file, hash] = ref.split('#');
    const bare = file.split('?')[0];   // a query on a page (?tag=…, ?q=…) is read by its script, not a file
    const target = path.join(SITE, decodeURIComponent(bare));
    if (!fs.existsSync(target)) { console.log(`${p}: missing file ${file}`); bad++; continue; }
    if (hash && bare.endsWith('.html') && !ids.get(bare)?.has(hash)) { console.log(`${p}: ${bare} has no #${hash}`); bad++; }
  }
}
console.log(bad ? `${bad} broken reference(s)` : `${pages.length} pages, every link and asset resolves`);
