import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createContent,
  insertMapEntry,
  renderArticleTemplate,
  renderNoteTemplate,
  safeFileName,
  today,
  topicChoices,
} from '../scripts/new-content.mjs';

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
});

describe('renderArticleTemplate', () => {
  it('生成带日期、摘要提示与正文骨架的文章', () => {
    const text = renderArticleTemplate({ title: '第一篇文章', date: '2026-12-09' });
    expect(text).toContain('created: 2026-12-09');
    expect(text).toContain('# 第一篇文章');
    expect(text).toContain('> [!summary]');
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

describe('createContent', () => {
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
