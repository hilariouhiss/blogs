// 新建笔记/文章向导：读 src/content/notes/模板/ 的四套模板，填好标题、日期与 domain，
// 主题笔记自动放进主题文件夹并登记领域地图；收件箱当草稿；文章生成简单骨架。
//
// 用法：pnpm new（或 node scripts/new-content.mjs --help）
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseMap } from '../src/lib/content/map.ts';
import { frontmatterSlug, slug } from '../src/lib/content/slug.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(here, '..');

export const NOTES_DIR = 'src/content/notes';
export const ARTICLES_DIR = 'src/content/articles';
export const DOMAIN_DIR = 'src/content/notes/嵌入式软件开发';
export const INBOX_DIR = 'src/content/notes/收件箱';
export const MAP_FILE = 'src/content/notes/嵌入式软件开发/嵌入式软件开发地图.md';

export const NOTE_TYPES = [
  { key: 'concept', label: '概念', template: '概念笔记.md' },
  { key: 'source', label: '资料', template: '资料笔记.md' },
  { key: 'project', label: '项目', template: '项目笔记.md' },
  { key: 'troubleshoot', label: '故障排查', template: '故障排查.md' },
];

const LINK_BREAKERS = /[\[\]#|]/;
const ILLEGAL = /[<>:"/\\?*\u0000-\u001f]/g;

/** 标题 → 文件名：去掉 Windows 非法字符，保留中文与全角标点。 */
export function safeFileName(title) {
  const raw = String(title ?? '').trim();
  if (raw === '') throw new Error('标题不能为空');
  const bad = raw.match(LINK_BREAKERS);
  if (bad !== null) throw new Error(`标题里有「${bad[0]}」，会破坏双链或网址；请换一种写法`);
  if (raw.startsWith('.')) throw new Error('标题不能以点开头');
  const cleaned = raw
    .replace(ILLEGAL, '-')
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    .replace(/[. -]+$/g, '')
    .trim();
  if (cleaned === '') throw new Error('标题里没有可用字符');
  return cleaned;
}

/** 本地日期 YYYY-MM-DD；测试传固定 Date。 */
export function today(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 填笔记模板：标题、日期、domain（草稿删掉 domain 行）。 */
export function renderNoteTemplate(template, { title, date, domain }) {
  let text = String(template).replaceAll('{{title}}', title).replaceAll('{{date:YYYY-MM-DD}}', date);
  if (domain) {
    if (/^domain:[^\r\n]*$/m.test(text)) {
      text = text.replace(/^domain:[^\r\n]*$/m, `domain: ${domain}`);
    } else if (/^type:[^\r\n]*$/m.test(text)) {
      text = text.replace(/^type:[^\r\n]*$/m, (line) => `${line}\ndomain: ${domain}`);
    } else {
      text = text.replace(/^---(\r?\n)/, `---$1domain: ${domain}$1`);
    }
  } else {
    text = text.replace(/^domain:[^\r\n]*\r?\n/m, '');
  }
  return text;
}

/** 文章骨架：日期、标题、一句话摘要提示、正文占位。 */
export function renderArticleTemplate({ title, date }) {
  return [
    '---',
    `created: ${date}`,
    `updated: ${date}`,
    'tags: []',
    '---',
    '',
    `# ${title}`,
    '',
    '> [!summary] 一句话',
    '',
    '## 正文',
    '',
  ].join('\n');
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 在领域地图的某个 `## 小节` 末尾插入 `- [ ] [[文件名]]`；已有同名条目就不重复。 */
export function insertMapEntry(markdown, heading, name) {
  const lines = String(markdown).split('\n');
  const wanted = `## ${heading}`;
  const start = lines.findIndex((line) => line.replace(/\s+$/, '') === wanted);
  if (start === -1) throw new Error(`领域地图里没有「${heading}」这一节，先补地图再建笔记`);

  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^##\s/.test(lines[index])) { end = index; break; }
  }

  const section = lines.slice(start + 1, end);
  const existing = new RegExp(`\\[\\[${escapeRegExp(name)}(?:[|#][^\\]]*)?\\]\\]`);
  if (section.some((line) => existing.test(line))) return markdown;

  const entry = `- [ ] [[${name}]]`;
  let lastItem = -1;
  for (let index = 0; index < section.length; index += 1) {
    if (/^\s*-\s+\[[ xX]\]\s+\[\[/.test(section[index])) lastItem = index;
  }

  if (lastItem >= 0) {
    lines.splice(start + 1 + lastItem + 1, 0, entry);
  } else {
    const afterHeading = start + 1;
    const at = (lines[afterHeading] ?? '').trim() === '' ? afterHeading + 1 : afterHeading;
    lines.splice(at, 0, entry);
    if (at + 1 < lines.length && (lines[at + 1] ?? '').trim() !== '') lines.splice(at + 1, 0, '');
  }
  return lines.join('\n');
}

const noteIndex = (root) => {
  const base = path.join(root, NOTES_DIR);
  const byName = new Map();
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '模板') visit(full);
      } else if (entry.name.endsWith('.md')) {
        const name = entry.name.replace(/\.md$/i, '');
        if (!byName.has(name)) byName.set(name, full);
      }
    }
  };
  if (fs.existsSync(base)) visit(base);
  return byName;
};

/** 地图主题 → { domain: 笔记所在文件夹, heading: 地图小节标题 }。 */
export function topicChoices(root = DEFAULT_ROOT) {
  const mapText = fs.readFileSync(path.join(root, MAP_FILE), 'utf8');
  const { topics } = parseMap(mapText);
  const byName = noteIndex(root);
  const choices = [];
  const seen = new Set();
  for (const topic of topics) {
    let domain = topic.name;
    for (const name of topic.notes) {
      const full = byName.get(name);
      if (full === undefined) continue;
      const rel = path.relative(path.join(root, DOMAIN_DIR), full);
      if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
      const parts = rel.split(path.sep);
      if (parts.length > 1) { domain = parts[0]; break; }
    }
    if (seen.has(domain)) continue;
    seen.add(domain);
    choices.push({ domain, heading: topic.name });
  }
  return choices;
}

const relativeTo = (root, full) => path.relative(root, full).split(path.sep).join('/');

const readMarkdown = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};

