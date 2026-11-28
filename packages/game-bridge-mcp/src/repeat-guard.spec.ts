import { describe, expect, it } from 'vitest';
import { actionSignature, judgeRepeat, REPEAT_GUARD_EXEMPT, stableArgsKey, stateDigest } from './repeat-guard';

const base = {
  gameClock: '第1年秋13日 07:00',
  money: 1589,
  stamina: 270,
  location: 'Farm',
  freeSlots: 6,
  menu: '无（可以自由行动）',
};

describe('repeat-guard（重复执行防护）', () => {
  it('参数签名与键序无关，undefined 键被忽略', () => {
    expect(stableArgsKey({ x: 69, y: 16 })).toBe(stableArgsKey({ y: 16, x: 69 }));
    expect(stableArgsKey({ x: 69, y: undefined })).toBe(stableArgsKey({ x: 69 }));
    // 无参数调用的两种写法必须等价（undefined 与 {}），否则同一动作会被判成两个签名
    expect(stableArgsKey(undefined)).toBe('{}');
    expect(stableArgsKey({})).toBe('{}');
    expect(stableArgsKey({ a: null, b: 1 })).toBe(stableArgsKey({ b: 1 }));
    expect(actionSignature('take_items', { x: 69, y: 16 })).toBe(actionSignature('take_items', { y: 16, x: 69 }));
    expect(actionSignature('take_items', { x: 69, y: 16 })).not.toBe(actionSignature('take_items', { x: 70, y: 16 }));
  });

  it('只改数量不算新尝试：take_items count 5→10 仍是同一签名（冬6 17:50）', () => {
    // 真机：take_items(68,18,铜矿石,count=5) 失败 → 同参数被拦 → 改 count=10 又试一次，
    // 回执还是「箱子里没有符合的东西」。箱里有没有跟要几个无关。
    expect(actionSignature('take_items', { x: 68, y: 18, items: '铜矿石', count: 5 }))
      .toBe(actionSignature('take_items', { x: 68, y: 18, items: '铜矿石', count: 10 }));
    // 换物品、换箱子仍算不同（那是真的换了目标）
    expect(actionSignature('take_items', { x: 68, y: 18, items: '铜矿石' }))
      .not.toBe(actionSignature('take_items', { x: 68, y: 18, items: '铁矿石' }));
    expect(actionSignature('take_items', { x: 68, y: 18, items: '铜矿石' }))
      .not.toBe(actionSignature('take_items', { x: 69, y: 16, items: '铜矿石' }));
    // explore_mine 的 levels 同理：换层数不改变「这层有没有矿」
    expect(actionSignature('explore_mine', { levels: 4, start_level: 60 }))
      .toBe(actionSignature('explore_mine', { levels: 8, start_level: 60 }));
    expect(actionSignature('explore_mine', { levels: 4, start_level: 60 }))
      .not.toBe(actionSignature('explore_mine', { levels: 4, start_level: 55 }));
  });

  it('状态摘要包含会决定成败的客观量', () => {
    expect(stateDigest(base)).toContain('第1年秋13日 07:00');
    expect(stateDigest(base)).toContain('f6');
    expect(stateDigest(base)).not.toBe(stateDigest({ ...base, freeSlots: 5 }));
    expect(stateDigest(base)).not.toBe(stateDigest({ ...base, gameClock: '第1年秋13日 07:10' }));
  });

  it('同参数 + 同状态 → 判定重复并给出事实陈述（不指定该做什么）', () => {
    const memo = { signature: actionSignature('take_items', { x: 69, y: 16 }), digest: stateDigest(base), summary: '失败：(69,16) 四周没有可以站的地方' };
    const d = judgeRepeat(memo, 'take_items', { x: 69, y: 16 }, stateDigest(base), 0);
    expect(d.skip).toBe(true);
    expect(d.reason).toContain('状态一点没变');
    expect(d.reason).toContain('四周没有可以站的地方');
    expect(d.reason).not.toContain('你应该');
  });

  it('状态变了就必须放行（时钟/背包空位/界面任一变化）', () => {
    const memo = { signature: actionSignature('take_items', { x: 69, y: 16 }), digest: stateDigest(base), summary: 'x' };
    expect(judgeRepeat(memo, 'take_items', { x: 69, y: 16 }, stateDigest({ ...base, freeSlots: 5 }), 0).skip).toBe(false);
    expect(judgeRepeat(memo, 'take_items', { x: 69, y: 16 }, stateDigest({ ...base, menu: '商店界面（SeedShop）' }), 0).skip).toBe(false);
  });

  it('参数不同或没有失败记录时不拦', () => {
    const memo = { signature: actionSignature('take_items', { x: 69, y: 16 }), digest: stateDigest(base), summary: 'x' };
    expect(judgeRepeat(memo, 'take_items', { x: 70, y: 16 }, stateDigest(base), 0).skip).toBe(false);
    expect(judgeRepeat(null, 'take_items', { x: 69, y: 16 }, stateDigest(base), 0).skip).toBe(false);
    expect(judgeRepeat(memo, 'interact', { x: 69, y: 16 }, stateDigest(base), 0).skip).toBe(false);
  });

  it('生存类工具永不拦截（放开名单逐个验证）', () => {
    for (const tool of REPEAT_GUARD_EXEMPT) {
      const memo = { signature: actionSignature(tool, {}), digest: stateDigest(base), summary: 'x' };
      expect(judgeRepeat(memo, tool, {}, stateDigest(base), 2).skip).toBe(false);
    }
  });
});
