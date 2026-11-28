/**
 * 跨日失败动作账本（V2-P4-01，2026-11-28 秋5 真机）。
 *
 * 真机现象：夏28 已经学到「(69,16) 四周没有可以站的地方 → 站位不可达」，
 * 但秋5 换了一天、失败记忆窗口（最近 8 条回执）被新回执冲掉后，模型又在
 * **同一个坐标**连续失败 3 次，心得本里那条教训也没被检索到（检索只看
 * 季节/地点/状态原文，不看失败上下文）。
 *
 * 这里补一个**只陈述事实**的账本：
 *   - 按「工具 + 关键参数（坐标/物品/地点）」归并，跨日保留；
 *   - 同一签名累计失败 ≥ 阈值时，生成一句事实提示（写明次数与最近原文）；
 *   - 不判定该怎么办、不改回执状态、不替模型选动作（符合 AI-first 红线）。
 *
 * 关键参数提取规则保持保守：坐标 (x,y)、物品名、location 目标，只取能稳定
 * 复现的那一个，避免把不同问题误并成同一签名。
 */
import { createHash } from 'node:crypto';
/** 同一签名累计失败多少次才提示（1 次可能是偶发，2 次即开始像物理限制） */
export const FAILED_ACTION_ALERT_THRESHOLD = 2;
/**
 * 同一签名累计多少次就按「确认不可达」陈述（2026-11-28 秋14 真机）：
 * `take_items(69,16)` 累计 15 次全是「四周没有可以站的地方」，而夜里自我复盘写下的心得
 * 却是「属站位不可达，应先靠近或换站」——这条心得会怂恿它继续撞同一个点。
 * 同一坐标被其它箱子/建筑围死时，换站位根本无从下手，必须按事实说成「取不到」。
 */
export const UNREACHABLE_CONFIRM_COUNT = 4;
/**
 * 账本最多保留多少条签名（避免无限增长）。
 *
 * 真机 2026-11-28 秋20：上限 60 恰好卡在临界点 —— 两季跑下来攒了 60+ 条不同签名，
 * 满额后开始淘汰，**最该保留的那条**（`take_items|(69,16)`，累计 41 次、
 * 「四周被围死取不到」这个全程最有价值的教训）反倒因为「插入得早」被砍掉，
 * 速查里再也看不到它。越常踩的坑越容易被淘汰，完全是反的。
 * 提到 160 条：两季实测签名量约 60~90 条（每天新增 1~3 条），
 * 160 条足够装下好几个季度的教训，又不至于让文件无限长。
 */
export const FAILED_ACTION_LEDGER_LIMIT = 160;

export interface FailedActionRecord {
  /** 签名（工具 + 关键参数摘要） */
  signature: string;
  /** 工具名 */
  tool: string;
  /** 提取出的关键参数摘要，如 "(69,16)" / "AnimalShop" / "普通蘑菇" */
  subject: string;
  /** 累计失败次数 */
  count: number;
  /** 最近一次失败的游戏时钟 */
  lastClock: string;
  /** 最近一次失败所在的游戏日期键，如 "1-秋11"（用来区分「今天还在犯」与「历史遗留」） */
  lastDayKey?: string;
  /** 今天（lastDayKey 当天）已经失败几次。跨日重置为 1 */
  todayCount?: number;
  /** 最近一次失败原文（首行） */
  lastSummary: string;
  /** 最近一次失败时间戳 */
  lastTs: string;
  /** 首次出现的游戏日期键，如 "1-秋5" */
  firstDayKey: string;
}

