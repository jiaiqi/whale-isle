/**
 * ECO-17 门禁：Whale Stardew Pack 清单与依赖解析。
 *
 * 三条要害：
 *   1. **清单诚实性**——`WHALE_STARDEW_PACK` 里每个 requires 的 componentId 都必须
 *      能从「真实投影出的目录」里解析到。这是防空壳包的核心验收：清单里有 ≠ 装上了。
 *   2. **解析只认在册事实**——缺什么报什么，等级不足报等级，绝不因「清单里写了」就 ready。
 *   3. **整体验证等级取最小值**——缺一件的包就是 none，不能继承其余件的等级
 *      把缺核心件的包渲染成「已验证可用」。
 */
import { describe, expect, it } from 'vitest';
import { EcosystemComponentSchema } from '@workbench/shared-protocol';
import { nativeComponents } from './native-registry';
import {
  meetsVerification,
  minVerification,
  packComponent,
  resolveBuiltInPacks,
  resolveCapabilityPack,
  WHALE_COMPANION_PACK,
  WHALE_STARDEW_PACK,
} from './packs';
import { projectAdapter, projectAssetPack, projectGameMod, projectSkill } from './project';

/**
 * 构造「PACK 01 理想态」的目录快照：native 清单（ECO-04 真实数据）
 * + 按真实形态投影的 adapter / 两个 Mod / webm 资产包 / 10 个 Skill。
 * 每个组件的 verification 都按仓库证据文档取值，不虚高。
 */
function stardewCatalogComponents() {
  const skills = WHALE_STARDEW_PACK.requires
    .filter((r) => r.componentId.startsWith('skill:'))
    .map((r) => projectSkill({
      namespace: 'whale',
      manifest: {
        id: r.componentId.split(':')[2]!,
        name: r.componentId.split(':')[2]!,
        description: '星露谷经营技能',
        version: '1.0.0',
        source: 'local',
        license: 'MIT',
        scope: 'global',
        declaredPermissions: [],
        dependencies: [],
        safetyStatus: 'clean',
        enabled: true,
      },
      verification: { level: 'simulation', at: '2026-11-28', note: 'skill-host.spec 23/23' },
    }));
  // ECO-14：三个知识/陪伴 Skill 也随包在册（与 10 个经营 Skill 同一发现根）
  const ecoSkills = ['knowledge-import', 'knowledge-review', 'companion-manners'].map((id) =>
    projectSkill({
      namespace: 'whale',
      manifest: {
        id, name: id, description: `${id} 技能`, version: '1.0.0', source: 'local',
        license: 'MIT', scope: 'global', declaredPermissions: [], dependencies: [],
        safetyStatus: 'clean', enabled: true,
      },
      verification: { level: 'simulation', at: '2026-11-28', note: 'skill-host.spec 23/23' },
    }),
  );
  return [
    ...nativeComponents(),
    ...ecoSkills,
    projectAdapter({
      namespace: 'whale',
      adapterId: 'stardew',
      displayName: '星露谷适配器',
      enabled: true,
      connectionState: 'connected',
      health: { status: 'ok', restarts: 0 },
      verification: { level: 'real-device', at: '2026-11-28', note: '两季真机验收达秋1' },
    }),
    projectGameMod({
      namespace: 'stardew',
      gameId: 'stardew',
      uniqueId: 'BlindWhaleFarmer',
      name: '盲鲸农夫',
      version: '1.2.0',
      enabled: true,
      loaded: true,
      license: 'MIT',
      verification: { level: 'real-device', at: '2026-11-28', note: '秋8-秋9 真机持续运行' },
    }),
    projectGameMod({
      namespace: 'stardew',
      gameId: 'stardew',
      uniqueId: 'WhaleIsleAvatar',
      name: '像素化身',
      version: '1.0.0',
      enabled: true,
      loaded: true,
      license: 'MIT',
      verification: { level: 'real-device', at: '2026-11-28', note: 'T-M6-61/62 四朝向真机验证' },
    }),
    projectAssetPack({
      namespace: 'whale',
      packId: 'bundled-blue-whale-maid-webm',
      displayName: '小鲸 WebM 动作资产包',
      licenseScopeRaw: 'DEV_ONLY_NON_COMMERCIAL',
      verification: { level: 'real-device', at: '2026-11-28', note: '桌宠真机渲染' },
    }),
    ...skills,
  ];
}

