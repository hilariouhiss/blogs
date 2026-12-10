import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import {
  createContent,
  insertMapEntry,
  parseOptions,
  renderArticleTemplate,
  renderNoteTemplate,
  runCli,
  safeFileName,
  today,
  topicChoices,
} from '../scripts/notes/new-content.mjs';

const roots: string[] = [];
const makeRoot = (): string => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'new-content-'));
  roots.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const MAP = [
  '# 地图',
  '',
  '## MCU 原理',
  '',
  '- [x] [[启动]]',
  '',
  '## RTOS',
  '',
  '- [x] [[切换]]',
  '',
  '## 硬件基础',
  '',
  '- [x] [[时钟]]',
  '',
].join('\n');

const TEMPLATE = [
  '---',
  'type: concept',
  'domain: ',
  'created: {{date:YYYY-MM-DD}}',
  'tags: []',
  '---',
  '',
  '# {{title}}',
  '',
].join('\n');

describe('safeFileName', () => {
  it('把 Windows 非法字符换成连字符，保留中文与全角标点', () => {
    expect(safeFileName('CAN FD：帧格式/位时序')).toBe('CAN FD：帧格式-位时序');
    expect(safeFileName('  A/B: C?  ')).toBe('A-B- C');
  });

  it('空标题、点开头与会破坏双链的字符直接报错', () => {
    expect(() => safeFileName('   ')).toThrow();
    expect(() => safeFileName('.hidden')).toThrow();
    expect(() => safeFileName('C# 指针')).toThrow(/双链/);
    expect(() => safeFileName('a|b')).toThrow(/双链/);
  });
});

describe('today', () => {
  it('输出本地日期 YYYY-MM-DD', () => {
    expect(today(new Date(2026, 11, 9, 15, 30))).toBe('2026-12-09');
  });
});

describe('renderNoteTemplate', () => {
  it('填标题、日期与 domain', () => {
    const text = renderNoteTemplate(TEMPLATE, { title: '任务通知', date: '2026-12-09', domain: 'RTOS' });
    expect(text).toContain('# 任务通知');
    expect(text).toContain('created: 2026-12-09');
    expect(text).toContain('domain: RTOS');
  });

  it('草稿去掉 domain 行；模板没有 domain 行时就插在 type 后', () => {
    const draft = renderNoteTemplate(TEMPLATE, { title: '草稿', date: '2026-12-09', domain: null });
    expect(draft).not.toContain('domain:');
    const plain = ['---', 'type: source', 'created: {{date:YYYY-MM-DD}}', '---', '', '# {{title}}', ''].join('\n');
    const filled = renderNoteTemplate(plain, { title: '书', date: '2026-12-09', domain: 'RTOS' });
    expect(filled).toContain('type: source');
    expect(filled).toContain('domain: RTOS');
  });

  it('写可选属性，tags 用引号列表', () => {
    const rich = ['---', 'type: concept', 'domain: ', 'status: 幼苗', 'source: ', 'created: {{date:YYYY-MM-DD}}', 'tags: []', '---', '', '# {{title}}', ''].join('\n');
    const text = renderNoteTemplate(rich, {
      title: '通知', date: '2026-12-09', domain: 'RTOS',
      tags: ['RTOS', 'FreeRTOS'], status: '成长', source: '手册', platform: 'S32K3',
    });
    expect(text).toContain('status: 成长');
    expect(text).toContain('source: 手册');
    expect(text).toContain('platform: S32K3');
    expect(text).toContain('tags: ["RTOS", "FreeRTOS"]');
  });
});

describe('renderArticleTemplate', () => {
  it('生成带日期、摘要提示与正文骨架的文章', () => {
    const text = renderArticleTemplate({ title: '第一篇文章', date: '2026-12-09' });
    expect(text).toContain('created: 2026-12-09');
    expect(text).toContain('# 第一篇文章');
    expect(text).toContain('> [!summary]');
  });

  it('文章也写 tags', () => {
    const text = renderArticleTemplate({ title: '文章', date: '2026-12-09', tags: ['A', 'B'] });
    expect(text).toContain('tags: ["A", "B"]');
  });
});

