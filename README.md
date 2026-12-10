# 非易失

一个纯静态的嵌入式软件开发知识库，线上地址形如 `https://<用户名>.github.io/<仓库名>/`。
笔记用 Markdown 写，Astro 在构建时生成页面，Pagefind 在构建后生成搜索索引，
GitHub Actions 在推送后自动发布到 GitHub Pages。

- 笔记：`src/content/notes/`
- 文章：`src/content/articles/`（整理好、可以对外分享的完整内容）
- 领域地图：`src/content/notes/嵌入式软件开发/嵌入式软件开发地图.md`

## 目录结构

```text
src/            网站代码（Astro）
  client/       浏览器端脚本（搜索、列表筛选、计数器）
  content/      笔记与文章的 Markdown
  lib/          构建与页面共用的纯函数
    content/    读 frontmatter、解析地图、聚合标签与文章
    site/       全站索引、反向链接、站点统计与首页示意图
    search/     列表筛选与搜索结果处理
  remark/       双链、提示框等 remark 插件
  styles/       全站样式
tests/          单元测试与构建产物测试
scripts/
  build/        构建前检查与字体流水线（字体文案在 ui-text.ts）
  notes/        新建、移动、重命名笔记
public/         静态资源（字体子集）
docs/
  plans/        历史实施计划
  specs/        历史设计文档
openspec/       规格与任务
```

本机产物（不入库）：`.local/`（审计截图、字体源文件）、`.sdd/` 工作流状态
（旧工作流归档在 `.sdd/archive/`）、`dist/` 构建输出、`node_modules/`。

## 怎么写

### 用向导新建

```bash
pnpm new
```

按提示选笔记或文章、输入标题；笔记再选模板类型和主题，标签可留空。选主题时自动填 `domain`、
放进对应文件夹，并把标题登记到领域地图；选「收件箱」则当草稿。文章生成带标题、
摘要提示和正文骨架的文件。创建后只打印路径和提示，内容自己填。

熟练后也可以一条命令创建：

```bash
pnpm new "FreeRTOS 任务通知" --type concept --domain RTOS --tags "RTOS,FreeRTOS" --open
```

常用选项：`--article`、`--type`、`--domain`、`--inbox`、`--tags`、`--status`、`--source`、
`--platform`、`--source-type`、`--open`、`--no-open`。参数模式只有 `--open` 才打开编辑器；
向导在终端里创建后默认打开（先看 `$VISUAL`/`$EDITOR`，否则用 `code`）。

### 移动或重命名

```bash
pnpm move "FreeRTOS 任务通知"              # 选主题或收件箱
pnpm move "FreeRTOS 任务通知" --domain RTOS
pnpm rename "旧文件名" "新标题"
```

移动会同步 frontmatter 的 `domain`、文件位置和领域地图（保留勾选状态）；
重命名会同步文件名、标题、地图与全站双链，代码块和行内代码里的 `[[…]]` 不动。
不带参数时列出笔记让你选。

标题直接当文件名；重名、或标题里有 `[ ] # |` 时会停下报错。

在 `src/content/notes/` 里新建一个 `.md` 文件，或在已有文件里改。可以用任何编辑器；
也可以把 `src/content/notes` 当成一个仓库用 Obsidian 打开。

- **文件夹只用来分类，不影响网址。** 网址取文件名：`FreeRTOS 任务切换：PendSV 与现场出入栈.md`
  生成 `/notes/freertos-任务切换-pendsv-与现场出入栈/`。挪动笔记不会改网址。
- **重名不行。** 不同文件夹里的同名文件会抢同一个网址，构建会停下并指出两个文件；
  请改文件名。文件名就是网址的一部分，改文件名会改网址。
- **双链**用 `[[另一篇笔记的文件名]]`，构建日志会汇总失效的双链。
- **一句话摘要**写在正文开头的提示框里：`> [!summary] 一句话`。

属性（frontmatter）可以都不填，网站会从正文第一个一级标题取标题、用文件名定网址。
推荐套 `src/content/notes/模板/` 里的模板（概念笔记、资料笔记、项目笔记、故障排查）。
常用属性：

| 属性 | 作用 |
| --- | --- |
| `title` | 页面标题；不填就用正文第一个 `#` 标题，再没有就用文件名 |
| `created` / `updated` | 写作日期、最后更新日期，`YYYY-MM-DD`；`updated` 用于排序和显示 |
| `tags` | 标签列表，如 `[RTOS, FreeRTOS]`；标签页按它生成 |
| `type` | `concept`（默认）、`moc`（领域地图）、`project`、`source`、`troubleshoot` 等 |
| `domain` | 所属领域；领域笔记需要它，并要列进领域地图 |
| `status` | 写作状态，如 `幼苗`、`成长`、`已解决` |
| `source` | 资料来源，显示在正文之后 |
| `draft` | `true` 时不发布，只在本机开发时可见 |
| `slug` | 固定网址，一般不用 |

`模板/` 里的文件不会发布；`src/content/notes/首页.md`（如果存在）是首页草稿，也不会发布；
`收件箱/` 下的文件一律当作草稿。

## 导航

桌面导航条中间是四个栏目（笔记、文章、标签、关于）；手机上它们收进导航条右侧的
「打开菜单」按钮，展开成一条竖排面板，Escape 或点任意链接收起。

