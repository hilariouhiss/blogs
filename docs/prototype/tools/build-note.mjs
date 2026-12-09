// Builds the prototype's two reading pages from the vault (read-only): 笔记.html (the PendSV note) and
// 地图.html (the map note). They share the head, nav and footer of the other pages (tools/page-kit.mjs)
// and the vault's own Markdown: the summary callout, the tables, the code blocks (Maple Mono, highlighted
// for C and assembly) and the wiki-links, each pointing at where its note lives on the prototype.
//
//   node tools/build-note.mjs          (after node tools/build-pages.mjs, for the pages' shared files)
import fs from 'node:fs';
import path from 'node:path';
import { codeToHtml } from 'shiki';
import { loadVault, makeMarkdown, slug } from './vault.mjs';
import { SITE, NAME, esc, directory, footerInner, pageDoc, row, lead } from './page-kit.mjs';

const v = loadVault();
const MD = makeMarkdown();
const notesByFile = new Map(v.notes.map(n => [n.file, n]));

// where a wiki-link goes on this prototype: the map note and the note page have a page of their own,
// every other note is a row on the notes list
const hrefOfFile = file => {
  if (file === v.map.file) return '地图.html';
  const n = notesByFile.get(file);
  if (!n) return '';
  return n.file === v.note.file ? '笔记.html' : `笔记列表.html#${n.id}`;
};
for (const note of [...v.notes, v.map]) {
  for (const t of note.tokens) {
    if (t.type !== 'inline' || !t.children) continue;
    for (const c of t.children) if (c.type === 'wikilink') c.meta = { href: hrefOfFile(c.target.replace(/\.md$/, '').split('/').pop()) };
  }
}

// the headings of a token list, given their ids (the same rule as vault.mjs, kept here so the renderer
// sets them without a second walk)
function headings(tokens) {
  const out = [], used = new Map();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'heading_open' || !/^h[23]$/.test(t.tag)) continue;
    const inline = tokens[i + 1];
    const text = (inline?.children || []).map(c => (c.type === 'text' || c.type === 'code_inline') ? c.content
      : c.type === 'wikilink' ? (c.alias || c.target) : ' ').join('').replace(/\s+/g, ' ').trim();
    let id = slug(text) || 'h';
    const n = used.get(id) || 0;
    used.set(id, n + 1);
    if (n) id += '-' + (n + 1);
    t.attrSet('id', id);
    out.push({ level: Number(t.tag[1]), text, id });
  }
  return out;
}

