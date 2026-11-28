/**
 * 批量生成预算闸门 + 生产计划（V2-P2-11P）。
 *
 * ── 闭环位置 ──
 *   选批次 → **本文件**：闸门判定 → 生产计划（拿去平台生成什么）
 *        → 外部平台生成 → 回软件处理段（11L）→ 审核 → 注册（11K）→ 桌宠播（11J）
 *
 * ── 为什么要有这一刀 ──
 *   MediaBudget 契约在 V2-P2-11 就落地了，但**全仓零消费**——闸门只是纸面。
 *   本切片把它变成**可执行判定**：批量提交视频生成任务前必须先过这道闸门，
 *   过不了就**产不出生产计划**（生产计划 = 「拿去平台生成什么」的那份清单）。
 *   没有 Provider 适配器时也一样成立：计划是批量消耗额度前的最后一道人工闸。
 *
 * ── 诚实边界 ──
 *   1. 额度与授权结论**只能人工观察 / 人工审核后录入**（本仓没有平台的授权查询接口，
 *      「批量注册账号 / 绕过限流 / 验证码 / 非授权接口」是明文红线）；
 *   2. 单件成本预估是 **Owner 填的假设**，不是平台报价——闸门只按填进来的数算；
 *   3. 闸门管的是**本仓这一条提交路径**；Owner 若自己开浏览器去平台批量生成，本仓管不了；
 *   4. 本文件**不发起任何生成调用**：不调平台、不产生费用、不消耗任何额度。
 */
import { readFileSync } from 'node:fs';
import { ipcMain } from 'electron';
import {
  MediaBatchPlanRequestSchema,
  type MediaBatchPlan,
  type MediaBatchPlanItem,
  type MediaBatchPlanRequest,
  type MediaBudgetBlocker,
  type MediaBudgetDecision,
  type MediaPlatformQuotaSnapshot,
} from '@workbench/shared-protocol';
import type { XiaoxingActionList } from './xiaoxing-prompt-export';
import { XiaoxingPromptHost } from './xiaoxing-prompt-host';

/** 阻断原因 → 人话（顺序与 blockers 一一对应） */
const BLOCKER_REASONS: Record<MediaBudgetBlocker, string> = {
  batch_empty: '没有选中任何动作（批次为空）',
  budget_not_configured: '未设预算闸门（maxCostUsd / maxJobs 未配置）',
  authorization_not_reviewed: '平台条款尚未核对（台账状态 pending）——不得批量提交',
  quota_not_observed: '免费额度从未观察过（额度只能人工录入）',
  quota_not_confirmed: '额度快照未经人工确认，不可作为决策依据',
  auth_state_not_ready: '账号认证状态未就绪（未知 / 缺 Key / 认证失败），提交必然失败',
  quota_exhausted: '已录入的额度窗口全部用尽',
  cost_estimate_missing: '缺少单件成本预估（未填；填 0 表示这批免费，不是未填）',
  cost_exceeds_remaining: '预估总成本超出剩余预算',
  job_count_exceeds_remaining: '任务数超出剩余可提交件数',
};

/** 额度是否已用尽：只看**已录窗口**；一个都没录 = 未知，不判用尽 */
export function isQuotaExhausted(quota: MediaPlatformQuotaSnapshot): boolean {
  const tracked = quota.windows.filter(
    (window) => window.remainingRequests !== null && window.remainingRequests !== undefined,
  );
  if (tracked.length === 0) return false;
  return tracked.every((window) => (window.remainingRequests ?? 0) <= 0);
}

/** 闸门判定输入 */
export interface BudgetGateInput {
  request: MediaBatchPlanRequest;
  /** 本次打算提交几件 */
  plannedJobs: number;
}

/**
 * 闸门判定：**纯函数**，无 IO、无平台调用。
 *
 * 判定顺序固定（blockers 与 reasons 顺序稳定，便于逐条对照与单测断言）。
 * 任何一条阻断成立即 allowed=false——**不存在「先放行再补」**。
 */
