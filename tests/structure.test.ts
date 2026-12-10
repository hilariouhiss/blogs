import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// 这些断言锁的是目录布局本身：先让它们红，再动手移动文件。
const root = fileURLToPath(new URL('../', import.meta.url));

describe('项目目录', () => {
  it('根目录没有误建目录与本地产物', () => {
    expect(existsSync(path.join(root, '%SystemDrive%'))).toBe(false);
    expect(existsSync(path.join(root, '.taste-skill'))).toBe(false);
    expect(existsSync(path.join(root, '.preview.log'))).toBe(false);
    for (const name of ['.audit', '.fonts-src', '.superpowers']) {
      expect(existsSync(path.join(root, name))).toBe(false);
    }
  });

  it('界面原型已删除', () => {
    expect(existsSync(path.join(root, '原型'))).toBe(false);
    expect(existsSync(path.join(root, 'docs', 'prototype'))).toBe(false);
  });

  it('src/lib 按职责分目录，不再平铺', () => {
    const lib = path.join(root, 'src', 'lib');
    expect(readdirSync(lib).filter((name) => name.endsWith('.ts'))).toEqual([]);
    for (const group of ['content', 'site', 'search']) {
      expect(existsSync(path.join(lib, group))).toBe(true);
    }
  });

  it('scripts 按构建与笔记工具分开', () => {
    for (const file of [
      'build/fonts.mjs',
      'build/scan-secrets.mjs',
      'build/list-publish.mjs',
      'build/ui-text.ts',
      'notes/new-content.mjs',
      'notes/note-tool.mjs',
    ]) {
      expect(existsSync(path.join(root, 'scripts', file))).toBe(true);
    }
    expect(existsSync(path.join(root, 'scripts', 'fonts.mjs'))).toBe(false);
    expect(existsSync(path.join(root, 'src', 'fonts'))).toBe(false);
  });

  it('浏览器脚本与历史文档各归其位', () => {
    expect(existsSync(path.join(root, 'src', 'client', 'search.ts'))).toBe(true);
    expect(existsSync(path.join(root, 'src', 'scripts'))).toBe(false);
    expect(existsSync(path.join(root, 'docs', 'plans'))).toBe(true);
    expect(existsSync(path.join(root, 'docs', 'specs'))).toBe(true);
    expect(existsSync(path.join(root, 'docs', 'superpowers'))).toBe(false);
  });
});
