import { describe, expect, it } from 'vitest';
import { match, tagFilter } from '../src/lib/match';

// 列表页与首页示例窗口共用这一个匹配函数：标题、标签、正文，大小写不敏感。
const n = { t: 'FreeRTOS 任务切换', tags: ['RTOS'], text: 'PendSV 里完成切换' };

describe('match', () => {
  it('命中正文、标签与标题，大小写不敏感', () => {
    expect(match(n, 'pendsv')).toBe(true);
    expect(match(n, 'rtos')).toBe(true);
    expect(match(n, 'freertos')).toBe(true);
    expect(match(n, '任务')).toBe(true);
  });

  it('不命中时返回 false', () => {
    expect(match(n, 'CAN FD')).toBe(false);
    expect(match(n, '中断')).toBe(false);
  });

  it('空查询与纯空白显示全部', () => {
    expect(match(n, '')).toBe(true);
    expect(match(n, '   ')).toBe(true);
  });

  it('查询两端的空白不影响匹配', () => {
    expect(match(n, '  PendSV  ')).toBe(true);
  });
});

describe('tagFilter', () => {
  it('原始标签与已经是 slug 的形式都能用，比对值统一是 slug', () => {
    expect(tagFilter('RTOS', 'RTOS')).toEqual({ source: 'RTOS', slug: 'rtos', active: true });
    expect(tagFilter('CAN_FD', 'CAN_FD')).toEqual({
      source: 'CAN_FD',
      slug: 'can-fd',
      active: true,
    });
    expect(tagFilter('通信协议', '通信协议')).toEqual({
      source: '通信协议',
      slug: '通信协议',
      active: true,
    });
    expect(tagFilter('can-fd', 'can-fd')).toEqual({
      source: 'can-fd',
      slug: 'can-fd',
      active: true,
    });
  });

  it('编辑输入框后不再按标签过滤，但地址栏原文与 slug 仍保留', () => {
    expect(tagFilter('RTOS', 'RTOS 任务')).toEqual({
      source: 'RTOS',
      slug: 'rtos',
      active: false,
    });
  });

  it('没有标签、空标签或只有空白时不按标签过滤', () => {
    expect(tagFilter(null, '')).toEqual({ source: null, slug: null, active: false });
    expect(tagFilter('', '')).toEqual({ source: null, slug: null, active: false });
    expect(tagFilter('   ', '   ')).toEqual({ source: null, slug: null, active: false });
  });

  it('两端空白不影响判定', () => {
    expect(tagFilter(' RTOS ', ' RTOS ')).toMatchObject({
      source: 'RTOS',
      slug: 'rtos',
      active: true,
    });
  });
});