/** 同一集合里按 slug 查重：两个不同标题也可能生成同一个网址。 */
const findSlugConflict = (root, kind, id) => {
  const base = path.join(root, kind === 'article' ? ARTICLES_DIR : NOTES_DIR);
  const conflicts = [];
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '模板') visit(full);
        continue;
      }
      if (!entry.name.endsWith('.md')) continue;
      const name = entry.name.replace(/\.md$/i, '');
      const existing = frontmatterSlug(readMarkdown(full))?.trim() || slug(name);
      if (existing === id) conflicts.push(relativeTo(root, full));
    }
  };
  if (fs.existsSync(base)) visit(base);
  return conflicts;
};

/** 创建文件；返回 { file, mapUpdated }，file 是仓库内相对路径。 */
export function createContent({
  root = DEFAULT_ROOT,
  kind,
  type = 'concept',
  title,
  date = today(),
  domain = null,
  heading = null,
}) {
  const name = safeFileName(title);
  const display = String(title).trim();

  const id = slug(name);

  if (kind === 'article') {
    const target = path.join(root, ARTICLES_DIR, `${name}.md`);
    if (fs.existsSync(target)) throw new Error(`文件已存在：${relativeTo(root, target)}`);
    const conflict = findSlugConflict(root, 'article', id);
    if (conflict.length > 0) throw new Error(`网址冲突：${conflict[0]} 已经生成 articles/${id}/，请改标题或填 slug`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, renderArticleTemplate({ title: display, date }), 'utf8');
    return { file: relativeTo(root, target), mapUpdated: false };
  }

  if (kind !== 'note') throw new Error('kind 只能是 note 或 article');
  const noteType = NOTE_TYPES.find((item) => item.key === type);
  if (noteType === undefined) throw new Error(`未知的笔记类型：${type}`);
  const template = fs.readFileSync(path.join(root, NOTES_DIR, '模板', noteType.template), 'utf8');

  if (domain === null) {
    const target = path.join(root, INBOX_DIR, `${name}.md`);
    if (fs.existsSync(target)) throw new Error(`文件已存在：${relativeTo(root, target)}`);
    const conflict = findSlugConflict(root, 'note', id);
    if (conflict.length > 0) throw new Error(`网址冲突：${conflict[0]} 已经生成 notes/${id}/，请改标题或填 slug`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, renderNoteTemplate(template, { title: display, date, domain: null }), 'utf8');
    return { file: relativeTo(root, target), mapUpdated: false };
  }

  const mapPath = path.join(root, MAP_FILE);
  const mapText = fs.readFileSync(mapPath, 'utf8');
  const mapHeading = heading ?? topicChoices(root).find((choice) => choice.domain === domain)?.heading ?? null;
  if (mapHeading === null) throw new Error(`领域地图里没有主题「${domain}」`);
  const nextMap = insertMapEntry(mapText, mapHeading, name);
  const target = path.join(root, DOMAIN_DIR, domain, `${name}.md`);
  if (fs.existsSync(target)) throw new Error(`文件已存在：${relativeTo(root, target)}`);
  const conflict = findSlugConflict(root, 'note', id);
  if (conflict.length > 0) throw new Error(`网址冲突：${conflict[0]} 已经生成 notes/${id}/，请改标题或填 slug`);

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, renderNoteTemplate(template, { title: display, date, domain }), 'utf8');
  const mapUpdated = nextMap !== mapText;
  if (mapUpdated) fs.writeFileSync(mapPath, nextMap, 'utf8');
  return { file: relativeTo(root, target), mapUpdated };
}