// ---------------------------------------------------------------- the Markdown renderer
// code: C, assembly and shell through shiki; a fence with no language is one of the vault's
// character-drawn diagrams, which must keep every character on its cell (no wrapping, tight lines)
const LANGS = { c: 'c', asm: 'asm', bash: 'bash' };
const THEME = 'github-light';
// The kit's demo guard (assets/system.js) outlines any "[bracketed]" run left in visible text, because on a
// template such a run is an unfilled placeholder. In a note's code a [ is an array subscript, real content:
// each one is written in its own span, so the guard reads no bracketed run. The text reads the same (the
// spans add no characters), and selecting the code copies the same characters as before.
const guardSafe = html => html.split(/(<[^>]*>)/).map(seg => (seg.startsWith('<') ? seg : seg.replace(/\[/g, '<span class="br">[</span>'))).join('');

async function fenceHtml(t) {
  const lang = LANGS[(t.info || '').trim()];
  if (!lang) return guardSafe(`<pre class="code code--diagram"><code>${esc(t.content)}</code></pre>`);
  const html = await codeToHtml(t.content, { lang, theme: THEME });
  return guardSafe(`<div class="code code--${esc(lang)}">${html}</div>`);
}

async function render(note, { dropIntro = false } = {}) {
  let tokens = note.bodyTokens;
  // the map note opens with a quote to its author ("写完一篇后勾选…"): the site says the same in its own
  // words above the body, so the quote is left off the page
  if (dropIntro && tokens[0] && tokens[0].type === 'blockquote_open') {
    let depth = 0, close = -1;
    for (let k = 0; k < tokens.length; k++) {
      if (tokens[k].type === 'blockquote_open') depth++;
      else if (tokens[k].type === 'blockquote_close' && --depth === 0) { close = k; break; }
    }
    if (close > 0) tokens = tokens.slice(close + 1);
  }
  const toc = headings(tokens);
  const fences = new Map();
  for (const t of tokens) if (t.type === 'fence') fences.set(t, await fenceHtml(t));
  // the map note's "## topic" sections list their notes as "- [x] [[note]]": the box is the vault's own
  // reading state (every note there is checked), so the list shows the links, not the box
  for (const t of tokens) {
    if (t.type !== 'inline' || !t.children || !t.children.length) continue;
    const c = t.children[0];
    if (c.type === 'text' && /^\[[ xX]\]\s+/.test(c.content)) c.content = c.content.replace(/^\[[ xX]\]\s+/, '');
  }
  MD.renderer.rules.fence = (tk, idx) => fences.get(tk[idx]) || '';
  MD.renderer.rules.blockquote_open = (tk, idx, o, e, self) => (tk[idx].meta?.callout
    ? `<aside class="callout callout--${esc(tk[idx].meta.callout)}"><p class="callout__title">${esc(calloutName(tk[idx].meta.callout, tk[idx].meta.calloutTitle))}</p>`
    : self.renderToken(tk, idx, o));
  MD.renderer.rules.blockquote_close = (tk, idx, o, e, self) => (tk[idx].meta?.callout ? '</aside>\n' : self.renderToken(tk, idx, o));
  return { html: MD.renderer.render(tokens, MD.options, {}), toc };
}
const CALLOUTS = { summary: '一句话', note: '说明', tip: '提示', info: '说明', warning: '注意', caution: '小心', important: '重要', danger: '危险', question: '问题', quote: '引用', example: '例子', todo: '待办' };
const calloutName = (type, title) => title || CALLOUTS[type] || type;

// ---------------------------------------------------------------- the reading page's parts
const chars = s => String(s || '').replace(/\s/g, '').length;
const nf = n => n.toLocaleString('en-US');

const tocHtml = toc => `
      <aside class="note-toc" aria-labelledby="toc-h">
        <p class="t-label" id="toc-h">本页目录</p>
        <ol class="note-toc__list">
${toc.map(h => `          <li class="note-toc__item note-toc__item--h${h.level}"><a href="#${h.id}">${esc(h.text)}</a></li>`).join('\n')}
        </ol>
      </aside>`;

const tagList = tags => `<ul class="note-tags" aria-label="标签">${tags.map(t => `<li><a href="笔记列表.html?tag=${encodeURIComponent(t)}">#${esc(t)}</a></li>`).join('')}</ul>`;

const metaLine = (note, extra) => `<p class="note-meta">${[
  ['主题', note.topic], ['写于', note.created], ['状态', note.status], ['正文', extra],
].filter(([, v]) => v).map(([k, v]) => `<span><span class="note-meta__k">${k}</span>${esc(v)}</span>`).join('\n          ')}
        </p>`;

// ---------------------------------------------------------------- 笔记.html
const notePage = await (async () => {
  const n = v.note;
  const { html, toc } = await render(n);
  const backlinks = v.backlinks;
  const total = backlinks.reduce((a, b) => a + b.count, 0);
  const main = `
  <article class="note">
    <header class="note-head">
      <div class="wrap">
        <p class="note-crumb"><a href="笔记列表.html">笔记</a><span aria-hidden="true">/</span><a href="笔记列表.html#${n.topicId}">${esc(n.topic)}</a></p>
        <h1>${esc(n.title)}</h1>
        ${metaLine(n, `${nf(chars(n.text))} 字`)}
        <blockquote class="callout callout--summary">
          <p class="callout__title">一句话</p>
          <p>${esc(n.summary)}</p>
        </blockquote>
        ${tagList(n.tags)}
      </div>
    </header>
    <div class="wrap note-body">
${tocHtml(toc)}
      <div class="prose note-prose">
${html}
      </div>
    </div>
    <section class="wrap note-backlinks" aria-labelledby="backlinks-h">
      <div class="section-head">
        <h2 id="backlinks-h">引用这篇的笔记</h2>
        <p>${total} 处链接来自 ${backlinks.length} 篇笔记。改这篇的时候，顺着它们看一遍。</p>
      </div>
      <ul class="rows rows--backlinks">
${backlinks.map(b => row({ href: hrefOfFile(b.note.file), name: b.note.title, value: `${b.count} 处` })).join('\n')}
      </ul>
    </section>
  </article>
`;
  return pageDoc({
    file: '笔记.html', main, footer: footerInner('笔记列表'), scripts: 'none',
    title: `${n.title}｜${NAME}`, desc: lead(n, 120),
    og: { title: n.title, desc: lead(n, 80) },
  });
})();

// ---------------------------------------------------------------- 地图.html
const mapPage = await (async () => {
  const m = v.map;
  const { html, toc } = await render(m, { dropIntro: true });
  const main = `
  <article class="note note--map">
    <header class="note-head">
      <div class="wrap">
        <p class="note-crumb"><a href="笔记列表.html">笔记</a><span aria-hidden="true">/</span><span>领域地图</span></p>
        <h1>${esc(m.title)}</h1>
        ${metaLine(m, `${nf(chars(m.text))} 字`)}
        <p class="note-lead">按主题列着 27 篇笔记，写了阅读顺序、还没覆盖的主题和每篇的状态。</p>
        ${tagList(m.tags)}
      </div>
    </header>
    <div class="wrap note-body">
${tocHtml(toc)}
      <div class="prose note-prose">
${html}
      </div>
    </div>
  </article>
`;
  return pageDoc({
    file: '地图.html', main, footer: footerInner('笔记列表'), scripts: 'none',
    title: `${m.title}｜${NAME}`, desc: '嵌入式软件开发地图：按主题排列的 27 篇笔记，阅读顺序、还没覆盖的主题和每篇的状态。',
    og: { title: m.title, desc: '按主题排列的 27 篇笔记，写了阅读顺序和每篇的状态。' },
  });
})();

const DIR = SITE;
for (const [file, html] of [['笔记.html', notePage], ['地图.html', mapPage]]) {
  fs.writeFileSync(path.join(DIR, file), html);
  console.log(`${file.padEnd(12)} ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
}
console.log(`note: ${v.note.title} (${chars(v.note.text)} chars), backlinks ${v.backlinks.length} notes / ${v.backlinks.reduce((a, b) => a + b.count, 0)} links`);
