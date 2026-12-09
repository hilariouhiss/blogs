import { existsSync, readdirSync, readFileSync } from 'node:fs';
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
  });

  it('界面原型在 docs/prototype 下', () => {
    expect(existsSync(path.join(root, '原型'))).toBe(false);
    expect(existsSync(path.join(root, 'docs', 'prototype', 'index.html'))).toBe(true);
    const tool = readFileSync(path.join(root, 'docs', 'prototype', 'tools', '_css.mjs'), 'utf8');
    expect(tool).not.toContain('E:/blogs');
  });

  it('src/lib 按职责分目录，不再平铺', () => {
    const lib = path.join(root, 'src', 'lib');
    expect(readdirSync(lib).filter((name) => name.endsWith('.ts'))).toEqual([]);
    for (const group of ['content', 'site', 'search']) {
      expect(existsSync(path.join(lib, group))).toBe(true);
    }
  });
});
