# 个人知识库网站 Implementation Plan

> 注：界面原型已在 2026-12-09 的整理中删除，文中 docs/prototype 路径仅作历史记录。
> 注：本文记录当时的路径；后续整理把 src/lib 再分组、src/scripts 改名 src/client，当前结构以 README 为准。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `E:\blogs` 的空 Astro 项目做成一个纯静态的个人知识库网站：29 篇笔记可读、可搜、双链和反向链接可用，`git push` 后自动发布到 GitHub Pages。

**Architecture:** Astro 内容集合读 `src/content/notes` 与 `src/content/articles`；三个 remark 小插件处理双链、提示框、去掉正文里重复的一级标题；页面是 Astro 组件，样式一个全局 CSS，配色和版式照 `docs/prototype/`。搜索用 Pagefind（构建后扫 `dist/`）；笔记列表的筛选在浏览器里就地过滤，数据由 `src/pages/notes-data.js.ts` 端点生成。字体是两个自托管子集，构建前只做覆盖检查。

**Tech Stack:** Astro 7.4.14、pnpm 12、Pagefind、`@astrojs/rss`、Vitest（单测）、`subset-font` + `opentype.js`（只在本机重新生成字体时用）。

**Spec:** `docs/specs/2026-12-05-knowledge-base-design.md`

## Global Constraints

- 运行时依赖只有四个：`astro`、`pagefind`、`@astrojs/rss`、`@astrojs/markdown-remark`（Astro 7 的默认处理器不跑 remark 插件，`markdown.processor` 用它的 `unified()`）。不许加 Tailwind、UI 框架、第三方 Markdown 插件包。devDependencies 只许 `vitest`、`subset-font`、`opentype.js`、`mdast-util-from-markdown`、`fontverter`。
- 纯静态，无后端、无密钥、无运行时费用。所有内容默认公开。
- 中文优先；正文 18px / 1.9；正文栏 720px；配色 `#eef0f3` / `#0b0c0e` / `#5d6470` / 钴蓝 `#1f2de6`，页脚深色。
- 字体：霞鹜文楷屏幕阅读版（中文）+ Maple Mono CN（代码），`public/fonts/` 里的两个 woff2（共 0.69 MB）提交进 git；构建前 `pnpm fonts` 比对字符覆盖，缺字就失败。
- 站名「非易失」。`lang="zh-CN"`。
- 网址：`/notes/<标识>/`、`/articles/<标识>/`、`/tags/`、`/tags/<标签>/`、`/about/`、`/rss.xml`。整站在 `base`（默认 `/blogs`）之下。
- 29 个笔记页：27 篇 `type: concept` + 1 篇 `type: moc`（领域地图）+ 《知识库使用指南》。`模板/` 里的一律不出页面。
- 草稿（`收件箱/` 下或 `draft: true`）不进正式构建的页面、列表、搜索、订阅源、反向链接；`astro dev` 里可见并标“草稿”。
- 双链按文件名解析，`[[笔记名#标题]]` 只到那篇；目标不存在或目标是草稿时显示为普通文字，并在构建日志里列出。
- 第一版没有深色模式、没有代码复制按钮、没有评论/统计/站点地图/自定义 404。
- 每次构建先跑脱敏扫描；只在所有者明确同意后才做第一次推送。

## Review Focus

1. **文件名里的 `：`、空格和中文**在网址里、在 CI 的 Linux 文件系统上都要能对上：同一篇笔记的 `id`、`slug`、链接、`dist/` 里的目录名必须一致（Task 3、Task 8）。
2. **同名笔记**（不同文件夹）构建必须失败并指出是哪两个文件；不能悄悄覆盖（Task 3）。
3. **代码块里的假语法**：代码里的 `[[…]]` 和 `> [!summary]` 不能变成链接或提示框（Task 4、Task 5）。
4. **草稿的泄漏**：草稿不能出现在列表、搜索索引、订阅源、反向链接、“先读这 6 篇”里（Task 6、Task 9、Task 12）。
5. **地图与笔记不同步**：地图里勾选了但文件不存在、或有一篇没列进地图时，构建要给出清楚的错误，而不是少一行或崩掉（Task 6）。

---

### Task 1: 项目骨架、脚本与配置

**Files:**
- Modify: `astro.config.mjs`、`package.json`、`.gitignore`
- Delete: `src/components/Welcome.astro`、`src/assets/astro.svg`、`src/assets/background.svg`、`public/favicon.svg`（换成站点自己的）、`src/pages/index.astro`（Task 11 重写）
- Create: `src/env.d.ts`、`vitest.config.ts`

