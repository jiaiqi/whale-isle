/**
 * 跨日失败动作账本与 planner 的接线（V2-P4-01 秋5 真机）。
 *
 * 单独成文件是为了让 `llm-planner.ts` 保持在 500 行硬门禁内（T-M6-70）。
 * 这里只做「记入失败 + 生成事实提示段」两件事，判定口径全在 failed-action-ledger.ts。
 */
import {
  buildFailedActionLedgerSection,
  buildUnreachableBrief,
  parseFailedActionRecord,
  type FailedActionLedger,
  type FailedActionRecord,
} from './failed-action-ledger';
import { annotatePlanFacts } from './plan-fact-check';

/** 账本宿主：只要求「读快照 + 记入并落盘」两个能力（由 StrategyNotebook 实现） */
export interface FailedActionLedgerHost {
  failedActionLedgerSnapshot(): FailedActionLedger;
  recordFailedActionLedgerEntry(entry: FailedActionRecord): void;
}

/**
 * 记入一次失败回执；成功回执返回 null（不改账本）。
 * 只在 FAILED 时累计，「工具 + 关键参数」签名跨日保留。
 */
export function observeFailedAction(
  host: FailedActionLedgerHost,
  input: { tool: string; status: string; summary: string; clock: string; dayKey: string; ts: string },
): FailedActionRecord | null {
  if (input.status !== 'FAILED') return null;
  const record = parseFailedActionRecord(`FAILED ${input.tool}: ${input.summary}`, input.clock, input.dayKey, input.ts);
  if (record === null) return null;
  host.recordFailedActionLedgerEntry(record);
  return record;
}

/** 生成注入 prompt 的事实提示段（无重复失败时返回空串） */
export function failedActionLedgerPromptText(host: FailedActionLedgerHost, currentDayKey: string): string {
  return buildFailedActionLedgerSection(host.failedActionLedgerSnapshot(), currentDayKey);
}

/**
 * 晨间计划要用的注入参数（真机 2026-11-28 秋15/秋17）：
 * 晨间编排原先完全不看失败账本，于是连续多天把「去玛妮牧场捡紫色短裤」排第一条，
 * 而那条路要 2 心好感才进得去，当天永远做不到；秋17 起又出现「(69,16) 取木材」。
 *
 * 放在这里是为了让 `llm-planner.ts` 保持在 500 行硬门禁内（T-M6-70）。
 */
export function morningPlanLedgerParams(
  text: string,
  unreachable?: { unreachableBrief?: string },
): { failedActionLedgerText?: string; unreachableBrief?: string } {
  return {
    ...(text.trim() === '' ? {} : { failedActionLedgerText: text }),
    ...(unreachable?.unreachableBrief === undefined ? {} : { unreachableBrief: unreachable.unreachableBrief }),
  };
}

/**
 * 晨间计划最前面的「确认不可行」速查（一行一条、最多 4 条）。
 * 与 `morningPlanLedgerParams` 分开注入：整段账本很长，容易被当背景略过；
 * 这里只留「已证明做不到」的硬限制，逼它在排计划时就避开。
 */
export function morningPlanUnreachableParams(host: FailedActionLedgerHost): { unreachableBrief?: string } {
  const brief = buildUnreachableBrief(host.failedActionLedgerSnapshot());
  return brief === '' ? {} : { unreachableBrief: brief };
}

/**
 * 第 34 笔（真机 2026-11-29 第2年春15 10:20）：晨间计划入库时给假前提打标注。
 *
 * 现象：晨间计划自己写着「带**背包里的**花椰菜去SamHouse交给乔迪」，而背包里**没有**花椰菜
 * ——模型照着这条假前提去送，失败后才改道（「花椰菜没影儿了」）。
 *
 * 第 29 笔的标注只在**决策轮**（`formatForPrompt`）追加，标注的是「喂回模型时看到的东西」；
 * 但**幻觉的源头是计划本身**——计划里那条 goal 文本仍写着「背包里的花椰菜」，
 * 于是它在后续每一轮都被当成既定前提。这里在**入库时**就给 goal 文本打标注，
 * 让假前提在源头被标记出来（展示给主人的待办列表也随之诚实）。
 *
 * 只改 goal 文本，不改状态、不改顺序、不删条目（AI-first：只陈述事实，不替模型决定做不做）。
 *
 * 放在这里而不是 `llm-planner.ts`：后者已压着 500 行硬门禁（T-M6-70）。
 */
export function annotateMorningPlanGoals<T extends { goal: string }>(
  items: readonly T[],
  stateRaw: string,
): T[] {
  const annotated = annotatePlanFacts(items.map((it) => it.goal), stateRaw);
  // `annotated.goals` 与 `items` 等长且下标一一对应（annotatePlanFacts 只追加不增删），
  // 所以不需要 `goal === undefined` 兜底（那是永远走不到的分支，覆盖率门禁会算成未覆盖）。
  return items.map((it, idx) => {
    const goal = annotated.goals[idx];
    return goal === it.goal ? it : { ...it, goal };
  });
}