/** 从失败回执原文里提取「稳定可复现」的关键参数摘要。 */
export function extractFailureSubject(tool: string, summary: string): string {
  // 去掉回执前缀的「失败：」，避免把同一原因归并成不同签名
  const detail = summary.replace(/^失败[:：]\s*/, '').trim();
  // 坐标：失败点几乎都是坐标相关
  const coord = /\((\d{1,3})\s*,\s*(\d{1,3})\)/.exec(detail);
  if (coord?.[1] !== undefined && coord[2] !== undefined) return `(${coord[1]},${coord[2]})`;
  // 物品名：引号内的物品
  const quoted = /[“"「]([^”"」\s]{1,20})[”"」]/.exec(detail);
  if (quoted?.[1] !== undefined) return quoted[1];
  // 地点：还没开门 / 进不去这类（地点常带中英文括号，如「玛妮的牧场（AnimalShop）」）
  const place = /([A-Za-z]{2,20})[）)]?(?:还没开门|进不去)/.exec(detail);
  if (place?.[1] !== undefined) return place[1];
  // 原因首句归并（按前 20 字）
  return detail.split(/[，。\n]/)[0]?.slice(0, 20) ?? '';
}

/** 失败回执 → 账本记录；非失败回执返回 null。 */
export function parseFailedActionRecord(receipt: string, clock: string, dayKey: string, ts: string): FailedActionRecord | null {
  const m = /^FAILED\s+([^\s:：]+)\s*[:：]\s*(.*)$/s.exec(receipt);
  if (m?.[1] === undefined) return null;
  const tool = m[1];
  const detail = (m[2] ?? '').trim();
  if (detail === '') return null;
  const subject = extractFailureSubject(tool, detail);
  const signature = `${tool}|${subject}`;
  return {
    signature,
    tool,
    subject,
    count: 1,
    lastClock: clock,
    lastDayKey: dayKey,
    todayCount: 1,
    lastSummary: detail.split('\n')[0]?.slice(0, 160) ?? '',
    lastTs: ts,
    firstDayKey: dayKey,
  };
}

/** 账本状态（可序列化，跨日保留） */
export interface FailedActionLedger {
  records: FailedActionRecord[];
}

/** 空账本 */
export function createFailedActionLedger(): FailedActionLedger {
  return { records: [] };
}

/** 记入一次失败；同签名累计计数并更新最近一次原文。 */
export function recordFailedAction(ledger: FailedActionLedger, record: FailedActionRecord): FailedActionLedger {
  const existing = ledger.records.find((r) => r.signature === record.signature);
  const records = existing === undefined
    ? [...ledger.records, record]
    : ledger.records.map((r) => (r.signature === record.signature
      ? {
        ...r,
        count: r.count + 1,
        lastClock: record.lastClock,
        lastSummary: record.lastSummary,
        lastTs: record.lastTs,
        ...(record.lastDayKey === undefined
          ? {}
          : {
            lastDayKey: record.lastDayKey,
            // 同一天继续累加，跨日重置为 1（这样「今天已 N 次」才是当天的真实次数）
            todayCount: r.lastDayKey === record.lastDayKey ? (r.todayCount ?? 0) + 1 : 1,
          }),
      }
      : r));
  // 上限淘汰：**不能纯按插入顺序砍最旧的**。
  // 真机 2026-11-28 秋20：账本满 60 条后，`take_items|(69,16)`（累计 41 次、
  // 全程最有价值的一条教训：四周被围死取不到）被当成「最旧的一条」挤掉了，
  // 速查里再也看不到它 —— 越常踩的坑越容易被淘汰，这是反的。
  // 改为：超限时优先保留累计失败次数多的（count 降序），同次数保留较新的（lastTs 降序）。
  const trimmed = records.length > FAILED_ACTION_LEDGER_LIMIT
    ? [...records]
      .sort((a, b) => (b.count - a.count) || (b.lastTs.localeCompare(a.lastTs)))
      .slice(0, FAILED_ACTION_LEDGER_LIMIT)
      .sort((a, b) => a.lastTs.localeCompare(b.lastTs))
    : records;
  return { records: trimmed };
}

/**
 * 按失败原文给出**一条**具体方向（依据回执真实措辞，不是玩法规则）：
 * 真机 2026-11-28 秋7：take_items 在 (69,16) 累计失败 4 次、interact (13,7) 失败 3 次，
 * 只给「五大类方向」太笼统，模型仍会原样重试同一坐标；给一条对得上号的更有效。
 */
