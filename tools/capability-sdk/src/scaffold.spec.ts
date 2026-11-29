/**
 * ECO-20 脚手架门禁：模板必须**当场可过校验器**。
 * 这是「模板本身遵守同一契约」的唯一可执行证明——文档写一百遍不如 validate 一次。
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { validateFile } from '@workbench/ecosystem-catalog';
import {
  assertComponentId,
  fileNameFor,
  initWorkspace,
  isScaffoldKind,
  newComponent,
  renderComponent,
  SCAFFOLD_KINDS,
} from './scaffold';

let root: string;

beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'cap-sdk-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('模板渲染', () => {
  it('五类模板全部能过同一套校验器（无警告之外无阻断）', () => {
    for (const kind of SCAFFOLD_KINDS) {
      const rendered = renderComponent(kind, 'demo-component');
      expect(rendered.fileName).toBe(fileNameFor(kind));
      // 文件名必须与 CLI 分派一致（kind 前缀会让 basename 对不上）
      const path = join(root, rendered.fileName);
      writeFileSync(path, rendered.content);
      const result = validateFile(path);
      expect(result.ok, `${kind}: ${JSON.stringify(result)}`).toBe(true);
      if (result.ok) expect(result.kind).toBe(kind);
    }
  });

  it('provider 模板不写明文 Key，只写 vault: 引用', () => {
    const rendered = renderComponent('provider', 'demo-provider');
    expect(rendered.content).toContain('vault:provider/demo-provider');
    expect(rendered.content).not.toMatch(/sk-[A-Za-z0-9]{12,}/);
  });

  it('id 规则：kebab-case、小写开头、≤64', () => {
    expect(() => assertComponentId('demo-component')).not.toThrow();
    expect(() => assertComponentId('Demo')).toThrow('kebab-case');
    expect(() => assertComponentId('9lives')).toThrow('kebab-case');
    expect(() => assertComponentId('a'.repeat(65))).toThrow('64');
  });

  it('game-mod / asset-pack 不在可生成类型内（没有统一契约就不造裸 JSON）', () => {
    expect(isScaffoldKind('game-mod')).toBe(false);
    expect(isScaffoldKind('asset-pack')).toBe(false);
    expect(isScaffoldKind('plugin')).toBe(true);
  });
});

describe('newComponent', () => {
  it('生成到 <root>/<id>/<fileName>，重复生成拒绝，--force 覆盖', () => {
    const first = newComponent({ kind: 'skill', id: 'demo-skill', rootDir: root });
    expect(existsSync(first.filePath)).toBe(true);
    expect(first.filePath).toBe(join(root, 'demo-skill', 'SKILL.md'));
    expect(() => newComponent({ kind: 'skill', id: 'demo-skill', rootDir: root })).toThrow('已存在');

    writeFileSync(first.filePath, '已被修改');
    newComponent({ kind: 'skill', id: 'demo-skill', rootDir: root, force: true });
    expect(readFileSync(first.filePath, 'utf8')).toContain('name: demo-skill');
  });
});

describe('initWorkspace', () => {
  it('空目录初始化出 README + 插件 + Skill，且两个声明都能过校验', () => {
    const dir = join(root, 'workspace');
    const { files } = initWorkspace({ dir });
    expect(files).toHaveLength(3);
    expect(existsSync(join(dir, 'README.md'))).toBe(true);
    for (const file of [join(dir, 'plugins', 'hello-whale', 'manifest.json'), join(dir, 'skills', 'hello-skill', 'SKILL.md')]) {
      const result = validateFile(file);
      expect(result.ok, `${file}: ${JSON.stringify(result)}`).toBe(true);
    }
  });

  it('已存在的空目录可初始化；非空目录拒绝；--force 放行', () => {
    const dir = join(root, 'existing-empty');
    // 先建空目录再 init：覆盖「目录已存在但为空」分支
    mkdirSync(dir);
    initWorkspace({ dir });
    // 已初始化过（现在非空）→ 不加 --force 拒绝
    expect(() => initWorkspace({ dir })).toThrow('目录非空');
    expect(() => initWorkspace({ dir, force: true })).not.toThrow();
  });

  it('目标不是目录 → 如实拒绝', () => {
    const file = join(root, 'not-a-dir');
    writeFileSync(file, 'x');
    expect(() => initWorkspace({ dir: file })).toThrow('不是目录');
  });
});