**Interfaces:**
- Produces: `pnpm build` = `astro build`（后面的任务往里加：Task 2 加字体检查，Task 11 加 Pagefind，Task 13 加脱敏扫描）；`pnpm dev`、`pnpm preview`、`pnpm fonts`、`pnpm fonts:build`、`pnpm test`（vitest run）。`astro.config.mjs` 导出 `site`（`process.env.SITE_URL ?? 'https://example.github.io/blogs'`）和 `base`（`process.env.BASE_PATH ?? '/blogs'`）。

- [ ] **Step 1: 装依赖并写配置**

```bash
pnpm add pagefind @astrojs/rss
pnpm add -D vitest subset-font opentype.js mdast-util-from-markdown
```

`astro.config.mjs`：`output: 'static'`、`trailingSlash: 'always'`、`site`/`base` 如上、`build.format: 'directory'`；`markdown: { remarkPlugins: [wikilinks(...), callouts(), stripFirstH1()] }` 在 Task 4、5 里接上，本步先留空数组。

- [ ] **Step 2: 写 `package.json` 脚本与 `.gitignore`**

`.gitignore` 追加：`fonts.tmp/`、`.local/fonts-src/`、`docs/.vitepress/`（没有就忽略这一行）、`docs/prototype/` 已有条目保留。

- [ ] **Step 3: 验证骨架能构建**

Run: `pnpm build`
Expected: 成功，`dist/index.html` 存在（此时还是起步模板的页面）。

- [ ] **Step 4: 提交**

```bash
git add -A && git commit -m "chore: 骨架、依赖与构建脚本"
```

---

### Task 2: 字体流水线

**Files:**
- Create: `scripts/build/fonts.mjs`、`scripts/build/ui-text.ts`（界面文字全文，字体覆盖检查的输入）、`public/fonts/fonts.css`、`public/fonts/*.woff2`（从 `docs/prototype/assets/fonts/` 复制）、`public/fonts/LICENCES.txt`
- Modify: `package.json`（`predev` 跑 `node scripts/build/fonts.mjs check`；字体检查在 `build` 里只出现一次，不设 `prebuild`）、`.gitignore`（加 `.obsidian/`）、`vitest.config.ts`（有测试之后去掉 `passWithNoTests`）
- Test: `tests/fonts.test.ts`

**Interfaces:**
- Produces: `checkCoverage({ fonts: { label: string; file: string }[], chars: Set<string> }) -> { missing: Record<string, string[]>; missingEverywhere: string[] }`（从 `scripts/build/fonts.mjs` 导出，供测试；`missingEverywhere` 是两个字体的字符表里都没有的字）；`collectChars(contentDirs, extraStrings) -> Set<string>`；CLI `node scripts/build/fonts.mjs check|build`。

- [ ] **Step 1: 写失败的测试**

```ts
// tests/fonts.test.ts
import { describe, it, expect } from 'vitest';
import { checkCoverage, collectChars } from '../scripts/build/fonts.mjs';
import path from 'node:path';

const FONTS = [
  { label: 'wenkai', file: 'public/fonts/lxgw-wenkai-screen-subset.woff2' },
  { label: 'maple', file: 'public/fonts/maple-mono-subset.woff2' },
];

describe('checkCoverage', () => {
  it('每个字至少有一个字体能画；两边都没有的只有两个 emoji', () => {
    const chars = collectChars([path.resolve('src/content')], ['非易失', '搜索笔记']);
    const { missingEverywhere } = checkCoverage({ fonts: FONTS, chars });
    expect(missingEverywhere.sort()).toEqual(['✅', '❌'].sort());
  });
  it('单个字体缺字单独列出，不算致命', () => {
    const { missing } = checkCoverage({ fonts: [FONTS[1]], chars: new Set(['中', '≈']) });
    expect(missing.maple).toContain('≈');       // Maple 没有 ≈，WenKai 有
    expect(missing.maple).not.toContain('中');
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `pnpm vitest run tests/fonts.test.ts`
Expected: FAIL，`scripts/build/fonts.mjs` 不存在或没有导出。

- [ ] **Step 3: 实现 `scripts/build/fonts.mjs`**

`check`：用 `fontverter` + `opentype.js` 读两个 woff2 的 cmap，与 `collectChars` 比对。单个字体缺的字只打印（`WenKai 缺：…` / `Maple 缺：…`，它们各自落到另一个网页字体或系统字体上）；两个字体的字符表里都没有的字也打印（`两边都没有：…`），只有这类字里出现 emoji 白名单（✅❌）以外的，才 `process.exit(1)`。字符集合 = `src/content/**/*.md` 的全部字符 + `scripts/build/ui-text.ts` 导出的界面文字 + 制表线白名单 `─│┌┐└┘├┤┬┴┼╔╗╚╝═║←→↑↓▼►`。`build`：下载 `https://github.com/lxgw/LxgwWenKai-Screen/releases/download/v1.530/LXGWWenKaiScreen.ttf` 和 `npm pack @fontpkg/maple-mono-cn@7.0.0`（解包取 `package/MapleMono-CN-Regular.ttf`）到 `.local/fonts-src/`，用 `subset-font` 生成两个 woff2 写回 `public/fonts/`，再写 `LICENCES.txt`。子集化写法照 `docs/prototype/tools/subset-fonts.mjs`（含汉字 1.2em 的断言：Maple 的 `中` 字宽 ÷ `0` 字宽 = 2）。

