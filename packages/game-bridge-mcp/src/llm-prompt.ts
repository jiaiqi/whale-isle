/**
 * LLM 全权决策模式的 Prompt 组装、JSON 解析与 BWF 参数归一化（T-M6-70 §4.2–§4.6）。
 *
 * 原则：
 *   - 生存风险（体力、距 02:00 剩余时间、生命、背包空位）以醒目段落提醒，绝不在代码里替模型改动作；
 *   - 失败记忆（归一化签名、连败次数、时钟停滞秒数）显式写入上下文并要求换做法；
 *   - 主人的 `/自然语言` 强制命令排在当日计划之前，只允许 execute / infeasible（带具体原因）；
 *   - 普通聊天消息作为主人建议注入，模型按人设输出 accept / modify / decline + reply。
 */
import {
  GameKnowledgeSourceTypeSchema,
  GameKnowledgeStatusSchema,
} from '@workbench/shared-protocol';
import { cleanItemName, inventoryTexts, type GameStateSnapshot } from './planner';
import { parsePlanUpdate, type DayPlanUpdate } from './day-plan';
import { shopHoursLine } from './today-schedule';
import { buildSameBlockerSection } from './same-blocker';
import { InsightVerdictSchema, type LlmInsightDraft } from './strategy-notebook';

/** 根据当前游戏局面拼出长期记忆检索查询（Generative Agents 相关性检索前置）。 */
export function buildPlannerMemoryQuery(
  state: GameStateSnapshot,
  extras: { objective?: string | null; goalHint?: string; lastFailSignature?: string | null; pendingSuggestion?: string | null } = {},
): string {
  const parts = [
    state.location !== '未知' ? state.location : '',
    `${state.season}${state.day}日 ${state.season}季`,
    state.birthday ? `生日 ${state.birthday}` : '',
    state.festival ? `节日 ${state.festival}` : '',
    extras.objective ?? '',
    extras.goalHint ?? '',
    extras.pendingSuggestion ?? '',
    extras.lastFailSignature ? extras.lastFailSignature.replace(/\|/g, ' ') : '',
  ].map((s) => s.trim()).filter((s) => s !== '');
  return parts.join(' ').slice(0, 200);
}

/** 容错拉取长期记忆与知识库上下文（任一外部读取异常均静默回退为空串，不阻断自主决策）。 */
export function resolvePlannerContexts(
  state: GameStateSnapshot,
  deps: {
    memoryContextProvider?: ((query: string) => string) | undefined;
    knowledgeContextProvider?: ((state: GameStateSnapshot) => string) | undefined;
  },
  extras: { objective?: string | null; goalHint?: string; lastFailSignature?: string | null; pendingSuggestion?: string | null } = {},
): { longTermMemoryText: string; verifiedKnowledgeText: string } {
  let longTermMemoryText = '';
  let verifiedKnowledgeText = '';
  if (deps.memoryContextProvider !== undefined) {
    try {
      const query = buildPlannerMemoryQuery(state, extras);
      if (query !== '') longTermMemoryText = deps.memoryContextProvider(query).trim();
    } catch {
      longTermMemoryText = '';
    }
  }
  if (deps.knowledgeContextProvider !== undefined) {
    try {
      verifiedKnowledgeText = deps.knowledgeContextProvider(state).trim();
    } catch {
      verifiedKnowledgeText = '';
    }
  }
  return { longTermMemoryText, verifiedKnowledgeText };
}

/** BWF 工具白名单（越权工具名一律拒绝——运行期安全锁） */
export const LLM_TOOL_WHITELIST = new Set([
  'get_state', 'get_guide', 'move_to', 'travel_to', 'use_tool', 'interact', 'place_item',
  'till_area', 'plant_seeds', 'water_crops', 'harvest_crops', 'clear_area', 'forage',
  'ship_items', 'store_items', 'list_chests', 'map_info', 'take_items', 'trash_item',
  'eat', 'use_item', 'open_shop', 'buy', 'sell', 'craft', 'dialogue', 'menu_click',
  'close_menu', 'read_mail', 'tidy_backpack', 'choose_profession', 'skip_event', 'leave_festival',
  'set_name', 'fish', 'care_animals', 'gift_info', 'give_gift', 'donate_museum', 'bundle_info',
  'donate_bundles', 'cook', 'check_crab_pots', 'fight', 'explore_mine', 'use_bomb',
  'upgrade_tool', 'crack_geodes', 'quest_board', 'special_orders', 'special_order_dropbox',
  'prize_machine', 'emote', 'perfection', 'pan', 'monster_goals', 'mastery',
  'mermaid_show', 'feed_parrot', 'collect_walnuts', 'repair_boat', 'joja', 'field_office',
  'grandpa', 'buy_animal', 'build', 'upgrade_house', 'sleep', 'wait', 'say', 'set_mode',
  'reserve_items', 'wait_chat', 'follow', 'propose', 'update_notes', 'cancel_action', 'play_for',
  'festival',
]);

/** 只收单数 item 的 BWF 工具（schema required: item）；LLM 偶尔发 items 数组/对象 */
const SINGLE_ITEM_TOOLS = new Set(['ship_items', 'trash_item', 'place_item', 'eat', 'buy', 'sell', 'give_gift']);

function firstItemName(value: unknown): unknown {
  if (Array.isArray(value)) {
    const first = value.find((item) => typeof item === 'string' || typeof item === 'number') ?? value[0];
    return firstItemName(first);
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    for (const key of ['name', 'itemName', 'item', 'id']) {
      if (typeof record[key] === 'string') return record[key];
    }
    const keys = Object.keys(record);
    if (keys.length > 0) return keys[0] ?? value;
    return undefined;
  }
  return normalizeToolArg(value);
}

/** 把 LLM 常见的「数组/对象包一层」参数压成 BWF 期望的标量 */
export function normalizeToolArg(value: unknown): unknown {
  if (Array.isArray(value)) {
    const first = value.find((item) => typeof item === 'string' || typeof item === 'number') ?? value[0];
    return normalizeToolArg(first);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\[.*\]$/.test(trimmed)) {
      try {
        return normalizeToolArg(JSON.parse(trimmed) as unknown);
      } catch {
        return value;
      }
    }
    return value;
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    for (const key of ['name', 'itemName', 'item', 'id']) {
      if (typeof record[key] === 'string') return record[key];
    }
  }
  return value;
}