## 本地预览

```bash
pnpm install
pnpm astro dev --background
```

按终端给出的地址打开，通常是 <http://localhost:4321/blogs/>。
后台服务用 `pnpm astro dev status` 看状态、`pnpm astro dev logs` 看日志、
`pnpm astro dev stop` 停止。

开发服务器没有搜索索引：Pagefind 只在 `pnpm build` 之后扫描生成的页面。
要在本地试搜索，先构建再预览：

```bash
pnpm build && pnpm preview
```

## 字体

网站自带两个中文字体的子集（霞鹜文楷屏幕阅读版、Maple Mono CN），放在 `public/fonts/`，
只包含全站用到的字符。`pnpm dev` 和 `pnpm build` 之前会自动检查：

```bash
pnpm fonts        # 同 node scripts/build/fonts.mjs check
```

新写的正文出现两个字体的字符表里都没有的字时（`✅`、`❌` 除外），检查会列出这个字
并让构建失败；只有一个字体缺的字只会打印出来，页面上会落到另一个字体上。
这时重新生成子集：

```bash
pnpm fonts:build
```

它会**联网**下载两个源字体到 `.local/fonts-src/`（不进 git），再子集化写回 `public/fonts/`。
生成后把 `public/fonts/` 下的两个 `.woff2` 一起提交。源字体的固定网址与授权写在
`scripts/build/fonts.mjs` 里。

## 发布

推送到 `main` 就会发布：

```bash
git push origin main
```

`.github/workflows/deploy.yml` 在每次推送（也可以在 Actions 页面手动触发）时安装依赖、
运行 `pnpm build`（含脱敏扫描、字体检查、构建、搜索索引），然后发布到 GitHub Pages。
`SITE_URL` 与 `BASE_PATH` 由仓库信息拼出来，不需要手动配置。

第一次上线前要所有者明确同意，并先在仓库设置里把 Pages 的来源设为 **GitHub Actions**。

## 哪些文件会公开

```bash
node scripts/build/list-publish.mjs    # 或 pnpm publish:list
```

它按网站自己的规则打印两份清单：

- **将公开**：`src/content/notes/` 下的笔记（去掉 `模板/`、`首页.md`、`收件箱/` 与
  `draft: true` 的文件），加上 `src/content/articles/` 下的文章（去掉草稿）。
- **不公开**：模板、首页草稿、收件箱里的草稿、标了 `draft: true` 的文件。

当前是 35 篇公开（33 篇领域笔记 + 1 篇领域地图 + 1 篇《知识库使用指南》）、4 个模板不公开。
发布前养成的习惯：先跑 `node scripts/build/list-publish.mjs` 和 `pnpm build`（第一步就是脱敏扫描），
再 `git diff --stat` 看一眼这次改动涉及哪些文件，确认没有把草稿或不该公开的内容带上去。

## 脱敏扫描

`pnpm build` 的第一步是：

```bash
node scripts/build/scan-secrets.mjs
```

它扫描 `src/content/` 下所有 `.md`，按设计文档 6.6 的规则找密钥样式与内网地址：

- 密钥样式：`AKIA[0-9A-Z]{16}`、`-----BEGIN [A-Z ]*PRIVATE KEY-----`、
  `password\s*[:=]`、`passwd\s*[:=]`、`token\s*[:=]`、`secret\s*[:=]`、
  `Bearer [A-Za-z0-9._-]{20,}`、`ghp_[A-Za-z0-9]{36}`
- 内网地址：`192\.168\.\d+\.\d+`、`10\.\d+\.\d+\.\d+`、`172\.(1[6-9]|2\d|3[01])\.\d+\.\d+`、`\.local\b`

命中就打印 `文件:行 规则` 并以退出码 1 让构建失败。**不查**十六进制常量
（`0xE000ED04` 这类寄存器地址是笔记正文），也不查普通网址。

确认某条命中是误报（例如厂商文档里的示例密钥）时，在仓库根目录的
`scan-secrets.allow` 里加一行，格式是“路径:行号 原因”：

```text
src/content/notes/某篇笔记.md:12 厂商手册里的示例密钥，不是真实凭据
```

白名单里的命中仍会打印，但不再让构建失败。`#` 开头的行是注释。
**往白名单加条目后，在下面「白名单记录」里补一句为什么。**

### 白名单记录

目前没有。

## 已知取舍

- 只有浅色主题，没有深色模式。
- 代码块没有“复制”按钮；选中文本用系统的方式复制。
- 开发服务器没有搜索索引，搜索要在 `pnpm build && pnpm preview` 里试。
- 网站不配图；首页的地图是构建时画的 SVG。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `pnpm astro dev --background` | 后台启动开发服务器 |
| `pnpm astro dev stop` / `status` / `logs` | 管理后台开发服务器 |
| `pnpm build` | 脱敏扫描 → 字体检查 → 构建 → 搜索索引，输出到 `dist/` |
| `pnpm preview` | 预览 `dist/` 里的构建结果 |
| `pnpm test` | 运行测试（构建产物相关的断言需要先 `pnpm build`） |
| `pnpm fonts` / `pnpm fonts:build` | 检查字体覆盖 / 重新生成字体子集 |
| `pnpm publish:list` | 打印将公开与不公开的文件清单 |
