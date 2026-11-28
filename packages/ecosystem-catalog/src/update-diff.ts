/**
 * 版本锁定与更新差异（ECO-11 · H R2/R5）。
 *
 * R2：Git 来源必须钉到 commit SHA 或 release tag；从 `main`/`master`/`HEAD`
 * 自动拉取并运行被拒——「上游随时会变」与「我们声明过它是什么」不能共存。
 * R5：升级时**新增执行权限**必须重新审批；权限缩小或不变直接通过。
 *
 * 三个差异计算都是纯函数：输入两侧组件（旧/新），输出人可读差异，
 * UI 在「更新与恢复」页展示后再问用户——绝不静默升级。
 */
import type { EcosystemComponent } from '@workbench/shared-protocol';

// ───────────────────────────── 版本锁定（R2） ─────────────────────────────

/** 会漂移的分支名：这些「来源」等于没锁定 */
const MUTABLE_BRANCHES = new Set(['main', 'master', 'head', 'default', 'latest']);

/**
 * 校验一个来源是否已被正确锁定。
 *
 * 三条可接受的锁定形态：commit SHA（最硬）、release tag、非漂移分支名
 * （如 `v1.6-stable`——虽不如 SHA 硬，但至少不会随上游提交漂移）。
 * `main`/`master`/`HEAD` 一律拒绝：今天能用不代表明天还能复现同一份代码。
 */
export function resolvePinnedSource(input: {
  sourceType: string;
  sourceRepository?: string;
  sourceCommit?: string;
  sourceRelease?: string;
  /** 清单里声明的分支名（`SYNC-MANIFEST.json` 目前只有 branch——就是这个问题） */
  branch?: string;
}): { ok: true; pin: string; pinKind: 'commit' | 'release' | 'branch' } | { ok: false; reason: string } {
  if (input.sourceCommit !== undefined && input.sourceCommit.trim() !== '') {
    return { ok: true, pin: input.sourceCommit.trim(), pinKind: 'commit' };
  }
  if (input.sourceRelease !== undefined && input.sourceRelease.trim() !== '') {
    return { ok: true, pin: input.sourceRelease.trim(), pinKind: 'release' };
  }
  if (input.branch !== undefined && input.branch.trim() !== '') {
    if (MUTABLE_BRANCHES.has(input.branch.trim().toLowerCase())) {
      return {
        ok: false,
        reason: `来源锁定在漂移分支「${input.branch}」（R2：不从 main/master 自动拉取运行）——请改钉 commit SHA 或 release tag`,
      };
    }
    return { ok: true, pin: input.branch.trim(), pinKind: 'branch' };
  }
  // bundled/built-in 类无外部来源：不适用锁定规则
  if (input.sourceType === 'bundled' || input.sourceType === 'built-in') {
    return { ok: true, pin: '(内置，随软件分发)', pinKind: 'release' };
  }
  return { ok: false, reason: '来源未锁定：缺 commit SHA / release tag / 非漂移分支名' };
}

// ───────────────────────────── 更新差异（R5） ─────────────────────────────

export interface FileDiff {
  added: string[];
  removed: string[];
  changed: string[];
}

export interface PermissionDiff {
  /** 新增的权限声明（权限扩大） */
  added: Array<{ resource: string; policy: string; riskTier?: string }>;
  removed: Array<{ resource: string; policy: string }>;
  /** 同 resource 但 policy/riskTier 变化 */
  changed: Array<{ resource: string; from: string; to: string }>;
}

export interface UpdateDiff {
  componentId: string;
  versionDiff: { from: string; to: string; changed: boolean };
  fileDiff: FileDiff;
  permissionDiff: PermissionDiff;
  /**
   * R5 判定：权限差非空（新增/提级）→ 必须重新走完整审批；
   * 权限缩小或不变 → 直接通过。**version 变化本身不触发审批**——
   * 需要审批的是「能做什么」的变化，不是「版本号」的变化。
   */
  requiresApproval: boolean;
  approvalReason?: string;
}

