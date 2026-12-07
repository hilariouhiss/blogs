// 内容标识：文件名 → 网址里的 id，以及草稿判断。
// 规则见设计文档 6.1：全小写；汉字、a-z、0-9 保留；其余字符变成 `-`；
// 连续的 `-` 合成一个；去掉首尾的 `-`。
// 这里只放不依赖 Astro 的纯函数，好让 vitest 直接测；content.config.ts 再导出一次。

const KEEP = /[\p{Script=Han}a-z0-9]/u;

export function slug(text: string): string {
  let id = '';
  for (const char of text.toLowerCase()) {
    id += KEEP.test(char) ? char : '-';
  }
  return id.replace(/-+/g, '-').replace(/^-|-$/g, '');
}

const fileNameOf = (file: string): string => {
  const normalized = file.replace(/\\/g, '/');
  return normalized.slice(normalized.lastIndexOf('/') + 1).replace(/\.md$/i, '');
};

// 文件 → id：属性里写的 slug 优先（原样用，trim 后），否则文件名过 slug()。
export function entryId(file: string, pinned?: unknown): string {
  if (typeof pinned === 'string' && pinned.trim() !== '') return pinned.trim();
  return slug(fileNameOf(file));
}

const frontmatterOf = (markdown: string): string | undefined =>
  markdown.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];

/**
 * 从 Markdown 里读 frontmatter 的 slug 标量。只认简单写法（`slug: 值`，
 * 引号可去，行内注释可去）；网站自己的内容都是这种写法，够构建前的重名检查用。
 */
export function frontmatterSlug(markdown: string): string | undefined {
  const frontmatter = frontmatterOf(markdown);
  if (frontmatter === undefined) return undefined;
  let value = frontmatter.match(/^slug:[ \t]*(.*)$/m)?.[1]?.trim();
  if (!value || value.startsWith('#')) return undefined;
  const quoted = value.match(/^(['"])([\s\S]*)\1$/);
  if (quoted) value = quoted[2].trim();
  else value = value.replace(/[ \t]+#.*$/, '').trim();
  return value || undefined;
}

/**
 * 一组笔记／文章文件的 id 表，key 是传进来的文件路径。
 * 不同文件夹里的同名文件、或不同文件写了同一个 slug，都会得到同一个 id，
 * 这里直接抛错，不让构建悄悄覆盖。
 */
export function buildIds(files: { file: string; slug?: string }[]): Map<string, string> {
  const byId = new Map<string, string>();
  const ids = new Map<string, string>();
  for (const { file, slug: pinned } of files) {
    const id = entryId(file, pinned);
    const first = byId.get(id);
    if (first !== undefined) {
      throw new Error(`内容同名：${first} 与 ${file} 都生成标识「${id}」，请改名或填 slug 属性。`);
    }
    byId.set(id, file);
    ids.set(file, id);
  }
  return ids;
}

export function isDraft(fm: { draft?: boolean }, filePath: string): boolean {
  return fm.draft === true || filePath.replace(/\\/g, '/').includes('收件箱/');
}
