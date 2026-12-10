// 笔记维护：move 换主题/收件箱，rename 改文件名并同步地图与全站双链。
// 两条命令都复用 new-content.mjs 的路径常量、主题推导与 frontmatter 写入。
//
// 用法：pnpm move [笔记名] [--domain 主题 | --inbox]
//       pnpm rename [旧笔记名] [新标题]
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DOMAIN_DIR, INBOX_DIR, MAP_FILE, NOTES_DIR,
  insertMapEntry, safeFileName, setFrontmatterField, topicChoices,
} from './new-content.mjs';
import { frontmatterSlug, slug } from '../../src/lib/content/slug.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(here, '..');

const relativeTo = (root, full) => path.relative(root, full).split(path.sep).join('/');
const read = (file) => fs.readFileSync(file, 'utf8');

const walkMarkdown = (base, { skipTemplates = false } = {}) => {
  const files = [];
  if (!fs.existsSync(base)) return files;
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (skipTemplates && entry.name === '模板') continue;
        visit(full);
        continue;
      }
      if (entry.name.endsWith('.md')) files.push(full);
    }
  };
  visit(base);
  return files;
};

const noteFiles = (root) => walkMarkdown(path.join(root, NOTES_DIR), { skipTemplates: true });
const contentFiles = (root) => walkMarkdown(path.join(root, 'src/content'), { skipTemplates: true });

export function listNotes(root = DEFAULT_ROOT) {
  return noteFiles(root)
    .map((full) => ({ name: path.basename(full, '.md'), file: relativeTo(root, full) }))
    .sort((left, right) => left.file.localeCompare(right.file, 'zh'));
}

export function findNote(root = DEFAULT_ROOT, name) {
  const wanted = String(name ?? '').replace(/\.md$/i, '').trim();
  if (wanted === '') throw new Error('笔记名不能为空');
  const matches = noteFiles(root).filter((full) => path.basename(full, '.md') === wanted);
  if (matches.length === 0) throw new Error(`找不到笔记「${wanted}」`);
  if (matches.length > 1) throw new Error(`有多篇同名笔记：${matches.map((full) => relativeTo(root, full)).join('、')}`);
  const abs = matches[0];
  return { name: wanted, abs, file: relativeTo(root, abs), markdown: read(abs) };
}

const setDomain = (markdown, domain) =>
  domain ? setFrontmatterField(markdown, 'domain', domain) : markdown.replace(/^domain:[^\r\n]*\r?\n/m, '');

