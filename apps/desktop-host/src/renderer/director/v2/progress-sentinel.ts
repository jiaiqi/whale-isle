/**
 * 无进展哨兵（SV-1，V2-P5-UIUX-01）：纯渲染层派生状态，回答「AI 到底卡没卡」。
 *
 * 背景：ROADMAP 记录过「27 条心跳、0 个动作」停摆一下午靠主人截图倒推的事故；
 * watchdog 与无进展此前只在事件流里滚动，无主动告警。
 *
 * 诚实边界：
 * - 数据源只有 autodrive 真实事件流（receipt / decision / watchdog），不预测、不伪造任何指标；
 * - 游戏内 clock 会随游戏暂停，不可用作时间基准，事件到达时打墙钟戳；
 * - 派生阈值是启发式（quiet/stuck），只提示「值得看一眼」，不自动停止任何东西（急停仍在 HUD/F8）。
 */
import type { AutodriveEventView } from '../bridge';

/** 20 分钟没有任何真实动作回执 / 世界推进 → 值得看一眼（琥珀） */
export const PROGRESS_QUIET_MS = 20 * 60_000;
/** 45 分钟没有真实世界推进 → 疑似卡死（红） */
export const PROGRESS_STUCK_MS = 45 * 60_000;
/** 连续失败/不确定回执达到该数 → 疑似卡死（红） */
export const PROGRESS_MAX_CONSECUTIVE_FAILURES = 5;

const FAILURE_STATUSES = new Set(['FAILED', 'UNCERTAIN', 'TIMEOUT', 'ERROR']);

export interface ProgressMarks {
  /** 本次托管首个事件到达时间 */
  startedAtMs: number | null;
  lastEventAtMs: number | null;
  /** 最近一次真实动作回执（receipt） */
  lastActionAtMs: number | null;
  /** 最近一次确认的世界推进：receipt COMPLETED 或 effect==='verified-change' */
  lastVerifiedAtMs: number | null;
  /** 最近一次大脑决策（大脑还活着的信号） */
  lastDecisionAtMs: number | null;
  lastWatchdogAtMs: number | null;
  /** 连续 FAILED/UNCERTAIN/TIMEOUT/ERROR 回执数（COMPLETED/verified-change 归零） */
  consecutiveFailures: number;
}

export function emptyProgressMarks(): ProgressMarks {
  return {
    startedAtMs: null,
    lastEventAtMs: null,
    lastActionAtMs: null,
    lastVerifiedAtMs: null,
    lastDecisionAtMs: null,
    lastWatchdogAtMs: null,
    consecutiveFailures: 0,
  };
}

export type ProgressLevel = 'idle' | 'ok' | 'quiet' | 'stuck';

export interface ProgressVerdict {
  level: ProgressLevel;
  /** 主文案，如「推进正常」「疑似卡死」 */
  title: string;
  /** 依据细节（上次真实进展距今 / 连续失败数），不捏造 */
  detail: string;
  sinceMinutes: number | null;
  consecutiveFailures: number;
}

export const IDLE_PROGRESS_VERDICT: ProgressVerdict = {
  level: 'idle',
  title: '未在托管',
  detail: '自动驾驶未运行',
  sinceMinutes: null,
  consecutiveFailures: 0,
};

function minutesSince(atMs: number | null, nowMs: number): number | null {
  if (atMs === null) return null;
  return Math.max(0, Math.floor((nowMs - atMs) / 60_000));
}

