import { describe, expect, it } from 'vitest';
import { match } from '../src/lib/match';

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