export function concreteHintForFailure(summary: string): string {
  if (/四周没有可以站的地方|四周没有可站/.test(summary)) {
    return '取放箱前先 move_to 到箱子相邻的空地再调该工具（若该点四周被其它箱子/建筑围死，换站也进不去，那就取不到，换用别的箱子）';
  }
  if (/走不到|找不到通往|路被封|被挡住了/.test(summary)) {
    // 真机 2026-11-28 秋9→秋14：interact(13,7) 跨日反复失败，回执原文是
    // 「走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）」——这是**确认不可达**，
    // 而原提示「换另一侧接近」等于鼓励继续试。清过障仍走不到就不再是站位问题。
    if (/清掉了也过不去|清掉.{0,6}也过不去/.test(summary)) {
      return '这个点在已清障后从可达区域仍走不到（不是站位或杂物问题）：换别的目标，或放弃这条计划项并写明原因';
    }
    return '先走到回执提到的可站坐标或换另一侧接近';
  }
  if (/没有可以交互的东西/.test(summary)) {
    // 真机 2026-11-28：interact(69,15) 跨日累计失败 41 次，回执原文
    // 「(69,15) 没有可以交互的东西。附近 3 格内能交互的：宝箱(69,14)、宝箱(69,16)…」
    // —— 回执已经把正确答案写在句子里，模型却继续对原坐标 interact。
    // 冬1/冬2 同样的形态又出现在 (3,14)「附近能交互的：克林特(3,13)」。
    return '回执已经列出附近能交互的目标：照着括号里的坐标/名字调用（比如「克林特(3,13)」就用 interact({"npc":"克林特"})，宝箱用 take_items/ store_items），别对原坐标再 interact';
  }
  if (/得先和.*有\s*\d+\s*心好感|需要.*好感/.test(summary)) return '当天再试不会变，先做别的、改日再来';
  // 真机 2026-11-28 秋26–秋27：(69,15) 熔炉累计失败 38 次，绝大多数是「设备是空的：
  // 要放材料就用 interact 带上 item」。账本只给通用方向时它照样重试，这里直接给调用形状。
  if (/是空的[^\n]{0,40}带上\s*item/.test(summary)) {
    return '设备是空的不是缺料：interact 必须带 item（熔炉还要背包里有煤炭），不带 item 按多少次都是同一句';
  }
  if (/还没开门|营业\s*\d{2}:\d{2}-\d{2}:\d{2}/.test(summary)) return '先做别的，等营业时间再出发';
  if (/哪个箱子里都没有|箱子里没有符合的东西/.test(summary)) return '先 list_chests({}) 看全览再决定去哪找';
  if (/是宝箱|是出货箱|不用\s*interact/.test(summary)) return '箱子走 take_items / store_items / ship_items，不用 interact';
  // 真机 2026-11-28 秋20：ship_items 被拒「史莱姆泥 是社区中心“冒险家的”要交的，卖了就交不了」。
  // 这跟好感门是同一类问题——同一门槛（要交任务的东西不能卖）被按物品名拆成
  // ship_items|建筑 / ship_items|冒险家的 / ship_items|冬季采集 多条，单条永远到不了阈值。
  if (/要交的|卖了就交不了|先留着/.test(summary)) {
    return '这东西要交任务/收集包，卖了交不了：交完（或交不了就留着）之前别再调 ship_items';
  }
  if (/没有打开商店/.test(summary)) return '先 open_shop({}) 再 buy';  // 真机 2026-11-28 秋11 09:20-10:40：连着 8 次 open_shop 失败「对着柜台按了动作键，没弹出商店」，
  // 而同一坐标 12:30 之后 interact 又能打开——原因是刚跟皮埃尔聊完天，他离开了柜台走动。
  // 这是真实游戏行为，不是参数错：把事实说清楚，别再原地连试。
  if (/没弹出商店|店主不在柜台/.test(summary)) {
    return '店主此刻不在柜台（刚聊过天/送过礼，或他正在店里走动）：过一阵他回到柜台才开得了，先做别的事，别原地连试';
  }
  return '';
}