/** 事件到达时累积标记；atMs 由调用方打墙钟戳（Date.now()）。返回新对象，不改入参。 */
export function applyProgressEvent(marks: ProgressMarks, event: AutodriveEventView, atMs: number): ProgressMarks {
  const next: ProgressMarks = {
    ...marks,
    startedAtMs: marks.startedAtMs ?? atMs,
    lastEventAtMs: atMs,
  };
  if (event.type === 'receipt') {
    next.lastActionAtMs = atMs;
    // ECO-01 口径：COMPLETED 且 effect 为 verified-change（或老事件无 effect）才算「世界真实推进」；
    // already-satisfied / not-applicable / no-effect / unknown 只证明管线活着，不算推进
    if (event.status === 'COMPLETED' && (event.effect === undefined || event.effect === 'verified-change')) {
      next.lastVerifiedAtMs = atMs;
      next.consecutiveFailures = 0;
    } else if (event.status !== undefined && FAILURE_STATUSES.has(event.status)) {
      next.consecutiveFailures += 1;
    } else if (event.status === 'COMPLETED') {
      next.consecutiveFailures = 0;
    }
  } else if (event.type === 'decision') {
    next.lastDecisionAtMs = atMs;
  } else if (event.type === 'watchdog') {
    next.lastWatchdogAtMs = atMs;
  }
  // 'state'（周期快照）、'user'、'objective'、'human-control'、'cycle-end'：不构成进展信号
  return next;
}

function stuck(detail: string, sinceMinutes: number | null, consecutiveFailures: number): ProgressVerdict {
  return { level: 'stuck', title: '疑似卡死', detail, sinceMinutes, consecutiveFailures };
}

function quiet(detail: string, sinceMinutes: number | null, consecutiveFailures: number): ProgressVerdict {
  return { level: 'quiet', title: '进展可疑', detail, sinceMinutes, consecutiveFailures };
}

/**
 * 由标记推导当前哨兵态。判定顺序：连续失败 → 长时间无世界推进 → 只有心跳没动作 →
 * 有动作但从未确认推进 → 正常。nowMs 与 marks 的墙钟戳必须同源。
 */
export function evaluateProgress(marks: ProgressMarks, nowMs: number, running: boolean): ProgressVerdict {
  if (!running) {
    return { ...IDLE_PROGRESS_VERDICT, consecutiveFailures: marks.consecutiveFailures };
  }
  if (marks.consecutiveFailures >= PROGRESS_MAX_CONSECUTIVE_FAILURES) {
    return stuck(`连续 ${marks.consecutiveFailures} 次动作失败/不确定`, null, marks.consecutiveFailures);
  }
  const verifiedMins = minutesSince(marks.lastVerifiedAtMs, nowMs);
  if (marks.lastVerifiedAtMs !== null && nowMs - marks.lastVerifiedAtMs >= PROGRESS_STUCK_MS) {
    return stuck(`上次真实世界推进已是 ${verifiedMins} 分钟前`, verifiedMins, marks.consecutiveFailures);
  }
  const startedMins = minutesSince(marks.startedAtMs, nowMs);
  if (
    marks.lastActionAtMs === null
    && marks.startedAtMs !== null
    && nowMs - marks.startedAtMs >= PROGRESS_QUIET_MS
  ) {
    return quiet(`托管 ${startedMins} 分钟没有任何动作回执（只有心跳/状态）`, startedMins, marks.consecutiveFailures);
  }
  if (
    marks.lastVerifiedAtMs !== null
    && nowMs - marks.lastVerifiedAtMs >= PROGRESS_QUIET_MS
  ) {
    return quiet(`上次真实世界推进 ${verifiedMins} 分钟前（界面可能仍在动）`, verifiedMins, marks.consecutiveFailures);
  }
  if (
    marks.lastVerifiedAtMs === null
    && marks.lastActionAtMs !== null
    && nowMs - marks.lastActionAtMs >= PROGRESS_QUIET_MS
  ) {
    const actionMins = minutesSince(marks.lastActionAtMs, nowMs);
    return quiet(`有动作回执但 ${actionMins} 分钟内未确认世界推进`, actionMins, marks.consecutiveFailures);
  }
  const anchorMs = marks.lastVerifiedAtMs ?? marks.lastDecisionAtMs ?? marks.startedAtMs;
  const anchorMins = minutesSince(anchorMs, nowMs);
  const anchorText = anchorMins === null ? '' : ` · 上次进展 ${anchorMins} 分钟前`;
  return {
    level: 'ok',
    title: '推进正常',
    detail: anchorText.replace(/^ · /, ''),
    sinceMinutes: anchorMins,
    consecutiveFailures: marks.consecutiveFailures,
  };
}
