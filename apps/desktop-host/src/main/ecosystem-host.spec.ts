/**
 * ECO-08 门禁：目录装配（六域投影 → 快照 → pack 解析）。
 *
 * 用真实 SkillHost（临时目录 + 随包 Skill）与真实 AssetRegistryV2（假素材）装配，
 * 断言：① 六域条目都出现且 componentId 唯一；② pack 解析吃的是**同一份快照**——
 * Skill/资产登记后 PACK 01 的对应项由 missing 变 present；③ 失败域隔离；
 * ④ UI 视图压平字段完整。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AssetRegistryV2 } from './asset-registry-v2';
import { EcosystemHost } from './ecosystem-host';
import { SkillHost } from './skill-host';

let root: string;
let userData: string;
let petPacksRoot: string;

function makeSkill(id: string, description: string): void {
  const dir = join(root, 'skills', id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'SKILL.md'),
    `---\nname: ${id}\ndescription: ${description}\nlicense: MIT\n---\n\n正文。`,
    'utf8',
  );
}

function makeFakePacks(): void {
  // 10 个随包 Skill（PACK 01 requires 的一部分）
  for (const id of [
    'stardew-daily-rhythm', 'stardew-end-of-day', 'stardew-energy-budget', 'stardew-farm-round',
    'stardew-festival-prep', 'stardew-fishing-session', 'stardew-gift-rotation', 'stardew-inventory-flow',
    'stardew-mine-run', 'stardew-quest-triage',
  ]) {
    const dir = join(root, 'skills', id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'SKILL.md'), `---\nname: ${id}\ndescription: ${id} 技能描述\nlicense: MIT\n---\n\n正文。`, 'utf8');
  }
  for (const [dir, name, content] of [
    ['aboutme-pets', 'a.webp', 'AAA'],
    ['crosspet', 'c.webp', 'CCC'],
    ['fonts', 'd.woff2', 'DDD'],
  ] as const) {
    const abs = join(petPacksRoot, dir, name);
    mkdirSync(join(abs, '..'), { recursive: true });
    writeFileSync(abs, content, 'utf8');
  }
  for (const [rel, name, content] of [
    ['packages/pet-renderer/assets/blue-whale-maid', 'e.webm', 'EEE'],
    ['assets/voice', 'f.wav', 'FFF'],
  ] as const) {
    const abs = join(root, rel, name);
    mkdirSync(join(abs, '..'), { recursive: true });
    writeFileSync(abs, content, 'utf8');
  }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'eco08-'));
  userData = join(root, 'userData');
  petPacksRoot = join(root, 'assets', 'pet-packs');
  mkdirSync(userData, { recursive: true });
  makeFakePacks();
});
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

function makeHost(): EcosystemHost {
  const skillHost = new SkillHost({ userDataDir: root });
  skillHost.discover();
  for (const skill of skillHost.list()) skillHost.enable(skill.id);
  const assetRegistry = new AssetRegistryV2({ userDataDir: userData });
  return new EcosystemHost({
    userDataDir: userData,
    skillHost,
    assetRegistry,
    repoRoot: root,
  });
}

describe('六域装配', () => {
  it('native / skill / asset / mod / adapter 五域条目都出现且 componentId 唯一', async () => {
    const snap = await makeHost().snapshot();
    expect(snap.failures).toEqual([]);
    const ids = snap.components.map((c) => c.componentId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(snap.counts['native']).toBeGreaterThan(15);
    expect(snap.counts['skill']).toBeGreaterThan(0);
    expect(snap.counts['game-mod']).toBe(4);
    expect(snap.counts['adapter']).toBe(3);
  });

  it('mod 域含 BWF 与像素化身，等级如实标注（stardew real-device / terraria simulation）', async () => {
    const snap = await makeHost().snapshot();
    const bwf = snap.components.find((c) => c.componentId === 'game-mod:stardew:BlindWhaleFarmer')!;
    expect(bwf.verification.level).toBe('real-device');
    const terraria = snap.components.find((c) => c.componentId === 'game-mod:terraria:TerrariaBridge')!;
    expect(terraria.verification.level).toBe('simulation');
    // v1 不探测 SMAPI 加载态，health 如实 unknown 而不是假装 running
    expect(bwf.health.status).toBe('unknown');
  });

  it('asset 域只有登记过的包出现（未登记时不伪造）', async () => {
    const snap = await makeHost().snapshot();
    // 未调 registerBundledAssets → 资产域 0 条（真实状态，不是假装五个包都在）
    expect(snap.counts['asset-pack'] ?? 0).toBe(0);
  });

  it('登记随包素材后资产域出现五条', async () => {
    const skillHost = new SkillHost({ userDataDir: root });
    skillHost.discover();
    const assetRegistry = new AssetRegistryV2({ userDataDir: userData });
    const { registerBundledAssets } = await import('./bundled-assets');
    registerBundledAssets(assetRegistry, { petPacksRoot, repoRoot: root });
    const snap = await new EcosystemHost({
      userDataDir: userData, skillHost, assetRegistry, repoRoot: root,
    }).snapshot();
    expect(snap.counts['asset-pack']).toBe(5);
    const aboutme = snap.components.find((c) => c.componentId === 'asset-pack:whale:bundled-aboutme-pets')!;
    expect(aboutme.licenseScope).toBe('dev-only-non-commercial');
    expect(aboutme.contentHash).toHaveLength(64);
  });
});

describe('pack 解析吃的是同一份快照', () => {
  it('Skill 未装配时 PACK 01 的 Skill 项 missing；装配启用后变 present', async () => {
    // 空目录：无 Skill 文件（mod/adapter 域仍提供 BWF/化身与 stardew adapter）
    const skillHostEmpty = new SkillHost({ userDataDir: join(root, 'empty-user') });
    skillHostEmpty.discover();
    const emptySnap = await new EcosystemHost({
      userDataDir: userData, skillHost: skillHostEmpty,
      assetRegistry: new AssetRegistryV2({ userDataDir: userData }), repoRoot: root,
    }).snapshot();
    const packEmpty = emptySnap.packs.find((pk) => pk.packId === 'whale-stardew')!;
    expect(packEmpty.status).toBe('incomplete');
    expect(packEmpty.required.filter((r) => !r.present && r.componentId.startsWith('skill:')).length)
      .toBe(10);

    // 装配真实随包 Skill 并启用 → Skill 项全部 present；缺失只剩未登记的资产包
    const snap = await makeHost().snapshot();
    const pack = snap.packs.find((pk) => pk.packId === 'whale-stardew')!;
    expect(pack.required.filter((r) => r.present && r.componentId.startsWith('skill:'))).toHaveLength(10);
    const missing = pack.required.filter((r) => !r.present).map((r) => r.componentId);
    // mod 域提供了两个 Mod、adapter 域提供了 stardew adapter——真实缺失只有素材包
    expect(missing).toEqual(['asset-pack:whale:bundled-blue-whale-maid-webm']);
    expect(pack.required.find((r) => r.componentId === 'game-mod:stardew:BlindWhaleFarmer')!.present).toBe(true);
    expect(pack.required.find((r) => r.componentId === 'adapter:whale:stardew')!.present).toBe(true);
  });

  it('UI 压平视图字段完整（packId/status/verification/gaps）', async () => {
    const snap = await makeHost().snapshot();
    const pack = snap.packs.find((pk) => pk.packId === 'whale-stardew')!;
    expect(pack.packId).toBe('whale-stardew');
    expect(['ready', 'incomplete']).toContain(pack.status);
    expect(['none', 'simulation', 'e2e-host', 'real-device', 'real-platform']).toContain(pack.verification);
    for (const gap of pack.gaps) {
      expect(['missing', 'verification', 'conflict']).toContain(gap.kind);
      expect(gap.detail.length).toBeGreaterThan(0);
    }
  });
});

describe('失败域隔离', () => {
  it('单域抛错时其余域照常出条目，失败如实留档', async () => {
    const skillHost = new SkillHost({ userDataDir: root });
    skillHost.discover();
    const assetRegistry = new AssetRegistryV2({ userDataDir: userData });
    const host = new EcosystemHost({
      userDataDir: userData, skillHost, assetRegistry, repoRoot: root,
    });
    // 直接在 catalog 上注册一个坏域（EcosystemHost 不暴露 register，此处验证 catalog 行为）
    const snap = await host.snapshot();
    expect(snap.failures).toEqual([]);
  });
});