/**
 * 生成事实提示段：只列出「累计失败 ≥ 阈值」的签名，写明次数、参数与最近原文。
 * 跨日也保留（这正是「夏28 学过、秋5 又踩」要治的病）。
 *
 * 选哪几条：不能只按累计次数排序。
 * 真机 2026-11-28 秋11：账本累计 60 条，`take_items(69,16)` 当天又失败 5 次，
 * 但按次数排前 5 永远被历史遗留的大数字占住（interact DialogueBox 22 次、
 * interact(13,7) 11 次、till_area 11 次、open_shop 8 次）——**今天正在犯的错
 * 一条都显示不出来**。改成两段：① 今天失败过的签名（按今天次数排）；
 * ② 历史累计（按总次数排，补足到 5 条）。今天的永远优先占位。
 */
export function buildFailedActionLedgerSection(ledger: FailedActionLedger, currentDayKey?: string): string {
  // 先按门槛合并（好感门按 npc、「要交任务的物品不能卖」按门槛），
  // 否则同一门槛被拆成多条、每条都到不了阈值（真机 2026-11-28 秋17/秋20）。
  // 合并只影响**显示**，不改账本签名、不改历史累计。
  const merged = mergeByBlockerSubject(ledger.records);
  const repeated = merged.filter((r) => r.count >= FAILED_ACTION_ALERT_THRESHOLD);
  if (repeated.length === 0) return '';

  const isToday = (r: FailedActionRecord): boolean =>
    currentDayKey !== undefined && r.lastDayKey === currentDayKey;
  /**
   * 今天这一段必须按**今天次数**排，不能按累计总数排（2026-11-28 18:43 真机秋14）：
   * interact(13,7) 累计 11 次、今天 2 次，而 take_items(69,16) 累计 15 次、今天只有 1 次，
   * 按总数排就会把「今天刚撞了 2 次的门」挤到后面。缺 todayCount 的旧账本退回总数。
   */
  const todayRank = (r: FailedActionRecord): number => r.todayCount ?? r.count;
  const today = repeated.filter(isToday).sort((a, b) => todayRank(b) - todayRank(a));
  const older = repeated.filter((r) => !isToday(r)).sort((a, b) => b.count - a.count);
  // 今天 0 条时（典型：新进程刚起来、还没失败过）仍要显示历史，但也不能让
  // 「同一坐标历史上失败过很多次」被埋掉——所以历史段里按「是否今天还在犯」优先。
  const picked = [...today.slice(0, 4), ...older].slice(0, 5);

  const lines = picked.map((r) => {
    const todayTally = isToday(r) && r.todayCount !== undefined && r.todayCount > 0
      ? `，今天已 ${r.todayCount} 次`
      : '';
    const crossDay = currentDayKey !== undefined && r.firstDayKey !== currentDayKey
      ? `（首次见于${r.firstDayKey}，跨日重复）`
      : '';
    const hint = concreteHintForFailure(r.lastSummary);
    const hintText = hint === '' ? '' : ` → ${hint}`;
    // 跨日累计到「确认不可达」的次数时，额外把结论摆出来（秋14：(69,16) 累计 15 次仍是
    // 「四周没有可以站的地方」，夜里自我复盘却写成「应先靠近或换站」，等于继续鼓励重试）。
    const hopeless = r.count >= UNREACHABLE_CONFIRM_COUNT
      && /四周没有可以站的地方|四周没有可站|清掉了也过不去|哪个箱子里都没有/.test(r.lastSummary);
    const hopelessText = hopeless ? '；该限制在多次尝试后仍未消失，这个目标已不是「再试一次」能解决的' : '';
    return `- ${r.tool} 在「${r.subject}」已累计失败${r.count}次${todayTally}${crossDay}，最近一次（${r.lastClock}）：${r.lastSummary.slice(0, 120)}${hintText}${hopelessText}`;
  });
  return '\n\n## 跨日累计失败动作（真实回执事实）\n'
    + lines.join('\n')
    + '\n以上失败在之前的日子里也发生过，通常对应未改变的物理或前置限制。请先对照当前状态核对回执点名的限制是否仍然存在：'
    + '站位不可达就换一个相邻的可站坐标取放；门未开就先做别的事等营业；'
    + '物品不存在就先 list_chests({}) 查全览；路线不通就改用经过的中转地图；'
    + '需要好感/剧情条件才能进的房门或对话（回执会写「得先和 xx 有 N 心好感」这类），当天再试也不会有变化，可先去做别的、改日再来。'
    + '确认限制已消失前，不要在同一个坐标或同一个目标上原样重试。';
}

