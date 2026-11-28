/**
 * ECO-01 门禁：效果语义回执（`status` 与 `effect` 并列）。
 *
 * 真机现场（均取自 `docs/v2/evidence/P4-01-*.md` 的原始 trace）：
 *   - 夏 26：连续多次 `clear_area` 回执「成功：区域内没有可以清理的东西」；
 *   - 夏 27（Town 书商摊）：同坐标 `interact` 11 次、`close_menu` 10 次，界面开合不推进游戏时间。
 * 两者的共同形态是「每一步都 COMPLETED，但游戏状态零进展」——旧逻辑在任何 COMPLETED 后清空
 * 失败记忆、记满日程步骤、清空救援阶梯，于是卡死教训被自己抹掉。
 *
 * 本 spec 的职责：① 判定函数对真机原文的结论；② 三态判定零变化（旧行为兼容）；
 * ③ 三个下游消费点（失败记忆 / 日程步骤与救援阶梯 / objectiveDone 结算）都认 `no-effect`。
 */
import { describe, expect, it } from 'vitest';
import { classifyActionEffect, classifyStardewReceipt } from './adapter';
import { AutodriveRunner, type AutodriveEvent } from './autodrive';
import { LlmPlanner } from './llm-planner';
import { RulePlanner } from './planner';

const STATE_OK = `## 基本状态
时间：第1年春16日 07:30（Tue），天气：晴，明天天气：晴
金钱：640g  体力：98/270  生命：100/100
## 当前界面
无（可以自由行动）
## 位置
地点：Farm（泡泡湾农场），室外
## 背包
5: 防风草种子 x15
背包空位：8 个（共 12 格）`;

const CLOSE_MENU_TEXT = '成功：已关闭。当前界面：无（可以自由行动）';
const EMPTY_CLEAR_TEXT = '成功：区域内没有可以清理的东西';

describe('classifyActionEffect：真机回执原文判定', () => {
  it('夏 27 书商摊 close_menu：界面开合判 no-effect', () => {
    expect(classifyActionEffect({ status: 'COMPLETED', tool: 'close_menu', text: CLOSE_MENU_TEXT })).toBe('no-effect');
    expect(classifyActionEffect({ status: 'COMPLETED', tool: 'close_menu', text: '成功：界面已关闭' })).toBe('no-effect');
  });

  it('interact / dialogue 打开界面不算 no-effect（可能是真实流程必经一步，宁可 unknown）', () => {
    expect(classifyActionEffect({
      status: 'COMPLETED', tool: 'interact',
      text: '成功：交互后打开了界面：\n对话框：我是马尔赛罗，欢迎来到我的书摊！',
    })).toBe('unknown');
    expect(classifyActionEffect({
      status: 'COMPLETED', tool: 'dialogue',
      text: '成功：对话已推进。当前界面：商店界面（Bookseller）。',
    })).toBe('unknown');
  });

  it('夏 26 clear_area 空区域判 already-satisfied（不是失败，但也不推进）', () => {
    expect(classifyActionEffect({ status: 'COMPLETED', tool: 'clear_area', text: EMPTY_CLEAR_TEXT })).toBe('already-satisfied');
  });

  it('无菜单可关「本来就没有界面」判 already-satisfied（真机 2026-11-29；不是 no-effect）', () => {
    expect(classifyActionEffect({ status: 'COMPLETED', tool: 'close_menu', text: '成功：本来就没有界面' })).toBe('already-satisfied');
  });

  it('浇水 0 株待浇 / 5 株已浇 分属 already-satisfied 与 verified-change', () => {
    expect(classifyActionEffect({
      status: 'COMPLETED', tool: 'water_crops',
      text: '成功：这里没有需要浇水的作物（还剩 0 株没浇）',
    })).toBe('already-satisfied');
    expect(classifyActionEffect({ status: 'COMPLETED', tool: 'water_crops', text: '成功：浇了 5 株作物' })).toBe('verified-change');
    expect(classifyActionEffect({ status: 'COMPLETED', tool: 'harvest_crops', text: '成功：收获 3 个防风草' })).toBe('verified-change');
    expect(classifyActionEffect({ status: 'COMPLETED', tool: 'take_items', text: '成功：从箱子取出：木材x10' })).toBe('verified-change');
  });

  it('只读工具判 not-applicable（读操作本来就不产生变更）', () => {
    for (const tool of ['get_state', 'list_chests', 'map_info', 'read_guide']) {
      expect(classifyActionEffect({ status: 'COMPLETED', tool, text: '时间：第1年春16日 07:30' })).toBe('not-applicable');
    }
  });

  it('非 COMPLETED 与无法归纳的措辞一律 unknown（不猜）', () => {
    expect(classifyActionEffect({ status: 'FAILED', tool: 'clear_area', text: EMPTY_CLEAR_TEXT })).toBe('unknown');
    expect(classifyActionEffect({ status: 'TIMEOUT', tool: 'close_menu', text: CLOSE_MENU_TEXT })).toBe('unknown');
    expect(classifyActionEffect({ status: 'COMPLETED', tool: 'buy', text: '成功：买到了鱼竿' })).toBe('unknown');
    expect(classifyActionEffect({ status: 'COMPLETED', tool: 'clear_area', text: '   ' })).toBe('unknown');
  });
});

