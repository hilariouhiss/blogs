# 非易失 prototype: the build brief

The single source of truth for whoever builds this prototype. It carries every decision the owner and
the main session made, with the later changes already folded in. Read it whole before you start.

<skill> = `C:\Users\hiss\.zcode\cli\plugins\cache\taste-skill\taste-skill\2.5.1\skills\taste-skill`
Site folder = `E:\blogs\原型\`

## 0. Hard limits

- Work only inside `E:\blogs\原型\`. Do not create, modify or delete anything outside it. `E:\Knowledge base` is read-only. Never run a git command that changes anything (no add, commit, push, stash, checkout). Do not touch the other files of the `E:\blogs` project.
- Never edit the skill's own files. The kit is already copied to `E:\blogs\原型\assets\` (unmodified).
- The finish gate is ALREADY armed in `E:\blogs\原型\.taste-skill\build.json` (page `index.html`, kind `software`, category `嵌入式软件开发知识库`, primary action `搜索笔记`, 3 rounds). Do not arm it again, and do not run `start.mjs deal`, `deal.mjs` or `moments.mjs pick` in that folder: the deals in section 4 are final. `E:\blogs\原型\names.json` already exists (the coined name's search record).
- Run the skill's scripts one at a time, in the foreground (Bash timeout 600000 ms), never in the background, never with a windowed browser or a browser tool. Use `--profile .taste-skill/chrome-check`.
- Nothing on the pages may be invented: no placeholder or sample text, no fake links (`href="#"`), no kit sample text, no invented figures, reviews or people. Every word of content comes from the real material in section 2 or the copy in section 6.
- No emoji as icons or decoration. No shader effect, no WebGL, no photographs: this brief has no photographs, and the owner wants the site kept simple.
- Environment: Windows, Git Bash, Node 26, Microsoft Edge at `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`. If a kit script cannot find a browser, read how that script locates one and use its documented option or environment variable; never patch the kit.

## 0a. What already exists on disk (use it, do not redo it)

- `assets\`: the kit, unmodified.
- `assets\fonts\`: DONE. `fonts.css` and two self-hosted subsets: `lxgw-wenkai-screen-subset.woff2` (380 KB, family "LXGW WenKai Screen", 400) and `maple-mono-subset.woff2` (308 KB, family "Maple Mono", 400: Latin, symbols and the two-cell Han glyphs in one file). `LICENCES.txt` is beside them. `tools\subset-fonts.mjs` rebuilds them; after the pages exist, run it once with the page files named so every interface character is covered:
  `node tools/subset-fonts.mjs --wenkai "C:/Users/hiss/AppData/Local/Temp/kbfont-wenkai-1700/LXGWWenKaiScreen.ttf" --maple "C:/Users/hiss/AppData/Local/Temp/kbfont-maplecn-x-850/package/MapleMono-CN-Regular.ttf" index.html 笔记列表.html 标签.html 文章.html 关于.html 笔记.html`
  (run it from `E:\blogs\原型\tools`; the two source files are in the operating system's temp folder and are not part of the repository).
- `tools\`: `vault.mjs` (the vault reader: the 27 notes in the map's order, topics, tags, every wiki-link resolved by file name, backlinks, the one note page's tokens; exports `loadVault`, `slug`, `makeMarkdown`), `build-data.mjs`, `check-vault.mjs` (a look at what the reader sees: run it), `_css.mjs`, `inspect-fonts.mjs`, `_debug.mjs`, and `package.json` with `markdown-it`, `opentype.js`, `shiki`, `subset-font` installed in `tools\node_modules`. `notes-search.js` and `zh-labels.js` sit beside the pages. A previous builder wrote these and stopped before any page existed: read them, keep what is right, rewrite what is not. Run `npm install` only inside `tools\`.
- No HTML page exists yet. No screenshot exists.

## 0b. Keep your own context small

A previous builder stopped answering after reading too much. Read what section 1 lists, by line range where a range is given, and nothing else. Never read the vault's notes one by one (`tools\vault.mjs` and `check-vault.mjs` already know them). Do not re-read a file you have read. Write each page in one or two large writes, or generate the pages from one Node script in `tools\`. When you must look at a checker's output, read its last lines first.

## 1. Read first (and only this)

1. `SKILL.md` in full.
2. `references/system.md`, `layout-v4.md`, `sections.md` in full; `gate.md` in full.
3. `references/cards.md` in full (the UI fragment and the diagram card), `diagrams.md` in full.
4. From `references/sections-library.md`: lines 1 to 150 (what every recipe assumes, the navs), 352 to 387 (`split-text-left`), 897 to 1014 (the closes and the footers), 1015 to 1036 (the software page plan). Find the `.rows` rules with a search of `assets/system.css` for `.rows`.
5. `references/moments.md` (the mounting rules and `marquee-row`), `references/backgrounds.md`, `references/perf.md`, `references/icons.md`. `references/motion.md`: only the hero's entrance and reduced motion.
6. `assets/starter.html` (the skeleton), `assets/layout/hero-split.html` (only its hero section), `assets/moments/_demo/in-page.html` (the marquee part), `assets/ui/search/` (`fragment.html`, `fragment.css`, `meta.json`).

Follow SKILL.md's run (steps 5 to 7). Where it and this brief differ on a fact, the brief wins; where they differ on a method, SKILL.md wins unless section 5 says otherwise.

## 2. What the site is (the brief, facts only)

- **Name:** 非易失 (from 非易失存储器, memory that keeps its data without power). A personal knowledge base of embedded-software notes, written in Chinese (`<html lang="zh-CN">`). It is not a shop or a product: nothing is sold, there is no booking, no newsletter, no contact form, no customer proof, no prices.
- **Owner and readers:** one embedded-software engineer writes it for their own future self and for peers who do embedded work.
- **Main action:** 搜索笔记 (search the notes). Word for word in the nav's button, the hero's button and the close's button.
- **The real material:** the Obsidian vault at `E:\Knowledge base` (read it, never change it).
  - `嵌入式软件开发\` holds 27 long notes in 6 topic folders plus `嵌入式软件开发地图.md` (a map note, `type: moc`). Topic folders and note counts: `MCU 基础` 4, `RTOS` 5, `存储与升级` 7, `工具链与调试` 3, `硬件基础` 3, `通信协议` 5.
  - Every note starts with YAML frontmatter (`type`, `domain`, `status`, `created`, `updated`, `tags`, `source`) and its body opens with a `> [!summary] 一句话` callout holding a one-sentence summary. Note bodies use headings, paragraphs, numbered lists, bold, inline code, C code blocks, about fifty untagged code blocks that are diagrams drawn with characters (trees with └─ ├─, aligned address tables) and contain Chinese, tables, task lists, callouts (`> [!summary]`, `> [!note]`) and wiki-links `[[笔记名]]` / `[[笔记名|显示文字]]`.
  - `模板\` and `首页.md` are not content: never show them.
- **Real numbers you may print** (measured in the vault on 2026-12-05): 27 篇笔记, 6 个主题, 1 篇领域地图, 255 处双链 inside the 27 notes (the whole vault with the map note, the home note and the templates holds 291). All 27 notes carry the date 2026-12-04. The map note's own advice, in its words: 按“MCU 原理 → RTOS → 存储与升级”的顺序读，另外三个主题按需查阅. Its platform facts: NXP S32K3 (Cortex-M7), S32 Design Studio + GCC, NXP RTD, FreeRTOS.
- **Links resolve by file name**, never by the level-1 heading: the URL id comes from the file name (`tools\vault.mjs` `slug`), the displayed title from the first level-1 heading. Among the notes the site publishes (the 27 notes, the map note and `知识库使用指南.md`) there are 282 wiki-link occurrences and every one has a target.
- **Information architecture** (decided with the owner; `E:\blogs\docs\superpowers\specs\2026-12-05-knowledge-base-design.md` sections 6.1 to 6.4): the home page is search first, then the domain map, then notes to read first. A note page shows tags, status, title, date, a table of contents, the body, the source, and the notes that link to it.

## 3. The pages

All in `E:\blogs\原型\`. Every page: same nav, same tokens, same footer directory; `<html lang="zh-CN" data-type="software" data-zcode-design ...>` plus the metas SKILL.md section 1 asks for and the head block of `system.md` (Head). `<link rel="stylesheet" href="assets/fonts/fonts.css">` comes before `assets/system.css`.

**Part B1 (one builder):**

1. **`笔记列表.html`**: all 27 notes grouped by their 6 topics in the map's reading order, each note a row with its title, topic and tags. A visible-label filter field at the top really filters the rows as the visitor types, and reads `?q=` from the address bar (the home page's search form submits here with `method="get"`, `name="q"`). It states how many notes match, and has an empty state in the owner's plain voice: 「没有匹配的笔记。换个词，或者只写标识符的一部分。」. Each row has an `id` so other pages can link to it.
2. **`标签.html`**: h1 「标签」, every tag with its real count, and under each of the 12 most-used tags the notes carrying it (rows). Each tag has an `id` anchor.
3. **`文章.html`**: h1 「文章」 and its true empty state. Copy: 「还没有文章。文章是从笔记里整理出来、可以对外分享的完整内容，写好后会出现在这里。」 and one text link 「查看笔记」 to `笔记列表.html`.
4. **`关于.html`**: h1 「关于非易失」, prose only (the note page's prose styles, no table of contents), using only these true site facts, in this order: 非易失是一个嵌入式软件开发知识库，目前有 27 篇笔记和 1 篇领域地图，分在 6 个主题里。读者是写笔记的人自己和做嵌入式的同行。/ 每篇笔记只讲一件事，标题写成一句完整的话，开头有一句话总结，并带上芯片、工具链和版本。/ 笔记之间用双链连起来，找东西靠搜索、标签和领域地图。/ 从笔记整理出来的完整文章放在“文章”一栏。/ 这个站用 Astro 生成静态页面，托管在 GitHub Pages。 No personal biography: the owner has not written one.
5. **`index.html`**, the home page: the gated page (section 6). It must end on `GATE: PASS`. Build 1 to 4 before you run the gate: the gate fails a link that does not land, and the nav points at them.

**Part B2 (another builder, after B1):**

6. **`笔记.html`**, the note page (section 7).

## 4. The deal (final; build exactly this, and write it in the comment at the top of `<body>`)

- Kind: software. Site kind: software. Page type `software`.
- `<html data-radius="sharp" data-buttons="pill">` and the `data-motion` value SKILL.md step 5 asks for.
- Palette `cool-grey-cobalt`, the `:root` block as `start.mjs css` printed it, with the font lines replaced by the owner's fonts (the owner chose the fonts; they override the dealt pairing `funnel`, as `copy-voice.md` says of the client's own material):

```html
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
```

  No Google Fonts link anywhere: the pages make no external request.
- Hero: `split` (copy only its hero section from `assets/layout/hero-split.html`). The hero deal printed: grounds `paper`, `topglow`; the float card's dot breathes.
- Nav: `nav-mega` was drawn, but this brief has no photograph for its picture card, so per `sections.md` section 2 it is re-dealt: take `nav-split` with no panel or `nav-centre`, whichever its recipe allows without pictures, and say which and why.
- Footer `footer-dark`, close `close-word`, rhythm `surface-pairs`, buttons `pill`, mark `dots` (`<span class="mark" data-mark="dots">` beside the name 非易失).
- Moment: `marquee-row`, one, in its own section of the home page.
- No shader effect, no scene, no photographs, no objects.

## 5. Chinese text: the adjustments this brief requires (report each one with its reason)

The kit's type rules were written for Latin text. These pages are Chinese with English identifiers. Keep the kit's sizes, weights and tokens, and:

1. Latin words inside Chinese text (FreeRTOS, PendSV, OTA) are set in WenKai Screen's own Latin glyphs. That is intended.
2. Chinese display text at about -0.01em tracking (the `:root` lines above set it).
3. Long identifiers inside Chinese sentences (`portNVIC_INT_CTRL_REG`) must not push the page sideways: `overflow-wrap: anywhere` on prose, and code blocks scroll inside themselves.
4. Reading text in WenKai: the reading column of the note page and the about page, and row descriptions, at 18px with a line-height of about 1.9 (WenKai reads small at 16px). The kit's 16px body size may stay for nav, buttons and labels. Nothing under 13px.
5. Code blocks and inline code use `--font-mono` with the font's own default features (its ligatures stay on), and must keep their characters' widths: no letter-spacing, no justification inside them, `white-space: pre` with scrolling inside the block. A Chinese character in code is exactly two Latin cells wide in this font file.
6. Every word of interface text is Chinese: skip link 「跳到正文」, menu button name 「打开菜单」, search field label, aria-labels, the moment's pause button name.
7. Where a kit check (font-load, heading-scale, its faces loaded, perf rows about font weight) conflicts with the owner's fonts, the owner wins: waive it with the reason `the owner chose the fonts: LXGW WenKai Screen for Chinese, Maple Mono for code`, and list each in the report.

## 6. The home page: plan and copy (final wording)

Line 1: software.
Line 2: palette cool-grey-cobalt: a cool off-white ground and a cobalt accent, the palette the kit makes for developer tools and hardware; the owner's fonts in place of the dealt pairing; hero split; nav, footer, close, rhythm, buttons and mark as section 4 lists them; moment marquee-row; grounds paper and topglow.

Voice card: technical-dry (`copy-registers.md` 2). Exact, not cold. The notes are the subject of sentences; 「你」 for the reader; never 「我们」. Sentences of 8 to 16 characters. No humour. House words, the same every time: 笔记, 主题, 领域地图, 双链, 标签. Never: virtue words about the site, a pun in the footer.

`<title>`: 非易失：嵌入式软件开发知识库
`meta description`: 27 篇嵌入式软件开发笔记，6 个主题，从上电启动到 OTA 升级，写给三个月后的自己和同行。

**Nav:** mark `dots` + 非易失 (to `index.html`), the words 「笔记」(`笔记列表.html`), 「文章」(`文章.html`), 「标签」(`标签.html`), 「关于」(`关于.html`), each `aria-current="page"` only on its own page, and the button 「搜索笔记」 (to `index.html#search`; on `index.html` itself to `#search`).