- [ ] **Step 4: 运行测试，确认通过**

Run: `pnpm vitest run tests/fonts.test.ts`
Expected: PASS（先把两个 woff2 从 `docs/prototype/assets/fonts/` 复制进 `public/fonts/`；现有内容下 `missingEverywhere` 正好是 ✅ 和 ❌）。

- [ ] **Step 5: 收尾两处**

`.gitignore` 加一行 `.obsidian/`（有人把 `src/content/notes` 当 Obsidian 仓库打开时，工作区状态不该能提交）。`vitest.config.ts` 删掉 `passWithNoTests`：现在有测试文件了，空套件必须算失败。再跑一次 `pnpm test`，确认仍然通过。

- [ ] **Step 6: 提交**

```bash
git add scripts/build/fonts.mjs public/fonts tests/fonts.test.ts .gitignore vitest.config.ts
git commit -m "feat: 字体覆盖检查与子集生成"
```

---

### Task 3: 内容集合、属性与标识

**Files:**
- Create: `src/content.config.ts`、`src/lib/slug.ts`
- Test: `tests/slug.test.ts`、`tests/collections.test.ts`

**Interfaces:**
- Produces: `slug(text: string): string`；集合 `notes`、`articles`（`id` 由文件名按 `slug()` 生成，`slug` 属性可覆盖；`title` 缺省取正文第一个一级标题，再缺省取文件名）；`isDraft(entry, filePath): boolean`。
- Consumes: 无。

- [ ] **Step 1: 写失败的测试**

```ts
// tests/slug.test.ts
expect(slug('FreeRTOS 任务切换：PendSV 与现场出入栈')).toBe('freertos-任务切换-pendsv-与现场出入栈');
expect(slug('  A_B.C  ')).toBe('a-b-c');
expect(slug('嵌入式软件开发地图')).toBe('嵌入式软件开发地图');
```

```ts
// tests/collections.test.ts —— 用临时目录写两个同名笔记，调 buildIds()
expect(() => buildIds([{ file: 'a/x.md' }, { file: 'b/x.md' }])).toThrow(/同名.*a\/x\.md.*b\/x\.md/s);
expect(isDraft({ draft: true }, 'notes/a.md')).toBe(true);
expect(isDraft({}, 'notes/收件箱/b.md')).toBe(true);
```

- [ ] **Step 2: 运行，确认失败**：`pnpm vitest run tests/slug.test.ts tests/collections.test.ts` → FAIL。

- [ ] **Step 3: 把笔记搬进来**

```bash
mkdir -p src/content/notes
cp -r "E:/Knowledge base/嵌入式软件开发" src/content/notes/
cp "E:/Knowledge base/知识库使用指南.md" src/content/notes/
cp -r "E:/Knowledge base/模板" src/content/notes/
```
不复制 `.obsidian/` 与 `首页.md`。`收件箱/` 是空的，不复制的效果相同。完成后 `src/content/notes/` 下是 27 篇 + 地图 + 指南 + `模板/`。

- [ ] **Step 4: 实现**

`src/lib/slug.ts` 按设计文档 6.1 的规则（全小写；汉字、`a-z0-9` 保留；其余变 `-`；去首尾 `-`）。`src/content.config.ts` 用 `defineCollection` + `glob({ pattern: ['**/*.md', '!模板/**', '!首页.md'], base: './src/content/notes' })`，`generateId` 调 `slug()`（有 `slug` 属性时用它），并导出 `buildIds(files)` 做重名检查（构建前在 `astro.config.mjs` 里调用一次，失败即抛出）。`zod` schema：`title? string`、`created? string`、`updated? string`、`tags? string[]`（单个字符串转数组）、`type? 'concept'|'moc'`（默认 `concept`）、`domain? string`、`status? string`、`source? string`、`draft? boolean`（默认 false）、`slug? string`；未知属性忽略。

- [ ] **Step 5: 运行，确认通过**：同上命令 → PASS；`pnpm astro build` 也能读到 29 篇。

- [ ] **Step 6: 提交**：`git commit -m "feat: 内容集合、属性与标识"`

---

### Task 4: 双链插件

