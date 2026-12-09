import { describe, it, expect } from 'vitest';
import { backlinksOf } from '../src/lib/site/backlinks';

describe('backlinksOf', () => {
  const links = [
    { from: 'a', to: 'b' },
    { from: 'c', to: 'b' },
    { from: 'map', to: 'b' },
  ];

  it('按地图顺序列出链接到这篇的笔记，地图最后', () => {
    expect(backlinksOf('b', links, new Set(), ['a', 'b', 'c', 'map'])).toEqual([
      { id: 'a', count: 1 },
      { id: 'c', count: 1 },
      { id: 'map', count: 1 },
    ]);
  });

  it('草稿来源被丢掉，剩下的顺序不变', () => {
    expect(backlinksOf('b', links, new Set(['c']), ['a', 'b', 'c', 'map'])).toEqual([
      { id: 'a', count: 1 },
      { id: 'map', count: 1 },
    ]);
  });

  it('order 不是字母序时照 order 排，地图最后', () => {
    const sources = [
      { from: 'z-note', to: 'b' },
      { from: 'm-note', to: 'b' },
      { from: 'a-map', to: 'b' },
    ];
    expect(backlinksOf('b', sources, new Set(), ['z-note', 'b', 'm-note', 'a-map'])).toEqual([
      { id: 'z-note', count: 1 },
      { id: 'm-note', count: 1 },
      { id: 'a-map', count: 1 },
    ]);
  });

  it('同一来源的多处链接合并成一条并计数', () => {
    const repeated = [
      { from: 'a', to: 'b' },
      { from: 'a', to: 'b' },
      { from: 'a', to: 'b' },
      { from: 'c', to: 'b' },
    ];
    expect(backlinksOf('b', repeated, new Set(), ['a', 'b', 'c'])).toEqual([
      { id: 'a', count: 3 },
      { id: 'c', count: 1 },
    ]);
  });

  it('只算指向这篇的链接', () => {
    const mixed = [
      { from: 'a', to: 'b' },
      { from: 'a', to: 'c' },
      { from: 'c', to: 'c' },
    ];
    expect(backlinksOf('b', mixed, new Set(), ['a', 'b', 'c'])).toEqual([{ id: 'a', count: 1 }]);
  });

  it('不在 order 里的来源排在后面，按 id 排', () => {
    const extra = [
      { from: 'z', to: 'b' },
      { from: 'a', to: 'b' },
      { from: 'm', to: 'b' },
    ];
    expect(backlinksOf('b', extra, new Set(), ['a', 'b'])).toEqual([
      { id: 'a', count: 1 },
      { id: 'm', count: 1 },
      { id: 'z', count: 1 },
    ]);
  });

  it('没有反向链接时返回空数组', () => {
    expect(backlinksOf('b', [], new Set(), ['a', 'b'])).toEqual([]);
  });
});
