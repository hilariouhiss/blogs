import { describe, it, expect } from 'vitest';
import { parseMap, checkMap } from '../src/lib/content/map';

const MAP_MD = `# 嵌入式软件开发地图

## 平台与工具链假设

- [x] [[平台假设不是笔记]]

## MCU 基础

- [x] [[启动流程]]
- [ ] [[变量存放|变量存放在哪]]

## RTOS

- [x] [[任务切换#切换过程]]

## 还没覆盖的主题

- [ ] [[还没写的笔记]]

## 使用说明

- [x] [[知识库使用指南]]
`;

describe('parseMap', () => {
  const map = parseMap(MAP_MD);

  it('只把保留标题之外的 ## 节当主题', () => {
    expect(map.topics.map((t) => t.name)).toEqual(['MCU 基础', 'RTOS']);
  });

  it('order 按出现顺序，别名与 #标题 截掉，未勾选的也算', () => {
    expect(map.order).toEqual(['启动流程', '变量存放', '任务切换']);
    expect(map.topics[0].notes).toEqual(['启动流程', '变量存放']);
  });

  it('平台假设、还没覆盖的主题、使用说明里的链接都不进 order', () => {
    expect(map.order).not.toContain('平台假设不是笔记');
    expect(map.order).not.toContain('还没写的笔记');
    expect(map.order).not.toContain('知识库使用指南');
  });

  it('CRLF 换行和标题前后的空白都能处理', () => {
    const crlf = '##  MCU 基础  \r\n\r\n- [x] [[启动流程]]\r\n- [X] [[变量存放]]\r\n';
    expect(parseMap(crlf).topics).toEqual([
      { name: 'MCU 基础', notes: ['启动流程', '变量存放'] },
    ]);
  });

  it('双链目标带路径或 .md 时归一成文件名', () => {
    const md = '## MCU 基础\n- [x] [[子目录/甲.md]]\n- [ ] [[乙]]\n';
    expect(parseMap(md)).toEqual({
      topics: [{ name: 'MCU 基础', notes: ['甲', '乙'] }],
      order: ['甲', '乙'],
    });
  });

  it('### 小节不新建主题，但下面的勾选项仍归当前主题', () => {
    const nested = '## RTOS\n\n### 调度\n\n- [x] [[任务切换]]\n';
    expect(parseMap(nested)).toEqual({
      topics: [{ name: 'RTOS', notes: ['任务切换'] }],
      order: ['任务切换'],
    });
  });

  it('普通列表项、没有勾选框的行、代码里的行都不算', () => {
    const md = [
      '## MCU 基础',
      '- [[启动流程]]',
      '- 说明文字',
      '- [x] 有勾选但没有双链',
      '```',
      '- [x] [[代码里的]]',
      '```',
    ].join('\n');
    expect(parseMap(md).order).toEqual([]);
  });

  it('没有内容或没有主题时返回空结构', () => {
    expect(parseMap('')).toEqual({ topics: [], order: [] });
    expect(parseMap('# 标题\n\n普通段落\n')).toEqual({ topics: [], order: [] });
  });
});

describe('checkMap', () => {
  const map = parseMap(MAP_MD);

  it('文件与地图一一对应时两组都为空', () => {
    expect(
      checkMap([{ file: '启动流程' }, { file: '任务切换' }, { file: '变量存放' }], map),
    ).toEqual({ missingInMap: [], missingFiles: [] });
  });

  it('地图里列了但文件不存在，按地图顺序返回', () => {
    expect(checkMap([{ file: '启动流程' }], map)).toMatchObject({
      missingInMap: ['变量存放', '任务切换'],
    });
  });

  it('文件存在但地图里没有，按传入顺序返回', () => {
    expect(checkMap([{ file: '启动流程' }, { file: '多余' }], map)).toMatchObject({
      missingFiles: ['多余'],
    });
  });

  it('两边都有缺失时一起返回', () => {
    expect(checkMap([{ file: '启动流程' }, { file: '多余' }], map)).toEqual({
      missingInMap: ['变量存放', '任务切换'],
      missingFiles: ['多余'],
    });
  });

  it('重复的文件名只报一次', () => {
    expect(checkMap([{ file: '多余' }, { file: '多余' }], map).missingFiles).toEqual(['多余']);
  });
});
