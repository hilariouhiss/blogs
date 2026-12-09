// The vault reader for the 非易失 prototype. Read-only on E:\Knowledge base.
//
//   import { loadVault, slug, makeMarkdown } from './vault.mjs';
//   const vault = loadVault();
//
// What it holds: the 27 notes of the six topic folders, in the order the map note lists them; the map
// note itself (type: moc); every tag with its real count; every wiki-link, resolved the way the design
// spec says (by file name, never by the level-1 heading); and, per note, the markdown tokens the pages
// are built from. Nothing here writes into the vault.
import fs from 'node:fs';
import path from 'node:path';
import MarkdownIt from 'markdown-it';

export const VAULT = 'E:/Knowledge base';
export const DOMAIN_DIR = path.join(VAULT, '嵌入式软件开发');
export const MAP_FILE = '嵌入式软件开发地图';
// the one note page the prototype builds (brief, section 7)
export const NOTE_PAGE_FILE = 'FreeRTOS 任务切换：PendSV 与现场出入栈';

const read = file => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory()
  ? walk(path.join(dir, e.name)) : e.name.endsWith('.md') ? [path.join(dir, e.name)] : []);

// The design spec's rule for the URL id: drop the path and ".md", lowercase the Latin letters, keep
// Han characters, Latin letters and digits, turn every other character into "-".
//   "FreeRTOS 任务切换：PendSV 与现场出入栈" -> "freertos-任务切换-pendsv-与现场出入栈"
export function slug(text) {
  return Array.from(String(text).toLowerCase())
    .map(ch => (/\p{Script=Han}/u.test(ch) || /[a-z0-9]/.test(ch)) ? ch : '-')
    .join('').replace(/^-+|-+$/g, '');
}

function parseFrontmatter(raw) {
  const m = raw.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!m) return { fm: {}, body: raw };
  const fm = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_][A-Za-z0-9_-]*):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    fm[kv[1]] = v;
  }
  return { fm, body: raw.slice(m[0].length) };
}

