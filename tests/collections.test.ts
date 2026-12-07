import { describe, it, expect } from 'vitest';
import { buildIds, isDraft } from '../src/lib/slug';

describe('buildIds', () => {
  it('去掉路径和 .md，按 slug() 生成标识', () => {
    const files = [{ file: '嵌入式软件开发/RTOS/FreeRTOS 任务切换：PendSV 与现场出入栈.md' }];
    expect(buildIds(files).get(files[0].file)).toBe('freertos-任务切换-pendsv-与现场出入栈');
  });

  it('不同文件夹里的同名笔记报错，并指出两个文件', () => {
    expect(() => buildIds([{ file: 'a/x.md' }, { file: 'b/x.md' }])).toThrow(
      /同名.*a\/x\.md.*b\/x\.md/s,
    );
  });

  it('Windows 路径分隔符也能取到文件名', () => {
    const files = [{ file: 'a\\b\\知识库使用指南.md' }];
    expect(buildIds(files).get(files[0].file)).toBe('知识库使用指南');
  });
});

describe('isDraft', () => {
  it('属性里写了 draft: true', () => {
    expect(isDraft({ draft: true }, 'notes/a.md')).toBe(true);
  });

  it('文件在收件箱目录下', () => {
    expect(isDraft({}, 'notes/收件箱/b.md')).toBe(true);
  });

  it('普通笔记不是草稿', () => {
    expect(isDraft({}, 'notes/a.md')).toBe(false);
    expect(isDraft({ draft: false }, 'notes/收件箱/b.md')).toBe(true);
  });
});
