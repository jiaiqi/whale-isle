import { describe, expect, it } from 'vitest';
import { annotateMorningPlanGoals } from './failed-action-ledger-wiring';
import { annotatePlanFacts, detectPlanFactIssues } from './plan-fact-check';

/** 真机 2026-11-29 第2年春14 06:00 的状态（背包里确实没有花椰菜） */
const STATE_SPRING14 = `时间：第2年春14日 06:00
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

/** 背包里有的情况（对照） */
const STATE_HAS_CAULIFLOWER = STATE_SPRING14.replace('1: 石头 x50', '1: 花椰菜 x3');

describe('detectPlanFactIssues', () => {
  it('真机现场：春14「把花椰菜交给乔迪（3个在背包）」被点名', () => {
    const issues = detectPlanFactIssues(['把花椰菜交给乔迪（3个在背包，直接give_gift）'], STATE_SPRING14);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.item).toBe('花椰菜');
    expect(issues[0]?.note).toContain('背包里现在没有「花椰菜」');
    // 措辞必须覆盖两种可能，不下结论
    expect(issues[0]?.note).toContain('take_items');
    expect(issues[0]?.note).toContain('箱子里也没有');
  });

  it('背包里确实有 → 不报警（不能把真话判成错话）', () => {
    expect(detectPlanFactIssues(['把花椰菜交给乔迪'], STATE_HAS_CAULIFLOWER)).toHaveLength(0);
  });

  it('没有背包段 → 未知，不报警（「没找到」不等于「没有」）', () => {
    expect(detectPlanFactIssues(['把花椰菜交给乔迪'], '时间：第2年春14日 06:00')).toHaveLength(0);
  });

  it('「带去/送给/拿去」等变体都要认', () => {
    for (const goal of ['带花椰菜去镇上交给乔迪', '把啤酒送给潘姆', '拿上韭菜带给乔治', '将甜瓜交给刘易斯']) {
      const issues = detectPlanFactIssues([goal], STATE_SPRING14);
      expect(issues.length, goal).toBe(1);
    }
  });

  it('多物品枚举不猜（「淡啤酒/甜瓜/辣椒的存货翻清楚」）', () => {
    expect(detectPlanFactIssues(['把淡啤酒/甜瓜/辣椒的存货翻清楚，能交则交'], STATE_SPRING14)).toHaveLength(0);
  });

  it('「取/找/翻」类获取动作本来就没拿到，不警告', () => {
    expect(detectPlanFactIssues(['去农场箱子取花椰菜'], STATE_SPRING14)).toHaveLength(0);
    expect(detectPlanFactIssues(['翻箱子找甜瓜'], STATE_SPRING14)).toHaveLength(0);
  });

  it('物品名里带枚举符时跳过（宁漏不误）', () => {
    expect(detectPlanFactIssues(['把淡啤酒、甜瓜交给潘姆'], STATE_SPRING14)).toHaveLength(0);
  });

  it('多条计划各自独立判定，下标要准', () => {
    const issues = detectPlanFactIssues(
      ['给鲟鱼塘浇水', '把花椰菜交给乔迪', '下午带紫水晶去矿洞', '把啤酒送给潘姆'],
      STATE_SPRING14,
    );
    expect(issues.map((i) => i.index)).toEqual([1, 3]);
  });

  it('同一件物品在一条计划里出现两次只报一次', () => {
    const issues = detectPlanFactIssues(['把花椰菜交给乔迪，再拿花椰菜带给山姆'], STATE_SPRING14);
    expect(issues).toHaveLength(1);
  });
});

describe('剩余分支', () => {
  it('「交给」前后没有可识别物品的句子不报警（正则不命中 → 空结果）', () => {
    expect(detectPlanFactIssues(['把交给乔迪'], STATE_SPRING14)).toHaveLength(0);
    expect(detectPlanFactIssues(['今天交任务'], STATE_SPRING14)).toHaveLength(0);
    // 覆盖「物品名里带枚举符就跳过」这条 continue（正则截到的片段含「、」）
    // 物品名里带枚举符 → 正则字符集不接受，自然不命中（不会误报）
    expect(detectPlanFactIssues(['把啤酒，甜瓜交给潘姆'], STATE_SPRING14)).toHaveLength(0);
  });

  it('同一条计划里同名物品出现两次 → seen 去重只报一次', () => {
    const issues = detectPlanFactIssues(['把花椰菜交给乔迪再交给山姆'], STATE_SPRING14);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.item).toBe('花椰菜');
  });
});

describe('bagText 边界（通过 detectPlanFactIssues 间接覆盖）', () => {
  it('「## 背包」之后紧跟另一个 ## 段 → 只取背包这一节', () => {
    const state = `时间：第2年春14日 06:00
