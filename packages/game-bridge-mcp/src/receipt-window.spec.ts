import { describe, expect, it } from 'vitest';
import {
  RECENT_FAILURE_WINDOW,
  RECENT_RECEIPT_WINDOW,
  buildReceiptWindow,
  isUnsuccessfulReceipt,
} from './receipt-window';

describe('isUnsuccessfulReceipt', () => {
  it('四种非成功状态都算', () => {
    expect(isUnsuccessfulReceipt('FAILED give_gift: 失败：背包里没有可以送人的“花椰菜”')).toBe(true);
    expect(isUnsuccessfulReceipt('UNCERTAIN explore_mine: 不确定')).toBe(true);
    expect(isUnsuccessfulReceipt('TIMEOUT travel_to: 超时')).toBe(true);
    expect(isUnsuccessfulReceipt('ERROR interact: 出错')).toBe(true);
  });

  it('成功回执不算', () => {
    expect(isUnsuccessfulReceipt('COMPLETED travel_to: 成功：已到达 Farm')).toBe(false);
    expect(isUnsuccessfulReceipt('COMPLETED sleep: 成功：睡醒了')).toBe(false);
    // 不因正文里出现「失败」二字就误判
    expect(isUnsuccessfulReceipt('COMPLETED quest_board: 成功：接受了委托，失败会掉好感')).toBe(false);
  });
});

describe('buildReceiptWindow', () => {
  it('空历史 → 空窗口', () => {
    expect(buildReceiptWindow([])).toEqual([]);
  });

  it('全是成功回执时，行为与旧的「取最近 N 条」完全一致', () => {
    const all = Array.from({ length: 20 }, (_, i) => `COMPLETED travel_to: 成功#${i}`);
    const w = buildReceiptWindow(all);
    expect(w).toHaveLength(RECENT_RECEIPT_WINDOW);
    expect(w[0]).toBe('COMPLETED travel_to: 成功#12');
    expect(w[w.length - 1]).toBe('COMPLETED travel_to: 成功#19');
  });

  it('真机现场（春11 06:30）：跨 sleep 后，春10 的 give_gift 失败仍在窗口里', () => {
    // 严格复刻 autodrive-host 实际喂进来的顺序（最新在最后）
    const all = [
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
      'FAILED interact: 失败：克林特 现在在 Blacksmith，走过去失败：铁匠还没开门',
      'FAILED fish: 失败：背包里没有鱼竿',
      'COMPLETED move_to: 成功：目标格不可站立，已走到最近的 (42,57)',
    ];
    const w = buildReceiptWindow(all);
    // 最近 8 条都在
    expect(w[w.length - 1]).toBe('COMPLETED move_to: 成功：目标格不可站立，已走到最近的 (42,57)');
    // 关键的春10 花椰菜失败**没有**被挤出
    expect(w.some((l) => l.includes('花椰菜'))).toBe(true);
    // 失败条数不超过上限，成功回执不被无限制保留
    expect(w.filter((l) => isUnsuccessfulReceipt(l)).length).toBeLessThanOrEqual(RECENT_FAILURE_WINDOW);
    // 顺序保持时间正序
    const idx = w.findIndex((l) => l.includes('花椰菜'));
    const lastIdx = w.length - 1;
    expect(idx).toBeLessThan(lastIdx);
  });

  it('保留的失败回执按原顺序穿插，不会整体沉到最前', () => {
    const all = [
      'FAILED give_gift: 失败：背包里没有 A',
      'COMPLETED travel_to: 成功#1',
      'COMPLETED travel_to: 成功#2',
      'COMPLETED travel_to: 成功#3',
      'COMPLETED travel_to: 成功#4',
      'COMPLETED travel_to: 成功#5',
      'COMPLETED travel_to: 成功#6',
      'COMPLETED travel_to: 成功#7',
      'COMPLETED travel_to: 成功#8',
      'FAILED fish: 失败：没有鱼竿',
    ];
    const w = buildReceiptWindow(all);
    expect(w[0]).toBe('FAILED give_gift: 失败：背包里没有 A');
    expect(w[w.length - 1]).toBe('FAILED fish: 失败：没有鱼竿');
    // 中间仍是连续的最近成功回执
    expect(w.slice(1, -1).every((l) => l.startsWith('COMPLETED travel_to: 成功'))).toBe(true);
  });

  it('失败回执超过上限时，只留最近的几条（旧失败会被自然淘汰）', () => {
    const all = Array.from({ length: 12 }, (_, i) => `FAILED give_gift: 失败：第 ${i} 次`);
    const w = buildReceiptWindow(all, 2, 3);
    const failures = w.filter((l) => isUnsuccessfulReceipt(l));
    expect(failures).toHaveLength(3);
    // 留的是最新三次
    expect(failures[failures.length - 1]).toContain('第 11 次');
    expect(failures[0]).toContain('第 9 次');
  });

  it('limit 为 0 时退化为空窗口（防御式调用）', () => {
    expect(buildReceiptWindow(['FAILED a: x'], 0, 0)).toEqual([]);
  });
});
