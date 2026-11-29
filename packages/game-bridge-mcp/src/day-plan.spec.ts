import { describe, expect, it } from 'vitest';
import { DayPlanStore, parsePlanUpdate } from './day-plan.js';

const dawn = '第1年夏24日 06:00';
const later = '第1年夏24日 10:00';
const noon = '第1年夏24日 12:00';

function morning(): DayPlanStore {
  const store = new DayPlanStore();
  store.setMorningPlan('夏24', [
    { goal: '整理背包', why: '出门准备', status: 'in_progress' },
    { goal: '给威利送礼', why: '生日', status: 'pending' },
    { goal: '钓鱼', why: '补充收入', status: 'pending' },
  ], undefined, dawn);
  return store;
}

describe('计划事实校验（第 29 笔：计划自己编造「3 个在背包」）', () => {
  const STATE = `时间：第2年春14日 06:00
金钱：148g  体力：270/270  生命：130/130
## 位置
地点：Farm
## 背包（序号: 物品）
1: 石头 x50
2: 蒲公英
3: 韭葱
4: 史莱姆泥 x7
5: 白藻
6: 螃蟹
背包空位：6 个（共 24 格）`;

  it('喂回模型时给假前提加标注，但不改目标、不改顺序', () => {
    const store = new DayPlanStore();
    store.setMorningPlan('春14', [
      { goal: '给鲟鱼塘浇水并清背包腾格', why: '', status: 'pending' },
      { goal: '把花椰菜交给乔迪（3个在背包，直接give_gift）', why: '', status: 'pending' },
      { goal: '下午带紫水晶去矿洞冲深层', why: '', status: 'pending' },
    ], '晴', '第2年春14日 06:00');
    const text = store.formatForPrompt(STATE);
    // 原目标仍然在（只是末尾多了标注）
    expect(text).toContain('把花椰菜交给乔迪（3个在背包，直接give_gift）');
    // 标注出现了
    expect(text).toContain('⚠️ 背包里现在没有「花椰菜」');
    // 其它两条一个字没动
    expect(text).toContain('给鲟鱼塘浇水并清背包腾格');
    expect(text).not.toContain('给鲟鱼塘浇水并清背包腾格　⚠️');
    // 顺序不变：花椰菜那条仍在第 2 行（ref=1）
    expect(text.indexOf('[ref=1]')).toBeGreaterThan(text.indexOf('[ref=0]'));
    expect(text.indexOf('[ref=2]')).toBeGreaterThan(text.indexOf('[ref=1]'));
  });

  it('不传 stateRaw 时行为与旧版完全一致（向后兼容）', () => {
    const store = new DayPlanStore();
    store.setMorningPlan('春14', [{ goal: '把花椰菜交给乔迪', why: '', status: 'pending' }], '晴', '第2年春14日 06:00');
    const text = store.formatForPrompt();
    expect(text).toContain('把花椰菜交给乔迪');
    expect(text).not.toContain('⚠️ 背包里现在没有');
  });

  it('背包里真的有 → 不标注（不能把真话判成错话）', () => {
    const store = new DayPlanStore();
    store.setMorningPlan('春14', [{ goal: '把花椰菜交给乔迪', why: '', status: 'pending' }], '晴', '第2年春14日 06:00');
    const hasIt = STATE.replace('1: 石头 x50', '1: 花椰菜 x3');
    expect(store.formatForPrompt(hasIt)).not.toContain('⚠️ 背包里现在没有');
  });
});

