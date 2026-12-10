import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// AUTOSAR 是新主题：先锁住地图登记与每篇的结构，之后加笔记只增不改。
const root = fileURLToPath(new URL('../', import.meta.url));
const dir = 'src/content/notes/嵌入式软件开发/AUTOSAR';
const mapFile = 'src/content/notes/嵌入式软件开发/嵌入式软件开发地图.md';

const TITLES = [
  'AUTOSAR 是什么：分层架构、BSW 与 Classic 与 Adaptive 的分界',
  'AUTOSAR OS 如何调度：任务、调度表与优先级天花板',
  'RTE 与 SWC 如何协作：端口、运行实体与生成代码',
  'AUTOSAR 通信栈如何收发一帧：COM、PduR 与 CanIf',
  'AUTOSAR 诊断栈如何工作：DCM、DEM 与 UDS',
  'MCAL 与 ECU 抽象：从寄存器到标准驱动接口',
];

const read = (relative) => readFileSync(path.join(root, relative), 'utf8').replace(/\r\n/g, '\n');

describe('AUTOSAR 主题', () => {
  it('领域地图有 AUTOSAR 一节，六篇都勾选列出', () => {
    const section = read(mapFile)
      .split(/^## /m)
      .find((part) => part.startsWith('AUTOSAR'));
    expect(section).toBeTruthy();
    for (const title of TITLES) expect(section).toContain(`[[${title}`);
  });

  it('六篇笔记都有属性、一句话摘要与站内双链', () => {
    for (const title of TITLES) {
      const file = `${dir}/${title}.md`;
      expect(existsSync(path.join(root, file)), file).toBe(true);
      const text = read(file);
      expect(text).toMatch(/^---\n[\s\S]*?type: concept[\s\S]*?domain: AUTOSAR[\s\S]*?---\n/);
      expect(text).toContain('> [!summary]');
      expect(text).toContain('[[');
      expect(text.length).toBeGreaterThan(4000);
    }
  });
});
