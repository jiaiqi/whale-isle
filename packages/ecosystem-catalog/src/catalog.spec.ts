/**
 * ECO-04 门禁：投影器 + 目录聚合 + 内置能力清单。
 *
 * 三条要守住的东西：
 *   1. **投影不改状态**——每个 `project*` 是纯函数，同输入同输出，且产出过 Zod 校验；
 *   2. **单域失败不拖垮整体**——某域 `snapshot()` 抛错时，其余域照常出条目，失败如实留档；
 *   3. **内置能力清单不说谎**——每条 `verification.level` 不得高于实际证据
 *      （`llm-planner` 两季真机达秋1但物理 F7/Windows 未验，必须留 `e2e-host`）。
 */
import { describe, expect, it } from 'vitest';
import { EcosystemComponentSchema } from '@workbench/shared-protocol';
import {
  describeConflicts,
  EcosystemCatalog,
  resolveDependencies,
  type EcosystemSource,
} from './catalog';
import {
  projectAdapter,
  projectAssetPack,
  projectGameMod,
  projectNative,
  projectPlugin,
  projectProvider,
  projectSkill,
  projectSongAsset,
} from './project';
import { nativeCapabilityNames, nativeComponents, nativeSource } from './native-registry';

describe('投影器：产出必定过 Zod 校验', () => {
  it('projectNative 产出的每条都能被 EcosystemComponentSchema 解析', () => {
    const component = projectNative({
      namespace: 'whale',
      name: 'demo',
      displayName: '演示能力',
      verification: { level: 'simulation', at: '2026-11-28' },
    });
    expect(() => EcosystemComponentSchema.parse(component)).not.toThrow();
    expect(component.componentId).toBe('native:whale:demo');
    // native 随软件走，永远已安装且全局启用
    expect(component.installState).toBe('installed');
    expect(component.enabledScope).toBe('global');
    // 原创能力 → 原创许可 → 资产状态 commercial-ok
    expect(component.licenseScope).toBe('original-owned');
    expect(component.assetLicenseState).toBe('commercial-ok');
  });

  it('projectPlugin：builtin-trusted → built-in 来源；第三方 → local-dir', () => {
    const base = {
      namespace: 'builtin',
      id: 'pet-stage',
      name: '桌宠舞台',
      version: '1.0.0',
      enabled: true,
      processState: 'running' as const,
      permissionState: 'granted' as const,
      health: { status: 'ok' as const, restarts: 0 },
    };
    const builtin = projectPlugin({ ...base, trustLevel: 'builtin-trusted' });
    expect(builtin.sourceType).toBe('built-in');
    expect(builtin.componentId).toBe('plugin:builtin:pet-stage');

    const thirdParty = projectPlugin({ ...base, id: 'third', trustLevel: 'third-party-isolated' });
    expect(thirdParty.sourceType).toBe('local-dir');
  });

  it('projectPlugin：extensions 与 tools 都进 providedCapabilities，风险等级透传', () => {
    const component = projectPlugin({
      namespace: 'builtin',
      id: 'x',
      name: 'X',
      version: '1.0.0',
      enabled: true,
      trustLevel: 'builtin-trusted',
      processState: 'running',
      permissionState: 'granted',
      health: { status: 'ok', restarts: 0 },
      extensions: ['pet.control', 'obs.overlay'],
      tools: [{ name: 'pet_say', riskTier: 'P2_REVERSIBLE_WRITE' }],
    });
    expect(component.providedCapabilities).toContainEqual({ kind: 'extension', id: 'pet.control' });
    expect(component.providedCapabilities).toContainEqual({ kind: 'extension', id: 'obs.overlay' });
    expect(component.providedCapabilities).toContainEqual({ kind: 'tool', id: 'pet_say', riskTier: 'P2_REVERSIBLE_WRITE' });
  });

  it('projectSkill：blocked 的 Skill 即便 enabled 也不可启用（安全扫描结论优先）', () => {
    const manifest = {
      id: 'bad-skill',
      name: '危险技能',
      description: '',
      version: '1.0.0',
      source: 'local',
      license: 'MIT',
      scope: 'global' as const,
      declaredPermissions: ['fs:read'],
      dependencies: ['other-skill'],
      safetyStatus: 'blocked' as const,
      enabled: true,
    };
    const component = projectSkill({ namespace: 'user', manifest });
    expect(component.enabledScope).toBe('disabled');
    expect(component.health.status).toBe('error');
    expect(component.health.summary).toContain('blocked');
  });

  it('projectSkill：dependencies 字符串数组升级成结构化依赖，未解析标 resolved=false', () => {
    const component = projectSkill({
      namespace: 'user',
      manifest: {
        id: 's', name: 'S', description: '', version: '1.0.0', source: 'local', license: 'MIT',
        scope: 'global', declaredPermissions: [], dependencies: ['a', 'b'],
        safetyStatus: 'clean', enabled: true,
      },
    });
    expect(component.dependencies).toEqual([
      { name: 'a', kind: 'required', resolved: false },
      { name: 'b', kind: 'required', resolved: false },
    ]);
  });

  it('projectGameMod：启用了但没加载 → degraded（真机最常见的「改名没生效」）', () => {
    const base = {
      namespace: 'stardew',
      gameId: 'stardew',
      uniqueId: 'BlindWhaleFarmer',
      name: '盲鲸农夫',
      version: '1.2.0',
      enabled: true,
    };
    const notLoaded = projectGameMod({ ...base, loaded: false });
    expect(notLoaded.processState).toBe('degraded');
    expect(notLoaded.health.status).toBe('warn');
    expect(notLoaded.componentId).toBe('game-mod:stardew:BlindWhaleFarmer');

    const loaded = projectGameMod({ ...base, loaded: true });
    expect(loaded.processState).toBe('running');
    expect(loaded.health.status).toBe('ok');

    const disabled = projectGameMod({ ...base, enabled: false, loaded: false });
    expect(disabled.processState).toBe('stopped');
  });

  it('projectGameMod：有 sourceRepository → git-release，否则 bundled', () => {
    const base = {
      namespace: 'stardew', gameId: 'stardew', uniqueId: 'X', name: 'X', version: '1.0.0',
      enabled: true, loaded: true,
    };
    expect(projectGameMod(base).sourceType).toBe('bundled');
    expect(projectGameMod({ ...base, sourceRepository: 'o/r' }).sourceType).toBe('git-release');
  });

  it('projectProvider：verifiedLevel 优先于 verification', () => {
    const component = projectProvider({
      namespace: 'whale',
      kind: 'tts',
      providerId: 'mimo-tts',
      displayName: 'MiMo TTS',
      enabled: true,
      connectionState: 'connected',
      health: { status: 'ok', restarts: 0 },
      verifiedLevel: 'real-device',
      verifiedAt: '2026-11-28',
      verifiedNote: '真机发声通过',
    });
    expect(component.verification.level).toBe('real-device');
    expect(component.verification.note).toBe('真机发声通过');
    expect(component.componentId).toBe('provider:whale:tts-mimo-tts');
  });

  it('projectAssetPack：旧枚举优先于 SPDX 推断（声明优于推断）', () => {
    // 同时给了旧枚举和 SPDX：旧枚举是作者声明的，必须赢
    const component = projectAssetPack({
      namespace: 'whale',
      packId: 'aboutme-pets',
      displayName: 'aboutme 九角色',
      licenseScopeRaw: 'DEV_ONLY_NON_COMMERCIAL',
      spdxLicense: 'MIT',
    });
    expect(component.licenseScope).toBe('dev-only-non-commercial');
    expect(component.licenseScopeSource).toBe('declared');
    expect(component.assetLicenseState).toBe('dev-only');
  });

  it('projectSongAsset：licensed_livestream 的歌曲资产状态是 needs-authorization', () => {
    const component = projectSongAsset({
      namespace: 'whale',
      songId: 'song-1',
      title: '某首歌',
      licenseScopeRaw: 'licensed_livestream',
    });
    expect(component.licenseScope).toBe('needs-authorization');
    expect(component.assetLicenseState).toBe('needs-authorization');
  });

  it('projectAdapter：原创适配器 → original-owned', () => {
    const component = projectAdapter({
      namespace: 'whale',
      adapterId: 'stardew',
      displayName: '星露谷适配器',
      enabled: true,
      connectionState: 'connected',
      health: { status: 'ok', restarts: 0 },
    });
    expect(component.componentId).toBe('adapter:whale:stardew');
    expect(component.licenseScope).toBe('original-owned');
  });
});

