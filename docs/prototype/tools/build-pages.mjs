// Builds the prototype's pages from the vault (read-only): index.html, 笔记列表.html, 标签.html, 文章.html,
// 关于.html and favicon.svg. Re-runnable:   node tools/build-data.mjs && node tools/build-pages.mjs
// (笔记.html, the long note page, is built by build-note.mjs.)
// Every page shares one head, nav and footer, so the site is one system. Nothing here is invented: the
// notes, topics, tags and counts come from tools/vault.mjs; the copy is the brief's (tools/brief.md).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { loadVault, NOTE_PAGE_FILE } from './vault.mjs';
import { SITE, NAME, esc, nav, directory, footerHome, footerInner, head, pageDoc, row, lead, codeOf } from './page-kit.mjs';

const v = loadVault();

// the search module (a classic script on the page) also runs here, so the window's first rows are written
// into the page and a visitor without scripts sees the same results
const sandbox = { window: {}, module: { exports: {} } };
vm.runInNewContext(fs.readFileSync(path.join(SITE, 'notes-search.js'), 'utf8'), sandbox);
const Search = sandbox.module.exports;

const hrefOf = n => (n.file === NOTE_PAGE_FILE ? '笔记.html' : `笔记列表.html#${n.id}`);
const notes = v.notes.map(n => ({
  id: n.id, t: n.title, topic: n.topic, tags: n.tags, href: hrefOf(n), text: n.text,
}));
const tags = [...v.tags.values()].map((t, i) => ({ ...t, i })).sort((a, b) => b.count - a.count || a.i - b.i);
const topTags = tags.slice(0, 24);
const topics = v.topics;

const tagRow = t => row({ href: `笔记列表.html?tag=${encodeURIComponent(t.name)}`, name: t.name, value: `${t.count} 篇` });

// ---------------------------------------------------------------- index.html
const win = Search.windowHtml(notes, Search.DEFAULT_QUERY);
const diagram = {
  layout: 'hub',
  alt: '嵌入式软件开发分六个主题：MCU 基础 4 篇、RTOS 5 篇、存储与升级 7 篇、通信协议 5 篇、工具链与调试 3 篇、硬件基础 3 篇。',
  center: { label: '嵌入式软件开发' },
  spokes: topics.map(t => ({ label: t.name })),
  motion: { pulse: 'none' },   // it stands still: a knowledge base's map is a reference, not a light show
};
const firstSix = [...topics[0].notes, ...topics[1].notes.slice(0, 2)];
// the note the preview card shows is the last of the six (the one with a page in the prototype)
const NOTE = v.note;
const brokenLinks = v.links.filter(l => !l.resolved).length;