describe('classifyStardewReceipt：三态判定零变化，仅并列新增 effect', () => {
  it('COMPLETED 带出 effect，summary 仍是人话化文本', () => {
    const receipt = classifyStardewReceipt({ text: CLOSE_MENU_TEXT, kind: 'ok', isError: false, tool: 'close_menu' });
    expect(receipt).toMatchObject({ status: 'COMPLETED', effect: 'no-effect', summary: CLOSE_MENU_TEXT });
  });

  it('BWF 原样回显的 \\uXXXX 转义先还原再判定（否则 no-effect 永远判不出来）', () => {
    const escaped = '\\u6210\\u529F\\uFF1A\\u5DF2\\u5173\\u95ED\\u3002\\u5F53\\u524D\\u754C\\u9762\\uFF1A\\u65E0'
      + '\\uFF08\\u53EF\\u4EE5\\u81EA\\u7531\\u884C\\u52A8\\uFF09';
    const receipt = classifyStardewReceipt({ text: escaped, kind: 'ok', isError: false, tool: 'close_menu' });
    expect(receipt.summary).toBe(CLOSE_MENU_TEXT);
    expect(receipt.effect).toBe('no-effect');
  });

  it('失败 / 超时 / 错误分支不带 effect（没有「效果」可言）', () => {
    expect(classifyStardewReceipt({ text: '失败：没鱼饵', kind: 'ok', isError: true, tool: 'fish' }).effect).toBeUndefined();
    expect(classifyStardewReceipt({ text: 'UNCERTAIN 石头挡路', kind: 'ok', isError: true, tool: 'move_to' }).effect).toBeUndefined();
    expect(classifyStardewReceipt({ text: '', kind: 'timeout', isError: false, tool: 'fish' }).effect).toBeUndefined();
    expect(classifyStardewReceipt({ text: 'x', kind: 'error', isError: false, tool: 'fish' }).effect).toBeUndefined();
  });
});

describe('RulePlanner：no-effect 不算进展', () => {
  it('no-effect 的 COMPLETED 不清工具失败记忆、不记日程步骤；真实产出才清', () => {
    const planner = new RulePlanner();
    planner.observeReceipt('water_crops', 'FAILED', '失败：水壶里没水了');
    planner.observeReceipt('water_crops', 'FAILED', '失败：水壶里没水了');
    expect(planner.debugSnapshot().avoidTools).toContain('water_crops');

    planner.observeReceipt('water_crops', 'COMPLETED', CLOSE_MENU_TEXT, 'no-effect');
    const afterNoEffect = planner.debugSnapshot();
    expect(afterNoEffect.avoidTools).toContain('water_crops');
    expect(afterNoEffect.doneSteps).not.toContain('water');

    planner.observeReceipt('water_crops', 'COMPLETED', '成功：浇了 5 株作物', 'verified-change');
    const afterChange = planner.debugSnapshot();
    expect(afterChange.avoidTools).not.toContain('water_crops');
    expect(afterChange.doneSteps).toContain('water');
  });

  it('no-effect 不清空救援阶梯（否则书商摊循环永远升不到下一级救援）', () => {
    const planner = new RulePlanner();
    planner.observeReceipt('interact', 'FAILED', '失败：这里没有人可以交互');
    expect(planner.debugSnapshot().rescueTried).toContain('interact');

    planner.observeReceipt('interact', 'COMPLETED', CLOSE_MENU_TEXT, 'no-effect');
    expect(planner.debugSnapshot().rescueTried).toContain('interact');

    planner.observeReceipt('interact', 'COMPLETED', '成功：买到了 3 个防风草种子', 'verified-change');
    expect(planner.debugSnapshot().rescueTried).not.toContain('interact');
  });

  it('effect 缺省时行为与旧版完全一致（回退安全）', () => {
    const planner = new RulePlanner();
    planner.observeReceipt('water_crops', 'FAILED', '失败：水壶里没水了');
    planner.observeReceipt('water_crops', 'COMPLETED', '成功：浇了 5 株作物');
    const snap = planner.debugSnapshot();
    expect(snap.avoidTools).not.toContain('water_crops');
    expect(snap.doneSteps).toContain('water');
  });
});