**Files:**
- Create: `src/remark/wikilinks.ts`、`src/lib/links.ts`
- Test: `tests/wikilinks.test.ts`

**Interfaces:**
- Produces: `wikilinks(resolve: (target: string) => string | null, onBroken: (target: string) => void)`，返回 remark 插件；`extractLinks(tree) -> { from: string; to: string }[]`（`src/lib/links.ts`，供反向链接用）。
- Consumes: `slug()`（Task 3）。

- [ ] **Step 1: 写失败的测试**

```ts
// tests/wikilinks.test.ts —— 用 mdast-util-from-markdown 解析后跑插件
const run = (md: string, resolve = (t: string) => (t === '甲' ? '/notes/甲/' : null)) => {
  const tree = fromMarkdown(md);
  wikilinks(resolve, broken.push.bind(broken))(tree);
  return tree;
};
expect(linkHrefs(run('见 [[甲]] 与 [[乙|乙的写法]] 与 [[丙#一节]]'))).toEqual(['/notes/甲/']);
expect(broken).toEqual(['乙', '丙']);
expect(textOf(run('见 [[乙]]'))).toBe('见 乙');            // 没有目标时是普通文字
expect(linkHrefs(run('`[[甲]]` 是代码'))).toEqual([]);        // 代码里的不是链接
expect(linkHrefs(run('```\n[[甲]]\n```'))).toEqual([]);      // 代码块里的也不是
```

- [ ] **Step 2: 运行，确认失败** → FAIL。

- [ ] **Step 3: 实现**

插件遍历 mdast 的 text 节点：`[[目标]]`、`[[目标|显示]]`、`[[目标#标题]]`（截掉 `#` 之后）→ 有 `href` 时换成 `link` 节点，否则换成普通 text（`显示` 或 `目标`）。`code`、`inlineCode` 节点不处理。找不到的目标调 `onBroken(目标)`，在 `astro.config.mjs` 里收集并在 `astro:build:done` 打印成“失效双链：……”清单。`extractLinks` 从最终树里收集 `link` 节点的 `href`，映射回笔记 id。

- [ ] **Step 4: 运行，确认通过** → PASS。

- [ ] **Step 5: 提交**：`git commit -m "feat: 双链插件与失效双链清单"`

---

### Task 5: 提示框与去掉一级标题

**Files:**
- Create: `src/remark/callouts.ts`、`src/remark/strip-h1.ts`
- Test: `tests/callouts.test.ts`

**Interfaces:**
- Produces: `callouts()`、`stripFirstH1()`、`stripTaskCheckboxes()` 三个 remark 插件；提示框节点形如 `blockquote` 带 `data.hName = 'aside'`、`data.hProperties.className = ['callout', 'callout--summary']`，标题写在第一个段落前。
- Consumes: 无。

- [ ] **Step 1: 写失败的测试**

```ts
expect(calloutOf(run('> [!summary] 一句话\n>\n> 正文。'))).toMatchObject({ type: 'summary', title: '一句话', text: '正文。' });
expect(calloutOf(run('> [!warning]\n> 小心。'))!.title).toBe('注意');
expect(calloutOf(run('> 普通引用'))).toBeNull();
expect(textOf(run('```\n> [!summary] 一句话\n```'))).not.toMatch(/callout/);
const tree = fromMarkdown('# 标题\n\n正文\n\n# 另一个');
stripFirstH1()(tree);
expect(headingsOf(tree)).toEqual(['# 另一个']);
// 任务清单：去掉勾选框，保留文字
const list = run('- [x] [[启动流程]]
- [ ] 待写');
stripTaskCheckboxes()(list);
expect(textOf(list)).toBe('启动流程
待写');
```

- [ ] **Step 2: 运行，确认失败** → FAIL。

- [ ] **Step 3: 实现**

`callouts`：`blockquote` 的第一个段落以 `[!type] 标题` 开头时，去掉标记，类型→中文标题（`summary` 一句话、`note`/`info` 说明、`tip` 提示、`warning` 注意、`caution` 小心、`important` 重要、`danger` 危险、`question` 问题），写入 `data.hName='aside'` 与 class。`stripFirstH1`：删除文档里第一个 `heading depth 1` 节点。`stripTaskCheckboxes`：删掉 `listItem.checked` 与 GFM 勾选框的 `checkbox` 节点，文字和链接留下。

- [ ] **Step 4: 运行，确认通过** → PASS。

- [ ] **Step 5: 提交**：`git commit -m "feat: 提示框与正文标题处理"`

---

### Task 6: 地图顺序、主题、反向链接

**Files:**
- Create: `src/lib/map.ts`、`src/lib/backlinks.ts`
- Test: `tests/map.test.ts`、`tests/backlinks.test.ts`