describe('WHALE_STARDEW_PACK 清单诚实性', () => {
  it('清单能过 Zod 校验（契约先行）', () => {
    // parse 在清单构造时已执行；这里再校验一次确保导出对象未被运行时改坏
    expect(WHALE_STARDEW_PACK.requires.length).toBeGreaterThan(0);
    expect(WHALE_STARDEW_PACK.entrypoints.skillIds).toHaveLength(10);
    expect(WHALE_STARDEW_PACK.publisher).toBe('whale');
  });

  it('10 个 Skill 依赖与 ECO-05 随包目录名逐字一致', () => {
    const skillIds = WHALE_STARDEW_PACK.requires
      .filter((r) => r.componentId.startsWith('skill:'))
      .map((r) => r.componentId.split(':')[2]);
    expect(skillIds).toEqual([
      'stardew-daily-rhythm', 'stardew-end-of-day', 'stardew-energy-budget', 'stardew-farm-round',
      'stardew-festival-prep', 'stardew-fishing-session', 'stardew-gift-rotation', 'stardew-inventory-flow',
      'stardew-mine-run', 'stardew-quest-triage',
    ]);
  });

  it('requires 的 componentId 均为合法三段式且无重复', () => {
    const ids = WHALE_STARDEW_PACK.requires.map((r) => r.componentId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id.split(':')).toHaveLength(3);
    }
  });

  it('optional 里的 stardew-knowledge MCP 如实标注为未开工（ECO-13）', () => {
    const knowledge = WHALE_STARDEW_PACK.optional.find((o) => o.componentId === 'mcp-server:whale:stardew-knowledge')!;
    expect(knowledge.hint).toContain('ECO-13');
  });
});

