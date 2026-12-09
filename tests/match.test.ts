import { describe, expect, it } from 'vitest';
import { excerptAround, match, tagFilter } from '../src/lib/search/match';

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

describe('excerptAround', () => {
  it('命中处包 <mark>，前后截断处加省略号', () => {
    const text = '前'.repeat(30) + 'PendSV 在异常里完成切换' + '后'.repeat(30);
    const excerpt = excerptAround(text, 'PendSV', 10);
    expect(excerpt).toContain('<mark>PendSV</mark>');
    expect(excerpt.startsWith('…')).toBe(true);
    expect(excerpt.endsWith('…')).toBe(true);
    expect(excerpt).toContain('在异常里完成切换');
  });

  it('同一段里的多处命中都标出来，大小写不敏感', () => {
    const excerpt = excerptAround('pendsv 与 PendSV 是一回事', 'PendSV', 20);
    expect(excerpt.match(/<mark>/g)).toHaveLength(2);
    expect(excerpt).toBe('<mark>pendsv</mark> 与 <mark>PendSV</mark> 是一回事');
  });

  it('正文里的尖括号与引号被转义，只有 mark 是标签', () => {
    const excerpt = excerptAround('见 <script>alert("x")</script> 里的 PendSV', 'PendSV', 40);
    expect(excerpt).toContain('&lt;script&gt;');
    expect(excerpt).toContain('&quot;x&quot;');
    expect(excerpt).not.toContain('<script>');
    expect(excerpt).toContain('<mark>PendSV</mark>');
  });

  it('截断点落在标识符中间时，退回到词首、在词尾结束', () => {
    const text = '任务切换时调用 portYIELD() 让出 CPU 给下一个任务';
    const excerpt = excerptAround(text, 'YIELD', 3);
    expect(excerpt.startsWith('…port<mark>YIELD</mark>()')).toBe(true);

    const layer = excerptAround('移植时要注意 Port 层与中断优先级', '层', 2);
    expect(layer.startsWith('…Port <mark>层</mark>')).toBe(true);
    expect(layer).not.toContain('…t ');

    // 终点也不把后面的词切开。
    const tail = excerptAround('portYIELD 调用之后马上返回', 'port', 3);
    expect(tail.endsWith('</mark>YIELD…')).toBe(true);
  });

  it('查不到时取开头一段并转义；空查询不报错', () => {
    const excerpt = excerptAround('<b>开头</b> 与更多内容', 'CAN', 4);
    expect(excerpt).toBe('&lt;b&gt;开头&lt;/b…');
    expect(excerptAround('<b>x</b>', '')).toBe('&lt;b&gt;x&lt;/b&gt;');
  });
});
