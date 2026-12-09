// 首页的搜索：输入时查 Pagefind，输入框空着时回到构建时写好的 `PendSV` 示例。
//
// 索引是构建的最后一步（package.json 的 build 里 `pagefind --site dist` 生成 dist/pagefind/），
// 所以 `astro dev` 里没有它：动态 import 失败时窗口写一句怎么在本地试，页面不报错。
// 示例结果在构建时就用 match() 在笔记数据上算好、写进 HTML（和 /notes-data.js 里的记录同一批），
// 这里只在清空输入时把那段原样放回去。
//
// 只静态引用 search-result.ts（转义、标题里标命中、Pagefind 地址 → 主题）。
// 不要在这里引 match.ts：列表页的筛选脚本引它，两个页面共用一个模块会让 Vite 把列表页的脚本
// 拆成外部文件（tests/build/list.test.ts 断言它是内联的）。

import { markText, topicOfUrl } from '../lib/search/search-result';

interface PagefindResult {
  data: () => Promise<{ url: string; excerpt: string; meta: Record<string, string> }>;
}

interface PagefindModule {
  search: (
    query: string,
    options?: { excerptLength?: number },
  ) => Promise<{ results: PagefindResult[] }>;
}

declare global {
  interface Window {
    NOTES_DATA?: { notes: { href: string; topic: string }[] };
  }
}

const base = import.meta.env.BASE_URL;
const MAX_ROWS = 6;
/** 结果片段只留 18 个词上下：六行要在一屏窗口里排得下（原型是两行以内）。 */
const EXCERPT_LENGTH = 18;

const input = document.querySelector<HTMLInputElement>('#hero-q');
const go = document.querySelector<HTMLAnchorElement>('#hero-go');
const list = document.querySelector<HTMLElement>('[data-search-list]');
const count = document.querySelector<HTMLElement>('[data-search-count]');
const chip = document.querySelector<HTMLElement>('[data-search-q]');

if (input && go && list && count) {
  // 构建时写好的示例：清空输入时原样恢复，运行时不再查一遍。
  const sampleHtml = list.innerHTML;
  const sampleCount = count.textContent ?? '';
  const sampleQuery = chip?.textContent ?? '';

  const goToList = (): void => {
    const query = input.value.trim();
    window.location.href = `${base}notes/${query === '' ? '' : `?q=${encodeURIComponent(query)}`}`;
  };

  go.addEventListener('click', (event) => {
    event.preventDefault();
    goToList();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      goToList();
    }
  });

  /** 只留 <mark> 与其间的文字，其余标签当字（Pagefind 的片段只应该有 mark）。 */
  const sanitizeExcerpt = (html: string): string => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const out = document.createElement('span');
    const walk = (node: Node, target: Node): void => {
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === Node.TEXT_NODE) {
          target.appendChild(document.createTextNode(child.textContent ?? ''));
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const element = child as Element;
          if (element.tagName.toLowerCase() === 'mark') {
            const mark = document.createElement('mark');
            walk(element, mark);
            target.appendChild(mark);
          } else {
            walk(element, target);
          }
        }
      }
    };
    walk(doc.body, out);
    return out.innerHTML;
  };

  interface Row {
    title: string;
    href: string;
    topic: string;
    excerpt: string;
  }

  const render = (rows: Row[], total: number, query: string): void => {
    count.textContent = `${total} 篇笔记匹配`;
    list.replaceChildren(
      ...rows.map((row) => {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.className = 'kb-row';
        link.href = row.href;
        // 真结果可以 Tab 到、可以点（构建时的示例行仍是 inert）。
        link.tabIndex = 0;

        const title = document.createElement('span');
        title.className = 'kb-row__t';
        title.innerHTML = markText(row.title, query);

        const snippet = document.createElement('span');
        snippet.className = 'kb-row__s';
        snippet.innerHTML = sanitizeExcerpt(row.excerpt);

        const meta = document.createElement('span');
        meta.className = 'kb-row__m';
        meta.textContent = row.topic;

        link.append(title, snippet, meta);
        item.append(link);
        return item;
      }),
    );
  };

  let pagefind: Promise<PagefindModule | null> | undefined;
  const loadPagefind = (): Promise<PagefindModule | null> => {
    pagefind ??= import(/* @vite-ignore */ `${base}pagefind/pagefind.js`)
      .then((module) => module as PagefindModule)
      .catch(() => null);
    return pagefind;
  };

  const showSample = (): void => {
    if (chip) chip.textContent = sampleQuery;
    count.textContent = sampleCount;
    list.innerHTML = sampleHtml;
  };

  const search = async (query: string): Promise<void> => {
    if (query === '') {
      showSample();
      return;
    }

    if (chip) chip.textContent = query;
    count.textContent = '正在准备搜索…';

    const engine = await loadPagefind();
    if (engine === null) {
      count.textContent = '';
      const message = document.createElement('li');
      message.className = 'kb-window__empty';
      message.append('开发预览里没有搜索索引；');
      const code = document.createElement('code');
      code.textContent = 'pnpm build && pnpm preview';
      message.append(code, ' 之后可用。');
      list.replaceChildren(message);
      return;
    }

    const response = await engine.search(query, { excerptLength: EXCERPT_LENGTH });
    const notes = window.NOTES_DATA?.notes ?? [];
    const rows: Row[] = [];
    for (const result of response.results.slice(0, MAX_ROWS)) {
      const data = await result.data();
      rows.push({
        title: (data.meta.title ?? data.url).replace(/｜非易失$/, ''),
        href: data.url,
        // Pagefind 的地址是百分号编码的，笔记数据是原样的汉字：解码后再比。
        topic: topicOfUrl(data.url, notes),
        excerpt: data.excerpt,
      });
    }

    if (rows.length === 0) {
      count.textContent = '没有匹配的笔记';
      const empty = document.createElement('li');
      empty.className = 'kb-window__empty';
      empty.textContent = '没有匹配的笔记。换个词，或者只写标识符的一部分。';
      list.replaceChildren(empty);
      return;
    }

    render(rows, response.results.length, query);
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener('input', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void search(input.value.trim()), 120);
  });
}
