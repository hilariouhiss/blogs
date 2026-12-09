// A look at what the vault reader sees (development aid): node tools/check-vault.mjs
import { loadVault, NOTE_PAGE_FILE, VAULT } from './vault.mjs';
import fs from 'node:fs';
import path from 'node:path';

const v = loadVault();
console.log('notes', v.notes.length, 'topics', v.topics.length, 'tags', v.tags.size, 'links (27 + map)', v.totalLinks, 'backlinks', v.backlinks.length);
for (const t of v.topics) console.log('  topic', t.name, t.id, t.notes.length, '|', t.heading, '|', t.notes.map(n => n.file).join(' ; '));
const sorted = [...v.tags.values()].sort((a, b) => b.count - a.count);
console.log('top tags', sorted.slice(0, 18).map(t => `${t.name}:${t.count}`).join('  '));
console.log('count-2 tags', sorted.filter(t => t.count === 2).map(t => t.name).join('  '));
console.log('map tags', v.map.tags.join(','));
console.log('ids unique', new Set(v.notes.map(n => n.id)).size === v.notes.length, 'tag ids unique', new Set(v.tags.values().map(t => t.id)).size === v.tags.size);
const dupTags = [...v.tags.values()].filter((t, i, a) => a.findIndex(x => x.id === t.id) !== i);
console.log('tag id collisions', dupTags.map(t => t.name));
console.log('unresolved links', v.links.filter(l => !l.resolved).map(l => l.from.file + ' -> ' + l.file));
console.log('backlinks to the note page', v.backlinks.map(b => `${b.count} ${b.note.file}`).join(' | '));
console.log('summary of the note page:', v.note.summary);
console.log('body text starts:', JSON.stringify(v.note.text.slice(0, 160)));
console.log('text sizes', v.notes.reduce((s, n) => s + n.text.length, 0), 'chars');
console.log('PendSV matches', v.notes.filter(n => (n.title + n.text + n.tags.join(' ')).toLowerCase().includes('pendsv')).map(n => n.file));
// every character of every .md in the vault
const chars = new Set();
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.md') ? [path.join(d, e.name)] : []);
const mds = walk(VAULT);
for (const f of mds) for (const ch of fs.readFileSync(f, 'utf8')) chars.add(ch.codePointAt(0));
const han = [...chars].filter(c => c >= 0x4e00 && c < 0xa000).length;
console.log('md files', mds.length, 'distinct chars', chars.size, 'Han', han);