## 背包（序号: 物品）
1: 石头 x50
## 位置
地点：Farm`;
    // 背包段里没有花椰菜 → 报警
    expect(detectPlanFactIssues(['把花椰菜交给乔迪'], state)).toHaveLength(1);
  });

  it('「## 背包」是最后一节（没有后续 ##）也要能取到', () => {
    const state = `时间：第2年春14日 06:00
## 背包（序号: 物品）
1: 石头 x50`;
    expect(detectPlanFactIssues(['把花椰菜交给乔迪'], state)).toHaveLength(1);
    // 反之：最后一节里有它就不报警
    expect(detectPlanFactIssues(['把石头交给乔迪'], state)).toHaveLength(0);
  });
});

describe('annotatePlanFacts', () => {
  it('只追加、不删除、不改顺序（AI-first 红线）', () => {
    const goals = ['给鲟鱼塘浇水', '把花椰菜交给乔迪（3个在背包，直接give_gift）', '下午带紫水晶去矿洞'];
    const { goals: out, issues } = annotatePlanFacts(goals, STATE_SPRING14);
    expect(issues).toHaveLength(1);
    expect(out).toHaveLength(goals.length);
    // 顺序与原目标一字不差地保留
    expect(out[0]).toBe(goals[0]);
    expect(out[2]).toBe(goals[2]);
    // 被标注的那条以原文开头（追加而非替换）
    expect(out[1]?.startsWith('把花椰菜交给乔迪（3个在背包，直接give_gift）')).toBe(true);
    expect(out[1]).toContain('⚠️ 背包里现在没有「花椰菜」');
  });

  it('没有问题时原样返回（逐字相同）', () => {
    const goals = ['给鲟鱼塘浇水', '下午带紫水晶去矿洞'];
    const { goals: out, issues } = annotatePlanFacts(goals, STATE_SPRING14);
    expect(issues).toHaveLength(0);
    expect(out).toEqual(goals);
  });

  it('不修改入参数组', () => {
    const goals = ['把花椰菜交给乔迪'];
    const copy = [...goals];
    annotatePlanFacts(goals, STATE_SPRING14);
    expect(goals).toEqual(copy);
  });

  it('重复调用不叠加标注（命中「已标注过就跳过」分支）', () => {
    const first = annotatePlanFacts(['把花椰菜交给乔迪'], STATE_SPRING14).goals;
    const second = annotatePlanFacts(first, STATE_SPRING14);
    // 第二次不再检出（已标注过的条目直接跳过，避免被正则截出假物品名）
    expect(second.issues).toHaveLength(0);
    expect(second.goals[0]).toBe(first[0]);
    expect((second.goals[0]?.match(/⚠️ 背包里现在没有/g) ?? []).length).toBe(1);
  });
});

describe('annotateMorningPlanGoals（第 34 笔：入库时标注）', () => {
  const STATE = `时间：第2年春15日 10:20
