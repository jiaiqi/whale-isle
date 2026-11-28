/**
 * 生态与能力中心宿主装配（ECO-08 · H §4）。
 *
 * ECO-04/05/06/17 已把各域能力变成可投影的组件（native 清单 / SkillHost /
 * AssetRegistryV2 / gameAdapters / 内置 pack 清单），但目录只接了 native 一个源——
 * 「我有什么」在 UI 上还看不见。本文件是**薄装配层**：把六域真实数据喂给
 * `EcosystemCatalog`，输出一份只读快照。
 *
 * 边界（不夺权）：本层无写接口、不探活、不改状态。连接态/进程态的**实况**
 * 由各自面板（game-panel / plugins-panel）展示；目录层给的是「存在性 + 许可 +
 * 验证等级 + 依赖可用性」，两个视图互补而不重复。
 *
 * Mod 域 v1 用代码内清单（与 native-registry 同一先例）：四个随包 Mod 的
 * 加载态需要 SMAPI `/settings` 探测，v1 不探测，health 如实标 unknown。
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { gameAdapters } from '@workbench/game-bridge-mcp';
import {
  EcosystemCatalog,
  nativeSource,
  projectAdapter,
  projectAssetPack,
  projectGameMod,
  projectSkill,
  resolveBuiltInPacks,
  type EcosystemSource,
} from '@workbench/ecosystem-catalog';
import type { EcosystemComponent } from '@workbench/shared-protocol';
import type { AssetRegistryV2 } from './asset-registry-v2';
import type { SkillHost } from './skill-host';

/** 随包游戏 Mod 清单（与 mods/ 目录一一对应；verification 按证据文档保守取值） */
const BUNDLED_GAME_MODS: ReadonlyArray<{
  gameId: 'stardew' | 'terraria' | 'dst';
  uniqueId: string;
  name: string;
  version: string;
  license: string;
  repo?: string;
  verification: { level: 'real-device' | 'simulation'; at: string; note: string };
}> = [
  {
    gameId: 'stardew',
    uniqueId: 'BlindWhaleFarmer',
    name: '盲鲸农夫（BWF MCP 桥）',
    version: '1.2.0',
    license: 'MIT',
    repo: 'Darianliu23/dsh-stardew-blind-whale-farmer',
    verification: { level: 'real-device' as const, at: '2026-11-28', note: '秋8-秋9 真机持续运行；本地补丁 3 份见 mods/bwf-patches' },
  },
  {
    gameId: 'stardew',
    uniqueId: 'WhaleIsleAvatar',
    name: '星露谷像素化身',
    version: '1.0.0',
    license: 'MIT',
    verification: { level: 'real-device' as const, at: '2026-11-28', note: 'T-M6-61/62 四朝向/走路/钓鱼真机验证' },
  },
  {
    gameId: 'terraria',
    uniqueId: 'TerrariaBridge',
    name: '泰拉瑞亚桥（三段式回执）',
    version: '1.0.0',
    license: 'MIT',
    verification: { level: 'simulation' as const, at: '2026-11-28', note: 'terraria-adapter 单测；真机未验' },
  },
  {
    gameId: 'dst',
    uniqueId: 'DstBridge',
    name: '饥荒桥（Klei 653007 IPC）',
    version: '1.0.0',
    license: 'MIT',
    verification: { level: 'simulation' as const, at: '2026-11-28', note: 'dst-adapter 单测；真机未验' },
  },
] as const;

export interface EcosystemHostOptions {
  userDataDir: string;
  skillHost: SkillHost;
  assetRegistry: AssetRegistryV2;
  /** 仓库根（开发态）或 Resources 根（打包态）——mod 域 v1 用代码清单，不读磁盘，此参数预留 */
  repoRoot: string;
  now?: () => Date;
}

export interface EcosystemSnapshot {
  components: EcosystemComponent[];
  /** 已压平成 renderer 视图（manifest+resolution 合并），UI 直接渲染 */
  packs: Array<{
    packId: string;
    displayName: string;
    status: 'ready' | 'incomplete';
    verification: string;
    required: Array<{ componentId: string; displayName: string; present: boolean; meetsVerification: boolean; hint?: string }>;
    optional: Array<{ componentId: string; displayName: string; present: boolean; meetsVerification: boolean; hint?: string }>;
    gaps: Array<{ kind: 'missing' | 'verification' | 'conflict'; componentId: string; detail: string }>;
  }>;
  /** 各类型条数（UI 统计卡直接用） */
  counts: Record<string, number>;
  failures: Array<{ domain: string; error: string }>;
  at: string;
}

export class EcosystemHost {
  private readonly catalog = new EcosystemCatalog();