describe('投影器：可选字段有值时的分支', () => {
  it('projectPlugin 带全可选字段（来源/哈希/作者/许可）', () => {
    const component = projectPlugin({
      namespace: 'community',
      id: 'full',
      name: '全字段插件',
      version: '2.0.0',
      description: '描述',
      author: '某作者',
      license: 'Apache-2.0',
      enabled: false,
      trustLevel: 'third-party-isolated',
      processState: 'stopped',
      permissionState: 'denied',
      health: { status: 'warn', summary: '权限被拒', restarts: 2 },
      extensions: [],
      tools: [],
      requiredPermissions: [{ resource: 'fs:write', policy: 'ask', riskTier: 'P3_EXTERNAL_WRITE' }],
      sourceRepository: 'owner/repo',
      sourceCommit: 'abc123',
      contentHash: 'sha256:deadbeef',
      installState: 'install-failed',
      verification: { level: 'simulation', at: '2026-11-28', note: '单测' },
    });
    expect(component.sourceRepository).toBe('owner/repo');
    expect(component.sourceCommit).toBe('abc123');
    expect(component.contentHash).toBe('sha256:deadbeef');
    expect(component.publisher).toBe('某作者');
    expect(component.licenseScope).toBe('commercial-ok');
    expect(component.installState).toBe('install-failed');
    expect(component.enabledScope).toBe('disabled');
    expect(component.requiredPermissions[0]).toMatchObject({ resource: 'fs:write', riskTier: 'P3_EXTERNAL_WRITE' });
  });

  it('projectSkill 带 resolvedDependencies 时以解析结果为准', () => {
    const component = projectSkill({
      namespace: 'user',
      manifest: {
        id: 's', name: 'S', description: '描述', version: '2.0.0', source: 'remote',
        license: 'CC-BY-NC-4.0', scope: 'character', declaredPermissions: ['net:http'],
        dependencies: ['ignored'], safetyStatus: 'warning', enabled: true,
      },
      resolvedDependencies: [{ componentId: 'skill:user:other', name: 'other', kind: 'optional', resolved: true }],
      installState: 'installing',
      verification: { level: 'e2e-host', at: '2026-11-28' },
    });
    expect(component.dependencies).toHaveLength(1);
    expect(component.dependencies[0]!.componentId).toBe('skill:user:other');
    expect(component.sourceType).toBe('user-provided');
    expect(component.licenseScope).toBe('dev-only-non-commercial');
    expect(component.enabledScope).toBe('character');
    expect(component.health.status).toBe('warn');
  });

  it('projectGameMod 带全可选字段', () => {
    const component = projectGameMod({
      namespace: 'stardew',
      gameId: 'stardew',
      uniqueId: 'FullMod',
      name: '全字段 Mod',
      version: '3.0.0',
      author: '作者',
      description: '描述',
      enabled: true,
      loaded: true,
      gameVersionRange: '>=1.6',
      sourceRepository: 'o/r',
      sourceCommit: 'c0ffee',
      contentHash: 'sha256:beef',
      license: 'MIT',
      runtimeRequirements: [{ kind: 'smapi', id: 'smapi', versionRange: '>=4', satisfied: true }],
      installState: 'installed',
      verification: { level: 'real-device', at: '2026-11-28', note: '真机加载' },
    });
    expect(component.gameVersionRange).toBe('>=1.6');
    expect(component.sourceCommit).toBe('c0ffee');
    expect(component.licenseScope).toBe('commercial-ok');
    expect(component.runtimeRequirements[0]).toMatchObject({ kind: 'smapi', satisfied: true });
    expect(component.verification.level).toBe('real-device');
  });

  it('projectAssetPack 不带旧枚举时退回 SPDX 推断，且带全可选字段', () => {
    const component = projectAssetPack({
      namespace: 'whale',
      packId: 'pixel-avatar',
      displayName: '像素化身',
      version: '1.0.0',
      description: '描述',
      spdxLicense: 'CC-BY-SA-4.0',
      sourceRepository: 'o/r',
      sourceCommit: 'abc',
      contentHash: 'sha256:xx',
      fileCount: 120,
      bytes: 4096,
      supportedCharacters: ['char_xiaojing'],
      installState: 'installed',
      verification: { level: 'e2e-host', at: '2026-11-28' },
    });
    expect(component.licenseScope).toBe('redistribution-with-attribution');
    expect(component.licenseScopeSource).toBe('inferred');
    expect(component.sourceType).toBe('git-commit');
    expect(component.sourceCommit).toBe('abc');
    expect(component.supportedCharacters).toEqual(['char_xiaojing']);
  });

  it('projectAssetPack 两个许可字段都缺时 → unknown', () => {
    const component = projectAssetPack({ namespace: 'whale', packId: 'x', displayName: 'X' });
    expect(component.licenseScope).toBe('unknown');
    expect(component.license).toBe('UNKNOWN');
  });

  it('projectSongAsset 带 attribution 时透传', () => {
    const component = projectSongAsset({
      namespace: 'whale',
      songId: 's2',
      title: '有署名的歌',
      licenseScopeRaw: 'licensed_commercial',
      attribution: '原唱：某人',
      installState: 'installed',
      verification: { level: 'real-platform', at: '2026-11-28' },
    });
    expect(component.attribution).toBe('原唱：某人');
    expect(component.licenseScope).toBe('commercial-ok');
  });

  it('projectProvider 无 verifiedLevel 时用 verification', () => {
    const component = projectProvider({
      namespace: 'whale',
      kind: 'model',
      providerId: 'deepseek',
      displayName: 'DeepSeek',
      version: '1.0.0',
      description: '模型',
      enabled: false,
      connectionState: 'auth-required',
      health: { status: 'warn', summary: '缺 Key', restarts: 0 },
      verification: { level: 'simulation', at: '2026-11-28' },
    });
    expect(component.verification.level).toBe('simulation');
    expect(component.connectionState).toBe('auth-required');
    expect(component.enabledScope).toBe('disabled');
  });

  it('projectNative 带全可选字段', () => {
    const component = projectNative({
      namespace: 'whale',
      name: 'full-native',
      displayName: '全字段内置能力',
      version: '1.0.0',
      description: '描述',
      providedCapabilities: [{ kind: 'tool', id: 'x', riskTier: 'P0_READ' }],
      requiredPermissions: [{ resource: 'read', policy: 'allow' }],
      supportedCharacters: ['char_xiaojing'],
      installState: 'installed',
      verification: { level: 'real-device', at: '2026-11-28', note: '真机' },
    });
    expect(component.supportedCharacters).toEqual(['char_xiaojing']);
    expect(component.providedCapabilities[0]).toMatchObject({ kind: 'tool', riskTier: 'P0_READ' });
  });

  it('projectAdapter 带全可选字段', () => {
    const component = projectAdapter({
      namespace: 'whale',
      adapterId: 'douyin',
      displayName: '抖音平台适配器',
      version: '1.0.0',
      enabled: false,
      connectionState: 'unreachable',
      health: { status: 'error', summary: 'CDP 未连上', restarts: 1 },
      providedCapabilities: [{ kind: 'action', id: 'live.send' }],
      installState: 'installed',
      verification: { level: 'simulation', at: '2026-11-28' },
    });
    expect(component.connectionState).toBe('unreachable');
    expect(component.health.status).toBe('error');
    expect(component.enabledScope).toBe('disabled');
  });
});

