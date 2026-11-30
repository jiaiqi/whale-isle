import { describe, expect, it } from 'vitest';
import { checkActionPreconditions, parseBackpackItems, STAMINA_GUARD_RATIO } from './action-preconditions';

const STATE = `## 基本状态
时间：第1年春16日 07:30（Tue），天气：晴，明天天气：晴
金钱：640g  体力：98/270  生命：100/100
## 当前界面
无（可以自由行动）
## 位置
地点：Farm（泡泡湾农场），室外
## 背包
0: 斧头（手持）
1: 锄头
2: 喷壶（水 40/40）
3: 十字镐
4: 镰刀
5: 防风草种子 x15
6: 竹鱼竿（手持）
7: 花椰菜 x3
背包空位：5 个（共 12 格）`;

const NO_BAG = '## 基本状态\n体力：98/270\n## 位置\n地点：Farm';

function check(tool: string, args: Record<string, unknown>, overrides: Partial<Parameters<typeof checkActionPreconditions>[0]> = {}) {
  return checkActionPreconditions({ tool, args, stamina: 98, staminaMax: 270, stateRaw: STATE, ...overrides });
}

describe('parseBackpackItems', () => {
  it('去掉序号、手持标记、数量与括号后得到物品名', () => {
    const items = parseBackpackItems(STATE);
    expect(items).toEqual(['斧头', '锄头', '喷壶', '十字镐', '镰刀', '防风草种子', '竹鱼竿', '花椰菜']);
  });

  it('没有背包段返回 null（未知 ≠ 没有）', () => {
    expect(parseBackpackItems(NO_BAG)).toBeNull();
  });

  it('只有空位行也返回 null', () => {
    expect(parseBackpackItems('## 背包\n背包空位：5 个（共 12 格）')).toBeNull();
  });
});

describe('体力安全护栏', () => {
  it('低体力拒绝 clear_area / explore_mine', () => {
    for (const tool of ['clear_area', 'explore_mine']) {
      const r = check(tool, {}, { stamina: 40, staminaMax: 270 });
      expect(r.ok).toBe(false);
      expect(r.reason).toContain('体力只剩 40/270');
    }
  });

  it('低体力拒绝耗体力的 hoe/axe/pickaxe，但允许浇水', () => {
    expect(check('use_tool', { tool: 'hoe' }, { stamina: 40 }).ok).toBe(false);
    expect(check('use_tool', { tool: 'axe' }, { stamina: 40 }).ok).toBe(false);
    expect(check('use_tool', { tool: 'pickaxe' }, { stamina: 40 }).ok).toBe(false);
    expect(check('use_tool', { tool: 'wateringcan' }, { stamina: 40 }).ok).toBe(true);
  });

  it('低体力低生命拒绝 fight；体力刚好高于阈值放行', () => {
    expect(check('fight', {}, { stamina: 30, staminaMax: 270 }).ok).toBe(false);
    const justAbove = Math.ceil(270 * STAMINA_GUARD_RATIO) + 1;
    expect(check('clear_area', {}, { stamina: justAbove, staminaMax: 270 }).ok).toBe(true);
  });
});

describe('工具/物品前置', () => {
  it('没有鱼竿拒绝 fish；有竹鱼竿放行', () => {
    const noRod = STATE.replace('6: 竹鱼竿（手持）\n', '');
    expect(check('fish', {}, { stateRaw: noRod }).ok).toBe(false);
    expect(check('fish', {}).ok).toBe(true);
  });

  it('没有喷壶/水壶拒绝 water_crops；有水壶放行', () => {
    const noCan = STATE.replace('2: 喷壶（水 40/40）\n', '');
    expect(check('water_crops', {}, { stateRaw: noCan }).ok).toBe(false);
    const wateringCan = STATE.replace('2: 喷壶（水 40/40）', '2: 水壶（水 40/40）');
    expect(check('water_crops', {}, { stateRaw: wateringCan }).ok).toBe(true);
  });

  it('use_tool 工具不在背包时拒绝', () => {
    const noAxe = STATE.replace('0: 斧头（手持）\n', '');
    expect(check('use_tool', { tool: 'axe' }, { stateRaw: noAxe }).ok).toBe(false);
    expect(check('use_tool', { tool: 'axe' }).ok).toBe(true);
  });

  it('give_gift 物品不在背包时拒绝，在背包时放行', () => {
    expect(check('give_gift', { npc: '乔迪', item: '土豆' }).ok).toBe(false);
    expect(check('give_gift', { npc: '乔迪', item: '花椰菜' }).ok).toBe(true);
  });

  it('背包段缺失时不误拦物品类动作', () => {
    expect(check('fish', {}, { stateRaw: NO_BAG }).ok).toBe(true);
    expect(check('give_gift', { item: '土豆' }, { stateRaw: NO_BAG }).ok).toBe(true);
  });
});
