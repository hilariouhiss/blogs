import { describe, expect, it } from 'vitest';
import { siteStats } from '../src/lib/site-stats';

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
