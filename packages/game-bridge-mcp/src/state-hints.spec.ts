/** 环境障碍摘要（T-M6-57）：商店打烊/无鱼竿/低空位/箱子摘要 + ≤240 字上限。 */
import { describe, expect, it } from 'vitest';
import { buildReceiptWindow } from './receipt-window';
import {
  extractEnvironmentHints,
  hasToolInBag,
  parseFarmSummary,
  parseSeedInventory,
  parseWeekday,
  seedShopStatus,
} from './state-hints';

const STATE = `时间：第1年春16日 07:30（Tue），天气：晴
金钱：640g  体力：98/270  生命：100/100
## 背包
0: 斧头
1: 十字镐
5: 防风草种子 x15
6: 木材 x22
背包空位：2 个（共 12 格）`;

describe('extractEnvironmentHints', () => {
  it('早上 8:30：鱼店未开门 + 无鱼竿 + 只剩 2 格', () => {
    const hints = extractEnvironmentHints(STATE, 8 * 60 + 30, []);
    expect(hints).toContain('背包没有鱼竿');
    expect(hints).toContain('list_chests');
    expect(hints).toContain('09:00 前');
    expect(hints).toContain('背包只剩 2 个空位');
  });

  it('商店里最便宜的也买不起 → 说明开商店是白耗时间（真机 2026-11-28 冬12 书摊开合 2 次）', () => {
    const stateRaw = '时间：第1年冬12日 16:26（Fri）\n## 位置\n地点：Town\n金钱：7g';
    const receipts = [
      'COMPLETED interact: 成功：交互后打开了界面：当前界面：商店界面（Bookseller）。你的钱：7g。用 buy 购买、sell 出售、close_menu 离开。商品：\n  0: 樵夫周刊 10000g 库存1\n  1: 采矿月刊 5000g 库存1\n  5: 价格目录 3000g',
    ];
    const hints = extractEnvironmentHints(stateRaw, 16 * 60 + 26, receipts);
    expect(hints).toContain('买不起');
    expect(hints).toContain('7g');
    expect(hints).toContain('白耗时间');
    // 钱够买最便宜那件时不该出现（回执里的「你的钱」也要同步改成够花）
    const rich = extractEnvironmentHints(
      stateRaw.replace('金钱：7g', '金钱：20000g'),
      16 * 60 + 26,
      [receipts[0]!.replace('你的钱：7g', '你的钱：20000g')],
    );
    expect(rich).not.toContain('白耗时间');
  });

  it('一笔花掉绝大部分现金时点明现金见底（真机 2026-11-28 冬12 16:17 买书 3000g）', () => {
    const stateRaw = '时间：第1年冬12日 16:20（Fri）\n## 位置\n地点：ArchaeologyHouse\n金钱：7g';
    const receipts = ['COMPLETED buy: 成功：买了 1 个 价格目录，花费 3000g，剩余 7g'];
    const hints = extractEnvironmentHints(stateRaw, 16 * 60 + 20, receipts);
    expect(hints).toContain('花了 3000g');
    expect(hints).toContain('现金基本见底');
    expect(hints).toContain('ship_items');
    // 小额消费不该触发（避免噪音）
    const small = extractEnvironmentHints(stateRaw, 16 * 60 + 20, ['COMPLETED buy: 成功：买了 3 个 沙拉，花费 660g，剩余 3690g']);
    expect(small).not.toContain('现金基本见底');
  });

  it('低血 + 无回血食物 + 钱不够 → 把「商店这条路也走不通」摆出来（真机 2026-11-28 冬12 14:20）', () => {
    const stateRaw = '时间：第1年冬12日 14:20（Fri）\n## 位置\n地点：UndergroundMine56\n金钱：7g';
    const receipts = [
      'FAILED fight: 失败：生命只剩 49/125，背包里没有能回血的食物（只有要交的 鬼鱼（社区中心"特色鱼类"要交），没舍得吃），赶紧撤退。挥了 0 下，打倒 0 只',
    ];
    const hints = extractEnvironmentHints(stateRaw, 14 * 60 + 20, receipts);
    expect(hints).toContain('7g');
    expect(hints).toContain('商店那条路现在也走不通');
    // 金钱与低血两条要同时出现，不能只说其中一半
    expect(hints).toContain('没有能回血的食物');
  });

  it('矿里低效食物撑不住时说明别再硬挖（冬20 绿藻 +13，体力 270 挖到 14）', () => {
    const stateRaw = [
      '时间：第1年冬20日 15:00（Sun）',
      '## 位置',
      '地点：Mine',
      '体力：45/270',
      '## 背包（6/24）',
      '  0: 十字镐（手持）',
      '  1: 绿藻 x4 [可食用 +13体力]',
    ].join('\n');
    const hints = extractEnvironmentHints(stateRaw, 15 * 60, []);
    expect(hints).toContain('每份只回 13 体力');
    expect(hints).toContain('掉得比这快');
  });

  it('本周送礼已满时持续提示，别等再次被拒（冬19 09:00 与 16:30 相隔 7.5 小时）', () => {
    const stateRaw = '时间：第1年冬19日 16:30（Thu）\n## 位置\n地点：Town';
    const hints = extractEnvironmentHints(stateRaw, 16 * 60 + 30, [
      'FAILED give_gift: 失败：这周已经给 乔迪 送了 2 次，下周一再送（生日当天不受限制）',
    ]);
    expect(hints).toContain('乔迪');
    expect(hints).toContain('这周的送礼次数已用完');
    expect(hints).toContain('本周做不到');
  });

  it('同一轮连撞 ≥2 家「还没开门」要叫停逐个试店（冬26 06:10 连撞三家）', () => {
    const hints = extractEnvironmentHints('时间：第1年冬26日 06:10（Tue）', 6 * 60 + 10, [
      'FAILED travel_to: 失败：铁匠（Blacksmith）还没开门（营业 09:00-16:00，现在 06:00）',
      'FAILED travel_to: 失败：皮埃尔的杂货店（SeedShop）还没开门（营业 09:00-21:00，现在 06:10）',
      'FAILED travel_to: 失败：鱼店（FishShop）还没开门（营业 09:00-17:00，现在 06:10）',
    ]);
    expect(hints).toContain('连着 3 家还没开门');
    expect(hints).toContain('别逐个试');
    // 只撞 1 家不重复提示（时间型提示已有）
    expect(extractEnvironmentHints('时间：第1年冬26日 06:10', 6 * 60 + 10, [
      'FAILED travel_to: 失败：铁匠（Blacksmith）还没开门（营业 09:00-16:00，现在 06:00）',
    ])).not.toContain('逐个试店只会白跑');
  });

  it('节日「没有主活动」时要说清离开会跳过整天（冬25 09:10→22:10）', () => {
    const hints = extractEnvironmentHints('时间：第1年冬25日 09:10（Mon）', 9 * 60 + 10, [
      'COMPLETED festival: 成功：冬日星盛宴没有要主机开始的主活动，送了礼物才有交换剧情。可以 festival greet 或者 festival leave',
    ]);
    expect(hints).toContain('没有主活动');
    expect(hints).toContain('跳到节日结束');
    expect(hints).toContain('12–13 小时');
    // 没有这条回执时不出现
    expect(extractEnvironmentHints('时间：第1年冬25日 09:10', 9 * 60 + 10, [
      'COMPLETED festival: 成功：送给了 艾利欧特 的神秘礼物：鸟蛤',
    ])).not.toContain('跳到节日结束');
  });

  it('同一件礼物被同一人拒收 ≥2 次要点明「再送还是同一结果」（冬28 2.5 小时内 3 次）', () => {
    const hints = extractEnvironmentHints('时间：第1年冬28日 09:20（Wed）', 9 * 60 + 20, [
      'FAILED give_gift: 失败：乔迪不喜欢花椰菜种子，送了好感会掉 20 点，没有送。背包里可以换：喜欢：紫水晶。真要这么做就再调用一次并传 force=true',
      'FAILED give_gift: 失败：乔迪不喜欢花椰菜种子，送了好感会掉 20 点，没有送。背包里可以换：喜欢：紫水晶。真要这么做就再调用一次并传 force=true',
    ]);
    expect(hints).toContain('乔迪');
    expect(hints).toContain('花椰菜种子');
    expect(hints).toContain('2 次拒收');
    expect(hints).toContain('紫水晶');
    // 只拒 1 次不提示（单次探测不写规则）
    expect(extractEnvironmentHints('时间：第1年冬28日 09:20', 9 * 60 + 20, [
      'FAILED give_gift: 失败：乔迪不喜欢花椰菜种子，送了好感会掉 20 点，没有送。',
    ])).not.toContain('次拒收');
    // 不同 NPC 各 1 次不归并
    expect(extractEnvironmentHints('时间：第1年冬28日 09:20', 9 * 60 + 20, [
      'FAILED give_gift: 失败：乔迪不喜欢花椰菜种子，送了好感会掉 20 点，没有送。',
      'FAILED give_gift: 失败：阿比盖尔不喜欢花椰菜种子，送了好感会掉 20 点，没有送。',
    ])).not.toContain('次拒收');
  });

  it('冬25 信件写明「神秘朋友」时要摊出名字（晨间计划送错对象）', () => {
    const mail = 'COMPLETED read_mail: 成功：读了 1 封信：\n1. 信件：亲爱的小鲸（蓝鲸女仆）： …我们有一项好玩的传统 "秘密礼物交换"，每个人都会随机分配到一位朋友。… 今年，你的“神秘朋友”是: 艾利欧特  别告诉任何人哦！宴会在 25 号的 9 点到 2 点，在镇上的广场举行。';
    const hints = extractEnvironmentHints('时间：第1年冬25日 08:20（Mon）', 8 * 60 + 20, [mail]);
    expect(hints).toContain('神秘朋友');
    expect(hints).toContain('艾利欧特');
    expect(hints).toContain('别随便送人');
    // 没有这封信时不出现
    expect(extractEnvironmentHints('时间：第1年冬25日 08:20', 8 * 60 + 20, [
      'COMPLETED read_mail: 成功：读了 1 封信：1. 信件：今天天气不错。',
    ])).not.toContain('不是随便送人');
  });

  it('同一价位「钱不够」撞 2 次以上要叫停重复进店（冬24 书商 4 趟）', () => {
    const hints = extractEnvironmentHints('时间：第1年冬24日 14:20（Sun）', 14 * 60 + 20, [
      'FAILED buy: 失败：钱不够（单价 3000g，你只有 472g）',
      'FAILED buy: 失败：钱不够（单价 3000g，你只有 472g）',
    ]);
    expect(hints).toContain('3000g');
    expect(hints).toContain('已 2 次');
    expect(hints).toContain('别再进店');
    // 只撞 1 次不提示
    expect(extractEnvironmentHints('时间：第1年冬24日 14:20', 14 * 60 + 20, [
      'FAILED buy: 失败：钱不够（单价 3000g，你只有 472g）',
    ])).not.toContain('别再进店');
    // 不同价位各 1 次不提示（不是同一件事）
    expect(extractEnvironmentHints('时间：第1年冬24日 14:20', 14 * 60 + 20, [
      'FAILED buy: 失败：钱不够（单价 3000g，你只有 472g）',
      'FAILED buy: 失败：钱不够（单价 800g，你只有 472g）',
    ])).not.toContain('别再进店');
    // 现金已经攒够这件了 → 事实变了，不该再劝退
    expect(extractEnvironmentHints('时间：第1年冬25日 14:20\n金钱：5200g', 14 * 60 + 20, [
      'FAILED buy: 失败：钱不够（单价 3000g，你只有 472g）',
      'FAILED buy: 失败：钱不够（单价 3000g，你只有 472g）',
    ])).not.toContain('别再进店');
    // 现金仍不够 → 继续提示
    expect(extractEnvironmentHints('时间：第1年冬25日 14:20\n金钱：472g', 14 * 60 + 20, [
      'FAILED buy: 失败：钱不够（单价 3000g，你只有 472g）',
      'FAILED buy: 失败：钱不够（单价 3000g，你只有 472g）',
    ])).toContain('别再进店');
  });

  it('同一坐标「四周没有可以站的地方」撞 2 次以上要点明是物理约束（秋13 单日 17 次）', () => {
    const hints = extractEnvironmentHints('时间：第1年秋13日 07:00（Fri）', 7 * 60, [
      'FAILED take_items: 失败：(69,16) 四周没有可以站的地方',
      'FAILED take_items: 失败：(69,16) 四周没有可以站的地方',
      'FAILED take_items: 失败：(69,16) 四周没有可以站的地方',
    ]);
    expect(hints).toContain('69,16');
    expect(hints).toContain('3 次都没有可站处');
    expect(hints).toContain('这个点拿不到');
    // 只撞 1 次不提示（避免单次探测被写成规则）
    expect(extractEnvironmentHints('时间：第1年秋13日 07:00', 7 * 60, [
      'FAILED take_items: 失败：(69,16) 四周没有可以站的地方',
    ])).not.toContain('物理约束');
    // 两个不同坐标各 1 次也不提示
    expect(extractEnvironmentHints('时间：第1年秋13日 07:00', 7 * 60, [
      'FAILED take_items: 失败：(69,16) 四周没有可以站的地方',
      'FAILED take_items: 失败：(70,16) 四周没有可以站的地方',
    ])).not.toContain('物理约束');
  });

  it('「现在没有对话框」要即时提示改走 interact（累计 32 次 / 夏22 单日 7 次）', () => {
    const hints = extractEnvironmentHints('时间：第1年夏22日 16:20（Mon）', 16 * 60 + 20, [
      'FAILED dialogue: 失败：现在没有对话框',
    ]);
    expect(hints).toContain('现在没有对话框');
    expect(hints).toContain('interact');
    // 没有这条回执时不得出现
    expect(extractEnvironmentHints('时间：第1年夏22日 16:20', 16 * 60 + 20, [
      'COMPLETED interact: 和 乔迪 说了话',
    ])).not.toContain('当下没有人正在跟你说这话');
  });

  it('「哪个箱子里都没有 X（背包里有 N 个）」要点明就在背包里（累计 11 次）', () => {
    const hints = extractEnvironmentHints('时间：第1年冬23日 15:00（Sat）', 15 * 60, [
      'FAILED list_chests: 失败：哪个箱子里都没有“花椰菜”（背包里有 3 个）',
    ]);
    expect(hints).toContain('花椰菜');
    expect(hints).toContain('就在背包里');
    expect(hints).toContain('3 个');
    // 不含「背包里有 N 个」的普通 miss 不得套用这条
    expect(extractEnvironmentHints('时间：第1年冬23日 15:00', 15 * 60, [
      'FAILED list_chests: 失败：哪个箱子里都没有“花椰菜”',
    ])).not.toContain('就在你背包里');
  });

  it('「今天已经给他送过礼了」要整天常驻（春1–冬22 共 12 次，间隔常超 6 小时）', () => {
    const stateRaw = '时间：第1年冬9日 16:30（Sat）\n## 位置\n地点：Town';
    const hints = extractEnvironmentHints(stateRaw, 16 * 60 + 30, [
      'FAILED give_gift: 失败：今天已经给 乔迪 送过礼了，每人每天只能送一次',
    ]);
    expect(hints).toContain('乔迪');
    expect(hints).toContain('今天已收过礼');
    expect(hints).toContain('每人每天一次');
    // 同日两小时后仍在提示（same-blocker 的最近 12 条窗口抓不到）
    const later = extractEnvironmentHints('时间：第1年冬9日 18:30（Sat）', 18 * 60 + 30, [
      'FAILED give_gift: 失败：今天已经给 乔迪 送过礼了，每人每天只能送一次',
    ]);
    expect(later).toContain('今天已收过礼');
    // 换一个人送不触发这条（回执点名的就是乔迪）
    expect(extractEnvironmentHints('时间：第1年冬9日 16:30', 16 * 60 + 30, [
      'FAILED give_gift: 失败：今天已经给 艾利欧特 送过礼了，每人每天只能送一次',
    ])).toContain('艾利欧特');
  });

  it('镐子在升级时即时提示别去箱子找（冬18 11:00 下矿失败 → 11:40 白跑箱子）', () => {
    const stateRaw = '时间：第1年冬18日 11:40（Wed）\n## 位置\n地点：Farm';
    const hints = extractEnvironmentHints(stateRaw, 11 * 60 + 40, [
      'FAILED explore_mine: 失败：没有镐子，没法在矿洞里敲石头',
    ]);
    expect(hints).toContain('镐子现在不在你手上');
    expect(hints).toContain('别去箱子里找');
    expect(hints).toContain('领回来');
  });

  it('请求「花椰菜」实际送出「花椰菜种子」→ 点明子串匹配（真机 2026-11-28 冬15 08:00）', () => {
    const stateRaw = [
      '时间：第1年冬15日 08:50（Mon）',
      '## 位置',
      '地点：SamHouse',
      '## 背包（6/24）',
      '  0: 花椰菜 x6 【留着：交任务】',
      '  1: 花椰菜种子 x9',
    ].join('\n');
    const receipts = [
      'FAILED give_gift: 失败：乔迪不喜欢花椰菜种子，送了好感会掉 20 点，没有送',
      'COMPLETED give_gift: 成功：送给 乔迪 一个 花椰菜种子（他不喜欢），好感 -20',
      'DECISION give_gift: {"npc":"乔迪","item":"花椰菜"}',
    ];
    const hints = extractEnvironmentHints(stateRaw, 8 * 60 + 50, receipts);
    expect(hints).toContain('子串匹配');
    expect(hints).toContain('花椰菜种子');
    expect(hints).toContain('背包里确实有精确的');
  });

  it('送礼回执给出偏好时把它摊开（真机 2026-11-28 冬12 07:00 乔迪）', () => {    const stateRaw = '时间：第1年冬12日 07:00（Thu）\n## 位置\n地点：FarmHouse';
    const receipts = [
      'FAILED give_gift: 失败：乔迪不喜欢花椰菜种子，送了好感会掉 20 点，没有送。背包里可以换：喜欢：紫水晶。真要这么做就再调用一次并传 force=true',
    ];
    const hints = extractEnvironmentHints(stateRaw, 7 * 60, receipts);
    expect(hints).toContain('紫水晶');
    expect(hints).toContain('gift_info');
    expect(hints).toContain('掉好感');
  });

  it('缺钱且最近没出货 → 列出背包里可卖的东西（真机 2026-11-28 冬12–冬14 钱卡 7g 三天）', () => {
    const stateRaw = [
      '时间：第1年冬14日 11:40（Sat）',
      '## 位置',
      '地点：Farm',
      '金钱：7g',
      '## 背包（12/24）',
      '  0: 十字镐（手持）',
      '  1: 花椰菜种子 x5',
      '  2: 石头 x120',
      '  3: 史莱姆泥 x41 【留着：社区中心】',
      '  4: 森林剑',
      '  5: 小型光辉戒指',
    ].join('\n');
    const hints = extractEnvironmentHints(stateRaw, 11 * 60 + 40, []);
    expect(hints).toContain('可以卖');
    expect(hints).toContain('花椰菜种子');
    expect(hints).toContain('石头');
    // 工具/装备/标【留着】的不能出现在可卖清单里
    expect(hints).not.toContain('十字镐（手持）');
    expect(hints).not.toContain('森林剑');
    expect(hints).not.toContain('史莱姆泥');
    // 最近成功出过货就不该再催
    const shipped = extractEnvironmentHints(stateRaw, 11 * 60 + 40, ['COMPLETED ship_items: 成功：已把 3 个 水晶果 放进出货箱']);
    expect(shipped).not.toContain('最近没有成功出货过');
  });

  it('早上的开门提示不枚举具体店名（枚举追不上新店：冬14 又冒出哈维诊所）', () => {
    const hints = extractEnvironmentHints(STATE, 6 * 60 + 50, []);
    // 不能依赖枚举：只要说出「09:00 前多数店铺没开」这条可推广的事实。
    expect(hints).toContain('09:00 前');
    expect(hints).toContain('还没开门');
    expect(hints).toContain('营业 HH:MM-HH:MM');
    // 判据变更（2026-11-29 冬26 压测）：提示改为三层整条选取
    // （mustFacts / urgent / normal），此条属泛泛时间型提醒放 normal 层，
    // 不再保证排在某些 urgent 之前——旧断言「必须先于背包空位」已不成立。
    // 真正要保证的是：它必须完整出现（不许被切半句）。
    expect(hints.indexOf('还没开门')).toBeGreaterThanOrEqual(0);
    expect(hints.includes('…')).toBe(false);
  });

  it('夜间提醒真实打烊时间：皮埃尔 21:00 关，鱼店/牧场更早（真机秋11 回执实测）', () => {
    // 18:00：鱼店 17:00 已关、牧场 18:00 刚关，但皮埃尔还开着 → 不该笼统说「17:00 已打烊」
    expect(extractEnvironmentHints(STATE, 18 * 60, [])).not.toContain('17:00 已打烊');
    const evening = extractEnvironmentHints(STATE, 22 * 60, []);
    expect(evening).toContain('鱼店(17:00)');
    expect(evening).toContain('皮埃尔到 21:00 才关');
    expect(extractEnvironmentHints(STATE, 10 * 60, [])).not.toContain('打烊');
    expect(extractEnvironmentHints(STATE, 10 * 60, [])).not.toContain('才开门');
  });

  it('背包有鱼竿不提醒；状态省略背包段时绝不断言「没有鱼竿」', () => {
    expect(extractEnvironmentHints(STATE.replace('木材 x22', '竹鱼竿（手持）'), 10 * 60, [])).not.toContain('没有鱼竿');
    const noBackpack = '时间：第1年春16日 10:00\n## 位置\n地点：Farm';
    expect(extractEnvironmentHints(noBackpack, 10 * 60, [])).not.toContain('没有鱼竿');
    expect(extractEnvironmentHints(noBackpack, 10 * 60, [])).not.toContain('空位');
  });

  it('空位 3 格不告警；0 格告警', () => {
    expect(extractEnvironmentHints(STATE.replace('背包空位：2', '背包空位：3'), 10 * 60, [])).not.toContain('空位');
    expect(extractEnvironmentHints(STATE.replace('背包空位：2', '背包空位：0'), 10 * 60, [])).toContain('只剩 0 个空位');
  });

  it('取最后一条 list_chests 成功回执摘要（COMPLETED/OK 两种前缀）', () => {
    const receipts = [
      'COMPLETED list_chests: 旧箱子：石头 x9',
      'FAILED list_chests: 附近没有箱子',
      'COMPLETED list_chests: Farm 箱子1：鱼竿 x1、木材 x50',
    ];
    const hints = extractEnvironmentHints(STATE, 10 * 60, receipts);
    expect(hints).toContain('Farm 箱子1：鱼竿 x1、木材 x50');
    expect(hints).not.toContain('旧箱子');
    expect(extractEnvironmentHints(STATE, 10 * 60, ['OK list_chests: 箱子A：蟹笼 x2'])).toContain('箱子A：蟹笼 x2');
    expect(extractEnvironmentHints(STATE, 10 * 60, ['COMPLETED buy: 买了种子'])).not.toContain('刚查到的箱子');
    // 成功前缀但摘要为空 → 跳过，不生成空箱子提示
    expect(extractEnvironmentHints(STATE, 10 * 60, ['COMPLETED list_chests:   '])).not.toContain('刚查到的箱子');
  });

  it('箱子 36/36 格满时点名已满，别反复存取（真机 2026-11-28 秋10）', () => {
    const full = 'COMPLETED list_chests: Farm (69,16)【宝石】 36/36 格：石头x984、铜矿石x764';
    const hints = extractEnvironmentHints(STATE, 10 * 60, [full]);
    expect(hints).toContain('最近的箱子已满 36/36 格');
    // 未满时不点名
    const roomy = 'COMPLETED list_chests: Farm (69,13)【作物】 12/36 格：木材 x29';
    expect(extractEnvironmentHints(STATE, 10 * 60, [roomy])).not.toContain('已满');
  });

  it('送礼失败时把背包里能送的摊出来（冬7 16:20 连试鱼肉/番红花都不在背包）', () => {
    const miss = 'FAILED give_gift: 失败：背包里没有可以送人的“鱼肉”。背包里能用的有：花椰菜种子、石头、太阳精华、史莱姆泥';
    const hints = extractEnvironmentHints(STATE, 16 * 60, [miss]);
    expect(hints).toContain('送礼前先核对背包');
    expect(hints).toContain('花椰菜种子');
    // 没有送礼失败回执时不出现
    expect(extractEnvironmentHints(STATE, 16 * 60, [])).not.toContain('送礼前先核对背包');
  });

  it('状态里有【正在执行】长动作时，明说别发新动作（冬7 11:40）', () => {
    const s = `时间：第1年冬7日 11:40（Tue），天气：雪
金钱：3007g  体力：211/270  生命：100/100
【正在执行】explore_mine 已经执行 0 分 58 秒（做完前别的动作会被拒绝）
## 位置
地点：Mine (18,13)`;
    const hints = extractEnvironmentHints(s, 11 * 60 + 40, []);
    expect(hints).toContain('现在有长动作在跑');
    expect(hints).toContain('cancel_action');
    // 没有长动作时不出现
    expect(extractEnvironmentHints(STATE, 10 * 60, [])).not.toContain('现在有长动作在跑');
  });

  it('商店开着时明说别先关再买（冬6 20:00 连做三轮 open→close）', () => {
    const opened = 'COMPLETED open_shop: 成功：已打开商店：\n商店界面（SeedShop）。你的钱：3007g。';
    expect(extractEnvironmentHints(STATE, 20 * 60, [opened])).toContain('商店现在是开着的');
    // 开了又关掉之后，就不该再说「开着」
    expect(extractEnvironmentHints(STATE, 20 * 60, [opened, 'COMPLETED close_menu: 成功：已关闭。']))
      .not.toContain('商店现在是开着的');
    // 从没开过也不说
    expect(extractEnvironmentHints(STATE, 20 * 60, [])).not.toContain('商店现在是开着的');
  });

  it('低血刚「一进去就撤」过：明说换 fight/explore_mine 都一样（冬5 12:20-12:30）', () => {
    const lowHp = `时间：第1年冬5日 12:30（Tue），天气：雪
金钱：2982g  体力：63/270  生命：49/125
## 位置
地点：Mine (18,13)
## 背包
5: 石头 x20
背包空位：8 个（共 36 格）`;
    const withdrew = ['FAILED fight: 失败：生命只剩 49/125，背包里没有能回血的食物，赶紧撤退'];
    expect(extractEnvironmentHints(lowHp, 12 * 60 + 30, withdrew)).toContain('换 fight / explore_mine / 换层数结果都一样');
    // 没有「刚撤过」的回执时不给这条（避免和既有的两条提示重复堆叠）
    expect(extractEnvironmentHints(lowHp, 12 * 60 + 30, [])).not.toContain('换 fight / explore_mine / 换层数结果都一样');
  });

  it('体力降到 25% 以下就提前提醒留回家余量；透支时说得更重（秋28）', () => {
    const mk = (st: string) => `时间：第1年秋28日 13:00（Tue），天气：晴
金钱：4302g  体力：${st}  生命：100/100
## 位置
地点：Farm (64,15)
## 背包
5: 木材 x22
背包空位：10 个（共 36 格）`;
    // 270 的 25% = 67.5，65 触发提前提醒
    expect(extractEnvironmentHints(mk('65/270'), 13 * 60, [])).toContain('留够走回家');
    // 100/270 不触发
    expect(extractEnvironmentHints(mk('100/270'), 13 * 60, [])).not.toContain('留够走回家');
    // 透支
    expect(extractEnvironmentHints(mk('0/270'), 13 * 60, [])).toContain('透支');
  });

  it('状态里有扭动的蚯蚓时，明说要先走到相邻格再 use_tool（冬2 17:50）', () => {
    const s = `时间：第1年冬2日 17:50（Tue），天气：雪
金钱：4302g  体力：152/270  生命：100/100
## 位置
地点：Town (10,86)
地上有 2 处扭动的“蚯蚓”（远古斑点/种子点，能挖出古物、种子），不算采集品，要用锄头挖：使用工具（use_tool）tool=hoe`;
    const hints = extractEnvironmentHints(s, 17 * 60 + 50, []);
    expect(hints).toContain('相邻格');
    expect(hints).toContain('空挥');
    // 没有蚯蚓时不出现
    expect(extractEnvironmentHints(STATE, 10 * 60, [])).not.toContain('空挥');
  });

  it('冬季在农场：明说户外不能开垦也不能播种（冬1 06:00）', () => {
    const winter = `时间：第1年冬1日 06:00（Mon），天气：晴
金钱：4302g  体力：270/270  生命：100/100
## 位置
地点：Farm (64,15)
## 背包
5: 防风草种子 x15
6: 木材 x22
背包空位：8 个（共 36 格）`;
    const hints = extractEnvironmentHints(winter, 6 * 60, []);
    expect(hints).toContain('冬季');
    expect(hints).toContain('别在农场调 till_area');
    // 非冬季同一状态仍走原来的「暂无耕地」提示
    const spring = winter.replace('第1年冬1日', '第1年春1日');
    expect(extractEnvironmentHints(spring, 6 * 60, [])).toContain('农场暂无耕地');
  });

  it('节日当天在布置时，明说几时前进不去（秋27 15:20）', () => {
    const state = '时间：第1年秋27日 15:20（Tue），天气：晴\n金钱：4302g  体力：200/270\n今天是万灵节（Town，22:00-23:50），Town 正在布置节日，22:00 以前进不去';
    const hints = extractEnvironmentHints(state, 15 * 60 + 20, []);
    expect(hints).toContain('节日地点在布置');
    expect(hints).toContain('22:00 以前进不去');
    // 不在布置时不出现
    expect(extractEnvironmentHints(STATE, 10 * 60, [])).not.toContain('布置节日');
  });

  it('加工设备回执说「是空的…带上 item」时，直接把正确调用形状摊出来（秋26-27）', () => {
    const receipt = 'FAILED interact: 失败：(69,15) 的熔炉是空的：要放材料就用 interact 带上 item（比如熔炉放 5 个矿石，背包里还要有煤炭）';
    const hints = extractEnvironmentHints(STATE, 10 * 60, [receipt]);
    expect(hints).toContain('设备是空的不是缺料');
    expect(hints).toContain('"x":69');
    expect(hints).toContain('"y":15');
    // 不带坐标时只给通用形态，不编造坐标
    const generic = extractEnvironmentHints(STATE, 10 * 60, ['FAILED interact: 失败：熔炉是空的：要放材料就用 interact 带上 item']);
    expect(generic).not.toContain('设备是空的不是缺料');
  });

  it('多个持续门槛同时成立时，每条都必须在 240 字预算内（否则等于没修）', () => {
    // 真机最常见的「一早上连着出问题」组合：三家店没开 + 送礼上限 + 箱子没有但背包有
    // + 没有对话框 + 同坐标不可达 ×2 + 同价位买不起 ×2。
    // 如果这些提示写太长，urgent 段从后截断就会把靠后的整条丢掉——修了等于没修。
    const state = [
      '时间：第1年冬26日 06:10（Tue）',
      '## 位置',
      '地点：Town',
      '金钱：472g',
      '## 背包（9/24）',
      '  0: 花椰菜 x3',
      '  1: 石头 x40',
      '  2: 绿藻 x5',
    ].join('\n');
    const receipts = [
      'FAILED travel_to: 失败：铁匠（Blacksmith）还没开门（营业 09:00-16:00，现在 06:00）',
      'FAILED travel_to: 失败：皮埃尔的杂货店（SeedShop）还没开门（营业 09:00-21:00，现在 06:10）',
      'FAILED travel_to: 失败：鱼店（FishShop）还没开门（营业 09:00-17:00，现在 06:10）',
      'FAILED give_gift: 失败：今天已经给 乔迪 送过礼了，每人每天只能送一次',
      'FAILED list_chests: 失败：哪个箱子里都没有“花椰菜”（背包里有 3 个）',
      'FAILED dialogue: 失败：现在没有对话框',
      'FAILED take_items: 失败：(69,16) 四周没有可以站的地方',
      'FAILED take_items: 失败：(69,16) 四周没有可以站的地方',
      'FAILED buy: 失败：钱不够（单价 3000g，你只有 472g）',
      'FAILED buy: 失败：钱不够（单价 3000g，你只有 472g）',
    ];
    const hints = extractEnvironmentHints(state, 6 * 60 + 10, receipts);
    expect(hints.length).toBeLessThanOrEqual(240);
    // 每条都必须是**完整的整条**（不允许出现被切半句留下「…」）
    expect(hints.endsWith('…'), '不得拦腰截断').toBe(false);
    // 五条具体事实都必须真的出现（缺一条就说明预算抢不到 = 修了等于没修）
    expect(hints, '未开门').toContain('还没开门');
    expect(hints, '送礼上限').toContain('今天已收过礼');
    expect(hints, '背包有 N 个').toContain('就在背包里');
    expect(hints, '同坐标不可达').toContain('69,16');
    expect(hints, '买不起').toContain('3000g');
    // 而且不能靠牺牲「没有对话框」这条来腾位置
    expect(hints, '没有对话框').toContain('现在没有对话框');
  });

  it('总长 ≤240 字（注入预算硬上限）', () => {
    const huge = `${STATE}\n${'COMPLETED list_chests: ' + '箱子：' + '物品'.repeat(200)}`;
    const hints = extractEnvironmentHints(huge, 18 * 60, [huge.split('\n').pop() ?? '']);
    expect(hints.length).toBeLessThanOrEqual(240);
  });

  it('空状态/无回执返回空串（不编造）', () => {
    expect(extractEnvironmentHints('', Number.NaN, [])).toBe('');
  });

  it('刚从箱子取出又不在背包 → 说「补一步 take_items」，不劝放弃（春6 17:30 花椰菜）', () => {
    const state = '时间：第2年春6日 17:30\n金钱：722g  体力：200/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 石头\n2: 沙丁鱼\n背包空位：4 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 17 * 60 + 30, [
      'COMPLETED take_items: 成功：从箱子取出：花椰菜x1。箱子里（20/36 格）：甜瓜x2、啤酒x3',
      'FAILED give_gift: 失败：背包里没有可以送人的“花椰菜”',
    ]);
    // 能做成的那条必须在前（补 take_items），而不是「该放弃」
    expect(hints).toContain('刚从箱子取出来过');
    expect(hints).toContain('再 take_items 一次');
    expect(hints).not.toContain('现在拿不到');
    // 没取过 → 走「该放弃」那条
    const noTook = extractEnvironmentHints(state, 17 * 60 + 30, [
      'FAILED give_gift: 失败：背包里没有可以送人的“花椰菜”',
    ]);
    expect(noTook).toContain('现在拿不到');
    expect(noTook).not.toContain('刚从箱子取出来过');
  });

  it('箱子里只有「X 种子」没有「X」→ 说「得先种出来」（春7 10:20 花椰菜第 5 次）', () => {
    const state = '时间：第2年春7日 10:20\n金钱：722g  体力：200/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 木材 x20\n背包空位：5 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 10 * 60 + 20, [
      'FAILED take_items: 失败：箱子里没有符合的东西，箱子里（36/36 格）：石英x78、石头x876、树液x67、史莱姆泥x59、花椰菜种子x2、弹弓x1',
      'FAILED give_gift: 失败：背包里没有可以送人的“花椰菜”。背包里能用的有：木材',
    ]);
    expect(hints).toContain('只有「花椰菜种子」');
    expect(hints).toContain('先播种');
    expect(hints).toContain('子串匹配');
    // 不该说「放弃」也不该说「再 take_items 一次」——它是第三种情况
    expect(hints).not.toContain('现在拿不到');
    expect(hints).not.toContain('再 take_items 一次');
    // 顺序：mustFacts 优先于 urgent，「只有种子」这条必须排在「送礼前先核对背包」前面，
    // 否则模型看到的是笼统的「背包里没有」，而不是「得先种出来」
    expect(hints.indexOf('只有「花椰菜种子」')).toBeLessThan(hints.indexOf('送礼前先核对背包'));
    // 箱子里同时有作物本体时不该出这条
    const hasBoth = extractEnvironmentHints(state, 10 * 60 + 20, [
      'FAILED take_items: 失败：箱子里没有符合的东西，箱子里（36/36 格）：花椰菜x2、花椰菜种子x2',
    ]);
    expect(hasBoth).not.toContain('只有「花椰菜种子」');
  });

  it('「走不到(X,Y) 旁边」点名坐标，别第二天再去同一格（春5–春6 两次 13,7）', () => {
    const state = '时间：第2年春6日 12:00\n金钱：722g  体力：200/270  生命：120/120\n## 位置\n地点：AnimalShop\n## 背包（序号: 物品）\n1: 斧头\n背包空位：8 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 12 * 60, [
      'FAILED interact: 失败：走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）',
    ]);
    expect(hints).toContain('13,7');
    expect(hints).toContain('物理约束');
    expect(hints).toContain('planUpdate.remove');
    // 没有坐标时退回不点名的版本，不编造坐标
    const noCoord = extractEnvironmentHints(state, 12 * 60, [
      'FAILED interact: 失败：走不到 鲁滨逊 旁边（要穿过房门，得先有 2 心好感）',
    ]);
    expect(noCoord).toContain('缺房门好感');
    expect(noCoord).not.toContain('planUpdate.remove');
  });

  it('till_area 说「先 clear_area」而 clear_area 说「没东西可清」→ 点出互相甩锅', () => {
    const state = '时间：第2年春7日 12:50\n金钱：722g  体力：200/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 斧头\n背包空位：5 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 12 * 60 + 50, [
      'COMPLETED clear_area: 成功：区域内没有可以清理的东西',
      'FAILED till_area: 失败：先清理了区域里的杂物：区域内没有可以清理的东西。区域内没有可以开垦的空地：15 格有杂草、石头、树枝或长草（先 clear_area），4 格是不能开垦的地面（路、水、房子旁边、地图外）',
    ]);
    expect(hints).toContain('互相甩锅');
    expect(hints).toContain('15 格有杂物');
    expect(hints).toContain('4 格是不能开垦');
    // 没有 clear_area「没东西可清」这条时不点矛盾（否则是诬告）
    const onlyTill = extractEnvironmentHints(state, 12 * 60 + 50, [
      'FAILED till_area: 失败：先清理了区域里的杂物：区域内没有可以开垦的空地：15 格有杂草、石头、树枝或长草（先 clear_area），4 格是不能开垦的地面',
    ]);
    expect(onlyTill).not.toContain('互相甩锅');
  });

  it('「没有锄头/水壶」这类无引号的工具缺失也要点名（第 15 笔只覆盖了带引号的形态）', () => {
    const state = '时间：第2年春7日 12:50\n金钱：722g  体力：200/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 斧头\n2: 十字镐\n背包空位：5 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 12 * 60 + 50, ['FAILED till_area: 失败：没有锄头']);
    expect(hints).toContain('「锄头」不在背包里');
    expect(hints).toContain('take_items 取回');
    // 背包里一件工具都没有 → 走「一件工具都没有」那条，不重复说
    const noneState = state.replace('1: 斧头\n2: 十字镐', '1: 木材 x5');
    const none = extractEnvironmentHints(noneState, 12 * 60 + 50, ['FAILED till_area: 失败：没有锄头']);
    expect(none).toContain('一件工具都没有');
    expect(none).not.toContain('「锄头」不在背包里');
  });

  it('「哪个箱子里都没有 X」没有「背包里有 N 个」尾巴 → 同样别再翻箱（春9 10:50 淡啤酒）', () => {
    // 真机 2026-11-29 第2年春9 10:50：list_chests({"item":"淡啤酒"}) → 「哪个箱子里都没有“淡啤酒”」，
    // **没有**「（背包里有 N 个）」尾巴——箱子和背包都没有，模型却又连翻两轮箱子。
    const state = '时间：第2年春9日 10:50\n金钱：82g  体力：219/270  生命：130/130\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 石头 x50\n2: 苔藓 x3\n背包空位：10 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 10 * 60 + 50, [
      'FAILED list_chests: 失败：哪个箱子里都没有“淡啤酒”',
    ]);
    expect(hints).toContain('翻遍所有箱子都没有');
    expect(hints).toContain('淡啤酒');
    // 有「（背包里有 N 个）」尾巴的仍是「就在背包里」，不能被这条抢走
    const inBagHints = extractEnvironmentHints(state, 10 * 60 + 50, [
      'FAILED list_chests: 失败：哪个箱子里都没有“石头”（背包里有 50 个）',
    ]);
    expect(inBagHints).toContain('就在背包里');
    expect(inBagHints).not.toContain('翻遍所有箱子都没有');
  });

  it('「所有地点的箱子里都没有 X」→ 别再翻箱，换获取方式（春9 06:00 花椰菜）', () => {
    const state = '时间：第2年春9日 06:00\n金钱：82g  体力：270/270  生命：130/130\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 木材 x36\n2: 石头 x50\n背包空位：14 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 6 * 60, [
      'FAILED take_items: 失败：所有地点的箱子里都没有“花椰菜”',
    ]);
    expect(hints).toContain('翻遍所有箱子都没有');
    expect(hints).toContain('再去别的箱子也是同一句');
    // 与「哪个箱子里都没有 X（背包里有 N 个）」不是同一件事，不能混说
    const inBag = extractEnvironmentHints(state, 6 * 60, [
      'FAILED list_chests: 失败：哪个箱子里都没有“木材”（背包里有 36 个）',
    ]);
    expect(inBag).toContain('就在背包里');
    expect(inBag).not.toContain('翻遍所有箱子都没有');
  });

  it('跨 sleep 后失败回执仍在窗口里 → 提示才能生效（春11 06:30 花椰菜二次空跑）', () => {
    // 真机 2026-11-29 第2年春11 06:30：模型在同一分钟内两次 give_gift(花椰菜)，
    // 而当日计划写着「带花椰菜找乔迪交任务（先确认背包里的花椰菜）」。
    // 根因不是提示缺失，而是**失败回执被 8 条成功回执挤出窗口**。
    const state = '时间：第2年春11日 06:30\n金钱：110g  体力：270/270  生命：130/130\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 煤炭 x5\n2: 蒲公英\n3: 韭葱\n4: 骨头碎片\n5: 白藻\n6: 石头 x20\n背包空位：7 个（共 24 格）';
    const history = [
      'FAILED give_gift: 失败：背包里没有可以送人的“花椰菜”。背包里能用的有：蒲公英、野山葵、白藻、山洞萝卜、绿藻',
      'FAILED give_gift: 失败：文森特不喜欢蒲公英，送了好感会掉 160 点（今天是他生日，8 倍），没有送',
      'COMPLETED gift_info: 成功：文森特（Vincent）生日：春10日，就是今天！',
      'COMPLETED travel_to: 成功：已到达 Farm，位置 (78,17)',
      'COMPLETED travel_to: 成功：已到达 Mine，位置 (18,13)',
      'COMPLETED explore_mine: 成功：从第 70 层下到第 75 层',
      'COMPLETED dialogue: 成功：对话已推进。当前界面：无',
      'COMPLETED travel_to: 成功：已到达 Farm，位置 (40,0)',
      'COMPLETED sleep: 成功：睡醒了，第2年春11日 06:00',
      'COMPLETED chat_reply: 今日计划（春11）',
      'COMPLETED travel_to: 成功：已到达 Farm，位置 (64,15)',
      'COMPLETED take_items: 成功：从箱子取出：煤炭x30',
      'COMPLETED quest_board: 成功：接受了委托（2 天内完成）',
      'COMPLETED move_to: 成功：目标格不可站立，已走到最近的 (42,57)',
    ];
    // 旧行为：直接取最近 8 条 → 花椰菜那条已经不在窗口里
    expect(history.slice(-8).some((l) => l.includes('花椰菜'))).toBe(false);
    // 新窗口：失败回执保住 → 提示必须出现
    const hints = extractEnvironmentHints(state, 6 * 60 + 30, buildReceiptWindow(history));
    expect(hints).toContain('花椰菜');
    expect(hints).toContain('不在背包');
  });

  it('同一家店连撞「还没开门」→ 蹲点不免费（春14 HaleyHouse 06:10 + 07:00）', () => {
    // 真机 2026-11-29 第2年春14：travel_to(HaleyHouse) 连撞两次，第二次的 intent 是
    // 「先去海莉家门口蹲着，边攒树枝边等开门」——但回执已算清代价：
    // 「走过去大约 60 分钟，到了还得在门口干等 60 分钟」。
    const state = '时间：第2年春14日 07:00\n金钱：148g  体力：224/270  生命：130/130\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 木材 x12\n2: 石头 x50\n背包空位：11 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 7 * 60, [
      'FAILED travel_to: 失败：艾米丽和海莉的家（HaleyHouse）还没开门（营业 09:00-20:00，现在 06:10），还要 170 分钟才开，走过去大约 50 分钟，到了还得在门口干等 120 分钟，没有出发。先干别的，08:00 左右再出发',
      'COMPLETED use_tool: 成功：对 (45,10) 使用 斧头 10 次，目标从“树”变为“树桩”',
      'FAILED travel_to: 失败：艾米丽和海莉的家（HaleyHouse）还没开门（营业 09:00-20:00，现在 07:00），还要 120 分钟才开，走过去大约 60 分钟，到了还得在门口干等 60 分钟，没有出发。先干别的，07:50 左右再出发',
    ]);
    expect(hints).toContain('又撞了一次');
    expect(hints).toContain('蹲点并不免费');
    expect(hints).toContain('HaleyHouse');
    // 不同的店连撞 → 走另一条既有提示，不与本条混说
    const diffShops = extractEnvironmentHints(state, 7 * 60, [
      'FAILED travel_to: 失败：铁匠（Blacksmith）还没开门（营业 09:00-16:00，现在 06:30），还要 150 分钟才开，走过去大约 30 分钟，到了还得在门口干等 120 分钟，没有出发。先干别的，08:20 左右再出发',
      'FAILED travel_to: 失败：皮埃尔杂货店（SeedShop）还没开门（营业 09:00-21:00，现在 06:40），还要 140 分钟才开，走过去大约 40 分钟，到了还得在门口干等 100 分钟，没有出发。先干别的，08:30 左右再出发',
    ]);
    expect(diffShops).toContain('连着 2 家还没开门');
    expect(diffShops).not.toContain('蹲点并不免费');
  });

  it('合成材料缺口必须排在 mustFacts 最前（春8 又撞「还差 17」：提示被预算挤掉）', () => {
    const state = '时间：第2年春8日 06:10\n金钱：82g  体力：270/270  生命：130/130\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 木材 x33\n2: 石头 x50\n3: 铜十字镐\n4: 土豆种子 x8\n5: 花椰菜种子 x2\n背包空位：8 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 6 * 60 + 10, [
      'FAILED craft: 失败：材料不够，宝箱 需要：木材 x50；木材 还差 17（要 50，有 33）。标了【留着】的材料制作时照样能用，不是它拦的',
    ]);
    expect(hints).toContain('还差 17 个木材');
    // 关键：这条必须是**第一条** —— 前面挤了十几条 mustFacts 时它会被丢掉
    expect(hints.startsWith('合成「宝箱」还差 17 个木材')).toBe(true);

    // 真机现场：同一轮里还有「没锄头」「箱子里只有花椰菜种子」「走不到(13,7)」等多条 mustFacts，
    // 合起来超 240 字 —— 这时「还差 17」如果排在后面就会被丢掉（春8 实测复发）。
    const crowded = extractEnvironmentHints(state, 6 * 60 + 10, [
      'FAILED craft: 失败：材料不够，宝箱 需要：木材 x50；木材 还差 17（要 50，有 33）。标了【留着】的材料制作时照样能用，不是它拦的',
      'FAILED till_area: 失败：没有锄头',
      'FAILED take_items: 失败：箱子里没有符合的东西，箱子里（36/36 格）：石英x78、石头x876、花椰菜种子x2',
      'FAILED interact: 失败：走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）',
      'FAILED give_gift: 失败：刘易斯不喜欢花椰菜种子，送了好感会掉 160 点（今天是他生日，8 倍），没有送',
    ]);
    // 拥挤时它仍然必须在（说明 unshift 确实保住了它）
    expect(crowded).toContain('还差 17 个木材');
    expect(crowded.indexOf('还差 17 个木材')).toBeLessThan(crowded.indexOf('一件工具都没有') === -1 ? 999 : crowded.indexOf('一件工具都没有'));
  });

  it('ship_items 说「背包里没有 X」也要走「不在背包」那条（春7 18:10 纤维）', () => {
    const state = '时间：第2年春7日 18:10\n金钱：82g  体力：262/270  生命：130/130\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 木材 x30\n2: 石头 x50\n3: 铜十字镐\n4: 土豆种子 x2\n5: 小型光辉戒指\n6: 花椰菜种子 x2\n背包空位：8 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 18 * 60 + 10, [
      'FAILED ship_items: 失败：背包里没有“纤维”。背包里能用的有：木材、石头、铜十字镐、土豆种子、小型光辉戒指、花椰菜种子',
    ]);
    expect(hints).toContain('「纤维」');
    expect(hints).toContain('不在背包');
  });

  it('gift_info 的「最爱」× 背包 = 这次送礼注定白跑（春7 刘易斯生日 8 倍）', () => {
    const state = '时间：第2年春7日 16:00\n金钱：82g  体力：262/270  生命：130/130\n## 位置\n地点：Town\n## 背包（序号: 物品）\n1: 木材 x30\n2: 石头 x50\n3: 土豆种子 x2\n4: 花椰菜种子 x2\n背包空位：9 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 16 * 60, [
      'COMPLETED gift_info: 成功：刘易斯（Lewis）生日：春7日，就是今天！生日礼物好感 x8，现在在 Town 好感 2 心（503 点），本周已送 0/2，今天还没送 最爱：蔬菜杂烩、琉璃山药、秋日恩赐、绿茶、辣椒 喜欢：[类别]花、防风草 讨厌：石英 背包里他不喜欢的：木材、石头、土豆种子',
      'FAILED give_gift: 失败：背包里没有可以送人的“蔬菜杂烩”。背包里能用的有：木材、石头、土豆种子、花椰菜种子',
    ]);
    // 文案重点改成「先点名不能送的」（春10 文森特实测：旧文案把这条埋在中段，模型照样送）
    expect(hints).toContain('不能送');
    expect(hints).toContain('他明确不喜欢的');
    expect(hints).toContain('木材');
    expect(hints).toContain('蔬菜杂烩');
    expect(hints).toContain('8 倍');
    // 背包里有一件他最爱的 → 不该说「不能送」
    const hasLoved = state.replace('1: 木材 x30', '1: 蔬菜杂烩 x1\n2: 木材 x30');
    const ok = extractEnvironmentHints(hasLoved, 16 * 60, [
      'COMPLETED gift_info: 成功：刘易斯（Lewis）生日：春7日 最爱：蔬菜杂烩、琉璃山药 背包里他不喜欢的：木材、石头',
    ]);
    expect(ok).not.toContain('不能送');
  });

  it('gift_info 已写明「背包里他不喜欢的」却仍会送错 → 「不能送」提到最前（春10 文森特蒲公英）', () => {
    // 真机 2026-11-29 第2年春10 09:00：09:00:42 gift_info 回执**明写**
    // 「背包里他不喜欢的：蒲公英、蒲公英、山洞萝卜 / 背包里他讨厌的：野山葵、白藻、绿藻」，
    // 09:00:46 模型照样 give_gift(蒲公英 银星) → 「文森特不喜欢蒲公英，掉 160 点（生日 8 倍）」。
    const state = '时间：第2年春10日 09:00\n金钱：110g  体力：270/270  生命：130/130\n## 位置\n地点：SamHouse\n## 背包（序号: 物品）\n1: 蒲公英\n2: 山洞萝卜\n3: 白藻\n4: 木材 x30\n背包空位：10 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 9 * 60, [
      'COMPLETED gift_info: 成功：文森特（Vincent）生日：春10日，就是今天！生日礼物好感 x8 最爱：粉红蛋糕、葡萄、蔓越莓糖果、蜗牛、姜汁汽水 喜欢：黄水仙、绿宝石 讨厌：三倍浓缩咖啡、咖啡 背包里他不喜欢的：蒲公英、蒲公英、山洞萝卜 背包里他讨厌的：野山葵、白藻、绿藻',
    ]);
    expect(hints).toContain('不能送');
    expect(hints).toContain('蒲公英');
    expect(hints).toContain('白藻');
    expect(hints).toContain('生日 8 倍');
    // 「不能送」必须出现在「最爱」之前——旧文案把最爱的缺货摆在前面，重点被冲淡
    expect(hints.indexOf('不能送')).toBeLessThan(hints.indexOf('他最爱'));
  });

  it('gift_info 的「背包里他喜欢的」= 回执点名的可送清单（春14 海莉：紫水晶）', () => {
    // 真机 2026-11-29 第2年春14 09:00：gift_info 回执第一段就写了
    // 「背包里他喜欢的：紫水晶」，模型却先送黄水仙（不在背包）再送苔藓（他不喜欢）。
    const state = '时间：第2年春14日 09:00\n金钱：148g  体力：208/270  生命：130/130\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 苔藓\n2: 木材 x12\n3: 树液 x7\n4: 橡子\n5: 枫树种子\n背包空位：5 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 9 * 60, [
      'COMPLETED gift_info: 成功：海莉（Haley）生日：春14日，就是今天！生日礼物好感 x8，现在在 HaleyHouse 好感 0 心（72 点），本周已送 0/2，今天还没送 最爱：粉红蛋糕、向日葵、水果沙拉、椰子 喜欢：黄水仙、绿宝石、海蓝宝石、红宝石 讨厌：[类别]鱼、野山葵 背包里他喜欢的：紫水晶 背包里他不喜欢的：石头、蒲公英、韭葱、煤炭 背包里他讨厌的：史莱姆泥、白藻、螃蟹',
    ]);
    expect(hints).toContain('背包里他喜欢的');
    expect(hints).toContain('紫水晶');
    expect(hints).toContain('现在就能收下');
    // 没有这一段时不出现（不能凭空造清单）
    const noList = extractEnvironmentHints(state, 9 * 60, [
      'COMPLETED gift_info: 成功：海莉（Haley）生日：春14日 最爱：粉红蛋糕 喜欢：黄水仙 讨厌：[类别]鱼',
    ]);
    expect(noList).not.toContain('现在就能收下');
  });

  it('「不能送 + 生日 8 倍」必须排在 mustFacts 最前（第 32 笔：排在后面时模型照样送）', () => {
    // 真机 2026-11-29 第2年春14 09:00：提示**本来就在上下文里**，内容完全正确、
    // 还点名了「苔藓」——但它排在「现在没有对话框」那条**后面**，模型照样送了苔藓，赔 160 点。
    const state = '时间：第2年春14日 09:00\n金钱：148g  体力：208/270  生命：130/130\n## 位置\n地点：HaleyHouse\n## 背包（序号: 物品）\n1: 苔藓\n2: 木材 x12\n3: 树液 x7\n4: 橡子\n5: 枫树种子\n背包空位：5 个（共 24 格）';
    const gi = 'COMPLETED gift_info: 成功：海莉（Haley）生日：春14日，就是今天！生日礼物好感 x8，现在在 HaleyHouse 好感 0 心（72 点），本周已送 0/2，今天还没送 最爱：粉红蛋糕、向日葵、水果沙拉、椰子 喜欢：黄水仙、绿宝石、翡翠 讨厌：[类别]鱼、野山葵、粘土 背包里他不喜欢的：苔藓、木材、橡子、枫树种子 背包里他讨厌的：树液';
    const hints = extractEnvironmentHints(state, 9 * 60, [
      'COMPLETED travel_to: 失败：在 艾米丽和海莉的家 触发了剧情（艾米丽），刚才的动作停下了，没做完。用 dialogue 推进对话，或者 skip_event 跳过；剧情放完、人回到地图上以后再接着做 ⏱ 用时 50 分钟（08:10 → 09:00）',
      'COMPLETED skip_event: 成功：已跳过事件，现在在 HaleyHouse (2,24)',
      gi,
      'FAILED give_gift: 失败：背包里没有可以送人的“黄水仙”。背包里能用的有：苔藓、木材、树液、橡子、枫树种子',
      gi,
      gi,
      gi,
      'FAILED dialogue: 失败：现在没有对话框',
    ]);
    // 内容确实在
    expect(hints).toContain('不能送');
    expect(hints).toContain('苔藓');
    // **顺序**：必须排在「现在没有对话框」之前 —— 这是本笔的核心，不是措辞偏好
    expect(hints.indexOf('不能送')).toBeGreaterThanOrEqual(0);
    expect(hints.indexOf('不能送')).toBeLessThan(hints.indexOf('现在没有对话框'));
  });

  it('同参重复的成功只读调用 → 白烧游戏时间（第 33 笔：春14 连问 10+ 次 list_chests）', () => {
    // 真机 2026-11-29 第2年春14：连续 10+ 次 list_chests，每次都成功，每次烧 10–20 分钟。
    const state = '时间：第2年春14日 14:40\n金钱：148g  体力：96/270  生命：130/130\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 木材 x30\n2: 苔藓\n背包空位：8 个（共 24 格）';
    const chest = 'COMPLETED list_chests: 成功：Farm (63,24) 0/36 格：空 Farm (67,21)【装备】 4/36 格：玻璃纤维棒（等级2）、樱桃炸弹';
    const hints = extractEnvironmentHints(state, 14 * 60 + 40, [
      chest, chest, chest, chest,
      'COMPLETED travel_to: 成功：已到达 Farm，位置 (40,0)',
    ]);
    expect(hints).toContain('已连问');
    expect(hints).toContain('list_chests');
    expect(hints).toContain('只读查询');
    // 只问 2 次不该出现
    const twice = extractEnvironmentHints(state, 14 * 60 + 40, [
      chest, chest,
      'COMPLETED travel_to: 成功：已到达 Farm，位置 (40,0)',
    ]);
    expect(twice).not.toContain('已连问');
    // 失败回执不算（成功才触发这条）
    const failed = extractEnvironmentHints(state, 14 * 60 + 40, [
      'FAILED list_chests: 失败：哪个箱子里都没有“淡啤酒”',
      'FAILED list_chests: 失败：哪个箱子里都没有“淡啤酒”',
      'FAILED list_chests: 失败：哪个箱子里都没有“淡啤酒”',
    ]);
    expect(failed).not.toContain('已连问');
  });

  it('只读调用回执没有冒号摘要时也算数（覆盖「COMPLETED list_chests」裸格式）', () => {
    const state = '时间：第2年春14日 14:40\n金钱：148g  体力：96/270  生命：130/130\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 木材 x30\n背包空位：8 个（共 24 格）';
    const bare = 'COMPLETED list_chests';
    const hints = extractEnvironmentHints(state, 14 * 60 + 40, [bare, bare, bare]);
    expect(hints).toContain('已连问');
    expect(hints).toContain('list_chests');
  });

  it('新增「已连问」提示不得挤掉其它必须项（第 33 笔的预算代价）', () => {
    // 第 15 / 22 笔都栽在「加一条 → 挤掉别的」上；这里显式守住。
    const state = '时间：第2年春14日 14:40\n金钱：148g  体力：96/270  生命：130/130\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 木材 x30\n2: 苔藓\n背包空位：8 个（共 24 格）';
    const chest = 'COMPLETED list_chests: 成功：Farm (63,24) 0/36 格：空 Farm (67,21)【装备】 4/36 格：玻璃纤维棒（等级2）、樱桃炸弹';
    const hints = extractEnvironmentHints(state, 14 * 60 + 40, [
      chest, chest, chest, chest,
      'FAILED craft: 失败：材料不够，宝箱 需要：木材 x50；木材 还差 20（要 50，有 30）。标了【留着】的材料制作时照样能用，不是它拦的',
      'FAILED dialogue: 失败：现在没有对话框',
    ]);
    // 三条都必须还在
    expect(hints).toContain('已连问');
    expect(hints).toContain('还差 20 个木材');
    expect(hints).toContain('现在没有对话框');
  });

  it('刚被拒的那一件就点名作废（不要求撞两次）——春7 刘易斯木材两次', () => {
    const state = '时间：第2年春7日 12:10\n金钱：722g  体力：200/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 木材 x20\n背包空位：5 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 12 * 60 + 10, [
      'FAILED give_gift: 失败：刘易斯不喜欢木材，送了好感会掉 160 点（今天是他生日，8 倍），没有送。背包里没有他不讨厌的礼物，先用 gift_info 看看他喜欢什么',
    ]);
    expect(hints).toContain('刚被拒的是「木材」');
    expect(hints).toContain('这件作废了');
    expect(hints).toContain('刘易斯');
    // 已经撞 2 次的交给「已 N 次拒收」那条，不重复说
    const twice = extractEnvironmentHints(state, 12 * 60 + 10, [
      'FAILED give_gift: 失败：刘易斯不喜欢木材，送了好感会掉 160 点（今天是他生日，8 倍），没有送',
      'FAILED give_gift: 失败：刘易斯不喜欢木材，送了好感会掉 160 点（今天是他生日，8 倍），没有送',
    ]);
    expect(twice).toContain('已经 2 次拒收');
    expect(twice).not.toContain('刚被拒的是');
  });

  it('生日当天被拒收：一次就点明 8 倍代价 + 别再挨个试（春4 14:00 肯特生日）', () => {
    const state = '时间：第2年春4日 14:00\n金钱：972g  体力：200/270  生命：120/120\n## 位置\n地点：SamHouse\n## 背包（序号: 物品）\n1: 炸弹 x3\n背包空位：6 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 14 * 60, [
      'FAILED give_gift: 失败：肯特不喜欢炸弹，送了好感会掉 160 点（今天是他生日，8 倍），没有送。背包里没有他不讨厌的礼物，先用 gift_info 看看他喜欢什么',
    ]);
    expect(hints).toContain('好感 8 倍');
    expect(hints).toContain('掉 160 点');
    expect(hints).toContain('gift_info');
    // 普通日子没有「N 倍」字样 → 不走这条（交给 ≥2 次那条）
    const normalDay = extractEnvironmentHints(state, 14 * 60, [
      'FAILED give_gift: 失败：肯特不喜欢炸弹，送了好感会掉 20 点，没有送',
    ]);
    expect(normalDay).not.toContain('好感 8 倍');
    // 已经撞 ≥2 次的，交给「已 N 次拒收」那条，不再重复说生日
    const repeated = extractEnvironmentHints(state, 14 * 60, [
      'FAILED give_gift: 失败：肯特不喜欢炸弹，送了好感会掉 160 点（今天是他生日，8 倍），没有送',
      'FAILED give_gift: 失败：肯特不喜欢炸弹，送了好感会掉 160 点（今天是他生日，8 倍），没有送',
    ]);
    expect(repeated).toContain('已经 2 次拒收');
  });

  it('同一物品 ≥2 次「背包里没有」→ 点明计划里挂着只会空跑（春2–春4 连挂三天花椰菜）', () => {
    const state = '时间：第2年春4日 06:00\n金钱：972g  体力：270/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 木材\n2: 石头\n背包空位：6 个（共 24 格）';
    // 真机原样两条：give_gift「没有可以送人的」+ interact「没有」
    const hints = extractEnvironmentHints(state, 6 * 60, [
      'FAILED give_gift: 失败：背包里没有可以送人的“花椰菜”。背包里能用的有：石英、石头、铜矿石',
      'FAILED interact: 失败：背包里没有“花椰菜”。背包里能用的有：木材、石头、铜十字镐',
    ]);
    expect(hints).toContain('「花椰菜」已经 2 次确认不在背包里');
    expect(hints).toContain('planUpdate.remove');
    // 只撞 1 次时不提示（避免噪音）
    const once = extractEnvironmentHints(state, 6 * 60, [
      'FAILED interact: 失败：背包里没有“花椰菜”。背包里能用的有：木材',
    ]);
    expect(once).not.toContain('确认不在背包里');
    // 不同物品各 1 次不归并
    const diff = extractEnvironmentHints(state, 6 * 60, [
      'FAILED interact: 失败：背包里没有“花椰菜”',
      'FAILED interact: 失败：背包里没有“防风草”',
    ]);
    expect(diff).not.toContain('确认不在背包里');
    // 工具名不算物品（由工具那条专门管），不能在这里重复说
    const tool = extractEnvironmentHints(state, 6 * 60, [
      'FAILED use_tool: 失败：背包里没有工具“斧头”',
      'FAILED use_tool: 失败：背包里没有工具“斧头”',
    ]);
    expect(tool).not.toContain('确认不在背包里');
  });

  it('状态背包段里一件工具都没有 + 刚撞过 use_tool → 直说（重启后窗口清零仍有效）', () => {
    // 真机 第2年春5 07:50：重启后没有任何 tidy_backpack 回执在窗口里
    const noTools = '时间：第2年春5日 07:50\n金钱：722g  体力：270/270  生命：120/120\n## 位置\n地点：Forest\n## 背包（序号: 物品）\n1: 木材 x12\n2: 石头 x30\n背包空位：13 个（共 24 格）';
    const hit = ['FAILED use_tool: 失败：背包里没有工具“axe”'];
    const hints = extractEnvironmentHints(noTools, 7 * 60 + 50, hit);
    expect(hints).toContain('一件工具都没有');
    expect(hints).toContain('take_items');
    // 背包里有斧头 → 不该出这条
    const withAxe = noTools.replace('1: 木材 x12', '1: 斧头\n2: 木材 x12');
    expect(extractEnvironmentHints(withAxe, 7 * 60 + 50, hit)).not.toContain('一件工具都没有');
    // 没有背包段（未知）→ 不硬断言
    const noBag = '时间：第2年春5日 07:50\n金钱：722g  体力：270/270  生命：120/120\n## 位置\n地点：Forest';
    expect(extractEnvironmentHints(noBag, 7 * 60 + 50, hit)).not.toContain('一件工具都没有');
    // 没撞过工具缺失 → 不占预算（泛泛提醒会让既有必须项被挤掉）
    expect(extractEnvironmentHints(noTools, 7 * 60 + 50, [])).not.toContain('一件工具都没有');
  });

  it('单次「背包里没有」+ 状态背包段也没它 → 一次就成立（重启后窗口清零不再空跑）', () => {
    // 真机 第2年春5 06:00：soak 重启后只撞了 1 次花椰菜，累积计数断了
    const noCauli = '时间：第2年春5日 06:00\n金钱：722g  体力：270/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 石头\n2: 蝙蝠翅膀\n背包空位：13 个（共 24 格）';
    const hints = extractEnvironmentHints(noCauli, 6 * 60, [
      'FAILED give_gift: 失败：背包里没有可以送人的“花椰菜”',
    ]);
    expect(hints).toContain('状态里的背包段也确实没有它');
    expect(hints).toContain('planUpdate.remove');
    // 状态里有这件东西 → 不许说「拿不到」（状态优先，避免误导）
    const hasCauli = noCauli.replace('1: 石头', '1: 花椰菜\n2: 石头');
    const withCauli = extractEnvironmentHints(hasCauli, 6 * 60, [
      'FAILED give_gift: 失败：背包里没有可以送人的“花椰菜”',
    ]);
    expect(withCauli).not.toContain('状态里的背包段也确实没有它');
    // 没有背包段（未知）时不硬断言「拿不到」
    const noBag = '时间：第2年春5日 06:00\n金钱：722g  体力：270/270  生命：120/120\n## 位置\n地点：Farm';
    const unknown = extractEnvironmentHints(noBag, 6 * 60, [
      'FAILED give_gift: 失败：背包里没有可以送人的“花椰菜”',
    ]);
    expect(unknown).not.toContain('状态里的背包段也确实没有它');
  });
});

