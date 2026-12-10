// 新建笔记/文章向导：读 src/content/notes/模板/ 的四套模板，填好标题、日期与可选属性，
// 主题笔记自动放进主题文件夹并登记领域地图；收件箱当草稿；文章生成简单骨架。
//
// 用法：pnpm new（交互）或 pnpm new "标题" --type concept --domain RTOS（参数）。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parseMap } from '../../src/lib/content/map.ts';
import { frontmatterSlug, slug } from '../../src/lib/content/slug.ts';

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

/** 逗号分隔的标签（中英文逗号都认），去重、去空。 */
export function parseTags(value) {
  if (value === undefined || value === null) return [];
  return [...new Set(String(value).split(/[,，]/).map((tag) => tag.trim()).filter(Boolean))];
}

const sanitizeValue = (value) => String(value).replace(/\s+/g, ' ').trim();

/** 替换或插入一条 `key: value`；value 为空时不动模板。 */
export const setFrontmatterField = (text, key, value) => {
  if (value === undefined || value === null || String(value).trim() === '') return text;
  const line = `${key}: ${sanitizeValue(value)}`;
  const pattern = new RegExp(`^${key}:[^\\r\\n]*$`, 'm');
  if (pattern.test(text)) return text.replace(pattern, line);
  if (/^type:[^\r\n]*$/m.test(text)) {
    return text.replace(/^type:[^\r\n]*$/m, (match) => `${match}\n${line}`);
  }
  return text.replace(/^---(\r?\n)/, `---$1${line}$1`);
};

/** 填笔记模板：标题、日期、domain 与可选属性。 */
export function renderNoteTemplate(template, {
  title, date, domain, tags = [], status, source, platform, sourceType,
}) {
  let text = String(template).replaceAll('{{title}}', title).replaceAll('{{date:YYYY-MM-DD}}', date);
  if (domain) text = setFrontmatterField(text, 'domain', domain);
  else text = text.replace(/^domain:[^\r\n]*\r?\n/m, '');
  if (tags.length > 0) text = setFrontmatterField(text, 'tags', `[${tags.map((tag) => JSON.stringify(tag)).join(', ')}]`);
  text = setFrontmatterField(text, 'status', status);
  text = setFrontmatterField(text, 'source', source);
  text = setFrontmatterField(text, 'platform', platform);
  text = setFrontmatterField(text, 'source_type', sourceType);
  return text;
}

