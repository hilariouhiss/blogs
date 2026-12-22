// 读领域地图（type: moc 的笔记）：哪些笔记属于哪个主题、按什么顺序读。
// 地图里每个主题是一节 `## 主题名`，下面用 `- [x] [[文件名]]` 或 `- [ ] [[文件名]]`
// 列出这个主题的笔记；`平台与工具链假设`、`还没覆盖的主题`、`使用说明` 三节不是主题。
// 这里只做纯文本解析，不依赖 Astro，构建前检查与页面都能直接用。

export interface MapTopic {
  /** `##` 标题去掉保留的三节之后的名字。 */
  name: string;
  /** 这一节里 `[[文件名]]` 的目标，按出现顺序，别名和 `#标题` 截掉。 */
  notes: string[];
}

export interface ParsedMap {
  topics: MapTopic[];
  /** 所有主题的笔记按阅读顺序摊平。 */
  order: string[];
}

/**
 * 不是主题的小节；地图里其余 `##` 都按主题算。
 * 地图这篇也带笔记的「开头三行」，所以比原来多两个名字。
 */
const NON_TOPICS = new Set([
  '平台与工具链假设',
  '还没覆盖的主题',
  '使用说明',
  '为什么重要',
  '适用条件',
]);

const HEADING = /^##[ \t]+(.+?)[ \t]*$/;
const TASK_LINK = /^-[ \t]+\[[ xX]\][ \t]+\[\[([^\]|#]+)/;
const FENCE = /^[ \t]*(`{3,}|~{3,})/;

/** 双链目标可以带路径和 `.md`（设计文档 6.1）；地图里统一只留文件名。 */
const noteName = (raw: string): string => {
  const trimmed = raw.trim();
  return trimmed.slice(trimmed.lastIndexOf('/') + 1).replace(/\.md$/i, '').trim();
};

/**
 * 解析领域地图的 Markdown。
 * 主题按 `##` 出现的顺序，笔记按勾选项出现的顺序；未勾选（`- [ ]`）也算，
 * 因为是否勾选只是所有者自己的进度标记。
 */
export function parseMap(markdown: string): ParsedMap {
  const topics: MapTopic[] = [];
  let current: MapTopic | undefined;
  let fence: { char: string; length: number } | undefined;

  for (const line of markdown.split(/\r?\n/)) {
    const fenceMark = line.match(FENCE);
    if (fence !== undefined) {
      if (
        fenceMark !== null &&
        fenceMark[1][0] === fence.char &&
        fenceMark[1].length >= fence.length
      ) {
        fence = undefined;
      }
      continue;
    }
    if (fenceMark !== null) {
      fence = { char: fenceMark[1][0], length: fenceMark[1].length };
      continue;
    }

    const heading = line.match(HEADING);
    if (heading !== null) {
      const name = heading[1].trim();
      current = NON_TOPICS.has(name) ? undefined : { name, notes: [] };
      if (current !== undefined) topics.push(current);
      continue;
    }

    const link = current === undefined ? null : line.match(TASK_LINK);
    if (link === null) continue;
    const note = noteName(link[1]);
    if (note !== '') current?.notes.push(note);
  }

  return { topics, order: topics.flatMap((topic) => topic.notes) };
}

/**
 * 比较笔记文件和地图：
 * - `missingInMap`：地图里列了，但没有这个文件（按地图顺序）；
 * - `missingFiles`：有文件，但地图里没列（按传入顺序）。
 */
export function checkMap(
  notes: { file: string }[],
  map: ParsedMap,
): { missingInMap: string[]; missingFiles: string[] } {
  const files = new Set(notes.map((note) => note.file));
  const listed = new Set(map.order);

  const missingInMap: string[] = [];
  const seenInMap = new Set<string>();
  for (const name of map.order) {
    if (files.has(name) || seenInMap.has(name)) continue;
    seenInMap.add(name);
    missingInMap.push(name);
  }

  const missingFiles: string[] = [];
  const seenFiles = new Set<string>();
  for (const { file } of notes) {
    if (listed.has(file) || seenFiles.has(file)) continue;
    seenFiles.add(file);
    missingFiles.push(file);
  }

  return { missingInMap, missingFiles };
}