**Interfaces:**
- Produces: `parseMap(md: string) -> { topics: { name: string; notes: string[] }[]; order: string[] }`（`name` 是 `##` 标题去掉“平台与工具链假设/还没覆盖的主题/使用说明”；`notes` 是 `- [x] [[名]]` 或 `- [ ] [[名]]` 的文件名，按出现顺序）；`checkMap(notes: {file:string}[], map) -> { missingInMap: string[]; missingFiles: string[] }`；`backlinksOf(noteId: string, links: { from: string; to: string }[], drafts: Set<string>, order: string[]) -> { id: string; count: number }[]`（按 `order` 排，地图最后）。
- Consumes: `extractLinks`（Task 4）。

- [ ] **Step 1: 写失败的测试**

```ts
const map = parseMap(MAP_MD);   // 测试夹具：两节 + 一节“使用说明”
expect(map.topics.map(t => t.name)).toEqual(['MCU 基础', 'RTOS']);
expect(map.order).toEqual(['启动流程', '变量存放', '任务切换']);
expect(checkMap([{ file: '启动流程' }, { file: '任务切换' }, { file: '变量存放' }], map)).toEqual({ missingInMap: [], missingFiles: [] });
expect(checkMap([{ file: '启动流程' }], map)).toMatchObject({ missingInMap: ['变量存放', '任务切换'] });
expect(checkMap([{ file: '启动流程' }, { file: '多余' }], map)).toMatchObject({ missingFiles: ['多余'] });
const links = [{ from: 'a', to: 'b' }, { from: 'c', to: 'b' }, { from: 'map', to: 'b' }];
expect(backlinksOf('b', links, new Set(), ['a', 'b', 'c', 'map'])).toEqual([{ id: 'a', count: 1 }, { id: 'c', count: 1 }, { id: 'map', count: 1 }]);
expect(backlinksOf('b', links, new Set(['c']), ['a', 'b', 'c', 'map'])).toEqual([{ id: 'a', count: 1 }, { id: 'map', count: 1 }]);
```

- [ ] **Step 2: 运行，确认失败** → FAIL。

- [ ] **Step 3: 实现**

`parseMap` 逐行匹配 `^## (.+)$` 与 `^- \[[ xX]\] \[\[([^\]|#]+)`；跳过非主题的三节。`checkMap` 返回两组差集，二者任一非空时 `astro.config.mjs` 在构建前抛错，信息里带文件名。`backlinksOf` 过滤草稿、按 `order` 排、地图放最后（不在 `order` 里的按 id 排）。

- [ ] **Step 4: 运行，确认通过** → PASS。

- [ ] **Step 5: 提交**：`git commit -m "feat: 地图顺序、主题与反向链接"`

---

### Task 7: 基座布局、配色与导航

**Files:**
- Create: `src/layouts/Base.astro`、`src/styles/site.css`
- Test: `tests/build/pages.test.ts`（读 `dist/` 的断言）

**Interfaces:**
- Produces: `<Base title desc ogTitle? ogDesc? current?>` 输出 `<!doctype html><html lang="zh-CN">`、字体 CSS、`site.css`、导航（笔记/文章/标签/关于 + 「搜索笔记」）、页脚（两列导航 + 订阅源 + © 2026 非易失）、`<main id="top">`。导航当前页用 `aria-current="page"`。
- Consumes: 无。

- [ ] **Step 1: 写失败的测试**

```ts
// tests/build/pages.test.ts（在 `pnpm build` 之后运行）
expect(html('about/index.html')).toContain('lang="zh-CN"');
expect(html('about/index.html')).toContain('href="/blogs/fonts/fonts.css"');
expect(html('about/index.html')).toContain('© 2026 非易失');
```

- [ ] **Step 2: 运行，确认失败**（`dist/about/index.html` 还不存在）→ FAIL。

- [ ] **Step 3: 实现**

`site.css` 照 `docs/prototype/site.css` 的 token 与版式（配色、间距、`.prose`、`.rows`、按钮形状）；`Base.astro` 里 `<link rel="stylesheet" href={`${import.meta.env.BASE_URL}fonts/fonts.css`}>` 与站内 CSS。先写一个临时的 `src/pages/about.astro` 占位（Task 12 换成真内容），让构建有页面可测。

- [ ] **Step 4: 运行，确认通过**

Run: `pnpm build`，然后 `pnpm vitest run tests/build/pages.test.ts` → PASS。

- [ ] **Step 5: 提交**：`git commit -m "feat: 基座布局、配色与导航"`

---

### Task 8: 笔记页

**Files:**
- Create: `src/pages/notes/[...slug].astro`、`src/layouts/Reading.astro`、`src/components/Toc.astro`、`src/components/Callout.astro`、`src/components/Backlinks.astro`
- Test: `tests/build/note.test.ts`