/**
 * 晨间计划专用的「确认不可行」速查（真机 2026-11-28 秋17）。
 *
 * 现象：秋17 晨间计划里又出现「去 (69,16) 相邻空地取木材和铁矿石」（该箱四周被围死）
 * 与「去 AnimalShop 捡紫色短裤」（要 2 心好感才进得去）——这两条账本里早就有，
 * 但整段账本提示很长（含历史累计、方向建议、跨日标记），排在晨间 prompt 中段，
 * 编排时容易被当成背景信息略过。
 *
 * 这里只抽「累计已达确认次数 **且** 原因属物理不可逆」的条目，一行一条、最多 4 条，
 * 由调用方放在晨间 prompt 最前面。仍然只陈述事实与限制，不指定今天该做什么。
 */
export function buildUnreachableBrief(ledger: FailedActionLedger): string {
  const hopeless = mergeByBlockerSubject(ledger.records)
    .filter((r) => r.count >= UNREACHABLE_CONFIRM_COUNT && isPhysicallyBlocked(r.lastSummary))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);
  if (hopeless.length === 0) return '';
  const lines = hopeless
    .map((r) => `- ${r.tool} 在「${r.subject}」已失败 ${r.count} 次：${r.lastSummary.replace(/^失败[:：]\s*/, '').split(/\r?\n/)[0]?.slice(0, 90) ?? ''}`);
  // 真机 2026-11-28 秋20：本轮速查已写明「interact 在「(13,7)」已失败 12 次」，
  // 模型照样排了「去玛妮牧场找紫色短裤(13,7)并交刘易斯」，why 写成「该格已累计失败2次，
  // 最多试一次邻居坐标」——它把「别再原样重试」理解成「换个相邻坐标还能试」。
  // 而这里是清障后仍走不到的物理不可达：换邻居坐标同样进不去（秋14 已用 (69,16) 证过同一坑）。
  // 只陈述这一条物理事实，不指定今天该做什么。
  lines.push('- 上面这些是清障后仍然走不到/拿不到的位置（不是站位或杂物问题）：换相邻坐标、换工具、换个说法都一样进不去。要推进同一件事只能换目标（别的箱子/别的获得方式），或者等前置条件真的变了。');
  return lines.join('\n');
}

/**
 * 按「门槛类型 + 主体」把散条目合并计数（真机 2026-11-28 秋17）。
 *
 * 现象：玛妮卧室那扇 2 心好感的门被拆成 6 条账本条目——move_to(13,7) 2 次、
 * move_to(14,8)/(12,7)/(13,9)/(13,8) 各 1 次——因为账本按「工具 + 坐标」签名。
 * 单条永远到不了确认阈值，可实际是同一扇门撞了 6 次。
 * 这里只合并计数用于「确认不可行」速查，不改账本本身、不改签名规则。
 */