export function normalizeToolArgs(args: Record<string, unknown>, tool = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) out[key] = normalizeToolArg(value);
  if (SINGLE_ITEM_TOOLS.has(tool) && out['item'] === undefined) {
    const source = args['items'] ?? args['itemName'] ?? args['name'];
    if (source !== undefined) {
      const name = firstItemName(source);
      if (name !== undefined) out['item'] = name;
      delete out['items'];
      delete out['itemName'];
      delete out['name'];
    }
  }
  if (tool === 'take_items' || tool === 'store_items') {
    const source = args['items'] ?? args['item'];
    if (Array.isArray(source)) {
      out['items'] = source.map((value) => String(firstItemName(value))).filter((value) => value !== '').join(',');
      delete out['item'];
    } else if (typeof source === 'object' && source !== null) {
      out['items'] = Object.keys(source).join(',');
      delete out['item'];
    } else if (source !== undefined && out['items'] === undefined) {
      out['items'] = normalizeToolArg(source);
      delete out['item'];
    }
  }
  if (tool === 'plant_seeds' && out['seed'] === undefined) {    const source = args['seeds'] ?? args['item'];
    if (source !== undefined) {
      out['seed'] = firstItemName(source);
      delete out['seeds'];
      delete out['item'];
    }
  }
  if (tool === 'craft' && out['recipe'] === undefined) {
    const source = args['recipeName'] ?? args['item'] ?? args['name'];
    if (source !== undefined) {
      out['recipe'] = firstItemName(source);
      delete out['recipeName'];
      delete out['item'];
      delete out['name'];
    }
  }
  if (tool === 'travel_to' && out['location'] === undefined) {
    const source = args['target'] ?? args['destination'] ?? args['to'] ?? args['place'] ?? args['map'] ?? args['name'];
    if (source !== undefined) {
      out['location'] = firstItemName(source);
      delete out['target'];
      delete out['destination'];
      delete out['to'];
      delete out['place'];
      delete out['map'];
      delete out['name'];
    }
  }
  if (tool === 'explore_mine') {
    // 真机 2026-11-28 秋8：体力 12 + 背包剩 1 格时连续两次调 explore_mine({"levels":0})，
    // 0 层等于什么都不做，两次都失败。levels 有下限 1；非法/缺失时不塞默认值（交给回执说明）。
    const rawLevels = out['levels'];
    if (typeof rawLevels === 'number' && Number.isFinite(rawLevels)) {
      out['levels'] = Math.max(1, Math.min(30, Math.round(rawLevels)));
    }
    if (out['start_level'] !== undefined && typeof out['start_level'] === 'number' && Number.isFinite(out['start_level'])) {
      // 真机 2026-11-28 秋24 16:10：传 start_level=29，BWF 回执「电梯只能到 5 的倍数层…
      // 离你想去的最近的是 start_level=25」——白跑 10 分钟。电梯层是 5 的倍数这条
      // 是游戏硬约束（回执原文），往下取整即可（往上可能还没解锁）。
      const raw = Math.max(1, Math.min(120, Math.round(out['start_level'])));
      out['start_level'] = Math.max(5, Math.floor(raw / 5) * 5);
    }
  }
  if (tool === 'clear_area') {
    if (out['radius'] === undefined && out['r'] !== undefined) {
      out['radius'] = out['r'];
      delete out['r'];
    }    if (out['radius'] === undefined && out['count'] !== undefined) {
      const rawCount = out['count'];
      if (typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount > 0) {
        out['radius'] = Math.min(6, Math.max(2, Math.round(Math.sqrt(rawCount))));
      }
    }
    delete out['count'];
    const hasBox = out['x1'] !== undefined && out['y1'] !== undefined && out['x2'] !== undefined && out['y2'] !== undefined;
    if (out['radius'] !== undefined || hasBox || out['all'] !== undefined) {
      delete out['x'];
      delete out['y'];
    } else if (typeof out['x'] === 'number' && typeof out['y'] === 'number') {
      const cx = Math.round(out['x']);
      const cy = Math.round(out['y']);
      out['x1'] = cx - 2;
      out['y1'] = cy - 2;
      out['x2'] = cx + 2;
      out['y2'] = cy + 2;
      delete out['x'];
      delete out['y'];
    }
  }
  if (tool === 'till_area' && out['count'] !== undefined) {
    delete out['x'];
    delete out['y'];
  }
  if (tool === 'open_shop' && out['shop_id'] === undefined) {
    const source = args['shop'] ?? args['id'] ?? args['name'];
    if (source !== undefined) {
      out['shop_id'] = firstItemName(source);
      delete out['shop'];
      delete out['id'];
      delete out['name'];
    }
  }
  if (tool === 'fish' && out['casts'] === undefined) {
    const rawCasts = args['count'] ?? args['times'];
    if (typeof rawCasts === 'number' && Number.isFinite(rawCasts)) {
      out['casts'] = Math.max(1, Math.min(20, Math.round(rawCasts)));
      delete out['count'];
      delete out['times'];
    }
  }
  if (tool === 'sleep' && out['force'] === undefined) {
    const rawForce = args['confirm'] ?? args['early'] ?? args['now'];
    if (typeof rawForce === 'boolean') {
      out['force'] = rawForce;
      delete out['confirm'];
      delete out['early'];
      delete out['now'];
    }
  }
  if (tool === 'festival' && out['action'] === undefined) {
    const src = args['step'] ?? args['cmd'] ?? args['mode'];
    if (src !== undefined) {
      out['action'] = firstItemName(src);
      delete out['step'];
      delete out['cmd'];
      delete out['mode'];
    }
  }
  if (tool === 'choose_profession' && out['side'] === undefined) {
    const src = args['choice'] ?? args['option'] ?? args['direction'];
    if (src !== undefined) {
      const s = String(firstItemName(src)).trim().toLowerCase();
      out['side'] = /right|右/.test(s) ? 'right' : /left|左/.test(s) ? 'left' : s;
      delete out['choice'];
      delete out['option'];
      delete out['direction'];
    }
  }
  if (tool === 'set_name' && out['name'] === undefined) {
    const src = args['petName'] ?? args['value'] ?? args['text'];
    if (src !== undefined) {
      out['name'] = firstItemName(src);
      delete out['petName'];
      delete out['value'];
      delete out['text'];
    }
  }
  if (tool === 'upgrade_tool' && out['tool'] === undefined) {
    const src = args['item'] ?? args['name'];
    if (src !== undefined) {
      out['tool'] = firstItemName(src);
      delete out['item'];
      delete out['name'];
    }
  }
  if (tool === 'give_gift' && out['item'] === undefined && args['gift'] !== undefined) {
    out['item'] = firstItemName(args['gift']);
    delete out['gift'];
  }
  if (tool === 'special_order_dropbox') {
    // 真机 2026-11-28 秋25 15:00：模型传 special_order_dropbox({"item":"虫肉"})，
    // 回执「不认识参数 item…这个工具的参数有：order」白丢一轮。该工具的 order 是
    // 「订单名的一部分」，不是物品名；要交什么货由订单本身决定。所以把物品名的
    // 直觉参数直接丢掉，让工具按「第一个背包里有东西能交的订单」自己挑。
    if (out['order'] === undefined) {
      const src = args['order'] ?? args['orderName'] ?? args['name'];
      if (src !== undefined) out['order'] = firstItemName(src);
    }
    delete out['orderName'];
    delete out['item'];
    delete out['items'];
    delete out['itemName'];
    delete out['count'];
  }
  // 真机 2026-11-28 秋11 与冬2 10:40：dialogue({"npc":"皮埃尔"}) 被回执判「不认识参数 npc」。
  // dialogue 只吃 choice；想和村民说话要用 interact。原注释写「由 planner 的路由层决定是否换工具」，
  // 但实际上**没有任何路由层**做这件事（planner 只查白名单，dialogue 本身在白名单里）——
  // 于是一直原样发出去、一直被拒。这里直接把工具改成 interact，参数保留 npc。
  const wantTalk = tool === 'dialogue' && out['npc'] !== undefined;
  if (wantTalk) {
    out['npc'] = normalizeToolArg(out['npc']);
    delete out['choice'];
  }
  if (tool === 'store_items' || tool === 'take_items') {
    const containerCoords = typeof args['container'] === 'string'
      ? /\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/.exec(args['container'])
      : null;
    if (out['x'] === undefined) {
      // 真机 2026-11-28 秋11：模型传了 from_x/from_y（工具真实参数只有 items/count/x/y），
      // 回执「不认识参数 from_x、from_y，所以什么都没做」白丢一轮。这类「从某处取」的
      // 直觉命名同义收敛到 x/y，别再让它空跑。
      const nextX = args['chest_x'] ?? args['cx'] ?? args['box_x'] ?? args['from_x'] ?? args['src_x']
        ?? (containerCoords?.[1] !== undefined ? Number(containerCoords[1]) : undefined);
      if (nextX !== undefined) out['x'] = nextX;
    }
    if (out['y'] === undefined) {
      const nextY = args['chest_y'] ?? args['cy'] ?? args['box_y'] ?? args['from_y'] ?? args['src_y']
        ?? (containerCoords?.[2] !== undefined ? Number(containerCoords[2]) : undefined);
      if (nextY !== undefined) out['y'] = nextY;
    }
    delete out['chest_x'];
    delete out['chest_y'];
    delete out['cx'];
    delete out['cy'];
    delete out['box_x'];
    delete out['box_y'];
    delete out['from_x'];
    delete out['from_y'];
    delete out['src_x'];
    delete out['src_y'];
    delete out['from_chest'];
    delete out['chest'];
    delete out['container'];
    delete out['location'];
    delete out['map'];
    if (tool === 'store_items') {
      delete out['count'];
      delete out['amount'];
    } else {
      delete out['source'];
      delete out['from'];
    }
  }
  return out;
}