**Interfaces:**
- Produces: 笔记页路由 `/notes/<id>/`；`Reading.astro` 渲染面包屑（笔记 / 主题）、标题、信息行（主题、写于、状态、`{N} 字`）、一句话提示框、标签、右侧目录（`<h2>` 级，1023px 以下移到正文上方）、正文、反向链接、页脚。代码块：有制表线（`─│┌┐└┘├┤┬┴┼╔╗╚╝═║←→↑↓▼►`）的加 `code--diagram`，其余代码块行高 1.6。
- Consumes: `slug()`、`parseMap`、`backlinksOf`、`wikilinks`、`callouts`、`stripFirstH1`、`stripTaskCheckboxes`。

- [ ] **Step 1: 写失败的测试**

```ts
const p = html('notes/freertos-任务切换-pendsv-与现场出入栈/index.html');
expect(p).toContain('引用这篇的笔记');
expect(p).toMatch(/引用这篇的笔记[\s\S]*14 处链接来自 10 篇笔记/);
expect(p).toContain('id="为什么重要"');
expect(p).not.toContain('[!summary]');
expect(p).toContain('class="callout callout--summary"');
expect(p).toMatch(/<pre class="code code--diagram"/);
expect(p).toMatch(/class="shiki/);
expect(p).toContain('href="/blogs/notes/');
expect(p).toContain('data-pagefind-body');          // 只有正文进索引
expect(p).toContain('<title>FreeRTOS 任务切换：PendSV 与现场出入栈｜非易失</title>');
```

- [ ] **Step 2: 运行，确认失败** → FAIL。

- [ ] **Step 3: 实现**

`getStaticPaths` 从 `getCollection('notes')` 生成（正式构建过滤草稿）；`render(entry)` 得 `<Content />`；标题、日期、状态、字数从 entry 计算（字数 = 去掉空白后的字符数）；目录从 `headings` 过滤 `depth === 2`；反向链接用全站 `links`（在 `astro.config` 或 `src/lib/site-index.ts` 里统一算一次，缓存到模块级变量）。正文容器加 `data-pagefind-body`，导航、目录、反向链接、页脚加 `data-pagefind-ignore`（Pagefind 只收正文）。文章页沿用同一布局。

- [ ] **Step 4: 运行，确认通过** → PASS。

- [ ] **Step 5: 提交**：`git commit -m "feat: 笔记页与阅读版式"`

---

### Task 9: 笔记列表、筛选与数据端点

**Files:**
- Create: `src/pages/notes/index.astro`、`src/pages/notes-data.js.ts`、`src/lib/match.ts`、`src/client/list-filter.ts`
- Test: `tests/match.test.ts`、`tests/build/list.test.ts`

**Interfaces:**
- Produces: `match(note, query) -> boolean`（标题、标签、正文，大小写不敏感；`src/lib/match.ts`，列表页与首页示例窗口共用）；`/notes-data.js` 返回 `window.NOTES_DATA = { notes: [{ id, t, topic, tags, href, text }] }`（草稿除外）；列表页 `?tag=`、`?q=` 的行为照原型。
- Consumes: `parseMap`、`slug()`。

- [ ] **Step 1: 写失败的测试**

```ts
// tests/match.test.ts
const n = { t: 'FreeRTOS 任务切换', tags: ['RTOS'], text: 'PendSV 里完成切换' };
expect(match(n, 'pendsv')).toBe(true);
expect(match(n, 'rtos')).toBe(true);
expect(match(n, 'CAN FD')).toBe(false);

// tests/build/list.test.ts
const p = html('notes/index.html');
expect(p).toContain('id="rtos"');                    // 主题锚点
expect(p).toContain('data-tags="rtos|freertos");    // 行上带标签，供 ?tag= 过滤
expect(p).toContain('领域地图');                      // 第一组
expect(p).toContain('未标领域');                      // 使用指南在最后一组
```

- [ ] **Step 2: 运行，确认失败** → FAIL。

- [ ] **Step 3: 实现**

列表页分三组：`领域地图`（moc）、六个 `domain`、`未标领域`；行带 `data-id`、`data-tags`；筛选脚本与原型 `笔记列表.js` 同逻辑（只用 `match`）。`notes-data.js.ts` 用 `APIRoute` 返回 JS 字符串（`Content-Type: text/javascript`），草稿排除。

- [ ] **Step 4: 运行，确认通过** → PASS。

- [ ] **Step 5: 提交**：`git commit -m "feat: 笔记列表、筛选与数据端点"`

---

### Task 10: 标签页

**Files:**
- Create: `src/pages/tags/index.astro`、`src/pages/tags/[tag].astro`
- Test: `tests/build/tags.test.ts`

