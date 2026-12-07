import { describe, it, expect } from 'vitest';
import { parseAllowlist, scanFileHits, scanText } from '../scripts/scan-secrets.mjs';

// 规则按设计文档 6.6：十六进制常量与普通网址不算命中，真密钥样式与内网地址算。
describe('scanText', () => {
  it('十六进制寄存器地址不是密钥', () => {
    expect(scanText('0xE000ED04 是 ICSR')).toEqual([]);
  });

  it('AWS access key 命中', () => {
    expect(scanText('aws_key = "AKIAABCDEFGHIJKLMNOP"')).toHaveLength(1);
  });

  it('token: 形式的赋值命中', () => {
    expect(scanText('token: abcdef123456')).toHaveLength(1);
  });

  it('内网地址命中', () => {
    expect(scanText('访问 192.168.1.10 的板子')).toHaveLength(1);
  });

  it('普通中文正文没有命中', () => {
    expect(scanText('PendSV 的优先级最低')).toEqual([]);
  });

  it('命中带上行号与规则名', () => {
    expect(scanText('第一行\npassword: hunter2\n第三行')).toEqual([
      { line: 2, rule: 'password\\s*[:=]' },
    ]);
  });

  it('普通网址、localStorage 之类的词不算命中', () => {
    expect(
      scanText('见 https://example.com/docs?page=1 与 localStorage.getItem("k")'),
    ).toEqual([]);
  });

  it('每一类密钥样式都能认出来', () => {
    const samples = [
      '-----BEGIN RSA PRIVATE KEY-----',
      'passwd = root',
      'secret: s3cr3t',
      'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
      'ghp_abcdefghijklmnopqrstuvwxyz0123456789',
    ];
    for (const sample of samples) {
      expect(scanText(sample), sample).toHaveLength(1);
    }
  });

  it('每一类内网地址都能认出来', () => {
    for (const sample of ['10.1.2.3', '172.16.0.9', '172.31.255.1', 'nas.local']) {
      expect(scanText(sample), sample).toHaveLength(1);
    }
    // 172.15 与 172.32 不在私有网段。
    expect(scanText('172.15.0.1 与 172.32.0.1')).toEqual([]);
  });
});

describe('scan-secrets.allow', () => {
  it('路径加行号的白名单让命中变成“已允许”，但仍打印', () => {
    const allow = parseAllowlist(
      '# 注释行\nsrc/content/notes/示例.md:2 厂商文档里的示例密钥\n',
    );
    const hits = scanFileHits(
      'src/content/notes/示例.md',
      '第一行\npassword: demo\n',
      allow,
    );
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      file: 'src/content/notes/示例.md',
      line: 2,
      allowed: true,
      reason: '厂商文档里的示例密钥',
    });
  });

  it('同文件别的行、别的文件同一行都不受白名单影响', () => {
    const allow = parseAllowlist('src/content/notes/示例.md:2 示例\n');
    expect(
      scanFileHits('src/content/notes/示例.md', 'password: a\npassword: b\n', allow)[0]
        .allowed,
    ).toBe(false);
    expect(
      scanFileHits('src/content/notes/别的.md', 'x\npassword: a\n', allow)[0].allowed,
    ).toBe(false);
  });

  it('格式不对的白名单行直接报错，不悄悄忽略', () => {
    expect(() => parseAllowlist('src/content/notes/示例.md 少了行号\n')).toThrow(
      'scan-secrets.allow',
    );
  });
});
