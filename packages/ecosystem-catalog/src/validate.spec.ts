/**
 * ECO-20 骨架门禁：Capability SDK 校验器。
 *
 * 验收：社区产物的 manifest.json / SKILL.md 过与内置包**同一套** schema——
 * 「同一契约管内外」是 SDK 存在的理由。阻断类错误（安全扫描 blocked /
 * JSON 损坏）必须 ok:false，警告类（空描述 / license 未声明）不拦但提示。
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  validateCapabilityPackJson,
  validateFile,
  validateManifestJson,
  validateMcpServerJson,
  validateProviderJson,
  validateSkillMarkdown,
} from './validate';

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

describe('validateMcpServerJson', () => {
  it('stdio 有 command → ok；缺 command → 阻断（可解析 ≠ 可连接）', () => {
    const ok = validateMcpServerJson(JSON.stringify({ id: 'demo', label: '演示', transport: 'stdio', command: 'node' }));
    expect(ok.ok).toBe(true);
    const bad = validateMcpServerJson(JSON.stringify({ id: 'demo', label: '演示', transport: 'stdio' }));
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors[0]).toContain('command');
  });

  it('http 有 endpoint → ok；缺 endpoint → 阻断；两者都给 → 警告', () => {
    const ok = validateMcpServerJson(JSON.stringify({ id: 'demo', label: '演示', transport: 'streamable-http', endpoint: 'http://127.0.0.1:9000/mcp' }));
    expect(ok.ok).toBe(true);
    const bad = validateMcpServerJson(JSON.stringify({ id: 'demo', label: '演示', transport: 'streamable-http' }));
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors[0]).toContain('endpoint');
    const both = validateMcpServerJson(JSON.stringify({
      id: 'demo', label: '演示', transport: 'stdio', command: 'node', endpoint: 'http://127.0.0.1:9000/mcp',
    }));
    expect(both.ok).toBe(true);
    if (both.ok) expect(both.warnings[0]).toContain('同时声明');
  });

  it('坏 JSON / 契约不符 → 阻断', () => {
    expect(validateMcpServerJson('{').ok).toBe(false);
    const bad = validateMcpServerJson(JSON.stringify({ id: 'x', label: 'x', transport: 'stdio', command: 'node', timeoutMs: 0 }));
    expect(bad.ok).toBe(false);
  });
});

describe('validateProviderJson', () => {
  const valid = {
    id: 'demo-provider',
    name: '演示供应商',
    category: 'AGGREGATOR_LLM',
    variants: [{ region: 'GLOBAL', planType: 'PAY_AS_YOU_GO', baseUrl: 'https://api.example.com/v1' }],
    apiKeyMaskedOrRef: 'vault:provider/demo-provider',
    discoveredModels: [],
  };

  it('合法 → ok；空 variants / 空 models 是警告', () => {
    const result = validateProviderJson(JSON.stringify(valid));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warnings.some((w) => w.includes('discoveredModels'))).toBe(true);

    const empty = validateProviderJson(JSON.stringify({ ...valid, variants: [], discoveredModels: [] }));
    expect(empty.ok).toBe(true);
    if (empty.ok) expect(empty.warnings.some((w) => w.includes('variants'))).toBe(true);
  });

  it('空引用 / 疑似明文 Key → 阻断（Key 不进仓库）', () => {
    const empty = validateProviderJson(JSON.stringify({ ...valid, apiKeyMaskedOrRef: '' }));
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.errors[0]).toContain('不能为空');
    const plain = validateProviderJson(JSON.stringify({ ...valid, apiKeyMaskedOrRef: 'sk-abcdefghijklmnop' }));
    expect(plain.ok).toBe(false);
    if (!plain.ok) expect(plain.errors[0]).toContain('明文');
  });

  it('坏 JSON / 契约不符 → 阻断', () => {
    expect(validateProviderJson('{').ok).toBe(false);
    expect(validateProviderJson(JSON.stringify({ ...valid, category: 'NOT_A_CATEGORY' })).ok).toBe(false);
  });
});

describe('validateCapabilityPackJson', () => {
  const valid = {
    id: 'demo-pack',
    name: '演示能力包',
    version: '0.1.0',
    requires: [{ componentId: 'native:whale:llm-planner', displayName: '内置规划器' }],
    entrypoints: { navTab: 'stardew', skillIds: [] },
  };

  it('合法 → ok；非 kebab id / 空入口 → 警告不拦', () => {
    const result = validateCapabilityPackJson(JSON.stringify(valid));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warnings).toEqual([]);

    const warned = validateCapabilityPackJson(JSON.stringify({ ...valid, id: 'Demo Pack', entrypoints: { skillIds: [] } }));
    expect(warned.ok).toBe(true);
    if (warned.ok) {
      expect(warned.warnings.some((w) => w.includes('kebab-case'))).toBe(true);
      expect(warned.warnings.some((w) => w.includes('entrypoints'))).toBe(true);
    }
  });

  it('缺 requires / 坏 JSON → 阻断', () => {
    expect(validateCapabilityPackJson(JSON.stringify({ ...valid, requires: [] })).ok).toBe(false);
    expect(validateCapabilityPackJson('{').ok).toBe(false);
  });
});

describe('validateFile：按文件名分派', () => {
  it('mcp-server.json / provider.json / capability-pack.json 走各自校验器', () => {
    const dir = mkdtempSync(join(tmpdir(), 'eco-sdk-'));
    try {
      const files: Array<[string, unknown]> = [
        ['mcp-server.json', { id: 'demo', label: '演示', transport: 'stdio', command: 'node' }],
        ['provider.json', {
          id: 'demo', name: '演示', category: 'OFFICIAL_LLM',
          variants: [{ region: 'CN', planType: 'FREE_TIER', baseUrl: 'https://api.example.com/v1' }],
          apiKeyMaskedOrRef: 'vault:provider/demo', discoveredModels: [],
        }],
        ['capability-pack.json', {
          id: 'demo-pack', name: '演示包', version: '0.1.0',
          requires: [{ componentId: 'native:whale:llm-planner' }], entrypoints: { navTab: 'x', skillIds: [] },
        }],
      ];
      for (const [name, body] of files) {
        const path = join(dir, name);
        writeFileSync(path, JSON.stringify(body));
        const result = validateFile(path);
        expect(result.ok, `${name}: ${JSON.stringify(result)}`).toBe(true);
      }
      // 相对路径 'SKILL.md'（无父目录）→ id 回落 'unnamed'，不崩
      writeFileSync(join(dir, 'SKILL.md'), '---\nname: 示例\ndescription: x\nlicense: MIT\n---\n正文');
      const cwd = process.cwd();
      try {
        process.chdir(dir);
        const unnamed = validateFile('SKILL.md');
        expect(unnamed.ok).toBe(true);
        if (unnamed.ok && unnamed.kind === 'skill') expect(unnamed.manifest.id).toBe('unnamed');
      } finally {
        process.chdir(cwd);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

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
