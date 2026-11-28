/**
 * 重复执行防护（V2-P4-01，2026-11-28 真机）。
 *
 * 现象：秋13 07:00 同一个决策周期里连发两次 `take_items({"x":69,"y":16})`，
 * 两次回执一模一样（「四周没有可以站的地方」），各耗 10 分钟游戏时间。
 * 两小时前也出现过同一箱体 3 连发。
 *
 * 定位：规划器把「同一动作同一参数」当成新尝试，但**状态一点没变**——
 * 失败回执本身不改变游戏状态，所以再发一次结果必然相同。
 *
 * 边界（AI-first 红线）：这里只做**观察 + 前置条件**的机械判断，
 * 不判断该做什么、不替换模型决策、不改写回执状态：
 *   同一 (tool + args 签名) + 同一状态摘要 + 上一次刚失败 → 这次不执行，
 * 并把「状态没变」如实回给规划器，让它自己换目标或换参数。
 * 生存类工具（eat/sleep/travel/dialogue/close_menu/…）永不拦截。
 */
import type { GameStateSnapshot } from './planner';

/** 必须放行的工具：失败一次也可能只是时序问题（临睡、赶路、关界面）。 */
export const REPEAT_GUARD_EXEMPT: ReadonlySet<string> = new Set([
  'eat', 'sleep', 'travel_to', 'dialogue', 'close_menu', 'skip_event', 'set_name', 'wait', 'cancel_action',
]);

/**
 * 稳定序列化：键排序，避免同一语义参数因键序不同被判成两次不同调用。
 *
 * **数量类参数不参与签名**（真机 2026-11-28 冬6 17:50）：
 * `take_items(68,18,铜矿石,count=5)` 失败 → 同参数重试被拦 → 改成 `count=10` 又试一次，
 * 回执还是「箱子里没有符合的东西」。箱子里有没有这件东西跟要几个无关，
 * 所以这类「只改数量」的重试必须同等看待。
 * 只对「取/存/挖/挥」这类工具剥离数量键；ship_items 的 count 也不影响「背包里有没有」。
 */
const QUANTITY_KEYS: ReadonlySet<string> = new Set(['count', 'times', 'levels', 'amount']);

export function stableArgsKey(args: Record<string, unknown> | undefined, tool = ''): string {
  if (args === undefined) return '{}';
  const stripQuantity = tool !== '';
  const keys = Object.keys(args).sort();
  const parts: string[] = [];
  for (const key of keys) {
    if (stripQuantity && QUANTITY_KEYS.has(key)) continue;
    const value = args[key];
    if (value === undefined || value === null) continue;
    parts.push(`${key}=${typeof value === 'string' ? value : JSON.stringify(value)}`);
  }
  return `{${parts.join(',')}}`;
}

/** 动作签名：工具名 + 稳定参数串（数量类参数不参与，见 stableArgsKey 注释）。 */
export function actionSignature(tool: string, args?: Record<string, unknown>): string {
  return `${tool}|${stableArgsKey(args, tool)}`;
}

/**
 * 状态摘要：只取「会决定这个动作能不能成功」的客观量。
 * 时钟没动 + 钱/体力/地点/面数/界面全一致 ⇒ 世界没变，同参数重试必然同结果。
 */
export function stateDigest(state: Pick<GameStateSnapshot, 'gameClock' | 'money' | 'stamina' | 'location' | 'freeSlots' | 'menu'>): string {
  return [
    state.gameClock,
    `m${state.money}`,
    `s${state.stamina}`,
    state.location,
    `f${state.freeSlots}`,
    state.menu,
  ].join('|');
}

export interface RepeatMemo {
  signature: string;
  digest: string;
  summary: string;
}

export interface RepeatDecision {
  skip: boolean;
  /** 被判定为重复时给规划器看的事实陈述；不重复时为 null */
  reason: string | null;
}

/**
 * 是否跳过本次执行。
 * 只有「签名相同 + 状态摘要相同」才算重复；任一变化都必须放行（例如买了种子、开了界面）。
 */
export function judgeRepeat(
  memo: RepeatMemo | null,
  tool: string,
  args: Record<string, unknown> | undefined,
  digest: string,
  skipCount: number,
): RepeatDecision {
  if (memo === null || REPEAT_GUARD_EXEMPT.has(tool)) return { skip: false, reason: null };
  const signature = actionSignature(tool, args);
  if (memo.signature !== signature || memo.digest !== digest) return { skip: false, reason: null };
  const times = skipCount + 1;
  return {
    skip: true,
    reason: `跳过重复执行（第 ${times} 次）：同样的参数上一次已经失败过（${memo.summary.replace(/\s+/g, ' ').slice(0, 60)}），而且状态一点没变（时钟/金钱/体力/地点/背包空位/界面都一样），再发一次结果只会一样`,
  };
}