describe('T-M6-69 规则日程解析器', () => {
  const BAG = `## 背包（序号: 物品）
0: 斧头（手持）
1: 竹鱼竿
2: 防风草种子 x15
3: 辣椒种子 [种子] x4
4: 古代种子【留着：博物馆】
5: 木材 x22
背包空位：19 个（共 24 格）`;

  it('parseSeedInventory：只取种子堆（含 [种子] 标记），跳过【留着】与数量 0', () => {
    expect(parseSeedInventory(BAG)).toEqual([
      { name: '防风草种子', count: 15 },
      { name: '辣椒种子', count: 4 },
    ]);
    expect(parseSeedInventory(BAG.replace('x15', 'x0'))).toEqual([{ name: '辣椒种子', count: 4 }]);
    // 没有背包段 → 空数组（未知，不当「没有种子」）
    expect(parseSeedInventory('## 位置\n地点：Farm')).toEqual([]);
  });

  it('parseFarmSummary：真机「农场概况 + 农田」格式', () => {
    const raw = `## 作物（本地点全部）
（农场概况：共 30 株作物，需浇水 24，可收获 6）
农田：共 60 格耕地：作物 30，长成的野菜 0 个（蒲公英 0），空 30`;
    expect(parseFarmSummary(raw)).toEqual({ cropCount: 30, needsWater: 24, harvestable: 6, emptyTilled: 30 });
  });

  it('parseFarmSummary：站在农场时的明细格式（2026-11-25 真机浸泡发现）', () => {
    // 真机原文：住农场时没有「（农场概况：…）」总览行，只有明细
    const raw = `## 作物（本地点全部）
需要浇水 2 株：(48,19) (45,19)
生长中：辣椒 x2（最快约 5 天后成熟）
农田：还没有成片的田；零散耕地 2 格（其中 2 株作物，收完别再往这里种）`;
    expect(parseFarmSummary(raw)).toEqual({ cropCount: null, needsWater: 2, harvestable: null, emptyTilled: 0 });
    // 零散耕地有空位（2 格、其中 1 株作物）→ 空地 1
    expect(parseFarmSummary(raw.replace('（其中 2 株作物', '（其中 1 株作物')))
      .toMatchObject({ emptyTilled: 1 });
    // 可收获明细行
    expect(parseFarmSummary('可收获 3 株：(10,4) (11,4) (12,4)')).toMatchObject({ harvestable: 3 });
    // 「（可收获）」图例没数字，不能被当成 0 株
    expect(parseFarmSummary('（可收获）interact 或 harvest_crops')).toMatchObject({ harvestable: null });
  });

  it('parseFarmSummary：旧剧本措辞兼容；没有农田段 → 空地 null（不猜）', () => {
    const legacy = '剩 3 株没浇\n有 2 株成熟的作物';
    expect(parseFarmSummary(legacy)).toMatchObject({ needsWater: 3, harvestable: 2, emptyTilled: null });
    expect(parseFarmSummary('空耕地：7 格')).toMatchObject({ emptyTilled: 7 });
    expect(parseFarmSummary('')).toEqual({ cropCount: null, needsWater: null, harvestable: null, emptyTilled: null });
  });

  it('hasToolInBag：水壶/锄头识别，没有背包段返回 null（未知）', () => {
    expect(hasToolInBag(BAG, /水壶|Watering ?Can/i)).toBe(false);
    expect(hasToolInBag(`${BAG}\n6: 水壶（手持）`, /水壶/)).toBe(true);
    expect(hasToolInBag(`${BAG}\n7: 锄头（手持）`, /锄头|Hoe/i)).toBe(true);
    expect(hasToolInBag('## 位置\n地点：Farm', /水壶/)).toBeNull();
  });

  it('parseWeekday：英文/中文星期都能识别；没有则 null', () => {
    expect(parseWeekday('时间：第1年春16日 07:30（Tue），天气：晴')).toBe(2);
    expect(parseWeekday('时间：第1年夏1日 07:30（周三）')).toBe(3);
    expect(parseWeekday('时间：第1年夏1日 07:30（Sun）')).toBe(7);
    expect(parseWeekday('时间：第1年夏1日 07:30')).toBeNull();
    expect(parseWeekday('')).toBeNull();
  });

  it('seedShopStatus：9:00–21:00 营业（真机回执实测），周三/节日下午不营业', () => {
    expect(seedShopStatus(10 * 60, 2, null)).toEqual({ open: true, reason: 'open' });
    expect(seedShopStatus(8 * 60 + 59, 2, null)).toEqual({ open: false, reason: 'before-hours' });
    // 真机秋11 回执：「皮埃尔的杂货店（SeedShop）…（营业 09:00-21:00）」
    expect(seedShopStatus(17 * 60, 2, null)).toEqual({ open: true, reason: 'open' });
    expect(seedShopStatus(20 * 60 + 59, 2, null)).toEqual({ open: true, reason: 'open' });
    expect(seedShopStatus(21 * 60, 2, null)).toEqual({ open: false, reason: 'after-hours' });
    expect(seedShopStatus(10 * 60, 3, null)).toEqual({ open: false, reason: 'wednesday' });
    expect(seedShopStatus(10 * 60, 2, '复活节')).toEqual({ open: false, reason: 'festival' });
    // 状态没报星期 → 只按时间判断，不臆断周三
    expect(seedShopStatus(10 * 60, null, null)).toEqual({ open: true, reason: 'open' });
    expect(seedShopStatus(Number.NaN, 2, null)).toEqual({ open: false, reason: 'before-hours' });
  });

  it('在 FarmHouse 室内且有农活/种子时给出 travel_to(Farm) 与礼物箱坐标提示', () => {
    const house = '时间：第1年春1日 06:00（Mon）\n## 位置\n地点：FarmHouse（鲸屿农场）\n附近物件：- 礼物箱（里面有：防风草种子x15） [interact 打开]：(3,7)\n## 背包\n1: 防风草种子 x15';
    const hints = extractEnvironmentHints(house, 6 * 60, []);
    expect(hints).toContain('travel_to({"location":"Farm"})');
    expect(hints).toContain('interact({"x":3,"y":7})');
    const emptyFarm = '时间：第1年春1日 06:10（Mon）\n## 位置\n地点：Farm\n## 背包\n1: 防风草种子 x15';
    expect(extractEnvironmentHints(emptyFarm, 6 * 60 + 10, [])).toContain('x1,y1,x2,y2');
    expect(extractEnvironmentHints('时间：第1年春1日 06:00（Mon）\n## 位置\n地点：Farm', 6 * 60, [])).not.toContain('在屋里');
  });

  it('白天低体力不再建议 sleep（真机 2026-11-28 秋8 06:50 睡掉整白天）', () => {
    const daytimeLowStamina = `时间：第1年秋8日 06:50（Mon）
金钱：1125g  体力：20/270  生命：120/120
## 位置
地点：Farm
## 背包（序号: 物品）
0: 斧头（手持）
1: 木材 x30
背包空位：5 个（共 12 格）`;
    const day = extractEnvironmentHints(daytimeLowStamina, 6 * 60 + 50, []);
    expect(day).toContain('别调 eat');
    expect(day).toContain('白天');
    expect(day).toContain('sleep 会把整天睡掉');
    expect(day).not.toContain('或 sleep({"force":true})');
    // 白天通用提示：sleep 会跳过整天
    expect(day).toMatch(/sleep 会(把整天睡掉|跳过整天)/);

    // 深夜体力低 + 无食物：允许收工睡觉
    const nightLowStamina = daytimeLowStamina.replace('第1年秋8日 06:50', '第1年秋8日 23:30');
    const night = extractEnvironmentHints(nightLowStamina, 23 * 60 + 30, []);
    expect(night).toContain('sleep({"force":true})');
  });

  it('限时门槛（几点出门）给 wait 方案而不是只说改日再来（真机 2026-11-28 秋9）', () => {
    const stateRaw = '时间：第1年秋9日 09:00（Wed）\n## 位置\n地点：Forest';
    const timed = [
      'FAILED move_to: 失败：找不到通往(13,7)的路（要穿过玛妮的房门，得先和玛妮有 2 心好感才能进。玛妮按今天的日程 10:00 出门去皮埃尔的杂货店（SeedShop），到时候再找（wait 可以写 until=10:00））',
    ];
    const hints = extractEnvironmentHints(stateRaw, 9 * 60, timed);
    expect(hints).toContain('10:00');
    expect(hints).toContain('wait');
    // 限时门槛不该退化成「改日再来」
    expect(hints).not.toContain('改日再来');
    // ⚠️ 「出门」不是「门会开」：不能写成「回执说 X 之后就能进」（真机 2026-11-28 冬10：
    // 我们这么说，模型 15:00 准时去撞塞巴斯蒂安的门，两次都失败）。
    expect(hints).not.toContain('之后就能进');
    expect(hints).toContain('出门');
    expect(hints).toContain('不是「门会打开」');
  });

  it('「出门时刻」措辞不会把模型引到准时撞门（真机 2026-11-28 冬10 塞巴斯蒂安）', () => {
    const stateRaw = '时间：第1年冬10日 09:00（Wed）\n## 位置\n地点：Town';
    const receipts = [
      'FAILED give_gift: 失败：没送出去（最爱）。失败：找不到通往塞巴斯蒂安 旁边的路（要穿过塞巴斯蒂安的房门，得先和塞巴斯蒂安有 2 心好感才能进。塞巴斯蒂安按今天的日程 15:00 出门去木匠的商店（ScienceHouse），到时候再找（wait 可以写 until=15:00））',
    ];
    const hints = extractEnvironmentHints(stateRaw, 9 * 60, receipts);
    expect(hints).toContain('15:00');
    expect(hints).toContain('不在家');
    expect(hints).toContain('好感/剧情门槛仍在');
    expect(hints).not.toContain('之后就能进');
  });

  it('反复撞同一扇好感门时点名门槛（真机 2026-11-28 秋9 玛妮卧室）', () => {
    const stateRaw = '时间：第1年秋9日 09:10（Wed）\n## 位置\n地点：Forest';
    const receipts = [
      'FAILED interact: 失败：移动被打断：有界面打开了（DialogueBox），请先处理界面。当前界面：\n对话框：只有玛妮的好朋友才能进入她的卧室。\n（用 dialogue 不带参数继续/关闭对话）',
      'COMPLETED dialogue: 成功：对话已推进。当前界面：无（可以自由行动）',
      'FAILED move_to: 失败：移动被打断：有界面打开了（DialogueBox），请先处理界面。当前界面：',
    ];
    const hints = extractEnvironmentHints(stateRaw, 9 * 60 + 10, receipts);
    expect(hints).toContain('好感/剧情/时间门槛');
    expect(hints).toContain('玛妮');

    // 普通对话打断（不是拒绝对话）给的是核对界面，不是门槛结论
    const plain = [
      'FAILED interact: 失败：移动被打断：有界面打开了（DialogueBox），请先处理界面。当前界面：\n对话框：你好呀。',
    ];
    const plainHints = extractEnvironmentHints(stateRaw, 9 * 60 + 10, plain);
    expect(plainHints).toContain('DialogueBox');
    expect(plainHints).toContain('close_menu');
    expect(plainHints).not.toContain('好感/剧情/时间门槛');
  });

  it('当季作物收益事实进入环境提示；季末来不及成熟时不给数字', () => {
    const autumnEarly = '时间：第1年秋2日 08:00（Tue）\n## 位置\n地点：Farm';
    const h = extractEnvironmentHints(autumnEarly, 8 * 60, []);
    expect(h).toContain('当季作物收益');
    expect(h).toContain('小白菜种子');
    expect(h).toContain('g/天');

    // 秋 27 日：剩 2 天，来不及成熟 → 不给收益数字
    const autumnLate = '时间：第1年秋27日 08:00（Tue）\n## 位置\n地点：Farm';
    expect(extractEnvironmentHints(autumnLate, 8 * 60, [])).not.toContain('当季作物收益');

    // 冬季：表内无作物 → 不给
    const winter = '时间：第1年冬5日 08:00（Tue）\n## 位置\n地点：Farm';
    expect(extractEnvironmentHints(winter, 8 * 60, [])).not.toContain('当季作物收益');
  });

  it('同一地点折返 ≥2 轮时升级为 urgent 并点名「同一件事没办成」（真机 2026-11-28 秋9）', () => {
    const stateRaw = '时间：第1年秋9日 11:20（Wed）\n## 位置\n地点：Town';
    // 真机形态：AnimalShop → Town → AnimalShop → Town → AnimalShop → Town
    const six = [
      'COMPLETED travel_to: 成功：已到达 AnimalShop',
      'COMPLETED travel_to: 成功：已到达 Town',
      'COMPLETED travel_to: 成功：已到达 AnimalShop',
      'COMPLETED travel_to: 成功：已到达 Town',
      'COMPLETED travel_to: 成功：已到达 AnimalShop',
      'COMPLETED travel_to: 成功：已到达 Town',
    ];
    const hints = extractEnvironmentHints(stateRaw, 11 * 60 + 20, six);
    expect(hints).toContain('折返');
    expect(hints).toContain('同一件事在这里反复没办成');
    // 给出现成的退出机制，但不代替模型决定放弃（AI-first：提供能力，不强制）
    expect(hints).toContain('planUpdate.remove');

    // 单轮折返只给 normal 提示，不升级
    const single = six.slice(0, 3);
    const once = extractEnvironmentHints(stateRaw, 11 * 60 + 20, single);
    expect(once).toContain('来回');
    expect(once).not.toContain('同一件事在这里反复没办成');
  });

  it('同一地点来回折返时陈述往返事实（真机 2026-11-28 秋8）', () => {    const stateRaw = '时间：第1年秋8日 10:00（Tue）\n## 位置\n地点：Town';
    const receipts = [
      'COMPLETED travel_to: 成功：已到达 Farm',
      'COMPLETED travel_to: 成功：已到达 Town',
      'COMPLETED travel_to: 成功：已到达 Farm',
    ];
    const hints = extractEnvironmentHints(stateRaw, 10 * 60, receipts);
    expect(hints).toContain('Farm → Town → Farm');
    expect(hints).toContain('折返');
    // 单次单向移动不该提示
    const oneWay = extractEnvironmentHints(stateRaw, 10 * 60, ['COMPLETED travel_to: 成功：已到达 Farm']);
    expect(oneWay).not.toContain('折返');
  });

  it('无箱且木材不足50时阻止 tidy_backpack/craft(Chest)；低体力真实区分有无[可食用]食物与未读邮件', () => {
    const farmNoChestLowWood = `时间：第1年春1日 08:20（Mon）
金钱：500g  体力：30/270  生命：100/100
邮箱里有 2 封未读信件：邮箱在 Farm 的 (68,16)
## 位置
地点：Farm
## 背包（序号: 物品）
0: 斧头（手持）
1: 木材 x18
背包空位：2 个（共 12 格）
## 箱子（所有地点）
无`;
    const h1 = extractEnvironmentHints(farmNoChestLowWood, 8 * 60 + 20, []);
    expect(h1).toContain('read_mail');
    expect(h1).toContain('别调 eat');
    expect(h1).toContain('木材 18/50');
    expect(h1).toContain('别调 tidy_backpack');

    const withEdible = farmNoChestLowWood.replace('1: 木材 x18', '1: 木材 x55\n2: 韭葱 [可食用 +40 体力] x1');
    const h2 = extractEnvironmentHints(withEdible, 8 * 60 + 20, []);
    expect(h2).toContain('eat({"item":"韭葱"})');
    expect(h2).toContain('木材已有 55/50');

    const wateredFarm = '时间：第1年春1日 08:10（Mon）\n## 位置\n地点：Farm\n## 作物（本地点全部）\n生长中：防风草 x15（最快约 4 天后成熟）\n农田：共 15 格耕地：作物 15，空 0';
    expect(extractEnvironmentHints(wateredFarm, 8 * 60 + 10, [])).toContain('0 株待浇水');
    const summaryWatered = '时间：第1年春1日 08:10（Mon）\n## 位置\n地点：Farm\n## 作物\n（农场概况：共 15 株作物，需浇水 0，可收获 0）';
    expect(extractEnvironmentHints(summaryWatered, 8 * 60 + 10, [])).toContain('0 株待浇水');
    const unwateredFarm = '时间：第1年春1日 08:10（Mon）\n## 位置\n地点：Farm\n## 作物（本地点全部）\n需要浇水 3 株：(62,18)\n生长中：防风草 x15（最快约 4 天后成熟）';
    expect(extractEnvironmentHints(unwateredFarm, 8 * 60 + 10, [])).not.toContain('0 株待浇水');
  });

  it('低生命时只推荐明确回血的食物，只回体力的采集物不算（真机秋10 黑莓）', () => {
    const lowHp = (bag: string) => `时间：第1年秋10日 15:30（Tue）\n生命：46/120  体力：110/270\n## 位置\n地点：Mine\n## 背包\n${bag}\n背包空位：6 个（共 12 格）`;

    // 黑莓只标了体力：不能被当成回血手段，且要点明"吃了血量不涨"
    const berries = extractEnvironmentHints(
      lowHp('1: 黑莓 [可食用 +25体力] x4\n2: 木材 x21'), 15 * 60 + 30, [],
    );
    expect(berries).toContain('生命仅 46/120');
    expect(berries).not.toContain('eat({"item":"黑莓"})');
    expect(berries).toContain('只标了回体力');

    // 明确标了生命恢复的才推荐
    const healing = extractEnvironmentHints(
      lowHp('1: 香辣鳗鱼 [可食用 +130体力 +70生命] x1'), 15 * 60 + 30, [],
    );
    expect(healing).toContain('eat({"item":"香辣鳗鱼"})');

    // 什么都没有 → 直接劝撤离，不给吃
    const nothing = extractEnvironmentHints(lowHp('1: 木材 x21'), 15 * 60 + 30, []);
    expect(nothing).toContain('先 travel_to 撤离或去商店买吃的');
    // 真机 2026-11-28 秋18 08:40：BWF 回执里那句「先用 fight 清掉再干别的」与本条打架，
    // 模型夹在中间把血从 46 打到 35。必须显式说明那条是常规提醒、血量撑不住时不适用。
    expect(nothing).toContain('「先用 fight 清掉」是常规提醒');
    expect(nothing).toContain('血量撑不住时硬打只会继续掉血');
    // 真机 2026-11-28 秋19：44/120 时连续 3 次下矿，每次都「敲 0 块就撤」，白耗路程与电梯。
    // 不在矿洞、且没有回血食物时，必须把「这种血量下矿会白跑」这条定量事实说清楚。
    const atTown = '时间：第1年秋19日 15:50（Fri）\n生命：44/120  体力：167/270\n## 位置\n地点：Town\n## 背包\n1: 木材 x21\n背包空位：6 个（共 24 格）';
    expect(extractEnvironmentHints(atTown, 15 * 60 + 50, [])).toContain('explore_mine 第一次受伤就会停下');
    // 在矿洞里时换成「下一批少挖几层」，两条不重复
    expect(nothing).not.toContain('explore_mine 第一次受伤就会停下');
    // 真机 2026-11-28 秋17 13:40：低血时仍在矿洞 53 层继续挖（explore_mine 一次多层，
    // 中途不会再提示血量）→ 必须给出「下一批少挖几层」这条定量事实
    expect(nothing).toContain('下一批把 levels 收到 1~2 层');
    // 不在矿洞时不该出现这条
    const atFarm = extractEnvironmentHints(
      '时间：第1年秋17日 15:30（Tue）\n生命：46/120  体力：110/270\n## 位置\n地点：Farm', 15 * 60 + 30, [],
    );
    expect(atFarm).not.toContain('下一批把 levels 收到 1~2 层');
  });

  it('矿洞低血但背包有回血食物时，两条提示同时给出（补血 + 少挖几层）', () => {
    const inMine = '时间：第1年秋17日 13:40（Wed）\n生命：50/120  体力：249/270\n## 位置\n地点：Mine\n## 背包\n1: 香辣鳗鱼 [可食用 +130体力 +70生命] x1\n背包空位：9 个';
    const h = extractEnvironmentHints(inMine, 13 * 60 + 40, []);
    expect(h).toContain('eat({"item":"香辣鳗鱼"})');
    expect(h).toContain('下一批把 levels 收到 1~2 层');
  });

  it('跨季/深夜/节日/升级职业/起名与低血线提示准确不误报', () => {
    const midnight = '时间：第1年夏1日 00:40（Mon）\n生命：20/100\n## 位置\n地点：Farm\n枯死作物 9 株（可用镰刀清除）：(62,18)';
    const hMidnight = extractEnvironmentHints(midnight, 40, []);
    expect(hMidnight).toContain('立刻 sleep');
    expect(hMidnight).not.toContain('09:00 才开门');
    expect(hMidnight).toContain('枯死作物');
    expect(hMidnight).toContain('生命仅 20/100');

    const fest = '时间：第1年春13日 09:00\n你正在节日里：时间不走，普通工具不能用';
    expect(extractEnvironmentHints(fest, 9 * 60, [])).toContain('festival');

    const prof = '升级了，需要选择职业（用 choose_profession，left 或 right）';
    expect(extractEnvironmentHints(prof, 6 * 60, [])).toContain('choose_profession');

    const naming = '要起名字：用 set_name 传一个名字';
    expect(extractEnvironmentHints(naming, 6 * 60, [])).toContain('set_name');

    const day28 = '时间：第1年春28日 07:00（Sun）\n## 位置\n地点：Town';
    expect(extractEnvironmentHints(day28, 7 * 60, [])).toContain('季末第28天');

    const wed = '时间：第1年春3日 09:30（Wed）\n## 位置\n地点：Farm';
    expect(extractEnvironmentHints(wed, 9 * 60 + 30, [])).toContain('JojaMart');

    const guildLocked = extractEnvironmentHints('时间：第1年夏2日 14:00\n## 位置\n地点：Mountain', 14 * 60, [
      'FAILED travel_to: 门锁着进不去 AdventureGuild：信件提示「仅限货真价实的冒险者」',
    ]);
    expect(guildLocked).toContain('勿再进 AdventureGuild');
    expect(guildLocked.length).toBeLessThanOrEqual(240);

    const missingCan = extractEnvironmentHints(
      '时间：第1年夏2日 07:00\n## 位置\n地点：Farm\n需要浇水 4 株：(62,18)\n## 背包\n0: 十字镐（手持）',
      7 * 60,
      ['FAILED water_crops: 没有水壶'],
    );
    expect(missingCan).toContain('喷壶');
    expect(missingCan.length).toBeLessThanOrEqual(240);

    const missingPick = extractEnvironmentHints(
      '时间：第1年夏2日 11:00\n## 位置\n地点：Mine\n## 背包\n0: 喷壶（手持）',
      11 * 60,
      ['FAILED explore_mine: 没有镐子'],
    );
    expect(missingPick).toContain('十字镐');

    const shipInteract = extractEnvironmentHints('时间：第1年夏2日 18:00\n## 位置\n地点：Farm', 18 * 60, [
      'COMPLETED interact: 这是出货箱，交互没有反应',
    ]);
    expect(shipInteract).toContain('ship_items');

    const stuckMine = extractEnvironmentHints('时间：第1年夏17日 08:10\n## 位置\n地点：UndergroundMine21', 8 * 60 + 10, [
      'FAILED explore_mine: 这一层找不到楼梯，也没有能走到的石头了',
    ]);
    expect(stuckMine).toContain('travel_to({"location":"Mine"})');

    const unreachable = extractEnvironmentHints('时间：第1年夏6日 14:00\n## 位置\n地点：AnimalShop', 14 * 60, [
      'FAILED interact: 走不到(13,7) 旁边',
    ]);
    expect(unreachable).toContain('立刻换目标');

    const lowHpReservedOnly = extractEnvironmentHints(
      '时间：第1年夏18日 15:40\n生命：43/115\n## 位置\n地点：UndergroundMine25\n## 背包\n0: 葡萄 【留着】[可食用 +15]',
      15 * 60 + 40,
      ['FAILED fight: 生命只剩 43/115'],
    );
    // 只有【留着】的食物（不能吃）→ 不给吃，直接劝撤离；措辞不再依赖 "别 eat/fight" 这四字
    expect(lowHpReservedOnly).toContain('没有明确回血的食物');
    expect(lowHpReservedOnly).not.toContain('eat({"item":"葡萄"})');
    expect(lowHpReservedOnly.length).toBeLessThanOrEqual(240);

    const bagFullMine = extractEnvironmentHints(
      '时间：第1年夏21日 14:30\n## 位置\n地点：UndergroundMine31',
      14 * 60 + 30,
      ['FAILED explore_mine: 停下原因：背包满了，地上的 紫水晶 捡不起来'],
    );
    expect(bagFullMine).toContain('tidy_backpack');

    const lateOutdoor = extractEnvironmentHints('时间：第1年夏22日 23:10\n## 位置\n地点：Town', 23 * 60 + 10, []);
    expect(lateOutdoor).toContain('避免 02:00 晕倒');

    const boulderLoop = extractEnvironmentHints('时间：第1年夏22日 14:10\n## 位置\n地点：Mine', 14 * 60 + 10, [
      'COMPLETED use_tool: 对 (27,8) 使用 十字镐 1 次，目标从“圆石”变为“圆石”',
      'FAILED interact: 当前界面： 对话框：你的十字镐不够坚硬，无法敲开它。',
    ]);
    expect(boulderLoop).toContain('大圆石');

    // 真机 2026-11-28 秋20：钱花光（0g）后仍排「出货腾格」，但 ship_items 被拒
    // （东西都是【留着】要交任务的）。要提示「别再对同一批东西调 ship_items」。
    const brokeNoSell = extractEnvironmentHints(
      '时间：第1年秋20日 12:00\n金钱：0g  体力：180/270  生命：44/120\n## 位置\n地点：Farm\n## 背包\n1: 史莱姆泥 x111【留着：社区中心“冒险家的”要交】\n2: 蝙蝠翅膀 x50【留着：社区中心“冒险家的”要交】\n背包空位：7 个（共 24 格）',
      12 * 60,
      ['FAILED ship_items: 失败：史莱姆泥 是社区中心“冒险家的”要交的，卖了就交不了，先留着（交完再卖多的）'],
    );
    expect(brokeNoSell).toContain('ship_items 被拒');
    expect(brokeNoSell).toContain('别再对同一批东西调 ship_items');
    // 钱少但没被拒出货 → 只提醒别把最后一笔钱花光
    const brokeOnly = extractEnvironmentHints(
      '时间：第1年秋20日 12:00\n金钱：30g  体力：180/270  生命：44/120\n## 位置\n地点：Farm\n背包空位：7 个（共 24 格）',
      12 * 60,
      [],
    );
    expect(brokeOnly).toContain('别把最后一笔钱花光');
    expect(brokeOnly).not.toContain('ship_items 被拒');
    // 钱够时不该出现这条
    const rich = extractEnvironmentHints(
      '时间：第1年秋20日 12:00\n金钱：1642g  体力：180/270  生命：44/120\n## 位置\n地点：Farm',
      12 * 60,
      [],
    );
    expect(rich).not.toContain('最后一笔钱');

    // 真机 2026-11-28 秋22：BWF 的 get_state 里有两个 `## 背包` 段——
    // 第一个是空壳（只有「背包空位」），第二个才是真物品。原实现只取第一个，
    // 于是把「背包里有回血食物」误判成「什么都没有」，模型接着去 eat 树液（不能吃）。
    const doubleBag = [
      '时间：第1年秋22日 12:50（Mon）',
      '金钱：0g  体力：112/270  生命：45/120',
      '## 位置',
      '地点：Backwoods',
      '## 背包（序号: 物品）',
      '背包空位：12 个（共 24 格）',
      '',
      '## 穿戴（背包里有更好的鞋子、戒指会自动换上）',
      '## 背包（序号: 物品）',
      '0: 喷壶（水 17/40）',
      '2: 香辣鳗鱼 [可食用 +130体力 +70生命] x1',
      '5: 锄头',
      '背包空位：12 个（共 24 格）',
    ].join('\n');
    const h = extractEnvironmentHints(doubleBag, 12 * 60 + 50, []);
    // 必须读到第二个段的真物品：有回血食物 → 推荐 eat，而不是「没有明确回血的食物」
    expect(h).toContain('eat({"item":"香辣鳗鱼"})');
    expect(h).not.toContain('没有明确回血的食物');

    // 真机 2026-11-28 秋22 12:24：连续两次 ship_items({"item":"树液","count":16}) 都失败
    // 「背包里没有『树液』」，而箱子清单里有 16 个 —— 把「箱子里有」当成「背包里有」。
    const chestVsBag = extractEnvironmentHints(
      '时间：第1年秋22日 12:30\n金钱：0g  体力：180/270  生命：45/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 喷壶（水 17/40）\n2: 斧头\n背包空位：14 个（共 24 格）',
      12 * 60 + 30,
      ['FAILED ship_items: 失败：背包里没有“树液”。背包里能用的有：喷壶、小白菜种子、钢制轻剑、锄头、斧头、小麦种子'],
    );
    expect(chestVsBag).toContain('树液');
    expect(chestVsBag).toContain('要先 take_items 取出来');
    // 分支：回执点名不在背包，但涉及的**不是**那四个工具 → 不出这条
    const otherTool = extractEnvironmentHints(
      '时间：第1年秋22日 12:30\n金钱：1642g  体力：180/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 斧头\n背包空位：14 个（共 24 格）',
      12 * 60 + 30,
      ['FAILED give_gift: 失败：背包里没有“花椰菜”'],
    );
    expect(otherTool).not.toContain('要先 take_items 取出来');
    // 没有这类回执时不出现
    const noSuchFailure = extractEnvironmentHints(
      '时间：第1年秋22日 12:30\n金钱：1642g  体力：180/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 斧头\n背包空位：14 个（共 24 格）',
      12 * 60 + 30,
      [],
    );
    expect(noSuchFailure).not.toContain('要先 take_items 取出来');

    // 真机 2026-11-28 秋23：连续 4 次 clear_area 都「区域内没有可以清理的东西」
    // （radius 5 → radius 6+include_trees → radius 5），而「农场暂无耕地」那条还在鼓励它清。
    const emptyClearFarm = extractEnvironmentHints(
      '时间：第1年秋23日 15:00\n金钱：650g  体力：200/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 斧头\n背包空位：14 个（共 24 格）',
      15 * 60,
      [
        'COMPLETED clear_area: 成功：区域内没有可以清理的东西',
        'COMPLETED clear_area: 成功：区域内没有可以清理的东西',
        'COMPLETED clear_area: 成功：区域内没有可以清理的东西',
      ],
    );
    expect(emptyClearFarm).toContain('这块地现在确实没有杂物');
    expect(emptyClearFarm).toContain('别再清');
    // 只清过一次（阈值 2）时不该出现
    const oneClear = extractEnvironmentHints(
      '时间：第1年秋23日 15:00\n金钱：650g  体力：200/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 斧头\n背包空位：14 个（共 24 格）',
      15 * 60,
      ['COMPLETED clear_area: 成功：区域内没有可以清理的东西'],
    );
    expect(oneClear).not.toContain('这块地现在确实没有杂物');

    // 真机 2026-11-28 秋24 12:50：背包空位 0 就下矿（explore_mine levels:10），
    // 敲了 20 块石头，地上矿石全捡不起来，一趟白跑。
    const fullBagInMine = extractEnvironmentHints(
      '时间：第1年秋24日 12:50\n金钱：810g  体力：233/270  生命：114/120\n## 位置\n地点：Mine\n## 背包（序号: 物品）\n1: 斧头\n背包空位：0 个（共 24 格）',
      12 * 60 + 50,
      [],
    );
    expect(fullBagInMine).toContain('背包 0 空位还在矿洞里');
    expect(fullBagInMine).toContain('先回农场 tidy_backpack');
    // 在农场满背包不该出这条（有别的腾格提示）
    const fullBagAtFarm = extractEnvironmentHints(
      '时间：第1年秋24日 12:50\n金钱：810g  体力：233/270  生命：114/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 斧头\n背包空位：0 个（共 24 格）',
      12 * 60 + 50,
      [],
    );
    expect(fullBagAtFarm).not.toContain('背包 0 空位还在矿洞里');
  });

  it('工具名只认中文 + tidy_backpack 把工具收进箱子（春1 一天撞 3 次 use_tool axe）', () => {
    const state = '时间：第2年春1日 16:30\n金钱：472g  体力：200/270  生命：120/120\n## 位置\n地点：Forest\n## 背包（序号: 物品）\n1: 十字镐\n背包空位：14 个（共 24 格）';
    // ① ASCII 工具名 → 点明只认中文名（真机 3 次都是 axe）
    const ascii = extractEnvironmentHints(state, 16 * 60 + 30, ['FAILED use_tool: 失败：背包里没有工具“axe”']);
    expect(ascii).toContain('只认中文名');
    expect(ascii).toContain('axe');
    // ② tidy_backpack 回执里斧头进了箱子、身上留着里没有 → 指出要先取回
    const stashed = extractEnvironmentHints(state, 16 * 60 + 30, [
      'COMPLETED tidy_backpack: 成功：按下矿整理。存起来了：鲸屿两季农场（Farm）(69,13) 的箱子：弹弓、斧头、锄头。身上留着：十字镐、喷壶',
      'FAILED use_tool: 失败：背包里没有工具“axe”',
    ]);
    expect(stashed).toContain('斧头');
    expect(stashed).toContain('take_items');
    // ③ 工具已经在背包里了 → 不再说这件事（避免噪音）
    const backState = '时间：第2年春1日 16:30\n金钱：472g  体力：200/270  生命：120/120\n## 位置\n地点：Forest\n## 背包（序号: 物品）\n1: 斧头\n背包空位：14 个（共 24 格）';
    const back = extractEnvironmentHints(backState, 16 * 60 + 30, ['FAILED use_tool: 失败：背包里没有工具“axe”']);
    expect(back).not.toContain('只认中文名');
    // ④ 没撞过这条回执 → 不出现
    const none = extractEnvironmentHints(state, 16 * 60 + 30, []);
    expect(none).not.toContain('只认中文名');
    expect(none).not.toContain('take_items 取回');

    // ⑤ 中文名报不在背包、而且背包里确实没有 → 说明在箱子/Clint 那（走 else-if 最后一段）
    const cnMissing = extractEnvironmentHints(state, 16 * 60 + 30, ['FAILED use_tool: 失败：背包里没有工具“斧头”']);
    expect(cnMissing).toContain('先 list_chests 确认');
    // ⑥ 中文名报不在、但背包里已经有了（状态优先）→ 不再劝，避免噪音
    const cnBack = extractEnvironmentHints(backState, 16 * 60 + 30, ['FAILED use_tool: 失败：背包里没有工具“斧头”']);
    expect(cnBack).not.toContain('先 list_chests 确认');
    // ⑦ tidy_backpack 回执没有「身上留着」这一段时也能识别被收走的工具
    const noKept = extractEnvironmentHints(state, 16 * 60 + 30, [
      'COMPLETED tidy_backpack: 成功：存起来了：鲸屿两季农场（Farm）(69,13) 的箱子：斧头、锄头',
    ]);
    expect(noKept).toContain('收进箱子了');
    expect(noKept).toContain('斧头');
  });

  it('axe 改成中文名后背包里仍没有 → 一并说清「光改名还是空手」（春9 连撞 3 次）', () => {
    // 真机 2026-11-29 第2年春9：06:50 use_tool(axe) → 提示「只认中文名」，
    // 模型立刻改成「斧头」空跑两次（06:50 喷壶刚取回，斧头其实躺在 (69,13) 箱子里）。
    const state = '时间：第2年春9日 07:10\n金钱：82g  体力：256/270  生命：130/130\n## 位置\n地点：Forest\n## 背包（序号: 物品）\n1: 喷壶\n背包空位：13 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 7 * 60 + 10, ['FAILED use_tool: 失败：背包里没有工具“axe”']);
    expect(hints).toContain('只认中文名');
    expect(hints).toContain('光改名还是空手');
    expect(hints).toContain('take_items');
    // 斧头已经在背包 → 不再说「光改名还是空手」（状态是当下事实）
    const hasAxe = '时间：第2年春9日 07:10\n金钱：82g  体力：256/270  生命：130/130\n## 位置\n地点：Forest\n## 背包（序号: 物品）\n1: 斧头\n2: 喷壶\n背包空位：12 个（共 24 格）';
    expect(extractEnvironmentHints(hasAxe, 7 * 60 + 10, ['FAILED use_tool: 失败：背包里没有工具“axe”']))
      .not.toContain('光改名还是空手');
    // 一件工具都没有时，由「一件工具都没有」那句统一说，不再叠加
    const noTools = '时间：第2年春9日 07:10\n金钱：82g  体力：256/270  生命：130/130\n## 位置\n地点：Forest\n## 背包（序号: 物品）\n1: 石头\n背包空位：13 个（共 24 格）';
    const noToolsHints = extractEnvironmentHints(noTools, 7 * 60 + 10, ['FAILED use_tool: 失败：背包里没有工具“axe”']);
    expect(noToolsHints).toContain('一件工具都没有');
    expect(noToolsHints).not.toContain('光改名还是空手');
  });

  it('合成材料缺口：把「还差 N」写成可核对的数字（春1 一天撞 6 次同一句）', () => {
    const state = '时间：第2年春1日 16:50\n金钱：472g  体力：200/270  生命：120/120\n## 位置\n地点：Farm\n## 背包（序号: 物品）\n1: 十字镐\n背包空位：14 个（共 24 格）';
    const hints = extractEnvironmentHints(state, 16 * 60 + 50, [
      'FAILED craft: 失败：材料不够，宝箱 需要：木材 x50；木材 还差 15（要 50，有 35）。标了【留着】的材料制作时照样能用，不是它拦的',
    ]);
    expect(hints).toContain('还差 15 个木材');
    expect(hints).toContain('要 50');
    expect(hints).toContain('手上 35');
    expect(hints).toContain('不会因为再调一次 craft 变小');
    // 没有这类回执时不出现
    const none = extractEnvironmentHints(state, 16 * 60 + 50, []);
    expect(none).not.toContain('还差 15 个木材');
    // 别的材料不会串味（负向：木材的缺口不能被当成铜锭的）
    const copper = extractEnvironmentHints(state, 16 * 60 + 50, [
      'FAILED craft: 失败：材料不够，熔炉 需要：铜矿石 x20；铜矿石 还差 5（要 20，有 15）',
    ]);
    expect(copper).toContain('还差 5 个铜矿石');
    expect(copper).not.toContain('木材');
  });
  it('真机现场：travel_to 回执「进不去 X：<对话>」→ 门口有对话挡着，先 dialogue/close_menu', () => {
    // 春20 13:10 与 13:40 两次 travel_to(SeedShop) 都是这句，各烧 30 分钟游戏时间。
    const receipts = ['FAILED travel_to: 失败：进不去 SeedShop：难道只有我觉得阿比盖尔对毁灭和黑暗有着畸形的兴趣吗？\n⏱ 用时 30 分钟'];
    const hints = extractEnvironmentHints(STATE, 13 * 60 + 40, receipts);
    expect(hints).toContain('门口有对话挡着');
    expect(hints).toContain('dialogue');

    // 反向：普通「还没开门」不得命中这条（避免文案串味）
    const open = extractEnvironmentHints(STATE, 6 * 60 + 10, ['FAILED travel_to: 失败：鱼店（FishShop）还没开门（营业 09:00-17:00）']);
    expect(open).not.toContain('门口有对话挡着');
  });
  it('真机现场：upgrade_tool「还不够」→ 缺口不说清就别再用老工具砍「等级不够」的目标', () => {
    const receipts = [
      'FAILED use_tool: 失败：(73,25) 是大树桩（需要铜斧），你的斧头等级不够砍不动，先到铁匠铺升级（upgrade_tool）',
      'FAILED upgrade_tool: 失败：升级 斧头 → 铜斧头 还不够：钱差 1403g（要 2000g，你身上 597g）；材料差 5 个铜锭（要 5 个，背包里有 0 个；可以先 list_chests item=铜锭 看看箱子里有没有',
    ];
    const hints = extractEnvironmentHints(STATE, 15 * 60, receipts);
    expect(hints).toContain('工具升级还没凑齐');
    expect(hints).toContain('1403g'); // 回执原文里的确定性数字必须带进提示
    expect(hints).toContain('一定还是同一句');
  });
  it('真机现场：同一合成缺口数字三次没变 → 直说「craft/list_chests 补不上料」', () => {
    const one = 'FAILED craft: 失败：材料不够，宝箱 需要：木材 x50；木材 还差 37（要 50，有 13）';
    // 只撞一次不说（可能是正常的第一次失败）
    expect(extractEnvironmentHints(STATE, 14 * 60, [one])).not.toContain('一次没变');
    // 撞三次且「有 13」始终不变 → 必须点出来
    const hints = extractEnvironmentHints(STATE, 16 * 60 + 40, [one, one, one]);
    expect(hints).toContain('一次没变');
    expect(hints).toContain('list_chests');
    expect(hints).toContain('planUpdate.remove');
    // 反向：数字在变（说明真的在补料）就不该指责它在循环
    const improved = 'FAILED craft: 失败：材料不够，宝箱 需要：木材 x50；木材 还差 20（要 50，有 30）';
    expect(extractEnvironmentHints(STATE, 16 * 60 + 40, [one, improved, improved])).not.toContain('一次没变');
  });

  it('真机现场：place_item「身边没有空位」→ 是位置规矩，回执已给出可放的那一片', () => {
    const receipts = ['FAILED place_item: 失败：你站在 (40,64)，身边 8 格里没有能放 宝箱 的空位（5 格放不下，3 格不合摆放规矩，比如：箱子要和农场上已有的箱子放在一起，(40,63) 离最近的箱子 (63,25) 太远了，挨着它放（旁边留一格走路）。已经摆的机器/箱子最多的一片在 (68,12)-(70,18)（11 台）'];
    const hints = extractEnvironmentHints(STATE, 16 * 60 + 40, receipts);
    expect(hints).toContain('位置规矩');
    expect(hints).toContain('(68,12)');
  });
  it('真机现场：emote 参数名写错 → 直接给出回执里的合法参数名，别换猜法', () => {
    const receipts = ['FAILED emote: 失败：emote 不认识参数 emotion，所以什么都没做。这个工具的参数有：emote。改好参数名再调用一次'];
    const hints = extractEnvironmentHints(STATE, 18 * 60 + 20, receipts);
    expect(hints).toContain('参数名写错');
    expect(hints).toContain('emote');
    expect(hints).toContain('别换别的猜法');
  });
  it('place_item「身边没有空位」但没有坐标区间时，提示照样出（不写半句、也不写假坐标）', () => {
    // 覆盖 area 为空的分支：回执这一句可能被截断/换措辞，不能因此整条提示消失，
    // 也不能凭空写一个坐标进去。
    const receipts = ['FAILED place_item: 失败：你站在 (40,64)，身边 8 格里没有能放 宝箱 的空位（5 格放不下）'];
    const hints = extractEnvironmentHints(STATE, 12 * 60, receipts);
    expect(hints).toContain('位置规矩');
    expect(hints).not.toContain('附近');
  });
  it('真机现场：春22 回执说「花椰菜在背包里(4个)」，模型却 give_gift 花椰菜种子 → 点明两者不同', () => {
    const receipts = [
      'FAILED list_chests: 失败：哪个箱子里都没有“花椰菜”（背包里有 4 个）',
      'FAILED give_gift: 失败：乔迪不喜欢花椰菜种子，送了好感会掉 20 点，没有送。背包里没有他不讨厌的礼物，先用 gift_info 看看他喜欢什么',
    ];
    const hints = extractEnvironmentHints(STATE, 10 * 60, receipts);
    expect(hints).toContain('不是「花椰菜种子」');
    expect(hints).toContain('种子是拿来种的');

    // 反向：没有把「X 种子」当成 X 去送时，不该出这条（避免泛泛提醒抢预算）
    const normal = extractEnvironmentHints(STATE, 10 * 60, ['FAILED list_chests: 失败：哪个箱子里都没有“花椰菜”（背包里有 4 个）']);
    expect(normal).not.toContain('种子是拿来种的');
  });
});
