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
const STATE_NO_CHEST = `${STATE}\n## 箱子\n还没有放过箱子。`;
const STATE_WITH_CHEST = `${STATE}\n## 箱子\n1. 农场 (60,15)：木材x10。`;
const STATE_WITH_FOOD = STATE.replace('7: 花椰菜 x3', '7: 花椰菜 x3\n8: 野山葵 [可食用 +25体力]');
const STATE_WITH_QUALITY = STATE.replace(
  '7: 花椰菜 x3',
  '7: 花椰菜 x3\n9: 太阳鱼 金星 [可食用 +23体力]【留着：社区中心“河鱼”要交】',
);
const STATE_SHOP = STATE.replace('无（可以自由行动）', '商店界面（Shop）');
const STATE_FISH_QTY = STATE.replace(
  '7: 花椰菜 x3',
  '7: 花椰菜 x3\n10: 沙丁鱼 x3【留着：社区中心“河鱼”要交】 [可食用 +30体力]',
);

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

  it('体力 0 时拦截所有耗体动作，但走路/对话/买卖/吃仍可做', () => {
    for (const tool of ['fish', 'water_crops', 'use_tool', 'clear_area', 'explore_mine', 'fight']) {
      const r = check(tool, {}, { stamina: 0, staminaMax: 270 });
      expect(r.ok, tool).toBe(false);
      expect(r.reason, tool).toContain('体力已经 0/270');
    }
    expect(check('travel_to', { location: 'FarmHouse' }, { stamina: 0, staminaMax: 270 }).ok).toBe(true);
    expect(check('eat', { item: '野山葵' }, { stamina: 0, staminaMax: 270, stateRaw: STATE_WITH_FOOD }).ok).toBe(true);
    expect(check('buy', { item: '面包' }, { stamina: 0, staminaMax: 270, stateRaw: STATE_SHOP }).ok).toBe(true);
  });

  it('体力 ≤10% 拦截钓鱼，>10% 放行', () => {
    expect(check('fish', {}, { stamina: 20, staminaMax: 270 }).ok).toBe(false);
    expect(check('fish', {}, { stamina: 40, staminaMax: 270 }).ok).toBe(true);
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

  it('没有箱子时拒绝 tidy_backpack/list_chests；有箱子放行', () => {
    expect(check('tidy_backpack', {}, { stateRaw: STATE_NO_CHEST }).ok).toBe(false);
    expect(check('list_chests', {}, { stateRaw: STATE_NO_CHEST }).ok).toBe(false);
    const no = check('tidy_backpack', {}, { stateRaw: STATE_NO_CHEST });
    expect(no.reason).toContain('craft Chest');
    expect(check('tidy_backpack', {}, { stateRaw: STATE_WITH_CHEST }).ok).toBe(true);
    expect(check('list_chests', {}, { stateRaw: STATE_WITH_CHEST }).ok).toBe(true);
  });

  it('eat 物品不在背包时拒绝，并列出背包现有可食用', () => {
    expect(check('eat', { item: '野山葵' }, { stateRaw: STATE_WITH_FOOD }).ok).toBe(true);
    const r = check('eat', { item: '虫肉' }, { stateRaw: STATE_WITH_FOOD });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('背包里现有可食用');
    expect(r.reason).toContain('野山葵');
  });

  it('带数量与【留着】注释的可食用物品仍能精确匹配', () => {
    expect(parseBackpackItems(STATE_FISH_QTY)).toContain('沙丁鱼');
    expect(check('eat', { item: '沙丁鱼' }, { stateRaw: STATE_FISH_QTY }).ok).toBe(true);
    expect(check('give_gift', { npc: '乔迪', item: '沙丁鱼' }, { stateRaw: STATE_FISH_QTY }).ok).toBe(true);
  });

  it('give_gift 拒绝时给出可行动选项，而不是只报“没有”', () => {
    const r = check('give_gift', { npc: '乔迪', item: '鲤鱼' });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('背包里现有可送');
    expect(r.reason).toContain('花椰菜');
    expect(r.reason).toContain('任务需求');
  });

  it('buy 在自由行动界面直接拒绝；商店界面放行', () => {
    expect(check('buy', { item: '面包' }).ok).toBe(false);
    expect(check('buy', { item: '面包' }).reason).toContain('open_shop');
    const shop = STATE.replace('无（可以自由行动）', '商店界面（Shop）');
    expect(check('buy', { item: '面包' }, { stateRaw: shop }).ok).toBe(true);
  });

  it('ship_items 拒绝工具/武器/任务物品，普通物品放行', () => {
    expect(check('ship_items', { item: '生锈的剑' }).ok).toBe(false);
    expect(check('ship_items', { item: '生锈的剑' }).reason).toContain('不能出货');
    expect(check('ship_items', { items: ['木材', '石头'] }).ok).toBe(true);
  });

  it('open_shop 在确定关门时段拒绝，营业时段放行', () => {
    expect(check('open_shop', {}, { location: 'Blacksmith', clock: '第1年春7日 18:50' }).ok).toBe(false);
    expect(check('open_shop', {}, { location: 'Blacksmith', clock: '第1年春7日 10:00' }).ok).toBe(true);
    expect(check('open_shop', {}, { location: 'Saloon', clock: '第1年春7日 18:50' }).ok).toBe(true);
    expect(check('open_shop', {}, { location: 'UnknownShop', clock: '第1年春7日 23:00' }).ok).toBe(true);
  });

  it('背包物品名会剥掉 [可食用] 注释', () => {
    expect(parseBackpackItems(STATE_WITH_FOOD)).toContain('野山葵');
  });

  it('品质前缀（金星/银星/铱星）不影响 eat/give_gift 匹配', () => {
    expect(parseBackpackItems(STATE_WITH_QUALITY)).toContain('太阳鱼');
    expect(check('eat', { item: '太阳鱼' }, { stateRaw: STATE_WITH_QUALITY }).ok).toBe(true);
    expect(check('give_gift', { npc: '乔迪', item: '太阳鱼' }, { stateRaw: STATE_WITH_QUALITY }).ok).toBe(true);
  });
});
