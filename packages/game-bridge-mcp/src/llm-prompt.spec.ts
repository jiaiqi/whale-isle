/**
 * V2-P2-11AF —— 跨包契约门禁：花活引导必须真的进到 LLM 的 **system message**。
 *
 * ★ 为什么要有这道门禁（11AF 的实测结论）：
 *   11X 把花活引导接在**无生产消费方**的死字段（`systemPromptTemplate`）上 → 模型从未收到过引导；
 *   11Y 把它挪到了**真正生效的** persona prompt 上（`autodrive-host` 的惰性取值），
 *   并加了只读诊断通道证明「引导进了 persona」。
 *   **但没有任何一条断言钉住「persona prompt 真的进了 LLM 的 system message」** ——
 *   而这正是整条链的最后一环：
 *     autodrive-host 的 personaPrompt()
 *       → llm-planner 的 decideAutonomous
 *         → buildAutonomousDecisionMessages
 *           → system message 的**第一段**
 *   中间任何一环改坏（甚至像 11X 那样「接到死字段上」），都**不会报错、不会崩**，
 *   只会让模型安静地收不到引导 → 花活永远不会发生，而面板上一切正常。
 *   这正是「判断某能力有没有要看生产消费方」的第四个实例 —— 必须用**门禁**钉死。
 *
 * ★ 本 spec 覆盖五条：
 *   ① 引导进 **system**、**不在 user**（user 里只有状态 / 回执 / 计划）；
 *   ② 晨间计划的 system 同样带 persona；
 *   ③ **静默回落被堵住**：personaPrompt 为空 → system 里**留痕**（不是无声换一句人设）；
 *   ④ **端到端**：真实 LlmPlanner → 捕获 chat 实际收到的 messages → 决策那条的 system 含引导；
 *   ⑤ **已知边界**：适配器路径（`deps.systemPrompt`）**没有 personaPrompt 槽位** →
 *      引导到不了那一条路（将来接泰拉瑞亚 / 饥荒适配器时必须补）。
 */
import { describe, expect, it } from 'vitest';
import { LlmPlanner, LLM_TOOL_WHITELIST } from './llm-planner';
import { buildAutonomousDecisionMessages, buildMorningPlanMessages } from './llm-prompt';
import { parseGameState, type GameStateSnapshot } from './planner';

const STATE_OK = `时间：第1年春16日 07:30（Tue），天气：晴
金钱：640g  体力：98/270  生命：100/100
## 当前界面
无（可以自由行动）
## 位置
地点：Farm（泡泡湾农场）
邮箱里有 7 封未读信件
## 背包（序号: 物品）
0: 斧头
背包空位：8 个（共 12 格）`;

const state = (raw = STATE_OK): GameStateSnapshot => parseGameState(raw);

/** 引导里的标记（与 ambient-runtime.ts 的 buildAmbientGuidance 同形） */
const GUIDANCE_MARK = '[花活:类别]';

/** 一份「带花活引导的 persona」——形状与 autodrive-host 的 composePersonaPrompt 产物一致 */
const PERSONA_WITH_GUIDANCE = [
  '你是「小鲸」——一条傲娇干饭蓝鲸女仆，住在主人桌面上，正在替主人自动游玩《星露谷物语》。',
  `【表演】你可以在 intent 那句说明的**末尾**追加 ${GUIDANCE_MARK} 让桌宠自己动一动；类别可选：玩、小动作、吃、余额、时节。不需要时不要加。`,
].join('\n');

const decisionMessages = (personaPrompt?: string) => buildAutonomousDecisionMessages({
  ...(personaPrompt === undefined ? {} : { personaPrompt }),
  state: state(),
  recentReceipts: [],
  dayPlanText: '（暂无）',
  failureMemory: { lastSignature: null, streak: 0, lastSummary: '', clockStallSec: 0 },
  mandatoryCommand: null,
  pendingSuggestion: null,
  handoverSummary: null,
  teamAndObjectiveText: '',
  allowedTools: LLM_TOOL_WHITELIST,
  environmentHints: '',
  guidesHint: '',
  effectiveFreeSlots: 8,
});

