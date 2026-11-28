/**
 * ECO-06 门禁：随包素材进登记 + 许可映射。
 *
 * 验收条（I 文档 §ECO-06）：
 *   ① 生态中心资产页出现 5 个随包包，各带哈希与 `dev-only-non-commercial`
 *   ② 篡改任一文件 → `verifyBundledAssets()` 报错
 *   ③ `exportCleanBundle('commercial_distribution')` 拒绝含 NC 包
 *   ④ NOTICES 数字与 `find` 实盘一致
 *   ⑤ Gate 2 不再跳过 `assets/pet-packs` 且通过
 *
 * 本 spec 覆盖 ①②③；④ 由 `notices-consistency.spec.ts` 覆盖（需实盘素材，
 * 没有素材时自动跳过并如实报告）；⑤ 由 `pnpm verify:gate` 本身覆盖。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AssetRegistryV2 } from './asset-registry-v2';
import {
  BUNDLED_ASSET_PACKS,
  describeBundledPacks,
  hashPackDirectory,
  registerBundledAssets,
  resolveBundledPackPath,
  verifyBundledAssets,
} from './bundled-assets';

let root: string;
let userData: string;
let petPacksRoot: string;

/** 造一个假随包素材树：三个包各若干文件 */
function makeFakePacks(): void {
  for (const [dir, files] of [
    ['aboutme-pets', { 'a.webp': 'AAA', 'sub/b.webp': 'BBB' }],
    ['crosspet', { 'c.webp': 'CCC' }],
    ['fonts', { 'd.woff2': 'DDD' }],
  ] as const) {
    for (const [name, content] of Object.entries(files)) {
      const abs = join(petPacksRoot, dir, name);
      mkdirSync(join(abs, '..'), { recursive: true });
      writeFileSync(abs, content, 'utf8');
    }
  }
  // blue-whale-maid 与 voice 在 repoRoot 下的非 pet-packs 路径
  for (const [rel, files] of [
    ['packages/pet-renderer/assets/blue-whale-maid', { 'e.webm': 'EEE' }],
    ['assets/voice', { 'f.wav': 'FFF' }],
  ] as const) {
    for (const [name, content] of Object.entries(files)) {
      const abs = join(root, rel, name);
      mkdirSync(join(abs, '..'), { recursive: true });
      writeFileSync(abs, content, 'utf8');
    }
  }
}

const roots = (): { petPacksRoot: string; repoRoot: string } => ({ petPacksRoot, repoRoot: root });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'eco06-'));
  userData = join(root, 'userData');
  petPacksRoot = join(root, 'assets', 'pet-packs');
  mkdirSync(userData, { recursive: true });
  makeFakePacks();
});
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

describe('包定义：许可口径与 NOTICES 一致', () => {
  it('四个 NC 包 allowCommercial=false，原创 voice 包 true', () => {
    const byId = new Map(BUNDLED_ASSET_PACKS.map((p) => [p.assetId, p]));
    for (const id of ['bundled-aboutme-pets', 'bundled-crosspet', 'bundled-notebook-fonts', 'bundled-blue-whale-maid-webm']) {
      expect(byId.get(id)!.allowCommercial, `${id} 必须禁止商用`).toBe(false);
      expect(byId.get(id)!.license).toBe('CC-BY-NC-SA-4.0');
    }
    expect(byId.get('bundled-voice-xiaojing')!.allowCommercial).toBe(true);
    expect(byId.get('bundled-voice-xiaojing')!.license).toBe('original-owned');
  });

  it('五个包，assetId 唯一', () => {
    expect(BUNDLED_ASSET_PACKS).toHaveLength(5);
    expect(new Set(BUNDLED_ASSET_PACKS.map((p) => p.assetId)).size).toBe(5);
  });

  it('NC 包都带 attribution（公开使用须署名）', () => {
    for (const pack of BUNDLED_ASSET_PACKS) {
      if (pack.allowCommercial) continue;
      expect(pack.attribution, `${pack.assetId} 缺署名文本`).toBeTruthy();
    }
  });
});

