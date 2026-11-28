/**
 * ECO-06 验收条 ④：`docs/THIRD_PARTY_NOTICES.md` 的数字必须与实盘一致。
 *
 * 为什么需要这条测试：NOTICES 里写着「2624 文件 / ~1.9GB」「946 文件 / ~89MB」这类
 * 具体数字。数字漂移不会让任何代码报错，但会让合规台账变成假账——上游更新了、
 * 我们只拉了一半、或者某包被删了，台账却还写着旧数字。
 *
 * **没有实盘素材时自动跳过并如实报告**：CI 环境不跑 `sync:pet-packs`（2GB），
 * 这时不该失败，但也不该假装通过。用 `it.skipIf` + 控制台说明。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLED_ASSET_PACKS, resolveBundledPackPath } from './bundled-assets';

const REPO_ROOT = join(import.meta.dirname, '../../../..');
const PET_PACKS_ROOT = join(REPO_ROOT, 'assets', 'pet-packs');
const NOTICES_PATH = join(REPO_ROOT, 'docs', 'THIRD_PARTY_NOTICES.md');

const hasRealAssets = existsSync(PET_PACKS_ROOT) && existsSync(join(PET_PACKS_ROOT, 'aboutme-pets'));

/** 统计目录内文件数与总字节（不读内容，只 stat） */
function dirStats(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const abs = join(current, entry.name);
      if (entry.isDirectory()) walk(abs);
      else if (entry.isFile()) {
        files += 1;
        try { bytes += statSync(abs).size; } catch { /* 并发删除时忽略 */ }
      }
    }
  };
  walk(dir);
  return { files, bytes };
}

describe('NOTICES 与实盘一致性', () => {
  it('NOTICES 存在且非空壳', () => {
    expect(existsSync(NOTICES_PATH)).toBe(true);
    expect(readFileSync(NOTICES_PATH, 'utf8').length).toBeGreaterThan(200);
  });

  it('五个随包包都在 NOTICES 里有登记行', () => {
    const notices = readFileSync(NOTICES_PATH, 'utf8');
    // 每个包的上游仓库或资产标识必须出现在台账里
    const markers = [
      'hunmer/aboutme-pets',
      'lokicorvus/crosspet',
      'PC2005-cloud/dsh-pet',
    ];
    for (const marker of markers) {
      expect(notices, `NOTICES 缺 ${marker}`).toContain(marker);
    }
    // 小鲸 webm 与 voice 是原创/二创，台账里应有对应说明
    expect(notices).toMatch(/大肥鱼|blue-whale-maid/i);
  });

  it.skipIf(!hasRealAssets)('aboutme-pets 实盘文件数与 NOTICES 记录一致（2624）', () => {
    const dir = resolveBundledPackPath(BUNDLED_ASSET_PACKS[0]!, { petPacksRoot: PET_PACKS_ROOT, repoRoot: REPO_ROOT });
    const { files } = dirStats(dir);
    // NOTICES 写「2624 文件」——实盘应一致（上游更新会改变这个数字，届时须同步台账）
    expect(files).toBe(2624);
  });

  it.skipIf(!hasRealAssets)('crosspet 实盘文件数与 NOTICES 记录一致（946）', () => {
    const dir = resolveBundledPackPath(
      BUNDLED_ASSET_PACKS.find((p) => p.assetId === 'bundled-crosspet')!,
      { petPacksRoot: PET_PACKS_ROOT, repoRoot: REPO_ROOT },
    );
    const { files } = dirStats(dir);
    expect(files).toBe(946);
  });

  it.skipIf(!hasRealAssets)('aboutme-pets 体积在 NOTICES 声明的量级内（~1.9GB，容差 ±10%）', () => {
    const dir = resolveBundledPackPath(BUNDLED_ASSET_PACKS[0]!, { petPacksRoot: PET_PACKS_ROOT, repoRoot: REPO_ROOT });
    const { bytes } = dirStats(dir);
    const gb = bytes / 1024 ** 3;
    expect(gb).toBeGreaterThan(1.7);
    expect(gb).toBeLessThan(2.1);
  });

  it.skipIf(!hasRealAssets)('SYNC-MANIFEST 的 sources 与 BUNDLED_ASSET_PACKS 的仓库集合一致', () => {
    const manifest = JSON.parse(readFileSync(join(PET_PACKS_ROOT, 'SYNC-MANIFEST.json'), 'utf8')) as {
      sources: Array<{ id: string; repo: string; files: number }>;
    };
    const manifestRepos = new Set(manifest.sources.map((s) => s.repo));
    // BUNDLED_ASSET_PACKS 里带 repo 的三个（aboutme/crosspet/fonts）必须都在清单里
    for (const pack of BUNDLED_ASSET_PACKS) {
      if (pack.repo === undefined) continue;
      expect(manifestRepos.has(pack.repo), `SYNC-MANIFEST 缺 ${pack.repo}`).toBe(true);
    }
  });

  it('无实盘素材时如实报告跳过（不假装通过）', () => {
    if (hasRealAssets) {
      // 有实盘：这条不适用，返回即可（上面的用例已覆盖真实断言）
      return;
    }
    console.warn(
      '[ECO-06] 实盘随包素材缺失（assets/pet-packs/aboutme-pets 不存在），'
      + 'NOTICES 数字一致性用例已跳过。CI 不跑 sync:pet-packs 属预期；'
      + '本地要验需先 `pnpm sync:pet-packs`。',
    );
    expect(hasRealAssets).toBe(false);
  });
});
