import { describe, it, expect } from 'vitest';
import { titleOf } from '../src/lib/content/title';

describe('titleOf', () => {
  it('属性里的 title 优先于正文标题和文件名', () => {
    expect(
      titleOf({ data: { title: '属性标题' }, body: '# 正文标题\n', id: '文件名' }),
    ).toBe('属性标题');
  });

  it('没有 title 时取正文第一个一级标题，去掉 # 并去掉两侧空白', () => {
    expect(
      titleOf({
        data: {},
        body: '\n#   S32K3 上电启动流程：从 SBAF / IVT 到 main  \n\n正文',
        id: 's32k3-上电启动流程-从-sbaf-与-ivt-到-main',
      }),
    ).toBe('S32K3 上电启动流程：从 SBAF / IVT 到 main');
  });

  it('二级标题不算一级标题', () => {
    expect(titleOf({ data: {}, body: '## 不是一级标题\n# 才是一级标题\n', id: 'x' })).toBe(
      '才是一级标题',
    );
  });

  it('正文没有一级标题时用 id（文件名）', () => {
    expect(titleOf({ data: {}, body: '只有正文。\n', id: '知识库使用指南' })).toBe(
      '知识库使用指南',
    );
    expect(titleOf({ data: {}, id: 'knowledge-base' })).toBe('knowledge-base');
  });

  it('title 是空字符串时继续往下找', () => {
    expect(titleOf({ data: { title: '   ' }, body: '# 正文标题\n', id: 'x' })).toBe('正文标题');
  });
});
