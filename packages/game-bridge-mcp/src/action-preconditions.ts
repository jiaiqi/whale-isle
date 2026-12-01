/**
 * 动作前置校验（V2-P4-01Q2，2026-11-30 21 天真机 soak）。
 *
 * 背景：21 天真机里 148 次失败中，有一批是「动作发出去之前就知道做不了」：
 *   - 体力只剩 0–13 还在 clear_area / explore_mine（春4、春16 直接耗到 0）；
 *   - 背包里没有鱼竿还 fish（5 次）、没有喷壶还 water_crops（4 次）；
 *   - 没有对应工具还 use_tool / move_to（14 次）；
 *   - 礼物不在背包还 give_gift（12 次）。
 *
 * 本模块只做**确定性前置条件**，不替模型决定玩法：
 *   - 体力过低时拒绝继续耗体力的动作，并给出「先吃/回家睡觉」的事实；
 *   - 工具/物品不在背包时快速失败，不发往游戏，省掉真实游戏时间；
 *   - 背包段缺失（无法判断）时一律放行，宁可漏拦不可误拦。
 *
 * 不采用：把「该做什么」写成规则树；只拦「当前状态明确不满足」的动作。
 */

export interface ActionPreconditionInput {
  tool: string;
  args: Record<string, unknown>;
  stamina: number;
  staminaMax: number;
  /** get_state 原文；用于读取 `## 背包` 段。缺段时不判物品。 */
  stateRaw: string;
}

export interface ActionPreconditionResult {
  ok: boolean;
  /** 失败时给规划器/用户看的具体原因 */
  reason?: string;
}

/** 体力低于该比例时，拒绝继续大量耗体力的动作（安全护栏，不是玩法规则） */
export const STAMINA_GUARD_RATIO = 0.25;

const HEAVY_STAMINA_TOOLS = new Set(['clear_area', 'explore_mine']);
/** 体力为 0 时一律不做的耗体动作（先 eat/sleep，走路/对话/买卖仍允许） */
const ZERO_STAMINA_TOOLS = new Set(['clear_area', 'explore_mine', 'use_tool', 'fish', 'water_crops', 'fight']);

/** use_tool 的 tool 参数 → 背包里应出现的工具名（一个工具可对应多个中文名） */
const TOOL_NAMES: Record<string, readonly string[]> = {
  hoe: ['锄头'],
  axe: ['斧头'],
  pickaxe: ['十字镐', '镐'],
  pick: ['十字镐', '镐'],
  wateringcan: ['喷壶', '水壶'],
  watering_can: ['喷壶', '水壶'],
  scythe: ['镰刀'],
  fishingrod: ['鱼竿'],
  fishing_rod: ['鱼竿'],
  rod: ['鱼竿'],
};

/** 取某个 `##` 段落的正文；没有该段返回 null */
function sectionOf(stateRaw: string, heading: string): string | null {
  const start = stateRaw.indexOf(heading);
  if (start < 0) return null;
  const headerEnd = stateRaw.indexOf('\n', start);
  if (headerEnd < 0) return null;
  const rest = stateRaw.slice(headerEnd + 1);
  const next = rest.indexOf('\n## ');
  return next < 0 ? rest : rest.slice(0, next);
}

/** 背包物品名归一化：去掉品质词（金星/银星/铱星/普通）与 []/【】 注释 */
function normalizeItemName(name: string): string {
  return name
    .replace(/【[^】]*】/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s*(金星|银星|铱星|普通)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 从 `## 背包` 段取出物品名（去掉序号、手持标记、[] 注释、品质词与数量） */
export function parseBackpackItems(stateRaw: string): string[] | null {
  const section = sectionOf(stateRaw, '## 背包');
  if (section === null) return null;
  const names: string[] = [];
  for (const rawLine of section.split('\n')) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('##') || line.startsWith('背包空位')) continue;
    const withoutIndex = line.replace(/^\d+\s*[:：]\s*/, '');
    const withoutSuffix = withoutIndex
      .replace(/（[^）]*）/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\s+x\d+\s*$/i, '')
      .trim();
    const normalized = normalizeItemName(withoutSuffix);
    if (normalized !== '') names.push(normalized);
  }
  return names.length > 0 ? names : null;
}

