# 非易失 · 界面原型

这是设计文档配套的界面原型：七个静态页，数据从 `E:\Knowledge base` 只读地算出来，字体是自托管的子集。
看它、改它、给施工者对照，都用这一份。

## 怎么看

```
node tools/serve.mjs          # 起在 http://127.0.0.1:4173/
```

浏览器打开 <http://127.0.0.1:4173/>。要起服务而不是双击文件：页面用了模块脚本、字体和示意图，`file://`
下浏览器不跑模块，会只看到一半。

| 页面 | 看什么 |
|---|---|
| `index.html` | 首页五屏：搜索窗口、领域地图、双链和标签、先读这 6 篇、页脚 |
| `笔记列表.html` | 27 篇按主题分组，筛选框与 `?q=`、`?tag=` |
| `标签.html` | 101 个标签，四列两屏 |
| `笔记.html` | 笔记页：一句话、目录、正文（代码、表格、字符画的图）、引用这篇的笔记 |
| `地图.html` | 领域地图那篇笔记 |
| `文章.html`、`关于.html` | 空状态与关于页 |

手机上也能看：把窗口缩到 390px 宽，或用手机打开同一地址。

## 数据从哪来

`tools/vault.mjs` 读 `E:\Knowledge base\嵌入式软件开发\` 下的 27 篇笔记和地图笔记，解析属性、双链、提示框、
目录和每条链接的目标。页面里的数字（27 篇、255 处双链、101 个标签、0 处断链）都是算出来的。
仓库一个字节都不写。

```bash
cd tools
node build-data.mjs      # → ../notes-data.js（搜索用的正文数据）
node build-pages.mjs     # → 首页、笔记列表、标签、文章、关于、favicon
node build-note.mjs      # → 笔记.html、地图.html（Markdown 渲染 + 高亮）
node check-links.mjs     # 七个页面的每个链接和资源都有目标
```

## 字体

两个自托管子集，都是 SIL OFL 1.1，许可证原文在 `assets/fonts/LICENCES.txt`：

- 中文：霞鹜文楷屏幕阅读版 v1.530，389 KB
- 代码：Maple Mono CN 7.0，316 KB（汉字 1.2em、一格 0.6em，字符画的图才对得齐）

重新生成（笔记里出现新字时）：

```bash
cd tools
node subset-fonts.mjs --wenkai <LXGWWenKaiScreen.ttf> --maple <MapleMono-CN-Regular.ttf> ../*.html
```

脚本会打印缺字——缺了就补，别让它们悄悄落到系统字体上。

## 检查

- `node <skill>/scripts/copy-lint.mjs <page> --kind software`：七个页面 0 FAIL。
- 首页过了 taste-skill 的完成检查（`gate.mjs`，最后一版页面，结果是 `GATE: PASS`）；4 处误报见下。
- 截图在 `shots/`（五个宽度、逐屏切开在 `shots/slices-*`）。截图用的是 Edge 的无头模式
  （本机没装 Chrome；`CHROME_PATH` 指向 msedge.exe）。

### 豁免（检查器报了、但判断为误报）

1. `hero-lines`：检查器把标题填到 45 个字再量。本站标题是 10 个汉字（嵌入式软件开发知识库）。
2. `hero-maxchars`：同上，手机上 45 字的标题装不进一屏；本站的标题装得进（390px 截图可见）。
3. `button-styles`：那一屏上被算作“另一种按钮”的是地图示意图的节点标签，不是按钮。
4. `scroll-reveal`：示意图的光点入场由组件库自己触发；图已设为静止（`"pulse": "none"`、`data-dg-still`）。

## 有意没做的

- 深色模式（要另一套配色和一轮对比度检查）
- 代码块的复制按钮
- 文章页的内容（第一版没有文章）

## 不要动的东西

- `assets/` 是组件库的原样拷贝，别改；要改样式写 `site.css`。它不进 git（37MB），所以从仓库克隆下来的这份原型缺组件库的文件，页面不会完整显示；要看原型就在本机这份里看。
- `.taste-skill/` 是检查器的浏览器配置和报告，不进 git。
- `E:\Knowledge base` 只读。