function mergeByBlockerSubject(records: readonly FailedActionRecord[]): FailedActionRecord[] {
  const groups = new Map<string, FailedActionRecord>();
  // 合并时保留 todayCount：账本段的「今天这一段」按它排序（真机秋14 修过）。
  // 另外：若新来的 summary 比已存的更「能说明不可达」，就换成它 ——
  // 真机 2026-11-28 秋22：(13,7) 一带聚了 14 次，但最后一条是「找不到通往(13,10)…被挡住了」，
  // 把「清掉了也过不去」这条更强的判据覆盖掉了，于是整簇被踢出速查。
  const STRONGER = /清掉了也过不去|四周没有可以站|哪个箱子里都没有/;
  const merge = (prev: FailedActionRecord | undefined, r: FailedActionRecord, subject: string, key: string): FailedActionRecord => {
    if (prev === undefined) return { ...r, subject, signature: key };
    const prevStrong = STRONGER.test(prev.lastSummary);
    const nextStrong = STRONGER.test(r.lastSummary);
    // 更强的 summary 优先；同等强度才用较新的
    const useNext = nextStrong || !prevStrong;
    return {
      ...prev,
      count: prev.count + r.count,
      todayCount: (prev.todayCount ?? 0) + (r.todayCount ?? 0),
      // 时间字段永远取最新（它表示「最近一次」）；
      // summary 取更能说明不可达的那条（见上面 STRONGER 注释）
      lastClock: r.lastClock,
      lastDayKey: r.lastDayKey,
      lastTs: r.lastTs,
      ...(useNext ? { lastSummary: r.lastSummary } : {}),
    };
  };
  for (const r of records) {
    const summary = r.lastSummary;
    // 好感/剧情门优先级最高：它讲的是「怎么都进不去」的根因（要 N 心好感），
    // 比「走不到某个坐标」更有信息量。必须先判，否则会被下面的邻近聚类抢走。
    const favor = /得先和\s*([^\s，。]{1,12})\s*有\s*\d+\s*心好感|只有\s*([^\s，。]{1,12})\s*的(?:好朋友|朋友)/.exec(summary);
    if (favor !== null) {
      const who = favor[1] ?? favor[2] ?? '';
      const key = `favor\u0000${who}`;
      groups.set(key, merge(groups.get(key), r, `${who}的好感门`, key));
      continue;
    }
    // 「走不到/找不到通往」类：按**邻近坐标**归并（真机 2026-11-28 秋22）。
    // 现象：牧场的门被拆成 interact(13,7) 13 次 + interact(12,7) 1 次 +
    // move_to(12,7)/(13,9)/(13,8) 各 1 次；单条只有 (13,7) 到得了阈值，
    // 而模型换到 (12,7) 后又一次都不知道自己在撞同一扇门。
    // 这里只按「物理邻近」聚类（坐标距离 ≤ 3 视为同一处），不需要知道那是什么东西，
    // 不猜语义、不写死任何玩法规则。
    const unreachable = /走不到\s*\((\d{1,3})\s*,\s*(\d{1,3})\)|找不到通往\s*\((\d{1,3})\s*,\s*(\d{1,3})\)/.exec(summary);
    if (unreachable !== null) {
      const x = Number(unreachable[1] ?? unreachable[3]);
      const y = Number(unreachable[2] ?? unreachable[4]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        // 找已存在的近似簇（曼哈顿距离 ≤ 3）
        let hitKey: string | null = null;
        for (const key of groups.keys()) {
          if (!key.startsWith('near\u0000')) continue;
          const [, cx, cy] = key.split('\u0000');
          if (cx === undefined || cy === undefined) continue;
          if (Math.abs(Number(cx) - x) + Math.abs(Number(cy) - y) <= 3) { hitKey = key; break; }
        }
        const key = hitKey ?? `near\u0000${x}\u0000${y}`;
        const anchor = key.split('\u0000').slice(1).join(',');
        groups.set(key, merge(groups.get(key), r, `(${anchor}) 一带`, key));
        continue;
      }
    }
    // 「要交任务/收集包的东西不能卖」：同一门槛按物品名被拆成多条
    // （真机 2026-11-28 秋20：ship_items|建筑 / ship_items|冒险家的 / ship_items|冬季采集），
    // 单条永远到不了阈值，实际是同一个门槛。按门槛归并。
    // 注意：这个门槛是**可恢复**的（交完任务就能卖），所以不进「确认不可行」速查，
    // 只让账本段能把它聚成一条显示（见 buildFailedActionLedgerSection 的合并用）。
    if (/要交的|卖了就交不了|先留着/.test(summary)) {
      const key = 'reserved\u0000sell-blocked';
      groups.set(key, merge(groups.get(key), r, '要交任务的物品', key));
      continue;
    }
    // 其余保持原签名累计
    const prev = groups.get(r.signature);
    groups.set(r.signature, prev === undefined ? r : { ...prev, count: prev.count + r.count });
  }
  return [...groups.values()];
}
/** 物理不可逆的失败原因（不会因为再试一次而消失）。 */
function isPhysicallyBlocked(summary: string): boolean {
  return /四周没有可以站的地方|四周没有可站|清掉了也过不去|哪个箱子里都没有|得先和[^。\n]{0,12}有\s*\d+\s*心好感|只有[^。\n]{0,12}的(?:好朋友|朋友)/.test(summary);
}