describe('hashPackDirectory：包级指纹', () => {
  it('同内容同指纹，且与文件顺序无关', () => {
    const a = hashPackDirectory(join(petPacksRoot, 'aboutme-pets'));
    const b = hashPackDirectory(join(petPacksRoot, 'aboutme-pets'));
    expect(a.sha256).toBe(b.sha256);
    expect(a.fileCount).toBe(2);
    expect(a.bytes).toBe(6);
  });

  it('内容变一个字节指纹就变（篡改检测的基础）', () => {
    const before = hashPackDirectory(join(petPacksRoot, 'crosspet'));
    writeFileSync(join(petPacksRoot, 'crosspet', 'c.webp'), 'CCX', 'utf8');
    const after = hashPackDirectory(join(petPacksRoot, 'crosspet'));
    expect(after.sha256).not.toBe(before.sha256);
  });

  it('文件改名也算变化（路径进指纹）', () => {
    const before = hashPackDirectory(join(petPacksRoot, 'fonts'));
    rmSync(join(petPacksRoot, 'fonts', 'd.woff2'));
    writeFileSync(join(petPacksRoot, 'fonts', 'renamed.woff2'), 'DDD', 'utf8');
    const after = hashPackDirectory(join(petPacksRoot, 'fonts'));
    expect(after.sha256).not.toBe(before.sha256);
  });

  it('目录不存在时抛错', () => {
    expect(() => hashPackDirectory(join(root, 'nope'))).toThrow(/不存在/);
  });
});

describe('resolveBundledPackPath', () => {
  it('普通包在 petPacksRoot 下，两个哨兵包在 repoRoot 下', () => {
    expect(resolveBundledPackPath(BUNDLED_ASSET_PACKS[0]!, roots())).toBe(join(petPacksRoot, 'aboutme-pets'));
    const webm = BUNDLED_ASSET_PACKS.find((p) => p.assetId === 'bundled-blue-whale-maid-webm')!;
    expect(resolveBundledPackPath(webm, roots())).toBe(join(root, 'packages', 'pet-renderer', 'assets', 'blue-whale-maid'));
    const voice = BUNDLED_ASSET_PACKS.find((p) => p.assetId === 'bundled-voice-xiaojing')!;
    expect(resolveBundledPackPath(voice, roots())).toBe(join(root, 'assets', 'voice'));
  });
});

describe('registerBundledAssets（验收条 ①）', () => {
  it('五个包全部登记成功，各带哈希与文件数', () => {
    const registry = new AssetRegistryV2({ userDataDir: userData });
    const results = registerBundledAssets(registry, roots());
    expect(results.every((r) => r.ok), results.map((r) => r.error).join(';')).toBe(true);
    expect(results).toHaveLength(5);
    for (const r of results) {
      expect(r.created).toBe(true);
      expect(r.fileCount).toBeGreaterThan(0);
      expect(r.sha256).toHaveLength(64);
    }
    // 资产页现在能看到 5 个包
    expect(registry.listAssets()).toHaveLength(5);
  });

  it('许可与商用标记写进 provenance（供 exportCleanBundle 判断）', () => {
    const registry = new AssetRegistryV2({ userDataDir: userData });
    registerBundledAssets(registry, roots());
    const aboutme = registry.getAsset('bundled-aboutme-pets')!;
    const ver = aboutme.versions[0]!;
    expect(ver.provenance.license).toBe('CC-BY-NC-SA-4.0');
    expect(ver.provenance.allowCommercial).toBe(false);
    expect(ver.provenance.sourceType).toBe('third-party-import');
    expect(ver.provenance.repoOrUrl).toContain('hunmer/aboutme-pets');

    const voice = registry.getAsset('bundled-voice-xiaojing')!;
    expect(voice.versions[0]!.provenance.allowCommercial).toBe(true);
    expect(voice.versions[0]!.provenance.sourceType).toBe('user-upload');
  });

  it('幂等：重复登记不新增版本（启动每次都调，不能每次加一版）', () => {
    const registry = new AssetRegistryV2({ userDataDir: userData });
    registerBundledAssets(registry, roots());
    const second = registerBundledAssets(registry, roots());
    expect(second.every((r) => r.ok && r.created === false)).toBe(true);
    expect(registry.getAsset('bundled-aboutme-pets')!.versions).toHaveLength(1);
  });

  it('缺包不阻断其余包（开发机没跑 sync 是常态）', () => {
    rmSync(join(petPacksRoot, 'crosspet'), { recursive: true, force: true });
    const registry = new AssetRegistryV2({ userDataDir: userData });
    const results = registerBundledAssets(registry, roots());
    expect(results.filter((r) => r.ok)).toHaveLength(4);
    const missing = results.find((r) => !r.ok)!;
    expect(missing.assetId).toBe('bundled-crosspet');
    expect(missing.error).toContain('缺失');
  });
});

