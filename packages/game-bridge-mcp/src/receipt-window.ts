/**
 * 回执窗口（V2-P4-01，2026-11-29 第2年春11 真机）。
 *
 * ## 现象
 *
 * 春10 13:50 `give_gift(花椰菜)` 失败 → 提示生成、模型当轮改道（**只试了 1 次**）。
 * 春11 06:00 睡醒后，模型在**同一分钟内两次** `give_gift(花椰菜)`，
 * 而当日计划里明明写着「带花椰菜找乔迪交任务（**先确认背包里的花椰菜**）」。
 *
 * ## 根因
 *
 * `autodrive-host.ts` 的窗口是**硬上限 8 条、纯 FIFO**：
 *
 * ```ts
 * recentReceipts.push(...); if (recentReceipts.length > 8) recentReceipts = recentReceipts.slice(-8);
 * ```
 *
 * 跨 `sleep` 后有 8 条**成功**回执（travel_to / sleep / chat_reply / take_items /
 * quest_board / interact(失败) / fish(失败) / move_to），春10 那条 `give_gift` 失败
 * 被完全挤出 → `extractEnvironmentHints` 里所有「回执说 X 不在背包」的判据都失效。
 *
 * 这和第 14 笔「soak 重启后累积计数断掉」是**同一个道理的另一半**：
 * 那次修的是「别依赖累积计数」，这次要修的是「**失败回执别被成功回执挤掉**」。
 *
 * ## 修法
 *
 * 窗口保留最近 **N 条失败回执**（按原始顺序），再把最近 K 条回执整体拼进来，
 * 按时间顺序去重排序。这样：
 *   - 成功回执仍然按最近 K 条进入（模型需要知道刚做了什么）；
 *   - 失败回执**跨日、跨睡眠都留得住**，因为它们是「世界给过的确定性否定」；
 *   - 不改变任何提示文案的判据，只是让判据有东西可看。
 *
 * ## 边界（AI-first 红线）
 *
 * 这里只做**窗口装配**，不生成任何提示、不判定该做什么、不改回执内容。
 */

/** 最近回执整体保留条数（与旧行为一致，避免上下文膨胀） */
export const RECENT_RECEIPT_WINDOW = 8;

/** 额外保留的失败回执条数（跨日/跨睡眠的确定性否定） */
export const RECENT_FAILURE_WINDOW = 6;

const FAILED_PREFIX = /^(?:FAILED|UNCERTAIN|TIMEOUT|ERROR)\b/;

/** 该行是否是「不成功」的回执（失败/不确定/超时/错误） */
export function isUnsuccessfulReceipt(line: string): boolean {
  return FAILED_PREFIX.test(line);
}

/**
 * 装配回执窗口：最近 `recentLimit` 条 + 最近 `failureLimit` 条失败回执，按原顺序去重。
 *
 * @param all  按时间正序的历史回执（最新在最后）
 */
export function buildReceiptWindow(
  all: readonly string[],
  recentLimit: number = RECENT_RECEIPT_WINDOW,
  failureLimit: number = RECENT_FAILURE_WINDOW,
): string[] {
  if (all.length === 0) return [];
  // 带下标枚举一次，后面只对「保留下来的下标」挑行 —— 避免 `all[i] ?? ''` 那种
  // 永远走不到的兜底分支（覆盖率门禁会把它算成未覆盖分支）。
  const indexed = all.map((line, index) => ({ line, index }));
  const keep = new Set<number>();
  const recentStart = Math.max(0, indexed.length - Math.max(0, recentLimit));
  for (let i = recentStart; i < indexed.length; i += 1) keep.add(i);
  // 保留最近 failureLimit 条失败回执（按时间正序取尾部，天然无下标兜底分支）
  // ⚠️ 不能写 `slice(-count)`：count 为 0 时 `-0` 会被当成 `slice(0)` 全取。
  const limit = Math.max(0, failureLimit);
  if (limit > 0) {
    const failureIdx = indexed.filter((e) => isUnsuccessfulReceipt(e.line)).map((e) => e.index);
    for (const i of failureIdx.slice(-limit)) keep.add(i);
  }
  return indexed.filter((e) => keep.has(e.index)).map((e) => e.line);
}