金钱：188g  体力：203/270  生命：130/130
## 位置
地点：Farm
## 背包（序号: 物品）
1: 土豆
2: 橡子
背包空位：11 个（共 24 格）`;

  it('入库即标注假前提，且不增删条目、不改顺序', () => {
    const items = [
      { goal: '去农场(54,10)收那株作物', status: 'in_progress' as const },
      { goal: '把花椰菜交给乔迪（3个在背包）', status: 'pending' as const },
      { goal: '下午下矿', status: 'pending' as const },
    ];
    const out = annotateMorningPlanGoals(items, STATE);
    expect(out).toHaveLength(3);
    expect(out[0]?.goal).toBe(items[0]?.goal);
    expect(out[2]?.goal).toBe(items[2]?.goal);
    expect(out[1]?.goal).toContain('⚠️ 背包里现在没有「花椰菜」');
    // 其它字段原样保留
    expect(out[1]?.status).toBe('pending');
  });

  it('没有假前提时逐字不变（同一批对象可比）', () => {
    const items = [{ goal: '去农场收作物', status: 'pending' as const }];
    const out = annotateMorningPlanGoals(items, STATE);
    expect(out[0]?.goal).toBe(items[0]?.goal);
  });
  it('真机现场：春20「把潘姆和乔迪的任务交了」不是交付物品 → 不报警', () => {
    // 旧实现把捕获串「潘姆和乔迪的任务」当物品名，给待办追加了
    // 「⚠️ 背包里现在没有「潘姆和乔迪的任务」」——一句假事实，主人看到的待办也变成假的。
    const goals = ['跑一趟 AnimalShop，先 list_chests 找淡啤酒和花椰菜、甜瓜、辣椒，把潘姆和乔迪的任务交了'];
    expect(detectPlanFactIssues(goals, STATE_SPRING14)).toHaveLength(0);
  });

  it('「交任务/交订单/交委托/交收集包/交进度」都不当物品；真交付仍要报警', () => {
    expect(detectPlanFactIssues(['把乔迪的任务交了'], STATE_SPRING14)).toHaveLength(0);
    expect(detectPlanFactIssues(['把特别订单交了'], STATE_SPRING14)).toHaveLength(0);
    expect(detectPlanFactIssues(['把镇长的委托交了'], STATE_SPRING14)).toHaveLength(0);
    expect(detectPlanFactIssues(['把社区中心的收集包交了'], STATE_SPRING14)).toHaveLength(0);
    expect(detectPlanFactIssues(['把进度交了'], STATE_SPRING14)).toHaveLength(0);

    // 反向：同样句式换成真物品，仍然必须报警（不是把整条规则关掉）
    const real = detectPlanFactIssues(['把花椰菜交给乔迪'], STATE_SPRING14);
    expect(real).toHaveLength(1);
    expect(real[0]?.item).toBe('花椰菜');
  });
  it('真机现场：春21「把现有花椰菜交给乔迪」→ 物品名是「花椰菜」，不是「现有花椰菜」', () => {
    const issues = detectPlanFactIssues(['把现有花椰菜交给乔迪，交付任务'], STATE_SPRING14);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.item).toBe('花椰菜');
    expect(issues[0]?.note).toContain('「花椰菜」');
    expect(issues[0]?.note).not.toContain('现有花椰菜');
  });

  it('修饰词前缀（背包里的 / 剩下的 / 刚买的）都剥掉，物品名才对得上游戏', () => {
    for (const [goal, item] of [
      ['把背包里的花椰菜交给乔迪', '花椰菜'],
      ['把剩下的木材交给罗宾', '木材'],
      ['把刚买的披萨送给谢恩', '披萨'],
      ['把身上的紫水晶送给海莉', '紫水晶'],
    ] as const) {
      const issues = detectPlanFactIssues([goal], STATE_SPRING14);
      expect(issues, goal).toHaveLength(1);
      expect(issues[0]?.item, goal).toBe(item);
    }
    // 反向：真在背包里的，仍然不报警
    expect(detectPlanFactIssues(['把背包里的花椰菜交给乔迪'], STATE_HAS_CAULIFLOWER)).toHaveLength(0);
  });

  it('只有修饰词、剥完为空（如「把现有的交给乔迪」）→ 不报警也不崩', () => {
    expect(detectPlanFactIssues(['把现有的交给乔迪'], STATE_SPRING14)).toHaveLength(0);
  });
});
