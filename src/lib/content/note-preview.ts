// 首页「先读这 6 篇」右边那张预览卡片要的三样东西：一句话、代码块里的字符画。
// 都从笔记的 Markdown 里取，不经过渲染：卡片只是首页上的一个示意，字号与行高跟正文不同。
// 纯函数，vitest 直接测。

const FRONTMATTER = /^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/;
const FENCE = /^[ \t]*(`{3,}|~{3,})[ \t]*([^\r\n]*)$/;

/** 去掉 frontmatter 后的正文。 */
const bodyOf = (markdown: string): string => markdown.replace(FRONTMATTER, '');

/** 行内标记去掉，留下字：预览卡片是一段纯文字。 */
const plainInline = (text: string): string =>
  text
    .replace(/\[\[([^\]|\n]+?)(?:#[^\]|\n]*)?(?:\|([^\]\n]*))?\]\]/g, (_m, target: string, alias?: string) => (alias ?? '').trim() || target.trim())
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(`+)([\s\S]*?)\1/g, '$2')
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,，。；：])/g, '$1$2')
    .replace(/\\([\\`*_{}\[\]()#+\-.!|>])/g, '$1');

/** 一句话：取到第一个句号、问号或感叹号为止。 */
export function firstSentence(text: string): string {
  const trimmed = plainInline(text).replace(/\s+/g, ' ').trim();
  if (trimmed === '') return '';
  const end = trimmed.search(/[。！？]/);
  return end === -1 ? trimmed : trimmed.slice(0, end + 1);
}

/**
 * `> [!summary]` 提示框里的正文。第一行是标记与标题，正文从下一行开始；
 * `[!summary] 正文` 写在同一行时那一行就是正文。
 */
export function summaryOf(markdown: string): string | undefined {
  const lines = bodyOf(markdown).split(/\r?\n/);
  const start = lines.findIndex((line) => /^>[ \t]?\[!summary\]/i.test(line.trim()));
  if (start === -1) return undefined;

  const quoted: string[] = [];
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index];
    if (!/^>/.test(line.trim())) break;
    quoted.push(line.trim().replace(/^>[ \t]?/, ''));
  }

  const first = quoted.shift() ?? '';
  const inline = first.replace(/^\[!summary\]/i, '').trim();
  const body = quoted.filter((line) => line.trim() !== '').join(' ').trim();
  if (body !== '') return body;
  // `[!summary] 正文` 写在一行时那一行就是正文；只写了类型或「一句话」标题时没有正文。
  return inline === '' || inline === '一句话' ? undefined : inline;
}

/**
 * 笔记里第一个没标语言的代码块。笔记用这种块画字符图（栈、寄存器、时序），
 * 首页的预览卡片把「FreeRTOS 任务切换」那篇的栈图照原样排出来。
 */
export function firstDiagramOf(markdown: string): string | undefined {
  const lines = bodyOf(markdown).split(/\r?\n/);
  let open: { char: string; length: number } | undefined;
  let buffer: string[] = [];

  for (const line of lines) {
    const marker = line.match(FENCE);
    if (open === undefined) {
      if (marker === null) continue;
      const info = marker[2].trim();
      // 标了语言的块（c、asm、sh）跳过；空 info 才是字符画。
      open = info === '' ? { char: marker[1][0], length: marker[1].length } : { char: '', length: 0 };
      buffer = [];
      continue;
    }
    if (open.char === '') {
      // 跳过一个有语言的块，直到它的结束行。
      if (marker !== null) open = undefined;
      continue;
    }
    if (
      marker !== null &&
      marker[1][0] === open.char &&
      marker[1].length >= open.length &&
      marker[2].trim() === ''
    ) {
      return buffer.join('\n').replace(/\s+$/, '');
    }
    buffer.push(line);
  }
  return undefined;
}

/** frontmatter 里的日期（简单标量）。 */
export function frontmatterDate(markdown: string, key = 'created'): string | undefined {
  const frontmatter = markdown.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  if (frontmatter === undefined) return undefined;
  return frontmatter.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'))?.[1]?.trim() || undefined;
}