function riskRank(tier: string | undefined): number {
  if (tier === undefined) return -1;
  const order = ['P0_READ', 'P1_PREPARE', 'P2_REVERSIBLE_WRITE', 'P3_EXTERNAL_WRITE', 'P4_SENSITIVE', 'P5_FORBIDDEN'];
  const idx = order.indexOf(tier);
  return idx === -1 ? -1 : idx;
}

function diffPermissions(
  oldPerms: EcosystemComponent['requiredPermissions'],
  newPerms: EcosystemComponent['requiredPermissions'],
): PermissionDiff {
  const oldByKey = new Map(oldPerms.map((p) => [p.resource, p]));
  const newByKey = new Map(newPerms.map((p) => [p.resource, p]));

  const added = newPerms
    .filter((p) => !oldByKey.has(p.resource))
    .map((p) => ({ resource: p.resource, policy: p.policy, ...(p.riskTier === undefined ? {} : { riskTier: p.riskTier }) }));
  const removed = oldPerms
    .filter((p) => !newByKey.has(p.resource))
    .map((p) => ({ resource: p.resource, policy: p.policy }));
  const changed: PermissionDiff['changed'] = [];
  for (const [resource, oldPerm] of oldByKey) {
    const newPerm = newByKey.get(resource);
    if (newPerm === undefined) continue;
    // 同 resource：policy 或 riskTier 提级都算变化
    const oldRisk = riskRank(oldPerm.riskTier);
    const newRisk = riskRank(newPerm.riskTier);
    if (oldPerm.policy !== newPerm.policy || (oldRisk !== newRisk && newRisk > oldRisk)) {
      changed.push({ resource, from: `${oldPerm.policy}${oldPerm.riskTier === undefined ? '' : `/${oldPerm.riskTier}`}`, to: `${newPerm.policy}${newPerm.riskTier === undefined ? '' : `/${newPerm.riskTier}`}` });
    }
  }
  return { added, removed, changed };
}

/** R5 核心判定：新增或提级的权限非空 → 需要重新审批 */
export function diffUpdate(oldComponent: EcosystemComponent, newComponent: EcosystemComponent): UpdateDiff {
  const oldFiles = new Set(oldComponent.sourceFiles);
  const newFiles = new Set(newComponent.sourceFiles);
  const fileDiff: FileDiff = {
    added: [...newFiles].filter((f) => !oldFiles.has(f)).sort(),
    removed: [...oldFiles].filter((f) => !newFiles.has(f)).sort(),
    changed: [],
  };

  const permissionDiff = diffPermissions(oldComponent.requiredPermissions, newComponent.requiredPermissions);
  const expandsPermission = permissionDiff.added.length > 0 || permissionDiff.changed.length > 0;

  const versionDiff = {
    from: oldComponent.version,
    to: newComponent.version,
    changed: oldComponent.version !== newComponent.version,
  };

  return {
    componentId: oldComponent.componentId,
    versionDiff,
    fileDiff,
    permissionDiff,
    requiresApproval: expandsPermission,
    ...(expandsPermission
      ? { approvalReason: `权限扩大：新增 ${permissionDiff.added.length} 项 / 提级 ${permissionDiff.changed.length} 项（R5：涉及新增执行权限的升级必须重新授权）` }
      : {}),
  };
}

/** 更新预检：锁定 + 差异一起看，UI 一次展示全部结论 */
export function evaluateUpdate(oldComponent: EcosystemComponent, newComponent: EcosystemComponent): {
  allowed: boolean;
  diff: UpdateDiff;
  lockIssues: string[];
} {
  const lockIssues: string[] = [];
  for (const component of [oldComponent, newComponent]) {
    if (component.sourceType === 'git-release' || component.sourceType === 'git-commit') {
      const pin = resolvePinnedSource({
        sourceType: component.sourceType,
        sourceRepository: component.sourceRepository,
        sourceCommit: component.sourceCommit,
        sourceRelease: component.sourceRelease,
      });
      if (!pin.ok) lockIssues.push(`${component.componentId}：${pin.reason}`);
    }
  }
  return {
    // R5：权限扩大时 UI 必须先走审批；审批由人完成，这里只产出「需要审批」的结论
    allowed: lockIssues.length === 0,
    diff: diffUpdate(oldComponent, newComponent),
    lockIssues,
  };
}
