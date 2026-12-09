// The parts every page of the prototype shares: the head (fonts, the kit's stylesheets, the palette),
// the nav, the footer and the row a list is made of. build-pages.mjs and build-note.mjs both import them,
// so the home page, the lists and the note pages are one system.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const NAME = '非易失';
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// the share image, once one exists (share-<page>.jpg beside the page)
export const shareImg = file => {
  const name = `share-${file.replace(/\.html$/, '')}.jpg`;
  return fs.existsSync(path.join(SITE, name)) ? `<meta property="og:image" content="${name}">\n` : '';
};

export const ARROW = '<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/><path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg>';
const PAGES = [['笔记列表', '笔记'], ['文章', '文章'], ['标签', '标签'], ['关于', '关于']];   // [page, word in the bar]

export const nav = page => `
<header class="nav nav--centre">
  <div class="wrap nav__bar">
    <a class="skip-link" href="#top">跳到正文</a>
    <a class="nav__logo" href="${page === 'index' ? '#top' : 'index.html'}"><span class="mark" data-mark="dots" aria-hidden="true"></span>${NAME}</a>
    <nav class="nav__links" aria-label="主导航">
${PAGES.map(([p, word]) => `      <div class="nav__item"><a class="nav__link" href="${p}.html"${p === page ? ' aria-current="page"' : ''}>${word}</a></div>`).join('\n')}
    </nav>
    <div class="nav__actions"><a class="btn btn--primary" href="${page === 'index' ? '#search' : 'index.html#search'}">搜索笔记</a></div>
    <button class="nav__toggle" type="button" aria-expanded="false" aria-label="打开菜单"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
  </div>
</header>`;

export const directory = page => `
      <div class="grid">
        <div class="span-6 stack-4">
          <a class="nav__logo" href="${page === 'index' ? '#top' : 'index.html'}"><span class="mark" data-mark="dots" aria-hidden="true"></span>${NAME}</a>
          <p class="footer__lede">27 篇嵌入式笔记，6 个主题。</p>
        </div>
        <div class="span-3 footer__col"><h3>笔记</h3><ul>
          <li><a href="${page === 'index' ? '#map' : 'index.html#map'}">领域地图</a></li>
          <li><a href="${page === 'index' ? '#latest' : 'index.html#latest'}">先读这 6 篇</a></li>
          <li><a href="笔记列表.html">全部笔记</a></li></ul></div>
        <div class="span-3 footer__col"><h3>浏览</h3><ul>
          <li><a href="标签.html">标签</a></li><li><a href="文章.html">文章</a></li><li><a href="关于.html">关于</a></li></ul></div>
      </div>
      <div class="footer__legal"><span>© 2026 ${NAME}</span></div>`;

export const footerHome = page => `
<footer class="footer closing footer--dark ground-inverse" id="contact" aria-labelledby="close-h">
  <div class="wrap">
    <div class="closing__cta close--word">
      <div class="section-head--split">
        <div><h2 id="close-h">记住一个词，就能找到那篇笔记</h2><p class="t-lead">标题、正文和标签一起搜，中文和英文标识符都行。</p></div>
        <a class="btn btn--primary" href="#search">搜索笔记${ARROW}</a>
      </div>
      <p class="close__word" aria-hidden="true">${NAME}</p>
    </div>
    <div class="closing__links">${directory(page)}
    </div>
  </div>
</footer>`;

export const footerInner = page => `
<footer class="footer closing footer--dark ground-inverse closing--inner" aria-label="页脚">
  <div class="wrap">
    <div class="closing__links">${directory(page)}
    </div>
  </div>
</footer>`;

