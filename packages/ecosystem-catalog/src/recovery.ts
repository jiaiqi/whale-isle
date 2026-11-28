/**
 * 卸载规划与崩溃恢复（ECO-12 · H R6/R7/R8）。
 *
 * R6：不能热卸载的组件（游戏 Mod）明确提示需重启，并在重启后探测实际加载。
 * R7：journal 记录每步逆操作；失败逆序回滚，逆操作失败标 needs-manual-recovery。
 * R8：卸载时「保留 / 清理用户数据」是两个显式选项，**默认保留**。
 * §6.3：卸载 pack 只解引用；`refCount > 0` 的共享组件绝不进入删除候选。
 *
 * 本文件是**纯规划层**：产出步骤与提示，不执行——执行由宿主对各域权威调用，
 * 与 installPack 同一模式（目录层不夺权）。
 */
import type { CapabilityPackManifest, EcosystemComponent } from '@workbench/shared-protocol';

/** 单个组件的卸载判定 */
export interface UninstallComponentPlan {
  componentId: string;
  displayName: string;
  /** 引用计数 > 0 → 共享组件，只解引用不删 */
  shared: boolean;
  refCount: number;
  /** 可执行的卸载动作种类（宿主据此调用域权威） */
  action: 'deactivate-skill' | 'notify-restart' | 'unregister-asset' | 'none';
  /** R6：需要重启的组件给提示文本 */
  restartNote?: string;
  /** R8：用户数据处置；默认保留 */
  userData: 'keep' | 'purge';
}

export interface UninstallPlan {
  packId: string;
  /** 解引用总数（含共享组件——它们只是不再被本包引用） */
  dereferenced: number;
  /** 真正执行卸载动作的组件 */
  toRemove: UninstallComponentPlan[];
  /** 共享组件（只解引用） */
  kept: UninstallComponentPlan[];
  steps: Array<{ componentId: string; executable: boolean; detail: string; inverse?: { describe: string } }>;
}

/**
 * 规划一个 pack 的卸载。
 *
 * 语义：pack 卸载 ≠ 组件删除。`requires` 的每个组件先查**其他 pack 的引用计数**
 * ——还别人在用的组件只解引用；归零后按组件类型给动作：
 * Skill → deactivate（可逆）；game-mod → notify-restart（R6：SMAPI Mod 不能热卸）；
 * asset-pack → unregister（登记条目移除，素材文件不动——随包素材跟安装包走）；
 * native → `none`（内置能力不随包卸载，只解引用）。
 */
export function planPackUninstall(
  pack: CapabilityPackManifest,
  allComponents: readonly EcosystemComponent[],
  refCounts: ReadonlyMap<string, number>,
  options: { userData: 'keep' | 'purge' } = { userData: 'keep' },
): UninstallPlan {
  const byId = new Map(allComponents.map((c) => [c.componentId, c]));
  const toRemove: UninstallComponentPlan[] = [];
  const kept: UninstallComponentPlan[] = [];
  const steps: UninstallPlan['steps'] = [];
  let dereferenced = 0;

  for (const req of pack.requires) {
    dereferenced += 1;
    const component = byId.get(req.componentId);
    if (component === undefined) continue; // 本来就不在册：解引用即可
    const refCount = refCounts.get(req.componentId) ?? 0;
    // refCounts 语义：**除本包外**的引用数。本包卸载后归零才可移除。
    const shared = refCount > 0;
    const plan: UninstallComponentPlan = {
      componentId: req.componentId,
      displayName: req.displayName !== '' ? req.displayName : component.displayName,
      shared,
      refCount,
      action: shared ? 'none' : actionFor(component),
      ...(component.componentType === 'game-mod' && !shared
        ? { restartNote: 'R6：SMAPI Mod 不能热卸载——需重启游戏并在启动后探测实际加载结果（loaded 置 false）' }
        : {}),
      userData: options.userData,
    };
    if (shared) {
      kept.push(plan);
      steps.push({ componentId: req.componentId, executable: false, detail: `共享组件（另有 ${refCount} 处引用）：仅解引用，不卸载` });
      continue;
    }
    toRemove.push(plan);
    const executable = plan.action === 'deactivate-skill';
    steps.push({
      componentId: req.componentId,
      executable,
      detail: plan.restartNote ?? uninstallDetail(plan),
      ...(plan.action === 'deactivate-skill' ? { inverse: { describe: `enable ${req.componentId}` } } : {}),
    });
  }

  return { packId: pack.id, dereferenced, toRemove, kept, steps };
}

