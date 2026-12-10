import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findNote, moveNote, renameNote } from '../scripts/notes/note-tool.mjs';

const roots: string[] = [];
const makeRoot = (): string => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'note-tool-'));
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
  '- [x] [[旧笔记]]',
  '',
  '## 硬件基础',
  '',
  '- [x] [[时钟]]',
  '',
].join('\n');

const NOTE = [
  '---',
  'type: concept',
  'domain: RTOS',
  'created: 2026-12-09',
  'tags: [RTOS]',
  '---',
  '',
  '# 旧笔记',
  '',
  '> [!summary] 一句话',
  '',
  '## 一节',
  '',
  '[[旧笔记]]',
  '',
].join('\n');

const LINKER = [
  '# 另一篇',
  '',
  '见 [[旧笔记]]、[[旧笔记|别名]]、[[子目录/旧笔记#一节]]。',
  '',
  '```text',
  '[[旧笔记]]',
  '```',
  '',
  '行内 `[[旧笔记]]` 不算。',
  '',
].join('\n');

const DRAFT = [
  '---',
  'type: concept',
  'created: 2026-12-09',
  'tags: []',
  '---',
  '',
  '# 草稿',
  '',
].join('\n');

const mapPath = (root: string): string =>
  path.join(root, 'src/content/notes/嵌入式软件开发/嵌入式软件开发地图.md');

const prepare = (): string => {
  const root = makeRoot();
  const notes = path.join(root, 'src/content/notes');
  mkdirSync(path.join(notes, '嵌入式软件开发/RTOS'), { recursive: true });
  mkdirSync(path.join(notes, '嵌入式软件开发/MCU 基础'), { recursive: true });
  mkdirSync(path.join(notes, '收件箱'), { recursive: true });
  mkdirSync(path.join(root, 'src/content/articles'), { recursive: true });
  writeFileSync(mapPath(root), MAP, 'utf8');
  writeFileSync(path.join(notes, '嵌入式软件开发/RTOS/旧笔记.md'), NOTE, 'utf8');
  writeFileSync(path.join(notes, '嵌入式软件开发/MCU 基础/另一篇.md'), LINKER, 'utf8');
  writeFileSync(path.join(notes, '收件箱/草稿.md'), DRAFT, 'utf8');
  return root;
};

describe('移动笔记', () => {
  it('主题之间：改 domain、移文件、旧地图条目删除并保留勾选', () => {
    const root = prepare();
    const result = moveNote({ root, name: '旧笔记', domain: 'MCU 基础', heading: 'MCU 原理' });
    expect(result.to).toBe('src/content/notes/嵌入式软件开发/MCU 基础/旧笔记.md');
    expect(readFileSync(path.join(root, result.to), 'utf8')).toContain('domain: MCU 基础');
    const map = readFileSync(mapPath(root), 'utf8');
    const mcu = map.slice(map.indexOf('## MCU 原理'), map.indexOf('## RTOS'));
    expect(mcu).toContain('- [x] [[旧笔记]]');
    const rtos = map.slice(map.indexOf('## RTOS'), map.indexOf('## 硬件基础'));
    expect(rtos).not.toContain('旧笔记');
  });

  it('移到收件箱：删 domain 与地图条目', () => {
    const root = prepare();
    const result = moveNote({ root, name: '旧笔记', domain: null });
    expect(result.to).toBe('src/content/notes/收件箱/旧笔记.md');
    expect(readFileSync(path.join(root, result.to), 'utf8')).not.toContain('domain:');
    expect(readFileSync(mapPath(root), 'utf8')).not.toContain('旧笔记');
  });

  it('从收件箱移到主题：补 domain 并登记地图', () => {
    const root = prepare();
    const result = moveNote({ root, name: '草稿', domain: 'RTOS', heading: 'RTOS' });
    expect(result.to).toBe('src/content/notes/嵌入式软件开发/RTOS/草稿.md');
    expect(readFileSync(path.join(root, result.to), 'utf8')).toContain('domain: RTOS');
    expect(readFileSync(mapPath(root), 'utf8')).toContain('- [ ] [[草稿]]');
  });

  it('找不到笔记或主题时报错', () => {
    const root = prepare();
    expect(() => moveNote({ root, name: '不存在', domain: null })).toThrow(/找不到/);
    expect(() => moveNote({ root, name: '旧笔记', domain: '不存在', heading: '不存在' })).toThrow();
  });
});

describe('重命名笔记', () => {
  it('改文件、H1、地图与全站双链，跳过代码块与行内代码', () => {
    const root = prepare();
    const result = renameNote({ root, name: '旧笔记', title: '新笔记' });
    expect(result.to).toBe('src/content/notes/嵌入式软件开发/RTOS/新笔记.md');
    expect(readFileSync(path.join(root, result.to), 'utf8')).toContain('# 新笔记');

    const map = readFileSync(mapPath(root), 'utf8');
    expect(map).toContain('- [x] [[新笔记]]');
    expect(map).not.toContain('[[旧笔记');

    const linker = readFileSync(path.join(root, 'src/content/notes/嵌入式软件开发/MCU 基础/另一篇.md'), 'utf8');
    expect(linker).toContain('[[新笔记]]');
    expect(linker).toContain('[[新笔记|别名]]');
    expect(linker).toContain('[[子目录/新笔记#一节]]');
    expect(linker).toContain('```text\n[[旧笔记]]\n```');
    expect(linker).toContain('`[[旧笔记]]`');
  });

  it('新名字已存在时报错', () => {
    const root = prepare();
    writeFileSync(path.join(root, 'src/content/notes/嵌入式软件开发/MCU 基础/新笔记.md'), '# 占位\n', 'utf8');
    expect(() => renameNote({ root, name: '旧笔记', title: '新笔记' })).toThrow(/网址冲突|已存在/);
  });

  it('findNote 找不到时报错', () => {
    const root = prepare();
    expect(() => findNote(root, '不存在')).toThrow(/找不到/);
  });
});