  constructor(private readonly options: EcosystemHostOptions) {
    this.catalog
      .register(nativeSource())
      .register(this.skillSource())
      .register(this.assetSource())
      .register(this.modSource())
      .register(this.adapterSource());
  }

  /** 全量只读快照：六域投影 + pack 解析 + 类型计数 + 失败域留档 */
  async snapshot(): Promise<EcosystemSnapshot> {
    const snap = await this.catalog.snapshot();
    const counts: Record<string, number> = {};
    for (const component of snap.components) {
      counts[component.componentType] = (counts[component.componentType] ?? 0) + 1;
    }
    const packs = resolveBuiltInPacks(snap.components).map(({ manifest, resolution }) => ({
      packId: manifest.id,
      displayName: manifest.name,
      status: resolution.status,
      verification: resolution.verification,
      required: resolution.required,
      optional: resolution.optional,
      gaps: resolution.gaps,
    }));
    return {
      components: snap.components,
      packs,
      counts,
      failures: snap.failures,
      at: snap.at,
    };
  }

  /** Skill 域：SkillHost 已发现的两处根（用户 + 随包），统一 whale 命名空间 */
  private skillSource(): EcosystemSource {
    return {
      domain: 'skill',
      snapshot: () => this.options.skillHost.list().map((manifest) => projectSkill({
        namespace: 'whale',
        manifest,
        verification: { level: 'simulation', at: '2026-11-28', note: 'skill-host.spec 23/23；blocked 即不可用' },
      })),
    };
  }

  /** 资产域：AssetRegistryV2（ECO-06 已登记五个随包包）→ asset-pack 组件 */
  private assetSource(): EcosystemSource {
    return {
      domain: 'asset',
      snapshot: () => this.options.assetRegistry.listAssets().flatMap((entry) => {
        const ver = entry.versions.find((v) => v.versionId === entry.activeVersionId);
        if (ver === undefined) return [];
        return [projectAssetPack({
          namespace: 'whale',
          packId: entry.assetId,
          displayName: entry.displayName,
          spdxLicense: ver.provenance.license,
          sourceRepository: ver.provenance.repoOrUrl?.replace('https://github.com/', ''),
          contentHash: ver.sha256,
          supportedCharacters: [entry.characterId],
          verification: { level: 'simulation', at: '2026-11-28', note: 'ECO-06 引用式登记；哈希校验 spec 21/21' },
        })];
      }),
    };
  }

  /** Mod 域 v1：代码内随包清单，不探测 SMAPI 加载态（health 如实 unknown） */
  private modSource(): EcosystemSource {
    return {
      domain: 'mod',
      snapshot: () => BUNDLED_GAME_MODS.map((mod) => projectGameMod({
        namespace: mod.gameId,
        gameId: mod.gameId,
        uniqueId: mod.uniqueId,
        name: mod.name,
        version: mod.version,
        // 随包 Mod 与安装包一起分发，「在位」以磁盘为准；加载态 v1 不探测（loaded: 'unknown'）
        enabled: true,
        loaded: 'unknown',
        license: mod.license,
        sourceRepository: mod.repo,
        runtimeRequirements: [{
          kind: mod.gameId === 'stardew' ? 'smapi' : mod.gameId === 'dst' ? 'dst' : 'tmodloader',
          id: mod.gameId,
          satisfied: false,
          detail: 'ECO-08 v1 不探测运行时，实况见各游戏面板',
        }],
        health: { status: 'unknown', summary: '加载态未探测（实况见游戏面板）', restarts: 0 },
        verification: { level: mod.verification.level, at: mod.verification.at, note: mod.verification.note },
      })),
    };
  }

  /** Adapter 域：GameAdapterRegistry 三泳道；连接态由游戏面板展示实况，这里恒 disconnected */
  private adapterSource(): EcosystemSource {
    return {
      domain: 'adapter',
      snapshot: () => gameAdapters.list().map((gameId) => {
        const displayName = gameId === 'stardew' ? '星露谷（BWF 18080）' : gameId === 'terraria' ? '泰拉瑞亚' : '饥荒 DST';
        const verification = gameId === 'stardew'
          ? { level: 'real-device' as const, at: '2026-11-28', note: '两季真机验收达秋1' }
          : { level: 'simulation' as const, at: '2026-11-28', note: '适配器单测；真机未验' };
        return projectAdapter({
          namespace: 'whale',
          adapterId: gameId,
          displayName,
          enabled: gameId === 'stardew',
          connectionState: 'disconnected',
          health: { status: 'unknown', summary: '连接实况见游戏共玩面板', restarts: 0 },
          verification,
        });
      }),
    };
  }
}

/** 供启动诊断：pet-packs 根目录在不在（不在时资产域的五个包会如实报缺失） */
export function petPacksRootPresent(root: string): boolean {
  return existsSync(join(root, 'aboutme-pets'));
}