describe('resolveDependencies：只填能不能找到，不判断版本', () => {
  it('按 componentId 与裸名字两种方式解析', () => {
    const a = projectNative({ namespace: 'whale', name: 'a', displayName: 'A' });
    const b = projectNative({ namespace: 'whale', name: 'b', displayName: 'B' });
    const dependent = projectNative({
      namespace: 'whale', name: 'c', displayName: 'C',
    });
    // 手工构造依赖：一个按 id，一个按名字
    const withDeps = {
      ...dependent,
      dependencies: [
        { componentId: a.componentId, name: 'a', kind: 'required' as const, resolved: false },
        { name: 'b', kind: 'optional' as const, resolved: false },
        { name: 'missing', kind: 'required' as const, resolved: false },
      ],
    };
    const resolved = resolveDependencies([a, b, withDeps]);
    const target = resolved.find((c) => c.name === 'c')!;
    expect(target.dependencies[0]).toMatchObject({ componentId: a.componentId, resolved: true });
    expect(target.dependencies[1]).toMatchObject({ componentId: b.componentId, resolved: true });
    // 找不到的保留原文并标 false，不删也不猜
    expect(target.dependencies[2]).toEqual({ name: 'missing', kind: 'required', resolved: false });
  });

  it('无依赖的组件原样返回（不产生新对象）', () => {
    const a = projectNative({ namespace: 'whale', name: 'a', displayName: 'A' });
    const [result] = resolveDependencies([a]);
    expect(result).toBe(a);
  });

  it('裸名字解析遇同名时保留第一个（确定但不稳定，真实装配应由各域解决冲突）', () => {
    const first = projectNative({ namespace: 'whale', name: 'dup', displayName: '第一个' });
    const second = projectNative({ namespace: 'builtin', name: 'dup', displayName: '第二个' });
    const dependent = {
      ...projectNative({ namespace: 'whale', name: 'needs', displayName: 'N' }),
      dependencies: [{ name: 'dup', kind: 'required' as const, resolved: false }],
    };
    const resolved = resolveDependencies([first, second, dependent]);
    const target = resolved.find((c) => c.name === 'needs')!;
    expect(target.dependencies[0]!.componentId).toBe(first.componentId);
  });
});