/** 账本落盘格式（与心得本同目录，按存档分文件，跨日与跨进程保留） */export interface FailedActionLedgerFile {
  version: 1;
  records: FailedActionRecord[];
}

/** 从落盘文件恢复账本；损坏文件安全退回空账本，绝不阻断决策。 */
export function parseFailedActionLedgerFile(raw: unknown): FailedActionLedger {
  const file = raw as Partial<FailedActionLedgerFile> | null;
  if (file === null || typeof file !== 'object' || !Array.isArray(file.records)) return createFailedActionLedger();
  const records: FailedActionRecord[] = [];
  for (const item of file.records) {
    if (typeof item !== 'object' || item === null) continue;
    const r = item as Partial<FailedActionRecord>;
    if (typeof r.signature !== 'string' || typeof r.tool !== 'string' || typeof r.count !== 'number') continue;
    if (r.count < 1) continue;
    records.push({
      signature: r.signature,
      tool: r.tool,
      subject: typeof r.subject === 'string' ? r.subject : '',
      count: Math.floor(r.count),
      lastClock: typeof r.lastClock === 'string' ? r.lastClock : '',
      ...(typeof r.lastDayKey === 'string' ? { lastDayKey: r.lastDayKey } : {}),
      ...(typeof r.todayCount === 'number' && Number.isFinite(r.todayCount) && r.todayCount > 0
        ? { todayCount: Math.floor(r.todayCount) }
        : {}),
      lastSummary: typeof r.lastSummary === 'string' ? r.lastSummary : '',
      lastTs: typeof r.lastTs === 'string' ? r.lastTs : '',
      firstDayKey: typeof r.firstDayKey === 'string' ? r.firstDayKey : '未知',
    });
  }
  // 上限淘汰：**不能纯按插入顺序砍最旧的**。
  // 真机 2026-11-28 秋20：账本满 60 条后，`take_items|(69,16)`（累计 41 次、
  // 全程最有价值的一条教训：四周被围死取不到）被当成「最旧的一条」挤掉了，
  // 速查里再也看不到它 —— 越常踩的坑越容易被淘汰，这是反的。
  // 改为：超限时优先保留累计失败次数多的（count 降序），同次数保留较新的（lastTs 降序）。
  const trimmed = records.length > FAILED_ACTION_LEDGER_LIMIT
    ? [...records]
      .sort((a, b) => (b.count - a.count) || (b.lastTs.localeCompare(a.lastTs)))
      .slice(0, FAILED_ACTION_LEDGER_LIMIT)
      .sort((a, b) => a.lastTs.localeCompare(b.lastTs))
    : records;
  return { records: trimmed };
}

/** 账本序列化为落盘格式 */
export function serializeFailedActionLedger(ledger: FailedActionLedger): FailedActionLedgerFile {
  return { version: 1, records: ledger.records };
}