/** 背包里带 [可食用 +N体力] 标注的物品名（用于 eat 前置的可行动提示） */
function edibleItems(stateRaw: string): string[] {
  const section = sectionOf(stateRaw, '## 背包');
  if (section === null) return [];
  const names: string[] = [];
  for (const rawLine of section.split('\n')) {
    const line = rawLine.trim();
    if (!/可食用|\+\d+\s*体力/.test(line)) continue;
    const name = line.replace(/^\d+\s*[:：]\s*/, '').split(/[\[（(【]/)[0]?.trim() ?? '';
    const normalized = normalizeItemName(name);
    if (normalized !== '' && !names.includes(normalized)) names.push(normalized);
  }
  return names;
}

const TOOL_WORDS = ['斧头', '锄头', '喷壶', '水壶', '十字镐', '镐', '镰刀', '鱼竿'] as const;

/** 背包里非工具的候选礼物（给 give_gift 前置提供可行动选项） */
function giftableItems(items: readonly string[]): string[] {
  return items.filter((item) => !TOOL_WORDS.some((tool) => item.includes(tool)));
}

function hasLoose(items: readonly string[], candidates: readonly string[]): boolean {
  return candidates.some((candidate) => items.some((item) => normalizeItemName(item).includes(normalizeItemName(candidate))));
}

function hasExact(items: readonly string[], name: string): boolean {
  const target = normalizeItemName(name);
  return items.some((item) => normalizeItemName(item) === target);
}

function textArg(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function checkActionPreconditions(input: ActionPreconditionInput): ActionPreconditionResult {
  const { tool, args, stamina, staminaMax, stateRaw } = input;
  const ratio = staminaMax > 0 ? stamina / staminaMax : 1;

  // 1) 体力安全护栏：只拦会继续大量耗体力、且在低体力下风险最高的动作。
  if (stamina <= 0 && ZERO_STAMINA_TOOLS.has(tool)) {
    return {
      ok: false,
      reason: `体力已经 0/${staminaMax}：${tool} 会继续耗体力，先 eat 或回家 sleep；走路/对话/买卖仍可做`,
    };
  }
  if (ratio <= 0.10 && tool === 'fish') {
    return {
      ok: false,
      reason: `体力只剩 ${stamina}/${staminaMax}（≤10%）：钓鱼会继续耗体力，先 eat/回家 sleep，别把体力钓到 0`,
    };
  }
  if (ratio <= STAMINA_GUARD_RATIO) {
    if (HEAVY_STAMINA_TOOLS.has(tool)) {
      return {
        ok: false,
        reason: `体力只剩 ${stamina}/${staminaMax}（≤${Math.round(STAMINA_GUARD_RATIO * 100)}%）：${tool} 会继续耗体力，容易晕倒。先吃东西（eat）或回家睡觉（sleep），别硬清/硬挖`,
      };
    }
    if (tool === 'use_tool') {
      const toolKey = textArg(args['tool']).toLowerCase();
      if (['hoe', 'axe', 'pickaxe', 'pick'].includes(toolKey)) {
        return {
          ok: false,
          reason: `体力只剩 ${stamina}/${staminaMax}（≤${Math.round(STAMINA_GUARD_RATIO * 100)}%）：${toolKey} 会继续耗体力，先吃/睡，别硬用工具`,
        };
      }
    }
    if (tool === 'fight' && ratio <= 0.15) {
      return {
        ok: false,
        reason: `体力只剩 ${stamina}/${staminaMax}：低体力硬拼风险高，先撤退/吃/睡`,
      };
    }
  }

  // 2) 箱子前置：没有箱子时 tidy_backpack/list_chests 必然失败；先 craft + place。
  if (tool === 'tidy_backpack' || tool === 'list_chests') {
    const chest = sectionOf(stateRaw, '## 箱子') ?? '';
    if (/还没有放过箱子|没有箱子|无箱子|农场上没有箱子/.test(chest) || stateRaw.includes('农场上没有箱子')) {
      return {
        ok: false,
        reason: '农场上还没有箱子：先 craft Chest（50 木材）再 place_item 放到农场上，之后才能 tidy_backpack/list_chests',
      };
    }
  }

  // 3) 工具/物品前置：背包段缺失时无法判断 → 放行（宁可漏拦不可误拦）。
  const items = parseBackpackItems(stateRaw);
  if (items === null) return { ok: true };

  if (tool === 'fish' && !hasLoose(items, ['鱼竿'])) {
    return { ok: false, reason: '背包里没有鱼竿：先找威利（Willy）借/买鱼竿，或改做别的目标' };
  }
  if (tool === 'water_crops' && !hasLoose(items, ['喷壶', '水壶'])) {
    return { ok: false, reason: '背包里没有喷壶/水壶：先找到或购买浇水工具，别空浇' };
  }
  if (tool === 'use_tool') {
    const toolKey = textArg(args['tool']).toLowerCase();
    const names = TOOL_NAMES[toolKey];
    if (names !== undefined && !hasLoose(items, names)) {
      return { ok: false, reason: `背包里没有工具「${names[0]}」：先确认工具在背包里，或先取/买/升级` };
    }
  }
  if (tool === 'eat') {
    const item = textArg(args['item']);
    if (item !== '' && !hasExact(items, item)) {
      const edibles = edibleItems(stateRaw);
      const hint = edibles.length > 0
        ? `背包里现有可食用：${edibles.slice(0, 3).join('、')}`
        : '背包里没有可食用物品，先找/买食物';
      return { ok: false, reason: `背包里没有「${item}」；${hint}` };
    }
  }
  if (tool === 'give_gift') {
    const item = textArg(args['item']);
    if (item !== '' && !hasExact(items, item)) {
      const gifts = giftableItems(items).slice(0, 3);
      const hint = gifts.length > 0
        ? `背包里现有可送：${gifts.join('、')}`
        : '背包里没有可送物品';
      return {
        ok: false,
        reason: `背包里没有「${item}」；${hint}。如果这是任务需求，先去获得它，别换名字重试`,
      };
    }
  }

  return { ok: true };
}
