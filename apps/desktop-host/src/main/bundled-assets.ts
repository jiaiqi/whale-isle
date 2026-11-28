/**
 * 随包素材登记（ECO-06）。
 *
 * 现状：`AssetRegistryV2` 登记 0 条——2GB 随包素材在管辖外。生态中心的「资产」页
 * 因此永远是空的，`exportCleanBundle('commercial_distribution')` 也无从判断这些
 * 素材该不该拦。
 *
 * 本模块做三件事：
 *   1. 把五个随包包（aboutme / crosspet / fonts / blue-whale-maid webm / voice）
 *      登记成 `AssetRegistryV2` 条目，**只记元数据与哈希，不复制文件**；
 *   2. 每个包带明确的 `licenseScope`（四个 NC 包 + 一个原创 voice），供
 *      `exportCleanBundle` 判断能否进商用包；
 *   3. 提供 `verifyBundledAssets()` 做篡改检测（哈希对不上即报错）。
 *
 * **为什么按包登记而不是按文件**：aboutme 有 2624 个文件。逐个登记会让 registry.json
 * 膨胀到几十 MB，启动解析变慢，而用户关心的是「这个包能不能用、什么许可」，不是
 * 「第 1402 个 webp 的哈希」。包级登记 + 包级哈希（对包内所有文件的 SHA-256 做
 * 有序归并哈希）足以支撑篡改检测与许可判断。
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { AssetRegistryV2 } from './asset-registry-v2';

/** 一个随包包的定义：来源、许可、路径、分类 */
export interface BundledAssetPack {
  /** registry 里的 assetId（稳定，重启不变） */
  assetId: string;
  displayName: string;
  /** 相对 pet-packs 根的目录（voice 包为相对 assets 根） */
  relPath: string;
  category: 'avatar_2d' | 'pixel_sprite' | 'sound_sfx' | 'voice_bgm' | 'character_bible';
  /** 上游仓库 `owner/repo`；原创包为 undefined */
  repo?: string;
  /** 许可原文标识（NOTICES 里的写法） */
  license: string;
  /** 是否可商用——NC 包一律 false，这是 `exportCleanBundle` 的判据 */
  allowCommercial: boolean;
  allowLivestream: boolean;
  allowRedistribution: boolean;
  author?: string;
  /** 允许商用导出时保留的署名文本 */
  attribution?: string;
  note: string;
}

/**
 * 五个随包包。
 *
 * **许可口径以 `docs/THIRD_PARTY_NOTICES.md` §3 为准**（2026-11-24 逐包复核修正）：
 * aboutme-pets 与 crosspet 的素材是 **CC BY-NC-SA 4.0**——即便 dsh/dsh1 两个包内带
 * MIT 文本，也明确写着「不覆盖素材限制、素材禁止商用」。所以这里是 `false`，
 * 不能因为看到 MIT 就放开。
 */