/** 从领域地图删掉这篇的所有条目，返回是否有人勾过。 */
export function removeMapEntry(markdown, name) {
  let checked = false;
  const lines = String(markdown).split('\n').filter((line) => {
    const match = line.match(/^\s*-\s+\[([ xX])\]\s+\[\[([^\]|#]+)/);
    if (match === null) return true;
    const target = match[2].trim().split('/').pop();
    if (target !== name) return true;
    if (match[1].toLowerCase() === 'x') checked = true;
    return false;
  });
  return { text: lines.join('\n'), checked };
}

export function moveNote({ root = DEFAULT_ROOT, name, domain = null, heading = null }) {
  const note = findNote(root, name);
  const targetDir = domain ? path.join(root, DOMAIN_DIR, domain) : path.join(root, INBOX_DIR);
  const targetAbs = path.join(targetDir, `${note.name}.md`);
  if (targetAbs === note.abs) return { from: note.file, to: note.file, mapUpdated: false };
  if (fs.existsSync(targetAbs)) throw new Error(`目标已存在：${relativeTo(root, targetAbs)}`);

  const mapPath = path.join(root, MAP_FILE);
  const mapText = read(mapPath);
  const removed = removeMapEntry(mapText, note.name);
  let nextMap = removed.text;
  if (domain) {
    const choice = topicChoices(root).find((item) => item.domain === domain);
    const mapHeading = heading ?? choice?.heading ?? null;
    if (mapHeading === null) throw new Error(`领域地图里没有主题「${domain}」`);
    nextMap = insertMapEntry(nextMap, mapHeading, note.name, { checked: removed.checked });
  }

  const content = setDomain(note.markdown, domain);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(targetAbs, content, 'utf8');
  fs.unlinkSync(note.abs);
  const mapUpdated = nextMap !== mapText;
  if (mapUpdated) fs.writeFileSync(mapPath, nextMap, 'utf8');
  return { from: note.file, to: relativeTo(root, targetAbs), mapUpdated };
}

const frontmatterTitleOf = (markdown) => {
  const block = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
  if (block === undefined) return null;
  let value = block.match(/^title:[ \t]*(.*)$/m)?.[1]?.trim();
  if (!value || value.startsWith('#')) return null;
  const quoted = value.match(/^(['"])([\s\S]*)\1$/);
  if (quoted) value = quoted[2];
  return value.trim() || null;
};

const updateTitle = (markdown, oldName, title) => {
  const oldTitle = frontmatterTitleOf(markdown) ?? oldName;
  const hasFrontmatterTitle = frontmatterTitleOf(markdown) !== null;
  let text = markdown;
  if (hasFrontmatterTitle) text = text.replace(/^title:[^\r\n]*$/m, `title: ${JSON.stringify(title)}`);
  const heading = text.match(/^#[ \t]+(.+)$/m);
  if (heading !== null && (!hasFrontmatterTitle || heading[1].trim() === oldTitle)) {
    text = text.replace(/^#[ \t]+.+$/m, `# ${title}`);
  }
  return text;
};

/** 只替换代码块与行内代码之外的双链，返回替换次数。 */
export function replaceWikiLinks(markdown, oldName, newName) {
  let count = 0;
  let fence = null;
  const lines = String(markdown).split('\n').map((line) => {
    const fenceMark = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence !== null) {
      if (fenceMark !== null && fenceMark[1][0] === fence[0] && fenceMark[1].length >= fence.length) fence = null;
      return line;
    }
    if (fenceMark !== null) {
      fence = fenceMark[1];
      return line;
    }
    const parts = line.split('`');
    for (let index = 0; index < parts.length; index += 2) {
      parts[index] = parts[index].replace(/\[\[([^\[\]]+)\]\]/g, (match, inner) => {
        const bar = inner.indexOf('|');
        const beforeAlias = bar === -1 ? inner : inner.slice(0, bar);
        const alias = bar === -1 ? '' : inner.slice(bar);
        const hash = beforeAlias.indexOf('#');
        const target = hash === -1 ? beforeAlias : beforeAlias.slice(0, hash);
        const heading = hash === -1 ? '' : beforeAlias.slice(hash);
        const slash = target.lastIndexOf('/');
        const name = (slash === -1 ? target : target.slice(slash + 1)).trim();
        if (name !== oldName) return match;
        count += 1;
        return `[[${slash === -1 ? '' : target.slice(0, slash + 1)}${newName}${heading}${alias}]]`;
      });
    }
    return parts.join('`');
  });
  return { text: lines.join('\n'), count };
}

export function renameNote({ root = DEFAULT_ROOT, name, title }) {
  const note = findNote(root, name);
  const clean = safeFileName(title);
  const display = String(title).trim();
  if (clean === note.name) throw new Error('新标题和旧文件名相同');
  const targetAbs = path.join(path.dirname(note.abs), `${clean}.md`);
  if (fs.existsSync(targetAbs)) throw new Error(`文件已存在：${relativeTo(root, targetAbs)}`);

  const wanted = slug(clean);
  for (const full of noteFiles(root)) {
    if (full === note.abs) continue;
    const existing = frontmatterSlug(read(full))?.trim() || slug(path.basename(full, '.md'));
    if (existing === wanted) throw new Error(`网址冲突：${relativeTo(root, full)} 已经生成 notes/${wanted}/`);
  }

  let links = 0;
  let content = updateTitle(note.markdown, note.name, display);
  const self = replaceWikiLinks(content, note.name, clean);
  content = self.text;
  links += self.count;

  const changes = [];
  for (const full of contentFiles(root)) {
    if (full === note.abs) continue;
    const before = read(full);
    const after = replaceWikiLinks(before, note.name, clean);
    if (after.text !== before) {
      changes.push({ file: full, text: after.text });
      links += after.count;
    }
  }

  fs.writeFileSync(targetAbs, content, 'utf8');
  fs.unlinkSync(note.abs);
  for (const change of changes) fs.writeFileSync(change.file, change.text, 'utf8');
  return { from: note.file, to: relativeTo(root, targetAbs), files: changes.length, links };
}

const USAGE = [
  '用法：',
  '  pnpm move [笔记名] [--domain 主题 | --inbox]',
  '  pnpm rename [旧笔记名] [新标题]',
  '',
  '不带参数时列出笔记让你选。move 会改 domain、移文件并维护领域地图；',
  'rename 会改文件名、标题、地图与全站双链（代码块和行内代码不动）。',
  '',
].join('\n');

const choose = async (rl, output, question, options, defaultIndex = 0) => {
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
};

const parseFlags = (rest, { allowDomain }) => {
  const positionals = [];
  let domain = null;
  let inbox = false;
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (allowDomain && arg === '--inbox') { inbox = true; continue; }
    if (allowDomain && arg === '--domain') {
      const value = rest[index + 1];
      if (value === undefined || value.startsWith('--')) throw new Error('--domain 需要主题名');
      domain = value;
      index += 1;
      continue;
    }
    positionals.push(arg);
  }
  if (inbox && domain !== null) throw new Error('--domain 与 --inbox 只能选一个');
  return { positionals, domain, inbox };
};

const pickNote = async (rl, output, root) => {
  const notes = listNotes(root);
  if (notes.length === 0) throw new Error('没有可维护的笔记');
  return choose(rl, output, '选择笔记：', notes.map((note) => ({ label: note.name, value: note.name })), 0);
};

export async function runMove(rest, { root = DEFAULT_ROOT, input = process.stdin, output = process.stdout } = {}) {
  const flags = parseFlags(rest, { allowDomain: true });
  if (flags.help) { output.write(USAGE); return null; }
  const rl = readline.createInterface({ input, output });
  try {
    let name = flags.positionals.join(' ').trim();
    if (name === '') name = await pickNote(rl, output, root);
    let domain = flags.domain;
    let heading = null;
    if (!flags.inbox && domain === null) {
      const topics = topicChoices(root);
      const value = await choose(
        rl, output, '移到哪个主题？',
        [
          ...topics.map((choice) => ({
            label: choice.domain === choice.heading ? choice.domain : `${choice.domain}（地图：${choice.heading}）`,
            value: choice,
          })),
          { label: '收件箱（草稿）', value: null },
        ],
        topics.length,
      );
      if (value !== null) { domain = value.domain; heading = value.heading; }
    }
    const result = moveNote({ root, name, domain, heading });
    output.write(`\n已移动 ${result.from}\n     -> ${result.to}\n`);
    if (domain === null) output.write('现在在收件箱，按草稿处理。\n');
    else if (result.mapUpdated) output.write(`已更新领域地图：${heading ?? domain}\n`);
    return result;
  } finally {
    rl.close();
  }
}

export async function runRename(rest, { root = DEFAULT_ROOT, input = process.stdin, output = process.stdout } = {}) {
  const flags = parseFlags(rest, { allowDomain: false });
  if (flags.help) { output.write(USAGE); return null; }
  const rl = readline.createInterface({ input, output });
  try {
    let name = flags.positionals[0] ?? '';
    if (name === '') name = await pickNote(rl, output, root);
    let title = flags.positionals.slice(1).join(' ').trim();
    if (title === '') title = (await rl.question('\n新标题: ')).trim();
    const result = renameNote({ root, name, title });
    output.write(`\n已重命名 ${result.from}\n       -> ${result.to}\n`);
    output.write(`更新了 ${result.files} 个文件里的 ${result.links} 处双链。\n`);
    return result;
  } finally {
    rl.close();
  }
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (command === undefined || command === '--help' || command === '-h') {
    process.stdout.write(USAGE);
    return;
  }
  if (command === 'move') await runMove(rest);
  else if (command === 'rename') await runRename(rest);
  else throw new Error(`未知命令：${command}`);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(`错误：${error.message}`);
    process.exitCode = 1;
  });
}