function uninstallDetail(plan: UninstallComponentPlan): string {
  switch (plan.action) {
    case 'deactivate-skill':
      return `停用 Skill（可逆：enable ${plan.componentId}）；用户数据${plan.userData === 'keep' ? '保留' : '清理'}`;
    case 'unregister-asset':
      return `移除登记条目（素材文件不动——随包素材跟安装包分发）`;
    case 'notify-restart':
      return '需重启后生效（R6）';
    case 'none':
      return '内置能力，仅解引用不卸载';
  }
}

function actionFor(component: EcosystemComponent): UninstallComponentPlan['action'] {
  switch (component.componentType) {
    case 'skill':
      return 'deactivate-skill';
    case 'game-mod':
      return 'notify-restart';
    case 'asset-pack':
      return 'unregister-asset';
    default:
      return 'none';
  }
}

// ───────────────────────────── 崩溃恢复（R7） ─────────────────────────────

/** journal 行的只读视图（与 SqliteStore.listInstallJournal 对齐） */
export interface RecoveryJournalRow {
  id: number;
  componentId: string;
  kind: string;
  step: string;
  status: string;
  inverseJson: string | null;
  error: string | null;
}

export type RecoveryChoice = 'resume' | 'rollback' | 'needs-manual-recovery';

export interface RecoveryPlan {
  operationId: string;
  /** 人话总结：哪一步停的、做了什么、能自动回滚几步 */
  summary: string;
  choice: RecoveryChoice;
  /** 逆序排列的可自动回滚步骤（仅 status='done' 且带逆操作的行） */
  rollbackSteps: Array<{ componentId: string; inverse: { describe: string } }>;
  /** 逆操作缺失或逆操作会失败的步骤——需要人工核对 */
  manualSteps: Array<{ componentId: string; detail: string }>;
}

/**
 * 对一个未完成操作产出恢复计划。
 *
 * 判定顺序（R7）：
 *   ① 有 status='pending' 的**可执行步骤** → 可恢复（继续执行剩余步骤）；
 *   ② 否则若存在 done 且带逆操作的步骤 → 可回滚（逆序执行）；
 *   ③ 存在 failed 但**没有逆操作**的已完成步骤 → needs-manual-recovery，
 *      给出人话指引而不是让用户对着 operationId 猜。
 */
export function planRecovery(operationId: string, rows: readonly RecoveryJournalRow[]): RecoveryPlan {
  const pendingRow = rows.find((r) => r.status === 'pending');
  const doneRows = rows.filter((r) => r.status === 'done');
  const rollbackSteps: RecoveryPlan['rollbackSteps'] = [];
  const manualSteps: RecoveryPlan['manualSteps'] = [];

  for (const row of [...doneRows].reverse()) {
    if (row.inverseJson !== null) {
      try {
        const inverse = JSON.parse(row.inverseJson) as { describe: string };
        if (typeof inverse?.describe === 'string' && inverse.describe !== '') {
          rollbackSteps.push({ componentId: row.componentId, inverse });
          continue;
        }
      } catch {
        // 逆操作 JSON 损坏 → 归入人工
      }
    }
    manualSteps.push({
      componentId: row.componentId,
      detail: `已完成步骤缺少有效逆操作（${row.step}），需人工核对该组件当前状态`,
    });
  }

  const lastFailed = rows.find((r) => r.status === 'failed');

  if (pendingRow !== undefined && manualSteps.length === 0) {
    return {
      operationId,
      summary: `操作 ${operationId} 在「${pendingRow.componentId}」的 ${pendingRow.step} 步中断：已有 ${doneRows.length} 步完成，可继续执行剩余步骤`,
      choice: 'resume',
      rollbackSteps,
      manualSteps,
    };
  }
  if (rollbackSteps.length > 0) {
    return {
      operationId,
      summary: `操作 ${operationId} 中断${lastFailed !== undefined ? `于 ${lastFailed.componentId}（${lastFailed.error ?? '原因未知'}）` : ''}：${rollbackSteps.length} 步可自动回滚${manualSteps.length > 0 ? `，另有 ${manualSteps.length} 步需人工核对` : ''}`,
      choice: manualSteps.length > 0 ? 'needs-manual-recovery' : 'rollback',
      rollbackSteps,
      manualSteps,
    };
  }
  return {
    operationId,
    summary: `操作 ${operationId} 无法自动恢复${lastFailed !== undefined ? `：失败于 ${lastFailed.componentId}（${lastFailed.error ?? '原因未知'}）` : ''}——请按 journal 人工核对各组件状态`,
    choice: 'needs-manual-recovery',
    rollbackSteps,
    manualSteps,
  };
}
