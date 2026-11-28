import { describe, expect, it } from 'vitest';
import { buildSameBlockerSection, detectBlocker, SAME_BLOCKER_ALERT_COUNT } from './same-blocker';

/** 真机 2026-11-28 秋15 09:40 的原始回执序列（一分钟内连撞 5 次，工具与坐标都不同）。 */
const FALL15 = [
  'FAILED interact: 失败：走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）',
  'FAILED move_to: 失败：找不到通往(13,9)的路（要穿过玛妮的房门，得先和玛妮有 2 心好感才能进）',
  'FAILED move_to: 失败：找不到通往(13,8)的路（要穿过玛妮的房门，得先和玛妮有 2 心好感才能进）',
  'FAILED give_gift: 失败：背包里没有可以送人的“幸运紫色短裤”。背包里能用的有：甜豌豆、石头',
  'FAILED interact: 失败：走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）',
];

describe('same-blocker（同一门槛被换着方法反复撞）', () => {
  it('认得出好感门槛，并取到 npc 名', () => {
    const hit = detectBlocker('move_to', '失败：找不到通往(13,9)的路（要穿过玛妮的房门，得先和玛妮有 2 心好感才能进）');
    expect(hit?.kind).toBe('好感门槛');
    expect(hit?.key).toBe('玛妮');
  });

  it('认得出「清障后仍走不到」的房间不可达，并取到坐标', () => {
    const hit = detectBlocker('interact', '失败：走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）');
    expect(hit?.kind).toBe('房间不可达');
    expect(hit?.key).toBe('(13,7)');
  });

  it('认得出「物品根本不在背包」', () => {
    const hit = detectBlocker('give_gift', '失败：背包里没有可以送人的“幸运紫色短裤”。背包里能用的有：甜豌豆');
    expect(hit?.kind).toBe('物品不在背包');
    expect(hit?.key).toBe('幸运紫色短裤');
  });

  it('普通失败（无门槛线索）不当作门槛', () => {
    expect(detectBlocker('craft', '失败：材料不够，宝箱 需要：木材 x50；木材 还差 20')).toBeNull();
  });

  it('换箱子找同一样东西、每个都没有 → 归成「目标物品不在箱子里」（秋24 09:50）', () => {
    // 真机：take_items(68,18, 木材) 失败「箱子里没有符合的东西」
    //       take_items(69,16, 木材) 失败「(69,16) 四周没有可以站的地方」
    // 回执按箱子报，模型目标却是同一样物品 → 换箱子也一样。
    expect(detectBlocker('take_items', '失败：箱子里没有符合的东西')?.kind).toBe('目标物品不在箱子里');
    expect(detectBlocker('list_chests', '失败：哪个箱子里都没有“韭葱”')?.kind).toBe('目标物品不在箱子里');
    const section = buildSameBlockerSection([
      'FAILED take_items: 失败：箱子里没有符合的东西，箱子里（18/36 格）：煤炭x152',
      'FAILED take_items: 失败：箱子里没有符合的东西，箱子里（7/36 格）：石头x168',
    ]);
    expect(section).toContain('目标物品不在箱子里');
    // 两次回执都带箱内清单 → 措辞不能说成「哪个箱子里都没有」（回执没说过），
    // 只能说「你翻过的这些箱子里都没有」，并允许按全览挑下一个箱子。
    expect(section).toContain('要的东西不在你翻过的这些箱子里');
    expect(section).toContain('list_chests');
    expect(section).not.toContain('现在哪个箱子里都没有');
    expect(section).toContain('别对着同一个箱子重试');
  });

  it('回执没带箱内清单时，才用「换了箱子还是没有」口径（不点名单箱）', () => {    const section = buildSameBlockerSection([
      'FAILED take_items: 失败：箱子里没有符合的东西',
      'FAILED take_items: 失败：箱子里没有符合的东西',
    ]);
    expect(section).toContain('已经换了箱子还是没有');
    expect(section).toContain('在你翻过的这些箱子里都没有');
    expect(section).not.toContain('回执每次括号里都列了');
  });

  it('认得出「不是固定店铺」（冬17 Traveler 无柜台导致 open_shop→buy 循环）', () => {
    const line = '失败：Traveler 在这里找不到柜台或者店主，没法像玩家一样走过去开';
    const hit = detectBlocker('open_shop', line);
    expect(hit?.kind).toBe('不是固定店铺');
    expect(hit?.key).toBe('Traveler');
    const section = buildSameBlockerSection([
      `FAILED open_shop: ${line}`,
      `FAILED open_shop: ${line}`,
      'FAILED buy: 失败：没有打开商店，先用 open_shop',
    ]);
    expect(section).toContain('不是固定店铺');
    expect(section).toContain('open_shop→buy 只会一直失败');
  });

  it('认得出「工具升级中不可用」（冬17 升级镐子后 20 分钟去下矿）', () => {
    const hit = detectBlocker('explore_mine', '失败：没有镐子，没法在矿洞里敲石头');
    expect(hit?.kind).toBe('工具升级中不可用');
    // 升级成功的回执本身也带这句警告
    expect(detectBlocker('upgrade_tool', '成功：把 十字镐 交给 Clint 升级成 铜十字镐（花费 2000g + 5个铜锭），2 天后来铁匠铺用 upgrade_tool 领取。升级期间这件工具不能用！')?.kind)
      .toBe('工具升级中不可用');
    // 同义回执：正在升级时又调 upgrade_tool
    expect(detectBlocker('upgrade_tool', '失败：铜十字镐 正在铁匠铺升级，还要 2 天，同一时间只能升级一件')?.kind)
      .toBe('工具升级中不可用');
    const section = buildSameBlockerSection([
      'FAILED explore_mine: 失败：没有镐子，没法在矿洞里敲石头',
      'FAILED upgrade_tool: 失败：铜十字镐 正在铁匠铺升级，还要 2 天，同一时间只能升级一件',
    ]);
    expect(section).toContain('工具升级中不可用');
    expect(section).toContain('工具是被 Clint 收走的');
  });

  it('认得出升级材料不足（冬17 11:00 铜锭 0 个但箱子里有 12 个）', () => {
    const line = '失败：升级 十字镐 → 铜十字镐 还不够：材料差 5 个铜锭（要 5 个，背包里有 0 个；可以先 list_chests item=铜锭 看看箱子里有没有，矿石放进熔炉加煤炭能炼成锭）（这次没有出门）';
    const hit = detectBlocker('upgrade_tool', line);
    expect(hit?.kind).toBe('升级材料不足');
    expect(hit?.key).toBe('铜锭');
    const section = buildSameBlockerSection([`FAILED upgrade_tool: ${line}`, `FAILED upgrade_tool: ${line}`]);
    expect(section).toContain('升级材料不足');
    expect(section).toContain('upgrade_tool 只认**背包**');
  });

  it('认得出一次性事件已完成（冬16 19:10 美人鱼表演已看过）', () => {
    const hit = detectBlocker('mermaid_show', '失败：美人鱼表演已经看过、珍珠也拿过了（每个存档只有一次），不用再去。真想再看一遍传 again=true');
    expect(hit?.kind).toBe('一次性事件已完成');
    expect(hit?.key).toBe('美人鱼表演');
    const section = buildSameBlockerSection([
      'FAILED mermaid_show: 失败：美人鱼表演已经看过、珍珠也拿过了（每个存档只有一次），不用再去',
      'FAILED mermaid_show: 失败：美人鱼表演已经看过、珍珠也拿过了（每个存档只有一次），不用再去',
    ]);
    expect(section).toContain('一次性事件已完成');
    expect(section).toContain('存档级一次性');
  });

  it('认得出合成材料不足（冬14 12:40 木材刚被自动存箱，craft 报有 0）', () => {
    const hit = detectBlocker('craft', '失败：材料不够，宝箱 需要：木材 x50；木材 还差 50（要 50，有 0）。标了【留着】的材料制作时照样能用，不是它拦的');
    expect(hit?.kind).toBe('合成材料不足');
    expect(hit?.key).toBe('木材');
    const section = buildSameBlockerSection([
      'FAILED craft: 失败：材料不够，宝箱 需要：木材 x50；木材 还差 50（要 50，有 0）',
      'FAILED craft: 失败：材料不够，宝箱 需要：木材 x50；木材 还差 50（要 50，有 0）',
    ]);
    expect(section).toContain('合成材料不足');
    expect(section).toContain('craft 只认**背包**');
    expect(section).toContain('take_items');
  });

  it('材料「有一部分但不够」要说去弄更多，不能说去箱子取（冬19 11:30 木材 27/50）', () => {
    const line = '失败：材料不够，宝箱 需要：木材 x50；木材 还差 23（要 50，有 27）';
    const section = buildSameBlockerSection([`FAILED craft: ${line}`, `FAILED craft: ${line}`]);
    expect(section).toContain('真的缺量');
    expect(section).toContain('砍树');
    // 这条不该说「去箱子取」（那是「有 0 个」才成立的说法）
    expect(section).not.toContain('被自动存进箱子');
  });

  it('认得出送礼次数上限（冬12 每日 / 冬13 每周）', () => {
    const daily = detectBlocker('give_gift', '失败：今天已经给 乔迪 送过礼了，每人每天只能送一次');
    expect(daily?.kind).toBe('送礼次数上限');
    const weekly = detectBlocker('give_gift', '失败：这周已经给 乔迪 送了 2 次，下周一再送（生日当天不受限制）');
    expect(weekly?.kind).toBe('送礼次数上限');
    // 每日限额与每周限额是同一个目标（给这个人送礼已用完），必须归并到同一 key
    expect(daily?.key).toBe('乔迪');
    expect(weekly?.key).toBe('乔迪');
    const section = buildSameBlockerSection([
      'FAILED give_gift: 失败：今天已经给 乔迪 送过礼了，每人每天只能送一次',
      'FAILED give_gift: 失败：这周已经给 乔迪 送了 2 次，下周一再送（生日当天不受限制）',
    ]);
    expect(section).toContain('送礼次数上限');
    expect(section).toContain('换物品、加 force=true 都不会成功');
  });

  it('认得出「商店还没开门」（冬10 06:00 连撞木匠店 3 次）', () => {
    const line = '失败：木匠的商店（ScienceHouse）还没开门（营业 09:00-20:00，现在 06:00），还要 180 分钟才开，走过去大约 60 分钟，到了还得在门口干等 40 分钟，没有出发。先干别的，07:40 左右再出发';
    const hit = detectBlocker('travel_to', line);
    expect(hit?.kind).toBe('商店未开门');
    expect(hit?.key).toBe('ScienceHouse');
    // 回执带前缀（give_gift 包了一层「去 X 那里失败：…」）也要认得出
    expect(detectBlocker('give_gift', `失败：去 塞巴斯蒂安 那里（SebastianRoom）失败：${line.slice(3)}`)?.key).toBe('ScienceHouse');
    const section = buildSameBlockerSection([`FAILED travel_to: ${line}`, `FAILED travel_to: ${line}`]);
    expect(section).toContain('商店未开门');
    expect(section).toContain('在开门之前再出发结果只会一样');
  });

  it('同一门槛被不同工具撞够次数 → 生成事实段，并说明换工具/换坐标无用', () => {
    const section = buildSameBlockerSection(FALL15);
    expect(section).toContain('好感门槛');
    expect(section).toContain('玛妮');
    expect(section).toContain('换工具、换相邻坐标都不会让这个门槛消失');
    // 只撞 1 次的不该出现在提示里
    expect(section).toContain('房间不可达');
    expect(section).not.toContain('幸运紫色短裤');
  });

  it('次数不够阈值时不出提示', () => {
    expect(SAME_BLOCKER_ALERT_COUNT).toBe(2);
    expect(buildSameBlockerSection(FALL15.slice(0, 2))).toBe('');
    expect(buildSameBlockerSection([])).toBe('');
  });

  it('认得出「只有 X 的好朋友才能」这种措辞', () => {
    const hit = detectBlocker('move_to', '失败：只有玛妮的好朋友才能进入她的卧室');
    expect(hit?.kind).toBe('好感门槛');
    expect(hit?.key).toBe('玛妮');
  });

  it('认得出「背包里没有“X”」的第二种措辞', () => {
    const hit = detectBlocker('give_gift', '失败：背包里没有“花椰菜”。背包里能用的有：石头');
    expect(hit?.kind).toBe('物品不在背包');
    expect(hit?.key).toBe('花椰菜');
  });

  it('同一工具撞同一门槛两次：tools 只记一次', () => {
    const twice = [
      'FAILED move_to: 失败：要穿过房门，得先和玛妮有 2 心好感才能进',
      'FAILED move_to: 失败：要穿过房门，得先和玛妮有 2 心好感才能进',
    ];
    const section = buildSameBlockerSection(twice);
    expect(section).toContain('次失败里反复挡路');
    expect(section).toContain('用过 move_to）');
  });

  it('熔炉两条不同回执归成同一缺口「加工投料不足」', () => {
    const three = [
      'FAILED interact: 失败：(69,15) 的熔炉是空的',
      'FAILED interact: 失败：铁矿石 没有放进 (69,15) 的熔炉：游戏提示：需要 1 块煤炭。熔炉要 5 个矿石（石英 1 个）+ 背包里 1 个煤炭',
    ];
    const section = buildSameBlockerSection(three);
    expect(section).toContain('加工投料不足');
    expect(section).toContain('(69,15)');
    // 回执只说「需要 1 块煤炭」，没说背包里有没有 —— 必须让它先核对背包
    expect(section).toContain('不代表你背包里已经有');
    expect(section).not.toContain('换工具、换相邻坐标都不会让这个门槛消失');
  });

  it('只在熔炉同样措辞时才归为投料缺口，普通「背包里没有」仍算物品不在背包', () => {
    expect(detectBlocker('give_gift', '失败：背包里没有“花椰菜”。背包里能用的有：石头')?.kind).toBe('物品不在背包');
    expect(detectBlocker('interact', '失败：铁矿石 没有放进 (69,15) 的熔炉：游戏提示：需要 1 块煤炭')?.kind).toBe('加工投料不足');
  });

  it('房间不可达但回执里没有坐标时，key 为空且提示不出现空「」', () => {
    const noCoord = [
      'FAILED interact: 失败：走不到门口的远古斑点（清掉了也过不去）',
      'FAILED interact: 失败：走不到门口的远古斑点（清掉了也过不去）',
    ];
    const section = buildSameBlockerSection(noCoord);
    expect(section).toContain('房间不可达');
    expect(section).not.toContain('「」');
  });

  it('箱子四周站不进人 → 归成「箱子不可达」（秋25 17:30）', () => {
    // 真机 2026-11-28 秋25 17:30：take_items 对 (69,16) 连撞 5 次，中间换过 interact(70,16)/(69,18)
    const receipts = [
      'FAILED take_items: 失败：(69,16) 四周没有可以站的地方',
      'FAILED interact: 失败：(70,16) 是宝箱（里面有 破损的眼镜x2）：箱子不用 interact，取东西用取回物品（take_items）',
      'FAILED take_items: 失败：(69,16) 四周没有可以站的地方',
    ];
    const hit = detectBlocker('take_items', '失败：(69,16) 四周没有可以站的地方');
    expect(hit?.kind).toBe('箱子不可达');
    expect(hit?.key).toBe('(69,16)');
    const section = buildSameBlockerSection(receipts);
    expect(section).toContain('箱子不可达');
    expect(section).toContain('(69,16)');
  });

  it('把宝箱当可交互物 → 归成「箱子误用 interact」', () => {
    const line = '失败：(70,16) 是宝箱（里面有 破损的眼镜x2）：箱子不用 interact，取东西用取回物品（take_items）（可以传 x=70 y=16 指定这个箱子）';
    const hit = detectBlocker('interact', line);
    expect(hit?.kind).toBe('箱子误用 interact');
    expect(hit?.key).toBe('(70,16)');
    // 没有坐标时也不出空「」
    const section = buildSameBlockerSection([
      'FAILED interact: 失败：这是宝箱：箱子不用 interact，取东西用取回物品',
      'FAILED interact: 失败：这是宝箱：箱子不用 interact，取东西用取回物品',
    ]);
    expect(section).toContain('箱子误用 interact');
    expect(section).not.toContain('「」');
  });

  it('买不起 → 归成「钱不够」（秋25 16:30）', () => {
    const line = '失败：钱不够（单价 3000g，你只有 810g）';
    const hit = detectBlocker('buy', line);
    expect(hit?.kind).toBe('钱不够');
    expect(hit?.key).toBe('3000g');
    const section = buildSameBlockerSection([`FAILED buy: ${line}`, `FAILED buy: ${line}`]);
    expect(section).toContain('钱不够');
    expect(section).toContain('先攒钱');
  });

  it('订单投递进度不足 → 归成「订单进度不足」，并说清括号是已完成/总量（秋25 16:30）', () => {
    const line = '失败：背包里没有“需要多汁的虫子！”要的东西：把虫肉放进威利房子旁边的桶里。（1/100）';
    const hit = detectBlocker('special_order_dropbox', line);
    expect(hit?.kind).toBe('订单进度不足');
    expect(hit?.key).toContain('1/100');
    const section = buildSameBlockerSection([`FAILED special_order_dropbox: ${line}`, `FAILED special_order_dropbox: ${line}`]);
    expect(section).toContain('订单进度不足');
    expect(section).toContain('已完成/总量');
    // 普通「背包里没有 X」不应被它抢走
    expect(detectBlocker('ship_items', '失败：背包里没有“翡翠”。背包里能用的有：石头')?.kind).toBe('物品不在背包');
  });

  it('订单进度回执里没有书名号时 key 退回「订单」；没有分数时不算门槛', () => {
    const bare = detectBlocker('special_order_dropbox', '失败：投递箱要的东西还没凑够（3/20）');
    expect(bare?.kind).toBe('订单进度不足');
    expect(bare?.key).toBe('订单 3/20');
    // 有「投递箱」字样但没有 完成数/总量 → 不认
    expect(detectBlocker('special_order_dropbox', '失败：投递箱在威利房子旁边')).toBeNull();
  });

  it('缺货回执两种措辞都能取到物品名', () => {
    expect(detectBlocker('give_gift', '失败：背包里没有可以送人的“黄水仙”')?.key).toBe('黄水仙');
    expect(detectBlocker('ship_items', '失败：背包里没有“翡翠”。背包里能用的有：石头')?.key).toBe('翡翠');
    // 只有「背包里没有“X”」但没有「能用的有」→ 不算缺货（避免吃掉订单进度）
    expect(detectBlocker('ship_items', '失败：背包里没有“翡翠”')).toBeNull();
  });

  it('设备空格提示「要放材料就用 interact 带上 item」→ 归成「设备未带投料参数」（秋26 15:30）', () => {
    const line = '失败：(69,15) 的熔炉是空的：要放材料就用 interact 带上 item（比如熔炉放 5 个矿石，背包里还要有煤炭）';
    const hit = detectBlocker('interact', line);
    expect(hit?.kind).toBe('设备未带投料参数');
    expect(hit?.key).toBe('(69,15)');
    const section = buildSameBlockerSection([`FAILED interact: ${line}`, `FAILED interact: ${line}`]);
    expect(section).toContain('设备未带投料参数');
    expect(section).toContain('必须带 item');
    // 真正的「缺煤炭」仍归「加工投料不足」
    expect(detectBlocker('interact', '失败：铁矿石 没有放进 (69,15) 的熔炉：游戏提示：需要 1 块煤炭')?.kind).toBe('加工投料不足');
  });

  it('节日布置封路 → 归成「节日封路」，并点明经过它也一样过不去（秋27 15:20）', () => {
    const line = '失败：今天是万灵节（Town，22:00-23:50），Town 正在布置节日，22:00 以前进不去，去 Blacksmith 又只能经过那里。先做不经过 Town 的事，22:00 以后再去';
    const hit = detectBlocker('travel_to', line);
    expect(hit?.kind).toBe('节日封路');
    expect(hit?.key).toBe('Town');
    const section = buildSameBlockerSection([`FAILED travel_to: ${line}`, `FAILED travel_to: ${line}`]);
    expect(section).toContain('节日封路');
    expect(section).toContain('也一样过不去');
  });

  it('路线不通 → 归成「路线不通」，并点明换起点换说法都不通（冬1 16:30）', () => {
    const line = '失败：找不到从 Mine 到 Sewer 的路线';
    const hit = detectBlocker('travel_to', line);
    expect(hit?.kind).toBe('路线不通');
    expect(hit?.key).toBe('Mine→Sewer');
    const section = buildSameBlockerSection([`FAILED travel_to: ${line}`, `FAILED travel_to: ${line}`]);
    expect(section).toContain('路线不通');
    expect(section).toContain('生锈钥匙');
    // 「走不到门口的 X（清掉了也过不去）」仍归房间不可达，不被抢走
    expect(detectBlocker('interact', '失败：走不到门口的远古斑点（清掉了也过不去）')?.kind).toBe('房间不可达');
  });

  it('节日还没开场就调 festival enter → 归成「节日未开始」（秋27 20:00）', () => {
    const line = '失败：万灵节 22:00 才开始，先去做别的，到点再来';
    const hit = detectBlocker('festival', line);
    expect(hit?.kind).toBe('节日未开始');
    expect(hit?.key).toContain('22:00');
    const section = buildSameBlockerSection([`FAILED festival: ${line}`, `FAILED festival: ${line}`]);
    expect(section).toContain('节日未开始');
    expect(section).toContain('还没到开场时间');
  });

  it('设备空格提示没有坐标时 key 退回 machine', () => {
    const hit = detectBlocker('interact', '失败：熔炉是空的：要放材料就用 interact 带上 item');
    expect(hit?.kind).toBe('设备未带投料参数');
    expect(hit?.key).toBe('machine');
  });

  it('「哪个箱子里都没有 X（背包里有 N 个）」是已在背包，不能归成「不在箱子里」（秋26 12:00）', () => {
    const line = '失败：哪个箱子里都没有“铜锭”（背包里有 3 个）';
    const hit = detectBlocker('list_chests', line);
    expect(hit?.kind).toBe('物品已在背包');
    expect(hit?.key).toBe('铜锭x3');
    // 普通「哪个箱子里都没有 X」仍是「目标物品不在箱子里」
    expect(detectBlocker('list_chests', '失败：哪个箱子里都没有“韭葱”')?.kind).toBe('目标物品不在箱子里');
    const section = buildSameBlockerSection([`FAILED list_chests: ${line}`, `FAILED list_chests: ${line}`]);
    expect(section).toContain('物品已在背包');
  });

  it('没有坐标的普通失败、非 FAILED 行、空摘要都被跳过', () => {
    expect(detectBlocker('move_to', '走不到那里')).toBeNull();
    const mixed = [
      'COMPLETED interact: 成功：交互后打开了界面：对话框：你好呀。',
      'FAILED interact:',
      'FAILED move_to: 失败：要穿过房门，得先和玛妮有 2 心好感才能进',
      'FAILED interact: 失败：走不到(13,7) 旁边（清掉了也过不去）',
      'FAILED interact: 失败：走不到(13,7) 旁边（清掉了也过不去）',
    ];
    const section = buildSameBlockerSection(mixed);
    expect(section).toContain('房间不可达');
    // 好感门槛只出现 1 次，未达阈值
    expect(section).not.toContain('好感门槛');
  });

  it('同一门槛被三种工具撞：tools 保留全部三种', () => {
    const three = [
      'FAILED move_to: 失败：要穿过房门，得先和玛妮有 2 心好感才能进',
      'FAILED interact: 失败：要穿过房门，得先和玛妮有 2 心好感才能进',
      'FAILED travel_to: 失败：要穿过房门，得先和玛妮有 2 心好感才能进',
    ];
    const section = buildSameBlockerSection(three);
    expect(section).toContain('move_to / interact / travel_to');
  });

  it('对话文本含换行时只看首行（多行回执不误判）', () => {
    const hit = detectBlocker('move_to', '失败：要穿过房门，得先和玛妮有 2 心好感才能进\n第二行：背包里没有“铁矿石”');
    expect(hit?.kind).toBe('好感门槛');
  });

  it('空摘要与无门槛回执都不算门槛', () => {
    expect(detectBlocker('move_to', '')).toBeNull();
    expect(buildSameBlockerSection(['FAILED move_to:', 'FAILED move_to:'])).toBe('');
  });

  it('熔炉投料回执没有坐标时提示里不出现空「」', () => {
    const noCoord = [
      'FAILED interact: 失败：熔炉是空的',
      'FAILED interact: 失败：熔炉是空的',
    ];
    const section = buildSameBlockerSection(noCoord);
    expect(section).toContain('加工投料不足');
    expect(section).not.toContain('「」');
  });
});