/** 从 LLM 输出中宽松提取首个 JSON 对象（容忍 markdown 围栏/前后缀文本与 <think> 块） */
export function extractJsonObject(content: string): Record<string, unknown> | null {
  const stripped = content.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const source = stripped.includes('{') ? stripped : content;
  const start = source.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 0) {
        try {
          const obj = JSON.parse(source.slice(start, i + 1)) as unknown;
          return typeof obj === 'object' && obj !== null && !Array.isArray(obj) ? (obj as Record<string, unknown>) : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export type SuggestionStance = 'accept' | 'modify' | 'decline';
export type CommandStance = 'execute' | 'infeasible';
export type ChatStanceValue = SuggestionStance | CommandStance;

export interface ParsedAutonomousDecision {
  tool?: string;
  args: Record<string, unknown>;
  intent: string;
  objectiveDone?: boolean;
  commandDone?: boolean;
  planUpdate?: DayPlanUpdate;
  insight?: LlmInsightDraft;
  usedInsight?: string;
  stance?: string;
  reply?: string;
  reason?: string;
  alternative?: string;
}

function parseStringListField(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((item) => item.trim());
  return list;
}

function parseInsightField(raw: unknown): LlmInsightDraft | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const claim = typeof rec['claim'] === 'string' ? rec['claim'].trim() : '';
  const why = typeof rec['why'] === 'string' ? rec['why'].trim() : '';
  const verdict = InsightVerdictSchema.safeParse(typeof rec['verdict'] === 'string' ? rec['verdict'].trim().toLowerCase() : '');
  if (claim === '' || why === '' || !verdict.success) return undefined;
  const source = typeof rec['source'] === 'string' && rec['source'].trim() !== '' ? rec['source'].trim() : '游戏攻略分析';
  const when = typeof rec['when'] === 'string' && rec['when'].trim() !== '' ? rec['when'].trim() : undefined;
  const evidence = typeof rec['evidence'] === 'string' && rec['evidence'].trim() !== '' ? rec['evidence'].trim() : undefined;
  const sourceType = typeof rec['sourceType'] === 'string'
    ? GameKnowledgeSourceTypeSchema.safeParse(rec['sourceType'].trim().toLowerCase())
    : null;
  const status = typeof rec['status'] === 'string'
    ? GameKnowledgeStatusSchema.safeParse(rec['status'].trim().toLowerCase())
    : null;
  const gameVersion = typeof rec['gameVersion'] === 'string' && rec['gameVersion'].trim() !== '' ? rec['gameVersion'].trim() : undefined;
  const modContext = parseStringListField(rec['modContext']);
  const confidence = typeof rec['confidence'] === 'number' && Number.isFinite(rec['confidence']) && rec['confidence'] >= 0 && rec['confidence'] <= 1
    ? rec['confidence']
    : undefined;
  const applicability = parseStringListField(rec['applicability']);
  const knownLimitations = parseStringListField(rec['knownLimitations']);
  const contradictoryEvidence = parseStringListField(rec['contradictoryEvidence']);
  return {
    source,
    claim,
    ...(when === undefined ? {} : { when }),
    verdict: verdict.data,
    why,
    ...(evidence === undefined ? {} : { evidence }),
    ...(sourceType?.success ? { sourceType: sourceType.data } : {}),
    ...(status?.success ? { status: status.data } : {}),
    ...(gameVersion === undefined ? {} : { gameVersion }),
    ...(modContext === undefined ? {} : { modContext }),
    ...(confidence === undefined ? {} : { confidence }),
    ...(applicability === undefined ? {} : { applicability }),
    ...(knownLimitations === undefined ? {} : { knownLimitations }),
    ...(contradictoryEvidence === undefined ? {} : { contradictoryEvidence }),
  };
}

/** 保持向后兼容的决策提取函数（要求非空 tool） */
export function extractDecisionJson(
  content: string,
): { tool: string; args: Record<string, unknown>; intent: string; objectiveDone?: boolean } | null {
  const obj = extractJsonObject(content);
  if (obj === null) return null;
  if (typeof obj['tool'] !== 'string' || obj['tool'].trim().length === 0) return null;
  const tool = obj['tool'].trim();
  const rawArgs = typeof obj['args'] === 'object' && obj['args'] !== null && !Array.isArray(obj['args'])
    ? (obj['args'] as Record<string, unknown>)
    : {};
  return {
    tool,
    args: normalizeToolArgs(rawArgs, tool),
    intent: typeof obj['intent'] === 'string' && obj['intent'].trim() !== '' ? obj['intent'].trim() : '小鲸的下一步',
    ...(obj['objectiveDone'] === true ? { objectiveDone: true } : {}),
  };
}

/** 解析 T-M6-70 全权决策输出（兼容仅输出 infeasible 无 tool 的强制命令答复） */
export function parseAutonomousDecision(content: string): ParsedAutonomousDecision | null {
  const obj = extractJsonObject(content);
  if (obj === null) return null;
  const tool = typeof obj['tool'] === 'string' && obj['tool'].trim() !== '' ? obj['tool'].trim() : undefined;
  const stance = typeof obj['stance'] === 'string' && obj['stance'].trim() !== '' ? obj['stance'].trim().toLowerCase() : undefined;
  if (tool === undefined && stance === undefined) return null;
  const rawArgs = typeof obj['args'] === 'object' && obj['args'] !== null && !Array.isArray(obj['args'])
    ? (obj['args'] as Record<string, unknown>)
    : {};
  const planUpdate = obj['planUpdate'] !== undefined ? parsePlanUpdate(obj['planUpdate']) : null;
  const reply = typeof obj['reply'] === 'string' && obj['reply'].trim() !== '' ? obj['reply'].trim() : undefined;
  const reason = typeof obj['reason'] === 'string' && obj['reason'].trim() !== '' ? obj['reason'].trim() : undefined;
  const alternative = typeof obj['alternative'] === 'string' && obj['alternative'].trim() !== ''
    ? obj['alternative'].trim()
    : undefined;
  const insight = obj['insight'] !== undefined ? parseInsightField(obj['insight']) : undefined;
  const usedInsight = typeof obj['usedInsight'] === 'string' && obj['usedInsight'].trim() !== ''
    ? obj['usedInsight'].trim()
    : undefined;
  // 真机 2026-11-28 秋11 与冬2 10:40：dialogue({"npc":"皮埃尔"}) 被回执判「不认识参数 npc」，
  // 而 dialogue 只吃 choice——想找村民说话，真正的工具是 interact（它会自己走过去开口）。
  // 原注释说「由 planner 路由层决定是否换工具」，但**根本没有这一层**，所以一直被拒。
  // 这里在解析出口统一换工具，避免每处调用各写一遍。
  //
  // ⚠️ 换工具时必须同时**净化参数**：真机 2026-11-28 冬3 14:50 出现反向缺陷——
  // 模型发了 dialogue({"npc":"莱纳斯","choice":0})，换工具后 args 原样带过去，
  // interact 收到 choice 又报「interact 不认识参数 choice」。interact 只吃 x/y/npc/item。
  const resolvedTool = tool === 'dialogue' && rawArgs['npc'] !== undefined ? 'interact' : tool;
  const resolvedArgs = resolvedTool === undefined
    ? rawArgs
    : resolvedTool === 'interact' && tool === 'dialogue'
      ? Object.fromEntries(Object.entries(rawArgs).filter(([k]) => !['choice', 'option', 'index'].includes(k)))
      : rawArgs;
  return {
    ...(resolvedTool === undefined ? {} : { tool: resolvedTool }),
    args: resolvedTool === undefined ? rawArgs : normalizeToolArgs(resolvedArgs, resolvedTool),
    intent: typeof obj['intent'] === 'string' && obj['intent'].trim() !== '' ? obj['intent'].trim() : (reply ?? '小鲸的下一步'),
    ...(obj['objectiveDone'] === true ? { objectiveDone: true } : {}),
    ...(obj['commandDone'] === true ? { commandDone: true } : {}),
    ...(planUpdate === null ? {} : { planUpdate }),
    ...(insight === undefined ? {} : { insight }),
    ...(usedInsight === undefined ? {} : { usedInsight }),
    ...(stance === undefined ? {} : { stance }),
    ...(reply === undefined ? {} : { reply }),
    ...(reason === undefined ? {} : { reason }),
    ...(alternative === undefined ? {} : { alternative }),
  };
}

/** 保持导出的纯辅助函数（供外部/单测复用） */
export function festivalWindowOf(raw: string): { start: number; end: number } | null {
  const m = /今天是[^：]+：建议参加[^\n]*?(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2}) 之间用 festival enter/.exec(raw);
  if (m?.[1] === undefined || m[2] === undefined || m[3] === undefined || m[4] === undefined) return null;
  const start = Number(m[1]) * 60 + Number(m[2]);
  const end = Number(m[3]) * 60 + Number(m[4]);
  return end > start ? { start, end } : null;
}