export const BUNDLED_ASSET_PACKS: readonly BundledAssetPack[] = [
  {
    assetId: 'bundled-aboutme-pets',
    displayName: 'aboutme 九角色精灵图包',
    relPath: 'aboutme-pets',
    category: 'pixel_sprite',
    repo: 'hunmer/aboutme-pets',
    license: 'CC-BY-NC-SA-4.0',
    allowCommercial: false,
    allowLivestream: false,
    allowRedistribution: false,
    author: 'hunmer / 溟月 @上善无形 / ZipZipPipe',
    attribution: '角色素材：hunmer/aboutme-pets（CC BY-NC-SA 4.0）；形象原型：溟月 @上善无形、ZipZipPipe',
    note: '2624 文件 / ~1.9GB。仅本地开发测试，禁止商用与公开分发；dsh/dsh1 包内 MIT 文本不改变底层形象权。',
  },
  {
    assetId: 'bundled-crosspet',
    displayName: 'CrossPet 角色与皮肤包',
    relPath: 'crosspet',
    category: 'pixel_sprite',
    repo: 'lokicorvus/crosspet',
    license: 'CC-BY-NC-SA-4.0',
    allowCommercial: false,
    allowLivestream: false,
    allowRedistribution: false,
    author: 'lokicorvus / ZipZipPipe',
    attribution: '角色素材：lokicorvus/crosspet（CC BY-NC-SA 4.0），作者名单见包内 characters/LICENSE.md',
    note: '946 文件 / ~89MB。8 基础角色 + 7 皮肤 + 15 串门彩蛋 + 53 类台词 + 8 套手写字体。禁止商用。',
  },
  {
    assetId: 'bundled-notebook-fonts',
    displayName: '手写笔记本字体包',
    relPath: 'fonts',
    category: 'character_bible',
    repo: 'PC2005-cloud/dsh-pet',
    license: 'CC-BY-NC-SA-4.0',
    allowCommercial: false,
    allowLivestream: true,
    allowRedistribution: false,
    author: 'PC2005-cloud',
    attribution: '字体：PC2005-cloud/dsh-pet（随 CC BY-NC-SA 4.0 素材包分发）',
    note: '8 套 woff2 / ~3.9MB。随 NC 素材包分发，商用前须替换。',
  },
  {
    assetId: 'bundled-blue-whale-maid-webm',
    displayName: '小鲸 WebM 动作资产包',
    relPath: '__blue-whale-maid',
    category: 'avatar_2d',
    license: 'CC-BY-NC-SA-4.0',
    allowCommercial: false,
    allowLivestream: false,
    allowRedistribution: false,
    author: '溟月 @上善无形 / ZipZipPipe',
    attribution: '「蓝色大肥鱼」形象原型：溟月 @上善无形；女仆鲸鱼娘设计：ZipZipPipe',
    note: '114 个 VP9-Alpha webm / ~55MB。DEV_ONLY_NON_COMMERCIAL，必须提供一键替换自制素材包管线。',
  },
  {
    assetId: 'bundled-voice-xiaojing',
    displayName: '小鲸原创音色样本',
    relPath: '__voice',
    category: 'voice_bgm',
    license: 'original-owned',
    allowCommercial: true,
    allowLivestream: true,
    allowRedistribution: true,
    author: 'whale-isle',
    note: '本地录制/合成的原创音色样本，可商用可直播可再分发。',
  },
];

/** 包内文件的 SHA-256 有序归并哈希（包级指纹，用于篡改检测） */
export function hashPackDirectory(dir: string): { sha256: string; fileCount: number; bytes: number } {
  if (!existsSync(dir)) throw new Error(`随包素材目录不存在：${dir}`);
  const files: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const abs = join(current, entry.name);
      if (entry.isDirectory()) walk(abs);
      else if (entry.isFile()) files.push(abs);
    }
  };
  walk(dir);
  // 排序保证不同机器/文件系统顺序下得到同一指纹
  files.sort();
  const outer = createHash('sha256');
  let bytes = 0;
  for (const file of files) {
    const buf = readFileSync(file);
    bytes += buf.length;
    // 同时喂入相对路径与内容：文件改名也应被视为变化
    outer.update(relative(dir, file).split(sep).join('/'));
    outer.update('\0');
    outer.update(createHash('sha256').update(buf).digest('hex'));
    outer.update('\n');
  }
  return { sha256: outer.digest('hex'), fileCount: files.length, bytes };
}

export interface RegisterBundledResult {
  assetId: string;
  displayName: string;
  ok: boolean;
  created: boolean;
  fileCount: number;
  bytes: number;
  sha256?: string;
  error?: string;
}

/**
 * 解析某个随包包的实际路径。
 *
 * `__blue-whale-maid` 与 `__voice` 是内部哨兵值：它们的实际位置不在 pet-packs 下，
 * 而是 `packages/pet-renderer/assets/blue-whale-maid` 与 `assets/voice`。
 * 用哨兵而不是相对路径，是为了让 `BUNDLED_ASSET_PACKS` 能在一处完整表达「有哪些包」，
 * 而路径解析的差异集中在这个函数里。
 */
export function resolveBundledPackPath(pack: BundledAssetPack, roots: { petPacksRoot: string; repoRoot: string }): string {
  if (pack.relPath === '__blue-whale-maid') {
    return join(roots.repoRoot, 'packages', 'pet-renderer', 'assets', 'blue-whale-maid');
  }
  if (pack.relPath === '__voice') {
    return join(roots.repoRoot, 'assets', 'voice');
  }
  return join(roots.petPacksRoot, pack.relPath);
}

