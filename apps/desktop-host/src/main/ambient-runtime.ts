/**
 * 花活运行时策略（V2-P2-11Y）—— 提示词引导 + 频率节流 + 最近去重。
 *
 * ★ 为什么要这一刀（V2-P2-11X 的两个真实缺口）：
 *   ① **11X 的提示词引导接在死字段上**：
 *      11X 把「若此刻想让桌宠动一动，就在 intent 末尾追加 [花活:玩]」写进了
 *      `blue-whale-maid.json` 的 `systemPromptTemplate` ——
 *      但**该字段没有任何生产消费方**（只有 persona-brain 的 spec 在用）。
 *      LLM 实际读的 persona 走的是另一条路：
 *        llm-prompt.ts 的 system ← personaPrompt 参数 ← autodrive-host 的惰性取值
 *          ← characterRegistry.selected().personaPrompt ← character-registry 的硬编码字符串
 *      → **模型从来没收到过花活引导**，也就没有任何理由去写 `[花活:类别]`。
 *      （这是 11X 自己写下的教训「判断某能力有没有要看生产消费方」的第三次实例。）
 *   ② **频率不可控**：提示词只说「偶尔」，模型可能每次决策都写。
 *
 * ★ 本模块提供三块**纯函数**（零 DOM 零 IO，时钟由调用方注入）：
 *   ① `buildAmbientGuidance` —— 生成**给模型看的**花活引导 + 「上次做过什么」；
 *   ② `composePersonaPrompt` —— 把引导拼进**真正生效的** persona prompt；
 *   ③ `throttleAmbientPerform` —— 程序侧最小间隔**兜底**（引导是治本，节流是治标）。
 *
 * ★ D-103 边界：本模块**不判断该不该做花活**（那是模型的自由度），
 *   节流只是**前置条件**（与 11V 的 ambient-gate 冷却门同性质）——
 *   程序不替模型决定「想不想动」，只保证「同一时刻不至于连着抖两下」。
 */

/** 花活运行时状态（主进程持有，跨决策轮保留） */
export interface AmbientRuntimeState {
  /** 上一次花活**派发成功**的时刻（ms）；0 = 从未派发过 */
  lastPerformAt: number;
  /** 最近播过的 clipId（**最新的在前**，最多记 `RECENT_MEMORY` 条） */
  recentClipIds: string[];
  /** 最近一次花活的类别（原文，用于回喂给模型） */
  lastCategory: string;
}

/** 初始状态（从未派发过花活） */
export const INITIAL_AMBIENT_RUNTIME_STATE: AmbientRuntimeState = {
  lastPerformAt: 0,
  recentClipIds: [],
  lastCategory: '',
};

/**
 * 花活两次派发之间的**最小间隔**（ms）——节流上限。
 *
 * ★ 这是**上限**，不是目标频率：花活该做多少由模型自己决定，
 *   本阈值只拦「模型连续每一轮都写标记」这种失控情况。
 * ★ 口径参照既有实现：11V 空闲窗 30s、同动作冷却 60s；
 *   花活是**模型主动的表演表达**（比空闲链更有表演意图）→ 取 120s 更保守。
 * ★ 需要放宽/收紧时改这一处即可（回退成本 = 改一个常量）。
 */
export const AMBIENT_MIN_INTERVAL_MS = 120_000;

/** 最多记多少条最近 clipId（够用来避免连续播同一条） */
const RECENT_MEMORY = 3;

/**
 * 节流门判定（纯函数）。
 *
 * ★ 与 11V 的 `ambient-gate.ts` 同一性质：**前置条件**，不是决策。
 *   程序不判断「该不该做花活」，只判断「距上次太近 → 这一次不派发」。
 *
 * @param state        当前运行时状态
 * @param now          当前时刻（ms，由调用方注入，便于确定性单测）
 * @param minIntervalMs 最小间隔（默认 `AMBIENT_MIN_INTERVAL_MS`）
 */