export function evaluateBudgetGate(input: BudgetGateInput): MediaBudgetDecision {
  const { request, plannedJobs } = input;
  const blockers: MediaBudgetBlocker[] = [];
  const budget = request.budget;
  const authorization = request.ledgerEntry.authorization;
  const quota = request.ledgerEntry.quota;
  const costPerJob = request.estimatedCostPerJobUsd;
  const plannedCostUsd = costPerJob === null ? 0 : costPerJob * plannedJobs;

  if (plannedJobs <= 0) blockers.push('batch_empty');
  if (!budget) blockers.push('budget_not_configured');
  if (authorization.status !== 'reviewed') blockers.push('authorization_not_reviewed');
  if (!quota) {
    blockers.push('quota_not_observed');
  } else {
    if (!quota.confirmed) blockers.push('quota_not_confirmed');
    if (quota.authState !== 'authenticated' && quota.authState !== 'no_auth_required') {
      blockers.push('auth_state_not_ready');
    }
    if (isQuotaExhausted(quota)) blockers.push('quota_exhausted');
  }
  if (costPerJob === null) blockers.push('cost_estimate_missing');

  const remainingCostUsd = budget ? Math.max(0, budget.maxCostUsd - budget.spentUsd) : null;
  const remainingJobs = budget ? Math.max(0, budget.maxJobs - budget.spentJobs) : null;

  if (budget && costPerJob !== null && plannedCostUsd > (remainingCostUsd ?? 0)) {
    blockers.push('cost_exceeds_remaining');
  }
  if (budget && plannedJobs > (remainingJobs ?? 0)) {
    blockers.push('job_count_exceeds_remaining');
  }

  const suggestedBatchSize = budget
    ? Math.max(1, Math.min(budget.maxConcurrent, remainingJobs ?? budget.maxConcurrent))
    : 1;

  return {
    allowed: blockers.length === 0,
    blockers,
    reasons: blockers.map((blocker) => BLOCKER_REASONS[blocker]),
    plannedJobs: Math.max(0, plannedJobs),
    plannedCostUsd,
    remainingCostUsd,
    remainingJobs,
    suggestedBatchSize,
  };
}

/** 批次目录（批名 + 件数，按清单出现顺序） */
export function listBatches(actionList: XiaoxingActionList): Array<{ batchId: string; itemCount: number }> {
  const counts = new Map<string, number>();
  for (const item of actionList.items) {
    counts.set(item.batch, (counts.get(item.batch) ?? 0) + 1);
  }
  return Array.from(counts.entries()).map(([batchId, itemCount]) => ({ batchId, itemCount }));
}

/**
 * 单条动作的生成作业（编译好的提示词包）。
 *
 * V2-P2-11Q：生产计划从「动作清单」升级为「**可直接拿去平台生成的作业单**」——
 * 每条自带主提示词 / 负面词 / 参考图 / 规格，Owner 不必逐条去 11N 面板点一遍。
 * 提示词**复用 11I 的编译纯函数**（与 11N 面板同一份输出），不另写一套近似实现。
 */
export interface GenerationJob {
  prompt: string;
  negativePrompt: string;
  references: Array<{ id: string; usage: string; sha256: string; fileUrl: string }>;
  spec: Record<string, unknown>;
}

/** 编译器：动作 id → 生成作业；返回 null 表示这条动作编译不出来（**整批不产计划**） */
export type GenerationJobCompiler = (actionId: string) => GenerationJob | null;

/** 批量生成计划输入 */
export interface BatchPlanInput {
  actionList: XiaoxingActionList;
  request: MediaBatchPlanRequest;
  now: number;
  planId: string;
  /** 提示词编译器（注入以便保持 planBatch 为纯函数）；缺任一条编译即整批不产计划 */
  compile: GenerationJobCompiler;
}

/** 批量生成计划结果 */
export interface BatchPlanResult {
  decision: MediaBudgetDecision;
  /** 闸门未通过时为 null——计划不存在 */
  plan: MediaBatchPlan | null;
  /** 本次选中的动作（无论闸门结果，供界面如实显示） */
  selected: XiaoxingActionList['items'];
}

/**
 * 组装生产计划：**闸门不过就不产计划**（这是闸门唯一的强制点）。
 */
