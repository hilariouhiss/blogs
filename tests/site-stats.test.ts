import { describe, expect, it } from 'vitest';
import { siteIndex } from '../src/lib/site/site-index';
import { conceptLinkCount, siteStats } from '../src/lib/site/site-stats';

describe('siteStats', () => {
  it('只数有 domain 的公开笔记：地图、使用指南、草稿都不算', () => {
    const entries = [
      { type: 'concept', domain: 'MCU 基础' },
      { type: 'concept', domain: 'MCU 基础' },
      { type: 'concept', domain: 'RTOS' },
      { type: 'moc', domain: '嵌入式软件开发' }, // 领域地图：不是领域笔记，它的 domain 也不是主题
      { type: 'concept' }, // 《知识库使用指南》：没有 domain
      { type: 'concept', domain: 'RTOS', draft: true }, // 草稿不进数字
    ];
    expect(siteStats(entries)).toEqual({ notes: 3, topics: 2 });
  });

  it('domain 前后空白不影响去重，空白 domain 当作没有', () => {
    const entries = [
      { type: 'concept', domain: 'RTOS ' },
      { type: 'concept', domain: ' RTOS' },
      { type: 'concept', domain: '   ' },
    ];
    expect(siteStats(entries)).toEqual({ notes: 2, topics: 1 });
  });

  it('没有笔记时两个数都是 0', () => {
    expect(siteStats([])).toEqual({ notes: 0, topics: 0 });
  });
});

describe('conceptLinkCount', () => {
  it('只数两端都是领域笔记的链接：地图与指南那两端都不算', () => {
    const concept = new Set(['甲', '乙', '丙']);
    const links = [
      { from: '甲', to: '乙' },
      { from: '乙', to: '甲' },
      { from: '乙', to: '丙' },
      { from: '地图', to: '甲' }, // 地图的阅读清单
      { from: '甲', to: '地图' },
      { from: '指南', to: '甲' }, // 没有 domain 的使用指南
      { from: '甲', to: '指南' },
    ];
    expect(conceptLinkCount(links, concept)).toBe(3);
  });

  it('没有链接时是 0', () => {
    expect(conceptLinkCount([], new Set(['甲']))).toBe(0);
  });

  it('真实内容：33 篇领域笔记之间有 221 处双链（地图那篇的 33 条不计）', () => {
    const index = siteIndex();
    const concept = new Set(index.notes.map((note) => note.id));
    concept.delete('嵌入式软件开发地图');
    concept.delete('知识库使用指南');

    expect(concept.size).toBe(33);
    expect(index.links).toHaveLength(254); // 221 + 地图那篇的 33
    expect(conceptLinkCount(index.links, concept)).toBe(221);
  });
});
