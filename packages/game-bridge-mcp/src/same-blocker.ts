/**
 * 同一失败**目标**在短时间内被换着工具/坐标反复撞的检测（V2-P4-01）。
 *
 * 真机 2026-11-28 秋15 09:40 一分钟内连撞 5 次，全是同一个目标「玛妮卧室（要 2 心好感）」：
 *
 *   interact(13,7)   → 走不到(13,7) 旁边（清掉了也过不去）
 *   move_to(13,9)    → 要穿过玛妮的房门，得先和玛妮有 2 心好感才能进
 *   move_to(13,8)    → 同上
 *   give_gift(幸运紫色短裤) → 背包里没有可以送人的“幸运紫色短裤”
 *   interact(13,7)   → 走不到(13,7) 旁边
 *
 * 每一次的工具和参数都不同，所以「同参数同状态」的 action 级防护抓不到；
 * 但它们撞的是**同一个前置条件**（好感门槛 + 那个物品在门后）。
 *
 * 边界（AI-first 红线）：只按回执措辞**聚合事实**并把「同一门槛已被撞 N 次」说出来，
 * 不判定该做什么、不删计划项、不替换模型决策。回执里没写门槛原因的不算。
 */

/** 同一门槛在窗口内撞到几次就提示（换工具换坐标也算同一次撞墙） */
export const SAME_BLOCKER_ALERT_COUNT = 2;

export interface BlockerHit {
  /** 门槛类型（好感 / 房间不可达 / 物品不在背包 …） */
  kind: string;
  /** 门槛的关键标识：npc 名 / 坐标 / 物品名 */
  key: string;
  /** 触发它的工具与回执首行 */
  tool: string;
  line: string;
  /**
   * 「目标物品不在箱子里」专用：回执是否列出了该箱子的实际内容清单。
   * 全窗口都为 true 时才敢说「你翻过的这些箱子都没有」；只要有一次回执没列清单，
   * 就退回「换了箱子还是没有」这种不点名单箱的措辞。
   */
  listed?: boolean;
}