export function planBatch(input: BatchPlanInput): BatchPlanResult {
  const { actionList, request, now, planId } = input;
  const selected = actionList.items.filter((item) => request.batchIds.includes(item.batch));
  const decision = evaluateBudgetGate({ request, plannedJobs: selected.length });
  if (!decision.allowed) return { decision, plan: null, selected };

  const costPerJob = request.estimatedCostPerJobUsd ?? 0;
  const items: MediaBatchPlanItem[] = selected.map((item) => {
    // 编译不出来就**整批不产计划**：缺提示词的计划会被误当成可直接执行的作业单
    const job = input.compile(item.actionId);
    if (job === null) {
      throw new Error('提示词编译失败：' + item.actionId + '（缺提示词的计划不产出）');
    }
    return {
      index: item.index,
      actionId: item.actionId,
      displayName: item.displayName,
      batch: item.batch,
      durationMs: item.timeline.durationMs,
      fps: item.timeline.fps,
      estimatedCostUsd: costPerJob,
      mirrorAllowed: item.mirrorAllowed,
      prompt: job.prompt,
      negativePrompt: job.negativePrompt,
      references: job.references,
      spec: job.spec,
    };
  });

  return {
    decision,
    selected,
    plan: {
      planId,
      characterId: actionList.characterId,
      platformId: request.platformId,
      createdAt: now,
      items,
      totalJobs: items.length,
      totalEstimatedCostUsd: decision.plannedCostUsd,
      suggestedBatchSize: decision.suggestedBatchSize,
      gate: decision,
    },
  };
}

/** 读取动作清单 SSOT；缺失或损坏**如实抛错**（不静默给空清单） */
export function readActionList(actionListPath: string): XiaoxingActionList {
  const parsed = JSON.parse(readFileSync(actionListPath, 'utf8')) as XiaoxingActionList;
  if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) {
    throw new Error('动作清单格式异常：items 为空');
  }
  return parsed;
}

/** IPC 响应 */
export interface MediaBatchPlanResponse {
  ok: boolean;
  decision?: MediaBudgetDecision;
  plan?: MediaBatchPlan | null;
  batches?: Array<{ batchId: string; itemCount: number }>;
  error?: string;
}

/** 宿主选项 */
export interface MediaBudgetHostOptions {
  /** 随包动作清单 SSOT */
  actionListPath: string;
  /** 资产溯源（参考图批准状态）——与 11N 同款 */
  provenancePath: string;
  /** 随包素材根（参考图给的是本机 file:// URL） */
  petAssetsRoot: string;
}

/**
 * 构造提示词编译器：**复用 11N 的宿主**（11I 的编译纯函数 + 参考图登记 + 素材路径校验），
 * 因此生产计划里的提示词与 11N 面板里看到的**是同一份输出**。
 */
export function createJobCompiler(options: MediaBudgetHostOptions): GenerationJobCompiler {
  const promptHost = new XiaoxingPromptHost({
    actionListPath: options.actionListPath,
    provenancePath: options.provenancePath,
    petAssetsRoot: options.petAssetsRoot,
  });
  return (actionId: string): GenerationJob | null => {
    const response = promptHost.readActionPrompt(actionId);
    if (!response.ok || response.view === undefined) return null;
    return {
      prompt: response.view.prompt,
      negativePrompt: response.view.negative,
      references: response.view.references,
      spec: response.view.spec,
    };
  };
}

/**
 * 注册「批量生成预检」IPC。
 * batchIds 为空时**只回批次目录**（不判定闸门、不产计划）。
 */
export function registerMediaBudgetIpc(options: MediaBudgetHostOptions): void {
  const compile = createJobCompiler(options);
  ipcMain.handle('pet:batch-plan', (_e, rawInput: unknown): MediaBatchPlanResponse => {
    try {
      const parsed = MediaBatchPlanRequestSchema.safeParse(rawInput);
      if (!parsed.success) {
        const detail = parsed.error.issues
          .map((issue) => issue.path.join('.') + ' ' + issue.message)
          .join('；');
        return { ok: false, error: '批量生成预检请求不合法：' + detail };
      }
      const actionList = readActionList(options.actionListPath);
      const batches = listBatches(actionList);
      if (parsed.data.batchIds.length === 0) {
        return { ok: true, batches, plan: null };
      }
      const result = planBatch({
        actionList,
        request: parsed.data,
        now: Date.now(),
        planId: 'plan-' + String(Date.now()),
        compile,
      });
      return { ok: true, decision: result.decision, plan: result.plan, batches };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
}
