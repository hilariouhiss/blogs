// development aid (deleted at the end): what the markdown reader makes of a small sample
import { makeMarkdown, parseMarkdown, tokensToText, headingsOf } from './vault.mjs';
const md = makeMarkdown();
console.log('inline rules', md.inline.ruler.__rules__.map(r => r.name).join(','));
const src = 'a [[FreeRTOS 任务切换：PendSV 与现场出入栈]] b `[[x]]` c\n\n' +
  '- **压什么**：R4–R11；见 [[A|别名]]。\n- [ ] 任务一\n\n' +
  '> [!summary] 一句话\n> 正文 `code` 结束\n\n' +
  '## 1. 为什么用 PendSV，而不在 SysTick 里直接切\n\n```c\n#define X 1\n```\n\n```\n高地址\n└─ A\n```\n\n| a | b |\n| --- | --- |\n| `0x1` | 回 Thread 模式 |\n';
const toks = parseMarkdown(md, src);
console.log(JSON.stringify(toks.map(t => [t.type, t.tag || '', t.content || '', t.hidden ? 'HIDDEN' : '', (t.children || []).map(c => c.type)])));
console.log('--- render ---');
console.log(md.renderer.render(toks, md.options, {}));
console.log('--- text ---');
console.log(JSON.stringify(tokensToText(toks)));
console.log('--- headings ---', JSON.stringify(headingsOf(toks)));