export type AmbientThrottleDecision =
  | { allowed: true }
  | { allowed: false; reason: string };

export function throttleAmbientPerform(
  state: AmbientRuntimeState,
  now: number,
  minIntervalMs: number = AMBIENT_MIN_INTERVAL_MS,
): AmbientThrottleDecision {
  if (state.lastPerformAt <= 0) return { allowed: true };
  const elapsed = now - state.lastPerformAt;
  if (elapsed < minIntervalMs) {
    return {
      allowed: false,
      reason: `距上次花活仅 ${Math.max(0, Math.round(elapsed / 1000))}s（最小间隔 ${Math.round(minIntervalMs / 1000)}s，本次不播）`,
    };
  }
  return { allowed: true };
}

/**
 * 记录一次**成功派发**的花活（纯函数，返回新状态）。
 *
 * ★ 只在**真的派发出去**后调用 —— 派发失败（如窗口没开）不该占用节流额度，
 *   否则桌宠窗没开时会陷入「永远在冷却」的假死。
 */
export function markAmbientPerformed(
  state: AmbientRuntimeState,
  clipId: string,
  category: string,
  now: number,
): AmbientRuntimeState {
  const recent = [clipId, ...state.recentClipIds.filter((id) => id !== clipId)].slice(0, RECENT_MEMORY);
  return { lastPerformAt: now, recentClipIds: recent, lastCategory: category };
}

/**
 * 生成**给模型看的**花活引导 + 运行状态（纯函数）。
 *
 * ★ 这是 11X 缺的那一半：让模型
 *   ① 知道**有**这个表达方式（类别清单来自 `AMBIENT_CATEGORIES` 单一事实源）；
 *   ② 知道**自己刚做过什么** → 从源头抑制「每次决策都写」的刷屏倾向。
 *
 * ★ 措辞刻意留白：不说「你应该每 X 分钟做一次」（那是程序该管的，不是模型该管的）。
 *
 * @param state 当前运行时状态
 * @param now   当前时刻（ms）
 */
export function buildAmbientGuidance(
  state: AmbientRuntimeState,
  now: number,
  categories: readonly string[],
): string {
  const list = categories.length > 0 ? categories.join('、') : '（暂无可用类别）';
  const lines: string[] = [
    '【表演】你可以在 intent 那句说明的**末尾**追加 [花活:类别] 让桌宠自己动一动；类别可选：' +
      `${list}。不需要时不要加——只有你真想让她此刻动一动时才写。`,
  ];
  if (state.lastPerformAt > 0) {
    const elapsedSec = Math.max(0, Math.round((now - state.lastPerformAt) / 1000));
    const recent = state.lastCategory === '' ? '' : `（类别「${state.lastCategory}」）`;
    if (elapsedSec < AMBIENT_MIN_INTERVAL_MS / 1000) {
      lines.push(
        `你刚刚才让桌宠做过一次花活（${elapsedSec}s 前${recent}）——这一轮**不要**再加花活标记。`,
      );
    } else {
      lines.push(
        `你上一次让桌宠做花活是在 ${elapsedSec}s 前${recent}——除非隔了很久，别再连续加花活标记。`,
      );
    }
  }
  return lines.join('\n');
}

/**
 * 把花活引导拼进**真正生效的** persona prompt（纯函数）。
 *
 * ★ 落点很关键：LLM 实际读的 persona 是 `autodrive-host` 里那个**惰性取值函数**
 *   （每次决策都重新求值 → 引导里的「刚做过」始终是最新的），
 *   **不是** `blue-whale-maid.json` 的 `systemPromptTemplate`（死字段）。
 *
 * @param basePrompt 角色自身的 persona（来自角色注册表）
 * @param guidance   花活引导（来自 `buildAmbientGuidance`）
 */
export function composePersonaPrompt(basePrompt: string, guidance: string): string {
  const base = basePrompt.trim();
  const extra = guidance.trim();
  if (extra === '') return base;
  if (base === '') return extra;
  return `${base}\n${extra}`;
}