**Screen 1, the `split` hero, `id="top"`, with `data-enter`:**
- h1: 嵌入式软件开发知识库
- Lead (`p.hero__lead`): 27 篇笔记，6 个主题，从上电启动写到 OTA 升级。每篇只讲一件事，带着芯片型号和工具链版本。
- The main action, a real search form (`id="search"`, `action="笔记列表.html"`, `method="get"`): a visible label 「搜索标题、正文和标签」, a text input (`name="q"`, 48px, `role="searchbox"` semantics, autocomplete off), and the primary button 「搜索笔记」. One text link beside it: 「查看领域地图」 to `#map`.
- The visual (span-6): the site's own search results as live HTML in one window on the lit stage, built from `assets/ui/search` (`fragment.html`, its CSS and JS as `cards.md` says) with every row rewritten to real notes: the query PendSV and the real notes whose text contains it, each row a title, the real sentence around the match with the match in bold, and its topic. As the visitor types in the hero's field, the window shows the matches for what they typed (start with PendSV). If the fragment's loop cannot be driven that way, keep its loop with two or three real queries through its documented options. No kit sample text anywhere.
- The one float card (300 wide, at the window's lower-left): a 13px label 「嵌入式软件开发」 and three facts, one per line: 27 篇笔记 / 6 个主题 / 255 处双链.
- The search itself must work in the prototype: a classic script (no module, no fetch) that matches what was typed, case-insensitively, against every note's title, summary, tags and full body, ranks title matches first, shows up to six results (title, topic, the sentence around the first match), and updates the match count. `notes-search.js` and `build-data.mjs` (already written) were meant for this: keep or rewrite them. The notes' data sits in its own classic script file, never inline in the HTML. When the field is empty the window shows the PendSV results.

**Screen 2, section `id="map"`, one screen, recipe `split-text-left`:**
- h2: 嵌入式软件开发地图
- One line under it: 按“MCU 原理 → RTOS → 存储与升级”的顺序读，另外三个主题按需查阅。
- A 13px label 「主题」, then `.rows`, each row a link to its group in `笔记列表.html` (topic, then its count at the right): MCU 基础 4 篇, RTOS 5 篇, 存储与升级 7 篇, 通信协议 5 篇, 工具链与调试 3 篇, 硬件基础 3 篇.
- The picture: a pulsing diagram card (`data-diagram="hub-branches"` as `diagrams.md` says) whose centre is 嵌入式软件开发 and whose six branches are the six topics with their counts. All labels real; no drawn logos.

**Screen 3, the `marquee-row` moment's own section, `id="tags"`, one screen:**
- h2: 双链和标签
- One line under it (the page's one brand line, with its fact): 27 篇笔记之间有 255 处双链。记下来的东西，掉电也不丢。
- The marquee, these 12 real words and no others: MCU 基础, RTOS, 存储与升级, 通信协议, 工具链与调试, 硬件基础, FreeRTOS, OTA, Bootloader, CAN FD, HardFault, 时钟树.
- Under it, so the screen is not sparse and the section earns its place: the 12 most-used tags of the vault with their real counts as ruled rows in three columns, each a link to its anchor in `标签.html`, then one text link 「查看全部标签」 to `标签.html`. Mount the moment exactly as `moments.md` says.

**Screen 4, section `id="latest"`, one screen:**
- h2: 先读这 6 篇
- One line under it: 全部笔记写于 2026-12-04，这里按领域地图建议的顺序排。
- `.rows`: the four `MCU 基础` notes then the first two `RTOS` notes, in the order the map note lists them: S32K3 上电启动流程：从 SBAF 与 IVT 到 main; C 变量存放在哪里：text data bss 栈与堆; volatile 的作用与边界：为什么解决不了缓存一致性; CPU 如何访问外设：总线、地址映射与外设寄存器; FreeRTOS 移植：Port 层要注意什么; FreeRTOS 任务切换：PendSV 与现场出入栈. Each row: the title, its topic and up to three tags from its frontmatter. The last row links to `笔记.html`; the others to their row in `笔记列表.html`.
- One text link under the rows: 「查看全部 27 篇笔记」 to `笔记列表.html`.

**`footer.closing`, one screen:**
- Row 1, `close-word`: h2 记住一个词，就能找到那篇笔记; one line 标题、正文和标签一起搜，中文和英文标识符都行。; the big button 「搜索笔记」 to `#search`; then the name 非易失 set across the `.wrap` as its recipe says.
- Row 2, `footer-dark`: the directory in columns: 笔记 (领域地图 to `#map`, 先读这 6 篇 to `#latest`, 全部笔记 to `笔记列表.html`), 浏览 (标签, 文章, 关于 to their pages). The legal row: 非易失 and 2026. No Privacy, Terms, Imprint, newsletter, social links or credits line: a personal site with no photographs and no forms has none, and nothing may link to a page that does not exist. There is no RSS feed in this prototype, so no link to one.

The other pages' heads: `笔记列表.html` 「笔记：非易失」; `标签.html` 「标签：非易失」; `文章.html` 「文章：非易失」; `关于.html` 「非易失：关于这个知识库」. Each with its own one-sentence description in different words, and the share image of section 8.

## 7. The note page `笔记.html` (Part B2)

It is a reading page, not a landing page: the body flows at its natural height. Build it on the kit's nav, tokens, type scale and the footer directory the other pages already have (row 2 of the home page's footer, with no close). Reuse the nav, footer, head and CSS of `index.html` exactly (read that file once), so every page is one system. From the top:

1. Tags from the frontmatter (#RTOS #FreeRTOS #Cortex-M #PendSV #上下文切换), each a link to its anchor in `标签.html`; the status 成长; one text link 「返回笔记列表」.
2. h1: FreeRTOS 任务切换：PendSV 与现场出入栈
3. The date: 2026-12-04 写下. (`updated` equals `created`, so no “最后更新” line.)
4. The `> [!summary]` callout as a callout box with the title 一句话 in the accent: summary boxes use the accent, neutral for `note`, a red family for `warning` and `danger` types.
5. The table of contents: the note's real level-2 and level-3 headings. On wide screens in a right column that stays in view while the body scrolls; on narrow screens a collapsed list above the body. Links land on the heading ids.
6. The whole body, rendered faithfully: headings (levels shift so the page has one h1), paragraphs, numbered lists, bold, inline code, C code blocks with syntax highlighting and a copy button (untagged blocks stay unhighlighted), tables that scroll sideways when wide, task lists as read-only checkboxes, callouts, and every `[[双链]]` as a link to its note's row in `笔记列表.html` when that note exists. All seven of this note's wiki-links resolve.
7. 来源: the frontmatter `source`, verbatim.
8. 引用这篇的笔记: every note in the vault whose body links to this one, each a row linking to its row in `笔记列表.html`, each note once: 9 notes plus the map note (13 links in all).

Generate the body with a Node script in `tools\` (markdown to HTML, static highlighted markup for the code blocks made at build time with Shiki), so the page needs no highlighting script. The reading column is at most about 40 Chinese characters wide.

The kit's one-section-per-screen rule is written for landing pages and does not describe this page. Do not bend the page to it and do not hide anything from the checkers: run `consistency.mjs --quick` on it, fix every finding that is about accessibility, contrast, links, names, lang and head tags, and list in the report each finding that comes only from the body being longer than two screens.

## 8. How to check, and the gate (Part B1 owns the gate)

- Before every gate run: `copy-lint.mjs index.html --kind software`, then `consistency.mjs index.html --widths 1440,1024,820,768,390 --rhythm-widths 1440,820,768,390 --profile .taste-skill/chrome-check --page software --category "嵌入式软件开发知识库" --primary "搜索笔记"`, then `assets/layout/check.mjs --url index.html --profile .taste-skill/chrome-check --sizes 1440x900,1024x768,820x1180,768x1024,390x844 --shots shots/layout`, then `perf.mjs index.html --profile .taste-skill/chrome-check`. Fix every FAIL there first: a gate run whose page changed since the last one spends one of the three rounds, and `--quick` runs never do.
- Then `gate.mjs index.html` until its last line is `GATE: PASS` or the rounds are used up.
- `waivers.json` is for the gated page only. On `笔记列表.html`, `标签.html`, `文章.html`, `关于.html` and `笔记.html` add no waivers at all: run `copy-lint`, `consistency.mjs --quick --widths 1440,390` and `check.mjs` at the five sizes, fix everything about accessibility, contrast, links, names, lang and head tags, and list in the report each finding that remains and why it is expected (a list page or a reading page at its natural height). On `index.html`, at most 5 waivers, each with its real reason, never one for `kit-edited` or `checker-gaming`; if it would need more than five, stop adding waivers and report exactly which findings remain and why.
- `copy-lint` reads English; much of its list cannot see Chinese. Run it anyway, fix what it finds, and say in the report what it could not check.
- Screenshots: `shoot.mjs` for every page you built at 1440, 1024, 820x1180, 768x1024 and 390x844 into `E:\blogs\原型\shots\`. Open each image and read it against SKILL.md's checklist and these, which no script sees: no Chinese characters squeezed together, overlapping or cut; no missing-glyph boxes; no text past the edge; WenKai at 13 to 15px in nav and labels legible and not faint on this Windows machine; code straight; the callout reads as a box; the window in the hero shows real notes; nothing is empty.
- `icons.mjs scan index.html --out assets/icons --colour` as `icons.md` says; where a named tool has no real icon, name it in type and never draw one.
- The head of every page: the share image is the page's own hero tile from `shoot.mjs` saved as `share.jpg` beside it; no canonical link (there is no domain yet).
- Last, re-run the font subsetting with the page files named (section 0a), so every interface character is in the two font files.

## 9. Report (this is all the main session will see)

In this order, short and exact:
1. The `GATE:` line of `index.html` (Part B1), or "not mine" (Part B2).
2. Every waiver with its reason, and every open FAIL.
3. What you built per page, and every place you departed from this brief and why.
4. The nav type chosen and why.
5. The Chinese adjustments you made (section 5) and any other page CSS you wrote outside a recipe, each with its reason.
6. copy-lint: every WARN kept and why; what it could not check in Chinese.
7. Checker, layout and perf results per page in one line each; for the pages without waivers, each finding that remains and why it is expected.
8. What you could not check or could not finish.
9. The full list of files you created or changed, and the paths of the screenshots.
10. The sizes of the two font files after the last subsetting.

Do not summarize the skill back. If you run out of time or context, stop at a clean point and report exactly what is done, what is not, and the current `GATE:` line.