describe('describeConflicts：潜在冲突保留，不静默删', () => {
  it('指向不存在的组件时 present=false 但保留 componentId', () => {
    const a = projectNative({ namespace: 'whale', name: 'a', displayName: 'A' });
    const withConflict = { ...a, conflicts: ['plugin:user:evil', 'native:whale:b'] };
    const b = projectNative({ namespace: 'whale', name: 'b', displayName: 'B' });
    const described = describeConflicts(withConflict, [withConflict, b]);
    expect(described).toEqual([
      { componentId: 'plugin:user:evil', present: false },
      { componentId: 'native:whale:b', present: true, displayName: 'B' },
    ]);
  });
});

describe('EcosystemCatalog：聚合与失败隔离', () => {
  const source = (domain: string, items: ReturnType<typeof projectNative>[]): EcosystemSource =>
    ({ domain, snapshot: () => items });

  it('多源聚合，条目合并', async () => {
    const catalog = new EcosystemCatalog()
      .register(source('a', [projectNative({ namespace: 'whale', name: 'x', displayName: 'X' })]))
      .register(source('b', [projectNative({ namespace: 'whale', name: 'y', displayName: 'Y' })]));
    const snapshot = await catalog.snapshot();
    expect(snapshot.components.map((c) => c.name).sort()).toEqual(['x', 'y']);
    expect(snapshot.failures).toEqual([]);
  });

  it('单域抛错 → 记进 failures，其余域照常出条目（不用空数组冒充「没有组件」）', async () => {
    const catalog = new EcosystemCatalog()
      .register(source('good', [projectNative({ namespace: 'whale', name: 'x', displayName: 'X' })]))
      .register({ domain: 'broken', snapshot: () => { throw new Error('磁盘读不到'); } });
    const snapshot = await catalog.snapshot();
    expect(snapshot.components).toHaveLength(1);
    expect(snapshot.failures).toEqual([{ domain: 'broken', error: '磁盘读不到' }]);
  });

  it('非 Error 抛出也能留档（不能因为 throw 了个字符串就丢失归因）', async () => {
    const catalog = new EcosystemCatalog()
      .register({ domain: 'weird', snapshot: () => { throw 'not-an-error'; } });
    const snapshot = await catalog.snapshot();
    expect(snapshot.failures).toEqual([{ domain: 'weird', error: 'not-an-error' }]);
  });

  it('重复注册同域抛错（静默覆盖会让「为什么少了一个域」极难排查）', () => {
    const catalog = new EcosystemCatalog().register(source('a', []));
    expect(() => catalog.register(source('a', []))).toThrow(/已注册/);
  });

  it('同一 componentId 只留一份（装配错误时不炸）', async () => {
    const dup = projectNative({ namespace: 'whale', name: 'x', displayName: 'X' });
    const catalog = new EcosystemCatalog()
      .register(source('a', [dup]))
      .register(source('b', [{ ...dup, displayName: '重复的 X' }]));
    const snapshot = await catalog.snapshot();
    expect(snapshot.components).toHaveLength(1);
    // 先到的赢
    expect(snapshot.components[0]!.displayName).toBe('X');
  });

  it('快照带时间戳（UI 显示新鲜度用）', async () => {
    const fixed = new Date('2026-11-28T10:00:00Z');
    const snapshot = await new EcosystemCatalog().snapshot(() => fixed);
    expect(snapshot.at).toBe('2026-11-28T10:00:00.000Z');
  });

  it('domains() 列出已注册域', () => {
    const catalog = new EcosystemCatalog().register(source('a', [])).register(source('b', []));
    expect(catalog.domains()).toEqual(['a', 'b']);
  });
});