describe('每日计划引用与时间线回归', () => {
  it('模型显示的 ref 能准确更新首项和末项', () => {
    const store = morning();
    const refs = [...store.formatForPrompt().matchAll(/\[ref=(\d+)\]/g)].map((m) => Number(m[1]));
    expect(refs).toEqual([0, 1, 2]);
    const updated = store.applyUpdate('夏24', { done: [refs[0]!], inProgress: [refs[2]!] }, later);
    expect(updated?.items.map((item) => item.status)).toEqual(['done', 'pending', 'in_progress']);
    expect(store.applyUpdate('夏24', { remove: [refs[2]!] }, noon)?.items.map((item) => item.goal)).toEqual(['整理背包', '给威利送礼']);
  });

  it.each(['array', 'object'])('重排保留旧时间与完成态：%s 输入', (mode) => {
    const store = morning();
    store.applyUpdate('夏24', { done: [0] }, later);
    const items = [
      { goal: '给威利送礼', status: 'done' },
      { goal: '整理背包', why: '已经整理好' },
      { goal: '钓鱼' },
      { goal: '回家睡觉' },
    ];
    const update = parsePlanUpdate(mode === 'array' ? items : { replace: items, why: '礼物已送达，调整后续安排' });
    const result = store.applyUpdate('夏24', update!, noon)!;
    expect(result.items[0]).toMatchObject({ goal: '给威利送礼', addedAt: dawn, completedAt: noon, status: 'done' });
    expect(result.items[1]).toMatchObject({ goal: '整理背包', addedAt: dawn, completedAt: later, status: 'done' });
    expect(result.items[2]).toMatchObject({ goal: '钓鱼', addedAt: dawn, status: 'pending' });
    expect(result.items[3]?.addedAt).toBe(noon);
    expect(result.history?.at(-1)?.summary).toContain('完成「给威利送礼」');
  });

  it('重复新增不降级进行态，推进请求不重开已完成项', () => {
    const store = morning();
    const first = store.applyUpdate('夏24', parsePlanUpdate({ add: [{ goal: '整理背包！', why: '补充说明' }] })!, later);
    expect(first?.items[0]?.status).toBe('in_progress');
    store.applyUpdate('夏24', { done: [0] }, later);
    const second = store.applyUpdate('夏24', { inProgress: [0] }, noon);
    expect(second?.items[0]).toMatchObject({ status: 'done', completedAt: later });
  });

  it('移除最后目标后发布空列表并保留原因和时间', () => {
    const store = new DayPlanStore();
    store.setMorningPlan('夏24', [{ goal: '去找矮人', why: '送礼', status: 'pending' }], undefined, dawn);
    const result = store.applyUpdate('夏24', { remove: [0], why: '道路无法通过，今天取消' }, later);
    expect(result?.items).toEqual([]);
    expect(store.snapshot()?.items).toEqual([]);
    expect(result?.history?.at(-1)).toMatchObject({ atClock: later, why: '道路无法通过，今天取消' });
    expect(result?.history?.at(-1)?.summary).toContain('移除「去找矮人」');
  });

  it('同一时刻只保留一件「进行中」：晨间按顺序留第一件，update 留本轮点名的那件', () => {
    const store = new DayPlanStore();
    store.setMorningPlan('秋9', [
      { goal: '回农场翻箱取木材', why: '', status: 'pending' },
      { goal: '去种子店买土豆', why: '', status: 'in_progress' },
      { goal: '进种子店找乔迪搭话', why: '', status: 'in_progress' },
    ], undefined, dawn);
    expect(store.snapshot()?.items.map((item) => item.status)).toEqual(['in_progress', 'pending', 'pending']);

    const advanced = store.applyUpdate('秋9', { inProgress: ['去种子店买土豆', '进种子店找乔迪搭话'] }, later);
    expect(advanced?.items.map((item) => item.status)).toEqual(['pending', 'in_progress', 'pending']);
    expect(advanced?.items[2]?.status).toBe('pending');
  });

  it('状态没变且文案相同的重复说明并入上一条，不刷屏占据日志（真机 2026-11-28 秋10）', () => {
    const store = morning();
    store.applyUpdate('夏24', { why: '先去镇上等开门' }, later);
    store.applyUpdate('夏24', { why: '箱位四周无站位，先全览物品' }, later);
    const history = store.snapshot()?.history ?? [];
    // 两条「目标状态未变」的说明应合并成 1 条（晨间 1 条 + 合并后 1 条）
    expect(history.filter((h) => h.summary.includes('记录计划说明'))).toHaveLength(1);
    expect(history.at(-1)?.why).toBe('箱位四周无站位，先全览物品');

    // 真正改了目标的调整仍然是独立一行
    store.applyUpdate('夏24', { remove: ['钓鱼'], why: '天黑了改天钓' }, noon);
    const after = store.snapshot()?.history ?? [];
    expect(after.filter((h) => h.summary.includes('移除「钓鱼」'))).toHaveLength(1);
  });

  it('计划条目达到 6 条时提示先确认是否与已有目标重复', () => {
    const store = new DayPlanStore();
    const items = Array.from({ length: 5 }, (_, i) => ({ goal: `目标${i + 1}`, why: '', status: 'pending' as const }));
    store.setMorningPlan('秋1', items, undefined, '第1年秋1日 06:00');
    expect(store.formatForPrompt()).not.toContain('计划条目已较多');

    const six = Array.from({ length: 6 }, (_, i) => ({ goal: `目标${i + 1}`, why: '', status: 'pending' as const }));
    store.setMorningPlan('秋1', six, undefined, '第1年秋1日 06:00');
    const text = store.formatForPrompt();
    expect(text).toContain('计划条目已较多');
    expect(text).toContain('不要另开同义目标');
  });
});