/** 文章骨架：日期、标题、标签、一句话摘要提示、正文占位。 */
export function renderArticleTemplate({ title, date, tags = [] }) {
  let text = [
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
  if (tags.length > 0) text = setFrontmatterField(text, 'tags', `[${tags.map((tag) => JSON.stringify(tag)).join(', ')}]`);
  return text;
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 在领域地图的某个 `## 小节` 末尾插入 `- [ ] [[文件名]]`；已有同名条目就不重复。 */
export function insertMapEntry(markdown, heading, name, { checked = false } = {}) {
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

  const entry = `- [${checked ? 'x' : ' '}] [[${name}]]`;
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

/** 创建文件；返回 { file, mapUpdated, heading }。 */
export function createContent({
  root = DEFAULT_ROOT,
  kind,
  type = 'concept',
  title,
  date = today(),
  domain = null,
  heading = null,
  tags = [],
  status,
  source,
  platform,
  sourceType,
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
    fs.writeFileSync(target, renderArticleTemplate({ title: display, date, tags }), 'utf8');
    return { file: relativeTo(root, target), mapUpdated: false, heading: null };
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
    fs.writeFileSync(target, renderNoteTemplate(template, {
      title: display, date, domain: null, tags, status, source, platform, sourceType,
    }), 'utf8');
    return { file: relativeTo(root, target), mapUpdated: false, heading: null };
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
  fs.writeFileSync(target, renderNoteTemplate(template, {
    title: display, date, domain, tags, status, source, platform, sourceType,
  }), 'utf8');
  const mapUpdated = nextMap !== mapText;
  if (mapUpdated) fs.writeFileSync(mapPath, nextMap, 'utf8');
  return { file: relativeTo(root, target), mapUpdated, heading: mapHeading };
}

/** 解析命令行；返回 { mode: 'wizard'|'create'|'help', ... }。 */
export function parseOptions(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      type: { type: 'string' },
      domain: { type: 'string' },
      tags: { type: 'string' },
      status: { type: 'string' },
      source: { type: 'string' },
      platform: { type: 'string' },
      'source-type': { type: 'string' },
      article: { type: 'boolean' },
      inbox: { type: 'boolean' },
      open: { type: 'boolean' },
      'no-open': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  const title = positionals.join(' ').trim();
  const tags = parseTags(values.tags);
  const open = values.open ? true : values['no-open'] ? false : undefined;
  if (values.open && values['no-open']) throw new Error('--open 与 --no-open 不能同时用');
  if (values.help) return { mode: 'help', open };

  const createFlags = ['type', 'domain', 'tags', 'status', 'source', 'platform', 'source-type'];
  if (values.article) {
    for (const key of ['type', 'domain', 'inbox', 'status', 'source', 'platform', 'source-type']) {
      if (values[key] !== undefined) throw new Error(`文章不支持 --${key}`);
    }
    const hasTitle = title !== '' || tags.length > 0;
    if (!hasTitle) return { mode: 'wizard', kind: 'article', open };
    if (title === '') throw new Error('参数模式需要标题；不带参数则进入向导');
    return { mode: 'create', kind: 'article', title, tags, open };
  }

  if (values.domain !== undefined && values.inbox) throw new Error('--domain 与 --inbox 只能选一个');
  const hasCreateArgs = title !== '' || values.inbox || createFlags.some((key) => values[key] !== undefined);
  if (!hasCreateArgs) return { mode: 'wizard', kind: 'note', open };
  if (title === '') throw new Error('参数模式需要标题；不带参数则进入向导');
  return {
    mode: 'create', kind: 'note', title,
    type: values.type ?? 'concept',
    domain: values.domain ?? null,
    inbox: Boolean(values.inbox) || values.domain === undefined,
    tags, status: values.status, source: values.source, platform: values.platform,
    sourceType: values['source-type'], open,
  };
}

const USAGE = [
  '用法：',
  '  pnpm new                                交互式创建',
  '  pnpm new "标题" [选项]                   参数式创建',
  '  pnpm new --help',
  '',
  '选项：',
  '  --article              创建文章（不能带类型/主题）',
  '  --type <concept|source|project|troubleshoot>',
  '  --domain <主题>        放进该主题并登记领域地图（否则进收件箱）',
  '  --inbox                放进收件箱（草稿）',
  '  --tags <a,b>           标签，逗号分隔',
  '  --status <状态>        写 status',
  '  --source <来源>        写 source',
  '  --platform <平台>      写 platform',
  '  --source-type <类型>   写 source_type',
  '  --open                 创建后打开编辑器（参数模式）',
  '  --no-open              不打开（向导默认打开）',
  '  -h, --help             显示本帮助',
  '',
  '标题里不能有 [ ] # |（会破坏双链）；重名会直接报错。',
  '',
].join('\n');

const openInEditor = (absolute) => {
  const configured = (process.env.VISUAL || process.env.EDITOR || 'code').trim();
  const [command, ...args] = configured.split(/\s+/);
  if (!command) return false;
  try {
    const result = process.platform === 'win32'
      ? spawnSync([command, ...args, `"${absolute}"`].join(' '), { stdio: 'inherit', shell: true })
      : spawnSync(command, [...args, absolute], { stdio: 'inherit' });
    return !result.error && result.status === 0;
  } catch {
    return false;
  }
};

const openCreated = (root, file, output) => {
  if (openInEditor(path.resolve(root, file))) output.write('已在编辑器中打开。\n');
  else output.write(`没打开编辑器；手动打开：${file}\n`);
};

const report = (result, kind, output) => {
  output.write(`\n已创建 ${result.file}\n`);
  if (kind === 'note' && result.heading === null) output.write('这是草稿（收件箱/），不会发布。\n');
  else if (result.mapUpdated) output.write(`已登记领域地图：${result.heading}\n`);
  output.write('下一步：填充内容，然后 pnpm build。\n');
};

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

async function askTags(rl) {
  return parseTags(await rl.question('\n标签（逗号分隔，可留空）: '));
}

export async function runCli({
  root = DEFAULT_ROOT, input = process.stdin, output = process.stdout, args = process.argv.slice(2),
} = {}) {
  const options = parseOptions(args);
  if (options.mode === 'help') {
    output.write(USAGE);
    return null;
  }

  if (options.mode === 'create') {
    const result = createContent({
      root,
      kind: options.kind,
      type: options.type ?? 'concept',
      title: options.title,
      domain: options.kind === 'note' ? (options.inbox ? null : options.domain) : null,
      tags: options.tags,
      status: options.status,
      source: options.source,
      platform: options.platform,
      sourceType: options.sourceType,
    });
    report(result, options.kind, output);
    if (options.open === true) openCreated(root, result.file, output);
    return result;
  }

  const rl = readline.createInterface({ input, output });
  try {
    const kind = options.kind === 'article' ? 'article' : await choose(rl, output, '新建什么？', [
      { label: '笔记', value: 'note' },
      { label: '文章', value: 'article' },
    ], 0);
    const title = await askTitle(rl, output);

    if (kind === 'article') {
      const tags = await askTags(rl);
      const result = createContent({ root, kind: 'article', title, tags });
      report(result, 'article', output);
      if (options.open === true || (options.open !== false && process.stdin.isTTY)) openCreated(root, result.file, output);
      return result;
    }

    const type = await choose(rl, output, '笔记类型：', NOTE_TYPES.map((item) => ({ label: item.label, value: item.key })), 0);
    const topics = topicChoices(root).map((choice) => ({
      label: choice.domain === choice.heading ? choice.domain : `${choice.domain}（地图：${choice.heading}）`,
      value: choice,
    }));
    const placement = await choose(rl, output, '放到哪个主题？', [...topics, { label: '收件箱（草稿）', value: null }], topics.length);
    const tags = await askTags(rl);

    const result = createContent({
      root, kind: 'note', type, title, tags,
      domain: placement === null ? null : placement.domain,
      heading: placement === null ? null : placement.heading,
    });
    report(result, 'note', output);
    if (options.open === true || (options.open !== false && process.stdin.isTTY)) openCreated(root, result.file, output);
    return result;
  } finally {
    rl.close();
  }
}

async function main() {
  await runCli();
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(`错误：${error.message}`);
    process.exitCode = 1;
  });
}