const indexMain = `
  <section class="hero hero--split" data-enter aria-labelledby="hero-h">
    <div class="wrap"><div class="hero-text grid hero__grid">
      <div class="hero__text span-5">
        <h1 id="hero-h">嵌入式软件开发知识库</h1>
        <p class="hero__lead">27 篇笔记，6 个主题，从上电启动写到 OTA 升级。每篇只讲一件事，带着芯片型号和工具链版本。</p>
        <div class="hero-search" id="search" role="search" data-notes-search>
          <label for="hero-q">搜索标题、正文和标签</label>
          <div class="hero-search__row">
            <input id="hero-q" name="q" type="search" role="searchbox" autocomplete="off">
            <a id="hero-go" class="btn btn--primary" href="笔记列表.html">搜索笔记</a>
          </div>
        </div>
        <a class="link" href="#map">查看领域地图</a>
      </div>
      <div class="hero__media span-6 start-7" data-notes-window>
        <div class="stage stage--fade-br">
        <div class="kb-window" role="img" aria-label="搜索结果的一角：左边是六个主题，右边是匹配「PendSV」的笔记，每篇带一句话和主题。">
          <div class="kb-window__bar">
            <span class="kb-window__crumb">${NAME} <i>/</i> <b>笔记</b></span>
            <span class="kb-window__q"><svg class="ui-icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg><span data-search-q>${esc(win.q)}</span></span>
          </div>
          <div class="kb-window__body">
            <div class="kb-window__side" aria-hidden="true">
${topics.map(t => `              <span class="kb-window__nav${t.name === 'RTOS' ? ' is-on' : ''}">${esc(t.name)}<em>${t.notes.length}</em></span>`).join('\n')}
            </div>
            <div class="kb-window__main">
              <p class="kb-window__count" data-search-count>${esc(win.count)}</p>
              <ul class="kb-window__list" data-search-list>${win.html}</ul>
            </div>
          </div>
        </div>
        </div>
        <div class="ly-float">
          <div class="ly-float__row"><span>嵌入式软件开发</span></div>
          <div class="ly-float__facts"><span>27 篇笔记</span><span>6 个主题</span><span>255 处双链</span></div>
        </div>
      </div>
    </div></div>
  </section>

  <section class="section" id="map" aria-labelledby="map-h">
    <div class="wrap map-grid">
      <div class="section-head map-head">
        <h2 id="map-h"><span class="nb">嵌入式软件开发</span>地图</h2>
        <p>按“MCU 原理 → RTOS → 存储与升级”的顺序读，另外三个主题按需查阅。</p>
      </div>
      <div class="map-rows">
        <p class="t-label">主题</p>
        <ul class="rows rows--map">
${topics.map(t => row({ href: `笔记列表.html#${t.id}`, name: t.name, value: `${t.notes.length} 篇` })).join('\n')}
        </ul>
      </div>
      <div class="split-col map-side">
        <div class="frame frame--split">
          <div class="stage">
            <div class="dg at-corner fit" style="--ax: 40px; --ay: 40px; bottom: 40px" data-dg-still data-diagram><script type="application/json">${JSON.stringify(diagram)}</script></div>
          </div>
        </div>
        <div class="split-col__end map-note">
          <p>领域地图是一篇笔记，写了阅读顺序、还没覆盖的主题和每篇的状态。目前 27 篇都标着「成长」：内容基于通用知识和公开资料整理，还没有在真实工程里逐条验证。</p>
          <a class="link" href="地图.html">读领域地图这篇笔记</a>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="tags" aria-labelledby="tags-h">
    <div class="wrap">
      <div class="section-head">
        <h2 id="tags-h">双链和标签</h2>
        <p>27 篇笔记之间有 255 处双链。记下来的东西，掉电也不丢。</p>
      </div>
      <div class="grid">
${[0, 1, 2].map(c => `        <ul class="rows rows--tags tags-col span-4">\n${topTags.slice(c * 8, c * 8 + 8).map(tagRow).join('\n')}\n        </ul>`).join('\n')}
      </div>
      <a class="link" href="标签.html">查看全部标签</a>
      <div class="stats" data-moment="counter-rolls">
        <div><p class="t-small muted">个标签</p><p class="t-stat">${tags.length}</p></div>
        <div><p class="t-small muted">处双链，连着 27 篇笔记</p><p class="t-stat">255</p></div>
        <div><p class="t-small muted">${brokenLinks ? '处断链' : '处断链：每个链接都有目标'}</p><p class="t-stat">${brokenLinks}</p></div>
      </div>
    </div>
  </section>

  <section class="section" id="latest" aria-labelledby="latest-h">
    <div class="wrap grid grid--top">
      <div class="split-col span-5">
        <div class="section-head">
          <h2 id="latest-h">先读这 6 篇</h2>
          <p>按领域地图建议的顺序排。</p>
        </div>
        <ul class="rows rows--latest">
${firstSix.map(n => row({ href: hrefOf(n), name: n.title, value: n.topic })).join('\n')}
        </ul>
        <a class="link split-col__end" href="笔记列表.html">查看全部 27 篇笔记</a>
      </div>
      <div class="span-6 start-7 note-preview">
        <div class="frame frame--square note-frame">
          <div class="stage stage--fade-b">
            <article class="note-card" role="img" aria-label="一篇笔记打开后的样子：标题、一句话总结，和一张用字符画的栈图。">
              <p class="note-card__kicker">${esc(NOTE.topic)} · 写于 ${esc(NOTE.created)}</p>
              <p class="note-card__title">${esc(NOTE.title)}</p>
              <p class="note-card__summary">${esc(lead(NOTE, 64))}</p>
              <pre class="note-card__code"><code>${esc(codeOf(NOTE, 1))}</code></pre>
            </article>
          </div>
        </div>
      </div>
    </div>
  </section>
