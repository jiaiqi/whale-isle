/**
 * ECO-20 CLI 门禁：参数解析、目录收集、退出码与 JSON 输出。
 * 校验规则本身不在这里测（复用 ecosystem-catalog 的 validate.spec）。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collectTargets, messageOf, parseArgs, runCli, type CliIo } from './sdk';

let root: string;

beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'cap-sdk-cli-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

function fakeIo(cwd = process.cwd()): { io: CliIo; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return { io: { out: (l) => out.push(l), err: (l) => err.push(l), cwd: () => cwd }, out, err };
}

describe('parseArgs', () => {
  it('help 四种写法', () => {
    for (const argv of [[], ['help'], ['--help'], ['-h']]) {
      expect(parseArgs(argv).cmd).toBe('help');
    }
  });

  it('validate：路径 / --json / 缺路径 / 未知参数', () => {
    expect(parseArgs(['validate', 'a', 'b'])).toEqual({ cmd: 'validate', paths: ['a', 'b'], json: false });
    expect(parseArgs(['validate', 'a', '--json'])).toEqual({ cmd: 'validate', paths: ['a'], json: true });
    expect(parseArgs(['validate']).cmd).toBe('error');
    expect(parseArgs(['validate', '--bad']).cmd).toBe('error');
  });

  it('init：单目录 / 缺参 / 多参 / --force / 未知参数', () => {
    expect(parseArgs(['init', 'w'])).toEqual({ cmd: 'init', dir: 'w', force: false });
    expect(parseArgs(['init', 'w', '--force'])).toEqual({ cmd: 'init', dir: 'w', force: true });
    expect(parseArgs(['init']).cmd).toBe('error');
    expect(parseArgs(['init', 'a', 'b']).cmd).toBe('error');
    expect(parseArgs(['init', '--bad']).cmd).toBe('error');
  });

  it('new：默认目录 / --dir / --force / 各类参数错误', () => {
    expect(parseArgs(['new', 'plugin', 'demo'])).toEqual({ cmd: 'new', kind: 'plugin', id: 'demo', dir: '.', force: false });
    expect(parseArgs(['new', 'skill', 'demo', '--dir', 'w', '--force']))
      .toEqual({ cmd: 'new', kind: 'skill', id: 'demo', dir: 'w', force: true });
    expect(parseArgs(['new']).cmd).toBe('error');
    expect(parseArgs(['new', 'plugin']).cmd).toBe('error');
    expect(parseArgs(['new', 'plugin', 'demo', 'extra']).cmd).toBe('error');
    expect(parseArgs(['new', 'plugin', 'Bad']).cmd).toBe('error');
    expect(parseArgs(['new', 'game-mod', 'demo']).cmd).toBe('error');
    expect(parseArgs(['new', 'plugin', 'demo', '--dir']).cmd).toBe('error');
    expect(parseArgs(['new', 'plugin', 'demo', '--bad']).cmd).toBe('error');
  });

  it('未知命令 → error', () => {
    expect(parseArgs(['frobnicate']).cmd).toBe('error');
  });

  it('messageOf 覆盖 Error 与字符串', () => {
    expect(messageOf(new Error('boom'))).toBe('boom');
    expect(messageOf('raw')).toBe('raw');
  });
});

describe('collectTargets', () => {
  it('递归只收五种声明文件名，跳过 node_modules/.git/dist，排序稳定', () => {
    mkdirSync(join(root, 'plugins', 'p'), { recursive: true });
    mkdirSync(join(root, 'skills', 's'), { recursive: true });
    mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
    writeFileSync(join(root, 'plugins', 'p', 'manifest.json'), '{}');
    writeFileSync(join(root, 'skills', 's', 'SKILL.md'), '---\n---\n');
    writeFileSync(join(root, 'notes.json'), '{}');
    writeFileSync(join(root, 'node_modules', 'x', 'manifest.json'), '{}');
    const found = collectTargets(root);
    expect(found).toEqual([join(root, 'plugins', 'p', 'manifest.json'), join(root, 'skills', 's', 'SKILL.md')].sort());
  });

  it('直接传文件原样返回', () => {
    const file = join(root, 'anything.json');
    writeFileSync(file, '{}');
    expect(collectTargets(file)).toEqual([file]);
  });
});

describe('runCli', () => {
  it('help → 0；参数错误 → 2', () => {
    const help = fakeIo();
    expect(runCli(['help'], help.io)).toBe(0);
    expect(help.out.join('\n')).toContain('Capability SDK');

    const bad = fakeIo();
    expect(runCli(['nope'], bad.io)).toBe(2);
    expect(bad.err.join('\n')).toContain('参数错误');
  });

  it('validate 真实示例 → 0 且打印汇总；--json 输出可解析', () => {
    const examples = join(import.meta.dirname, '../../../docs/examples');
    const text = fakeIo();
    expect(runCli(['validate', examples], text.io)).toBe(0);
    expect(text.out.join('\n')).toContain('汇总：');

    const json = fakeIo();
    expect(runCli(['validate', examples, '--json'], json.io)).toBe(0);
    const rows = JSON.parse(json.out.join('\n')) as Array<{ ok: boolean }>;
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows.every((row) => row.ok)).toBe(true);
  });

  it('validate 坏声明 → 1；缺失路径 → 1；空目录 → 1', () => {
    mkdirSync(join(root, 'bad'), { recursive: true });
    writeFileSync(join(root, 'bad', 'manifest.json'), '{ broken');
    const bad = fakeIo();
    expect(runCli(['validate', join(root, 'bad')], bad.io)).toBe(1);
    expect(bad.err.join('\n')).toContain('✗');

    const missing = fakeIo();
    expect(runCli(['validate', join(root, 'nope')], missing.io)).toBe(1);
    expect(missing.err.join('\n')).toContain('无法读取目标');

    const emptyDir = join(root, 'empty');
    mkdirSync(emptyDir);
    const empty = fakeIo();
    expect(runCli(['validate', emptyDir], empty.io)).toBe(1);
    expect(empty.err.join('\n')).toContain('没有找到');
  });

  it('init 成功 / 非空目录失败', () => {
    const dir = join(root, 'workspace');
    const ok = fakeIo();
    expect(runCli(['init', dir], ok.io)).toBe(0);
    expect(ok.out.join('\n')).toContain('已初始化工作区');

    const again = fakeIo();
    expect(runCli(['init', dir], again.io)).toBe(1);
    expect(again.err.join('\n')).toContain('失败');
  });

  it('new 默认当前目录 / --dir / 重复失败 / --force 成功', () => {
    const cwd = join(root, 'cwd');
    mkdirSync(cwd);
    const first = fakeIo(cwd);
    expect(runCli(['new', 'plugin', 'demo'], first.io)).toBe(0);
    expect(first.out.join('\n')).toContain(join('demo', 'manifest.json'));

    const repeat = fakeIo(cwd);
    expect(runCli(['new', 'plugin', 'demo'], repeat.io)).toBe(1);
    const forced = fakeIo(cwd);
    expect(runCli(['new', 'plugin', 'demo', '--force'], forced.io)).toBe(0);

    const elsewhere = join(root, 'out');
    const dirIo = fakeIo(cwd);
    expect(runCli(['new', 'skill', 'demo-skill', '--dir', elsewhere], dirIo.io)).toBe(0);
    expect(dirIo.out.join('\n')).toContain(join(elsewhere, 'demo-skill', 'SKILL.md'));
  });
});