describe('LlmPlanner：no-effect 不清空失败记忆', () => {
  const failureMemory = (planner: LlmPlanner): { signature: string | null; streak: number } =>
    (planner.debugSnapshot() as { failureMemory: { signature: string | null; streak: number } }).failureMemory;

  it('no-effect 保留失败签名，verified-change 才清空', () => {
    const planner = new LlmPlanner({ chat: async () => ({ content: '{"tool":"forage","args":{},"intent":"换个做法"}' }) });
    planner.observeReceipt('clear_area', 'FAILED', '失败：工具坏了');
    expect(failureMemory(planner).signature).not.toBeNull();

    planner.observeReceipt('close_menu', 'COMPLETED', CLOSE_MENU_TEXT, 'no-effect');
    expect(failureMemory(planner).signature).not.toBeNull();

    planner.observeReceipt('water_crops', 'COMPLETED', '成功：浇了 5 株作物', 'verified-change');
    expect(failureMemory(planner).signature).toBeNull();
  });

  it('already-satisfied 仍算真实完成（世界已满足），清空失败记忆', () => {
    const planner = new LlmPlanner({ chat: async () => ({ content: '{"tool":"forage","args":{},"intent":"换个做法"}' }) });
    planner.observeReceipt('water_crops', 'FAILED', '失败：水壶里没水了');
    planner.observeReceipt('water_crops', 'COMPLETED', '成功：这里没有需要浇水的作物（还剩 0 株没浇）', 'already-satisfied');
    expect(failureMemory(planner).signature).toBeNull();
  });
});

describe('AutodriveRunner：no-effect 不结算 objectiveDone', () => {
  const runOnce = async (actionText: string): Promise<{ events: AutodriveEvent[]; restored: () => number }> => {
    const events: AutodriveEvent[] = [];
    const impl = async (_url: unknown, init?: { body?: string }): Promise<Response> => {
      const tool = (JSON.parse(init?.body ?? '{}') as { params: { name: string } }).params.name;
      const text = tool === 'get_state' ? STATE_OK : actionText;
      return {
        text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, result: { content: [{ text }], isError: false } }),
      } as unknown as Response;
    };
    let restored = 0;
    let donePending: string | null = '去书摊买书';
    const runner = new AutodriveRunner((event) => events.push(event), {
      sleep: async () => undefined, endpoint: 'http://mock/mcp', maxCycles: 1,
    });
    (runner.client as unknown as { fetchImpl: typeof fetch }).fetchImpl = impl as unknown as typeof fetch;
    runner.setPlanner({
      name: 'llm-test',
      decide: async () => ({ kind: 'act', tool: 'close_menu', args: {}, intent: '关掉书摊界面' }),
      setObjective: () => undefined,
      hasObjective: () => false,
      consumeObjectiveDone: () => { const value = donePending; donePending = null; return value; },
      restoreObjectiveDone: () => { restored += 1; },
    });
    await runner.start();
    await new Promise((resolve) => setTimeout(resolve, 80));
    return { events, restored: () => restored };
  };

  it('close_menu 空开合 → 撤回完成声明、不播「目标已完成」', async () => {
    const { events, restored } = await runOnce(CLOSE_MENU_TEXT);
    expect(restored()).toBeGreaterThan(0);
    expect(events.some((event) => event.type === 'receipt' && event.tool === 'chat_order'
      && (event.summary ?? '').startsWith('目标已完成'))).toBe(false);
  });

  it('同一动作真实产出 → 正常结算目标', async () => {
    const { events } = await runOnce('成功：买到了 3 个防风草种子');
    expect(events.some((event) => event.type === 'objective' && event.objective === null && event.reason === 'done')).toBe(true);
    expect(events.some((event) => event.type === 'receipt' && event.tool === 'chat_order'
      && (event.summary ?? '').startsWith('目标已完成：去书摊买书'))).toBe(true);
  });
});