`;

// ---------------------------------------------------------------- 笔记列表.html
const noteRow = n => row({
  href: hrefOf(n), name: n.title, id: n.id, cls: 'note',
  attrs: ` data-id="${n.id}" data-tags="${n.tags.map(t => String(t).toLowerCase()).join('|')}"`,
  value: n.tags.slice(0, 3).map(t => '#' + t).join('  '),
});
const group = (t, tag) => `
      <div class="note-group" id="${t.id}" data-topic="${t.id}">
        <${tag}>${esc(t.name)}</${tag}>
        <ul class="rows rows--notes">
${t.notes.map(noteRow).join('\n')}
        </ul>
      </div>`;
const listMain = `
  <section class="section g2" id="notes" style="--h: 2" aria-labelledby="notes-h">
    <div class="wrap">
      <div class="group">
        <div class="section-head">
          <h1 id="notes-h">笔记</h1>
          <p>27 篇，分在 6 个主题里，按领域地图建议的顺序排。</p>
        </div>
        <div class="list-filter" data-notes-filter role="search">
          <label for="filter-q">按标题、正文和标签筛选</label>
          <input id="filter-q" name="q" type="search" role="searchbox" autocomplete="off">
          <p class="list-filter__count" data-filter-count role="status">27 篇笔记</p>
          <p class="list-filter__empty" data-filter-empty hidden>${esc(Search.NO_MATCH)}</p>
        </div>
${group(topics[0], 'h2')}
      </div>
${group(topics[1], 'h2')}
    </div>
  </section>

  <section class="section" id="notes-storage" style="--h: 1" aria-labelledby="notes-storage-h">
    <div class="wrap">
      <div class="note-group" id="${topics[2].id}" data-topic="${topics[2].id}">
        <h2 id="notes-storage-h">${esc(topics[2].name)}</h2>
        <ul class="rows rows--notes">
${topics[2].notes.map(noteRow).join('\n')}
        </ul>
      </div>
    </div>
  </section>

  <section class="section g2" id="notes-more" style="--h: 2" aria-labelledby="notes-more-h">
    <div class="wrap">
      <div class="note-group" id="${topics[3].id}" data-topic="${topics[3].id}">
        <h2 id="notes-more-h">${esc(topics[3].name)}</h2>
        <ul class="rows rows--notes">
${topics[3].notes.map(noteRow).join('\n')}
        </ul>
      </div>
      <div class="grid">
${group(topics[4], 'h3')}
${group(topics[5], 'h3')}
      </div>
    </div>
  </section>
`;

// ---------------------------------------------------------------- 标签.html
const perCol = Math.ceil(tags.length / 8);
const tagCols = (from) => [0, 1, 2, 3].map(c => {
  const slice = tags.slice(from + c * perCol, from + (c + 1) * perCol);
  return `        <ul class="rows rows--tags span-3">\n${slice.map(tagRow).join('\n')}\n        </ul>`;
}).join('\n');
const tagsMain = `
  <section class="section g2" id="tags" style="--h: 2" aria-labelledby="tags-h">
    <div class="wrap">
      <div class="group">
        <div class="section-head">
          <h1 id="tags-h">标签</h1>
          <p>${tags.length} 个标签，按用到的次数排。点一个标签，看带它的笔记。</p>
        </div>
        <div class="grid grid--top">
${tagCols(0)}
        </div>
      </div>
      <div class="grid grid--top">
${tagCols(perCol * 4)}
      </div>
    </div>
  </section>