**Interfaces:**
- Produces: `/tags/` 列出全部标签（按次数降序，四列两屏）；`/tags/<标签>/` 列出带该标签的笔记与文章（文章第一版为空）。标签网址用 `encodeURIComponent`。
- Consumes: 集合、`isDraft`。

- [ ] **Step 1: 写失败的测试**

```ts
expect(html('tags/index.html')).toContain('101 个标签');
expect(html('tags/rtos/index.html')).toContain('FreeRTOS 任务切换');
expect(html('tags/通信协议/index.html')).toContain('CAN');
```

- [ ] **Step 2: 运行，确认失败** → FAIL。

- [ ] **Step 3: 实现** 标签从已发布内容聚合（笔记 + 文章，草稿不算）；`[tag].astro` 的 `getStaticPaths` 输出原始标签名，Astro 负责编码。空标签页不生成。

- [ ] **Step 4: 运行，确认通过** → PASS。

- [ ] **Step 5: 提交**：`git commit -m "feat: 标签页"`

---

### Task 11: 首页

**Files:**
- Create: `src/pages/index.astro`、`src/components/SearchWindow.astro`、`src/components/TopicDiagram.astro`、`src/client/search.ts`
- Modify: `package.json`（`build` 加上 Pagefind）
- Test: `tests/build/home.test.ts`

**Interfaces:**
- Produces: 首页五屏（照设计文档 6.2 与 `docs/prototype/index.html`）：hero（标题、说明、搜索框、`#search` 锚点）、领域地图（六主题 + SVG 示意图 + 地图笔记链接）、双链和标签（24 个标签 + 三个数字）、先读这 6 篇（地图顺序前 6 篇 + 预览卡片）、页脚。`search.ts` 懒加载 `${BASE_URL}pagefind/pagefind.js`；取不到时（`astro dev`）窗口显示“开发预览里没有搜索索引，`pnpm build && pnpm preview` 之后可用”。空输入时窗口显示 `PendSV` 的示例结果，用 `match()` + `NOTES_DATA` 在浏览器里算。
- Consumes: `match`、`parseMap`、标签聚合。

- [ ] **Step 1: 写失败的测试**

```ts
const p = html('index.html');
expect(p).toContain('嵌入式软件开发知识库');
expect(p).toContain('27 篇笔记，6 个主题');
expect(p).toMatch(/id="search"/);
expect(p).toContain('id="mcu-基础"');                     // 或主题锚点
expect(p.match(/class="rows__name"/g)!.length).toBeGreaterThanOrEqual(24); // 标签 24 + 先读 6
expect(p).toContain('101');
expect(p).toContain('255');
expect(p).toContain('0');                                  // 断链数
expect(p).toMatch(/S32K3 上电启动流程：从 SBAF 与 IVT 到 main[\s\S]*C 变量存放在哪里/);  // 先读顺序
```

- [ ] **Step 2: 运行，确认失败** → FAIL。

- [ ] **Step 3: 接上 Pagefind**

`package.json` 的 `build` 改为 `node scripts/build/fonts.mjs check && astro build && pagefind --site dist`；`search.ts` 动态 `import(`${import.meta.env.BASE_URL}pagefind/pagefind.js`)`，用 `search(q)` 的结果渲染窗口（标题、片段、主题），失败时显示开发预览的说明。构建后 `dist/pagefind/pagefind.js` 必须存在。

- [ ] **Step 4: 实现**

数字全部由集合算（27、六主题、双链数、标签数、断链数用 Task 4 的 `onBroken` 计数）；标签取前 24；先读 6 篇取 `map.order.slice(0, 6)`；示意图是一个内联 SVG（十二列网格上的中心点与六个分支，静止）。Pagefind 索引未生成时不报错。

- [ ] **Step 5: 运行，确认通过**

Run: `pnpm build && pnpm vitest run tests/build/home.test.ts`
Expected: PASS，`dist/pagefind/pagefind.js` 存在。

- [ ] **Step 6: 提交**：`git commit -m "feat: 首页与搜索"`

---

### Task 12: 文章页、关于页、订阅源

**Files:**
- Create: `src/pages/articles/index.astro`、`src/pages/articles/[...slug].astro`、`src/pages/about.astro`、`src/pages/rss.xml.ts`
- Test: `tests/build/articles.test.ts`

**Interfaces:**
- Produces: `/articles/`（空态文案“还没有文章。写好后会出现在这里。”）、`/articles/<id>/`、`/about/`（照原型五段）、`/rss.xml`（笔记 + 文章按 `updated ?? created` 取最近 20 条，绝对链接基于 `site + base`，草稿排除）。
- Consumes: `Reading.astro`、集合。