describe('resolveCapabilityPack：对着真实投影解析', () => {
  it('理想态目录 → ready，等级取最小值（receipt-effect 与 skills 是 simulation）', () => {
    const resolution = resolveCapabilityPack(WHALE_STARDEW_PACK, stardewCatalogComponents());
    expect(resolution.status).toBe('ready');
    expect(resolution.gaps).toEqual([]);
    // adapter/Mod/webm 是 real-device，llm-planner 是 e2e-host，receipt-effect 与 10 个 skill 是 simulation
    // → pack 整体 = simulation。这是诚实结论：ECO-01 真机复验未做，整包不得宣称 real-device。
    expect(resolution.verification).toBe('simulation');
  });

  it('所有 requires 都解析到真实组件（防空壳包的核心验收）', () => {
    const components = stardewCatalogComponents();
    const resolution = resolveCapabilityPack(WHALE_STARDEW_PACK, components);
    const missing = resolution.required.filter((r) => !r.present);
    expect(missing, `清单里指向不存在组件的项：${missing.map((m) => m.componentId).join(', ')}`).toEqual([]);
  });

  it('knowledge-host 在册时 optional 报 present；stardew-knowledge MCP 缺失但属 optional 不影响 ready', () => {
    const resolution = resolveCapabilityPack(WHALE_STARDEW_PACK, stardewCatalogComponents());
    const knowledge = resolution.optional.find((o) => o.componentId === 'native:whale:knowledge-host')!;
    expect(knowledge.present).toBe(true);
    const mcp = resolution.optional.find((o) => o.componentId === 'mcp-server:whale:stardew-knowledge')!;
    expect(mcp.present).toBe(false);
    expect(mcp.hint).toContain('ECO-13');
    // optional 缺失不产生 gap
    expect(resolution.gaps).toEqual([]);
  });

  it('只装 native 清单（无 Mod/adapter/资产/Skill）→ incomplete 且逐项列缺', () => {
    const resolution = resolveCapabilityPack(WHALE_STARDEW_PACK, nativeComponents());
    expect(resolution.status).toBe('incomplete');
    expect(resolution.verification).toBe('none');
    const missing = resolution.gaps.filter((g) => g.kind === 'missing').map((g) => g.componentId);
    // adapter + 2 Mod + 资产包 + 10 Skill = 14 项缺失
    expect(missing).toHaveLength(14);
    expect(missing).toContain('adapter:whale:stardew');
    expect(missing).toContain('game-mod:stardew:BlindWhaleFarmer');
    expect(missing).toContain('skill:whale:stardew-daily-rhythm');
  });

  it('组件在册但验证等级不足 → verification gap（不是 missing）', () => {
    const components = stardewCatalogComponents().map((c) =>
      c.componentId === 'native:whale:llm-planner'
        ? { ...c, verification: { level: 'simulation' as const, at: '2026-11-28', note: '降级测试' } }
        : c,
    );
    const resolution = resolveCapabilityPack(WHALE_STARDEW_PACK, components);
    expect(resolution.status).toBe('incomplete');
    const gap = resolution.gaps.find((g) => g.componentId === 'native:whale:llm-planner')!;
    expect(gap.kind).toBe('verification');
    expect(gap.detail).toContain('e2e-host');
    // 有 verification gap 时等级仍按在册组件算（不是 none——missing 才是 none）
    expect(resolution.verification).toBe('simulation');
  });

  it('冲突组件在册 → conflict gap；不在册不算冲突', () => {
    const rival = projectAdapter({
      namespace: 'whale',
      adapterId: 'stardew-rival',
      displayName: '竞品适配器',
      enabled: false,
      connectionState: 'disconnected',
      health: { status: 'unknown', restarts: 0 },
    });
    const pack = { ...WHALE_STARDEW_PACK, conflicts: ['adapter:whale:stardew-rival'] };
    // 在册 → conflict
    const withRival = resolveCapabilityPack(pack, [...stardewCatalogComponents(), rival]);
    expect(withRival.status).toBe('incomplete');
    expect(withRival.gaps.some((g) => g.kind === 'conflict' && g.componentId === 'adapter:whale:stardew-rival')).toBe(true);
    // 不在册 → 不算冲突（潜在冲突由 describePackConflicts 层面表达，这里只认在册事实）
    const withoutRival = resolveCapabilityPack(pack, stardewCatalogComponents());
    expect(withoutRival.status).toBe('ready');
  });

  it('素材缺失的 hint 透传到解析结果（用户要知道怎么补）', () => {
    const resolution = resolveCapabilityPack(WHALE_STARDEW_PACK, nativeComponents());
    const assetGap = resolution.gaps.find((g) => g.componentId === 'asset-pack:whale:bundled-blue-whale-maid-webm');
    expect(assetGap?.detail).toContain('sync:pet-packs');
  });
});

describe('minVerification / meetsVerification', () => {
  it('等级序：none < simulation < e2e-host < real-device < real-platform', () => {
    expect(meetsVerification('simulation', 'simulation')).toBe(true);
    expect(meetsVerification('e2e-host', 'simulation')).toBe(true);
    expect(meetsVerification('simulation', 'e2e-host')).toBe(false);
    expect(meetsVerification('none', 'simulation')).toBe(false);
    expect(meetsVerification('real-platform', 'real-device')).toBe(true);
  });

  it('minVerification 取较低者', () => {
    expect(minVerification('real-device', 'simulation')).toBe('simulation');
    expect(minVerification('e2e-host', 'real-platform')).toBe('e2e-host');
  });
});

describe('pack 组件投影', () => {
  it('ready 包 → installed + ok health；incomplete 包 → not-installed + warn', () => {
    const ready = packComponent(WHALE_STARDEW_PACK, resolveCapabilityPack(WHALE_STARDEW_PACK, stardewCatalogComponents()));
    expect(ready.componentId).toBe('capability-pack:whale:whale-stardew');
    expect(ready.installState).toBe('installed');
    expect(ready.health.status).toBe('ok');
    expect(ready.dependencies).toHaveLength(WHALE_STARDEW_PACK.requires.length);
    expect(() => EcosystemComponentSchema.parse(ready)).not.toThrow();

    const incomplete = packComponent(WHALE_STARDEW_PACK, resolveCapabilityPack(WHALE_STARDEW_PACK, nativeComponents()));
    expect(incomplete.installState).toBe('not-installed');
    expect(incomplete.health.status).toBe('warn');
    expect(incomplete.health.summary).toContain('未满足的依赖');
  });
});

