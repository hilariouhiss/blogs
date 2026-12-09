import { describe, it, expect } from 'vitest';
import { slug } from '../src/lib/content/slug';

describe('slug', () => {
  it('空格和全角冒号都变成一个连字符', () => {
    expect(slug('FreeRTOS 任务切换：PendSV 与现场出入栈')).toBe('freertos-任务切换-pendsv-与现场出入栈');
  });

  it('下划线与点变成连字符，两侧空白去掉', () => {
    expect(slug('  A_B.C  ')).toBe('a-b-c');
  });

  it('汉字原样保留', () => {
    expect(slug('嵌入式软件开发地图')).toBe('嵌入式软件开发地图');
  });

  it('连续的其它字符只留一个连字符，数字保留', () => {
    expect(slug('C 变量存放在哪里：text data bss 栈与堆')).toBe('c-变量存放在哪里-text-data-bss-栈与堆');
  });

  it('只有标点时得到空串，不留首尾连字符', () => {
    expect(slug('——')).toBe('');
    expect(slug('-A-')).toBe('a');
  });
});