- [ ] **Step 1: 写失败的测试**

```ts
expect(html('articles/index.html')).toContain('还没有文章。写好后会出现在这里。');
const xml = read('rss.xml');
expect(xml).toContain('/notes/freertos-任务切换-pendsv-与现场出入栈/');
expect(xml.match(/<item>/g)!.length).toBeGreaterThanOrEqual(20);
expect(xml).not.toContain('草稿');
```

- [ ] **Step 2: 运行，确认失败** → FAIL。

- [ ] **Step 3: 实现**

关于页照原型的五段事实（27 篇、6 个主题、怎么写、怎么找、Astro + GitHub Pages）。RSS 用 `@astrojs/rss` 的 `rss({ site, base })`，条目链接用绝对网址。

- [ ] **Step 4: 运行，确认通过** → PASS。

- [ ] **Step 5: 提交**：`git commit -m "feat: 文章页、关于页与订阅源"`

---

### Task 13: 脱敏扫描、发布清单、部署与 README

**Files:**
- Create: `scripts/build/scan-secrets.mjs`、`scripts/build/list-publish.mjs`、`.github/workflows/deploy.yml`、`README.md`（改写）
- Test: `tests/scan.test.ts`

**Interfaces:**
- Produces: `scanText(text) -> { line: number; rule: string }[]`（规则见设计文档 6.6）；`package.json` 的 `build` 最终为 `node scripts/build/scan-secrets.mjs && node scripts/build/fonts.mjs check && astro build && pagefind --site dist`；`node scripts/build/list-publish.mjs` 打印“将公开 / 不公开”两份清单；CI 在 push 到 `main` 时构建并发布；README 写清怎么写、预览、重新生成字体、哪些文件公开、发布前的确认。
- Consumes: 全部。

- [ ] **Step 1: 写失败的测试**

```ts
expect(scanText('0xE000ED04 是 ICSR')).toEqual([]);
expect(scanText('aws_key = "AKIAABCDEFGHIJKLMNOP"')).toHaveLength(1);
expect(scanText('token: abcdef123456')).toHaveLength(1);
expect(scanText('访问 192.168.1.10 的板子')).toHaveLength(1);
expect(scanText('PendSV 的优先级最低')).toEqual([]);
```

- [ ] **Step 2: 运行，确认失败** → FAIL。

- [ ] **Step 3: 实现**

扫描 `src/content/**/*.md` 与 `src/data/about.md`（若有）；命中打印文件:行、规则名，退出码 1。`scan-secrets.allow` 支持白名单（路径 + 行号 + 一句原因）。工作流照设计文档 6.5 的 YAML；`list-publish.mjs` 列出 `src/content` 下将被发布的文件与不发布的（模板、收件箱、首页.md）。

- [ ] **Step 4: 运行，确认通过**

Run: `pnpm vitest run tests/scan.test.ts && pnpm build`
Expected: 测试 PASS；构建成功，`dist/pagefind/` 存在，日志里“失效双链：无”。

- [ ] **Step 5: 提交**：`git commit -m "feat: 脱敏扫描、发布清单与部署"`

---

### Task 14: 整站验证与第一次发布前的过目

**Files:**
- Test: `tests/build/site.test.ts`
- Modify: 无（发现问题回到对应任务）

**Interfaces:**
- Produces: 一份可交所有者过目的验证结果；不推送、不创建仓库。

- [ ] **Step 1: 写整站断言**

```ts
expect(countHtml('notes/')).toBe(29);                       // 27 + 地图 + 指南
expect(read('notes/index.html')).toContain('未标领域');
expect(read('rss.xml')).not.toContain('草稿');
expect(scanDir('dist')).toEqual([]);                        // dist 里没有十六进制地址以外的命中
for (const w of ['notes/freertos-任务切换-pendsv-与现场出入栈/index.html']) {
  expect(read(w)).not.toContain('[!summary]');
}
```

- [ ] **Step 2: 跑构建与全部测试**

Run: `pnpm build && pnpm vitest run`
Expected: 全 PASS。

- [ ] **Step 3: 本地看四种宽度**

Run: `astro dev --background`，在 390、768、1024、1440 四种宽度各看三页（首页、列表、笔记页）。
Expected: 版式与原型一致；没有横向滚动条；目录在窄屏移到正文上方。

- [ ] **Step 4: 生成发布清单交所有者**

Run: `node scripts/build/list-publish.mjs`
Expected: 两份清单（29 篇公开 / 模板与收件箱不公开），连同脱敏扫描结果一起给所有者；得到明确同意前不创建仓库、不推送。

- [ ] **Step 5: 提交**

```bash
git add tests/build/site.test.ts
git commit -m "test: 整站构建断言"
```