const USAGE = [
  '用法：pnpm new',
  '',
  '交互式创建一篇笔记或文章：',
  '  1. 选笔记或文章；',
  '  2. 输入标题（标题直接作为文件名）；',
  '  3. 笔记再选模板类型与主题；主题笔记自动填 domain、放进主题文件夹',
  '     并登记领域地图，选收件箱则作为草稿；文章直接生成骨架。',
  '',
  '标题里不能有 [ ] # |（会破坏双链）；重名会直接报错。',
  '',
].join('\n');

async function choose(rl, output, question, options, defaultIndex) {
  output.write(`\n${question}\n`);
  options.forEach((option, index) => {
    output.write(`  ${index + 1}) ${option.label}${index === defaultIndex ? '（默认）' : ''}\n`);
  });
  for (;;) {
    const raw = (await rl.question('> ')).trim();
    const index = raw === '' ? defaultIndex : Number(raw) - 1;
    if (Number.isInteger(index) && index >= 0 && index < options.length) return options[index].value;
    output.write(`请输入 1–${options.length}。\n`);
  }
}

async function askTitle(rl, output) {
  for (;;) {
    const raw = (await rl.question('\n标题: ')).trim();
    try {
      safeFileName(raw);
      return raw;
    } catch (error) {
      output.write(`\n${error.message}\n`);
    }
  }
}

export async function runCli({ root = DEFAULT_ROOT, input = process.stdin, output = process.stdout } = {}) {
  const rl = readline.createInterface({ input, output });
  try {
    const kind = await choose(rl, output, '新建什么？', [
      { label: '笔记', value: 'note' },
      { label: '文章', value: 'article' },
    ], 0);
    const title = await askTitle(rl, output);

    if (kind === 'article') {
      const result = createContent({ root, kind: 'article', title });
      output.write(`\n已创建 ${result.file}\n下一步：填充内容，然后 pnpm build。\n`);
      return result;
    }

    const type = await choose(
      rl, output, '笔记类型：',
      NOTE_TYPES.map((item) => ({ label: item.label, value: item.key })),
      0,
    );
    const topics = topicChoices(root).map((choice) => ({
      label: choice.domain === choice.heading ? choice.domain : `${choice.domain}（地图：${choice.heading}）`,
      value: choice,
    }));
    const placement = await choose(
      rl, output, '放到哪个主题？',
      [...topics, { label: '收件箱（草稿）', value: null }],
      topics.length,
    );

    const result = createContent({
      root, kind: 'note', type, title,
      domain: placement === null ? null : placement.domain,
      heading: placement === null ? null : placement.heading,
    });
    output.write(`\n已创建 ${result.file}\n`);
    if (placement === null) output.write('这是草稿（收件箱/），不会发布。\n');
    else if (result.mapUpdated) output.write(`已登记领域地图：${placement.heading}\n`);
    output.write('下一步：填充内容，然后 pnpm build。\n');
    return result;
  } finally {
    rl.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(USAGE);
    return;
  }
  await runCli();
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(`错误：${error.message}`);
    process.exitCode = 1;
  });
}
