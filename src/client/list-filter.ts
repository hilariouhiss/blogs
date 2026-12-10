// 笔记列表页的筛选：读地址栏的 ?q= 与 ?tag=，输入时就地隐藏不匹配的行、收起空组、更新篇数。
// 不依赖框架，也不请求搜索索引；每篇笔记的正文来自页面里同步加载的 /notes-data.js。
// 没有脚本时所有行照常显示（行在 HTML 里，脚本只加 hidden）。

import { match, tagFilter, type MatchNote } from '../lib/search/match';

interface NoteRecord extends MatchNote {
  id: string;
}

interface NotesData {
  notes?: NoteRecord[];
}

const root = document.querySelector<HTMLElement>('[data-notes-filter]');
const rows = Array.from(document.querySelectorAll<HTMLElement>('.note[data-id]'));
const groups = Array.from(document.querySelectorAll<HTMLElement>('.note-group'));

if (root !== null && rows.length > 0) wire(root, rows, groups);

function wire(
  filter: HTMLElement,
  listRows: HTMLElement[],
  listGroups: HTMLElement[],
): void {
  const input = filter.querySelector<HTMLInputElement>('input[name="q"]');
  const count = filter.querySelector<HTMLElement>('[data-filter-count]');
  const empty = filter.querySelector<HTMLElement>('[data-filter-empty]');
  if (input === null || count === null) return;

  const data = (window as unknown as { NOTES_DATA?: NotesData }).NOTES_DATA;
  const byId = new Map<string, NoteRecord>();
  for (const note of data?.notes ?? []) byId.set(note.id, note);

  // data-tags 是 slug 后的值，data-tag-names 是原始名字；状态行里要显示原始名字。
  const tagNames = new Map<string, string>();
  for (const row of listRows) {
    const slugs = (row.dataset.tags ?? '').split('|');
    const names = (row.dataset.tagNames ?? '').split('|');
    slugs.forEach((value, index) => {
      if (value !== '' && names[index] !== undefined && !tagNames.has(value)) {
        tagNames.set(value, names[index]);
      }
    });
  }

  const noteOf = (row: HTMLElement): MatchNote => {
    const loaded = byId.get(row.dataset.id ?? '');
    if (loaded !== undefined) return loaded;
    // 端点没加载成功时退回行上的标题与标签，正文匹配不到但页面仍能按标题、标签筛。
    return {
      t: row.querySelector('.rows__name')?.textContent?.trim() ?? '',
      tags: (row.dataset.tagNames ?? '').split('|').filter((tag) => tag !== ''),
      text: '',
    };
  };

  const params = new URLSearchParams(window.location.search);
  // 空字符串（`?tag=`）按没有标签处理。地址栏的标签可以是原始名字（RTOS、CAN_FD），
  // 也可以是已经 slug 的形式（rtos、can-fd）；比对行上的 data-tags 前统一过 slug()。
  let source: string | null = params.get('tag') || null;
  input.value = source ?? params.get('q') ?? '';

  const apply = (): void => {
    const typed = input.value.trim();
    // 地址栏带来的标签只在场里原样保留时生效；一开始编辑就切回普通匹配。
    const tag = tagFilter(source, typed);
    let shown = 0;

    for (const row of listRows) {
      const on =
        tag.active && tag.slug !== null
          ? (row.dataset.tags ?? '').split('|').includes(tag.slug)
          : match(noteOf(row), typed);
      row.hidden = !on;
      if (on) shown += 1;
    }

    for (const group of listGroups) {
      group.hidden = group.querySelector('.note:not([hidden])') === null;
    }

    count.textContent =
      tag.active && tag.slug !== null
        ? `${shown} 篇笔记带标签「${tagNames.get(tag.slug) ?? tag.source ?? ''}」`
        : typed !== ''
          ? `${shown} 篇笔记匹配「${typed}」`
          : `${listRows.length} 篇笔记`;
    if (empty !== null) empty.hidden = shown > 0;
  };

  input.addEventListener('input', () => {
    source = null;
    apply();
  });
  apply();
}