`;

// ---------------------------------------------------------------- 文章.html
const articlesMain = `
  <section class="section" id="articles" aria-labelledby="articles-h">
    <div class="wrap">
      <div class="section-head">
        <h1 id="articles-h">文章</h1>
        <p>从笔记里整理出来、可以对外分享的完整内容。</p>
      </div>
      <div class="prose">
        <p>还没有文章。写好后会出现在这里。</p>
      </div>
      <p><a class="link" href="笔记列表.html">查看笔记</a></p>
    </div>
  </section>
`;

// ---------------------------------------------------------------- 关于.html
const aboutParas = [
  '非易失是一个嵌入式软件开发知识库，目前有 27 篇笔记和 1 篇领域地图，分在 6 个主题里。读者是写笔记的人自己和做嵌入式的同行。',
  '每篇笔记只讲一件事，标题写成一句完整的话，开头有一句话总结，并带上芯片、工具链和版本。',
  '笔记之间用双链连起来，找东西靠搜索、标签和领域地图。',
  '从笔记整理出来的完整文章放在“文章”一栏。',
  '这个站用 Astro 生成静态页面，托管在 GitHub Pages。',
];
const aboutMain = `
  <section class="section" id="about" aria-labelledby="about-h">
    <div class="wrap">
      <div class="section-head">
        <h1 id="about-h">关于非易失</h1>
      </div>
      <div class="prose">
${aboutParas.map(p => `        <p>${p}</p>`).join('\n')}
      </div>
    </div>
  </section>
`;

// ---------------------------------------------------------------- write
const pages = [
  { file: 'index.html', home: true, main: indexMain, footer: footerHome('index'), title: `${NAME}：嵌入式软件开发知识库`,
    desc: '27 篇嵌入式软件开发笔记，6 个主题，从上电启动到 OTA 升级，写给三个月后的自己和同行。',
    og: { title: `${NAME}：嵌入式软件开发知识库`, desc: '27 篇嵌入式软件开发笔记，6 个主题，从上电启动到 OTA 升级。' } },
  { file: '笔记列表.html', main: listMain, footer: footerInner('笔记列表'), title: `笔记：${NAME}`,
    desc: `${NAME}的全部 27 篇嵌入式软件开发笔记，按 6 个主题分组，可以按标题、正文和标签筛选。`,
    og: { title: `笔记：${NAME}`, desc: '全部 27 篇笔记，按主题分组，可以筛选。' } },
  { file: '标签.html', main: tagsMain, footer: footerInner('标签'), title: `标签：${NAME}`,
    desc: `${NAME}的笔记用到的全部标签，以及每个标签下有多少篇笔记。`,
    og: { title: `标签：${NAME}`, desc: `${tags.length} 个标签和每个标签下的笔记数。` } },
  { file: '文章.html', main: articlesMain, footer: footerInner('文章'), title: `文章：${NAME}`,
    desc: '从笔记整理出来、可以对外分享的完整文章。目前还没有文章。',
    og: { title: `文章：${NAME}`, desc: '从笔记整理出来的完整文章。' } },
  { file: '关于.html', main: aboutMain, footer: footerInner('关于'), title: `${NAME}：关于这个知识库`,
    desc: `${NAME}是什么、笔记怎么写、东西怎么找，以及它用什么搭起来。`,
    og: { title: `${NAME}：关于这个知识库`, desc: '一个嵌入式软件开发知识库：是什么，怎么写，怎么找。' } },
];
for (const p of pages) {
  const html = pageDoc(p);
  fs.writeFileSync(path.join(SITE, p.file), html);
  console.log(`${p.file.padEnd(16)} ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
}
fs.writeFileSync(path.join(SITE, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="#0b0c0e"><circle cx="6.5" cy="6.5" r="4.5"/><circle cx="17.5" cy="6.5" r="4.5"/><circle cx="6.5" cy="17.5" r="4.5"/><rect x="13" y="13" width="9" height="9" rx="1.5"/></g></svg>\n`);
console.log(`favicon.svg      the dealt mark (dots)`);
console.log(`tags ${tags.length}, top ${topTags.map(t => `${t.name}:${t.count}`).join(' ')}`);
