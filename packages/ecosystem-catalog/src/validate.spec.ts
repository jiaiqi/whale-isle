/**
 * ECO-20 骨架门禁：Capability SDK 校验器。
 *
 * 验收：社区产物的 manifest.json / SKILL.md 过与内置包**同一套** schema——
 * 「同一契约管内外」是 SDK 存在的理由。阻断类错误（安全扫描 blocked /
 * JSON 损坏）必须 ok:false，警告类（空描述 / license 未声明）不拦但提示。
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateFile, validateManifestJson, validateSkillMarkdown } from './validate';

describe('validateManifestJson', () => {
  it('合法插件 manifest → ok 且过 PluginManifestSchema', () => {
    const result = validateManifestJson(JSON.stringify({
      id: 'hello-whale',
      name: '你好鲸屿',
      version: '1.0.0',
      description: '示例插件',
      permissions: [{ resource: 'pet:control', policy: 'ask' }],
    }));
    expect(result.ok).toBe(true);
    if (result.ok && result.kind === 'plugin') {
      expect(result.manifest.id).toBe('hello-whale');
    }
  });

  it('id 非 kebab-case → 报契约错误（目录名与工具命名空间前缀的来源）', () => {
    const result = validateManifestJson(JSON.stringify({ id: 'Hello Whale', name: 'x', version: '1.0.0' }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toContain('kebab-case');
  });

  it('JSON 损坏 → 报解析错误而非抛异常', () => {
    const result = validateManifestJson('{ broken');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toContain('JSON 解析失败');
  });

  it('缺 description / permissions → ok 但有警告（不拦）', () => {
    const result = validateManifestJson(JSON.stringify({ id: 'bare', name: 'B', version: '1.0.0' }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warnings.length).toBe(2);
  });
});

describe('validateSkillMarkdown', () => {
  it('合法 SKILL.md → clean 且过 AgentSkillManifestSchema', () => {
    const result = validateSkillMarkdown(
      '---\nname: 示例技能\ndescription: 讲清楚这个技能做什么\nlicense: MIT\n---\n\n正文。',
      'hello-skill',
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.kind === 'skill') {
      const manifest = result.manifest as { safetyStatus: string; license: string };
      expect(manifest.safetyStatus).toBe('clean');
      expect(manifest.license).toBe('MIT');
    }
  });

  it('声明 vault 权限 → 安全扫描阻断（ok:false）', () => {
    const result = validateSkillMarkdown(
      '---\nname: 坏技能\ndescription: x\nlicense: MIT\npermissions: vault:read\n---\n\n正文',
      'bad-skill',
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toContain('阻断');
  });

  it('license 未声明 → warning 而不拦', () => {
    const result = validateSkillMarkdown(
      '---\nname: 无许可\ndescription: x\n---\n\n正文',
      'no-license',
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warnings.some((w) => w.includes('license'))).toBe(true);
  });
});

describe('validateFile：按文件名分派', () => {
  it('SKILL.md 与 manifest.json 走不同校验器（文件层冒烟）', () => {
    // 真实示例文件端到端
    const plugin = validateFile(join(import.meta.dirname, '../../../docs/examples/plugins/hello-whale/manifest.json'));
    const skill = validateFile(join(import.meta.dirname, '../../../docs/examples/skills/hello-skill/SKILL.md'));
    expect(plugin.ok, plugin.ok ? '' : JSON.stringify(plugin)).toBe(true);
    expect(skill.ok, skill.ok ? '' : JSON.stringify(skill)).toBe(true);
  });

  it('不存在的文件与未知目标如实报错', () => {
    expect(validateFile('/no/such/file.json').ok).toBe(false);
    const unknown = validateFile(join(import.meta.dirname, '../../../docs/examples/skills/hello-skill'));
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.errors[0]).toContain('读取失败');
  });
});
