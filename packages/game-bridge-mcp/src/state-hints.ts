/**
 * 结构化环境障碍摘要（T-M6-57）。
 *
 * 中小模型在真机上常白撞两轮才发现「商店没开门 / 背包没鱼竿 / 快满了」。
 * 这里把 get_state 与最近回执里**已确证**的高价值前置事实提炼成 ≤240 字，
 * 每轮注入 LlmPlanner user prompt；纯函数、零网络、缺证据绝不编造。
 */
import { canPlantBeforeSeasonEnd, formatCropEconomics, SEED_TABLE } from './seed-table';

const MAX_HINTS_CHARS = 240;

/**
 * 取背包段内容。
 *
 * 真机 2026-11-28 秋22：BWF 的 `get_state` 会在同一份文本里输出**两个** `## 背包（序号: 物品）` 段——
 * 第一个是空壳（只有一行「背包空位：N 个」），第二个才是真正的物品列表。
 * 原实现只取第一个匹配，于是拿到空串：`listEdibleNames` / `listHealingNames` 全返回空，
 * 提示就说「背包里没有能吃的东西」，而模型随后真去 `eat({"item":"树液"})`（树液本来就不能吃）。
 * 改为取**最后一个非空**的背包段（从后往前找，跳过只有「背包空位」的空壳）。
 */
function backpackSection(raw: string): string | null {
  const re = /## 背包[^\n]*\n([\s\S]*?)(?=\n## |\n\n|$)/g;
  let best: string | null = null;
  for (const m of raw.matchAll(re)) {
    const body = m[1] ?? '';
    // 有「序号: 物品」形态的行才算真背包内容；只有「背包空位」的是空壳
    if (/^\s*\d+:\s*\S/m.test(body)) best = body;
    else if (best === null && /背包空位/.test(body)) best = body;
  }
  return best;
}

/** 背包里的种子堆（T-M6-69 规则日程的「种子数」前置检查） */
export interface SeedStack {
  /** 干净物品名（「防风草种子」） */
  name: string;
  count: number;
}

/** 作物/农田概况（T-M6-69）：缺字段用 null，绝不用 0 冒充「没有」 */
export interface FarmSummary {
  /** 本地点作物总株数 */
  cropCount: number | null;
  /** 需要浇水的株数 */
  needsWater: number | null;
  /** 可收获的株数 */
  harvestable: number | null;
  /** 已开垦空地格数（有耕地信息时才有值） */
  emptyTilled: number | null;
}

/** 去皮埃尔杂货店（SeedShop）营业状态 */
export interface ShopStatus {
  open: boolean;
  reason: 'open' | 'before-hours' | 'after-hours' | 'wednesday' | 'festival';
}

const SEED_SHOP_OPEN_MINUTES = 9 * 60;
// 真机 2026-11-28 回执原文：「皮埃尔的杂货店（SeedShop）…（营业 09:00-21:00）」，
// 此前按 17:00 收工判断，导致 17:00 后误报「已打烊」。
const SEED_SHOP_CLOSE_MINUTES = 21 * 60;