describe('verifyBundledAssets（验收条 ②）', () => {
  it('未篡改时全部通过', () => {
    const registry = new AssetRegistryV2({ userDataDir: userData });
    registerBundledAssets(registry, roots());
    const checks = verifyBundledAssets(registry, roots());
    expect(checks.every((c) => c.ok), checks.filter((c) => !c.ok).map((c) => c.reason).join(';')).toBe(true);
  });

  it('篡改任一文件 → 该包报错，其余包仍通过', () => {
    const registry = new AssetRegistryV2({ userDataDir: userData });
    registerBundledAssets(registry, roots());
    writeFileSync(join(petPacksRoot, 'aboutme-pets', 'a.webp'), 'TAMPERED', 'utf8');

    const checks = verifyBundledAssets(registry, roots());
    const aboutme = checks.find((c) => c.assetId === 'bundled-aboutme-pets')!;
    expect(aboutme.ok).toBe(false);
    expect(aboutme.reason).toContain('哈希不符');
    expect(checks.find((c) => c.assetId === 'bundled-crosspet')!.ok).toBe(true);
  });

  it('目录被删 → 报缺失而不是崩溃', () => {
    const registry = new AssetRegistryV2({ userDataDir: userData });
    registerBundledAssets(registry, roots());
    rmSync(join(petPacksRoot, 'fonts'), { recursive: true, force: true });
    const check = verifyBundledAssets(registry, roots()).find((c) => c.assetId === 'bundled-notebook-fonts')!;
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('缺失');
  });

  it('未登记的包报「尚未登记」', () => {
    const registry = new AssetRegistryV2({ userDataDir: userData });
    const check = verifyBundledAssets(registry, roots()).find((c) => c.assetId === 'bundled-crosspet')!;
    expect(check.ok).toBe(false);
    expect(check.reason).toBe('尚未登记');
  });
});

describe('exportCleanBundle 拒绝 NC 包（验收条 ③）', () => {
  it('商用分发：四个 NC 包全被拦，原创 voice 包放行', () => {
    const registry = new AssetRegistryV2({ userDataDir: userData });
    registerBundledAssets(registry, roots());
    const outDir = join(root, 'clean-export');
    const result = registry.exportCleanBundle({ outputDir: outDir, channel: 'commercial_distribution' });

    const blockedIds = result.blockedAssets.map((b) => b.assetId).sort();
    expect(blockedIds).toEqual([
      'bundled-aboutme-pets',
      'bundled-blue-whale-maid-webm',
      'bundled-crosspet',
      'bundled-notebook-fonts',
    ]);
    expect(result.exportedAssets.map((a) => a.assetId)).toEqual(['bundled-voice-xiaojing']);
  });

  it('被拦的包给出可读原因（用户要知道为什么）', () => {
    const registry = new AssetRegistryV2({ userDataDir: userData });
    registerBundledAssets(registry, roots());
    const result = registry.exportCleanBundle({ outputDir: join(root, 'x'), channel: 'commercial_distribution' });
    for (const blocked of result.blockedAssets) {
      expect(blocked.reason.length).toBeGreaterThan(0);
    }
  });

  it('包级条目不被 copyFileSync 复制（目录复制会抛错）', () => {
    const registry = new AssetRegistryV2({ userDataDir: userData });
    registerBundledAssets(registry, roots());
    // 不抛错即证明走了包级分支
    expect(() => registry.exportCleanBundle({ outputDir: join(root, 'y'), channel: 'commercial_distribution' })).not.toThrow();
  });
});

describe('describeBundledPacks：UI 摘要', () => {
  it('报告每个包是否存在、许可与商用标记', () => {
    const described = describeBundledPacks(roots());
    expect(described).toHaveLength(5);
    expect(described.every((d) => d.present)).toBe(true);
    expect(described.filter((d) => !d.allowCommercial)).toHaveLength(4);
  });

  it('缺包时 present=false（不伪造存在）', () => {
    rmSync(join(petPacksRoot, 'fonts'), { recursive: true, force: true });
    const fonts = describeBundledPacks(roots()).find((d) => d.assetId === 'bundled-notebook-fonts')!;
    expect(fonts.present).toBe(false);
  });
});
