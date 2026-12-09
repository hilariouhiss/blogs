import { describe, expect, it } from 'vitest';
import { decodeUrl, markText, topicOfUrl } from '../src/lib/search/search-result';

// Pagefind 的 data.url 是百分号编码的，/notes-data.js 的 href 是原样的汉字。
// 首页的窗口靠这个映射给每条结果标主题（曾经因为直接比较编码后的地址，主题全是空的）。

const notes = [
  { href: '/blogs/notes/ota-总体流程与断电处理/', topic: '存储与升级' },
  { href: '/blogs/notes/freertos-任务切换-pendsv-与现场出入栈/', topic: 'RTOS' },
  { href: '/blogs/notes/知识库使用指南/', topic: '未标领域' },
];

describe('decodeUrl', () => {
  it('解开百分号编码；坏的 % 原样返回，不抛错', () => {
    expect(decodeUrl('/notes/ota-%E6%80%BB%E4%BD%93/')).toBe('/notes/ota-总体/');
    expect(decodeUrl('/notes/100%')).toBe('/notes/100%');
  });
});

describe('topicOfUrl', () => {
  it('编码过的 Pagefind 地址能对上原样的 href', () => {
    expect(topicOfUrl('/blogs/notes/ota-%E6%80%BB%E4%BD%93%E6%B5%81%E7%A8%8B%E4%B8%8E%E6%96%AD%E7%94%B5%E5%A4%84%E7%90%86/', notes)).toBe(
      '存储与升级',
    );
  });

  it('Pagefind 地址不带 base 时也能对上（按解码后的路径后缀比）', () => {
    expect(topicOfUrl('/notes/freertos-%E4%BB%BB%E5%8A%A1%E5%88%87%E6%8D%A2-pendsv-%E4%B8%8E%E7%8E%B0%E5%9C%BA%E5%87%BA%E5%85%A5%E6%A0%88/', notes)).toBe(
      'RTOS',
    );
  });

  it('已经是原样汉字的地址直接命中', () => {
    expect(topicOfUrl('/blogs/notes/知识库使用指南/', notes)).toBe('未标领域');
  });

  it('对不上、空地址或空数据时返回空串', () => {
    expect(topicOfUrl('/blogs/notes/不存在/', notes)).toBe('');
    expect(topicOfUrl('', notes)).toBe('');
    expect(topicOfUrl('/notes/x/', [])).toBe('');
  });
});

describe('markText', () => {
  it('把命中词包成 <mark>，大小写不敏感，多处都标', () => {
    expect(markText('FreeRTOS 任务切换：PendSV 与现场出入栈', 'PendSV')).toBe(
      'FreeRTOS 任务切换：<mark>PendSV</mark> 与现场出入栈',
    );
    expect(markText('OTA 与 ota', 'OTA')).toBe('<mark>OTA</mark> 与 <mark>ota</mark>');
  });

  it('没有命中与标题里的尖括号都按字转义', () => {
    expect(markText('a < b & c', 'PendSV')).toBe('a &lt; b &amp; c');
  });

  it('空查询原样转义', () => {
    expect(markText('<b>标题</b>', '  ')).toBe('&lt;b&gt;标题&lt;/b&gt;');
  });
});
