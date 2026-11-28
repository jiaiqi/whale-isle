/**
 * 平台台账模型（V2-P2-11M）——**纯函数**，不含任何 React/DOM 依赖，便于单测。
 *
 * ── 这一层管什么 ──
 *   ① 授权结论怎么从「人工审核」落成一句话（**pending 必须如实说「未核对」**）；
 *   ② 免费额度的人工录入怎么变成 REQ-MOD-01 的既有额度窗口形状；
 *   ③ 新建台账条目时三开关默认全 false、额度留空——**不预填任何额度数字**。
 *
 * ── 诚实性铁律 ──
 *   - 额度**只能人工观察后录入**：本仓没有这些平台的授权查询接口，
 *     「批量注册账号 / 绕过限流 / 验证码 / 非授权接口」是明文红线 →
 *     **绝不提供「一键查额度」**，额度**以账号实际页面为准**，不查、不推算、不硬编码；
 *   - 授权三开关默认全 false，且本仓**不提供一键放开入口**（需权利人授权 + 商标审查）。
 */
import type {
  MediaBatchPlan,
  MediaPlatformLedgerEntry,
  QuotaWindowKind,
  QuotaWindowMetric,
  QuotaWindowStatus,
} from '@workbench/shared-protocol';

/** 台账在中控台配置库里的存储键（渲染层 Dexie / IndexedDB） */
export const MEDIA_PLATFORM_LEDGER_KEY = 'mediaPlatformLedger';

/** 台账里常驻的平台（**只给身份，不给额度、不给授权结论**——授权/额度一律留空待人工核对） */
export const PLATFORM_SEEDS: ReadonlyArray<{ platformId: string; platformName: string }> = [
  { platformId: 'doubao', platformName: '豆包' },
  { platformId: 'flow', platformName: 'Google Flow' },
  { platformId: 'jimeng', platformName: '即梦' },
  { platformId: 'pixverse', platformName: 'PixVerse' },
];

/** 免费额度常看的四个窗口（与 `QuotaWindowKindSchema` 同口径） */
export const LEDGER_WINDOW_KINDS: ReadonlyArray<{ kind: QuotaWindowKind; label: string }> = [
  { kind: 'daily', label: '每日' },
  { kind: 'weekly', label: '每周' },
  { kind: 'monthly', label: '每月' },
  { kind: 'total', label: '总额' },
];

/** 窗口状态推导：没填 = 未知；剩余为 0 = 用尽；其余 = 正常 */
export function deriveWindowStatus(used: number | null, remaining: number | null): QuotaWindowStatus {
  if (remaining === null) return 'unknown';
  if (remaining <= 0) return 'exhausted';
  if (used !== null && used + remaining <= 0) return 'exhausted';
  return 'ok';
}

/** 单个窗口的人工录入 → 契约形状（复用 REQ-MOD-01 的既有额度窗口） */
export function buildQuotaWindow(input: {
  kind: QuotaWindowKind;
  label: string;
  used: number | null;
  remaining: number | null;
  resetsAt: string;
}): QuotaWindowMetric {
  const used = input.used;
  const remaining = input.remaining;
  return {
    windowKind: input.kind,
    label: input.label,
    status: deriveWindowStatus(used, remaining),
    usedPercent: null,
    remainingPercent: null,
    usedTokens: null,
    remainingTokens: null,
    usedRequests: used,
    remainingRequests: remaining,
    resetsAt: input.resetsAt.trim() === '' ? null : input.resetsAt.trim(),
  };
}

/** 新建一条台账条目（授权三开关全 false、状态 pending、额度未观察） */
export function seedPlatformEntry(
  platformId: string,
  platformName: string,
  now: number,
): MediaPlatformLedgerEntry {
  return {
    platformId,
    platformName,
    authorization: {
      allowCommercial: false,
      allowLivestream: false,
      allowRedistribution: false,
      aiLabelRequired: false,
      termsNote: '',
      status: 'pending',
      reviewedAt: null,
    },
    quota: null,
    usage: { spentUsd: 0, spentJobs: 0, lastPlanId: null, updatedAt: null },
    updatedAt: now,
  };
}

/** 台账初始值：常驻平台空壳（**未核对条款 · 未观察额度**），不预填任何额度数字 */
export function seedPlatformLedger(now: number): MediaPlatformLedgerEntry[] {
  return PLATFORM_SEEDS.map((seed) => seedPlatformEntry(seed.platformId, seed.platformName, now));
}

/**
 * 把一份已完成作业单的消耗**回填**进台账（累计口径）。
 *
 * 纪律：
 *   1. **同一份作业单不重复累加**（按 planId 判定）——点两次就双倍消耗是绝不能出现的；
 *   2. 回填的是作业单里记的**预估**成本（真值以平台账单为准，Owner 可再手工修正）；
 *   3. 回填之后，预算闸门算出的「剩余预算」才不再是 Owner 手填的数字。
 */
export function applyUsageFromPlan(
  entry: MediaPlatformLedgerEntry,
  plan: Pick<MediaBatchPlan, 'planId' | 'totalJobs' | 'totalEstimatedCostUsd'>,
  now: number,
): MediaPlatformLedgerEntry {
  if (entry.usage.lastPlanId === plan.planId) return entry;
  return {
    ...entry,
    usage: {
      spentUsd: entry.usage.spentUsd + plan.totalEstimatedCostUsd,
      spentJobs: entry.usage.spentJobs + plan.totalJobs,
      lastPlanId: plan.planId,
      updatedAt: now,
    },
    updatedAt: now,
  };
}

/** 授权三开关的一句话摘要（**如实反映 pending = 未核对**） */
export function summarizeAuthorization(entry: MediaPlatformLedgerEntry): string {
  const auth = entry.authorization;
  if (auth.status === 'pending') return '条款尚未核对（不得当作允许）';
  const yes = (flag: boolean): string => (flag ? '允许' : '不允许');
  return `商用=${yes(auth.allowCommercial)} · 直播=${yes(auth.allowLivestream)} · 再分发=${yes(auth.allowRedistribution)}`;
}