export const head = ({ title, desc, og, home, file }) => `<!doctype html>
<html lang="zh-CN" data-type="software" data-radius="sharp" data-ground="sand" data-buttons="pill" data-motion data-zcode-design>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${desc}">
<meta property="og:type" content="website">
<meta property="og:title" content="${og.title}">
<meta property="og:description" content="${og.desc}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#eef0f3">
<meta name="site-kind" content="software">
<meta name="page-type" content="software">
<link rel="stylesheet" href="assets/fonts/fonts.css">
<link rel="stylesheet" href="assets/system.css">
<link rel="stylesheet" href="assets/ui/cards.css">
<link rel="stylesheet" href="assets/motion/motion.css">
<link rel="stylesheet" href="assets/backgrounds/backgrounds.css">
<link rel="stylesheet" href="assets/layout/layout.css">
<link rel="stylesheet" href="assets/icons/icon.css">
<style>
:root {
  --p-bg: #eef0f3; --p-surface: #e2e5ea; --p-ink: #0b0c0e; --p-muted: #5d6470;
  --p-accent: #1f2de6; --p-accent-ink: #ffffff; --p-action: #1f2de6; --p-action-ink: #ffffff;
  --p-inv-bg: #0b0c0e; --p-inv-surface: #17181a; --p-inv-ink: #eef0f3; --p-inv-muted: #8e8f92;
  --p-inv-accent: #eef0f3; --p-inv-accent-ink: #0b0c0e; --p-inv-action: #eef0f3; --p-inv-action-ink: #0b0c0e;
  --font-display: "LXGW WenKai Screen", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif;
  --font-text: "LXGW WenKai Screen", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif;
  --font-mono: "Maple Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, "Microsoft YaHei", monospace;
  --display-weight: 400;
  --display-tracking: -0.01em;
  --display-tracking-xl: -0.01em;
  --ly-scale: 0.98;
}
</style>
<link rel="stylesheet" href="assets/ui/base.css">
<link rel="stylesheet" href="site.css">
${home ? `<link rel="stylesheet" href="assets/diagrams/diagram.css">
<link rel="stylesheet" href="assets/moments/counter-rolls/moment.css">
` : ''}<script>document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700)</script>
<script src="assets/backgrounds/backgrounds.js"></script>
${home ? `<script>document.documentElement.classList.add('mo-js');setTimeout(()=>document.documentElement.classList.add('mo-safe'),2500)</script>
<link rel="modulepreload" href="assets/moments/moments.js">
<link rel="modulepreload" href="assets/moments/lib.js">
<link rel="modulepreload" href="assets/moments/counter-rolls/moment.js">
` : ''}${shareImg(file)}</head>`;

const DEAL = `type: software
     deal: hero split · nav nav-centre (nav-mega was drawn and re-dealt: no photograph for its card) · close close-word ·
           footer footer-dark · rhythm surface-pairs · buttons pill · mark dots · grounds paper + topglow · moment counter-rolls (#tags)
           (the dealt moment marquee-row was built first and replaced: its running words were cut at the rail in every still)
     fonts: the owner chose them, in place of the dealt pairing: LXGW WenKai Screen for Chinese, Maple Mono for code (self-hosted subsets)
     The home page is a stack of screens (layout-v4.md): the hero alone on the first, every other section and the footer one screen.
     The note pages are reading pages: one column of prose and a table of contents, not a stack of screens.`;

export const pageDoc = ({ file, title, desc, og, home, main, footer, scripts = 'search' }) => {
  const body = `<body class="bg-paper${home ? ' bg-topglow' : ''}">
<!-- ${DEAL} -->
${nav(file.replace(/\.html$/, ''))}
<main id="top">
${main}
</main>
${footer}
<script type="module" src="assets/system.js"></script>
<script type="module" src="assets/motion/motion.js"></script>
<script type="module" src="assets/layout/layout.js"></script>
${home ? `<script type="module" src="assets/diagrams/mount.js"></script>
<script type="module" src="assets/moments/moments.js"></script>
` : ''}${scripts === 'search' ? `<script src="notes-data.js"></script>
<script src="notes-search.js"></script>
` : ''}</body>
</html>
`;
  return head({ title, desc, og, home, file }) + body;
};

export const row = ({ href, name, value, id, cls = '', attrs = '', small = '' }) =>
  `<li${id ? ` id="${id}"` : ''}${cls ? ` class="${cls}"` : ''}${attrs}><a class="rows__name" href="${href}">${esc(name)}${small ? `<small>${esc(small)}</small>` : ''}</a><span class="rows__value">${esc(value)}</span></li>`;

// a note's summary (its summary callout) up to max characters, ended at a sentence or clause mark
export function lead(n, max) {
  const s = String(n.summary || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = Math.max(...['。', '，', '、', '：', '；'].map(mark => s.lastIndexOf(mark, max)));
  return s.slice(0, cut).replace(/[，、：；。]+$/, '') + '…';
}

// the n-th fenced code block of a note's Markdown, as written
export function codeOf(n, index) {
  const re = /```[^\n]*\n([\s\S]*?)```/g;
  let m, k = -1;
  while ((m = re.exec(n.raw))) if (++k === index) return m[1].replace(/\n$/, '');
  return '';
}