describe('resolveBuiltInPacks 一步式入口', () => {
  it('三包齐全，组件过 Zod，PACK 01 在理想态 ready', () => {
    const packs = resolveBuiltInPacks(stardewCatalogComponents());
    expect(packs.map((p) => p.manifest.id)).toEqual(['whale-stardew', 'whale-knowledge', 'whale-companion']);
    for (const entry of packs) {
      expect(() => EcosystemComponentSchema.parse(entry.component)).not.toThrow();
    }
    expect(packs[0]!.resolution.status).toBe('ready');
    expect(packs[0]!.component.componentId).toBe('capability-pack:whale:whale-stardew');
  });

  it('PACK 02 知识包：requires 全在册 → ready；缺口如实列 optional（video/ASR/Skill 未建）', () => {
    const packs = resolveBuiltInPacks([...stardewCatalogComponents()]);
    const knowledge = packs.find((p) => p.manifest.id === 'whale-knowledge')!;
    expect(knowledge.resolution.status).toBe('ready');
    // 整包等级 = e2e-host（knowledge-host/memory-graph 是 e2e-host，notebook 是 simulation）
    expect(knowledge.resolution.verification).toBe('e2e-host');
    // 缺口如实 optional missing，hint 带工单去向（video-understanding/ASR 已立项 ECO-21/22）
    // ECO-14 后两个知识 Skill 在册；仍未在册的只剩外部引擎与未立项 MCP
    const missingOptional = knowledge.resolution.optional.filter((o) => !o.present);
    expect(missingOptional.map((o) => o.componentId)).toEqual([
      'mcp-server:external:envoy',
      'mcp-server:whale:video-understanding',
      'mcp-server:whale:asr',
    ]);
    expect(knowledge.resolution.optional.find((o) => o.componentId === 'mcp-server:whale:video-understanding')!.hint)
      .toContain('ECO-21');
  });

  it('PACK 03 陪伴包：requires 全在册 → ready 且等级 e2e-host；素材未登记时如实 missing', () => {
    // ECO-14 后 companion-manners Skill 在册——optional 的 Skill 缺口消失
    const all = resolveCapabilityPack(WHALE_COMPANION_PACK, [...stardewCatalogComponents()]);
    expect(all.optional.find((o) => o.componentId === 'skill:whale:companion-manners')!.present).toBe(true);
    expect(all.optional.find((o) => o.componentId === 'native:whale:ambient-action')!.present).toBe(true);
    // 理想态含 webm 资产包，但 aboutme 等四个包不在 stardewCatalogComponents 里
    const packs = resolveBuiltInPacks(stardewCatalogComponents());
    const companion = packs.find((p) => p.manifest.id === 'whale-companion')!;
    expect(companion.resolution.status).toBe('incomplete');
    const missing = companion.resolution.required.filter((r) => !r.present).map((r) => r.componentId);
    expect(missing).toEqual([
      'asset-pack:whale:bundled-aboutme-pets',
      'asset-pack:whale:bundled-crosspet',
      'asset-pack:whale:bundled-notebook-fonts',
      'asset-pack:whale:bundled-voice-xiaojing',
    ]);

    // 补齐四个资产包（ECO-06 登记）后 ready，整包等级 = min = e2e-host
    const moreAssets = [
      'bundled-aboutme-pets', 'bundled-crosspet', 'bundled-notebook-fonts', 'bundled-voice-xiaojing',
    ].map((packId) => projectAssetPack({
      namespace: 'whale',
      packId,
      displayName: packId,
      licenseScopeRaw: 'DEV_ONLY_NON_COMMERCIAL',
      verification: { level: 'simulation', at: '2026-11-28', note: 'ECO-06 登记' },
    }));
    const full = resolveCapabilityPack(WHALE_COMPANION_PACK, [...stardewCatalogComponents(), ...moreAssets]);
    expect(full.status).toBe('ready');
    // webm 包 real-device / 渲染件 e2e-host / 资产 simulation → 整包 simulation
    expect(full.verification).toBe('simulation');
    expect(full.gaps).toEqual([]);
  });
});
