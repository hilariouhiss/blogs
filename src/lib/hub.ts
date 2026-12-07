// 首页领域地图示意图的分支位置：六个主题时照原型摆，其他个数沿椭圆均匀排。
// 画框（viewBox 560×400）只放得下八个标签，再多就互相压住，构建时直接停下。
// 纯函数，vitest 直接测；TopicDiagram.astro 只负责把位置画出来。

export interface Spoke {
  x: number;
  y: number;
}

/** 中心点（viewBox 560×400 的坐标）。 */
export const HUB_CENTER: Spoke = { x: 280, y: 200 };

/** 六个主题时照原型：MCU 基础右上、RTOS 右、存储与升级右下、通信协议左下、工具链与调试左、硬件基础左上。 */
export const HUB_SPOKES_SIX: readonly Spoke[] = [
  { x: 420, y: 92 },
  { x: 472, y: 200 },
  { x: 420, y: 308 },
  { x: 145, y: 308 },
  { x: 88, y: 200 },
  { x: 145, y: 92 },
];

/** 画框里放得下的最多主题数。 */
export const HUB_MAX_TOPICS = 8;

/** 手机上的紧凑画框（viewBox 330×300）的中心。 */
export const HUB_COMPACT_CENTER: Spoke = { x: 165, y: 150 };

/** 紧凑画框相对大画框的缩放：分支位置跟着缩，标签字号仍是 14。 */
export const HUB_COMPACT_SCALE = 0.55;

/** 大画框里的锚点 → 紧凑画框里的锚点（同一个 hubSpokes 结果，只换坐标）。
    左右两侧再各推 6 单位：紧凑图的标签字号更大，左边“工具链与调试”的框会压到中心块上。 */
export function compactSpoke(spoke: Spoke): Spoke {
  const push = Math.sign(spoke.x - HUB_CENTER.x) * 6;
  return {
    x: Math.round(HUB_COMPACT_CENTER.x + (spoke.x - HUB_CENTER.x) * HUB_COMPACT_SCALE) + push,
    y: Math.round(HUB_COMPACT_CENTER.y + (spoke.y - HUB_CENTER.y) * HUB_COMPACT_SCALE),
  };
}

/**
 * 主题数 → 每个分支的锚点。六个主题用原型的位置；其余（至少一个）从正上方开始顺时针
 * 均匀排在椭圆上。超过八个或一个都没有时抛错：这不是能悄悄降级的事，构建时就该知道。
 */
export function hubSpokes(count: number): Spoke[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error('领域地图里没有主题：首页的示意图至少需要一个主题。');
  }
  if (count > HUB_MAX_TOPICS) {
    throw new Error(
      `领域地图有 ${count} 个主题，首页的示意图最多排 ${HUB_MAX_TOPICS} 个（多出来的会互相压住）。` +
        '请先调整 src/components/TopicDiagram.astro 与首页的版式。',
    );
  }
  if (count === HUB_SPOKES_SIX.length) return [...HUB_SPOKES_SIX];

  // 椭圆比圆宽，因为画框是横的。
  const rx = 192;
  const ry = 110;
  return Array.from({ length: count }, (_, index) => {
    const angle = ((-90 + (360 / count) * index) * Math.PI) / 180;
    return {
      x: Math.round(HUB_CENTER.x + rx * Math.cos(angle)),
      y: Math.round(HUB_CENTER.y + ry * Math.sin(angle)),
    };
  });
}