/** 背包行文本 → 干净物品名（去标签/品质/数量/手持标记；与 planner.cleanItemName 同口径） */
function cleanStackText(text: string): string {
  return text
    .replace(/【[^】]*】/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s*x\d+\b/gi, ' ')
    .replace(/\s*(?:金星|银星|铱星)\s*/g, ' ')
    .replace(/[（(]手持[）)]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 解析背包里的种子堆：`[种子]` 标记或名字含「种子 / Seeds」都算。
 * 带【留着】的任务/收集包种子跳过（不能拿去种）。状态没有背包段 → 空数组。
 */
export function parseSeedInventory(raw: string): SeedStack[] {
  const bag = backpackSection(raw);
  if (bag === null) return [];
  const out: SeedStack[] = [];
  for (const line of bag.split('\n')) {
    const match = /^\s*\d+:\s*(.+)$/.exec(line);
    if (match?.[1] === undefined) continue;
    const text = match[1];
    if (/【留着/.test(text)) continue;
    if (!/\[种子\]|种子|Seeds?/i.test(text)) continue;
    const name = cleanStackText(text);
    if (name === '') continue;
    const countMatch = /x(\d+)/i.exec(text);
    const count = countMatch?.[1] === undefined ? 1 : Number(countMatch[1]);
    if (count <= 0) continue;
    out.push({ name, count });
  }
  return out;
}

/**
 * 解析「作物」段概况。真机 BWF 1.1.27 有**两种**格式：
 *   - 不在农场时只有一行总览：`（农场概况：共 15 株作物，需浇水 3，可收获 2）`
 *   - 在农场时是明细（2026-11-25 真机浸泡发现，缺这条导致种完不浇水）：
 *     `需要浇水 2 株：(48,19) (45,19)`
 *     `生长中：辣椒 x2（最快约 5 天后成熟）`
 *     `可收获 2 株：…` / `枯死作物 1 株（可用镰刀清除）：…` / `空耕地 3 格（可播种）：…`
 * 旧剧本里可能只有 `剩 3 株没浇` / `有 2 株成熟的作物`，一并兼容。
 */
export function parseFarmSummary(raw: string): FarmSummary {
  const summary = /共\s*(\d+)\s*株作物[，,]\s*需浇水\s*(\d+)[，,]\s*可收获\s*(\d+)/.exec(raw);
  // 在农场的明细格式：数字在「株」前面（「需要浇水 2 株」而不是「需浇水 2」）
  const detailWater = /需要浇水\s*(\d+)\s*株/.exec(raw);
  const detailHarvest = /可收获\s*(\d+)\s*株(?!\s*[）)])/.exec(raw);
  const legacyWater = /剩\s*(\d+)\s*株没浇/.exec(raw);
  const legacyHarvest = /有\s*(\d+)\s*株成熟的作物/.exec(raw);
  const tilled = /共\s*(\d+)\s*格耕地[^\n]*?空\s*(\d+)/.exec(raw)
    ?? /零散耕地\s*(\d+)\s*格(?:（其中\s*(\d+)\s*株作物[^）]*）)?/.exec(raw)
    ?? /空耕地[：:]?\s*(\d+)\s*格/.exec(raw);
  const needsWater = summary?.[2] ?? detailWater?.[1] ?? legacyWater?.[1];
  const harvestable = summary?.[3] ?? detailHarvest?.[1] ?? legacyHarvest?.[1];
  // 零散耕地：总数减「其中 N 株作物」才是空地（真机 2026-11-25：种完 2 株后「零散耕地 2 格（其中 2 株作物）」）
  let emptyTilled: number | null;
  if (tilled === null) {
    emptyTilled = null;
  } else if (tilled[1] !== undefined && tilled[2] !== undefined && /共\s*\d+\s*格耕地/.test(tilled[0])) {
    emptyTilled = Number(tilled[2]);
  } else {
    const total = Number(tilled[1]);
    const occupied = tilled[2] === undefined ? 0 : Number(tilled[2]);
    emptyTilled = Math.max(0, total - occupied);
  }
  return {
    cropCount: summary?.[1] === undefined ? null : Number(summary[1]),
    needsWater: needsWater === undefined ? null : Number(needsWater),
    harvestable: harvestable === undefined ? null : Number(harvestable),
    emptyTilled,
  };
}

/**
 * 背包里是否有某类工具（水壶/锄头）。null = 状态没有背包段（未知，不阻断行程），
 * false = 明确没有（真机 2026-11-25：存档里水壶放在箱子，背包没有 → 浇水连败两次）。
 */
export function hasToolInBag(raw: string, pattern: RegExp): boolean | null {
  const bag = backpackSection(raw);
  if (bag === null) return null;
  return pattern.test(bag);
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const WEEKDAYS_ZH = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const;

/** 状态时钟行里的星期 → 1(周一)…7(周日)；没有则 null（不猜） */
export function parseWeekday(raw: string): number | null {
  const clockLine = /^.*时间：第\d+年[春夏秋冬]\d+日.*$/m.exec(raw)?.[0] ?? '';
  for (let index = 0; index < WEEKDAYS.length; index += 1) {
    if (clockLine.includes(WEEKDAYS[index] ?? '')) return index + 1;
  }
  for (let index = 0; index < WEEKDAYS_ZH.length; index += 1) {
    if (clockLine.includes(WEEKDAYS_ZH[index] ?? '')) return index + 1;
  }
  return null;
}

/**
 * 皮埃尔杂货店营业判断（RUNBOOK §3.4）：9:00–17:00，周三休息，节日休息。
 * 状态里没有星期（weekday=null）时只按营业时间判断，不臆断周三。
 * 社区中心修好后皮埃尔每天营业，这里仍按经典规则保守处理（少跑一趟不亏）。
 */
export function seedShopStatus(clockMinutes: number, weekday: number | null, festival: string | null): ShopStatus {
  if (festival !== null && festival !== '') return { open: false, reason: 'festival' };
  if (weekday === 3) return { open: false, reason: 'wednesday' };
  if (!Number.isFinite(clockMinutes) || clockMinutes < SEED_SHOP_OPEN_MINUTES) return { open: false, reason: 'before-hours' };
  if (clockMinutes >= SEED_SHOP_CLOSE_MINUTES) return { open: false, reason: 'after-hours' };
  return { open: true, reason: 'open' };
}

function clockLabel(minutes: number): string {
  const hh = `${Math.floor(minutes / 60) % 24}`.padStart(2, '0');
  const mm = `${Math.round(minutes % 60)}`.padStart(2, '0');
  return `${hh}:${mm}`;
}

/** 从最近回执里取最后一条 list_chests 成功摘要（不含正文隐私，只是物品清单）。 */
function latestChestSummary(receipts: readonly string[]): string {
  for (let index = receipts.length - 1; index >= 0; index -= 1) {
    const receipt = receipts[index] ?? '';
    const match = /^(?:OK|COMPLETED)\s+list_chests\s*[:：]?\s*([\s\S]*)$/i.exec(receipt.trim());
    if (match?.[1] === undefined) continue;
    const summary = match[1].replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\s+/g, ' ').trim();
    if (summary !== '') return summary;
  }
  return '';
}

/** 从背包提取可食用（未标【留着】）的食物名 */
function listEdibleNames(bag: string): string[] {
  const out: string[] = [];
  for (const line of bag.split('\n')) {
    const match = /^\s*\d+:\s*(.+)$/.exec(line);
    if (match?.[1] === undefined) continue;
    const text = match[1];
    if (!/\[可食用/.test(text) || /【(?:留着|保留)/.test(text)) continue;
    const name = cleanStackText(text);
    if (name !== '') out.push(name);
  }
  return out.reverse();
}

/** 从背包提取可以卖钱/出货的物品（排除工具、装备、任务保留物） */
function listSellableNames(bag: string): string[] {
  const TOOL_LIKE = /镐|斧|锄|壶|鱼竿|剑|匕首|弹弓|戒指|靴|镰刀|笛|鼓|Pickaxe|Axe|Hoe|Rod|Sword|Ring|Boots/i;
  const out: string[] = [];
  for (const line of bag.split('\n')) {
    const match = /^\s*\d+:\s*(.+)$/.exec(line);
    if (match?.[1] === undefined) continue;
    const text = match[1];
    // 【留着】【保留】是模型自己标的「要交任务/要留着」，不能建议卖
    if (/【(?:留着|保留)/.test(text)) continue;
    const hasCount = /x\d+\s*$/.test(text.trim()) || /×\d+/.test(text);
    if (!hasCount) continue;
    const name = cleanStackText(text);
    if (name === '' || TOOL_LIKE.test(name)) continue;
    out.push(name);
  }
  return out.slice(0, 6);
}

/**
 * 背包里**明确标注会回血**的食物。
 * 真机 2026-11-28 秋10：生命 46/120 时提示「先 eat 黑莓回血」，模型照做了，
 * 回执却是「吃了 黑莓，体力 110 → 135（+25）」——黑莓只回体力，血量一点没动，
 * 之后 4 小时都在 46/120 硬撑。状态里的标注只写了体力（`[可食用 +25体力]`），
 * 那就不能把它当回血手段推荐。只有标注里出现「生命/回血」才算。
 */
function listHealingNames(bag: string): string[] {
  const out: string[] = [];
  for (const line of bag.split('\n')) {
    const match = /^\s*\d+:\s*(.+)$/.exec(line);
    if (match?.[1] === undefined) continue;
    const text = match[1];
    if (!/\[可食用/.test(text) || /【(?:留着|保留)/.test(text)) continue;
    if (!/生命|回血|恢复生命/.test(text)) continue;
    const name = cleanStackText(text);
    if (name !== '') out.push(name);
  }
  return out.reverse();
}

function parseWoodCount(bag: string | null): number | null {
  if (bag === null) return null;
  let total = 0;
  for (const line of bag.split('\n')) {
    if (!/^\s*\d+:\s*(?:木材|Wood)(?=\s|$|x\d)/i.test(line)) continue;
    const cnt = /x(\d+)/i.exec(line);
    total += cnt?.[1] === undefined ? 1 : Number(cnt[1]);
  }
  return total;
}

function chestSectionPresent(raw: string): 'has-chest' | 'empty' | 'unknown' {
  const chestSec = /##\s*箱子[^\n]*\n([\s\S]*?)(?=\n## |\n\n|$)/.exec(raw)?.[1];
  if (chestSec !== undefined) {
    if (/和上次 get_state 一样/.test(chestSec)) return 'unknown';
    return /[-\d].*(?:箱|Chest)/i.test(chestSec) ? 'has-chest' : 'empty';
  }
  if (/附近物体|附近物件/.test(raw)) {
    return /(?:箱子|宝箱|Chest)\s*[:：(（]/.test(raw) ? 'has-chest' : 'empty';
  }
  return 'unknown';
}

/**
 * @param stateRaw 最近一次 get_state 原文（BWF 文本）
 * @param clockMinutes 游戏内分钟数（6:00 = 360）
 * @param recentReceipts 最近回执（`COMPLETED tool: summary`）
 */
export function extractEnvironmentHints(
  stateRaw: string,
  clockMinutes: number,
  recentReceipts: readonly string[],
): string {
  const urgent: string[] = [];
  const normal: string[] = [];
  /**
   * 「刚撞出来的具体事实」——优先级最高的一层。
   *
   * 真机 2026-11-29 冬26 压测：多条门槛同时成立时，240 字预算会把整条提示挤掉
   * （原实现是 `slice(0,239)+'…'`，会拦腰截断；改成整条选取后仍会被先行条目占满）。
   * 这一层放在最前，保证「回执刚说了什么」一定进入模型上下文；
   * 泛泛提醒（normal）与需要跨条统计的门槛（urgent）排在其后。
   */
  const mustFacts: string[] = [];
  const bag = backpackSection(stateRaw);
  /** 状态里的背包段是否有这件东西（有＝当下确实拿到了）。技能提示与「拿不到」判断共用。 */
  const inBag = (item: string): boolean => bag !== null && bag.includes(item);
  const chest = latestChestSummary(recentReceipts);
  const free = /背包空位：(\d+)/.exec(stateRaw);
  const staminaM = /体力：(\d+)\/(\d+)/.exec(stateRaw);
  const healthM = /生命：(\d+)\/(\d+)/.exec(stateRaw);

  if (/需要选择职业（用 choose_profession/.test(stateRaw)) {
    urgent.push('升级选职业弹窗：对照左右描述选 choose_profession({"side":"left"}) 或 "right"');
  } else if (/用 set_name 传一个名字/.test(stateRaw)) {
    urgent.push('起名弹窗：直接 set_name({"name":"小鲸宝"})');
  } else if (/奖券机的界面|PrizeTicketMenu/.test(stateRaw)) {
    urgent.push('奖券机界面：用 prize_machine({}) 兑奖或 close_menu({}) 离开');
  } else if (/钓鱼宝箱|拿取物品的界面/.test(stateRaw)) {
    urgent.push('开箱拿物界面：用 close_menu({}) 收下物品');
  } else if (/（读完用 close_menu 关闭/.test(stateRaw)) {
    urgent.push('信件界面：读完用 close_menu({}) 关闭收下附件');
  }

  if (/你正在节日里：时间不走|节日主活动(?:已经开始了|进行中)/.test(stateRaw)) {
    urgent.push('节日进行中：用 festival({"action":"greet"}) 聊天 / festival({"action":"start"}) 进主活动，或 festival({"action":"leave"}) 离开');
  } else if (/今天是[^\n]+用 festival enter 入场/.test(stateRaw)) {
    normal.push('今日有节日（时段内镇上商店关门）：参加用 festival({"action":"enter"})');
  }

  // 真机 2026-11-28 秋27 15:20–15:30：万灵节当天 Town 全天布置，模型连续两次
  // travel_to("Town") 被回执挡回。回执已经写明开场时间，但模型下一条还是又发一次。
  // 只陈述「现在进不去、几时才能进」，不指定该做什么。
  const setupClosed = /正在布置节日[，,]?\s*(\d{1,2}:\d{2})\s*以前进不去/.exec(stateRaw);
  if (setupClosed !== null) {
    urgent.push(`今天节日地点在布置，${setupClosed[1]} 以前进不去（要经过它也一样）；这段时间的安排别走这条线`);
  }

  if (/地点：FarmHouse\b/.test(stateRaw) && Number.isFinite(clockMinutes) && clockMinutes >= 6 * 60 && clockMinutes < 22 * 60) {
    const giftMatch = /礼物箱[^\n]*?\((\d+)\s*,\s*(\d+)\)/.exec(stateRaw);
    const hasSeeds = parseSeedInventory(stateRaw).length > 0;
    if (giftMatch?.[1] !== undefined && giftMatch[2] !== undefined) {
      urgent.push(`屋里礼物箱在 (${giftMatch[1]},${giftMatch[2]})：直接 interact({"x":${giftMatch[1]},"y":${giftMatch[2]}}) 领种子（别传 target）`);
    } else if (hasSeeds) {
      urgent.push('种子已到手且屋里无礼物箱：直接 travel_to({"location":"Farm"}) 出门');
    }
    const farm = parseFarmSummary(stateRaw);
    const hasFarmWork = (farm.needsWater ?? 0) > 0 || (farm.harvestable ?? 0) > 0 || (farm.emptyTilled ?? 0) > 0 || hasSeeds;
    if (hasFarmWork && giftMatch !== null) urgent.push('屋里且外头有农活：用 travel_to({"location":"Farm"}) 出门');
  }

  const mailM = /邮箱里有\s*(\d+)\s*封未读信件/.exec(stateRaw);
  if (mailM?.[1] !== undefined) {
    urgent.push(`有 ${mailM[1]} 封未读信：直接 read_mail({})`);
  }

  const last3Receipts = recentReceipts.slice(-3).join('\n');
  // 「进不去 X：<对话原文>」= 门口有 NPC 触发对话（真机春20 travel_to(SeedShop) ×2，各烧 30 分钟）
  const TRAVEL_DOOR_DIALOG_RE = /进不去[\s\S]{0,24}[：:][\s\S]{0,80}(?:吗|呢|吧|啊)[？?]?/;

  // 真机 2026-11-29 冬26 06:10：**同一分钟内**连续撞了铁匠、皮埃尔、鱼店三家店，
  // 三条回执都是「还没开门（营业 09:00-XX:00，现在 06:10）」。全季「还没开门」累计 49 次。
  // 时间型提示（<09:00 说明店铺没开）已在，但同一轮里逐个试店仍会烧掉一早上。
  // 这里按**回执次数**再做一道：最近 6 条里 ≥2 次未开门就当场叫停逐个试店。
  // 窗口取最近 10 条：真机同一轮里 5 家店 + 其它动作混排，取 6 条会把店名挤出窗口
  // 按**店名去重**统计：同一家店撞两次不该被算成「两家店」
  // （真机春14 06:10 + 07:00 连撞 HaleyHouse 就是被这里误算成「连着 2 家」的）。
  const closedShops = new Set<string>();
  for (const r of recentReceipts.slice(-10)) {
    if (!/还没开门[（(]营业\s*\d{1,2}:\d{2}/.test(r)) continue;
    // 店名优先取括号里的英文/地点名（「（HaleyHouse）」「（Blacksmith）」），
    // 没有括号时退回到「还没开门」前最近的一段中文。
    const paren = /[（(]([A-Za-z][A-Za-z0-9]{2,20})[）)]/.exec(r);
    if (paren?.[1] !== undefined) {
      closedShops.add(paren[1]);
      continue;
    }
    const cn = /([^\s，。：（()]{2,12})还没开门/.exec(r);
    if (cn?.[1] !== undefined) closedShops.add(cn[1]);
  }
  const closedHits = closedShops.size;
  if (closedHits >= 2) {
    mustFacts.push(`连着 ${closedHits} 家还没开门：别逐个试，先做不需要店铺的事`);
  }

  // ── 同参重复的**成功**只读调用 = 白烧游戏时间 ──────────────────────────────
  // 真机 2026-11-29 第2年春14 08:10–14:40：连续 **10+ 次** `list_chests`
  //   「先把海莉生日礼物摸清楚」→「先把所有箱子摸清」→「翻箱底确认有没有现成甜瓜」
  //   →「最后翻一遍全览」→「把所有箱子翻个遍」→ ……
  // 每次都**成功**，每次都烧掉 10–20 分钟游戏时间，回执内容几乎一样（同一批箱子）。
  //
  // 为什么既有机制拦不住：
  //   - `repeat-guard` 只拦「同一签名 + 同一状态 + **上次失败**」→ 成功的不拦；
  //   - `same-blocker` 只扫 **FAILED** 回执 → 成功的不算。
  //
  // 事实层面：同一份只读查询连着问 N 次，**答案不会变**（除非世界真的变了）。
  // 这里只陈述「你已经问过 N 次、每次回执一样」这个事实，让它自己决定要不要再问。
  const READ_ONLY_TOOLS = /^(get_state|list_chests|map_info|gift_info|bundle_info|monster_goals|recipe|perfection)$/;
  /** key = 工具名 + '\u0000' + 回执首行 40 字；value = [工具名, 次数] */
  const readOnlyCalls = new Map<string, [string, number]>();
  for (const receipt of recentReceipts.slice(-12)) {
    const m = /^(COMPLETED)\s+([a-z_]+)(?:\s*[:：]\s*(.*))?$/.exec(receipt);
    if (m === null) continue;
    // 工具名捕获组一定存在（`([a-z_]+)` 是必需的）；摘要组可能不参与匹配。
    // 用 `?? ''` 写兜底会产生永远走不到的分支（覆盖率门禁会算成未覆盖），故显式判空。
    const tool = m[2] ?? '';
    if (!READ_ONLY_TOOLS.test(tool)) continue;
    // 参数从回执里提炼：只取「工具名 + 首行摘要」这一层，避免把不同查询混成一条
    const detail = m[3] ?? '';
    const key = `${tool}\u0000${detail.slice(0, 40)}`;
    const prev = readOnlyCalls.get(key);
    readOnlyCalls.set(key, [tool, prev === undefined ? 1 : prev[1] + 1]);
  }
  for (const [, [tool, times]] of readOnlyCalls) {
    if (times < 3) continue;
    mustFacts.push(`「${tool}」已连问 ${times} 次：只读查询，答案不会因再问而变，每次还烧 10–20 分钟游戏时间。同一处翻不通就别再翻`);
    break;
  }

  // ── **同一家店**连撞「还没开门」= 想蹲点，但回执已把代价算清了 ──────────
  // 真机 2026-11-29 第2年春14 06:10 / 07:00：连续两次 travel_to(HaleyHouse)
  //   06:10 → 「还没开门（营业 09:00-20:00，现在 06:10），还要 170 分钟才开，
  //            走过去大约 50 分钟，到了还得在门口干等 120 分钟，没有出发」
  //   07:00 → 「…还要 120 分钟才开，走过去大约 60 分钟，到了还得在门口干等 60 分钟」
  // 模型第一次失败后**改道去砍树**（做对了），但 07:00 又想去「蹲着等开门」
  // （intent 原话「先去海莉家门口蹲着，边攒树枝边等开门」）。
  // 上面那条「连着 N 家还没开门」只统计**不同店**（closedHits >= 2），
  // 同一家店撞两次不触发 —— 这是判据的缺口。
  //
  // 关键：**回执已经把「走过去多少分钟 + 到门口干等多少分钟」都算好了**，
  // 蹲点不是免费的（在门口干等的那段游戏时间一样在走）。
  // 这里把「蹲点不划算」这件事按回执原文摆出来，不替模型决定改去哪。
  for (const shop of closedShops) {
    if (shop === '') continue;
    const shopHits = recentReceipts.slice(-10)
      .filter((r) => r.includes(shop) && /还没开门[（(]营业\s*\d{1,2}:\d{2}/.test(r)).length;
    if (shopHits < 2) continue;
    mustFacts.push(`「${shop}」又撞了一次「还没开门」（共 ${shopHits} 次）：回执已把代价算清——走过去要花掉几十到几十分钟游戏时间，到了还得在门口干等同样久，蹲点并不免费。等到回执说的开门时间再来`);
  }

  // 真机 2026-11-29 冬25：festival leave 的回执是
  // 「成功：离开了节日，现在在 Farm，时间 22:10 ⏱ 用时 13 小时（09:10 → 22:10）」——
  // 节日里时间不走，但**离开的那一刻会直接跳到节日的结束时间**。
  // 全季 4 次离开里有 3 次一次跳过 12–13 小时（09:10/09:20 → 22:00）。
  // 也就是说「早退」不是省时间，而是把当天剩下的时间**全部作废**。
  if (/没有要主机开始的主活动/.test(last3Receipts)) {
    urgent.unshift('这个节日没有主活动；离开会跳到节日结束（实测一次跳 12–13 小时），别安排回去接着干');
  }

  if (/(?:仅限货真价实的冒险者|进不去\s*AdventureGuild|AdventureGuild[^\n]*进不去)/.test(`${last3Receipts}\n${stateRaw}`)) {
    urgent.push('公会门未开（需杀10史莱姆次日开）：勿再进 AdventureGuild，有信件先 close_menu({})');
  }

  if (bag !== null && !/[喷水]壶|Watering ?Can/i.test(bag)) {
    const farmSummary = /地点：Farm\b/.test(stateRaw) ? parseFarmSummary(stateRaw) : null;
    if ((farmSummary?.needsWater ?? 0) > 0 || /water_crops[\s\S]*没有水壶|没有水壶/.test(last3Receipts)) {
      urgent.push('背包缺“喷壶”（真名非“水壶”）：先 list_chests({}) 查箱再 take_items 取“喷壶”');
    }
  }

  if (bag !== null && !/十字镐|镐子|Pickaxe/i.test(bag)) {
    if (/地点：.*Mine/i.test(stateRaw) || /explore_mine[\s\S]*没有镐子|没有镐子/.test(last3Receipts)) {
      urgent.push('背包缺“十字镐”（真名非“镐子”）：下矿先回箱子取“十字镐”');
    }
  }

  if (bag !== null && !/锄头|Hoe/i.test(bag) && /till_area[\s\S]*没有锄头|没有锄头/.test(last3Receipts)) {
    urgent.push('背包缺“锄头”：先 list_chests({}) 查箱取“锄头”');
  }

  if (/这一层找不到楼梯，也没有能走到的石头了/.test(last3Receipts)) {
    urgent.push('本矿层无楼梯且无可达石头：立刻 travel_to({"location":"Mine"}) 重下电梯或离开');
  }

  // 真机 2026-11-29 冬24：同一天在书商那里进出了 **4 次**（08:50 / 12:00 / 13:40 / …），
  // 每次都 interact→dialogue→buy→「钱不够（单价 3000g，你只有 472g）」→close_menu，
  // Town↔Farm 反复跑（soak 记到 uiOpenClose=9、travelPingPong=2）。
  // 「钱不够」对**同一件商品**是确定性的：钱不变就永远买不起，反复进店只烧游戏时间。
  // same-blocker 有 钱不够 分支（key=单价），但它只在 section 里出现；这里做成即时提示。
  const poorHits = new Map<string, number>();
  for (const receipt of recentReceipts.slice(-10)) {
    const m = /钱不够[（(]单价\s*(\d+)\s*g[，,]\s*你只有\s*(\d+)\s*g[）)]/.exec(receipt);
    if (m !== null) {
      const key = `${m[1]}g`;
      poorHits.set(key, (poorHits.get(key) ?? 0) + 1);
    }
  }
  const cashNow = /金钱：(\d+)g/.exec(stateRaw)?.[1];
  for (const [price, times] of poorHits) {
    const priceNum = Number(price.replace('g', ''));
    // 现金已经够这件了说明事实变了（刚出货/交任务），这时不该再劝退
    const stillShort = cashNow === undefined || Number(cashNow) < priceNum;
    if (times >= 2 && stillShort) {
      normal.push(`同一价 ${price} 已 ${times} 次「钱不够」：别再进店（每次烧 20–40 分钟），先攒钱`);
      break;
    }
  }

  // 真机累计 64 次 / 19 天，且**集中在同一坐标**上反复重试：
  //   秋13 单日 17 次（06:00 起 07:00 连续 13 次）、秋11 单日 12 次、夏28 单日 7 次、夏27 4 次。
  // 回执「(69,16) 四周没有可以站的地方」是**该坐标的物理约束**，换相邻格/换动作都不会变；
  // same-blocker 要撞 2 次才提示，但同一轮里连续撞 13 次说明提示来得太晚。
  // 这里在最近 8 条里数同坐标次数，≥2 就当场说清。
  const noStandHits = new Map<string, number>();
  for (const receipt of recentReceipts.slice(-8)) {
    const m = /\((\d{1,3})\s*,\s*(\d{1,3})\)\s*四周没有可以站的地方/.exec(receipt);
    if (m !== null) {
      const at = `(${m[1]},${m[2]})`;
      noStandHits.set(at, (noStandHits.get(at) ?? 0) + 1);
    }
  }
  for (const [at, times] of noStandHits) {
    if (times >= 2) {
      mustFacts.push(`「${at}」${times} 次都没有可站处：这个点拿不到，换箱子或换获取方式`);
      break;
    }
  }

  // 真机累计 32 次 / 15 天（夏22 单日 7 次：06:00 两次、06:50、15:20、16:20、17:10、18:30）：
  // `dialogue` 回执「现在没有对话框」。这是**当下**的确定性事实（没人跟你说话），
  // 再调 dialogue 还是同一句；要跟人搭话该用 interact。按 §20 判据做即时提示。
  if (/现在没有对话框/.test(recentReceipts.slice(-10).join('\n'))) {
    mustFacts.push('「现在没有对话框」：对话已结束，dialogue 再调也是这句；找人说话用 interact');
  }

  if (/(?:走不到\([^)]+\)\s*旁边|穿过[^\n]*房门[^\n]*好感)/.test(last3Receipts)) {
    // 真机 2026-11-29 第2年春5 16:20 与春6 12:00 两次撞**同一个坐标** (13,7)：
    // 「走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）」，计划里两次都是「捡紫色短裤」。
    // 回执原文已经说明「清掉杂物也过不去」——这是该点的物理约束，不是杂物挡路。
    // 原提示放在 urgent 层且没写坐标，模型第二天又去同一格；这里提到 mustFacts 并点名坐标。
    const at = /走不到\(([^)]{1,12})\)\s*旁边/.exec(last3Receipts)?.[1] ?? '';
    mustFacts.push(at === ''
      ? '目标不可达/缺房门好感：立刻换目标，别反复 interact/move_to 原坐标'
      : `「${at}」走不过去（回执说清掉杂物也过不去，是这处的物理约束）：立刻换目标，同一个坐标再试还是一样；计划里若挂着它先 planUpdate.remove 并写 why`);
  }

  // 真机 2026-11-28 秋23：14:50-15:50 连续 4 次 clear_area（radius 5 → radius 6+include_trees → radius 5），
  // 每次都返回「区域内没有可以清理的东西」——农场秋末已收完，本来就没杂物可清。
  // 而上面「农场暂无耕地：有杂物先 clear_area」那条反而在鼓励它继续调。
  // 这里只陈述「刚清过且确实没有」这个已证事实。
  const emptyClears = recentReceipts.slice(-8)
    .filter((r) => /clear_area[\s\S]{0,40}区域内没有可以清理的东西/.test(r)).length;
  if (emptyClears >= 2) {
    urgent.push(`最近 ${emptyClears} 次 clear_area 都返回「区域内没有可以清理的东西」：这块地现在确实没有杂物，换尺寸/加 include_trees 也一样，别再清；要做别的事`);
  }

  // ── till_area 说「先 clear_area」、clear_area 说「没东西可清」= 互相甩锅 ────────
  // 真机 2026-11-29 第2年春7 12:50：连续 3 次 till_area 回执
  //   「先清理了区域里的杂物：区域内没有可以清理的东西。区域内没有可以开垦的空地：
  //    15 格有杂草、石头、树枝或长草（先 clear_area），4 格是不能开垦的地面」
  // 而同一时段 clear_area 回执是「区域内没有可以清理的东西」。
  // 两条回执**互相矛盾**：一边说有 15 格杂草要清，一边说没东西可清。
  // 模型于是 clear_area / till_area 来回试，白烧时间。
  //
  // 真实情况多半是：**clear_area 的范围没覆盖 till_area 要开垦的那几格**，
  // 或者那几格是「不能开垦的地面」（路/水/房子旁）。回执已经把格数写清楚了。
  // 这里只陈述这个矛盾与两个真实数字，不替模型选动作。
  const tillWantsClear = /先清理了区域里的杂物[\s\S]{0,160}?(\d+)\s*格有杂草[^\n]{0,80}?(\d+)\s*格是不能开垦/.exec(recentReceipts.slice(-10).join('\n'));
  const clearSaysNothing = /clear_area[\s\S]{0,40}区域内没有可以清理的东西/.test(recentReceipts.slice(-10).join('\n'));
  if (tillWantsClear !== null && clearSaysNothing) {
    const weeds = tillWantsClear[1] ?? '';
    const blocked = tillWantsClear[2] ?? '';
    mustFacts.push(`两条回执在互相甩锅：till_area 说「${weeds} 格有杂物要先 clear_area」，clear_area 却说「没有可以清理的东西」——多半是清的范围没覆盖要开垦的那几格，或那 ${blocked} 格是不能开垦的地面（路/水/房子旁）。别再 clear_area/till_area 来回试，先换个位置开垦`);
  }

  if (/背包满了，地上的[\s\S]*捡不起来/.test(last3Receipts)) {
    urgent.push('背包0空位无法捡矿：先回 Farm 调 tidy_backpack({"purpose":"mine"}) 或存/出货腾格');
  }

  if (/还没认识[^\n]*先用\s*interact/.test(last3Receipts)) {
    urgent.push('还没认识该村民：先调 interact({"npc":"村民名"}) 打招呼再送礼');
  }

  if (/(?:圆石\s*\(\s*\d+\s*,\s*\d+\s*\)|你的十字镐不够坚硬|从“圆石”变为“圆石”)/.test(last3Receipts)) {
    urgent.push('大圆石当前镐等级敲不开、clear_area 也清不动：立刻放弃圆石/矮人路线，改做别的');
  }

  // 真机 2026-11-28 秋26–秋27：熔炉连回「(69,15) 的熔炉是空的：要放材料就用 interact
  // 带上 item」，模型下一次才补上 item。只要最近一条回执点名这条，就把正确的调用形状
  // 直接摊出来（只陈述回执要求，不替模型选材料）。回执没给坐标时不提示，不编造坐标。
  const emptyMachine = /\((\d{1,3})\s*,\s*(\d{1,3})\)\s*的[^\n：:]{1,8}是空的[\s\S]{0,30}带上\s*item/.exec(last3Receipts);
  if (emptyMachine !== null) {
    urgent.push(`设备是空的不是缺料：interact 要带 item，如 {"x":${emptyMachine[1]},"y":${emptyMachine[2]},"item":"铜矿石"}（熔炉还需背包里有煤炭）；不带 item 再按多少次都是同一句`);
  }

  // 真机 2026-11-28 冬2 17:50：状态提示「地上有 2 处扭动的蚯蚓…要用锄头挖：use_tool tool=hoe x= y」，
  // 模型直接 use_tool(hoe, 19,89)（人在 (10,86)，隔着好几个格），回执「目标从“空地”变为“空地”」——
  // BWF 的 use_tool 是**原地挥动**，不负责走过去，隔远了就是空挥耗体力。
  const artifactHint = /地上有\s*\d+\s*处扭动的[“"]?蚯蚓/.test(stateRaw);
  if (artifactHint) {
    urgent.push('要挖的蚯蚓/远古斑点得先 move_to 到它**相邻格**，再 use_tool({"tool":"hoe","x":..,"y":..})；隔着好几格直接 use_tool 会空挥（回执是「空地变空地」）且照样耗体力');
  }

  // 真机 2026-11-28 冬6 20:00：模型连做三轮 open_shop → close_menu，第 4 轮才 buy，
  // 结果 buy 报「没有打开商店，先用 open_shop」——它把商店关掉再去买。
  // 每轮开合都真实消耗游戏时间（当晚 20:20 才睡、还被扣了 875g）。
  // 只陈述「现在商店是开着的」这个客观状态，不指定买什么。
  const lastOpenShop = [...recentReceipts].reverse().find((r) =>
    /COMPLETED\s+open_shop|已打开商店|商店界面（/.test(r));
  const lastCloseAfterOpen = lastOpenShop === undefined
    ? false
    : recentReceipts.slice(recentReceipts.indexOf(lastOpenShop) + 1)
      .some((r) => /COMPLETED\s+close_menu|已关闭/.test(r));
  const stillOpen = lastOpenShop !== undefined
    && !lastCloseAfterOpen
    && /商店界面/.test(lastOpenShop);
  if (stillOpen) {
    urgent.push('商店现在是开着的：要买东西直接 buy({"item":"...","count":N})，买完再 close_menu；先关掉再 buy 会报「没有打开商店，先用 open_shop」');
  }

  // 真机 2026-11-28 冬7 16:20：模型连续两次 give_gift 送背包里根本没有的东西
  // （「鱼肉」「番红花」），回执两次都写「背包里没有可以送人的 X。背包里能用的有：…」。
  // 它显然在按「这个人最爱什么」挑礼物，却没核对背包。
  // 这里把回执里已经列出的可选物品直接摊出来（不指定送哪个，只陈述背包事实）。
  const giftMiss = /背包里没有可以送人的[“"「]([^”"」]{1,20})[”"」][。\s]*背包里能用的有[：:]\s*([^\n]{1,80})/.exec(last3Receipts);
  if (giftMiss !== null) {
    const tried = giftMiss[1] ?? '';
    const available = (giftMiss[2] ?? '').slice(0, 60);
    urgent.unshift(`送礼前先核对背包：刚试的「${tried}」不在背包里。背包现在能送的只有：${available}。要么从这几样里挑他喜欢的（gift_info 查），要么先去拿到想要的礼物`);
  }

  // ── gift_info 的「最爱」清单 × 背包 = 可直接算出的「送哪一件白搭」 ────────────
  // 真机 2026-11-29 第2年春7 16:20（刘易斯生日）：
  //   gift_info 回执：「最爱：蔬菜杂烩、琉璃山药、秋日恩赐、绿茶、辣椒」
  //              「背包里他不喜欢的：木材、石头、土豆种…」
  //   give_gift(蔬菜杂烩) → 失败：背包里没有可以送人的"蔬菜杂烩"
  //   give_gift(花椰菜种子) → 失败：刘易斯不喜欢花椰菜种子，掉 160 点（生日 8 倍）
  //
  // 模型的行为**完全合理**：它照着「最爱」挑了蔬菜杂烩，但背包里没有。
  // 真正的问题：**回执把「最爱」和「背包里他不喜欢的」都列出来了，却没人把两份清单比一次**。
  // 比出来的结论是确定性的：他最爱的这几样一件都不在背包里，而背包里的东西他都不喜欢
  // → 这次送礼注定白跑（生日还是 8 倍）。
  const giftInfoM = /gift_info[\s\S]{0,400}?最爱[：:]\s*([^\n]{1,120}?)(?=\s*喜欢[：:]|\s*讨厌[：:]|\s*背包里|\s*$)/
    .exec(recentReceipts.slice(-8).join('\n'));
  const dislikesInBagM = /背包里他不喜欢的[：:]\s*([^\n]{1,120})/.exec(recentReceipts.slice(-8).join('\n'));
  if (giftInfoM !== null && dislikesInBagM !== null && bag !== null) {
    const loved = String(giftInfoM[1]).split(/[、,，]/).map((s) => s.trim()).filter((s) => s !== '');
    const dislikedNames = String(dislikesInBagM[1]).split(/[、,，]/).map((s) => s.trim()).filter((s) => s !== '');
    // 「最爱」里一件都不在背包，且「背包里他不喜欢的」有交集 → 这次送礼白搭
    const lovedMissing = loved.filter((l) => !inBag(l));
    const bagAllDisliked = dislikedNames.some((d) => inBag(d));
    if (loved.length > 0 && lovedMissing.length === loved.length && bagAllDisliked) {
      const bagList = dislikedNames.filter((d) => inBag(d)).slice(0, 4);
      // 真机 2026-11-29 第2年春10 09:00（文森特生日）：`gift_info` 回执**已经明写**
      // 「背包里他不喜欢的：蒲公英、蒲公英、山洞萝卜」，8 秒后模型照样
      // `give_gift(蒲公英 银星)` → 「文森特不喜欢蒲公英，掉 160 点（生日 8 倍）」。
      // 上一版文案把「最爱都缺货」放在前面，把「哪几件不能送」埋在中间长句里，
      // 110+ 字读下来重点被冲淡。改成**先点名不能送的**，再讲最爱缺货与结论。
      const hateList = /背包里他讨厌的[：:]\s*([^\n]{1,120})/.exec(recentReceipts.slice(-8).join('\n'));
      const hatedInBag = hateList === null ? [] : String(hateList[1]).split(/[、,，]/).map((s) => s.trim()).filter((s) => s !== '' && inBag(s)).slice(0, 4);
      const vetoParts: string[] = [];
      if (bagList.length > 0) vetoParts.push(`「${bagList.join('、')}」是他明确不喜欢的`);
      if (hatedInBag.length > 0) vetoParts.push(`「${hatedInBag.join('、')}」是明确讨厌的`);
      const isBirthday = /生日/.test(recentReceipts.slice(-8).join('\n'));
      // **必须排到 mustFacts 最前**（第 32 笔，真机 2026-11-29 第2年春14 09:00）：
      // 这条提示本来就在上下文里（内容完全正确、还点名了苔藓），但它排在
      // 「现在没有对话框」这类低价值提示**后面** → 模型照样送了苔藓，赔 160 点。
      // 与第 22 笔（合成缺口被预算挤掉）同源：不是没有提示，是**排在了后面**。
      // 生日 8 倍代价是最贵的一类确定性否定，优先级必须最高。
      mustFacts.unshift(`不能送${vetoParts.length > 0 ? '：' + vetoParts.join('，') : ''}——送了就是赔好感${isBirthday ? '（生日 8 倍）' : ''}。他最爱「${loved.join('、')}」，背包里一件都没有：先弄到其中一样再送，弄不到这次就别送，别在背包里挨个试`);
    }
  }

  // ── gift_info 的「背包里他喜欢的」= 回执直接给出的**可送清单** ──────────────
  // 真机 2026-11-29 第2年春14 09:00（海莉生日）：
  //   gift_info 回执**第一段就写了**「背包里他喜欢的：紫水晶」
  //                「背包里他不喜欢的：石头、蒲公英、韭葱、煤炭」
  //   give_gift(黄水仙) → 失败：背包里没有可以送人的"黄水仙"
  //   give_gift(苔藓)   → 失败：海莉不喜欢苔藓，掉 160 点（生日 8 倍）
  //
  // 前面第 21/26 笔只读了「最爱」与「背包里他不喜欢的」两段，
  // **漏掉了「背包里他喜欢的」这一段** —— 而它恰恰是回执里唯一直接说「这件能送」的清单。
  // 模型两次都从「喜欢」的长列表里挑（黄水仙、苔藓），却没看到回执已经点名紫水晶。
  //
  // 这里只做一件事：把回执点名的那几件**原样摊开**（不指定送哪一件 —— 那是模型的事）。
  const likedInBagM = /背包里他喜欢的[：:]\s*([^\n]{1,120})/.exec(recentReceipts.slice(-8).join('\n'));
  if (likedInBagM !== null) {
    const likedInBag = String(likedInBagM[1]).split(/[、,，]/).map((s) => s.trim()).filter((s) => s !== '');
    if (likedInBag.length > 0) {
      // 已经说过同一件事就不重复（mustFacts 按加入顺序拼，重复会白占 240 字预算）
      const said = mustFacts.some((m) => likedInBag.some((l) => m.includes(l)));
      if (!said) {
        mustFacts.push(`回执点名「背包里他喜欢的：${likedInBag.join('、')}」——这是他**现在就能收下**的那件；从「喜欢」的长清单里随便挑一件多半不在背包里（会白跑），要送就从这份清单里选`);
      }
    }
  }

  // 真机 2026-11-28 冬12 07:00：give_gift 回执「乔迪不喜欢花椰菜种子，送了好感会掉 20 点，没有送。
  // 背包里可以换：喜欢：紫水晶。真要这么做就再调用一次并传 force=true」。
  // 回执已经把「他喜欢什么」直接给出来了，模型却在下一轮继续凭印象挑礼物。
  // 这里把回执给出的偏好摊开（只陈述事实，不指定送哪一件）。
  const giftPref = /背包里可以换[：:]\s*喜欢[：:]\s*([^\n。]{1,40})/.exec(last3Receipts);
  if (giftPref !== null) {
    const liked = (giftPref[1] ?? '').trim().slice(0, 40);
    if (liked !== '') {
      urgent.unshift(`回执刚给出这个人的偏好：喜欢「${liked}」。送对了才有好感，送错的会掉好感（回执说「没有送」）；不确定就先 gift_info({"npc":"..."}) 查他喜欢什么，别凭印象挑`);
    }
  }

  // 真机 2026-11-29 冬28（同一构建第二轮）：07:00 与 09:20 两次 give_gift 都被拒
  // 「乔迪不喜欢花椰菜种子，送了好感会掉 20 点，没有送。背包里可以换：喜欢：紫水晶」，
  // 09:30 第三次才撞「今天已经给他送过礼了」。同一件被拒的东西在 2.5 小时内撞了 3 次。
  //
  // 判据：同 NPC + 同物品的「不喜欢」拒绝是**确定性事实**（偏好不会因为再试一次而变），
  // 所以按 §20 判据一做成即时提示，且把回执已给出的偏好一并摊开（不指定该送什么）。
  const disliked = new Map<string, { npc: string; item: string; liked: string; times: number }>();
  for (const receipt of recentReceipts.slice(-10)) {
    const m = /([^\s：:，。]{1,12})\s*不喜欢\s*([^\s，。]{1,20})[，,][^\n]{0,40}?没有送/.exec(receipt);
    if (m === null) continue;
    const npc = m[1] ?? '';
    const item = m[2] ?? '';
    if (npc === '' || item === '') continue;
    const liked = /背包里可以换[：:]\s*喜欢[：:]\s*([^\n。]{1,30})/.exec(receipt)?.[1]?.trim() ?? '';
    const key = `${npc}\u0000${item}`;
    const prev = disliked.get(key);
    disliked.set(key, { npc, item, liked: liked !== '' ? liked : (prev?.liked ?? ''), times: (prev?.times ?? 0) + 1 });
  }
  for (const { npc, item, liked, times } of disliked.values()) {
    if (times >= 2) {
      const hint = liked !== ''
        ? `「${npc}」已经 ${times} 次拒收「${item}」（回执说他不喜欢）：再送还是同一结果，这个礼物作废。回执给出他喜欢「${liked}」——要么换这件，要么先 gift_info 查清楚再送`
        : `「${npc}」已经 ${times} 次拒收「${item}」（回执说他不喜欢）：再送还是同一结果，先换别的礼物或 gift_info 查他喜欢什么`;
      mustFacts.push(hint);
      break;
    }
  }

  // ── 刚被拒的那一件本身就该作废（不要求撞两次） ─────────────────────────────
  // 真机 2026-11-29 第2年春7 11:00 与 12:10：连续两次 `give_gift(木材)` 给刘易斯，
  // 两次都被拒（「刘易斯不喜欢木材」）。第 13 笔的生日提示只说了「别再拿背包里剩下的挨个试」，
  // **没有点名「木材这件已经作废」** → 模型下一次还是拿木材。
  //
  // 判据：回执里出现「X 不喜欢 Y … 没有送」——**这本身就是确定性事实**（偏好不会变），
  // 不必等第二次；第二次只是佐证。这里把「人 + 物 + 回执给的偏好」一次讲清。
  const lastReject = /([^\s：:，。]{1,12})\s*不喜欢\s*([^\s，。]{1,20})[，,][^\n]{0,60}?没有送/.exec(
    recentReceipts[recentReceipts.length - 1] ?? '',
  );
  if (lastReject !== null) {
    const npc = String(lastReject[1]);
    const item = String(lastReject[2]);
    const liked = /背包里可以换[：:]\s*喜欢[：:]\s*([^\n。]{1,30})/.exec(recentReceipts[recentReceipts.length - 1] ?? '')?.[1]?.trim() ?? '';
    const already = [...disliked.values()].some((d) => d.npc === npc && d.item === item && d.times >= 2);
    if (!already) {
      mustFacts.push(liked !== ''
        ? `刚被拒的是「${item}」：「${npc}」不喜欢它（回执：他喜欢「${liked}」）。这件作废了，别再送它；下一件先对照这个偏好挑`
        : `刚被拒的是「${item}」：「${npc}」不喜欢它。这件作废了，别再送它；要送先用 gift_info 查他喜欢什么`);
    }
  }

  // 真机 2026-11-29 第2年春4 14:00（肯特生日）：模型连着试了 3 次 give_gift
  // （铅棒 → 不在背包；炸弹 → 「肯特不喜欢炸弹，送了好感会掉 160 点（今天是他生日，8 倍），没有送」；
  //  花椰菜 → 不在背包），一轮里撞三种不同结果。
  //
  // 「生日 8 倍」让好感惩罚从 -20 变成 **-160**，这不是普通的偏好问题：
  // 上面的「同 NPC+同物品 ≥2 次」判据要求撞两次，但这里**一次就够**——
  // 回执已经把倍数与后果算好了，再试一件同样被拒的东西就要再赔 160 点。
  const birthdayReject = /([^\s：:，。]{1,12})\s*不喜欢\s*([^\s，。]{1,20})[，,][^\n]{0,40}?掉\s*(\d+)\s*点[^\n]{0,20}今天是他生日[，,]?\s*(\d+)\s*倍/.exec(recentReceipts.slice(-10).join('\n'));
  if (birthdayReject !== null) {
    const who = birthdayReject[1] ?? '';
    const item = birthdayReject[2] ?? '';
    const loss = birthdayReject[3] ?? '';
    const mult = birthdayReject[4] ?? '';
    // 已经撞过 ≥2 次的就交给上面那条（避免两句话讲同一件事）
    const alreadyRepeated = [...disliked.values()].some((d) => d.npc === who && d.item === item && d.times >= 2);
    if (!alreadyRepeated) {
      mustFacts.push(`今天是「${who}」生日（好感 ${mult} 倍）：「${item}」他不喜欢，回执算出会掉 ${loss} 点且没有送出去。生日当天送错的代价是平时的 ${mult} 倍——别再拿背包里剩下的东西挨个试，先用 gift_info 查他喜欢什么，或者干脆不送`);
    }
  }
  // 回执自己说「背包里没有他不讨厌的礼物，先用 gift_info」→ 把这条原样传达，
  // 免得模型继续从背包里挑下一件去试（每试一件都可能赔一次 8 倍）。
  if (/背包里没有他不讨厌的礼物[，,]?\s*先用\s*gift_info/.test(recentReceipts.slice(-10).join('\n'))) {
    mustFacts.push('回执说「背包里没有他不讨厌的礼物」：现在背包里没有任何一件能安全送给这个人，继续挑只会一件件撞拒收——先 gift_info 查他喜欢什么，或先不送');
  }

  // 真机 2026-11-28 冬15 08:00–08:50：模型传 give_gift({"npc":"乔迪","item":"花椰菜"})，
  // 回执却是「送给 乔迪 一个 **花椰菜种子**（他不喜欢），好感 -20」——它要送的是**交任务用的
  // 花椰菜**，实际送出的是**花椰菜种子**。
  //
  // 根因在 BWF 侧 `Util.FindItemIndex`（Util.cs:188-199）：先精确匹配 DisplayName，
  // 不中再走**子串匹配** `DisplayName.Contains(spec)`。「花椰菜种子」包含「花椰菜」→ 命中。
  // 于是送错东西、掉好感、任务物品也没交出去，而模型以为自己在送花椰菜。
  //
  // 不能改 Mod（外部依赖），但可以在提示层把这条机制说清楚，并让它自己去核对
  // 回执里的**实际送出物名**与**背包里的精确名**（状态里有完整背包，含品质后缀）。
  const giftSent = /送给\s*([^\s，。]{1,12})\s*一个\s*([^\s（(，。]{1,24})/.exec(last3Receipts);
  if (giftSent?.[2] !== undefined && bag !== null) {
    const sentName = giftSent[2];
    const giftReq = /give_gift[^\n]{0,120}"item"\s*:\s*"([^"]{1,24})"/.exec(recentReceipts.join('\n'));
    const wanted = giftReq?.[1] ?? '';
    // 只在「请求名与送出名不同、且送出名包含请求名」时提示，避免把正常同义词也报出来
    if (wanted !== '' && sentName !== wanted && sentName.includes(wanted)) {
      const exactInBag = new RegExp(`^\\s*(?:\\d+:\\s*)?${wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s|$|（)`, 'm').test(bag);
      urgent.unshift(`注意：你请求送「${wanted}」，实际送出的是「${sentName}」——工具会用**子串匹配**，而「${sentName}」包含「${wanted}」就被选中了。${exactInBag ? `背包里确实有精确的「${wanted}」，要送它得把 item 写成完整名字` : `背包里没有精确的「${wanted}」`}。送错东西会掉好感，交任务也可能没交上`);
    }
  }

  // 真机 2026-11-29 冬19：09:00 与 16:30 两次 give_gift 都撞「这周已经给 乔迪 送了 2 次，
  // 下周一再送」——**间隔 7.5 小时**，超出 same-blocker 的最近 12 条窗口，所以那条门槛抓不到。
  // 而当天计划里一直挂着「带花椰菜交给乔迪」，说明计划与「本周已送满」这个事实脱节。
  //
  // 这条事实是**持续有效**的（整周都成立），所以做成 state-hints 的常驻提示：
  // 只要最近回执里出现过「这周已经给 X 送了 N 次」，就持续提醒到它自然过周。
  const weeklyGift = /这周已经给\s*([^\s，。]{1,12})\s*送了\s*(\d+)\s*次[^\n]{0,20}下周一再送/.exec(recentReceipts.join('\n'));
  if (weeklyGift !== null) {
    const who = weeklyGift[1] ?? '';
    urgent.push(`「${who}」这周的送礼次数已用完（回执说下周一再送，生日当天例外）：本周别再给他送礼，把计划里那条标成「本周做不到」或直接删掉；想让好感涨可以换成每天聊天/送别人`);
  }

  // 真机数据（春1–冬22 共 62 次送礼失败里 12 次是这条）：「今天已经给 乔迪 送过礼了，
  // 每人每天只能送一次」。它同样是**整天有效**的持续性事实，但 same-blocker 要撞 2 次
  // 才提示，而两次之间常隔 6+ 小时（冬9 10:00 与 16:30、冬12 16:30 两次），
  // 早就掉出「最近 12 条回执」窗口。这里按 §20 判据做成 state-hints 常驻提示。
  const dailyGift = /今天已经给\s*([^\s，。]{1,12})\s*送过礼了[^\n]{0,20}每人每天只能送一次/.exec(recentReceipts.join('\n'));
  if (dailyGift !== null) {
    const who = dailyGift[1] ?? '';
    mustFacts.push(`「${who}」今天已收过礼（回执：每人每天一次）：别再送，计划顺延明天`);
  }

  // 真机 2026-11-29 冬18 11:00→11:40：explore_mine 撞「没有镐子，没法在矿洞里敲石头」，
  // 紧接着 take_items 去箱子里找 —— 而镐子**正在 Clint 那里升级**，箱子里当然没有，白跑一趟。
  //
  // same-blocker 那条门槛要撞 2 次才提示，但「没有镐子」是**确定性状态**（一次就够），
  // 而且它会导致后面一连串白跑（找箱子、砍树、锄地）。这里做成即时提示。
  if (/没有镐子[^\n]{0,20}没法在矿洞里敲石头|升级期间这件工具不能用|正在铁匠铺升级/.test(last3Receipts)) {
    urgent.unshift('镐子现在不在你手上（正在 Clint 那里升级，回执说 2 天后才能领）：别去箱子里找、也别再调 explore_mine。这几天把体力用在不需要镐子的事上（钓鱼、送礼、采集、交任务），到日子去铁匠铺 upgrade_tool 领回来');
  }

  // 真机 2026-11-28 冬7 11:40：explore_mine 长动作执行中，模型连发 3 次 fight，
  // 回执分别是「上一个动作（explore_mine…）还在执行」+ 被 repeat-guard 拦住的后两次。
  // 拦住是对的，但白白浪费两轮决策。状态里其实已经写着「正在执行」——直接把可选项摊开。
  const running = /【正在执行】\s*([A-Za-z_]+)\s*已经执行\s*(\d+)\s*分\s*(\d+)\s*秒/.exec(stateRaw);
  if (running !== null) {
    urgent.unshift(`现在有长动作在跑：${running[1]} 已执行 ${running[2]} 分 ${running[3]} 秒。它没结束前别的动作都会被拒——要么等它结束（结果会出现在 get_state 最前面），要么 cancel_action({}) 主动中止；别在这个窗口里发新动作`);
  }

  if (/地点：Farm\b/.test(stateRaw)) {
    const farm = parseFarmSummary(stateRaw);
    const isWinter = /时间：第\d+年冬\d+日/.test(stateRaw);
    const hasDeadCrops = /枯死作物\s*[1-9]\d*\s*株/.test(stateRaw);
    const hasCropLines = /生长中：[^\n]*?x\d+|农田：[^\n]*?作物\s*[1-9]\d*|可收获\s*[1-9]\d*\s*株/.test(stateRaw);
    const anyCropOnFarm = (farm.cropCount ?? 0) > 0 || hasCropLines;
    const allWatered = (farm.needsWater === 0 || (farm.needsWater === null && anyCropOnFarm))
      && !/需要浇水\s*[1-9]\d*\s*株/.test(stateRaw);
    const lastReceipt = recentReceipts[recentReceipts.length - 1] ?? '';
    const justConfirmedNoWater = /water_crops\s*[:：].*(?:这里(?:（Farm）)?没有需要浇水的作物|还剩\s*0\s*株没浇)/.test(lastReceipt);
    if (hasDeadCrops) {
      urgent.push('田里有枯死作物（保留已耕土）：先 clear_area({"radius":6}) 或镰刀清除再播种');
    } else if (isWinter && !anyCropOnFarm) {
      // 真机 2026-11-28 冬1 06:00：冬季第一天模型仍排「翻地清农场地基、攒50木材」，
      // 调 till_area(62,18..66,20) 被回执挡回（冬季户外无法开垦/播种）。这是季节硬约束，
      // 与「有杂物先 clear_area」那条相互矛盾，必须点明否则会一直试。
      urgent.push('现在是冬季：户外耕地无法开垦也无法播种（温室除外），别在农场调 till_area/plant_seeds；把体力用在矿洞/钓鱼/送礼/社区中心');
    } else if (!anyCropOnFarm && (farm.emptyTilled ?? 0) === 0 && parseSeedInventory(stateRaw).length > 0) {
      urgent.push('农场暂无耕地：有杂物先 clear_area({"radius":5})，首次开垦须给矩形 x1,y1,x2,y2（如 {"x1":62,"y1":18,"x2":66,"y2":20}）');
    } else if ((anyCropOnFarm && allWatered) || (justConfirmedNoWater && farm.needsWater === null)) {
      urgent.push('农场当前 0 株待浇水（今日已浇透，直接把浇水计划标 done，勿重复 water_crops，忽略未解锁的 IslandWest）');
    }
  }

  if (healthM?.[1] !== undefined && healthM[2] !== undefined) {
    const hp = Number(healthM[1]);
    const hpMax = Number(healthM[2]);
    if (hpMax > 0 && hp / hpMax <= 0.43) {
      // 只有状态里明确标注会回血的食物才推荐用来回血；
      // 「[可食用 +25体力]」这类只回体力的采集物不能当回血手段（真机秋10 黑莓实测）。
      const healers = bag !== null ? listHealingNames(bag) : [];
      if (healers.length > 0) {
        urgent.push(`生命仅 ${hp}/${hpMax}：背包有明确回血的食物，可 eat({"item":"${healers[0]}"}) 补血`);
      } else {
        const staminaOnly = bag !== null ? listEdibleNames(bag) : [];
        const note = staminaOnly.length > 0
          ? `；背包里的 ${staminaOnly.slice(0, 2).join('、')} 只标了回体力，吃了血量不涨`
          : '';
        // 真机 2026-11-28 秋18 08:40：两条提示打架——我们注入「别把 fight 当回血手段，
        // 先 travel_to 撤离」，而 BWF 的回执同一行写着「⚠ 附近有 3 只怪…先用 fight 清掉再干别的；
        // 生命低又没有回血食物就撤退」。模型夹在中间，血量从 46 一路掉到 35。
        // 「先用 fight 清掉」是 BWF 对被怪卡住时的通用提醒，在血量已经撑不住时不成立，
        // 这里把两条的优先级说清（仍是陈述事实，不替模型选动作）。
        urgent.push(`生命仅 ${hp}/${hpMax} 且没有明确回血的食物${note}：别把 fight 当回血手段，先 travel_to 撤离或去商店买吃的（回执里那句「先用 fight 清掉」是常规提醒，血量撑不住时硬打只会继续掉血）`);
      }
      // 真机 2026-11-28 秋17 13:40：生命 50/120（41.7%）时仍在矿洞 53 层，
      // 因为 explore_mine 是一次挖好几层的长动作——提示只在批次结束后才看得到，
      // 中途血量掉了也没人管。这里把「下一批少挖几层」这条定量事实说清楚。
      if (/地点：Mine\b|矿洞第\s*\d+\s*层/.test(stateRaw)) {
        urgent.push(`你正在矿洞里且血量偏低：explore_mine 一次挖多层时中途不会再提示血量，下一批把 levels 收到 1~2 层，掉了就上来`);
      } else if (healers.length === 0
        && Number.isFinite(clockMinutes) && clockMinutes >= 6 * 60 && clockMinutes < 18 * 60) {
        // 真机 2026-11-28 秋19：血量 44/120 时连续 3 次下矿，每次回执都是
        // 「从第 45 层下到第 45 层（下了 0 层），敲了 0 块石头…停下原因：生命只剩 44/120，赶紧撤退」，
        // 白耗 10 分 / 1 小时游戏时间。血量已经低于「进矿就撤」的线，路程与电梯全白跑。
        // 只白天给：深夜该说的是睡觉，不是别下矿（真机会被这条挤掉「立刻 sleep」）。
        urgent.push(`这种血量下矿，explore_mine 第一次受伤就会停下（真机实测敲 0 块就撤），路程和电梯全白跑：先补血或改做不接触怪的事`);
      }
      // 真机 2026-11-28 冬5 12:20-12:30：生命 49/125、背包无回血食物时，
      // 先 fight（回执「挥了 0 下，打倒 0 只，赶紧撤退」），紧接着又 explore_mine
      // （回执「从第 5 层下到第 5 层，敲了 0 块，停下原因：生命只剩 49/125」）——
      // 两条都是「一进去就撤」，白耗两次 10 分钟。
      // 这里把「同一个缺口连着换工具也一样」说成一条明确事实，比分别说两条更管用。
      if (healers.length === 0 && Number.isFinite(clockMinutes)) {
        const justWithdrew = recentReceipts.slice(-4).some((r) =>
          /赶紧撤退|停下原因：生命只剩|挥了\s*0\s*下|敲了\s*0\s*块[\s\S]{0,40}生命只剩/.test(r));
        if (justWithdrew) {
          // 240 字预算是从后截断的：这条必须放最前面，否则会被挤掉（真机反复验证过）。
          urgent.unshift(`刚刚已经有一次「一进去就撤」了（生命 ${hp}/${hpMax} 且背包无回血食物）：换 fight / explore_mine / 换层数结果都一样。先解决回血来源（商店买/回家做饭/等第二天），再谈下矿`);
        }
      }
    }
  }

  if (staminaM?.[1] !== undefined && staminaM[2] !== undefined && bag !== null) {
    const stamina = Number(staminaM[1]);
    const staminaMax = Number(staminaM[2]);
    // 真机 2026-11-28 秋28：回执里出现「⚠ 筋疲力尽了（体力 -16）：跑不动，只能慢走（速度不到平时
    // 一半，回家要…）」——体力已经**透支**，回家都走不快，最后 13:40 就被迫收工。
    // 原来的提示只在 stamina<=50 时给，等于「撞墙了才提醒」。这里提前一档（<=25%）说明余量，
    // 只陈述体力与后果，不指定该做什么。
    const ratio = staminaMax > 0 ? stamina / staminaMax : 1;
    if (stamina <= 0) {
      urgent.push(`体力已经透支（${stamina}/${staminaMax}）：再耗会「筋疲力尽」只能慢走，回家都变慢。这是今天最后一次能安全收工的窗口`);
    } else if (ratio <= 0.25 && stamina > 50) {
      urgent.push(`体力只剩 ${stamina}/${staminaMax}（约 ${Math.round(ratio * 100)}%）：留够走回家/收工的余量；clear_area/explore_mine/hoe/axe 会被前置校验拦截`);
    }
    if (stamina <= 50) {
      const edibles = listEdibleNames(bag);
      if (edibles.length > 0) {
        urgent.push(`体力仅 ${stamina}：可 eat({"item":"${edibles[0]}"})${edibles.length > 1 ? ` 等(${edibles.slice(1, 2).join('、')})` : ''}`);
        // 真机 2026-11-29 冬20：背包只有绿藻（每次 +13 体力），模型边挖边吃，
        // 体力 270 → 24 → 37 → 14 → 27，越吃越少，最后 17:30 被迫收工。
        // 低效食物（+≤20）撑不起连续下矿——这里把「总量够不够」算给它看。
        const gains = bag.match(/\+(\d+)\s*体力/g)?.map((s) => Number(/(\d+)/.exec(s)?.[1] ?? '0')) ?? [];
        const perEat = gains.length > 0 ? Math.max(...gains) : 0;
        const inMine = /地点：Mine\b|矿洞第\s*\d+\s*层/.test(stateRaw);
        if (inMine && perEat > 0 && perEat <= 20 && stamina <= 60) {
          urgent.unshift(`你背包里能吃的每份只回 ${perEat} 体力，而挖矿/打怪掉得比这快：边挖边吃撑不了多久（这次就是这么耗到 ${stamina} 的）。要么现在就上去（回 Farm/商店换更顶饱的），要么这轮少挖几层、把体力留够回家的余量`);
        }
      } else {
        // 真机 2026-11-28 秋8：06:50 就调了 sleep({"force":true}) 把整白天睡掉。
        // sleep 会跳过整天，凌晨/深夜才是它的位置；白天体力低应先做零耗体事或找吃的。
        const earlyDay = Number.isFinite(clockMinutes) && clockMinutes >= 6 * 60 && clockMinutes < 17 * 60;
        urgent.push(earlyDay
          ? `体力仅 ${stamina} 且无[可食用]食物，别调 eat！现在是白天（${clockLabel(clockMinutes)}），sleep 会把整天睡掉：先做零耗体事（town/forest forage 找大葱韭葱、找未认识村民 interact、read_mail、整理箱子），或去商店买吃的`
          : `体力仅 ${stamina} 且无[可食用]食物，别调 eat！做零耗体事（town/forest forage 或找未认识村民 interact），或 sleep({"force":true}) 收工`);
      }
    }
  }

  if (free?.[1] !== undefined && Number(free[1]) <= 3) {
    const slots = Number(free[1]);
    if (/地点：Farm\b/.test(stateRaw) && chest === '') {
      const chestStatus = chestSectionPresent(stateRaw);
      const wood = parseWoodCount(bag);
      if (chestStatus === 'empty' && wood !== null && wood < 50) {
        urgent.push(`剩 ${slots} 格、无箱且木材 ${wood}/50：别调 tidy_backpack 或 craft(Chest)，先 ship_items 或 axe 砍树`);
      } else if (chestStatus === 'empty' && wood !== null && wood >= 50) {
        urgent.push(`剩 ${slots} 格且木材已有 ${wood}/50：可 craft({"recipe":"Chest"}) 再 place_item({"item":"Chest"})`);
      } else if (slots <= 2) {
        urgent.push(`农场仅剩 ${slots} 格：可用 ship_items 出货，或满 50 木材造箱`);
      }
    } else if (slots <= 2) {
      normal.push(`背包只剩 ${slots} 个空位：先整理/出货再进货`);
    }
  }

  // 真机 2026-11-28 秋24 12:50：背包空位 0 就下矿（explore_mine levels:10），
  // 敲了 20 块石头，地上的矿石/宝石全都捡不起来，一趟白跑。
  // 上面的「满背包」提示只在「在农场」时才出，矿洞里 slots=0 完全没人管。
  if (free?.[1] !== undefined && Number(free[1]) === 0
    && /地点：(?:Mine|UndergroundMine\d*)\b|正在执行[^\n]*explore_mine/.test(stateRaw)) {
    urgent.push('背包 0 空位还在矿洞里：敲下来的矿石/宝石会捡不起来、直接留在地上。先回农场 tidy_backpack 或存箱腾格，再下来挖');
  }

  if (Number.isFinite(clockMinutes)) {
    const weekday = parseWeekday(stateRaw);
    // 真机 2026-11-28 秋8：06:50 调了 sleep({"force":true})，把整白天睡掉、当天空手结束。
    // sleep 跳过整天，白天（06:00–17:00）用它等于白丢一整天，深夜才是它的位置。
    if (clockMinutes >= 6 * 60 && clockMinutes < 17 * 60) {
      // 泛泛提醒（不是刚撞出来的事实）：只在预算有余时进，否则会把
      // 「背包里已有 N 个」「现在没有对话框」这类具体事实挤出 240 字
      // （真机 2026-11-29 冬26 压测暴露）。
      normal.push(`白天 ${clockLabel(clockMinutes)} 别 sleep（跳过整天）`);
    }
    if (clockMinutes < 6 * 60) {
      urgent.push(`深夜 ${clockLabel(clockMinutes)}（距 02:00 晕倒仅 ${Math.max(0, 120 - clockMinutes)} 分）：立刻 sleep({}) 回家睡觉`);
    } else if (clockMinutes >= 22 * 60 + 45 && !/地点：FarmHouse\b/.test(stateRaw)) {
      urgent.push(`已 ${clockLabel(clockMinutes)}，在外别恋战：早点 travel_to("FarmHouse") + sleep 避免 02:00 晕倒扣钱`);
    } else if (weekday === 3 && clockMinutes >= 8 * 60 && clockMinutes < 22 * 60) {
      normal.push('今天周三皮埃尔杂货店歇业，买种子改去 JojaMart（09:00-23:00）');
    } else if (clockMinutes < 9 * 60) {
      // 真机 2026-11-28 秋9 07:40 / 秋10 06:00：连续两天提前出发去玛妮牧场，
      // 回执已写明「09:00-18:00，还要 80/180 分钟才开」，模型仍当天又跑一次。
      // 真机 2026-11-28 冬10 06:50 撞木匠商店（ScienceHouse）、冬11 06:50 撞铁匠（Blacksmith）：
      // 两天都是同一个早上、同一批 09:00 开门的店。
      // 这里把镇上几家 09:00 开门的店一起点明（只陈述营业时间，不指定该做什么），
      // 真机 2026-11-28：秋9/秋10 玛妮牧场、冬10 木匠商店、冬11 铁匠、冬14 哈维诊所——
      // 每天早上都在撞不同的店。⚠️ 教训：上一版枚举了五家店名，第二天就冒出第六家；
      // 枚举永远追不上。改成**不枚举**，只说可推广的事实。
      // 文案必须极短：urgent 段只有 240 字预算，写长了会挤掉「背包没有鱼竿」
      // 「白天别 sleep」「作物收益」这些同样重要的提示（单测当场报出过三次）。
      normal.push(`${clockLabel(clockMinutes)}：09:00 前多数店铺还没开门，先去只会白跑（回执会写「营业 HH:MM-HH:MM」）`);
    } else if (clockMinutes >= 21 * 60) {
      // 皮埃尔 21:00 才关（真机回执实测），17:00 关是错的；鱼店 17:00 关、牧场 18:00 关。
      normal.push(`现在 ${clockLabel(clockMinutes)}，鱼店(17:00)、玛妮牧场(18:00) 已打烊，皮埃尔到 21:00 才关`);
    }
  }

  if (/时间：第\d+年[春夏秋冬]28日/.test(stateRaw)) {
    normal.push('今日季末第28天：单季未熟作物明早枯死，勿再买当季新品');
  }

  // T3 经济事实（2026-11-28）：只在「当前季节有表内作物」且「确认该买种子/能播种」时给出，
  // 只陈述单株净收益与收获次数，不指定该种哪个（AI-first 红线）。
  const seasonM = /时间：第\d+年(春|夏|秋|冬)\d+日/.exec(stateRaw);
  const dayM = /时间：第\d+年[春夏秋冬](\d+)日/.exec(stateRaw);
  if (seasonM?.[1] !== undefined && dayM?.[1] !== undefined) {
    const season = seasonM[1];
    const day = Number(dayM[1]);
    const seed = SEED_TABLE.find((s) => s.season === season);
    if (seed !== undefined && canPlantBeforeSeasonEnd(season, day, seed)) {
      const eco = formatCropEconomics(seed, day);
      if (eco !== null) normal.push(`当季作物收益（普通品质、单株）：${eco}`);
    }
  }
  if (/【花钱建议】[\s\S]*背包扩到 24 格/.test(stateRaw)) {
    normal.push('满 2000g 可去 SeedShop interact 柜台背包扩到 24 格');
  }
  // 真机 2026-11-28 秋20：钱花光（0g）后仍排「收工前出货腾格」，
  // 而 ship_items 被回执拒了——背包里的东西都是【留着】要交任务的（史莱姆泥、蝙蝠翅膀）。
  // 一下午没有一点收入来源。这里只陈述「刚被拒 + 现在没钱」这个客观事实，
  // 以及两条真实存在的收入出口，不替模型选动作。
  // 放在 urgent 段靠前位置：提示按加入顺序拼接、240 字预算从后截断（真机秋10 满箱同理）。
  const moneyM = /金钱：(\d+)g/.exec(stateRaw);
  const money = moneyM?.[1] === undefined ? null : Number(moneyM[1]);
  // 回执窗口只有最近 8 条（autodrive-host 保留 recentReceipts.slice(-8)），
  // 且跨重启会清零——「ship_items 被拒」这类事实必须靠跨日账本才留得住。
  const shipRejected = recentReceipts.slice(-8).some((r) => /ship_items[\s\S]{0,120}(?:是社区中心|要交的|留着|卖了就交不了)/.test(r));
  // 真机 2026-11-28 冬12→冬14：金币连续三天停在 7g 没动过，而 trace 里三天只有 1 次
  // ship_items（且失败：选了背包里没有的「树液」）。也就是说**根本没有收入动作**：
  // 既没钱买吃的，也没主动出货换钱，只能靠挖矿/打怪碰运气。
  // 人类玩家每天收工前都会把能卖的东西丢进出货箱——这里把「背包里有这些可以卖」
  // 这条事实摊开（只列名字，不指定卖哪个、不判断值不值）。
  if (money !== null && money < 300 && bag !== null) {
    const sellable = listSellableNames(bag);
    const noIncomeRecently = !recentReceipts.slice(-10).some((r) => /COMPLETED\s+ship_items/.test(r));
    if (sellable.length > 0 && noIncomeRecently) {
      urgent.push(`背包里有可以卖的：${sellable.join('、')}（标【留着】的不算）。最近没有成功出货过，钱只有 ${money}g——ship_items({"item":"...","count":N}) 放进出货箱，当晚结算换钱；这是零耗体的收入`);
    }
  }
  if (money !== null && money < 100) {
    if (shipRejected) {
      urgent.unshift(`钱只有 ${money}g，而刚才 ship_items 被拒（东西要交任务不能卖）：今天要有收入只能靠挖矿出货、捐博物馆或交任务换奖励，别再对同一批东西调 ship_items`);
    } else if (money < 50) {
      urgent.unshift(`钱只有 ${money}g：买种子/买东西前先确认够花，别把最后一笔钱花光后没有收入来源`);
    }
    // 真机 2026-11-28 冬12 14:20：钱只剩 7g，fight 回执「生命只剩 49/125，背包里没有能回血的食物
    // （只有要交的 鬼鱼，没舍得吃），赶紧撤退」。低血的真实卡点不是「背包里没有吃的」，
    // 而是**没钱去商店买**——回执只说了前半句，模型于是只会反复撤退、想不出别的办法。
    // 这里把这条因果链摆出来（仍然只陈述事实，不指定该做什么）。
    const lowHpNoFood = recentReceipts.slice(-4).some((r) =>
      /生命只剩\s*\d+\/\d+[^\n]{0,60}没有能回血的食物|背包里没有能回血的食物/.test(r));
    if (lowHpNoFood) {
      urgent.unshift(`低血且没有回血食物，同时钱只有 ${money}g：回执说的「没有能回血的食物」只讲了背包这一半——商店那条路现在也走不通（买吃的要钱）。回血来源只能是：卖掉能卖的东西、吃「可食用」但不掉血的（治不了伤）、或干脆撤回家等`);
    }
  }

  // 真机 2026-11-28 冬12 16:17：图书商店里只有 3000g–25000g 的书，模型选了最便宜的
  // 「价格目录」，**一笔花掉 3007g 里的 3000g，只剩 7g**。这件商品本身不没用
  // （回执：「成功：读了《价格目录》，获得永久效果：你可以看到物品的价值了」），
  // 问题在**一次买断全部现金**：当天从此买不起吃的、买不起种子，14:20 低血只能撤退。
  // 这条不依赖「钱已经很少」的前置（那时已经晚了），而是看回执里刚发生的大额消费。
  const bigBuy = /花费\s*(\d+)g[，,]\s*剩余\s*(\d+)g/.exec(recentReceipts.slice(-4).join('\n'));
  if (bigBuy?.[1] !== undefined && bigBuy[2] !== undefined) {
    const spent = Number(bigBuy[1]);
    const left = Number(bigBuy[2]);
    if (Number.isFinite(spent) && Number.isFinite(left) && spent >= 1000 && left < 200 && left * 5 < spent) {
      urgent.unshift(`刚才一笔花了 ${spent}g，现在只剩 ${left}g：现金基本见底了。买吃的、买种子、升级工具都要钱，今天要再有收入只能靠出货（ship_items）/捐博物馆/交任务奖励；在钱回来之前别再开新的消费`);
    }
  }

  // 真机 2026-11-28 冬12 16:25 / 16:25:53：模型两次 interact 打开马尔赛罗书摊、
  // 每次紧接着 close_menu，一次都没买（钱只剩 7g 而书最低 3000g）。
  // 每次开合实测耗 20–40 分钟游戏时间，且回执**在打开时就已经写明「你的钱：7g」
  // 与每本书的单价**——不需要打开才知道买不起。这里把这条成本说清楚。
  if (/商店界面[（(][^）)]{1,24}[）)][^\n]{0,40}你的钱[：:]\s*(\d+)\s*g/.test(last3Receipts)) {
    const shopMoney = /商店界面[（(][^）)]{1,24}[）)][^\n]{0,40}你的钱[：:]\s*(\d+)\s*g/.exec(last3Receipts);
    const cheapest = /\n\s*\d+:\s*[^\n]{1,24}?\s(\d{3,6})g/.exec(last3Receipts);
    const price = cheapest?.[1] === undefined ? null : Number(cheapest[1]);
    const cash = shopMoney?.[1] === undefined ? null : Number(shopMoney[1]);
    if (cash !== null && price !== null && cash < price) {
      urgent.unshift(`这家店里最便宜的一件要 ${price}g，而你只有 ${cash}g：打开商店白耗时间（每次开合实测 20–40 分钟游戏时间），不用打开也知道买不起。想买东西先去弄钱（出货/交任务/捐博物馆），或者干脆别进这家店`);
    }
  }

  // 真机 2026-11-29 冬25：冬日星盛宴当天，信件原文已写明
  // 「我们有一项好玩的传统 "秘密礼物交换"…今年，你的"神秘朋友"是: 艾利欧特 别告诉任何人哦！」
  // 而晨间计划写的是「节日现场把花椰菜 give_gift 给乔迪」——完全没接住这条事实。
  // 这里只把回执原文里的名字摊出来（不指定该送什么、也不判断可行性），守 AI-First 红线。
  const secretFriend = /神秘朋友[”"』」]?\s*是\s*[:：]?\s*([^\s，。！!、]{1,12})/.exec(recentReceipts.slice(-12).join('\n'));
  if (secretFriend !== null) {
    const friend = secretFriend[1] ?? '';
    if (friend !== '') {
      mustFacts.push(`信里写明「神秘朋友」是「${friend}」：礼物交换只送他，别随便送人`);
    }
  }

  if (/可以捐给博物馆/.test(stateRaw)) {
    normal.push('有可捐矿物/古物（08:00-18:00 可 donate_museum）');
  }
  if (/用 donate_bundles/.test(stateRaw)) {
    normal.push('背包有收集包材料（可 donate_bundles）');
  }


  if (/是(?:出货箱|宝箱)[^\n]*(?:交互没有反应|不用\s*interact)|interact[\s\S]*(?:出货箱|是宝箱)/.test(last3Receipts)) {
    normal.push('出货用 ship_items、存取箱用 take_items/store_items，勿对箱子调 interact');
  }
  // 真机 2026-11-28 秋22 12:24：连续两次 ship_items({"item":"树液","count":16}) 都失败
  // 「背包里没有『树液』」，而箱子清单里明明有 16 个 —— 它把「箱子里有」当成「背包里有」。
  // BWF 的 ship_items / store_items / eat 都只看背包；箱子里的东西得先 take_items。
  // 只在「刚被拒 + 回执确实点名某物品不在背包」时提示，避免噪音。
  const recent8 = recentReceipts.slice(-8).join('\n');
  const missingFromBag = /(?:背包里没有|背包里没有可以吃的|背包里没有能直接使用的)[“"]([^”"]{1,16})[”"]/.exec(recent8);
  if (missingFromBag?.[1] !== undefined && /(?:ship_items|store_items|eat|use_item)/.test(recent8)) {
    // 放 urgent 段：提示按加入顺序拼接、240 字预算从后截断（真机秋10 满箱同理）
    urgent.unshift(`回执点名「${missingFromBag[1]}」不在背包里（ship_items/store_items/eat 只认背包）：箱子里的东西要先 take_items 取出来才能出货/存/吃；箱子里也没有就换个目标`);
  }

  // ── 合成材料缺口：放到 mustFacts 的**最前面** ─────────────────────────────────
  // 真机 2026-11-29 第2年春8 06:10：又撞「材料不够，宝箱 需要木材 x50；还差 17（要 50，有 33）」。
  // 第 11 笔的提示明明写着「还差 17 个木材…这个缺口不会因为再调一次 craft 变小」，
  // 模型还是 craft 了 —— 原因是那条提示排在 mustFacts 的**最末尾**，
  // 前面十几条 mustFacts 一起来就吃满 240 字预算，轮到它时已经被丢掉。
  //
  // ⚠️ 这是同一个老问题（提示被预算挤掉）的**第三次**复发，
  // 但这次暴露了更一般的规律：**mustFacts 内部也要排序**，
  // 「刚刚算出来的数值缺口」比「分类结论」更该优先。
  const craftWindow = recentReceipts.slice(-10).join('\n');
  const craftShort = /材料不够[，,]\s*([^\n]{0,20}?)\s*需要[：:]\s*([^\n]{1,80}?)[；;]\s*([^\s（(]{1,16})\s*还差\s*(\d+)\s*（要\s*(\d+)[，,]\s*有\s*(\d+)）/.exec(craftWindow);

  // ── 同一配方反复撞、材料数却一次没变 = 根本没去补料 ───────────────────────────
  // 真机 2026-11-29 第2年春20：craft(宝箱) 14:00 失败「木材 还差 37（要 50，有 13）」，
  // 15:00 又一次「还差 37（有 13）」，16:40 **再一次**「还差 37（有 13）」——
  // 三次之间夹着 list_chests(木材)，回执说「背包里有 13 个」，于是又回来 craft。
  // 提示早就有（下面那条），但它是「缺口说明」，模型可以一直读它、一直不动手。
  // 真正能打断循环的是**把「数字一次没变」这个事实摆出来**：
  // 缺口是一个不变的数字，靠 craft/list_chests 是补不上的。
  const craftHaves = [...craftWindow.matchAll(/还差\s*\d+\s*（要\s*\d+[，,]\s*有\s*(\d+)）/g)].map((m) => m[1]);
  if (craftHaves.length >= 2 && new Set(craftHaves).size === 1) {
    mustFacts.unshift(`同一个合成缺口已经撞了 ${craftHaves.length} 次，${craftHaves[0]} 这个数字一次没变：craft / list_chests 都不会让材料变多，只有真去砍树、挖矿、翻箱并 take_items 才会。要么现在就去补料，要么把这条计划项去掉（planUpdate.remove 并写 why）`);
  }

  if (craftShort !== null) {
    const what = String(craftShort[1]).trim();
    const mat = String(craftShort[3]);
    const short = String(craftShort[4]);
    const need = String(craftShort[5]);
    const have = String(craftShort[6]);
    mustFacts.unshift(`合成「${what}」还差 ${short} 个${mat}（要 ${need}，手上 ${have}）：这个缺口不会因为再调一次 craft 变小，得先把 ${mat} 补到 ${need}（砍树/挖矿/去箱子取）再合成`);
  }

  // ── 参数名写错：回执已经列出合法参数名，照抄即可 ─────────────────────────────
  // 真机 2026-11-29 第2年春20 18:20：`emote({"emotion":"happy"})` →
  // 「emote 不认识参数 emotion，所以什么都没做。这个工具的参数有：emote。」
  // 回执把正确参数名直接给出来了（工具参数就叫 `emote`），模型却可能换个猜法再撞。
  const badParam = /([a-z_]{2,24})\s*不认识参数\s*([A-Za-z_]{2,24})[\s\S]{0,60}?参数有[：:]\s*([A-Za-z_][A-Za-z0-9_,\s]{0,60})/.exec(craftWindow);
  if (badParam !== null) {
    const tool = badParam[1] ?? '';
    const wrong = badParam[2] ?? '';
    const valid = String(badParam[3]).trim().replace(/[。．.]$/, '');
    mustFacts.unshift(`上一次 ${tool} 没执行（参数名写错：传了「${wrong}」）：这个工具的参数名就是「${valid}」，照这个名字重写一次即可，别换别的猜法`);
  }

  // ── 升级工具缺口：钱/材料都不够时，别回去拿低等级工具砍同类障碍 ──────────────
  // 真机 2026-11-29 第2年春20 15:00 与 15:10：
  //   use_tool(73,25) → 「(73,25) 是大树桩（需要铜斧），你的斧头等级不够砍不动，先到铁匠铺升级」
  //   upgrade_tool  → 「升级 斧头 → 铜斧头 还不够：钱差 1403g（要 2000g，你身上 597g）；
  //                    材料差 5 个铜锭（要 5 个，背包里有 0 个…）」
  // 回执把两个缺口都算清楚了，但**下一个动作又是 use_tool 同一坐标**——因为
  // 「等级不够」和「升级还不够」被当成两件互不相关的事。
  // 这里把两件事实并成一句：等级缺口没补齐之前，那类障碍**今天就砍不动**。
  const upgradeShort = /升级[^\n]{0,20}还不够[：:]([\s\S]{0,120})/.exec(recentReceipts.slice(-10).join('\n'));
  if (upgradeShort !== null) {
    const detail = String(upgradeShort[1]).replace(/\s+/g, ' ').slice(0, 90);
    mustFacts.unshift(`工具升级还没凑齐（回执原文：${detail}）：在钱和材料都到位并真的做成 upgrade_tool 之前，用这把老工具去砍/挖「等级不够」的目标一定还是同一句——这几天先做不需要它的活`);
  }

  // ── 同一物品反复「背包里没有」= 计划与事实脱节 ────────────────────────────
  // 真机 2026-11-29 第2年春2–春4 连续三天都挂「带花椰菜交给乔迪」，而背包里从来没有花椰菜：
  //   春2 19:50 give_gift →「背包里没有可以送人的“花椰菜”」
  //   春3 16:00 interact →「背包里没有“花椰菜”」
  //   春4 06:00 计划里又写着「带花椰菜去山姆家交给乔迪」
  // 上一版只把这类回执接在 `ship_items|store_items|eat|use_item` 上（怕噪音），
  // 而**交任务（interact/give_gift）恰好不在那个白名单里** → 提示根本没出。
  // 这里按「同一物品名 ≥2 次」累积，并明确点出「计划里挂着这一项只是空跑」。
  const bagMissHits = new Map<string, number>();
  // 工具名另有一条专门的提示（只认中文名 / 被 tidy_backpack 收走），这里不参合
  const NOT_ITEM = ['斧头', '十字镐', '镐子', '锄头', '喷壶', '鱼竿', '镰刀', '剑'];
  for (const receipt of recentReceipts.slice(-10)) {
    const m = /背包里没有(?:可以送人的|能直接使用的)?[“"「]([^”"」]{1,20})[”"」]/.exec(receipt);
    if (m === null) continue;
    const item = m[1] ?? '';
    if (item === '' || NOT_ITEM.includes(item) || /^[\x20-\x7e]+$/.test(item)) continue;
    bagMissHits.set(item, (bagMissHits.get(item) ?? 0) + 1);
  }
  for (const [item, times] of bagMissHits) {
    if (times >= 2) {
      mustFacts.push(`「${item}」已经 ${times} 次确认不在背包里（换动作、换 NPC 都一样）：计划里还挂着这一项只会空跑，先 planUpdate.remove 掉它或标成「本周做不到」并写 why，等真的拿到了再加回来`);
      break;
    }
  }

  // ── 「回执说不在背包」+ **状态里的背包段也没它** = 单次即可成立的确定性事实 ──
  // 真机 2026-11-29 第2年春5 06:00：soak 重启后回执窗口清零，上面那条「≥2 次累积」
  // 需要重新撞两次才成立，而计划里「带花椰菜交给乔迪」当天第一条就在跑 —— 又空跑一次。
  // 关键认识：**累积计数是脆弱的（重启/跨日就断），状态是当下事实**。
  // 只要（a）回执说过这件东西不在背包，（b）当前状态里的背包段确实没有它，
  // 这条就是确定性事实，不必等第二次。
  // ⚠️ 必须有背包段才算「确实没有」：bag === null 表示**未知**，不能用「没找到」冒充「没有」。
  // ⚠️ 顺序很重要：mustFacts 按加入顺序拼接、240 字预算先到先得。
  // 「刚从箱子取出来又不在背包」这条讲的是**能做成**（补一步 take_items 就行），
  // 「已确认不在背包」讲的是**该放弃**。能做成的那条必须排在前面 —— 顺序反了，
  // 模型只会看到「放弃」，而它本来只差一步。
  const tookThenMissed: string[] = [];
  const window10 = recentReceipts.slice(-10);
  for (const [item, times] of bagMissHits) {
    if (times !== 1) continue;
    const tookIt = window10.some((r) => {
      const m = /take_items[\s\S]{0,180}?从箱子取出[：:][\s\S]{0,180}/.exec(r);
      return m !== null && m[0].includes(item);
    });
    if (tookIt && !inBag(item)) tookThenMissed.push(item);
  }
  if (tookThenMissed.length > 0) {
    mustFacts.push(`「${tookThenMissed[0]}」刚从箱子取出来过、现在又不在背包（多半是 tidy_backpack 又收回去 / 或取出时被别的格子挤掉）：要送/要交之前先确认它还在背包里，不在就再 take_items 一次，别直接 give_gift`);
  }

  // ── 箱子里只有「X 种子」，没有「X」→ 这东西得**种出来**，翻箱子拿不到 ──────────
  // 真机 2026-11-29 第2年春7 10:20（第 5 次撞花椰菜）：
  //   list_chests → …、花椰菜种子x2、…（**没有花椰菜**）
  //   take_items  → 失败：箱子里没有符合的东西（36/36 格：…花椰菜种子x2…）
  //   give_gift   → 失败：背包里没有可以送人的"花椰菜"
  // 这是**第三种**情况：不是「差一步 take_items」，也不是「拿不到」，
  // 而是「这个东西还没被种出来」——翻遍箱子也拿不到，得先播种、等成熟、收获。
  // 顺带说明为什么 give_gift 会「命中」种子：BWF 用**子串匹配**，
  // 「花椰菜种子」包含「花椰菜」→ 送错东西还掉好感（回执：送给 乔迪 一个 花椰菜种子）。
  const seedOnly = new Map<string, number>();
  for (const receipt of recentReceipts.slice(-10)) {
    // 「箱子里没有符合的东西，箱子里（…格）：…花椰菜种子x2…」这类回执
    const m = /箱子里没有符合的东西[\s\S]{0,600}/.exec(receipt);
    if (m === null) continue;
    const body = m[0];
    for (const mm of body.matchAll(/([^\s，。：、（）]{1,12}?)种子x\d+/g)) {
      // 捕获组是**作物名**（「花椰菜种子」→ 「花椰菜」）
      const crop = String(mm[1]);
      if (crop === '') continue;
      // 箱子里如果已经有作物本体（花椰菜x2），就不算「只有种子」
      if (new RegExp(`${crop}\\s*x\\d+`).test(body)) continue;
      seedOnly.set(crop, (seedOnly.get(crop) ?? 0) + 1);
    }
  }
  for (const [crop, times] of seedOnly) {
    if (times >= 1) {
      mustFacts.push(`箱子里只有「${crop}种子」，没有「${crop}」本身：翻箱子拿不到${crop}，得先播种、等它成熟再收获。（另外 give_gift 用**子串匹配**，「${crop}种子」会被当成「${crop}」送出去——那样交不成任务还掉好感）`);
      break;
    }
  }
  // 只有「没有刚从箱子取出」这条线索时，才劝它放弃
  if (tookThenMissed.length === 0 && seedOnly.size === 0) {
    for (const [item, times] of bagMissHits) {
      if (times === 1 && bag !== null && !inBag(item)) {
        mustFacts.push(`回执说「${item}」不在背包，状态里的背包段也确实没有它：这件东西现在拿不到。计划里如果挂着它，先 planUpdate.remove 或标「本周做不到」并写 why；要用得先去箱子/商店/种植拿到`);
        break;
      }
    }
  }

  // 真机 2026-11-29 第2年春6 17:30 的现场：当日 PLAN 第一条明确写着
  // 「箱子里翻甜瓜/啤酒/花椰菜/辣椒交任务」，而模型直接 `give_gift(花椰菜)`
  // → 「背包里没有可以送人的“花椰菜”」。**它不是不知道要翻箱子，是漏了那一步。**
  // 上面两条「不在背包」的提示都会劝它放弃，而这里恰恰是**能做成**的。
  if (/(?:箱子里没有符合的东西|哪个箱子里都没有)/.test(last3Receipts)) {
    normal.push('多箱查找先 list_chests({}) 看全览坐标；1.6工具名 喷壶/十字镐/竹鱼竿');
  }
  // 真机累计 11 次（春4/春10×2/春14/春25/夏1/夏26/秋4/冬8/冬13/冬15）：
  // list_chests 回执「哪个箱子里都没有“木材”（背包里有 6 个）」——
  // 东西**就在背包里**，箱子当然没有。模型却继续换箱子/换获取方式白跑。
  // 这是确定性事实（背包里已有），按 §20 判据做即时提示，不等 same-blocker 撞 2 次。
  const chestInBag = /哪个箱子里都没有[“"「]([^”"」]{1,20})[”"」][（(]背包里有\s*(\d+)\s*个[）)]/.exec(recentReceipts.slice(-10).join('\n'));
  if (chestInBag !== null) {
    const item = chestInBag[1] ?? '';
    const count = chestInBag[2] ?? '';
    mustFacts.push(`「${item}」就在背包里（${count} 个）：箱子当然没有，直接用背包这份`);

    // ── 「X」与「X种子」混淆：回执刚说完 X 在背包里，下一手却拿种子去送 ──────────────
    // 真机 2026-11-29 第2年春22：
    //   list_chests(花椰菜) → 「哪个箱子里都没有"花椰菜"（背包里有 4 个）」
    //   give_gift(花椰菜种子) → 「乔迪不喜欢花椰菜种子，送了好感会掉 20 点，没有送」
    //   （同一分钟再来一次，两次都是种子）
    // 计划原文是「带花椰菜交给乔迪」——要交的是**作物**，种子是拿来种的。
    // 这是确定性的名字混淆（回执已经把「背包里有 4 个花椰菜」摆在那里），
    // 按 §20 判据做即时提示。
    const seedMistake = new RegExp(`give_gift[\\s\\S]{0,120}${item}种子`).test(recentReceipts.slice(-6).join('\n'))
      || new RegExp(`背包里没有(?:可以送人的)?[“"]${item}种子`).test(recentReceipts.slice(-6).join('\n'));
    if (seedMistake) {
      mustFacts.unshift(`你要的是「${item}」（背包里有 ${count} 个），不是「${item}种子」——种子是拿来种的，送礼/交付要用作物本体。按物品名「${item}」原样传，别再带「种子」两个字`);
    }
  }

  // ── 「所有地点的箱子里都没有 X」= 最容易变成无限翻箱的一句 ──────────────────
  // 真机 2026-11-29 第2年春9 06:00：
  //   take_items → 失败：所有地点的箱子里都没有"花椰菜"
  //   而当日 PLAN 第一条仍写着「去农场箱子取花椰菜交给乔迪」
  // 这与「哪个箱子里都没有 X（背包里有 N 个）」**不是同一件事**：
  // 那个是「东西就在背包里」，这个是「**翻遍所有箱子都没有**」——
  // 前者该直接用背包，后者该**彻底换个获取方式**（种/买/换目标），
  // 继续跑下一张地图的箱子只会重复同一句。
  // 真机 2026-11-29 第2年春9 10:50 又出现了**第二种措辞**：
  //   list_chests({"item":"淡啤酒"}) → 失败：哪个箱子里都没有“淡啤酒”（**没有**「背包里有 N 个」尾巴）
  // 与「哪个箱子里都没有 X（背包里有 N 个）」的区别只在尾巴：有尾巴 = 东西就在背包里；
  // 没尾巴 = 箱子和背包**都没有**，同样该换获取方式。两种措辞必须都抓。
  const chestWindow = recentReceipts.slice(-10).join('\n');
  const nowhereA = /所有地点的箱子里都没有[“"「]([^”"」]{1,20})[”"」]/.exec(chestWindow);
  const nowhereB = /哪个箱子里都没有[“"「]([^”"」]{1,20})[”"」](?![（(]背包里有)/.exec(chestWindow);
  const nowhereItem = nowhereA?.[1] ?? nowhereB?.[1];
  if (nowhereItem !== undefined && !inBag(nowhereItem)) {
    const item = nowhereItem;
    // 已经从「只有种子」这条说过的，就别重复
    const seedSaid = mustFacts.some((m) => m.includes(`${item}种子`));
    if (!seedSaid) {
      mustFacts.push(`「${item}」翻遍所有箱子都没有（回执原话「箱子里都没有」）：再去别的箱子也是同一句。计划里挂着这项只会空跑——要么换成种/买/换目标，要么 planUpdate.remove 并写 why`);
    }
  }

  // ── 工具不见了 ──────────────────────────────────────────────────────────
  // 真机 2026-11-29 第2年春1 一天里撞了 3 次 `use_tool`「背包里没有工具“axe”」
  // （15:20 / 16:30 / 17:20），两次白跑 Forest 想砍树。
  // 两个**确定性**根因，回执自己就写明了：
  //   ① 19:52:06 的 `tidy_backpack` 回执「存起来了：…（69,13）的箱子：弹弓、…、**斧头**」——
  //      tidy_backpack 会把工具一起收进箱子，「身上留着」那份对照表里已经没有斧头；
  //   ② 工具名只认**中文**（axe ≠ 斧头）——BWF 的 tool 参数比对的是本地化名。
  // 这两条都在回执里摆明，但模型下一轮仍直接 use_tool，可见它没读那段对照表。
  const TOOL_WORDS = ['斧头', '十字镐', '镐子', '锄头', '喷壶', '鱼竿', '镰刀', '剑'];
  const stashM = /tidy_backpack[\s\S]{0,600}?存起来了[：:]([\s\S]{0,600})/.exec(recentReceipts.slice(-10).join('\n'));
  const stashedTools: string[] = [];
  if (stashM !== null) {
    const stashedBody = stashM[1] ?? '';
    const keptM = /身上留着[：:]\s*([^\n]{1,240})/.exec(stashedBody);
    const kept = keptM?.[1] ?? '';
    for (const tool of TOOL_WORDS) {
      if (stashedBody.includes(tool) && !kept.includes(tool) && !inBag(tool) && !stashedTools.includes(tool)) {
        stashedTools.push(tool);
      }
    }
  }
  const toolMiss = /背包里没有工具[“"「]([^”"」]{1,24})[”"」]/.exec(recentReceipts.slice(-10).join('\n'));
  // ASCII 名 → 中文名（BWF 的 tool 参数比对本地化名）
  const ASCII_TO_CN: Record<string, string> = {
    axe: '斧头', pickaxe: '十字镐', hoe: '锄头', watering_can: '喷壶',
    fishing_rod: '鱼竿', rod: '鱼竿', scythe: '镰刀', sword: '剑',
  };
  const stashedNote = stashedTools.length > 0
    ? `；且「${stashedTools.join('、')}」刚被 tidy_backpack 收进箱子，先 take_items 取回`
    : '';
  // ── 工具不在身上，但状态背包段**根本没有它** = 当下事实，不必依赖历史回执 ──
  // 真机 2026-11-29 第2年春5 07:50：soak 重启后回执窗口清零，第 11 笔的
  // 「tidy_backpack 回执里被收走的工具」解析不到，模型又直接 use_tool(axe) 空跑。
  // 教训（与第 14 笔同一条）：**历史回执窗口是脆弱的，状态才是当下事实**。
  // 只要状态里有背包段、而里面连一件工具都没有，就是「空手去砍/挖」的确定性前提。
  const toolsInBag = bag === null ? null : TOOL_WORDS.filter((t) => inBag(t));
  // 只在**最近一条回执刚撞了工具缺失**时才给（否则属泛泛提醒，会白占 240 字预算把
  // 「买不起」「少挖几层」这些同样重要的必须项挤掉——实测一次就红了 2 个既有断言）。
  // 判据包含两种回执形态：①「背包里没有工具"axe"」（use_tool）②「没有锄头」/「没有水壶」
  // （till_area / water_crops）——后者没有引号，单独一条正则抓。
  const toolMissBare = /(?:失败[：:]\s*)?没有(锄头|水壶|鱼竿|斧头|十字镐|喷壶|镰刀)(?![^\n]{0,10}有)/.exec(
    recentReceipts[recentReceipts.length - 1] ?? '',
  );
  const justHitTool = toolMiss !== null || toolMissBare !== null
    || /背包里没有工具/.test(recentReceipts[recentReceipts.length - 1] ?? '');
  if (justHitTool && bag !== null && (toolsInBag?.length ?? 0) === 0) {
    mustFacts.push('背包里一件工具都没有（斧头/镐/锄/喷壶/鱼竿）：先 list_chests + take_items 取回再干活');
  } else if (toolMissBare !== null && bag !== null) {
    // 只缺这一件（比如有斧头但没锄头）：点名缺哪件 + 去哪拿
    const need = toolMissBare[1] ?? '';
    mustFacts.push(`「${need}」不在背包里（回执说没有${need}）：这工具多半被 tidy_backpack 收进箱子了，先 list_chests 找到并 take_items 取回，再做要用${need}的活`);
  }
  if (toolMiss !== null) {
    const asked = String(toolMiss[1]);
    const ascii = /^[\x20-\x7e]+$/.test(asked);
    const cnName = ASCII_TO_CN[asked.toLowerCase()] ?? asked;
    // 已经取回来了（状态里的背包段有这件中文名工具）就不再劝——那是当下最可信的事实
    const backInBag = inBag(cnName);
    if (!backInBag) {
      // 真机 2026-11-29 第2年春9 06:50→07:20：只提醒「tool 只认中文名」是不够的——
      // 模型把 axe 改成「斧头」后照样连撞两次（斧头根本不在背包，正躺在 (69,13) 箱子里），
      // 还白跑了一趟 Forest。所以：**若中文名此刻也不在背包，必须把这条一起说清**，
      // 否则它只会以为改名就能解决。状态背包段是当下事实，比回执窗口可信。
      // 「一件工具都没有」那句已经把「先取回」说透了，不再重复占预算
      const toollessSaid = mustFacts.some((m) => m.includes('一件工具都没有'));
      const alsoGone = bag !== null && stashedNote === '' && !toollessSaid;
      mustFacts.push(ascii
        ? (alsoGone
          ? `回执「背包里没有工具“${asked}”」：tool 只认中文名（斧头/十字镐/锄头/喷壶/鱼竿/镰刀），而且「${cnName}」此刻也不在背包（状态背包段没有）——光改名还是空手，先 list_chests 找箱 + take_items 取回`
          : `回执「背包里没有工具“${asked}”」：tool 只认中文名（斧头/十字镐/锄头/喷壶/鱼竿/镰刀）${stashedNote}`)
        : `回执「背包里没有工具“${asked}”」：它确实不在手上${stashedNote === '' ? '（在箱子里或正在 Clint 那升级），先 list_chests 确认，别空手去砍/挖' : stashedNote}`);
    }
  } else if (stashedTools.length > 0) {
    // 还没撞上，但工具已经不在身上：提前说清，免得白跑一趟。
    mustFacts.push(`tidy_backpack 把「${stashedTools.join('、')}」收进箱子了（回执「身上留着」里没有）：先用 take_items 取回，别直接 use_tool`);
  }

  // ── 合成材料缺口（数值型） ────────────────────────────────────────────────
  // 真机 2026-11-29 第2年春1 一天撞了 6 次同一句
  // 「材料不够，宝箱 需要：木材 x50；木材 还差 15（要 50，有 35）」（14:10×2 / 16:10 / 16:50 …），
  // 中间还夹着 tidy_backpack 把 35 木材收回箱子、再 take_items 取回来——
  // 拿回的还是 35，缺口还是 15，于是又 craft 一次、又失败。
  // same-blocker 的「合成材料不足」要撞 2 次才出、且是附加在提示尾部的小节；
  // 这里的缺口数值是回执直接算好的**确定性事实**（凑不齐就永远不会成功），
  // 按 §20 判据做成即时 must 提示，把「差多少」写成可核对的数字。
  // dialogue 关掉 → 再 move_to/interact 又被同一个对话框打断，连续 11 次失败。
  // 这类「再次靠近就重新弹同一句拒绝对话」的门是硬前置（好感/剧情/时间），当场无法绕过。
  const blockedDoor = /(?:有界面打开了|移动被打断)[\s\S]{0,40}对话框[\s\S]{0,80}?(?:只有|才能|得先)/.test(last3Receipts)
    || /(?:只有[^。\n]{0,20}(?:好朋友|朋友|好感)|得先和[^。\n]{0,20}好感)[^。\n]{0,10}(?:才能|才可)/.test(last3Receipts);
  if (blockedDoor) {
    const door = /对话框[：:]\s*([^\n]{1,40})/.exec(last3Receipts)?.[1]?.trim() ?? '';
    // 回执若已给出「几点出门 / wait until=X」这类**限时**预兆，不能只说「改日再来」
    // （真机 2026-11-28 秋9：玛妮 10:00 出门，模型仍先去撞门）。
    //
    // ⚠️ 但「出门」和「门会开」是两件事，绝不能写成「回执说 X 之后就能进」：
    // 真机 2026-11-28 冬10 09:00 与 15:00 两次塞巴斯蒂安，回执原文是
    // 「得先和塞巴斯蒂安有 2 心好感才能进。塞巴斯蒂安按今天的日程 15:00 出门去木匠的商店，
    //  到时候再找（wait 可以写 until=15:00）」——那是**他离开家**的时刻，
    // 我们却提示成「15:00 之后就能进」，模型 15:00 准时去撞同一扇门，两次都失败。
    // 这里只如实转述回执给的建议：「按日程这个时间他不在家，等到回执说的时间再找」。
    const timed = /(\d{1,2}:\d{2})[^。\n]{0,20}出门|wait[^。\n]{0,12}until\s*=\s*(\d{1,2}:\d{2})/.exec(last3Receipts);
    const at = timed?.[1] ?? timed?.[2] ?? '';
    if (at !== '') {
      urgent.push(`回执说这个时间他会出门（不在家）：「${at}」是回执给的可等待点，wait({"until":"${at}"}) 或先做别的事，到那个时间再找他。注意这是他**出门**的时刻，不是「门会打开」——好感/剧情门槛仍在，准时去撞门还是会失败`);
    } else {
      normal.push(`靠近就被同一句对话挡住${door === '' ? '' : `（「${door.slice(0, 30)}」）`}：这属好感/剧情/时间门槛，当场再试不会变，换个目标或改日再来`);
    }
  } else if (/(?:移动被打断|有界面打开了)[\s\S]{0,30}DialogueBox/.test(last3Receipts)) {
    // 真机 2026-11-28 累计 26 次：移动/打箱被打断后仍是「有界面打开（DialogueBox）」，
    // 模型继续 move_to/travel_to 硬闯，下一轮又被同一个对话框打断。
    // 回执本身已写明处理方式，这里只把「不该再用移动类动作」这条事实说清楚。
    urgent.push('当前有对话框（DialogueBox）挡着：move_to / travel_to / 用工具都会被它打断，先用 dialogue({}) 或 close_menu({}) 把对话处理完再移动');
  } else if (TRAVEL_DOOR_DIALOG_RE.test(last3Receipts)) {
    // 真机 2026-11-29 第2年春20 13:10 / 13:40：两次 `travel_to(SeedShop)` 都回执
    // 「进不去 SeedShop：难道只有我觉得阿比盖尔对毁灭和黑暗有着畸形的兴趣吗？」
    // —— 门口站着 NPC，靠近就弹对话；**每种移动各烧 30 分钟**，两次一模一样。
    // 这是第三种「进不去」形态：既不是营业时间，也不是好感门，而是**门口有对话挡着**；
    // 既有提示只认「有界面打开了/移动被打断 … DialogueBox」，抓不到这种措辞。
    urgent.push('门口有对话挡着（回执「进不去 X：<对话原文>」）：先 dialogue({}) 把话说完或 close_menu({}) 关掉，再 travel_to；原地再试同一趟只会重复同一句');
  }

  // 真机 2026-11-28 秋8：Farm → Town → Farm → Town 连续往返（travelPingPong 3 次），
  // 每次都是「去下一件事」而没把当前地图的事收尾。这里只陈述往返事实。
  const travelDests = recentReceipts
    .filter((r) => /^COMPLETED\s+travel_to\s*[:：]/.test(r))
    .slice(-4)
    .map((r) => /已到达\s*([A-Za-z]+)/.exec(r)?.[1] ?? '')
    .filter((d) => d !== '');
  if (travelDests.length >= 3) {
    const back = travelDests.slice(-3);
    if (back[0] === back[2] && back[0] !== back[1]) {
      // 真机 2026-11-28 秋9：AnimalShop → Town → AnimalShop → Town → AnimalShop → Town（6 次里 4 次折返），
      // 原因是「去牧场拿短裤」这件事在同一地图反复失败后仍回去试。
      // 折返 ≥2 轮时点明「同一件事在往返中被反复尝试」，否则单轮折返只是正常的来回办事。
      const dests = travelDests.slice(-5);
      let flips = 0;
      for (let i = 2; i < dests.length; i += 1) if (dests[i] === dests[i - 2] && dests[i] !== dests[i - 1]) flips += 1;
      if (flips >= 2) {
        urgent.push(`已在 ${dests.join(' → ')} 之间折返 ${flips} 轮：同一件事在这里反复没办成，先确认它到底缺什么（门没开/好感不够/东西不在），别再把往返当进度。若确认今天做不到，可用 planUpdate.remove 放弃该目标并写 why`);
      } else {
        normal.push(`最近在 ${back.join(' → ')} 之间来回：同一地点两次折返通常说明前一处的事没做完就走了`);
      }
    }
  }

  // 只缺鱼竿（其它工具都在身上）时才单说鱼竿；
  // 一件工具都没有的情况已由上面的 mustFacts 说完，这里不再重复抢预算。
  if (bag !== null && !/鱼竿/.test(bag) && !/一件工具都没有/.test(mustFacts.join(''))) {
    normal.push('背包没有鱼竿(竹鱼竿)：先查箱子 list_chests，没有再去鱼店买（09:00-17:00）');
  }

  if (chest !== '') {
    normal.push(`刚查到的箱子：${chest.slice(0, 80)}`);
    // 真机 2026-11-28 秋10：箱子 36/36 格全满，模型仍反复 take_items/store_items 撞「箱子满了」。
    // 只陈述「已满」这个事实与两条不改玩法的出口。
    const full = /(\d+)\/(\d+)\s*格/.exec(chest);
    if (full?.[1] !== undefined && full[2] !== undefined && Number(full[1]) >= Number(full[2])) {
      // 满箱是硬阻塞，放 urgent 段以免被 240 字预算截断（真机秋10 撞了 4 次）。
      urgent.push(`最近的箱子已满 ${full[1]}/${full[2]} 格：先腾箱（取出或出货）或用 50 木材 craft(Chest)+place_item 添新箱，再往回放`);
    }
  }

  // 放箱子时「身边 8 格里没有空位」：回执其实已经把正确位置写出来了，模型却常原地再试。
  // 真机 2026-11-29 第2年春20 16:40：place_item(宝箱) → 「你站在 (40,64)，身边 8 格里没有能放 宝箱
  // 的空位（5 格放不下，3 格不合摆放规矩，比如：箱子要和农场上已有的箱子放在一起，
  // (40,63) 离最近的箱子 (63,25) 太远了，挨着它放（旁边留一格走路）。已经摆的机器/箱子最多的一片
  // 在 (68,12)-(70,18)（11 台）…」。这类回执**自带答案**（去哪一片、要挨着已有箱子、留一格走路）。
  // ⚠️ 必须用**贪婪**上限：`{0,200}?` 惰性会只匹配到「身边 8 格里没有能放」几个字，
  //    后面「回执已给出的那一片坐标」就永远抓不到（本条提示第一版正是这么写成半句的）。
  const placeNoRoom = /身边\s*8\s*格里没有能放[\s\S]{0,200}/.exec(recentReceipts.slice(-6).join('\n'));
  if (placeNoRoom !== null) {
    // 回执原文是「…在 (68,12)-(70,18)（11 台）」——只取起始坐标（「在」在「一片在」之后，不能要求紧邻）
    const area = /(共|一片|最[多大])[^()]{0,6}(\(\d+,\d+\))\s*-\s*\(\d+,\d+\)/.exec(placeNoRoom[0])?.[2]
      ?? /\(\d+,\d+\)\s*-\s*\(\d+,\d+\)/.exec(placeNoRoom[0])?.[0]?.split('-')[0] ?? '';
    mustFacts.unshift(`放不下是「位置规矩」不是没材料：箱子要**挨着已有箱子/机器**（旁边还得留一格走路），回执已经指出可放的那一片${area === '' ? '' : `（${area} 附近）`}——先 travel_to/move_to 过去再 place_item，站在原地重试还是同一句`);
  }

  // 真机 2026-11-29 冬26 压测：多条持续门槛同时成立时，
  // 原实现 `slice(0, 239) + '…'` 会把**靠后的整条提示拦腰截断**——
  // 提示写得再对，注入不进去就等于没修（实测「还没开门」「背包里有 N 个」
  // 「现在没有对话框」三条全被切掉）。
  //
  // 改为**整条选取**：按优先级逐条累加，超预算就停，绝不切半句。
  // 前面的条目（urgent 段，含本轮新增的持续性门槛）优先保住；
  // 放不下的条目记一条调试日志，便于事后发现「文案太长抢不到预算」。
  // 真机 2026-11-29 冬26 压测第二轮：即便按整条选取，`normal` 里靠前的低价值条目
  // （作物收益数字、白天别 sleep 这类泛泛提醒）仍会抢走预算，
  // 把**刚撞出来的具体事实**（背包里已有 N 个、现在没有对话框）挤掉。
  //
  // 分层判据：来自「刚失败的回执」的条目标成 must（`urgent` 段），
  // 泛泛性提醒（normal）只在预算有余时进。must 内部保持原有先后顺序。
  const must = [...mustFacts, ...urgent];
  const optional = normal;
  const picked: string[] = [];
  let used = 0;
  for (const line of [...must, ...optional]) {
    const sep = picked.length === 0 ? 0 : 1; // '；'
    if (used + sep + line.length > MAX_HINTS_CHARS) break;
    picked.push(line);
    used += sep + line.length;
  }
  const droppedCount = urgent.length + normal.length - picked.length;
  if (droppedCount > 0) {
    // 不打断主链路，只留可查的痕迹（真机日志里 grep HINTS_DROPPED 即可）
    console.debug(`HINTS_DROPPED ${droppedCount} 条（预算 ${MAX_HINTS_CHARS} 已用 ${used}）`);
  }
  return picked.join('；');
}