/**
 * 把五个随包包登记进 `AssetRegistryV2`。
 *
 * 幂等：内容哈希没变时不新增版本（每次启动都会调一次）。
 * 单包失败不阻断其余包——缺一个包时其余四个仍应登记成功并如实报告缺哪个。
 */
export function registerBundledAssets(
  registry: AssetRegistryV2,
  roots: { petPacksRoot: string; repoRoot: string },
): RegisterBundledResult[] {
  return BUNDLED_ASSET_PACKS.map((pack) => {
    const dir = resolveBundledPackPath(pack, roots);
    if (!existsSync(dir)) {
      return {
        assetId: pack.assetId, displayName: pack.displayName, ok: false,
        created: false, fileCount: 0, bytes: 0,
        error: `随包素材目录缺失：${dir}（先跑 pnpm sync:pet-packs）`,
      };
    }
    try {
      // 包级指纹写进一个虚拟文件路径：`registerReferenced` 需要具体文件，
      // 这里用目录本身的 stat 信息不足，改为直接构造一条包级条目。
      const { sha256, fileCount, bytes } = hashPackDirectory(dir);
      const result = registry.registerPackReference({
        assetId: pack.assetId,
        characterId: 'char_xiaojing',
        displayName: pack.displayName,
        category: pack.category,
        packPath: dir,
        sha256,
        fileCount,
        bytes,
        provenance: {
          sourceType: pack.repo === undefined ? 'user-upload' : 'third-party-import',
          ...(pack.author === undefined ? {} : { author: pack.author }),
          ...(pack.repo === undefined ? {} : { repoOrUrl: `https://github.com/${pack.repo}` }),
          license: pack.license,
          allowCommercial: pack.allowCommercial,
          allowLivestream: pack.allowLivestream,
          allowRedistribution: pack.allowRedistribution,
        },
        note: pack.note,
      });
      return {
        assetId: pack.assetId, displayName: pack.displayName, ok: true,
        created: result.created, fileCount, bytes, sha256,
      };
    } catch (error) {
      return {
        assetId: pack.assetId, displayName: pack.displayName, ok: false,
        created: false, fileCount: 0, bytes: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });
}

/** 篡改检测：重算包级指纹并与登记值比对 */
export function verifyBundledAssets(
  registry: AssetRegistryV2,
  roots: { petPacksRoot: string; repoRoot: string },
): Array<{ assetId: string; ok: boolean; reason: string }> {
  return BUNDLED_ASSET_PACKS.map((pack) => {
    const entry = registry.getAsset(pack.assetId);
    if (entry === null) return { assetId: pack.assetId, ok: false, reason: '尚未登记' };
    const active = entry.versions.find((v) => v.versionId === entry.activeVersionId);
    if (active === undefined) return { assetId: pack.assetId, ok: false, reason: '无激活版本' };
    const dir = resolveBundledPackPath(pack, roots);
    if (!existsSync(dir)) return { assetId: pack.assetId, ok: false, reason: `目录缺失：${dir}` };
    try {
      const { sha256 } = hashPackDirectory(dir);
      return sha256 === active.sha256
        ? { assetId: pack.assetId, ok: true, reason: '哈希一致' }
        : { assetId: pack.assetId, ok: false, reason: `哈希不符：登记 ${active.sha256.slice(0, 12)}… 实际 ${sha256.slice(0, 12)}…` };
    } catch (error) {
      return { assetId: pack.assetId, ok: false, reason: error instanceof Error ? error.message : String(error) };
    }
  });
}

/** 供 UI 展示的包摘要（含目录大小，不读内容） */
export function describeBundledPacks(roots: { petPacksRoot: string; repoRoot: string }): Array<{
  assetId: string; displayName: string; present: boolean; license: string; allowCommercial: boolean; path: string;
}> {
  return BUNDLED_ASSET_PACKS.map((pack) => {
    const dir = resolveBundledPackPath(pack, roots);
    return {
      assetId: pack.assetId,
      displayName: pack.displayName,
      present: existsSync(dir) && statSync(dir).isDirectory(),
      license: pack.license,
      allowCommercial: pack.allowCommercial,
      path: dir,
    };
  });
}
