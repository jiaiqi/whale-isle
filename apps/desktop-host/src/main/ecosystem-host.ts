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
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gameAdapters } from '@workbench/game-bridge-mcp';
import {
  BUILT_IN_PACKS,
  EcosystemCatalog,
  nativeSource,
  planPackInstall,
  planPackUninstall,
  planRecovery,
  projectAdapter,
  projectMcpServer,
  projectAssetPack,
  projectGameMod,
  projectSkill,
  resolveBuiltInPacks,
  type EcosystemSource,
  type InstallPlan,
} from '@workbench/ecosystem-catalog';
import type { EcosystemComponent } from '@workbench/shared-protocol';
import { StardewKnowledgeServer, STARDEW_KNOWLEDGE_TOOLS } from '@workbench/game-bridge-mcp';
import { GuideLibrary } from '@workbench/game-bridge-mcp';
import type { SqliteStore } from '@workbench/local-store';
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
  /**
   * ECO-10：安装 journal 落库的 SQLite 工厂（按需打开、用完即关，与宿主既有模式一致）。
   * 缺省时不落 journal（安装执行入口会拒绝——journal 是回滚与崩溃恢复的唯一依据）。
   */
  openStore?: () => SqliteStore;
  /** ECO-13：随包攻略目录（与游戏共玩页同一数据源）；缺省时 mcp-server 域如实 skipped */
  guidesDir?: string;
  /** ECO-22：本地 whisper 模型路径；缺省时 asr 组件如实不启用 */
  asrModelPath?: string;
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
      .register(this.adapterSource())
      .register(this.mcpServerSource());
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

  // ───────────── ECO-10：安装执行（journal 每步 + 失败逆序回滚） ─────────────

  /**
   * 规划 pack 安装（预览，不执行）。
   * 返回步骤序列与 blocker——UI 展示「装这个包会做什么、缺什么」，用户确认后才执行。
   */
  async planInstall(packId: string): Promise<InstallPlan> {
    const snap = await this.catalog.snapshot();
    const packs = resolveBuiltInPacks(snap.components);
    const entry = packs.find((p) => p.manifest.id === packId);
    if (entry === undefined) throw new Error(`能力包不存在：${packId}`);
    const skillIds = new Set(entry.manifest.entrypoints.skillIds);
    return planPackInstall(packId, entry.resolution, {
      isSkill: (componentId) => componentId.startsWith('skill:') || skillIds.has(componentId),
      isAsset: (componentId) => componentId.startsWith('asset-pack:'),
      skillEnabled: (componentId) => {
        const id = componentId.split(':')[2] ?? componentId;
        return this.options.skillHost.list().some((s) => s.id === id && s.enabled);
      },
    });
  }

  /**
   * 执行 pack 安装：按计划逐步执行可执行步骤，journal 每步落库（含逆操作）；
   * 任一步失败 → 按逆序回滚已执行步骤；逆操作本身失败 → 标 needs-manual-recovery（R7）。
   * `blocked` 的计划直接拒绝——宁可明确失败，不留「装了一半」。
   */
  async installPack(packId: string): Promise<{
    ok: boolean;
    operationId: string;
    executed: string[];
    rolledBack: string[];
    needsManualRecovery: boolean;
    error?: string;
  }> {
    const plan = await this.planInstall(packId);
    const operationId = `install-${packId}-${Date.now().toString(36)}`;
    // journal 前置检查先于 blocked 判定：没有 journal 一律拒绝执行——
    // 它是回滚与崩溃恢复的唯一依据，与计划是否可执行无关
    const openStore = this.options.openStore;
    if (openStore === undefined) {
      return {
        ok: false, operationId, executed: [], rolledBack: [], needsManualRecovery: false,
        error: '安装 journal 未配置（openStore 缺失）——journal 是回滚与崩溃恢复的唯一依据，拒绝执行',
      };
    }
    if (plan.status === 'blocked') {
      return {
        ok: false, operationId, executed: [], rolledBack: [], needsManualRecovery: false,
        error: `计划被阻塞：${plan.blockers.map((b) => `${b.componentId}（${b.detail}）`).join('；')}`,
      };
    }

    const executed: string[] = [];
    const rolledBack: string[] = [];
    const journal: Array<{ rowId: number; componentId: string; undo: (() => { ok: boolean; error?: string }) | null }> = [];
    let error: string | undefined;
    let needsManualRecovery = false;

    const store = openStore();
    try {
      for (const step of plan.steps) {
        if (!step.executable) {
          const rowId = store.appendInstallJournalEntry({
            operationId, componentId: step.componentId, kind: 'install', step: step.kind,
            status: 'skipped', error: step.detail,
          });
          store.finishInstallJournalEntry(rowId, 'skipped', step.detail);
          continue;
        }
        const rowId = store.appendInstallJournalEntry({
          operationId, componentId: step.componentId, kind: 'install', step: step.kind,
          status: 'pending',
          ...(step.inverse === undefined ? {} : { inverseJson: JSON.stringify(step.inverse) }),
        });
        try {
          if (step.kind === 'activate-skill') {
            const id = step.componentId.split(':').at(-1) ?? step.componentId;
            const result = this.options.skillHost.enable(id);
            if (!result.ok) throw new Error(result.error ?? '启用失败');
            journal.push({ rowId, componentId: step.componentId, undo: () => {
              const undoResult = this.options.skillHost.disable(id);
              return { ok: undoResult.ok, ...(undoResult.error === undefined ? {} : { error: undoResult.error }) };
            } });
          } else {
            throw new Error(`未知可执行步骤类型：${step.kind}`);
          }
          store.finishInstallJournalEntry(rowId, 'done');
          executed.push(step.componentId);
        } catch (stepError) {
          const message = stepError instanceof Error ? stepError.message : String(stepError);
          store.finishInstallJournalEntry(rowId, 'failed', message);
          error = `${step.componentId}：${message}`;
          break;
        }
      }

      // 失败 → 逆序回滚已执行步骤（R7）；逆操作失败标 needs-manual-recovery
      if (error !== undefined) {
        for (const entry of [...journal].reverse()) {
          if (entry.undo === null) continue;
          const undo = entry.undo();
          if (undo.ok) {
            rolledBack.push(entry.componentId);
            store.finishInstallJournalEntry(entry.rowId, 'rolled-back');
          } else {
            needsManualRecovery = true;
            store.finishInstallJournalEntry(entry.rowId, 'failed', `逆操作失败：${undo.error ?? '未知'}（needs-manual-recovery）`);
          }
        }
      }

      // 成功：目录持久状态落盘（component_state）
      if (error === undefined) {
        for (const componentId of executed) {
          store.upsertComponentState({ componentId, installState: 'installed', updatedAt: Date.now() });
        }
      }
      return {
        ok: error === undefined,
        operationId,
        executed,
        rolledBack,
        needsManualRecovery,
        ...(error === undefined ? {} : { error }),
      };
    } finally {
      store.close();
    }
  }

  // ───────────── ECO-12：卸载执行与崩溃恢复（宿主接线） ─────────────

  /**
   * 引用计数：某组件被**其他 pack** requires 的次数（refCounts 语义 = 除当前包外的引用数）。
   * 内置包就三个，直接遍历；社区包出现后此函数改为按 capability_pack_refs 表统计。
   */
  private refCountsExcluding(packId: string): Map<string, number> {
    const counts = new Map<string, number>();
    for (const manifest of BUILT_IN_PACKS) {
      if (manifest.id === packId) continue;
      for (const req of manifest.requires) {
        counts.set(req.componentId, (counts.get(req.componentId) ?? 0) + 1);
      }
    }
    return counts;
  }

  /**
   * 执行 pack 卸载（R6/R8）：按规划执行可执行步骤（Skill 停用），journal 每步落库。
   * 不可执行步骤（Mod 需重启 / 内置能力 / 素材随安装包）如实记 skipped 并带原因——
   * **素材文件永不删除**：随包素材跟安装包分发，卸载只移除目录登记语义。
   */
  async uninstallPack(packId: string, userData: 'keep' | 'purge' = 'keep'): Promise<{
    ok: boolean;
    operationId: string;
    executed: string[];
    skipped: Array<{ componentId: string; reason: string }>;
    error?: string;
  }> {
    const operationId = `uninstall-${packId}-${Date.now().toString(36)}`;
    const openStore = this.options.openStore;
    if (openStore === undefined) {
      return { ok: false, operationId, executed: [], skipped: [], error: 'journal 未配置（openStore 缺失）——拒绝执行' };
    }
    const snap = await this.catalog.snapshot();
    const packs = resolveBuiltInPacks(snap.components);
    const entry = packs.find((p) => p.manifest.id === packId);
    if (entry === undefined) throw new Error(`能力包不存在：${packId}`);
    const plan = planPackUninstall(entry.manifest, snap.components, this.refCountsExcluding(packId), { userData });

    const executed: string[] = [];
    const skipped: Array<{ componentId: string; reason: string }> = [];
    const store = openStore();
    try {
      for (const step of plan.steps) {
        const rowId = store.appendInstallJournalEntry({
          operationId, componentId: step.componentId, kind: 'uninstall', step: step.executable ? 'deactivate-skill' : 'skip',
          status: 'pending',
          ...(step.inverse === undefined ? {} : { inverseJson: JSON.stringify(step.inverse) }),
        });
        if (!step.executable) {
          store.finishInstallJournalEntry(rowId, 'skipped', step.detail);
          skipped.push({ componentId: step.componentId, reason: step.detail });
          continue;
        }
        try {
          // 目前唯一可执行动作是 Skill 停用（deactivate-skill）
          const id = step.componentId.split(':')[2] ?? step.componentId;
          const result = this.options.skillHost.disable(id);
          if (!result.ok) throw new Error(result.error ?? '停用失败');
          store.finishInstallJournalEntry(rowId, 'done');
          executed.push(step.componentId);
        } catch (stepError) {
          const message = stepError instanceof Error ? stepError.message : String(stepError);
          store.finishInstallJournalEntry(rowId, 'failed', message);
          skipped.push({ componentId: step.componentId, reason: message });
        }
      }
      // 目录持久状态：卸载后置 not-installed
      store.upsertComponentState({
        componentId: `capability-pack:whale:${packId}`,
        installState: 'not-installed', updatedAt: Date.now(),
        note: `卸载于 ${new Date().toISOString()}（用户数据${userData === 'keep' ? '保留' : '清理'}）`,
      });
      return { ok: true, operationId, executed, skipped };
    } finally {
      store.close();
    }
  }

  /**
   * 崩溃恢复执行（R7）：对一个未完成操作按 planRecovery 的 rollbackSteps 执行逆操作。
   * `resume` 分支不在此实现——续跑需要重建安装上下文，启动提示后由用户重新发起安装；
   * needs-manual-recovery 如实返回人工清单。
   */
  async recoverOperation(operationId: string, choice: 'rollback'): Promise<{
    ok: boolean;
    rolledBack: string[];
    needsManualRecovery: boolean;
    manualSteps: Array<{ componentId: string; detail: string }>;
    error?: string;
  }> {
    const openStore = this.options.openStore;
    if (openStore === undefined) {
      return { ok: false, rolledBack: [], needsManualRecovery: false, manualSteps: [], error: 'journal 未配置——无法恢复' };
    }
    const store = openStore();
    try {
      const rows = store.listInstallJournal(operationId);
      if (rows.length === 0) {
        return { ok: false, rolledBack: [], needsManualRecovery: false, manualSteps: [], error: `操作不存在：${operationId}` };
      }
      const plan = planRecovery(operationId, rows);
      if (plan.choice === 'resume') {
        return {
          ok: false, rolledBack: [], needsManualRecovery: false, manualSteps: plan.manualSteps,
          error: `${plan.summary}——续跑需重建安装上下文，请重新发起安装`,
        };
      }
      const rolledBack: string[] = [];
      let needsManualRecovery = plan.manualSteps.length > 0;
      let lastError: string | undefined;
      for (const step of plan.rollbackSteps) {
        const rowId = store.appendInstallJournalEntry({
          operationId, componentId: step.componentId, kind: 'rollback', step: 'inverse', status: 'pending',
          inverseJson: JSON.stringify({ describe: step.inverse.describe }),
        });
        try {
          const result = this.runInverse(step.inverse.describe);
          if (!result.ok) throw new Error(result.error ?? '逆操作失败');
          store.finishInstallJournalEntry(rowId, 'done');
          rolledBack.push(step.componentId);
        } catch (stepError) {
          const message = stepError instanceof Error ? stepError.message : String(stepError);
          store.finishInstallJournalEntry(rowId, 'failed', message);
          needsManualRecovery = true;
          lastError = `${step.componentId}：${message}`;
        }
      }
      for (const manual of plan.manualSteps) {
        store.appendInstallJournalEntry({
          operationId, componentId: manual.componentId, kind: 'rollback', step: 'manual', status: 'failed', error: manual.detail,
        });
      }
      return {
        ok: !needsManualRecovery,
        rolledBack,
        needsManualRecovery,
        manualSteps: plan.manualSteps,
        ...(needsManualRecovery && lastError !== undefined ? { error: lastError } : needsManualRecovery ? { error: '部分步骤需人工核对（见 manualSteps）' } : {}),
      };
    } finally {
      store.close();
    }
  }

  /**
   * 执行逆操作描述（journal inverse_json）。目前只支持 Skill 的 enable/disable——
   * 描述由 planPackInstall/planPackUninstall 生成，格式受本方法约束；
   * 不认识的描述如实报错而不是猜。
   */
  private runInverse(describe: string): { ok: boolean; error?: string } {
    const match = /^(enable|disable) (.+)$/.exec(describe);
    if (match === null) {
      return { ok: false, error: `无法识别的逆操作描述：「${describe}」（需人工核对）` };
    }
    const verb = match[1]!;
    const componentId = match[2]!;
    const id = componentId.split(':').at(-1) ?? componentId;
    const result = verb === 'enable' ? this.options.skillHost.enable(id) : this.options.skillHost.disable(id);
    return result.ok ? { ok: true } : { ok: false, error: result.error };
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

  /**
   * MCP 服务端域 v1（ECO-13）：Stardew Knowledge 进程内工具面。
   * GuideLibrary 从随包攻略目录加载（与游戏共玩页同一数据源，复用不复制）；
   * 加载失败（目录缺失）时如实 skipped——mcp-server 组件不出现，PACK 01 的
   * optional 项继续显示 missing，绝不伪造。
   */
  private mcpServerSource(): EcosystemSource {
    const guidesDir = this.options.guidesDir;
    const toolNames = STARDEW_KNOWLEDGE_TOOLS.map((t) => t.name);
    const project = (server: StardewKnowledgeServer | null, note: string) => projectMcpServer({
      namespace: 'whale',
      serverId: 'stardew-knowledge',
      displayName: '星露谷知识 MCP（12 专题结构化查询）',
      version: '1.0.0',
      description: 'guide-forager 12 专题的目录树 + 关键词检索 + 来源引用；每条答案带 专题#小节 定位',
      toolCount: STARDEW_KNOWLEDGE_TOOLS.length,
      toolNames,
      enabled: server !== null,
      connectionState: server === null ? 'disconnected' : 'connected',
      health: server === null
        ? { status: 'warn', summary: note, restarts: 0 }
        : { status: 'ok', restarts: 0 },
      verification: { level: 'simulation', at: '2026-11-28', note: 'stardew-knowledge-server.spec 12/12；真实 MCP 传输未接' },
    });
    // ECO-21：视频分镜工具面（进程内；真实执行需 ffmpeg 与 VISION_STORYBOARD 绑定，失败会如实报错）
    const videoComponent = projectMcpServer({
      namespace: 'whale',
      serverId: 'video-understanding',
      displayName: '视频分镜 MCP（等间隔抽帧 + 视觉槽逐帧描述）',
      version: '1.0.0',
      description: 'ffprobe 真实元数据 + ffmpeg 等间隔抽帧 + VISION_STORYBOARD 逐帧描述（真实 modelId 回执）；不做切点检测',
      toolCount: 1,
      toolNames: ['video_storyboard'],
      enabled: true,
      connectionState: 'connected',
      health: { status: 'ok', restarts: 0 },
      verification: { level: 'simulation', at: '2026-11-29', note: 'video-storyboard-host.spec 7/7；真实 ffmpeg+视觉槽 E2E 见 artifacts/eco-video-storyboard-e2e.json；运行时缺 ffmpeg/视觉槽会如实 ok:false' },
    });
    const asrModelPath = this.options.asrModelPath;
    const asrComponent = projectMcpServer({
      namespace: 'whale',
      serverId: 'asr',
      displayName: '本地语音转写 MCP（whisper.cpp）',
      version: '1.0.0',
      description: '本地 whisper.cpp 转写：任意音频 → 16k wav → JSON segments（ms）+ 原话；不静默上传',
      toolCount: 1,
      toolNames: ['asr_transcribe'],
      enabled: asrModelPath !== undefined,
      connectionState: asrModelPath === undefined ? 'disconnected' : 'connected',
      health: asrModelPath === undefined
        ? { status: 'warn', summary: '未安装 whisper 模型权重（userData/models/whisper 或 ~/WhaleIsle/models/whisper）', restarts: 0 }
        : { status: 'ok', restarts: 0 },
      verification: { level: 'simulation', at: '2026-11-29', note: 'asr-host.spec 5/5；真实 whisper-cli 转写 E2E 见 artifacts/eco-asr-e2e.json' },
    });
    if (guidesDir === undefined || !existsSync(guidesDir)) {
      const fallback = [project(null, `攻略目录不可用（${guidesDir ?? '未配置'}）——本工具面未加载`), videoComponent, asrComponent];
      return { domain: 'mcp-server', snapshot: () => fallback };
    }
    try {
      const guides: Record<string, string> = {};
      for (const file of readdirSync(guidesDir)) {
        if (!file.endsWith('.md')) continue;
        const topic = file.replace(/\.md$/, '');
        guides[topic] = readdirSyncSafeRead(join(guidesDir, file));
      }
      const library = new GuideLibrary(guides);
      const server = new StardewKnowledgeServer(library);
      return { domain: 'mcp-server', snapshot: () => [project(server, '已加载'), videoComponent, asrComponent] };
    } catch (error) {
      const note = error instanceof Error ? error.message : String(error);
      return { domain: 'mcp-server', snapshot: () => [project(null, `攻略加载失败：${note}`), videoComponent, asrComponent] };
    }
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

/** 读单个攻略文件（mcpServerSource 专用的小助手，读失败抛错由调用方捕获） */
function readdirSyncSafeRead(path: string): string {
  return readFileSync(path, 'utf8');
}

/** 供启动诊断：pet-packs 根目录在不在（不在时资产域的五个包会如实报缺失） */
export function petPacksRootPresent(root: string): boolean {
  return existsSync(join(root, 'aboutme-pets'));
}
