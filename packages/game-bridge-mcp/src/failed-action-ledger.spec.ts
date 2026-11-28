import { describe, expect, it } from 'vitest';
import {
  buildFailedActionLedgerSection,
  buildUnreachableBrief,
  concreteHintForFailure,
  createFailedActionLedger,
  extractFailureSubject,
  FAILED_ACTION_ALERT_THRESHOLD,
  FAILED_ACTION_LEDGER_LIMIT,
  parseFailedActionLedgerFile,
  parseFailedActionRecord,
  recordFailedAction,
  serializeFailedActionLedger,
  type FailedActionRecord,
} from './failed-action-ledger';
import { failedActionLedgerPromptText, observeFailedAction, type FailedActionLedgerHost } from './failed-action-ledger-wiring';

function rec(receipt: string, clock = '第1年秋5日 06:00', dayKey = '1-秋5', ts = '2026-11-28T07:00:00.000Z') {
  return parseFailedActionRecord(receipt, clock, dayKey, ts);
}

describe('跨日失败动作账本（V2-P4-01 秋5 真机）', () => {
  it('只解析 FAILED 回执，非失败回执返回 null', () => {
    expect(rec('COMPLETED take_items: 成功：取出木材x10')).toBeNull();
    expect(rec('FAILED take_items: 失败：(69,16) 四周没有可以站的地方')).not.toBeNull();
    expect(rec('FAILED take_items: ')).toBeNull();
  });

  it('关键参数提取：坐标优先，其次引号物品，再次地点', () => {
    expect(extractFailureSubject('take_items', '失败：(69,16) 四周没有可以站的地方')).toBe('(69,16)');
    expect(extractFailureSubject('list_chests', '失败：哪个箱子里都没有“花椰菜”')).toBe('花椰菜');
    expect(extractFailureSubject('travel_to', '失败：玛妮的牧场（AnimalShop）还没开门（营业 09:00-18:00，现在 06:00）')).toBe('AnimalShop');
  });

  it('同签名累计失败并跨日保留：夏28 学到的限制在秋5 再次被提示', () => {
    const ledger = createFailedActionLedger();
    const summer = rec('FAILED take_items: 失败：(69,16) 四周没有可以站的地方', '第1年夏28日 07:40', '1-夏28', '2026-11-28T00:00:00.000Z');
    expect(summer).not.toBeNull();
    const first = recordFailedAction(ledger, summer!);
    // 一次失败还不提示
    expect(buildFailedActionLedgerSection(first, '1-夏28')).toBe('');

    const autumn = rec('FAILED take_items: 失败：(69,16) 四周没有可以站的地方', '第1年秋5日 06:30', '1-秋5', '2026-11-28T07:00:00.000Z');
    const second = recordFailedAction(first, autumn!);
    expect(second.records[0]?.count).toBe(FAILED_ACTION_ALERT_THRESHOLD);

    const section = buildFailedActionLedgerSection(second, '1-秋5');
    expect(section).toContain('跨日累计失败动作');
    expect(section).toContain('(69,16)');
    expect(section).toContain('累计失败2次');
    // 跨日标记
    expect(section).toContain('首次见于1-夏28');
  });

  it('今天正在犯的错必须优先显示，不被历史大数字挤出前 5（真机秋11 账本 60 条）', () => {
    // 造 6 条历史遗留的大数字（昨天以前），都会排在「按总次数」的前面
    const history: FailedActionRecord[] = [
      { signature: 'interact|DialogueBox', tool: 'interact', subject: 'DialogueBox', count: 22, lastClock: '第1年秋9日 10:00', lastDayKey: '1-秋9', todayCount: 1, lastSummary: '失败：移动被打断：有界面打开了（DialogueBox）', lastTs: '', firstDayKey: '1-秋2' },
      { signature: 'interact|(13,7)', tool: 'interact', subject: '(13,7)', count: 11, lastClock: '第1年秋9日 11:00', lastDayKey: '1-秋9', todayCount: 1, lastSummary: '失败：走不到(13,7) 旁边', lastTs: '', firstDayKey: '1-秋8' },
      { signature: 'till_area|杂物', tool: 'till_area', subject: '杂物', count: 11, lastClock: '第1年秋11日 10:00', lastDayKey: '1-秋11', todayCount: 1, lastSummary: '失败：先清理了区域里的杂物', lastTs: '', firstDayKey: '1-秋11' },
      { signature: 'open_shop|(4,18)', tool: 'open_shop', subject: '(4,18)', count: 8, lastClock: '第1年秋11日 09:00', lastDayKey: '1-秋11', todayCount: 2, lastSummary: '失败：SeedShop没开', lastTs: '', firstDayKey: '1-秋11' },
      { signature: 'interact|(114,17)', tool: 'interact', subject: '(114,17)', count: 6, lastClock: '第1年秋5日 10:00', lastDayKey: '1-秋5', todayCount: 1, lastSummary: '失败：走不到(114,17) 旁边', lastTs: '', firstDayKey: '1-秋4' },
      { signature: 'move_to|DialogueBox', tool: 'move_to', subject: 'DialogueBox', count: 6, lastClock: '第1年秋9日 12:00', lastDayKey: '1-秋9', todayCount: 1, lastSummary: '失败：移动被打断：有界面打开了', lastTs: '', firstDayKey: '1-秋3' },
      // 今天又踩了一次的低次数签名（总次数只有 2，按总次数永远进不了前 5）
      { signature: 'take_items|(69,16)', tool: 'take_items', subject: '(69,16)', count: 2, lastClock: '第1年秋11日 14:30', lastDayKey: '1-秋11', todayCount: 2, lastSummary: '失败：(69,16) 四周没有可以站的地方', lastTs: '', firstDayKey: '1-秋11' },
    ];
    const section = buildFailedActionLedgerSection({ records: history }, '1-秋11');
    // 今天的 take_items(69,16) 必须在，且写明「今天已 2 次」
    expect(section).toContain('take_items');
    expect(section).toContain('(69,16)');
    expect(section).toContain('今天已 2 次');
  });

  it('今天这一段按「今天次数」排，不按累计总数排（真机秋14：(13,7) 今天 2 次 vs (69,16) 今天 1 次）', () => {
    const records: FailedActionRecord[] = [
      // 累计更多、今天只 1 次
      { signature: 'take_items|(69,16)', tool: 'take_items', subject: '(69,16)', count: 15, lastClock: '第1年秋14日 15:20', lastDayKey: '1-秋14', todayCount: 1, lastSummary: '失败：(69,16) 四周没有可以站的地方', lastTs: '', firstDayKey: '1-秋11' },
      // 累计更少、今天 2 次
      { signature: 'interact|(13,7)', tool: 'interact', subject: '(13,7)', count: 11, lastClock: '第1年秋14日 15:20', lastDayKey: '1-秋14', todayCount: 2, lastSummary: '失败：走不到(13,7) 旁边', lastTs: '', firstDayKey: '1-秋8' },
    ];
    const section = buildFailedActionLedgerSection({ records }, '1-秋14');
    const posDoor = section.indexOf('(13,7)');
    const posChest = section.indexOf('(69,16)');
    expect(posDoor).toBeGreaterThan(-1);
    expect(posChest).toBeGreaterThan(-1);
    // 今天撞了 2 次的 (13,7) 必须排在今天只有 1 次的 (69,16) 之前
    expect(posDoor).toBeLessThan(posChest);
  });

  it('旧账本没有 todayCount 时排序退回累计总数（不炸、不丢条目）', () => {
    const records: FailedActionRecord[] = [
      { signature: 'take_items|(69,16)', tool: 'take_items', subject: '(69,16)', count: 5, lastClock: '第1年秋14日 09:00', lastDayKey: '1-秋14', lastSummary: '失败：(69,16) 四周没有可以站的地方', lastTs: '', firstDayKey: '1-秋11' },
      { signature: 'interact|(13,7)', tool: 'interact', subject: '(13,7)', count: 9, lastClock: '第1年秋14日 09:00', lastDayKey: '1-秋14', lastSummary: '失败：走不到(13,7) 旁边', lastTs: '', firstDayKey: '1-秋8' },
    ];
    const section = buildFailedActionLedgerSection({ records }, '1-秋14');
    expect(section.indexOf('(13,7)')).toBeLessThan(section.indexOf('(69,16)'));
  });

  it('累计到确认不可达次数时要摆出结论，而不只是「再试一次」的建议', () => {
    const records: FailedActionRecord[] = [
      { signature: 'take_items|(69,16)', tool: 'take_items', subject: '(69,16)', count: 15, lastClock: '第1年秋14日 12:50', lastDayKey: '1-秋14', todayCount: 1, lastSummary: '失败：(69,16) 四周没有可以站的地方', lastTs: '', firstDayKey: '1-秋11' },
    ];
    const section = buildFailedActionLedgerSection({ records }, '1-秋14');
    expect(section).toContain('不是「再试一次」能解决的');

    // 偶发两次不该被说成无解（阈值未到）
    const twice = [{ ...records[0]!, count: 2, todayCount: 2 }];
    expect(buildFailedActionLedgerSection({ records: twice }, '1-秋14')).not.toContain('不是「再试一次」能解决的');
  });

  it('晨间速查只抽「确认不可行」，一行一条、最多 4 条', () => {
    const records: FailedActionRecord[] = [
      { signature: 'take_items|(69,16)', tool: 'take_items', subject: '(69,16)', count: 15, lastClock: '第1年秋17日 06:20', lastDayKey: '1-秋17', todayCount: 1, lastSummary: '失败：(69,16) 四周没有可以站的地方', lastTs: '', firstDayKey: '1-秋11' },
      { signature: 'interact|(13,7)', tool: 'interact', subject: '(13,7)', count: 12, lastClock: '第1年秋15日 09:40', lastDayKey: '1-秋15', todayCount: 1, lastSummary: '失败：走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）', lastTs: '', firstDayKey: '1-秋8' },
      { signature: 'move_to|(13,9)', tool: 'move_to', subject: '(13,9)', count: 6, lastClock: '第1年秋15日 09:40', lastDayKey: '1-秋15', todayCount: 1, lastSummary: '失败：找不到通往(13,9)的路（要穿过玛妮的房门，得先和玛妮有 2 心好感才能进）', lastTs: '', firstDayKey: '1-秋15' },
      { signature: 'craft|Chest', tool: 'craft', subject: 'Chest', count: 9, lastClock: '第1年秋16日 22:00', lastDayKey: '1-秋16', todayCount: 1, lastSummary: '失败：材料不够，宝箱 需要：木材 x50；木材 还差 7', lastTs: '', firstDayKey: '1-秋14' },
      { signature: 'open_shop|(4,18)', tool: 'open_shop', subject: '(4,18)', count: 8, lastClock: '第1年秋11日 10:30', lastDayKey: '1-秋11', todayCount: 1, lastSummary: '失败：SeedShop没开：对着柜台 (4,18) 按了动作键，没弹出商店', lastTs: '', firstDayKey: '1-秋11' },
    ];
    const brief = buildUnreachableBrief({ records });
    // 三条物理不可逆的都该出现
    expect(brief).toContain('(69,16)');
    expect(brief).toContain('(13,7)');
    expect(brief).toContain('玛妮');
    // 材料不够/店主暂时离开柜台不是「确认不可行」，不该占位
    expect(brief).not.toContain('Chest');
    expect(brief).not.toContain('open_shop');
    // 每条一条 + 末尾一条总述（真机 2026-11-28 秋20：模型把「别再原样重试」理解成
    // 「换个相邻坐标还能试」，所以要显式说明换坐标也一样进不去）
    expect(brief.split('\n').length).toBe(4);
    expect(brief).toContain('换相邻坐标、换工具、换个说法都一样进不去');
  });

  it('没有确认不可行的条目时速查为空串', () => {
    const records: FailedActionRecord[] = [
      { signature: 'craft|Chest', tool: 'craft', subject: 'Chest', count: 9, lastClock: '第1年秋16日 22:00', lastDayKey: '1-秋16', todayCount: 1, lastSummary: '失败：材料不够，宝箱 需要：木材 x50', lastTs: '', firstDayKey: '1-秋14' },
    ];
    expect(buildUnreachableBrief({ records })).toBe('');
  });

  it('账本超上限时优先保留累计失败次数多的条目（秋20：take_items(69,16) 累计 41 次被当最旧挤掉）', () => {
    // 造 60 条「次数少、但插入更早」的记录 + 1 条「次数极高、插入更晚」的记录
    let ledger = createFailedActionLedger();
    for (let i = 0; i < FAILED_ACTION_LEDGER_LIMIT; i += 1) {
      ledger = recordFailedAction(ledger, {
        signature: `take_items|old${i}`, tool: 'take_items', subject: `(old${i})`, count: 1,
        lastClock: '第1年秋1日 06:00', lastDayKey: '1-秋1', todayCount: 1,
        lastSummary: `失败：(old${i}) 四周没有可以站的地方`, lastTs: `2026-11-01T00:00:${String(i).padStart(2, '0')}.000Z`,
        firstDayKey: '1-秋1',
      });
    }
    ledger = recordFailedAction(ledger, {
      signature: 'take_items|(69,16)', tool: 'take_items', subject: '(69,16)', count: 41,
      lastClock: '第1年秋20日 17:40', lastDayKey: '1-秋20', todayCount: 1,
      lastSummary: '失败：(69,16) 四周没有可以站的地方', lastTs: '2026-11-28T09:40:00.000Z',
      firstDayKey: '1-秋11',
    });
    expect(ledger.records.length).toBe(FAILED_ACTION_LEDGER_LIMIT);
    // 41 次那条必须还在；次数 1 的旧条目被淘汰
    expect(ledger.records.some((r) => r.signature === 'take_items|(69,16)')).toBe(true);
    expect(ledger.records.some((r) => r.signature === 'take_items|old0')).toBe(false);
    // 淘汰是按次数而非插入顺序：old1..old59 里只剩次数最高的那批
    expect(ledger.records.filter((r) => r.subject.startsWith('(old')).length).toBe(FAILED_ACTION_LEDGER_LIMIT - 1);
  });

  it('「要交任务的物品不能卖」按门槛合并（秋20：ship_items 被拆成 建筑/冒险家的/冬季采集 三条各 1 次）', () => {    const records: FailedActionRecord[] = [
      { signature: 'ship_items|建筑', tool: 'ship_items', subject: '建筑', count: 1, lastClock: '第1年秋20日 12:00', lastDayKey: '1-秋20', todayCount: 1, lastSummary: '失败：石头 是社区中心“建筑”要交的，卖了就交不了，先留着', lastTs: '', firstDayKey: '1-秋20' },
      { signature: 'ship_items|冒险家的', tool: 'ship_items', subject: '冒险家的', count: 1, lastClock: '第1年秋20日 12:00', lastDayKey: '1-秋20', todayCount: 1, lastSummary: '失败：史莱姆泥 是社区中心“冒险家的”要交的，卖了就交不了，先留着', lastTs: '', firstDayKey: '1-秋20' },
      { signature: 'ship_items|冬季采集', tool: 'ship_items', subject: '冬季采集', count: 1, lastClock: '第1年秋19日 13:20', lastDayKey: '1-秋19', todayCount: 1, lastSummary: '失败：水晶果 是社区中心“冬季采集”要交的，卖了就交不了，先留着', lastTs: '', firstDayKey: '1-秋19' },
    ];
    const section = buildFailedActionLedgerSection({ records }, '1-秋20');
    // 合并成一条、次数累加（3 次）
    expect(section).toContain('要交任务的物品');
    expect(section).toContain('已累计失败3次');
    // 单条原本都到不了阈值（≥2），合并后才有意义
    expect(section).not.toContain('ship_items 在「建筑」');
    // 可恢复门槛 → 不进「确认不可行」速查
    expect(buildUnreachableBrief({ records })).toBe('');
    // 提示要说清「交完才能卖」
    const first = records[0];
    expect(first).toBeDefined();
    expect(concreteHintForFailure(first?.lastSummary ?? '')).toContain('卖了交不了');
  });

  it('「走不到」按邻近坐标聚类（秋22：牧场门被拆成 (13,7)13 次 + (12,7)/(13,8)/(13,9) 各 1 次）', () => {
    const records: FailedActionRecord[] = [
      { signature: 'interact|(13,7)', tool: 'interact', subject: '(13,7)', count: 5, lastClock: '第1年秋22日 15:20', lastDayKey: '1-秋22', todayCount: 2, lastSummary: '失败：走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）', lastTs: '', firstDayKey: '1-秋12' },
      { signature: 'interact|(12,7)', tool: 'interact', subject: '(12,7)', count: 1, lastClock: '第1年秋22日 15:20', lastDayKey: '1-秋22', todayCount: 1, lastSummary: '失败：走不到(12,7) 旁边（路上的杂草石头清掉了也过不去）', lastTs: '', firstDayKey: '1-秋22' },
      { signature: 'move_to|(13,8)', tool: 'move_to', subject: '(13,8)', count: 1, lastClock: '第1年秋22日 15:20', lastDayKey: '1-秋22', todayCount: 1, lastSummary: '失败：走不到(13,8) 旁边（路上的杂草石头清掉了也过不去）', lastTs: '', firstDayKey: '1-秋22' },
    ];
    const brief = buildUnreachableBrief({ records });
    // 三个邻近坐标聚成一处，累计 7 次 → 过阈值 4，进速查
    expect(brief).toContain('一带');
    expect(brief).toContain('已失败 7 次');
    // 不应再出现分开的三条（只有聚合后的一条 + 末尾总述里提到一次）
    expect(brief.split('\n').filter((l) => l.startsWith('- interact 在')).length).toBe(1);
    // 距离远的不该被并进来（曼哈顿 > 3）
    const far = [
      ...records,
      { signature: 'interact|(30,30)', tool: 'interact', subject: '(30,30)', count: 6, lastClock: '第1年秋22日 15:20', lastDayKey: '1-秋22', todayCount: 1, lastSummary: '失败：走不到(30,30) 旁边（路上的杂草石头清掉了也过不去）', lastTs: '', firstDayKey: '1-秋22' },
    ];
    expect(buildUnreachableBrief({ records: far })).toContain('(30,30)');
  });

  it('邻近聚类的边界：坐标缺失/非法时不聚类，SUMMARY 取更强的那条而不是最新的', () => {
    // 「找不到通往」形态也要能取到坐标；坐标缺一个就退回原签名累计（不崩）
    const noCoord = [
      { signature: 'interact|走不到未知处', tool: 'interact', subject: '走不到未知处', count: 5, lastClock: 'x', lastDayKey: '1-秋22', todayCount: 1, lastSummary: '失败：走不到一个说不清的地方', lastTs: '', firstDayKey: '1-秋22' },
    ];
    expect(buildUnreachableBrief({ records: noCoord as FailedActionRecord[] })).toBe('');

    // 更强判据优先：先来「清掉了也过不去」（强），后来「被挡住了」（弱）→ 保留强的那条
    const stronger = [
      { signature: 'interact|(40,40)', tool: 'interact', subject: '(40,40)', count: 5, lastClock: '第1年秋22日 10:00', lastDayKey: '1-秋22', todayCount: 1, lastSummary: '失败：走不到(40,40) 旁边（路上的杂草石头清掉了也过不去）', lastTs: '2026-11-28T02:00:00.000Z', firstDayKey: '1-秋22' },
      { signature: 'move_to|(40,41)', tool: 'move_to', subject: '(40,41)', count: 1, lastClock: '第1年秋22日 15:00', lastDayKey: '1-秋22', todayCount: 1, lastSummary: '失败：找不到通往(40,41)的路（被挡住了）', lastTs: '2026-11-28T07:00:00.000Z', firstDayKey: '1-秋22' },
    ];
    const out = buildUnreachableBrief({ records: stronger as FailedActionRecord[] });
    // 聚成一簇、累计 6 次；summary 应保留「清掉了也过不去」这条强判据 → 才能进速查
    expect(out).toContain('已失败 6 次');
    expect(out).toContain('清掉了也过不去');
  });

  it('好感门被拆成多个坐标时按 npc 合并计数（秋17 玛妮卧室 6 条各 1-2 次）', () => {    const coords = ['(13,7)', '(14,8)', '(12,7)', '(13,9)', '(13,8)', '(11,8)'];
    const records: FailedActionRecord[] = coords.map((c, i) => ({
      signature: `move_to|${c}`, tool: 'move_to', subject: c, count: i < 2 ? 2 : 1,
      lastClock: '第1年秋15日 09:40', lastDayKey: '1-秋15', todayCount: 1,
      lastSummary: `失败：找不到通往${c}的路（要穿过玛妮的房门，得先和玛妮有 2 心好感才能进）`,
      lastTs: '', firstDayKey: '1-秋15',
    }));
    const brief = buildUnreachableBrief({ records });
    // 合并后 8 次 ≥ 4，必须出现在速查里，且只出现一行
    expect(brief).toContain('玛妮');
    expect(brief.split('\n').filter((l) => l.includes('玛妮')).length).toBe(1);
  });

  it('确认不可行条目之间不会因合并而误并（不同 npc 各自独立）', () => {
    const records: FailedActionRecord[] = [
      { signature: 'move_to|(1,1)', tool: 'move_to', subject: '(1,1)', count: 4, lastClock: 'x', lastDayKey: '1-秋15', todayCount: 1, lastSummary: '失败：要穿过房门，得先和玛妮有 2 心好感才能进', lastTs: '', firstDayKey: '1-秋15' },
      { signature: 'move_to|(2,2)', tool: 'move_to', subject: '(2,2)', count: 4, lastClock: 'x', lastDayKey: '1-秋15', todayCount: 1, lastSummary: '失败：要穿过房门，得先和艾利欧特有 2 心好感才能进', lastTs: '', firstDayKey: '1-秋15' },
    ];
    const brief = buildUnreachableBrief({ records });
    expect(brief).toContain('玛妮');
    expect(brief).toContain('艾利欧特');
  });

  it('不同签名互不干扰', () => {
    let ledger = createFailedActionLedger();
    ledger = recordFailedAction(ledger, rec('FAILED take_items: 失败：(69,16) 四周没有可以站的地方')!);
    ledger = recordFailedAction(ledger, rec('FAILED travel_to: 失败：玛妮的牧场（AnimalShop）还没开门')!);
    ledger = recordFailedAction(ledger, rec('FAILED travel_to: 失败：玛妮的牧场（AnimalShop）还没开门')!);
    expect(ledger.records).toHaveLength(2);
    const section = buildFailedActionLedgerSection(ledger, '1-秋5');
    expect(section).toContain('AnimalShop');
    expect(section).not.toContain('(69,16)');
  });

  it('提示段只陈述事实，不出现硬性措辞（AI-first 红线）', () => {
    let ledger = createFailedActionLedger();
    ledger = recordFailedAction(ledger, rec('FAILED take_items: 失败：(69,16) 四周没有可以站的地方')!);
    ledger = recordFailedAction(ledger, rec('FAILED take_items: 失败：(69,16) 四周没有可以站的地方')!);
    const section = buildFailedActionLedgerSection(ledger, '1-秋5');
    expect(section).not.toMatch(/必须|只能|立刻前往|禁止/);
    // 但要给出「换个做法」的具体可选项，否则模型只是知道失败过、不知道该怎么做
    expect(section).toContain('相邻');
    expect(section).toContain('list_chests');
  });

  it('失败原因无坐标无引号时按首句归并', () => {
    expect(extractFailureSubject('sleep', '失败：太累了站不稳')).toBe('太累了站不稳');
    expect(extractFailureSubject('eat', '失败：没有可以吃的东西')).toBe('没有可以吃的东西');
  });

  it('按回执真实措辞给出一条对得上号的方向（不新增玩法规则）', () => {
    expect(concreteHintForFailure('失败：(69,16) 四周没有可以站的地方')).toContain('move_to');
    // 真机 2026-11-28 秋14：夜间自我复盘把「四周没有可站的地方」写成「应先靠近或换站」，
    // 而该箱四周被其它箱子围死，换站无从下手——提示必须给出「取不到」的出口。
    expect(concreteHintForFailure('失败：(69,16) 四周没有可以站的地方')).toContain('取不到');
    expect(concreteHintForFailure('失败：走不到(13,7) 旁边')).toContain('可站坐标');
    // 真机 2026-11-28 秋9→秋14：清过障仍走不到 = 确认不可达，不能再鼓励「换一侧接近」
    expect(concreteHintForFailure('失败：走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）')).toContain('放弃');
    expect(concreteHintForFailure('失败：走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）')).not.toContain('换另一侧');
    expect(concreteHintForFailure('失败：要穿过玛妮的房门，得先和玛妮有 2 心好感才能进')).toContain('改日');
    // 真机 2026-11-28：(69,15) 累计 41 次、冬1/冬2 的 (3,14)——回执已经写了正确答案
    expect(concreteHintForFailure('失败：(3,14) 没有可以交互的东西。附近 3 格内能交互的：克林特(3,13)')).toContain('照着括号里的坐标');
    expect(concreteHintForFailure('失败：(69,15) 没有可以交互的东西。附近 3 格内能交互的：宝箱(69,14)、宝箱(69,16)')).toContain('别对原坐标再 interact');
    // 真机 2026-11-28 秋26–秋27：(69,15) 熔炉累计失败 38 次，几乎全是这条「设备是空的…带上 item」
    expect(concreteHintForFailure('失败：(69,15) 的熔炉是空的：要放材料就用 interact 带上 item（比如熔炉放 5 个矿石，背包里还要有煤炭）')).toContain('必须带 item');
    // 「需要 1 块煤炭」是缺料，不该被这条抢走
    expect(concreteHintForFailure('失败：铁矿石 没有放进 (69,15) 的熔炉：游戏提示：需要 1 块煤炭')).not.toContain('必须带 item');
    expect(concreteHintForFailure('失败：玛妮的牧场（AnimalShop）还没开门（营业 09:00-18:00）')).toContain('营业时间');
    expect(concreteHintForFailure('失败：哪个箱子里都没有“花椰菜”')).toContain('list_chests');
    expect(concreteHintForFailure('失败：(68,18) 是宝箱')).toContain('take_items');
    expect(concreteHintForFailure('失败：没有打开商店，先用 open_shop')).toContain('open_shop');
    // 真机 2026-11-28 秋11：店主离开柜台走动时 open_shop 必然失败，给的是「他不在柜台」这条事实
    expect(concreteHintForFailure('失败：SeedShop没开：对着柜台 (4,18) 按了动作键，没弹出商店（店主不在柜台或者不在营业时间）'))
      .toContain('不在柜台');
    // 认不出的原因不硬编建议
    expect(concreteHintForFailure('失败：某种未见过的新原因')).toBe('');
  });

  it('提示段把方向挂在对应条目后面', () => {
    let ledger = createFailedActionLedger();
    ledger = recordFailedAction(ledger, rec('FAILED take_items: 失败：(69,16) 四周没有可以站的地方')!);
    ledger = recordFailedAction(ledger, rec('FAILED take_items: 失败：(69,16) 四周没有可以站的地方')!);
    const section = buildFailedActionLedgerSection(ledger, '1-秋7');
    expect(section).toMatch(/\(69,16\)[\s\S]*四周没有可以站的地方 → .*move_to/);
  });

  it('账本超过上限时只保留最近若干条', () => {
    let ledger = createFailedActionLedger();
    for (let i = 0; i < FAILED_ACTION_LEDGER_LIMIT + 5; i += 1) {
      ledger = recordFailedAction(ledger, rec(`FAILED tool${i}: 失败：原因${i}`)!);
    }
    expect(ledger.records.length).toBe(FAILED_ACTION_LEDGER_LIMIT);
    expect(ledger.records[ledger.records.length - 1]?.subject).toContain('原因');
  });

  it('落盘格式可往返，损坏文件安全退回空账本', () => {
    let ledger = createFailedActionLedger();
    ledger = recordFailedAction(ledger, rec('FAILED take_items: 失败：(69,16) 四周没有可以站的地方')!);
    ledger = recordFailedAction(ledger, rec('FAILED take_items: 失败：(69,16) 四周没有可以站的地方')!);
    const file = serializeFailedActionLedger(ledger);
    expect(file.version).toBe(1);
    const restored = parseFailedActionLedgerFile(file);
    expect(restored.records).toHaveLength(1);
    expect(restored.records[0]?.count).toBe(2);
    expect(buildFailedActionLedgerSection(restored, '1-秋5')).toContain('(69,16)');

    expect(parseFailedActionLedgerFile(null).records).toEqual([]);
    expect(parseFailedActionLedgerFile({ version: 1, records: 'not-an-array' }).records).toEqual([]);
    expect(parseFailedActionLedgerFile({ version: 1, records: [null, { count: 1 }, { signature: 's', tool: 't', count: 0 }] }).records).toEqual([]);
    const partial = parseFailedActionLedgerFile({ version: 1, records: [{ signature: 'a|t', tool: 'a', count: 3 }] });
    expect(partial.records[0]?.subject).toBe('');
    expect(partial.records[0]?.firstDayKey).toBe('未知');
  });

  it('失败动作账本接线：只记 FAILED，成功回执不建条目', () => {
    const entries: FailedActionRecord[] = [];
    const host: FailedActionLedgerHost = {
      failedActionLedgerSnapshot: () => ({ records: entries }),
      recordFailedActionLedgerEntry: (entry) => { entries.push(entry); },
    };
    const ok = observeFailedAction(host, { tool: 'take_items', status: 'COMPLETED', summary: '成功：取出木材x10', clock: '第1年秋5日 06:00', dayKey: '1-秋5', ts: '2026-11-28T07:00:00.000Z' });
    expect(ok).toBeNull();
    expect(entries).toHaveLength(0);

    const bad = observeFailedAction(host, { tool: 'take_items', status: 'FAILED', summary: '失败：(69,16) 四周没有可以站的地方', clock: '第1年秋5日 06:00', dayKey: '1-秋5', ts: '2026-11-28T07:00:00.000Z' });
    expect(bad).not.toBeNull();
    expect(entries).toHaveLength(1);
    expect(failedActionLedgerPromptText(host, '1-秋5')).toBe('');

    // 失败回执正文为空时不建条目（parse 阶段直接拒绝）
    const empty = observeFailedAction(host, { tool: 'take_items', status: 'FAILED', summary: '', clock: '第1年秋5日 06:00', dayKey: '1-秋5', ts: '2026-11-28T07:00:00.000Z' });
    expect(empty).toBeNull();
    expect(entries).toHaveLength(1);
  });
});