describe('内置能力清单：不说谎', () => {
  it('每条都能被 schema 解析，且 componentId 唯一', () => {
    const components = nativeComponents();
    expect(components.length).toBeGreaterThan(15);
    const ids = new Set(components.map((c) => c.componentId));
    expect(ids.size).toBe(components.length);
    for (const component of components) {
      expect(() => EcosystemComponentSchema.parse(component)).not.toThrow();
    }
  });

  it('llm-planner 不得高于 e2e-host（两季真机达秋1但物理 F7/Windows 未验）', () => {
    const planner = nativeComponents().find((c) => c.name === 'llm-planner')!;
    const order = ['none', 'simulation', 'e2e-host', 'real-device', 'real-platform'];
    expect(order.indexOf(planner.verification.level)).toBeLessThanOrEqual(order.indexOf('e2e-host'));
  });

  it('每条 native 都带证据备注（不能有「验证了但不知道凭什么」的条目）', () => {
    for (const component of nativeComponents()) {
      expect(component.verification.level).not.toBe('none');
      expect(component.verification.note, `${component.name} 缺证据备注`).toBeTruthy();
      expect(component.verification.at).toBe('2026-11-28');
    }
  });

  it('nativeCapabilityNames 与 nativeComponents 一一对应', () => {
    expect(nativeCapabilityNames().sort()).toEqual(nativeComponents().map((c) => c.name).sort());
  });

  it('nativeSource 可直接注册进目录', async () => {
    const snapshot = await new EcosystemCatalog().register(nativeSource()).snapshot();
    expect(snapshot.failures).toEqual([]);
    expect(snapshot.components.length).toBe(nativeComponents().length);
  });
});