// ---------------------------------------------------------------- markdown
// markdown-it with GFM tables and one rule of the vault's own: [[笔记名]] and [[笔记名|显示文字]],
// outside code spans and code blocks (a link inside code is not a link). A wikilink renders as a link
// when its token carries meta.href (the page decides where the note lives), else as plain text.
const WIKI = /^\[\[([^\]|#\n]+?)(?:#[^\]|\n]*)?(?:\|([^\]\n]*))?\]\]/;
export function makeMarkdown() {
  const md = new MarkdownIt({ html: false, linkify: false, typographer: false }).enable('table');
  md.inline.ruler.before('link', 'wikilink', (state, silent) => {
    const start = state.pos;
    if (state.src.charCodeAt(start) !== 0x5B || state.src.charCodeAt(start + 1) !== 0x5B) return false;
    const m = WIKI.exec(state.src.slice(start, state.posMax));
    if (!m) return false;
    state.pos = start + m[0].length;
    if (!silent) {
      const token = state.push('wikilink', '', 0);
      token.target = m[1].trim();
      token.alias = m[2] ? m[2].trim() : '';
      token.markup = m[0];
    }
    return true;
  });
  md.renderer.rules.wikilink = (tokens, idx) => {
    const t = tokens[idx];
    const label = md.utils.escapeHtml(t.alias || t.target);
    return t.meta && t.meta.href
      ? `<a href="${md.utils.escapeHtml(t.meta.href)}">${label}</a>`
      : `<span class="wl-plain">${label}</span>`;
  };
  return md;
}

// Obsidian callouts: a blockquote whose first line is "> [!type] 标题". The marker leaves the text; the
// blockquote token gets meta.callout and meta.calloutTitle, and the page renders them.
function markCallouts(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'blockquote_open') continue;
    const p = tokens[i + 1], inl = tokens[i + 2];
    if (!p || p.type !== 'paragraph_open' || !inl || inl.type !== 'inline' || !inl.children || !inl.children.length) continue;
    const first = inl.children[0];
    if (first.type !== 'text') continue;
    const m = /^\[!(\w+)\][ \t]*([^\n]*)/.exec(first.content);
    if (!m) continue;
    first.content = first.content.slice(m[0].length);
    if (!first.content.trim()) inl.children.shift();
    t.meta = { ...t.meta, callout: m[1].toLowerCase(), calloutTitle: m[2].trim() };
    // the first paragraph is only the title line: the page prints the title itself
    const pClose = tokens.findIndex((x, k) => k > i + 2 && x.type === 'paragraph_close');
    const rest = inl.children.map(c => c.content || '').join('');
    if (!rest.trim()) { p.hidden = true; inl.hidden = true; if (pClose > 0) tokens[pClose].hidden = true; }
  }
  return tokens;
}

export function parseMarkdown(md, src) {
  const tokens = md.parse(src, {});
  // the inline content is cut into its children now, not at render time, so every word of the note can be
  // read (the search's text, the links, the headings) before any page is written
  for (const t of tokens) if (t.type === 'inline') { t.children = []; md.inline.parse(t.content, md, {}, t.children); }
  return markCallouts(tokens);
}

// The plain text of a note, as a reader sees it: every word of the body, code included.
export function tokensToText(tokens) {
  let out = '';
  for (const t of tokens) {
    if (t.hidden) continue;
    if (t.type === 'inline' && t.children) {
      for (const c of t.children) {
        if (c.type === 'text' || c.type === 'code_inline' || c.type === 'html_inline') out += c.content;
        else if (c.type === 'wikilink') out += c.alias || c.target;
        else if (c.type === 'softbreak' || c.type === 'hardbreak') out += '\n';
        else if (c.type === 'image') out += c.content;
      }
    } else if (t.type === 'fence' || t.type === 'code_block') out += '\n' + t.content + '\n';
    if (t.block && out && !out.endsWith('\n') && (t.type.endsWith('_open') || t.type.endsWith('_close') || t.type === 'inline')) out += '\n';
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const inlineText = inl => (inl?.children || []).map(c => c.type === 'text' || c.type === 'code_inline' ? c.content
  : c.type === 'wikilink' ? (c.alias || c.target) : c.type === 'softbreak' || c.type === 'hardbreak' ? ' ' : '').join('');

// The level-2 and level-3 headings of a token list, each with the id the page gives it.
export function headingsOf(tokens) {
  const out = [], used = new Map();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'heading_open' || !/^h[23]$/.test(t.tag)) continue;
    const text = inlineText(tokens[i + 1]).replace(/\s+/g, ' ').trim();
    let id = slug(text) || 'h';
    const n = used.get(id) || 0;
    used.set(id, n + 1);
    if (n) id += '-' + (n + 1);
    t.attrSet('id', id);
    out.push({ level: Number(t.tag[1]), text, id });
  }
  return out;
}

function readNote(p, md) {
  const raw = read(p);
  const { fm, body } = parseFrontmatter(raw);
  const tokens = parseMarkdown(md, body);
  const file = path.basename(p, '.md');
  const h1 = tokens.findIndex(t => t.type === 'heading_open' && t.tag === 'h1');
  const afterH1 = h1 >= 0 ? tokens.findIndex((t, i) => i > h1 && t.type === 'heading_close') + 1 : 0;
  const rest = tokens.slice(afterH1);
  // the summary callout: a [!summary] blockquote first under the level-1 heading
  let bodyStart = 0, summary = '';
  if (rest[0] && rest[0].type === 'blockquote_open' && rest[0].meta && rest[0].meta.callout === 'summary') {
    let depth = 0, close = -1;
    for (let k = 0; k < rest.length; k++) {
      if (rest[k].type === 'blockquote_open') depth++;
      else if (rest[k].type === 'blockquote_close' && --depth === 0) { close = k; break; }
    }
    if (close > 0) { summary = tokensToText(rest.slice(1, close)); bodyStart = close + 1; }
  }
  return {
    file, id: slug(file), raw, fm, tokens,
    title: h1 >= 0 ? inlineText(tokens[h1 + 1]).replace(/\s+/g, ' ').trim() : file,
    summary, summaryToken: bodyStart ? rest[0] : null,
    bodyTokens: rest.slice(bodyStart),
    text: tokensToText(rest),
    type: String(fm.type || ''), topic: String(fm.domain || ''), status: String(fm.status || ''),
    created: String(fm.created || ''), updated: String(fm.updated || ''), source: String(fm.source || ''),
    tags: Array.isArray(fm.tags) ? fm.tags.map(String) : (fm.tags ? [String(fm.tags)] : []),
  };
}

const targetFile = target => target.replace(/\.md$/, '').split('/').pop().split('\\').pop();

export function loadVault() {
  const md = makeMarkdown();
  const files = walk(DOMAIN_DIR).filter(f => path.basename(f, '.md') !== MAP_FILE);
  const notes = files.map(f => readNote(f, md));
  const map = readNote(path.join(DOMAIN_DIR, MAP_FILE + '.md'), md);
  const byFile = new Map(notes.map(n => [n.file, n]));

  // The map note gives the topics their order and each topic's notes theirs: one "## section" per topic,
  // one "- [x] [[笔记名]]" line per note.
  const topics = [];
  for (const line of map.raw.split('\n')) {
    const h = /^## (.+)$/.exec(line);
    if (h && !['平台与工具链假设', '还没覆盖的主题', '使用说明'].includes(h[1].trim())) topics.push({ heading: h[1].trim(), files: [] });
    const link = /^\s*[-*] \[[ xX]\] \[\[([^\]|#]+?)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/.exec(line);
    if (link && topics.length) topics[topics.length - 1].files.push(targetFile(link[1]));
  }
  const ordered = [], seen = new Set();
  for (const sec of topics) {
    sec.notes = sec.files.map(f => byFile.get(f)).filter(Boolean);
    const names = [...new Set(sec.notes.map(n => n.topic))];
    if (names.length !== 1) throw new Error(`the map section "${sec.heading}" mixes domains: ${names.join(', ')}`);
    sec.name = names[0];
    sec.id = slug(sec.name);
    for (const n of sec.notes) {
      if (seen.has(n.file)) throw new Error(`the map lists ${n.file} twice`);
      seen.add(n.file);
      n.topicId = sec.id;
    }
    ordered.push(...sec.notes);
  }
  const unlisted = notes.filter(n => !seen.has(n.file));
  if (unlisted.length) throw new Error(`notes the map does not list: ${unlisted.map(n => n.file).join(', ')}`);

  // every wiki-link in the notes the site reads, resolved by file name
  const all = [...ordered, map];
  const links = [];
  for (const from of all) {
    for (const t of from.tokens) {
      if (t.type !== 'inline' || !t.children) continue;
      for (const c of t.children) {
        if (c.type !== 'wikilink') continue;
        const file = targetFile(c.target);
        const to = byFile.get(file) || (file === map.file ? map : null);
        links.push({ from, to, file, alias: c.alias, markup: c.markup, resolved: !!to });
        // where the link goes on this prototype: the map has its section on the home page, a note has its
        // row in the list, a target that is no note stays plain text
        c.meta = { href: to ? (to === map ? 'index.html#map' : `笔记列表.html#${to.id}`) : '' };
      }
    }
  }

  // every tag with its real count, over every note the site reads (the 27 and the map note)
  const tags = new Map();
  for (const n of all) for (const t of n.tags) {
    if (!tags.has(t)) tags.set(t, { name: t, id: slug(t), count: 0, notes: [] });
    const e = tags.get(t);
    e.count++;
    e.notes.push(n);
  }

  const note = ordered.find(n => n.file === NOTE_PAGE_FILE);
  if (!note) throw new Error(`the note page's note is not in the vault: ${NOTE_PAGE_FILE}`);
  // the notes whose body links to the note page's note: each once, in the map's order, the map note last
  const backlinks = [...ordered, map].map(n => ({ note: n, count: links.filter(l => l.from === n && l.to === note).length })).filter(b => b.count);

  return { notes: ordered, map, topics, tags, links, note, backlinks, totalLinks: links.length };
}
