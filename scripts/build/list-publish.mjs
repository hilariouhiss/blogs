// 发布清单：按网站自己的规则（content.config.ts 的 glob 排除项 + draft 属性 +
// 收件箱视为草稿），列出 src/content 下哪些文件会出现在公开网站上、哪些不会。
// 不联网，也不改任何文件；第一次上线前连同脱敏扫描结果一起给所有者过目。
//
// 用法：node scripts/build/list-publish.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

const markdownFiles = (dir) => {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    // .obsidian、.trash 之类以 . 开头的路径不进任何清单：它们不是站点内容。
    if (entry.name.startsWith('.')) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return markdownFiles(full);
    return entry.name.endsWith('.md') ? [full] : [];
  });
};

// 只读 frontmatter 的 draft；收件箱由调用处按路径判断（笔记和文章一视同仁）。
const isDraft = (markdown) => {
  const frontmatter = markdown.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  if (frontmatter === undefined) return false;
  return /^draft:[ \t]*(?:true|"true"|'true')[ \t]*(?:#.*)?$/im.test(frontmatter);
};

/**
 * 返回 { public: { file }[], private: { file, reason }[] }，
 * file 是相对 base 的正斜杠路径。base 默认为仓库根；测试用临时目录。
 */
export function classify(base = root) {
  const contentDir = path.join(base, 'src', 'content');
  const files = markdownFiles(contentDir).sort();
  const result = { public: [], private: [] };
  for (const full of files) {
    const file = path.relative(base, full).split(path.sep).join('/');
    const relative = path.relative(contentDir, full).split(path.sep).join('/');
    const segments = relative.split('/');
    const markdown = fs.readFileSync(full, 'utf8');

    // 关于页的正文（src/content/about.md）随 /about/ 发布，不属于笔记/文章清单。
    if (relative === 'about.md') continue;

    let reason;
    if (segments[0] === 'notes') {
      const rest = segments.slice(1);
      if (rest[0] === '模板') reason = '模板目录';
      else if (rest.length === 1 && rest[0] === '首页.md') reason = '首页.md 不发布';
      else if (rest.includes('收件箱')) reason = '收件箱（草稿）';
      else if (isDraft(markdown)) reason = '草稿（draft: true）';
    } else if (segments[0] === 'articles') {
      // 与 src/lib/slug.ts 的 isDraft 一致：文章放在 收件箱/ 下同样不发布。
      if (segments.slice(1).includes('收件箱')) reason = '收件箱（草稿）';
      else if (isDraft(markdown)) reason = '草稿（draft: true）';
    } else {
      // 笔记、文章之外的内容集合不会被网站读取，等于不发布。
      reason = '不在内容集合里';
    }

    if (reason === undefined) result.public.push({ file });
    else result.private.push({ file, reason });
  }
  return result;
}

const main = () => {
  const { public: published, private: unpublished } = classify();
  console.log(`将公开（${published.length} 篇）：`);
  for (const { file } of published) console.log(`  ${file}`);
  console.log('');
  console.log(`不公开（${unpublished.length} 个）：`);
  for (const { file, reason } of unpublished) console.log(`  ${file}（${reason}）`);
};

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main();
}
