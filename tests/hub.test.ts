import { describe, expect, it } from 'vitest';
import {
  HUB_CENTER,
  HUB_COMPACT_CENTER,
  HUB_MAX_TOPICS,
  HUB_SPOKES_SIX,
  compactSpoke,
  hubSpokes,
} from '../src/lib/site/hub';

// 首页地图示意图的分支位置：六个主题照原型，其他个数沿椭圆排，超过画框容量时构建停下。

describe('hubSpokes', () => {
  it('六个主题用原型的位置，按主题顺序一一对应', () => {
    expect(hubSpokes(6)).toEqual([...HUB_SPOKES_SIX]);
    expect(hubSpokes(6)[0]).toEqual({ x: 420, y: 92 }); // MCU 基础：右上
    expect(hubSpokes(6)[1]).toEqual({ x: 472, y: 200 }); // RTOS：右
    expect(hubSpokes(6)[5]).toEqual({ x: 145, y: 92 }); // 硬件基础：左上
  });

  it('其他个数从正上方开始顺时针排，都在画框里、互不重合', () => {
    for (const count of [1, 2, 3, 4, 5, 7, HUB_MAX_TOPICS]) {
      const spokes = hubSpokes(count);
      expect(spokes).toHaveLength(count);
      const keys = new Set(spokes.map((spoke) => `${spoke.x},${spoke.y}`));
      expect(keys.size).toBe(count);
      for (const spoke of spokes) {
        expect(spoke.x).toBeGreaterThan(0);
        expect(spoke.x).toBeLessThan(560);
        expect(spoke.y).toBeGreaterThan(0);
        expect(spoke.y).toBeLessThan(400);
      }
    }
    // 一个主题时在正上方。
    expect(hubSpokes(1)[0]).toEqual({ x: HUB_CENTER.x, y: HUB_CENTER.y - 110 });
  });

  it('超过画框容量或一个主题都没有时抛错，错误里说清楚', () => {
    expect(() => hubSpokes(HUB_MAX_TOPICS + 1)).toThrow(/最多排 8 个/);
    expect(() => hubSpokes(0)).toThrow(/至少需要一个主题/);
    expect(() => hubSpokes(-1)).toThrow(/至少需要一个主题/);
    expect(() => hubSpokes(2.5)).toThrow(/至少需要一个主题/);
  });

  it('紧凑画框用同一组锚点按比例缩进 330×300，左右再各推 6 单位', () => {
    const compact = hubSpokes(6).map(compactSpoke);
    expect(compact[0]).toEqual({ x: 248, y: 91 }); // 右上
    expect(compact[1]).toEqual({ x: 277, y: HUB_COMPACT_CENTER.y }); // 右
    for (const spoke of compact) {
      expect(spoke.x).toBeGreaterThan(0);
      expect(spoke.x).toBeLessThan(330);
      expect(spoke.y).toBeGreaterThan(0);
      expect(spoke.y).toBeLessThan(300);
    }
  });
});
