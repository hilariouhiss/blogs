// 脱敏扫描：构建前读 src/content/ 下的 Markdown，按设计文档 6.6 的规则找密钥样式
// 与内网地址。命中就打印“文件:行 规则”，退出码 1，由所有者决定删掉还是写进
// scan-secrets.allow（每行“路径:行号 原因”，进了白名单的命中照打印但不让构建失败）。
//
// 不查十六进制常量（0xE000ED04 这类寄存器地址是笔记的正文），也不查普通网址。
//
// 用法：node scripts/build/scan-secrets.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

// 规则写成正则本身；规则名就是正则的源码，构建日志里能直接看出查的是什么。
export const RULES = [
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /password\s*[:=]/,
  /passwd\s*[:=]/,
  /token\s*[:=]/,
  /secret\s*[:=]/,
  /Bearer [A-Za-z0-9._-]{20,}/,
  /ghp_[A-Za-z0-9]{36}/,
  /192\.168\.\d+\.\d+/,
  /10\.\d+\.\d+\.\d+/,
  /172\.(1[6-9]|2\d|3[01])\.\d+\.\d+/,
  /\.local\b/,
].map((pattern) => ({ name: pattern.source, pattern }));

/** 一行里每条规则最多报一次；返回按行号、规则顺序排列的命中。 */
export function scanText(text) {
  const hits = [];
  const lines = text.split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    for (const rule of RULES) {
      if (rule.pattern.test(line)) hits.push({ line: index + 1, rule: rule.name });
    }
  }
  return hits;
}

/**
 * scan-secrets.allow 的每一行：`路径:行号 原因`。空行与 # 开头的行跳过。
 * 返回 Map，key 是 `路径:行号`，value 是原因。
 */
export function parseAllowlist(text) {
  const allowed = new Map();
  const lines = text.split(/\r?\n/);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const match = line.match(/^(.+?):(\d+)\s+(.+)$/);
    if (match === null) {
      throw new Error(
        `scan-secrets.allow 第 ${index + 1} 行格式不对：应为「路径:行号 原因」，现在是「${line}」。`,
      );
    }
    const file = match[1].replace(/\\/g, '/');
    allowed.set(`${file}:${match[2]}`, match[3].trim());
  }
  return allowed;
}

/** 给一段文本的命中标上是否在允许名单里；file 用相对仓库根的正斜杠路径。 */
export function scanFileHits(file, text, allowed = new Map()) {
  const normalized = file.replace(/\\/g, '/');
  return scanText(text).map((hit) => {
    const reason = allowed.get(`${normalized}:${hit.line}`);
    return reason === undefined
      ? { file: normalized, ...hit, allowed: false }
      : { file: normalized, ...hit, allowed: true, reason };
  });
}

/** 递归收集目录下的 .md；以 . 开头的目录和文件（.obsidian、.trash）不扫。 */
const markdownFiles = (dir) => {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    if (entry.name.startsWith('.')) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return markdownFiles(full);
    return entry.name.endsWith('.md') ? [full] : [];
  });
};

// 扫描范围：src/content 下所有 .md，以及 src/data/about.md（如果有）。
export const scanTargets = (base = root) => {
  const files = markdownFiles(path.join(base, 'src', 'content'));
  const about = path.join(base, 'src', 'data', 'about.md');
  if (fs.existsSync(about)) files.push(about);
  return files.sort();
};

/**
 * 跑一遍扫描并返回退出码（0 干净、1 有致命命中、2 没有内容）。
 * 测试用 base 指向临时目录；log/error 可换成收集器，CLI 用 console。
 */
export function run({
  base = root,
  allowFile = path.join(base, 'scan-secrets.allow'),
  log = console.log,
  error = console.error,
} = {}) {
  const allowed = fs.existsSync(allowFile)
    ? parseAllowlist(fs.readFileSync(allowFile, 'utf8'))
    : new Map();

  const files = scanTargets(base);
  if (files.length === 0) {
    error('脱敏扫描：没有找到 src/content 下的 Markdown。');
    return 2;
  }

  const fatal = [];
  const permitted = [];
  for (const file of files) {
    const relative = path.relative(base, file).split(path.sep).join('/');
    const hits = scanFileHits(relative, fs.readFileSync(file, 'utf8'), allowed);
    for (const hit of hits) (hit.allowed ? permitted : fatal).push(hit);
  }

  for (const hit of permitted) {
    log(`${hit.file}:${hit.line} ${hit.rule}（白名单：${hit.reason}）`);
  }
  for (const hit of fatal) {
    error(`${hit.file}:${hit.line} ${hit.rule}`);
  }
  if (fatal.length > 0) {
    error(
      `脱敏扫描：${fatal.length} 处命中。删掉这些内容，或在 scan-secrets.allow 里写明路径、行号与原因。`,
    );
    return 1;
  }
  log(
    `脱敏扫描：${files.length} 个文件，${permitted.length > 0 ? `${permitted.length} 处已在白名单，` : ''}无新命中。`,
  );
  return 0;
}

const main = () => {
  process.exitCode = run();
};

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main();
}