/** 从一条失败回执里认出「这是硬前置门槛」，认不出返回 null。 */
export function detectBlocker(tool: string, summary: string): BlockerHit | null {
  const first = summary.split(/\r?\n/)[0] ?? summary;
  const line = first.slice(0, 160);

  // 好感/剧情门槛：回执会点明「得先和 X 有 N 心好感」「只有 X 的好朋友才能」。
  const favor = /得先和\s*([^\s，。]{1,12})\s*有\s*\d+\s*心好感|只有\s*([^\s，。]{1,12})\s*的(?:好朋友|朋友)/.exec(first);
  if (favor !== null) {
    const who = favor[1] ?? favor[2] ?? '';
    return { kind: '好感门槛', key: who, tool, line };
  }

  // 门里的人/物取不到：清障后仍走不到，或「走不到…房门」。
  if (/走不到[^\n]{0,24}(?:清掉了也过不去|房门)|清掉了也过不去/.test(first)) {
    const coord = /\((\d{1,3})\s*,\s*(\d{1,3})\)/.exec(first);
    const at = coord === null ? '' : `(${coord[1]},${coord[2]})`;
    return { kind: '房间不可达', key: at, tool, line };
  }

  // 任务物品根本不在背包：送不了也交不了。
  // 注意「背包里没有“需要多汁的虫子！”要的东西…（1/100）」是订单进度，不是缺货，
  // 所以只认后面紧跟「背包里能用的有」这条 BWF 缺货回执措辞。
  const missing = /背包里没有可以送人的[“"「]([^”"」]{1,20})[”"」]|背包里没有[“"「]([^”"」]{1,20})[”"」][。\s]*背包里能用的有/.exec(first);
  if (missing !== null) {
    const item = missing[1] ?? missing[2] ?? '';
    return { kind: '物品不在背包', key: item, tool, line };
  }

  // 设备没带投料参数（真机 2026-11-28 秋26 15:30–16:00）：
  // interact(69,15) 连续两次回执「熔炉是空的：要放材料就用 interact 带上 item」，
  // repeat-guard 拦下第三次。这不是「缺材料」而是**参数没带物品**——
  // 归成「加工投料不足」会把模型引去挖矿凑料（白跑一天），所以这条要排在它前面。
  if (/要放材料就用\s*interact\s*带上\s*item/.test(first)) {
    const coord = /\((\d{1,3})\s*,\s*(\d{1,3})\)/.exec(first);
    const at = coord === null ? '' : `(${coord[1]},${coord[2]})`;
    return { kind: '设备未带投料参数', key: at === '' ? 'machine' : at, tool, line };
  }

  // 加工设备缺少投料所需材料（真机 2026-11-28 秋15 19:00）：
  // interact(69,15) 熔炉三连失败分别是「熔炉是空的」「背包里没有铁矿石」「需要 1 块煤炭」，
  // 三条回执讲的是同一个缺口：投料凑不齐。归成一条，别让模型一条一条去撞。
  const machineNeed = /熔炉是空的|没有放进[^。\n]{0,20}熔炉|需要\s*\d+\s*块煤炭|熔炉要\s*\d+\s*个矿石/.exec(first);
  if (machineNeed !== null) {
    const coord = /\((\d{1,3})\s*,\s*(\d{1,3})\)/.exec(first);
    const at = coord === null ? '' : `(${coord[1]},${coord[2]})`;
    return { kind: '加工投料不足', key: at, tool, line };
  }

  // 换箱子找同一样东西、每个箱子都没有（真机 2026-11-28 秋24 09:50）：
  // take_items(68,18, 木材) → 「箱子里没有符合的东西」
  // take_items(69,16, 木材) → 「四周没有可以站的地方」
  // 回执按箱子报，但模型的目标是**同一样物品**。回执原文不带物品名，
  // 只能按「这一句事实」+ 工具归并成一条，把「换了箱子也一样」说出来。
  // ⚠️ 但「哪个箱子里都没有“铜锭”（背包里有 3 个）」（真机 2026-11-28 秋26 12:00）
  // 是**东西已经在背包里**，不是找不到；归成「目标物品不在箱子里」会把模型
  // 引去「换获取方式」白跑。所以这条要排在前面先认。
  const inBag = /哪个箱子里都没有[“"「]([^”"」]{1,20})[”"」][（(]背包里有\s*(\d+)\s*个[）)]/.exec(first);
  if (inBag !== null) {
    return { kind: '物品已在背包', key: `${inBag[1]}x${inBag[2]}`, tool, line };
  }

  if (/箱子里没有符合的东西|哪个箱子里都没有/.test(first)) {
    // ⚠️ 回执若把**这个箱子**的实际内容列了出来（「箱子里（9/36 格）：太阳镜x1、…」），
    // 它只否定了「你翻过的这些箱子」。真机 2026-11-28 冬9 10:00 连续两次 take_items 都带清单，
    // 若措辞写成「哪个箱子里都没有 X」，那就是回执没说过的事实（模型可能只翻了 2 个箱子）。
    // 归并仍按「同一件事」做（回执不带物品名，跨箱子只能按这句事实归），但措辞必须诚实。
    const listed = /箱子里[（(]\s*\d{1,3}\s*\/\s*\d{1,3}\s*格[）)]/.test(first);
    return { kind: '目标物品不在箱子里', key: 'all-chests', tool, line, listed };
  }

  // 箱子四周站不进人（真机 2026-11-28 秋25 17:30）：take_items 对 (69,16) 连撞 5 次，
  // 回执「(69,16) 四周没有可以站的地方」，中间还换过一次 interact(70,16)/(69,18) 也失败。
  // 这是**地形硬约束**：同一个坐标怎么试都进不去，要换箱子或换获取方式。
  const noStand = /\((\d{1,3})\s*,\s*(\d{1,3})\)\s*四周没有可以站的地方/.exec(first);
  if (noStand !== null) {
    return { kind: '箱子不可达', key: `(${noStand[1]},${noStand[2]})`, tool, line };
  }

  // 把宝箱当可交互物（真机 2026-11-28 秋25 17:30）：interact(70,16) 回执
  // 「是宝箱…箱子不用 interact，取东西用 take_items，放东西用 store_items」。
  if (/是宝箱[（(][^）)]*[）)][：:]箱子不用\s*interact|箱子不用\s*interact/.test(first)) {
    const coord = /\((\d{1,3})\s*,\s*(\d{1,3})\)/.exec(first);
    const at = coord === null ? '' : `(${coord[1]},${coord[2]})`;
    return { kind: '箱子误用 interact', key: at === '' ? 'chest' : at, tool, line };
  }

  // 买不起（真机 2026-11-28 秋25 16:30）：buy 回执「钱不够（单价 3000g，你只有 810g）」。
  // 换着买同一件东西、或加数量都不会变，得先攒钱或换更便宜的替代品。
  const poor = /钱不够[（(]单价\s*(\d+)\s*g/.exec(first);
  if (poor !== null) {
    return { kind: '钱不够', key: `${poor[1]}g`, tool, line };
  }

  // 订单投递进度不足（真机 2026-11-28 秋25 16:30）：
  // special_order_dropbox 回执「背包里没有“需要多汁的虫子！”要的东西…（1/100）」——
  // 这是**进度 1/100**，不是参数错也不是背包缺货，容易误以为再投一次就够。
  if (/要的东西|投递箱|放进/.test(first)) {
    const progress = /[（(]\s*(\d{1,4})\s*\/\s*(\d{1,4})\s*[）)]/.exec(first);
    if (progress !== null) {
      const name = /[“"「]([^”"」]{1,24})[”"」]\s*要的东西/.exec(first)?.[1]
        ?? /“([^”]{1,24})”/.exec(first)?.[1]
        ?? '订单';
      return { kind: '订单进度不足', key: `${name} ${progress[1]}/${progress[2]}`, tool, line };
    }
  }

  // 节日布置封路（真机 2026-11-28 秋27 15:20–15:30）：万灵节当天 Town 全天布置，
  // 模型连续两次 travel_to 都被回执挡回「今天是万灵节（Town，22:00-23:50），Town 正在
  // 布置节日，22:00 以前进不去」。这是**时段硬约束**，换目的地（只要经过 Town）也一样挡。
  if (/今天是[^。\n]{0,40}?正在布置节日/.test(first)) {
    // key 取「正在布置节日的那个地点」，取不到再退回节日名
    const place = /，\s*([A-Za-z]{2,20})\s*正在布置节日/.exec(first)?.[1]
      ?? /([A-Za-z]{2,20})\s*正在布置节日/.exec(first)?.[1]
      ?? /今天是([^（(，,\n]{1,12})/.exec(first)?.[1]
      ?? '';
    return { kind: '节日封路', key: place, tool, line };
  }

  // 节日还没开始就调 festival enter（真机 2026-11-28 秋27 20:00）：
  // 回执「万灵节 22:00 才开始，先去做别的，到点再来」。
  const festNotYet = /([^\s，,。]{1,12})\s*(\d{1,2}:\d{2})\s*才开始/.exec(first);
  if (festNotYet !== null && /festival|节日|才开始/.test(first)) {
    return { kind: '节日未开始', key: `${festNotYet[1] ?? ''} ${festNotYet[2] ?? ''}`.trim(), tool, line };
  }

  // 路线根本不存在（真机 2026-11-28 冬1 16:30）：travel_to 回执
  // 「找不到从 Mine 到 Sewer 的路线」。下水道这类地点要先满足进入条件（生锈钥匙），
  // 不是「换一条路」能解决的；换起点/换说法也一样。
  const noRoute = /找不到从\s*([A-Za-z]{2,20})\s*到\s*([A-Za-z]{2,20})\s*的路线/.exec(first);
  if (noRoute !== null) {
    return { kind: '路线不通', key: `${noRoute[1]}→${noRoute[2]}`, tool, line };
  }

  // 商店还没开门（真机 2026-11-28 冬10 06:00）：travel_to 回执
  // 「木匠的商店（ScienceHouse）还没开门（营业 09:00-20:00，现在 06:00），还要 180 分钟才开，
  //  走过去大约 60 分钟，到了还得在门口干等 40 分钟，没有出发。先干别的，07:40 左右再出发」
  // 回执已经把开门时间、路程、以及在门口干等多久都算给模型了，它仍连撞 3 次同一家店。
  // 这是时段硬约束：在开门时间之前再出发，结果只会一样（到了干等）。
  // 回执可能被前缀包住（「去 塞巴斯蒂安 那里（…）失败：木匠的商店（ScienceHouse）还没开门…」），
  // 所以不做行首锚定，只认「（英文地点名）还没开门（营业 hh:mm-hh:mm」这一段。
  const closed = /（([A-Za-z]{2,24})）还没开门（营业\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}/.exec(first);
  if (closed !== null) {
    return { kind: '商店未开门', key: closed[1] ?? '', tool, line };
  }

  // 送礼次数上限（真机 2026-11-28 冬12 16:30 连撞 2 次「今天已经给 乔迪 送过礼了」；
  // 冬13 06:50 撞「这周已经给 乔迪 送了 2 次，下周一再送（生日当天不受限制）」）。
  // 这是**游戏硬规则**：每天每 NPC 一次、每周两次；当天/当周内再送结果不会变，
  // 换物品名、换 force=true 都不行（回执明说生日当天才不受限制）。
  const giftLimit = /(?:今天已经给\s*([^\s，。]{1,12})\s*送过礼了|这周已经给\s*([^\s，。]{1,12})\s*送了\s*\d+\s*次[^\n]{0,20}下周一再送)/.exec(first);
  if (giftLimit !== null) {
    const who = giftLimit[1] ?? giftLimit[2] ?? '';
    const weekly = giftLimit[1] === undefined;
    // ⚠️ 每日上限与每周上限是**同一个目标**（给这个人送礼今天/这周已经用完了），
    // 真机 2026-11-28 冬12/冬13 分别撞过一次；若 kind 或 key 不同就会各自只有 1 次、
    // 永远达不到阈值，等于没提示。所以 kind 统一、key 只用人名。
    return { kind: '送礼次数上限', key: who, tool, line };
  }

  // 合成材料不足（真机 2026-11-28 冬14 12:40）：craft({"recipe":"Chest"}) 回执
  // 「材料不够，宝箱 需要：木材 x50；木材 还差 50（要 50，有 0）」。
  // ⚠️ 而同一次 travel_to 的回执刚说「顺手把战利品收进了箱子：树液x3、木材x26」——
  // **回农场会自动把战利品存进箱子**，背包当场清零；craft 只认背包，
  // 于是「明明刚捡到 26 木材」却报「有 0」。模型容易以为木材丢了或再去砍树。
  const noMaterial = /材料不够[，,]\s*([^\n]{0,40}?)需要[：:]\s*([^\n]{1,120}?)[；;]\s*([^\s（(]{1,16})\s*还差\s*(\d+)\s*（要\s*(\d+)[，,]\s*有\s*(\d+)）/.exec(first);
  if (noMaterial !== null) {
    return { kind: '合成材料不足', key: noMaterial[3] ?? '', tool, line };
  }

  // 一次性事件已经做过（真机 2026-11-29 冬16 19:10）：夜市 mermaid_show 回执
  // 「美人鱼表演已经看过、珍珠也拿过了（每个存档只有一次），不用再去。
  //  真想再看一遍传 again=true」。
  // 这类是**存档级一次性**：同一存档里再调多少次都不会有新产出。
  const onceOnly = /(?:已经看过|已经做过|已经拿过了)[^。\n]{0,30}不用再去|每个存档只有一次/.exec(first);
  if (onceOnly !== null) {
    // 「失败：美人鱼表演已经看过…」→ 取「已经」之前的最后一段作为事件名
    const what = /(?:^|[：:])\s*([^\n：:，。]{1,20}?)已经(?:看过|做过)/.exec(first)?.[1]?.trim();
    return { kind: '一次性事件已完成', key: what ?? tool, tool, line };
  }

  // 工具升级材料不足（真机 2026-11-29 冬17 11:00）：upgrade_tool 回执
  // 「升级 十字镐 → 铜十字镐 还不够：材料差 5 个铜锭（要 5 个，背包里有 0 个；
  //  可以先 list_chests item=铜锭 看看箱子里有没有，矿石放进熔炉加煤炭能炼成锭）」。
  // 与「合成材料不足」同类：**只认背包**，而东西往往在箱子里（冬15 那个箱子就有铜锭x12）。
  // 回执本身已经把两条解法给出了，这里只把它归成门槛别让模型重复撞。
  const upgradNeed = /还不够[：:]\s*材料差\s*(\d+)\s*个\s*([^\s（(，。]{1,16})/.exec(first);
  if (upgradNeed !== null) {
    return { kind: '升级材料不足', key: upgradNeed[2] ?? '', tool, line };
  }

  // 工具正在升级中，不在手上（真机 2026-11-29 冬17）：
  // upgrade_tool 成功的回执写「把 十字镐 交给 Clint 升级成 铜十字镐…**升级期间这件工具不能用！**」，
  // 20 分钟后模型就调 explore_mine，撞「没有镐子，没法在矿洞里敲石头」。
  // 这是**动作副作用**：升级会暂时收走工具，模型没把它当资源缺口。
  if (/没有镐子[^\n]{0,20}没法在矿洞里敲石头|升级期间这件工具不能用|正在铁匠铺升级[^。\n]{0,20}同一时间只能升级一件/.test(first)) {
    // ⚠️ key 不能取具体工具名：「没有镐子」得到「镐子」、「铜十字镐正在升级」得到「铜十字镐」，
    // 两条会分到不同 key、各撞 1 次，永远达不到阈值 2（第一版就是这么写的，单测当场报空 section）。
    // 它们讲的是**同一件事**：现在有工具被 Clint 收着。所以用一个固定 key。
    return { kind: '工具升级中不可用', key: 'clint', tool, line };
  }

  // 流动商人没有固定柜台（真机 2026-11-29 冬17 16:40 / 18:00）：open_shop 回执
  // 「Traveler 在这里找不到柜台或者店主，没法像玩家一样走过去开」，紧接着 buy 报
  // 「没有打开商店，先用 open_shop」——形成 **open_shop → buy 失败 → 再 open_shop** 的循环。
  // 这是**场所性质**：旅行商人（猪车）不是固定店铺，open_shop 这种「走过去开柜台」
  // 的模型对它不适用。换时间/换位置都不会变成固定柜台。
  const noCounter = /找不到柜台或者店主/.exec(first);
  if (noCounter !== null) {
    const who = /(?:^|[：:])\s*([^\s，。：]{1,16})\s*在这里/.exec(first)?.[1]?.trim();
    return { kind: '不是固定店铺', key: who ?? 'traveler', tool, line };
  }

  return null;
}

export interface BlockerAlert {
  kind: string;
  key: string;
  count: number;
  tools: string[];
  lastLine: string;
  text: string;
  /** 见 BlockerHit.listed */
  listed?: boolean;
}

/**
 * 在最近回执里找「同一门槛被换着方法撞了 ≥N 次」。
 * 返回的 text 只陈述事实：撞了几次、用了哪些工具、最近原文，并指出「换工具换坐标不会改变这个门槛」。
 */
export function buildSameBlockerSection(recentReceipts: readonly string[]): string {
  const window = recentReceipts.slice(-12);
  const hits = new Map<string, BlockerAlert>();
  for (const receipt of window) {
    const m = /^FAILED\s+([A-Za-z_]+)\s*[:：]\s*([\s\S]*)$/.exec(receipt);
    if (m?.[1] === undefined) continue;
    const tool = m[1];
    const summary = m[2] ?? '';
    const hit = detectBlocker(tool, summary);
    if (hit === null) continue;
    const id = `${hit.kind}\u0000${hit.key}`;
    const prev = hits.get(id);
    if (prev === undefined) {
      hits.set(id, {
        kind: hit.kind, key: hit.key, count: 1,
        tools: [tool], lastLine: hit.line,
        text: '',
        ...(hit.listed !== undefined ? { listed: hit.listed } : {}),
      });
    } else {
      prev.count += 1;
      if (!prev.tools.includes(tool)) prev.tools.push(tool);
      prev.lastLine = hit.line;
      // 只有每一次回执都带箱内清单，才敢说「翻过的这些箱子都没有」。
      if (hit.listed !== true) prev.listed = false;
    }
  }

  const alerts = [...hits.values()].filter((a) => a.count >= SAME_BLOCKER_ALERT_COUNT);
  if (alerts.length === 0) return '';
  const lines = alerts.map((a) => {
    const who = a.key === '' ? '' : `「${a.key}」`;
    // 投料缺口额外把「回执只说了需要什么、没说你有没有」这条讲清楚：
    // 真机 2026-11-28 秋16 22:00 熔炉连撞 2 次，回执写「需要 1 块煤炭」而背包里根本没有煤炭，
    // 模型以为再试一次就行。必须让它先核对背包。
    const extra = a.kind === '加工投料不足'
      ? '\n  回执只说明这个设备需要什么，不代表你背包里已经有；先按背包核对缺哪一样，缺就先去弄到（买/挖/翻箱），别对着设备反复按。'
      : a.kind === '设备未带投料参数'
        ? '\n  设备是空的不是缺材料：interact 必须带 item（比如 {"x":69,"y":15,"item":"铜矿石"}），不带 item 再按多少次都是同一句话。'
        : a.kind === '目标物品不在箱子里'
        ? (a.listed === true
          ? '\n  回执每次括号里都列了**当时那个箱子**的实际内容：要的东西不在你翻过的这些箱子里。可以按 list_chests({}) 的全览挑下一个没翻过的箱子，也可以换获取方式（自己种/挖/买/砍树）；别对着同一个箱子重试。'
          : '\n  已经换了箱子还是没有：这一样东西在你翻过的这些箱子里都没有。要么换获取方式（自己种/挖/买/砍树），要么换个目标，别再逐箱试。')
        : a.kind === '箱子不可达'
          ? '\n  这个箱子周围没有能站的位置，换相邻格、换动作都不会变；暂时当它拿不到，改用别的箱子或别的获取方式。'
          : a.kind === '箱子误用 interact'
            ? '\n  宝箱不是用 interact 开的：取东西用 take_items，放东西用 store_items，别再对着箱子 interact。'
            : a.kind === '钱不够'
              ? '\n  钱不够这件东西就不会卖出：别再对它 buy/sell，先攒钱（卖货/交任务）或换更便宜的替代方案。'
              : a.kind === '订单进度不足'
                ? '\n  括号里是订单的**已完成/总量**，不是「还差几件就够」；反复投同一批货不加进度，要按回执写的地点去凑够数量。'
                : a.kind === '物品已在背包'
                  ? '\n  回执说箱子里没有，但你背包里本来就有——不用再翻箱子，直接用背包里的那份（出货/交任务/投料都只认背包）。'
                  : a.kind === '节日封路'
                    ? '\n  节日当天这个地点整天在布置、进不去；只要路线要经过它也一样过不去。换成不经过该地点的安排，到回执写的开场时间再去（入场用 festival enter）。'
                    : a.kind === '节日未开始'
                      ? '\n  节日还没到开场时间：早调 festival enter 不会生效，先做别的事，到回执写的时间再去。'
                      : a.kind === '路线不通'
                        ? '\n  这个地点现在没有可达路线（多半要先进条件，比如下水道要先拿到生锈钥匙）。换起点、换说法都不通，别反复 travel_to 同一处。'
                        : a.kind === '商店未开门'
                          ? '\n  回执已经把开门时间、路程和「到了还要干等多久」都算给你了：在开门之前再出发结果只会一样。先做别的事，到回执写的时间再出发。'
                          : a.kind === '送礼次数上限'
                          ? '\n  这是游戏的硬规则（每人每天 1 次、每周 2 次）：当天/当周内再送、换物品、加 force=true 都不会成功。回执写的「生日当天不受限制」是唯一例外。'
                          : a.kind === '合成材料不足'
                          ? (() => {
                            // ⚠️ 必须区分「背包里 0 个」与「背包里有一部分」：
                            // - 有 0 个（冬14 12:40）：多半是刚回农场、材料被自动收进箱子了；
                            // - 有 27 个（冬19 11:30）：「木材 还差 23（要 50，有 27）」是**真的不够**，
                            //   得去砍树/换配方，说「去箱子取」会指错方向。
                            const have = /有\s*(\d+)\s*[）)]\s*$|有\s*(\d+)\s*[）)]/.exec(a.lastLine);
                            const n = Number(have?.[1] ?? have?.[2] ?? '0');
                            return n > 0
                              ? `\n  背包里现有 ${n} 个还不够：这是**真的缺量**，得先去弄到更多（砍树/挖矿/买），或换一个用量更少的配方。craft 只认背包，凑齐后再合成。`
                              : '\n  craft 只认**背包**里的材料。而回到农场时回执会写「顺手把战利品收进了箱子」——东西被自动存进箱子后背包就是 0，所以「刚捡到」的材料不在手上。要合成先 take_items 从箱子取出来，或先别回农场就近合成；别以为材料丢了又去砍树。';
                          })()
                          : a.kind === '一次性事件已完成'
                          ? '\n  这是**存档级一次性**内容：同一存档里再调多少次都不会有新产出（回执说「每个存档只有一次」）。把它从今天的计划里划掉，或标成 done，别再排进后续日程。'
                          : a.kind === '升级材料不足'
                          ? '\n  upgrade_tool 只认**背包**里的锭/矿。回执已给出两条解法：先 list_chests({"item":"..."}) 查箱子里有没有现成的，或把矿石放进熔炉（还要煤炭）炼成锭再取出来。别对着铁匠柜台反复升级。'
                          : a.kind === '工具升级中不可用'
                          ? '\n  upgrade_tool 成功的回执就写着「升级期间这件工具不能用」和「2 天后来铁匠铺用 upgrade_tool 领取」——工具是被 Clint 收走的，不是你丢了。这几天别排需要它的活（敲石头/砍树/锄地），到日子去领回来。'
                          : a.kind === '不是固定店铺'
                          ? '\n  这不是固定店铺（旅行商人/猪车一类）：open_shop 那套「走过去开柜台」对它不适用，所以在它那里 open_shop→buy 只会一直失败。要么直接和商人对话交易，要么干脆跳过这家的今日清单。'
                          : '\n  换工具、换相邻坐标都不会让这个门槛消失——它是要满足某个前置条件（好感/剧情/物品在门后）才会开。';
    return `- ${a.kind}${who} 已在最近 ${a.count} 次失败里反复挡路（用过 ${a.tools.join(' / ')}），最近一次：${a.lastLine}${extra}`;
  });
  return `\n\n## 同一门槛被反复撞（真实回执事实）\n${lines.join('\n')}`;
}