export function pickPrematureReservedEdible(raw: string, bundleSnapshot: string): string | null {
  let fallback: string | null = null;
  for (const text of inventoryTexts(raw)) {
    const tag = /【留着：[^】]*[“"]([^”"]+)[”"][^】]*】/.exec(text);
    if (tag?.[1] === undefined) continue;
    if (bundleSnapshot.includes(tag[1])) continue;
    const name = cleanItemName(text);
    if (name === '') continue;
    if (/\[可食用/.test(text)) return name;
    if (fallback === null) fallback = name;
  }
  return fallback;
}

/** 按状态线索挑攻略片段（T-M6-72 前沿用现有节选逻辑，≤1200 字） */
export function pickGuideContext(state: GameStateSnapshot, guides: Record<string, string> | undefined): string {
  if (!guides) return '';
  const keyHints: Array<[RegExp, string]> = [
    [/钓鱼|fish/i, '钓鱼'],
    [/矿|Mines|mine/i, '采矿'],
    [/节日|Festival/i, '节日'],
    [/婚礼|Marriage|好感/i, '结婚'],
    [/沙漠|Skull/i, '沙漠'],
    [/姜岛|Ginger/i, '姜岛'],
  ];
  for (const [re, topic] of keyHints) {
    const text = guides[topic];
    if (re.test(state.raw) && text !== undefined && text !== '') {
      return `\n## 攻略参考（${topic} 专题节选，仅供参考，是否采纳由你结合当前局面判断）\n${text.slice(0, 1200)}\n`;
    }
  }
  return '';
}

/** 失败原因模板归一化（与 soak-real stuck-detector 口径一致） */
export function normalizeFailureSignature(tool: string, summary: string, location: string): string {
  const cleanSummary = summary
    .replace(/^(?:FAILED|ERROR|TIMEOUT|UNCERTAIN)\s+[^\s:：]+\s*[:：]\s*/i, '')
    .replace(/<think>[\s\S]*?<\/think>/g, ' ')
    .replace(/[（(]\s*-?\d+\s*,\s*-?\d+\s*[）)]/g, '(坐标)')
    .replace(/[“"「『][^”"」』\n]{1,24}[”"」』]/g, '〈物品〉')
    .replace(/金星|银星|铱星/g, '')
    .replace(/\d+/g, '#')
    .replace(/[，。；、,;.!！?？]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const cleanLoc = location.replace(/[（(].*$/, '').trim() || '未知';
  return `${tool}|${cleanSummary || '未知原因'}|${cleanLoc}`;
}

/** 距凌晨 02:00 强制昏倒剩余的游戏分钟数（00:00–05:59 按深夜算，06:00–23:59 按当日算） */
export function minutesUntil2am(clockMinutes: number): number {
  if (clockMinutes < 6 * 60) return Math.max(0, 2 * 60 - clockMinutes);
  return Math.max(0, 26 * 60 - clockMinutes);
}

/** 醒目生存提醒段（§4.6 #4：只提醒风险，绝不强制替模型改动作） */
export function buildSurvivalReminder(state: GameStateSnapshot, effectiveFreeSlots: number): string {
  const staminaPct = state.staminaMax > 0 ? Math.round((state.stamina / state.staminaMax) * 100) : 100;
  const healthPct = state.healthMax > 0 ? Math.round((state.health / state.healthMax) * 100) : 100;
  const remainMin = minutesUntil2am(state.clockMinutes);
  const hours = Math.floor(remainMin / 60);
  const mins = remainMin % 60;
  const warnings: string[] = [];
  if (staminaPct <= 15) warnings.push(`⚠️ 体力仅剩 ${staminaPct}%（继续耗体可能累晕扣钱并次日体力减半）`);
  if (remainMin <= 180) warnings.push(`⚠️ 距 02:00 强制昏倒只剩 ${remainMin} 分钟（可提前回 FarmHouse 睡觉，或自行承担风险）`);
  // 夏28 真机反例：生命 47/120（39%）时旧阈值 30% 不触发任何提醒，随后在 Farm↔Mine 间往返 5 次、
  // 白耗约 4 小时游戏时间。只在数值事实层提前点名风险，不指定玩法。
  if (healthPct <= 30) warnings.push(`⚠️ 生命值危险（${healthPct}%），小心被击倒丢物品`);
  else if (healthPct <= 50) warnings.push(`⚠️ 生命过半偏低（${state.health}/${state.healthMax}，${healthPct}%）：进矿洞或战斗前先备好回血食物，或先恢复再冒险`);
  if (effectiveFreeSlots <= 0) warnings.push('⚠️ 背包空位为 0（钓鱼/采集/满包合成可能失败或掉落，建议先整理、出货、捐赠或腾格）');
  // 2026-11-28 秋1 真机：背包只剩 1 格仍下矿，explore_mine 敲 0 块就因背包满停下（白费一次下矿）；
  // 下矿/长时间采集会持续捡入矿石与怪物掉落，1~2 格几乎必然中途卡住。只在数值层提前点名，不阻止动作。
  else if (effectiveFreeSlots <= 2) warnings.push(`⚠️ 背包仅剩 ${effectiveFreeSlots} 个空位：下矿或长时间采集会陆续拾取矿石/宝物/怪物掉落，很可能中途卡住；建议先出货、存箱或 tidy_backpack 腾出更多空位`);
  // 2026-11-28 秋8 真机：体力 12/270（4%）+ 背包剩 1 格时连续两次调 explore_mine({"levels":0})，
  // 两次都失败（0 层 0 石头）。体力极低时下矿在第一块石头前就会停下，属可预估的必然失败。
  if (staminaPct <= 10 && effectiveFreeSlots <= 2) {
    warnings.push(`⚠️ 体力 ${state.stamina}/${state.staminaMax} 且背包仅剩 ${effectiveFreeSlots} 格：这种组合下矿/长采集几乎必然在原地停住，先吃饱/腾格再做`);
  }

  return [
    '## 生存与资源提醒（仅作风险提示，具体行动完全由你自主决定）',
    `- 体力：${state.stamina}/${state.staminaMax}（${staminaPct}%） | 生命：${state.health}/${state.healthMax}（${healthPct}%）`,
    `- 距 02:00 昏倒剩余游戏时间：${hours}小时${mins}分（共 ${remainMin} 分钟） | 背包空位：${effectiveFreeSlots} 格`,
    ...(warnings.length > 0 ? warnings : []),
  ].join('\n');
}

export interface FailureMemoryContext {
  lastSignature: string | null;
  streak: number;
  lastSummary: string;
  clockStallSec: number;
}

/**
 * 汇总“调用成功但真实状态零进展”的重复事实（V2-P4-01，2026-11-28 真机）：
 * 夏27 日在书商摊同一坐标连续 interact→dialogue→close_menu 11 次，界面开合不消耗游戏时间，
 * 卡死哨兵看不到时钟停滞；夏26 日则在空区域重复 clear_area。
 * 只陈述重复次数与原文，保留 COMPLETED 状态，不替模型选择玩法。
 */
const NO_PROGRESS_PATTERNS: ReadonlyArray<{ kind: string; re: RegExp }> = [
  { kind: '空区域清理', re: /^COMPLETED\s+[^\s:：]+\s*[:：]\s*成功：区域内没有可以清理的东西(?:$|\n)/ },
  { kind: '反复开合同一交互界面', re: /^COMPLETED\s+(?:interact|dialogue|close_menu|open_shop)\s*[:：]\s*(?:成功：交互后打开了界面|成功：已关闭|成功：对话已推进)/ },
];

export function buildRepeatedNoProgressSection(recentReceipts: readonly string[]): string {
  const window = recentReceipts.slice(-8);
  const hits: Array<{ kind: string; count: number; line: string }> = [];
  for (const pattern of NO_PROGRESS_PATTERNS) {
    const matched = window.filter((receipt) => pattern.re.test(receipt));
    if (matched.length < 3) continue;
    const last = matched[matched.length - 1] ?? '';
    hits.push({ kind: pattern.kind, count: matched.length, line: (last.split('\n')[0] ?? last).slice(0, 160) });
  }
  const emptyCounts = new Map<string, number>();
  for (const receipt of window) {
    if (!/^COMPLETED\s+[^\s:：]+\s*[:：]\s*成功：区域内没有可以清理的东西(?:$|\n)/.test(receipt)) continue;
    const line = receipt.split('\n')[0] ?? receipt;
    emptyCounts.set(line, (emptyCounts.get(line) ?? 0) + 1);
  }
  for (const [line, count] of emptyCounts) {
    if (count >= 2 && !hits.some((h) => h.kind === '空区域清理')) {
      hits.push({ kind: '空区域清理', count, line: line.slice(0, 160) });
    }
  }
  // 真机 2026-11-28 秋11：农场上 till_area(62,18..66,20) 回执说
  // 「区域内没有可以开垦的空地：15 格有杂草、石头、树枝或长草（先 clear_area）」，
  // 模型照着调了 3 次 clear_area + 1 次 radius=6，全部回「区域内没有可以清理的东西」——
  // 两条回执互相矛盾，模型就在两者之间来回撞。这里把矛盾原样点出来。
  //
  // 真机 2026-11-28 冬1 06:00：更直接的形态是**同一份回执里就自相矛盾**——
  // till_area 内部的自动清理已经跑过并回「区域内没有可以清理的东西」，同一句后半段
  // 又说「15 格有杂草、石头、树枝或长草（先 clear_area）」。这种情况不需要另一次
  // clear_area 调用也成立，原来的双回执判据抓不到，模型又多撞了一轮。
  const tillBlockedByDebris = window.some((r) =>
    /^(?:COMPLETED|FAILED)\s+till_area\s*[:：][\s\S]*没有可以开垦的空地[\s\S]*clear_area/.test(r));
  const clearFoundNothing = window.some((r) =>
    /^COMPLETED\s+clear_area\s*[:：]\s*成功：区域内没有可以清理的东西/.test(r));
  const selfContradictoryTill = window.some((r) =>
    /^FAILED\s+till_area\s*[:：]/.test(r)
    && /区域内没有可以清理的东西/.test(r)
    && /没有可以开垦的空地/.test(r));
  if ((tillBlockedByDebris && clearFoundNothing) || selfContradictoryTill) {
    hits.push({
      kind: '开垦与清理回执矛盾',
      count: 1,
      line: 'till_area 回执自己写着「先清理了区域里的杂物：区域内没有可以清理的东西」，却又说「N 格有杂草/石头/树枝或长草（先 clear_area）」，'
        + '而单独调 clear_area 也一律回「区域内没有可以清理的东西」——说明挡住开垦的不是可清理杂物（多半是走不到、或那块地本来就不是可耕地）。'
        + '再在这两个工具之间换坐标/换半径都不会变；要么换一块已开垦的地，要么先确认这块地到底能不能走到。',
    });
  }
  // 2026-11-28 秋9 真机：书摊 interact(109,26) → 进商店 → close_menu → 又 interact(109,26)。
  // 同一坐标重复打开同类界面属于无进展重复；按「工具 + 坐标」聚合（≥2 次即提示）。
  const sameSpot = new Map<string, { count: number; last: string }>();
  for (const receipt of window) {
    const m = /^COMPLETED\s+(interact|dialogue)\s*[:：]\s*成功：(.*)$/s.exec(receipt);
    if (m?.[1] === undefined) continue;
    const detail = m[2] ?? '';
    if (!/打开了界面|对话已推进/.test(detail)) continue;
    // 回执里没写坐标时退化为按「界面名」聚合（书摊/Billboard/MineElevatorMenu 等）
    const menu = /菜单：([A-Za-z]+)|对话框：([^，。\n]{1,12})/.exec(detail);
    const key = m[1] === 'interact'
      ? `interact|${(menu?.[1] ?? menu?.[2] ?? detail.slice(0, 12)).trim()}`
      : '';
    if (key === '') continue;
    const prev = sameSpot.get(key);
    sameSpot.set(key, { count: (prev?.count ?? 0) + 1, last: receipt.split('\n')[0] ?? receipt });
  }
  for (const [key, info] of sameSpot) {
    if (info.count < 2) continue;
    const target = key.split('|')[1] ?? key;
    if (!hits.some((h) => h.kind === '重复打开同一界面')) {
      hits.push({ kind: '重复打开同一界面', count: info.count, line: `${target}：${info.last.slice(0, 120)}` });
    }
  }
  if (hits.length === 0) return '';
  // 空清理单独给一条更具体的事实（真机 2026-11-28 秋15 10:30/10:50：clear_area({radius:8,include_trees:true})
  // 连回 3 次「区域内没有可以清理的东西」，但当时它是想清 (6,10) 的远古斑点——那是要用锄头挖的点，
  // 不是杂物。泛泛说「空区域清理出现 N 次」不足以让它停下，必须点明「这类点 clear_area 清不出来」）。
  const clearOnly = hits.filter((h) => h.kind === '空区域清理');
  if (clearOnly.length > 0) {
    const n = clearOnly[0]?.count ?? 0;
    return '\n\n## 重复无进展动作（真实回执，仍保留 COMPLETED 状态）\n'
      + hits.filter((h) => h.kind !== '空区域清理').map((h) => `- 最近8条回执中「${h.kind}」出现${h.count}次，最近一条：${h.line}`).join('\n')
      + (hits.length > clearOnly.length ? '\n' : '')
      + `- 最近8条回执中「clear_area」连续 ${n} 次回「区域内没有可以清理的东西」（最近一条：${clearOnly[0]?.line ?? ''}）\n`
      + '  这说明该半径内**确实没有可清理的杂物**：换半径、加 include_trees、换相邻坐标结果都一样。'
      + '如果本来想挖的是「扭动的蚯蚓/远古斑点」（远古斑点/种子点），那是用锄头挖的点，clear_area 永远清不出来；'
      + '如果确实需要清杂物，先看状态里的【农场】段是不是真的写着有杂草/石头/树枝。\n'
      + '这些调用虽然返回成功，但界面开合/空区域清理本身不推进游戏时间，也不增加任何资源或状态。'
      + '若没有真的前进，换一件能改变时间或资源的事，不要仅改写意图重做同一步。';
  }
  return '\n\n## 重复无进展动作（真实回执，仍保留 COMPLETED 状态）\n'
    + hits.map((h) => `- 最近8条回执中「${h.kind}」出现${h.count}次，最近一条：${h.line}`).join('\n')
    + '\n这些调用虽然返回成功，但界面开合/空区域清理本身不推进游戏时间，也不增加任何资源或状态。请对照当前游戏时间、背包与目标核对是否真的前进了；若没有，换一件能改变时间或资源的事，不要仅改写意图重做同一步。';
}

/**
 * 重复失败动作（V2-P4-01，2026-11-28 夏27 真机）：
 * upgrade_tool 连续 3 次因「钱差 1554g / 缺 4 个铜锭」失败，熔炉「还在加工」也被连续重探；
 * 失败记忆只保留最后一条签名与次数，未把「同一前置条件仍然不满足」的重复原文摊开给模型。
 * 只陈述次数与最近原文，不改状态、不替模型决定玩法。
 */
export function buildRepeatedFailureSection(recentReceipts: readonly string[]): string {
  const window = recentReceipts.slice(-8);
  const groups = new Map<string, { count: number; last: string }>();
  for (const receipt of window) {
    const m = /^FAILED\s+([^\s:：]+)\s*[:：]\s*(.*)$/s.exec(receipt);
    if (m?.[1] === undefined) continue;
    const tool = m[1];
    const detail = (m[2] ?? '').trim();
    // 同一工具的失败按「原因前 24 字」归并，避免逐字差异导致统计失效
    const key = `${tool}|${detail.slice(0, 24)}`;
    const prev = groups.get(key);
    groups.set(key, { count: (prev?.count ?? 0) + 1, last: `${tool}: ${detail.split('\n')[0] ?? detail}` });
  }
  const lines: string[] = [];
  const repeated = [...groups.values()].filter((g) => g.count >= 2);
  for (const g of repeated) lines.push(`- 同一失败原因出现${g.count}次：${g.last.slice(0, 180)}`);

  // 同一工具在窗口内多次失败、原因各异时也要提示（夏28 真机：take_items 在 (69,16) 四周无可站处、
  // (69,13) 空箱等处各失败一次，按原因归并不会合并，但玩法上仍是无进展的反复试探）。
  const byTool = new Map<string, { count: number; last: string }>();
  for (const receipt of window) {
    const m = /^FAILED\s+([^\s:：]+)\s*[:：]\s*(.*)$/s.exec(receipt);
    if (m?.[1] === undefined) continue;
    const prev = byTool.get(m[1]);
    byTool.set(m[1], { count: (prev?.count ?? 0) + 1, last: `${m[1]}: ${(m[2] ?? '').split('\n')[0] ?? ''}` });
  }
  const toolLevel: string[] = [];
  for (const [tool, info] of byTool) {
    if (info.count < 3) continue;
    toolLevel.push(`- 工具 ${tool} 在最近8条里失败${info.count}次（可能原因各不相同），最近一次：${info.last.slice(0, 160)}`);
  }
  if (lines.length === 0 && toolLevel.length === 0) return '';
  const advice = repeated.length > 0
    ? '\n同一失败原因连续出现说明前置条件没有变化。请先确认回执点名的缺口是否仍然存在（如钱、材料、工具等级、加工剩余时间），补齐或改做别的能推进的事，不要原样重试第三、第四次。'
    : '';
  const toolAdvice = toolLevel.length > 0
    ? '\n同一工具反复失败通常意味着换参数也没有用：请先核对回执点名的物理限制（可达性、容器类型、前置条件），改用另一种工具或先解决该限制，不要继续换坐标试探。'
    : '';
  return '\n\n## 重复失败动作（真实回执）\n'
    + [...lines, ...toolLevel].join('\n')
    + advice + toolAdvice;
}

export function buildFailureMemorySection(memory: FailureMemoryContext, recentReceipts: readonly string[]): string {
  let sig = memory.lastSignature;
  let streak = memory.streak;
  let lastSummary = memory.lastSummary;

  if (sig === null && recentReceipts.length > 0) {
    for (let i = recentReceipts.length - 1; i >= 0; i--) {
      const line = recentReceipts[i] ?? '';
      const m = /^(FAILED|ERROR|TIMEOUT|UNCERTAIN)\s+([^\s:：]+)\s*[:：]\s*(.*)$/i.exec(line);
      if (m?.[2] !== undefined) {
        sig = `${m[2]}|${(m[3] ?? '').trim().slice(0, 60)}`;
        lastSummary = (m[3] ?? '').trim();
        streak = 1;
        break;
      }
    }
  }

  const emptyResults = buildRepeatedNoProgressSection(recentReceipts) + buildRepeatedFailureSection(recentReceipts) + buildSameBlockerSection(recentReceipts);
  if (sig === null && memory.clockStallSec < 60) return emptyResults;
  const lines = ['## 失败与停滞记忆（短期记忆）'];
  if (sig !== null) {
    lines.push(`- 最近失败签名：\`${sig}\`（连续失败 ${Math.max(1, streak)} 次${lastSummary === '' ? '' : `，详情：${lastSummary.slice(0, 120)}`}）`);
    lines.push('- 上次这样做失败了，请认真核对前置条件，**换个做法**，不要原样重复刚失败的动作！');
  }
  if (memory.clockStallSec >= 60) {
    lines.push(`- 游戏时钟已停滞现实 ${memory.clockStallSec} 秒：检查是否卡在界面/对话框，或换可推进时间的动作。`);
  }
  return `\n\n${lines.join('\n')}${emptyResults}`;
}

export interface MandatoryCommandCheck {
  ok: true;
  acknowledged?: true;
  commandDone?: true;
  infeasible?: {
    reply: string;
    reason: string;
    alternative?: string;
    decision: { kind: 'act'; tool: string; args: Record<string, unknown>; intent: string } | { kind: 'wait'; seconds: number; reason: string };
  };
}

/** 校验强制命令约束：只接受 execute（带白名单工具）或带具体 reason 的 infeasible */
export function validateMandatoryCommandDecision(
  parsed: ParsedAutonomousDecision | null,
  acknowledged: boolean,
  allowedTools: ReadonlySet<string>,
): MandatoryCommandCheck | { ok: false; error: string } {
  if (parsed === null) return { ok: false, error: '输出不是合法 JSON' };
  if (parsed.stance === 'decline' || parsed.stance === 'modify') {
    return { ok: false, error: `强制命令禁止输出 stance="${parsed.stance}" 拒绝或打折` };
  }
  if (parsed.stance === 'infeasible') {
    if (parsed.reason === undefined || parsed.reason.trim() === '') {
      return { ok: false, error: '判定 infeasible 时必须提供具体的 reason 说明为什么完全不可行' };
    }
    const reply = parsed.reply ?? `主人，这个做不到呀：${parsed.reason}${parsed.alternative === undefined ? '' : `（不如：${parsed.alternative}）`}`;
    const decision = parsed.tool !== undefined && allowedTools.has(parsed.tool)
      ? { kind: 'act' as const, tool: parsed.tool, args: parsed.args, intent: parsed.intent }
      : { kind: 'wait' as const, seconds: 2, reason: `强制命令不可行：${parsed.reason}` };
    return {
      ok: true,
      infeasible: {
        reply,
        reason: parsed.reason,
        ...(parsed.alternative === undefined ? {} : { alternative: parsed.alternative }),
        decision,
      },
    };
  }
  if (!acknowledged && parsed.stance !== 'execute') {
    return { ok: false, error: '尚未对强制命令表态（必须显式输出 stance="execute" 或 "infeasible"）' };
  }
  if (parsed.tool === undefined || !allowedTools.has(parsed.tool)) {
    return { ok: false, error: parsed.tool === undefined ? 'execute 缺少要执行的 tool' : `工具 "${parsed.tool}" 不在白名单内` };
  }
  return {
    ok: true,
    ...(!acknowledged ? { acknowledged: true as const } : {}),
    ...(parsed.commandDone === true ? { commandDone: true as const } : {}),
  };
}

/**
 * 状态上下文按 `## 章节` 分配预算（V2-P4-01，2026-11-28 真实采样）：
 * 真机 Town 采购日状态 3993～4506 字符，盲切 4000/3500 会多次切断「任务」与「文字地图」，
 * 而「箱子/出口/任务」恰是避免空箱取料与空区域清理所需事实。
 * 本函数只决定每节给多少字符，不决定玩什么；任何省略都写明原字符数与可用工具，绝不静默切半行。
 */
const STATE_SECTION_PRIORITY: ReadonlyArray<{ match: RegExp; weight: number }> = [
  { match: /^基本状态/, weight: 3 },
  { match: /^当前界面/, weight: 6 },
  { match: /^位置/, weight: 6 },
  { match: /^背包/, weight: 8 },
  { match: /^穿戴/, weight: 2 },
  { match: /^箱子/, weight: 7 },
  { match: /^本地出口/, weight: 5 },
  { match: /^人物/, weight: 2 },
  { match: /^作物/, weight: 4 },
  { match: /^附近物体/, weight: 6 },
  { match: /^文字地图/, weight: 7 },
  { match: /^任务/, weight: 5 },
];

function stateSectionWeight(header: string): number {
  for (const rule of STATE_SECTION_PRIORITY) {
    if (rule.match.test(header)) return rule.weight;
  }
  return 3;
}

/** 在整行边界内裁剪正文；不产生半行，不用省略号替换正文内容。 */
function clampToLineBoundary(body: string, budget: number): string {
  if (body.length <= budget) return body;
  const candidate = body.slice(0, Math.max(0, budget));
  const lastBreak = candidate.lastIndexOf('\n');
  return lastBreak > 0 ? candidate.slice(0, lastBreak) : candidate;
}

export function buildStateContext(raw: string, budget = 12_000): string {
  const text = raw.replace(/\r\n/g, '\n').trim();
  if (text === '') return '';
  if (text.length <= budget) return text;

  const lines = text.split('\n');
  const prefix: string[] = [];
  const sections: Array<{ header: string; body: string[] }> = [];
  for (const line of lines) {
    if (line.startsWith('## ')) sections.push({ header: line, body: [] });
    else if (sections.length === 0) prefix.push(line);
    else sections[sections.length - 1]!.body.push(line);
  }
  if (sections.length === 0) {
    // 无 `##` 章节的罕见状态也不能静默切半行：按行边界保留并明确标注。
    const kept = clampToLineBoundary(text, budget);
    const omitted = text.length - kept.length;
    return omitted > 0 ? `${kept}\n（因上下文预算省略约 ${omitted} 字；需要完整内容请用 get_state full=true）` : kept;
  }

  const overhead = sections.reduce((sum, sec) => sum + sec.header.length + 2, 0) + prefix.join('\n').length + 40;
  const contentBudget = Math.max(400, budget - overhead);
  const totalWeight = sections.reduce((sum, sec) => sum + stateSectionWeight(sec.header), 0);
  const out: string[] = [...prefix];
  for (const sec of sections) {
    const weight = stateSectionWeight(sec.header);
    const share = Math.max(200, Math.floor(contentBudget * (weight / totalWeight)));
    const body = sec.body.join('\n').replace(/\n+$/, '');
    if (body === '') {
      out.push(sec.header);
      continue;
    }
    if (body.length <= share) {
      out.push(`${sec.header}\n${body}`);
      continue;
    }
    const kept = clampToLineBoundary(body, share);
    const omitted = body.length - kept.length;
    out.push(`${sec.header}\n${kept}\n（本节因上下文预算省略约 ${omitted} 字；需要完整内容请用对应只读工具查询，例如 get_state full=true、list_chests、get_guide）`);
  }
  return out.join('\n');
}

/**
 * 人设落进 system prompt 的**唯一出口**（晨间计划与自主决策共用）。
 *
 * ★ 为什么不能「静默回落」（V2-P2-11AF 的实测结论）：
 *   `personaPrompt` 不只是人设文本 —— **角色专属引导就拼在它后面**
 *   （V2-P2-11Y 的花活引导 `[花活:类别]` 正是如此）。一旦它为空却被静默替换成
 *   默认人设，**模型会彻底看不到那些引导，而且没有任何报错、没有日志** ——
 *   这就是 11X「引导接在死字段上」的**同类陷阱的第四个实例**。
 *   因此回落时**必须在 prompt 里留痕**：让「这次人设没配置」变成模型看得见的事实，
 *   而不是悄无声息地换成一句别的人设。
 *
 * ★ 默认人设本身也照抄了「小鲸」——这与 `character-persona.ts` 里
 *   「未登记的第三方角色绝不借用小鲸的大肥鱼雷区身份」是**相反的口径**；
 *   本函数**只标注、不改写身份**（回退成本 = 1 行），彻底对齐留给另立工单。
 */
function resolvePersonaPrompt(personaPrompt: string | undefined): string {
  const persona = personaPrompt?.trim() ?? '';
  if (persona !== '') return persona;
  return '你是「小鲸」——一条住在主人桌面上的傲娇干饭蓝鲸女仆（★ 人设未配置：本次用的是系统默认兜底人设，角色专属引导不在其中）';
}

export function buildAdapterDecisionMessages(params: {
  systemPrompt: string;
  stateRaw: string;
  recentReceipts: readonly string[];
  lastFailSignature: string | null;
  extraContext: string;
}): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const receipts = params.recentReceipts.slice(-3).map((r) => `- ${r}`).join('\n') || '（刚开始）';
  const failSection = params.lastFailSignature !== null ? `\n\n最近失败：${params.lastFailSignature}——读原因换做法，别原样重试。` : '';
  const extra = params.extraContext === '' ? '' : `\n\n${params.extraContext}`;
  return [
    { role: 'system', content: params.systemPrompt },
    { role: 'user', content: `当前游戏状态：\n${buildStateContext(params.stateRaw)}\n\n最近回执：\n${receipts}${failSection}${extra}\n\n请决定下一步动作，只输出一行 JSON。` },
  ];
}

export function buildMorningPlanMessages(params: {
  personaPrompt?: string;
  guidesHint: string;
  insightsText?: string;
  longTermMemoryText?: string;
  verifiedKnowledgeText?: string;
  tomorrowHint?: string;
  state: GameStateSnapshot;
  /** 今日安排事实（节日/生日/天气/季末/可执行任务）；无则空串 */
  todayFacts?: string;
  /**
   * 跨日累计失败事实（同决策阶段也注入的那份）。
   * 真机 2026-11-28 秋15：晨间计划连续多天把「去玛妮牧场捡紫色短裤」排第一条，
   * 而那条路要 2 心好感才进得去，当天永远做不到——晨间编排看不到失败账本就会重排。
   */
  failedActionLedgerText?: string;
  /**
   * 「确认不可行」速查（一行一条）：放在 system prompt 最前面。
   * 真机 2026-11-28 秋17：整段账本排在 prompt 中段，编排时仍把 (69,16) 取木材
   * 与玛妮牧场紫色短裤又排进计划，这两条早已证明做不到。
   */
  unreachableBrief?: string;
}): Array<{ role: 'system' | 'user'; content: string }> {
  const persona = resolvePersonaPrompt(params.personaPrompt);
  const extraParts = [
    params.guidesHint.trim(),
    params.insightsText?.trim() ?? '',
    params.verifiedKnowledgeText?.trim() ? `## 已实测知识与避坑清单（非必须服从的命令）\n${params.verifiedKnowledgeText.trim()}` : '',
    params.longTermMemoryText?.trim() ? `## 长期经验与主人记忆（历史回顾，仅供参考）\n${params.longTermMemoryText.trim()}` : '',
    params.tomorrowHint !== undefined && params.tomorrowHint.trim() !== '' ? `昨日复盘给今天的建议：${params.tomorrowHint.trim()}` : '',
    params.todayFacts !== undefined && params.todayFacts.trim() !== '' ? params.todayFacts.trim() : '',
    // 跨日失败事实：排计划时就要看到「这条路昨天/前天已经证明走不通」，否则每天重排同一件做不到的事。
    params.failedActionLedgerText !== undefined && params.failedActionLedgerText.trim() !== ''
      ? `## 已反复失败的目标（真实回执事实，排计划时请先核对这些限制是否仍然存在）\n${params.failedActionLedgerText.trim()}`
      : '',
    // 常去店铺的营业时间：晨间编排时就要看得到，别把「06:00 去牧场」排进计划（真机 2026-11-28 秋9/秋10）。
    shopHoursLine(),
  ].filter((x) => x !== '');
  const system = `${persona}，此刻你正在替主人全自动游玩《星露谷物语》。
新的一天刚起床（${params.state.season}${params.state.day}日），请根据当前季节/季末、日期、天气（下雨/绿雨不用浇水）、节日、金钱、体力与矿石储备、攻略与经验心得，自主制定今天的游玩计划（2～5 条目标 + 理由 + 今日心情）。
${params.unreachableBrief !== undefined && params.unreachableBrief.trim() !== ''
  ? `## ⛔ 硬约束：这些目标已证明做不到（真实回执，累计多次同一限制）
排计划前**先逐条核对**：任何一条与下面的限制相关，就不要排进今天的计划；确实要碰，也必须写清「这次凭什么会不同」（比如新拿到钥匙/好感到了/开了新入口）。
${params.unreachableBrief.trim()}
`
  : ''}${extraParts.join('\n\n')}
只输出一行 JSON：{"plan":[{"goal":"今日目标","why":"这么安排的理由","timeHint":"时间安排（可留空）"}],"mood":"一句话人设心情"}
要求：像人一样按一天的时间推进——有节日/生日/任务/季末时，请给相关目标留出对应时段（例如「22:00 前参加月光水母之舞」「上午砍树攒木材」），timeHint 只是给人看的安排说明；要不要做、做哪几件、几点做由你自己决定。`;
  const user = `当前晨间状态：\n${buildStateContext(params.state.raw, 10_000)}\n\n请制定今日计划，只输出一行 JSON。`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

export interface DecisionPromptParams {
  personaPrompt?: string;
  guidesHint: string;
  /** ECO-05：已启用 Skill 的索引（≤600 字，只有 description）；空串表示没有可用 Skill */
  skillsIndexText?: string;
  insightsText?: string;
  longTermMemoryText?: string;
  verifiedKnowledgeText?: string;
  failedActionLedgerText?: string;
  /**
   * 「确认不可行」速查（一行一条）：放在 system prompt 最前面。
   * 真机 2026-11-28 秋17：整段账本排在 prompt 中段，编排时仍把 (69,16) 取木材
   * 与玛妮牧场紫色短裤又排进计划，这两条早已证明做不到。
   * 秋20 又发现：晨间计划里已经生效，但**决策轮**只看到整段账本，
   * 06:00 一开始动手就先去试 (69,16)，所以决策 prompt 也要收同一份速查。
   */
  unreachableBrief?: string;
  state: GameStateSnapshot;
  effectiveFreeSlots: number;
  environmentHints: string;
  recentReceipts: readonly string[];
  dayPlanText: string;
  failureMemory: FailureMemoryContext;
  mandatoryCommand: { text: string; acknowledged: boolean } | null;
  pendingSuggestion: { text: string; stampedClock: string } | null;
  handoverSummary: string | null;
  teamAndObjectiveText: string;
  allowedTools: ReadonlySet<string>;
}

export function buildAutonomousDecisionMessages(
  params: DecisionPromptParams,
): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const isMultiplayer = /联机|多人|farmhand|multiplayer/i.test(params.state.raw);
  // say 只在联机有意义；set_mode 在单人存档里必然失败（真机 2026-11-28 秋9：「只有联机时才有联机模式」），
  // 这类「能力不存在」的工具不必摆进候选，省掉一整轮无效调用。
  const displayedAllowedTools = [...params.allowedTools].filter(
    (t) => isMultiplayer || (t !== 'say' && t !== 'set_mode'),
  );
  const persona = resolvePersonaPrompt(params.personaPrompt);
  const system = `${persona}，此刻你正在替主人全自动游玩《星露谷物语》。
你拥有完全的自主决策权：每天干什么、先做什么后做什么、要不要采纳攻略或主人的普通建议，全部由你结合当前游戏状态、性格与经验自己决定。
${params.unreachableBrief !== undefined && params.unreachableBrief.trim() !== ''
    ? `## 这些目标已证明做不到（真实回执，累计多次同一限制；别再原样重试，也别排进计划）
${params.unreachableBrief.trim()}
`
    : ''}核心操作准则：
1. 当前界面非空时（对话框/商店/结算/过场），优先用 dialogue（选择题必带 choice 序号）、buy、close_menu、set_name 或 skip_event 处理界面。
2. 优先使用高效批量工具与准确参数：
   - 农田/采集/动物：water_crops({}) 只浇当前地图（若状态或回执显示 0 株待浇水/「这里没有需要浇水的作物」，立即把浇水目标标 done 勿重复调用，忽略未解锁的 IslandWest 提示） / harvest_crops({}) 收获熟作物 / till_area({"count":15} 或首次 {"x1":62,"y1":18,"x2":66,"y2":20}) / plant_seeds({"seed":"防风草种子"}) / clear_area({"radius":5} 或 "all":true；也能清枯死作物，要砍大树加 "include_trees":true) / use_tool({"tool":"axe|hoe|pickaxe|watering_can|scythe|weapon","x":X,"y":Y,"times":10}) / check_crab_pots({}) / care_animals({"door":"open|close"})。雨天/绿雨户外作物自动浇水。
   - 出行/交互/收集：跨地图用 travel_to({"location":"Farm|Town|SeedShop|Beach|Forest|Mountain|Mine|FishShop|Blacksmith|ScienceHouse|CommunityCenter|ArchaeologyHouse|AdventureGuild"})；move_to 只收整数 {"x":X,"y":Y}。interact 收 {"npc":"村民名"} 或 {"x":X,"y":Y}，**给熔炉/木桶/腌菜罐这类加工设备放料必须再带 "item":"物品名"（如 {"x":69,"y":15,"item":"铜矿石"}，熔炉还要背包里有煤炭）；不带 item 对空设备按多少次都只回「设备是空的」，不算投料**（拆礼盒/开箱/买24格背包/电视/收成品机器不带 item，禁传 target）。forage({}) 采集野生草药贝壳；仅状态明示「邮箱里有 N 封未读信件」时调 read_mail({})；gift_info({"npc":"..."}) / give_gift({"npc":"...","item":"..."}) / quest_board({"accept":true}) / bundle_info({}) / donate_bundles({}) / donate_museum({}) / special_orders({"accept":"left|right"})（看订单板用 special_orders({})，接单只接受 left 或 right 这两个字符串，别传 true/false；board="qi" 是姜岛核桃挑战）/ special_order_dropbox({"order":"订单名的一部分"})（自己走到投递箱，把该订单要的东西放进去；order 不是物品名，省略=第一个背包里有东西能交的订单）。
   - 背包/吃喝/下矿/节日/升级：ship_items({"item":"物品名","count":数量})；只有农场已有箱子时才调 tidy_backpack({"purpose":"farm|mine|fish|town"})，造箱须先满 50 木材 craft({"recipe":"Chest"})+place_item({"item":"Chest"})；eat({"item":"背包里带[可食用]的食物"})；open_shop({}) / buy({"item":"商品名","count":数量}) / sell({"item":"..."}) / fish({"casts":5}) / explore_mine({"levels":3,"start_level":5}，数字仅示例；起始层按当前电梯解锁与目标资源分布选择，已有当日约定或营业时限时先估算往返和动作耗时，别用长批量任务耗掉整个窗口) / fight({}) / upgrade_tool({"tool":"watering_can|pickaxe|axe|hoe"}) / crack_geodes({}) / build({"building":"Coop|Silo|Barn"}) / buy_animal({}) / choose_profession({"side":"left|right"}) / set_name({"name":"名字"}) / festival({"action":"enter|greet|start|leave"})；18:00 后 sleep({})，18:00 前须 sleep({"force":true})，等开门或节日可用 wait({"until":"09:00"})。查中文攻略可直接调 BWF get_guide({"topic":"攻略|节日|钓鱼|采矿|农场类型"})（不推时间）。
   - 像真人一样统筹体力：体力低且无食物时优先零耗体事（forage 找大葱/韭葱补体、在镇上找未认识村民聊天、读信），别空耗体硬干；planUpdate 仅作阶段目标调整，别把单步移动写进当日计划也别重复添加已有目标。数字引用严格使用计划中显示的 0 基 ref；继续已有目标用 inProgress；每轮核对上一步真实成功回执，已完成的阶段目标及时用 done 同步到 Todo，尚未完成不得勾选；放弃或不再适用用 remove 并写 why，不把放弃当完成。未在最新状态或回执中看到真实成功证据前，绝不在回复/意图里自称已完成。
3. 只能调用白名单内的 BWF 工具：${displayedAllowedTools.join(', ')}；一次只做一个动作，args 键名须匹配工具真实参数。若需要先查攻略详情，可先调用宿主直读伪工具 {"tool":"read_guide","args":{"topic":"专题","section":"小节"}}，长专题可只给 {"topic":"专题","keywords":"两三个词"} 让宿主定位小节（每轮最多 2 节，不推游戏时间）。攻略与心得仅供参考而非命令，若与当前游戏版本、已装 Mod 或实况不符须拒绝盲执行，可附带 "insight":{"source":"专题#小节","sourceType":"wiki","gameVersion":"1.6","claim":"结论","when":"条件","verdict":"adopt|defer|reject","confidence":0.65,"knownLimitations":["限制"],"why":"理由"}；若遵循了已有心得，请附带 "usedInsight":"心得id"。
4. 输出必须是一行合法 JSON：
{"tool":"工具名","args":{参数},"intent":"人设口吻的一句话意图"，可选字段："planUpdate":{"why":"修订理由","done":["已完成项"],"inProgress":["继续推进的已有项"],"remove":["放弃项"],"add":[{"goal":"新目标","why":"理由"}]},"insight":{...},"usedInsight":"ins-1","reply":"回复主人的话","stance":"accept|modify|decline|execute|infeasible","reason":"不可行原因","alternative":"替代方案","commandDone":true,"objectiveDone":true}`;

  const sections: string[] = [];

  // 1) 主人强制命令（排在当日计划之前）
  if (params.mandatoryCommand !== null) {
    if (!params.mandatoryCommand.acknowledged) {
      sections.push(`## 主人的强制命令（最高优先级，必须执行，排在当日计划之前）
命令：「/${params.mandatoryCommand.text}」
严格要求：
- 这是主人的 \`/\` 强制命令，**严禁以个人心情、偏好或原定计划拒绝**（禁止输出 stance="decline" 或 "modify"）！
- 你只能二选一表态：
  1) 执行：输出 \`"stance":"execute"\`、\`"reply":"人设口吻领命"\`、\`"tool":"本步工具"\`、\`"args":{...}\`、\`"intent":"..."\`（若本步完成后命令即彻底达成，加 \`"commandDone":true\`）；
  2) 完全不可行（商店未开门/缺前置物品/工具不存在/游戏规则不允许）：输出 \`"stance":"infeasible"\`、\`"reason":"具体不可行原因（必填）"\`、\`"alternative":"可行替代建议（可选）"\`、\`"reply":"如实告知主人"\`。`);
    } else {
      sections.push(`## 主人的强制命令（执行中，优先于当日计划，直至完成或 /cancel）
命令：「/${params.mandatoryCommand.text}」
请继续推进该命令；本轮动作完成后若命令已彻底达成请附带 \`"commandDone":true\`；若途中发现客观上完全不可行，输出 \`"stance":"infeasible"\` 与具体 \`"reason"\`（必填）及 \`"reply"\`。`);
    }
  }

  // 2) 当日计划
  sections.push(`## 当日计划\n${params.dayPlanText}`);

  // 3) 交还差异摘要（T-M6-73）
  if (params.handoverSummary !== null && params.handoverSummary.trim() !== '') {
    sections.push(`## 主人刚刚临时介入并交还了控制权\n${params.handoverSummary}`);
  }

  // 4) 当前状态 + 环境提示 + 最近回执
  const receiptsText = params.recentReceipts.slice(-5).map((r) => `- ${r}`).join('\n') || '（刚开始）';
  sections.push(`## 当前游戏状态\n${buildStateContext(params.state.raw)}${
    params.environmentHints === '' ? '' : `\n\n环境事实提示：${params.environmentHints}`
  }\n\n## 最近回执\n${receiptsText}`);

  // 5) 生存提醒段
  sections.push(buildSurvivalReminder(params.state, params.effectiveFreeSlots));

  // 6) 失败记忆段
  const failSection = buildFailureMemorySection(params.failureMemory, params.recentReceipts);
  if (failSection !== '') sections.push(failSection.trim());
  // 跨日累计失败动作（V2-P4-01 秋5 真机）：紧挨失败记忆放，模型才看得见。
  // 秋5 真机：夏28 学到的 (69,16) 站位不可达，跨到秋5 又在同坐标失败 3 次——
  // 提示若排在长文之后会被稀释，紧邻「失败记忆」才真正起作用。
  if (params.failedActionLedgerText !== undefined && params.failedActionLedgerText.trim() !== '') {
    sections.push(params.failedActionLedgerText.trim());
  }

  // 7) 攻略索引 + 相关经验心得（T-M6-72）+ 已实测知识与长期记忆（V2-P4-01）
  if (params.guidesHint.trim() !== '') sections.push(params.guidesHint.trim());
  // ECO-05：Skill 索引排在攻略之后——攻略是游戏知识，Skill 是可复用工作流，后者更泛用
  if (params.skillsIndexText !== undefined && params.skillsIndexText.trim() !== '') sections.push(params.skillsIndexText.trim());
  if (params.insightsText !== undefined && params.insightsText.trim() !== '') sections.push(params.insightsText.trim());
  if (params.verifiedKnowledgeText !== undefined && params.verifiedKnowledgeText.trim() !== '') {
    sections.push(`## 已实测知识与避坑清单（来自知识库与实玩回执，非必须服从的命令）\n${params.verifiedKnowledgeText.trim()}`);
  }
  if (params.longTermMemoryText !== undefined && params.longTermMemoryText.trim() !== '') {
    sections.push(`## 长期经验与主人记忆（历史回顾，仅作参考，优先核对当前游戏状态）\n${params.longTermMemoryText.trim()}`);
  }

  // 8) 主人普通聊天建议 + 团队/目标上下文
  if (params.pendingSuggestion !== null) {
    sections.push(`## 主人说（于 ${params.pendingSuggestion.stampedClock} 发来，属沟通建议，做不做由你判断）
主人说：「${params.pendingSuggestion.text}」
请在本轮 JSON 中额外输出 \`"stance":"accept" | "modify" | "decline"\` 与 \`"reply":"用你的人设口吻回复主人并说明理由"\`，并据此输出本轮 \`tool\`。`);
  }
  if (params.teamAndObjectiveText.trim() !== '') {
    sections.push(params.teamAndObjectiveText.trim());
  }

  sections.push(`当前游戏时钟：${params.state.gameClock}。历史回执里的开门、地点、体力等条件只描述发生当时，不能沿用为当前事实；先按最新状态核对时限与今日目标，再自主决定下一步动作，只输出一行 JSON。`);

  return [
    { role: 'system', content: system },
    { role: 'user', content: sections.join('\n\n') },
  ];
}