describe('V2-P2-11AF · 花活引导进 system message 的跨包契约', () => {
  it('① 引导进 system message，且不在 user message 里（user 只有状态 / 回执 / 计划）', () => {
    const messages = decisionMessages(PERSONA_WITH_GUIDANCE);
    const system = messages.find((m) => m.role === 'system');
    const user = messages.find((m) => m.role === 'user');
    expect(system).toBeDefined();
    expect(user).toBeDefined();
    // ★ 核心断言：引导在 system 的**第一段**（persona 之前没有任何东西）
    expect(system?.content.startsWith(PERSONA_WITH_GUIDANCE)).toBe(true);
    expect(system?.content).toContain(GUIDANCE_MARK);
    // user 里绝不能出现引导 —— 否则模型可能把它当成「状态描述」而不是「人设」
    expect(user?.content).not.toContain(GUIDANCE_MARK);
  });

  it('② 晨间计划的 system 同样带 persona（人设与引导在两条提示词里口径一致）', () => {
    const messages = buildMorningPlanMessages({
      personaPrompt: PERSONA_WITH_GUIDANCE,
      guidesHint: '',
      state: state(),
    });
    const system = messages.find((m) => m.role === 'system');
    expect(system?.content).toContain(GUIDANCE_MARK);
    expect(system?.content.startsWith(PERSONA_WITH_GUIDANCE)).toBe(true);
  });

  it('③ 静默回落被堵住：personaPrompt 缺失 / 空串 → system 里必须留痕「人设未配置」', () => {
    for (const missing of [undefined, '', '   ']) {
      const messages = decisionMessages(missing);
      const system = messages.find((m) => m.role === 'system');
      // 不再是「无声换成一句别的人设」，而是**在 prompt 里写明这次人设没配置**
      expect(system?.content).toContain('人设未配置');
    }
    // 有 persona 时**不得**出现这条标注（否则就是在对正常路径乱喊）
    const ok = decisionMessages(PERSONA_WITH_GUIDANCE);
    expect(ok.find((m) => m.role === 'system')?.content).not.toContain('人设未配置');
  });

  it('④ 端到端：真实 LlmPlanner → chat 实际收到的决策消息里，system 含引导、user 不含', async () => {
    const captured: Array<Array<{ role: string; content: string }>> = [];
    const planner = new LlmPlanner({
      personaPrompt: () => PERSONA_WITH_GUIDANCE,
      onPlan: () => {},
      onChatStance: () => {},
      onBrainChange: () => {},
      fallbackPlanner: { name: 'wait-fb', decide: async () => ({ kind: 'wait', seconds: 2, reason: 'idle' }) },
      chat: async (_slot: string, messages: Array<{ role: string; content: string }>) => {
        captured.push(messages);
        const system = messages.find((m) => m.role === 'system')?.content ?? '';
        // 晨间计划与决策轮是两种 system，按内容分别应答（不靠调用顺序猜）
        if (system.includes('自主决策权')) {
          return { content: '{"tool":"forage","args":{},"intent":"决策"}' };
        }
        return { content: '{"plan":[{"goal":"浇水","why":"例行","timeHint":""}],"mood":"还行"}' };
      },
    });
    await planner.decide(state());

    const flat = captured.flat();
    // 自主决策那条 system 必须存在，且带引导
    const decisionSystem = flat.filter((m) => m.role === 'system' && m.content.includes('自主决策权'));
    expect(decisionSystem.length).toBeGreaterThan(0);
    expect(decisionSystem[0]?.content).toContain(GUIDANCE_MARK);
    // 任何一条 user 消息都不得含引导
    const userMessages = flat.filter((m) => m.role === 'user');
    expect(userMessages.length).toBeGreaterThan(0);
    expect(userMessages.every((m) => !m.content.includes(GUIDANCE_MARK))).toBe(true);
  });

  it('⑤ 已知边界：适配器路径（deps.systemPrompt）没有 personaPrompt 槽位 → 引导到不了那一条路', async () => {
    const captured: Array<Array<{ role: string; content: string }>> = [];
    const planner = new LlmPlanner({
      systemPrompt: 'Adapter prompt',
      personaPrompt: () => PERSONA_WITH_GUIDANCE,
      toolWhitelist: ['mine'],
      fallbackPlanner: { name: 'wait-fb', decide: async () => ({ kind: 'wait', seconds: 3, reason: 'rest' }) },
      chat: async (_slot: string, messages: Array<{ role: string; content: string }>) => {
        captured.push(messages);
        return { content: '{"tool":"mine","args":{},"intent":"挖矿"}' };
      },
    });
    await planner.decide(state());

    const system = captured.flat().find((m) => m.role === 'system')?.content ?? '';
    expect(system).toBe('Adapter prompt');
    // ★ 这条断言是在**记录一个缺口**：适配器路径完全没有 persona 的位置。
    //   现在生产上没人设 deps.systemPrompt（11AF 实测：全仓无人设置）→ 这条路不可达；
    //   但**将来接泰拉瑞亚 / 饥荒适配器时必须补上 persona 槽位**，否则引导会再次静默消失。
    //   本用例在补上之后会失败 —— 那正是它该提醒人的时候。
    expect(system).not.toContain(GUIDANCE_MARK);
  });
});