describe('insertMapEntry', () => {
  it('插在对应小节已有条目的后面，不动别的小节', () => {
    const out = insertMapEntry(MAP, 'RTOS', '任务通知');
    expect(out).toContain('- [x] [[切换]]\n- [ ] [[任务通知]]\n');
    expect(out.indexOf('任务通知')).toBeLessThan(out.indexOf('## 硬件基础'));
    expect(out.match(/## /g)?.length).toBe(3);
  });

  it('空小节也能插，且保留小节之间的空行', () => {
    const empty = '## 新主题\n\n## 下一个\n\n- [x] [[甲]]\n';
    const out = insertMapEntry(empty, '新主题', '乙');
    expect(out).toContain('## 新主题\n\n- [ ] [[乙]]\n\n## 下一个');
  });

  it('已有同名条目时不重复；小节不存在时报错', () => {
    const once = insertMapEntry(MAP, 'RTOS', '任务通知');
    expect(insertMapEntry(once, 'RTOS', '任务通知')).toBe(once);
    expect(() => insertMapEntry(MAP, '不存在', '任务通知')).toThrow(/领域地图/);
  });
});

describe('topicChoices', () => {
  it('主题名取笔记所在文件夹，地图小节标题可以不同（MCU 原理 → MCU 基础）', () => {
    const root = makeRoot();
    const dir = path.join(root, 'src/content/notes/嵌入式软件开发');
    mkdirSync(path.join(dir, 'MCU 基础'), { recursive: true });
    writeFileSync(path.join(dir, 'MCU 基础', '启动.md'), '# 启动\n', 'utf8');
    writeFileSync(path.join(dir, '嵌入式软件开发地图.md'), MAP, 'utf8');

    expect(topicChoices(root)).toEqual([
      { domain: 'MCU 基础', heading: 'MCU 原理' },
      { domain: 'RTOS', heading: 'RTOS' },
      { domain: '硬件基础', heading: '硬件基础' },
    ]);
  });
});

const prepare = (): string => {
  const root = makeRoot();
  const notes = path.join(root, 'src/content/notes');
  mkdirSync(path.join(notes, '模板'), { recursive: true });
  writeFileSync(path.join(notes, '模板', '概念笔记.md'), TEMPLATE, 'utf8');
  const domainDir = path.join(notes, '嵌入式软件开发');
  mkdirSync(path.join(domainDir, 'RTOS'), { recursive: true });
  writeFileSync(path.join(domainDir, '嵌入式软件开发地图.md'), MAP, 'utf8');
  mkdirSync(path.join(root, 'src/content/articles'), { recursive: true });
  return root;
};

describe('createContent', () => {

  it('主题笔记：写进主题文件夹、填 domain、登记地图', () => {
    const root = prepare();
    const result = createContent({
      root, kind: 'note', type: 'concept', title: '任务通知', date: '2026-12-09', domain: 'RTOS', heading: 'RTOS',
    });

    expect(result.file).toBe('src/content/notes/嵌入式软件开发/RTOS/任务通知.md');
    expect(result.mapUpdated).toBe(true);
    const note = readFileSync(path.join(root, result.file), 'utf8');
    expect(note).toContain('domain: RTOS');
    expect(note).toContain('# 任务通知');
    expect(readFileSync(path.join(root, 'src/content/notes/嵌入式软件开发/嵌入式软件开发地图.md'), 'utf8')).toContain('- [ ] [[任务通知]]');
  });

  it('草稿进收件箱、没有 domain；重名报错', () => {
    const root = prepare();
    const result = createContent({ root, kind: 'note', type: 'concept', title: '草稿', date: '2026-12-09', domain: null });
    expect(result.file).toBe('src/content/notes/收件箱/草稿.md');
    expect(result.mapUpdated).toBe(false);
    expect(readFileSync(path.join(root, result.file), 'utf8')).not.toContain('domain:');
    expect(() => createContent({ root, kind: 'note', type: 'concept', title: '草稿', date: '2026-12-09', domain: null })).toThrow(/已存在/);
  });

  it('文章写进 articles/，带骨架；重名报错', () => {
    const root = prepare();
    const result = createContent({ root, kind: 'article', title: '第一篇文章', date: '2026-12-09' });
    expect(result.file).toBe('src/content/articles/第一篇文章.md');
    expect(existsSync(path.join(root, result.file))).toBe(true);
    expect(readFileSync(path.join(root, result.file), 'utf8')).toContain('> [!summary]');
    expect(() => createContent({ root, kind: 'article', title: '第一篇文章', date: '2026-12-09' })).toThrow(/已存在/);
  });

  it('同一集合里不同文件夹的网址冲突会提前报错', () => {
    const root = prepare();
    createContent({ root, kind: 'note', type: 'concept', title: '任务通知', date: '2026-12-09', domain: 'RTOS', heading: 'RTOS' });
    expect(() => createContent({
      root, kind: 'note', type: 'concept', title: '任务通知', date: '2026-12-09', domain: '硬件基础', heading: '硬件基础',
    })).toThrow(/网址冲突/);
  });
});

describe('parseOptions', () => {
  it('无参数返回向导模式', () => {
    expect(parseOptions([])).toMatchObject({ mode: 'wizard', kind: 'note' });
  });

  it('标题与选项进入创建模式，标签按中英文逗号拆开', () => {
    const options = parseOptions(['任务通知', '--type', 'concept', '--domain', 'RTOS', '--tags', 'RTOS, FreeRTOS，CAN']);
    expect(options).toMatchObject({
      mode: 'create', kind: 'note', title: '任务通知', type: 'concept', domain: 'RTOS',
      tags: ['RTOS', 'FreeRTOS', 'CAN'],
    });
  });

  it('文章与互斥参数', () => {
    expect(parseOptions(['标题', '--article'])).toMatchObject({ mode: 'create', kind: 'article', title: '标题' });
    expect(() => parseOptions(['标题', '--article', '--domain', 'RTOS'])).toThrow();
    expect(() => parseOptions(['标题', '--domain', 'RTOS', '--inbox'])).toThrow();
    expect(() => parseOptions(['--type', 'concept'])).toThrow(/标题/);
  });
});

describe('createContent 可选属性', () => {
  it('把 tags/status/source 写进 frontmatter', () => {
    const root = prepare();
    const result = createContent({
      root, kind: 'note', type: 'concept', title: '带标签', date: '2026-12-09', domain: 'RTOS', heading: 'RTOS',
      tags: ['RTOS', 'FreeRTOS'], status: '成长', source: '手册',
    });
    const note = readFileSync(path.join(root, result.file), 'utf8');
    expect(note).toContain('tags: ["RTOS", "FreeRTOS"]');
    expect(note).toContain('status: 成长');
    expect(note).toContain('source: 手册');
  });
});

describe('runCli 参数模式', () => {
  it('--open 打不开编辑器时只提示，不影响创建', async () => {
    const root = prepare();
    const previousEditor = process.env.EDITOR;
    const previousVisual = process.env.VISUAL;
    delete process.env.VISUAL;
    process.env.EDITOR = process.platform === 'win32' ? 'cmd /c exit 1' : 'false';
    const output = new PassThrough();
    let text = '';
    output.on('data', (chunk) => { text += chunk.toString(); });
    try {
      const result = await runCli({ root, args: ['打不开', '--domain', 'RTOS', '--open'], output });
      expect(result.file).toBe('src/content/notes/嵌入式软件开发/RTOS/打不开.md');
      expect(text).toContain('没打开编辑器');
    } finally {
      if (previousEditor === undefined) delete process.env.EDITOR; else process.env.EDITOR = previousEditor;
      if (previousVisual === undefined) delete process.env.VISUAL; else process.env.VISUAL = previousVisual;
    }
  });

  it('带参数直接创建、不问问题', async () => {
    const root = prepare();
    const output = new PassThrough();
    let text = '';
    output.on('data', (chunk) => { text += chunk.toString(); });
    const result = await runCli({ root, args: ['直接创建', '--type', 'concept', '--domain', 'RTOS', '--tags', 'RTOS'], output });
    expect(result.file).toBe('src/content/notes/嵌入式软件开发/RTOS/直接创建.md');
    expect(text).not.toContain('标题:');
    expect(readFileSync(path.join(root, result.file), 'utf8')).toContain('tags: ["RTOS"]');
  });
});
