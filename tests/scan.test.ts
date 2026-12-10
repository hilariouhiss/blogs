import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseAllowlist, run, scanFileHits, scanText } from '../scripts/build/scan-secrets.mjs';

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

const roots: string[] = [];

const makeBase = () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-secrets-'));
  roots.push(base);
  return base;
};

const write = (base: string, relative: string, text: string) => {
  const full = path.join(base, relative);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
};

afterAll(() => {
  for (const base of roots) fs.rmSync(base, { recursive: true, force: true });
});

describe('run（命令行入口）', () => {
  it('命中返回 1，并跳过 .obsidian/.trash 下的文件', () => {
    const base = makeBase();
    write(base, 'src/content/notes/命中.md', '第一行\npassword: demo\n');
    write(base, 'src/content/notes/.obsidian/秘密.md', 'password: hidden\n');
    write(base, 'src/content/notes/.trash/旧.md', 'password: trash\n');

    const logs: string[] = [];
    const errors: string[] = [];
    const code = run({
      base,
      log: (line: string) => logs.push(line),
      error: (line: string) => errors.push(line),
    });

    expect(code).toBe(1);
    expect(errors.some((line) => line.startsWith('src/content/notes/命中.md:2 '))).toBe(true);
    expect(
      [...logs, ...errors].some((line) => line.includes('.obsidian') || line.includes('.trash')),
    ).toBe(false);
  });

  it('白名单里的命中返回 0，但仍然打印', () => {
    const base = makeBase();
    write(base, 'src/content/notes/命中.md', '第一行\npassword: demo\n');
    write(base, 'scan-secrets.allow', 'src/content/notes/命中.md:2 示例值\n');

    const logs: string[] = [];
    const errors: string[] = [];
    const code = run({
      base,
      log: (line: string) => logs.push(line),
      error: (line: string) => errors.push(line),
    });

    expect(code).toBe(0);
    expect(logs.some((line) => line.includes('命中.md:2') && line.includes('白名单：示例值'))).toBe(
      true,
    );
    expect(errors).toEqual([]);
  });

  it('干净的内容返回 0；没有内容目录返回 2', () => {
    const clean = makeBase();
    write(clean, 'src/content/notes/好.md', '# 好\n');
    const code = run({ base: clean, log: () => {}, error: () => {} });
    expect(code).toBe(0);

    expect(run({ base: makeBase(), log: () => {}, error: () => {} })).toBe(2);
  });
});
