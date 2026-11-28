/**
 * 动作效果语义（ECO-01）：`status` 回答「调用成不成功」，`effect` 回答「真实世界有没有变化」。
 * 两者并列，互不替代——`COMPLETED + no-effect` 是夏 26/27 真实卡死的形态：
 * 每一步都成功，但游戏状态零进展。语义先例见本仓 `mods/terraria-bridge/ActionController.cs`
 * 「无世界变更可断言 → 如实 UNCERTAIN 而非假报 COMPLETED」。
 *
 * 独立成模块（不放 adapter.ts）：`planner.ts` 也要消费 `effect`，而 `adapter.ts` 依赖 `planner.ts`，
 * 类型放任一侧都会造成循环依赖（dependency-cruiser 会拦）。
 */
export type GameReceiptStatus = 'COMPLETED' | 'FAILED' | 'UNCERTAIN' | 'TIMEOUT' | 'ERROR';

export type GameActionEffect =
  /** 有可断言的产出（带数量的浇灌/收获/播种/购买…） */
  | 'verified-change'
  /** 动作本身是读操作，不产生状态变更，不该被判无效果 */
  | 'not-applicable'
  /** 世界本已满足（「没有需要浇水的作物」）：不是失败，也不该重复调用 */
  | 'already-satisfied'
  /** 做了但没有推进（界面开合、空区域清理）：该被提醒，且不清空失败记忆 */
  | 'no-effect'
  /** 无法从回执归纳；不猜，按旧行为处理 */
  | 'unknown';

/** 只读工具：调用成功也不产生世界变更，不该被判「无效果」 */
const READ_ONLY_TOOLS = new Set([
  'get_state', 'list_chests', 'map_info', 'gift_info', 'bundle_info', 'monster_goals',
  'perfection', 'get_guide', 'read_guide', 'recipe', 'wiki_search', 'wiki_page', 'game_catalog',
]);

/**
 * 界面开合：改变 UI 状态但不推进游戏世界（夏 27 书商摊 `close_menu` 10 次即此类）。
 * 只认「关掉界面后确实没有别的产出」这一种形态——`成功：已关闭。当前界面：无（可以自由行动）`。
 * 故意不覆盖 `interact`/`dialogue`：开箱子、进商店、推进对话常常是真实流程的必经一步，
 * 判成无效果会误挡目标完成与失败记忆清空（宁可 unknown，不可误判）。
 */
const UI_ONLY_RE = /(?:已关闭界面|界面已关闭|已关闭[。，,]?\s*当前界面)/;

/** 世界本已满足：不是失败，也不该重复调用 */
const ALREADY_SATISFIED_RES = [
  /没有需要浇水的作物/, /没有可收获的作物/, /没有可以清理的东西/, /没有可清理的/,
  // 2026-11-29 真机：无菜单可关时 BWF 回「成功：本来就没有界面」——世界本已满足，不是「做了没效果」
  /本来就没有界面/,
  /没有更多可开垦的地/, /没有未读信件/, /箱子里没有符合的东西/, /哪个箱子里都没有/,
  /没有可钓的/, /没有可以收取的/, /还剩\s*0\s*株/,
];

/** 有可断言产出：必须带数量，避免「已完成」这类无信息措辞被当成有效果 */
const VERIFIED_CHANGE_RES = [
  /浇了\s*\d+\s*株/, /收获\s*\d+\s*个/, /种下了\s*\d+\s*株/, /开垦了\s*\d+\s*格/,
  /x\s*\d+/, /×\s*\d+/, /\d+\s*个/, /\d+\s*株/, /\d+\s*格/,
];

/**
 * 从回执文本判定动作效果。纯函数、不读游戏状态、不猜：
 * 归纳不出的措辞一律 `unknown`，由下游按旧行为处理。
 * `status` 不是 `COMPLETED` 时没有「效果」可言，直接返回 `unknown`。
 * 传进来的 `text` 应是已 `humanizeBwfReceipt` 归一的可读文本（原始回执可能带 `\uXXXX` 转义）。
 */
export function classifyActionEffect(input: {
  status: GameReceiptStatus;
  tool: string;
  text: string;
}): GameActionEffect {
  const { status, tool, text } = input;
  if (status !== 'COMPLETED') return 'unknown';
  if (READ_ONLY_TOOLS.has(tool)) return 'not-applicable';
  const body = text.trim();
  if (body === '') return 'unknown';
  if (UI_ONLY_RE.test(body)) return 'no-effect';
  if (ALREADY_SATISFIED_RES.some((re) => re.test(body))) return 'already-satisfied';
  if (VERIFIED_CHANGE_RES.some((re) => re.test(body))) return 'verified-change';
  return 'unknown';
}
