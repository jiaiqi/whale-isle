import { describe, expect, it } from 'vitest';
import {
  AMBIENT_MIN_INTERVAL_MS,
  buildAmbientGuidance,
  composePersonaPrompt,
  INITIAL_AMBIENT_RUNTIME_STATE,
  markAmbientPerformed,
  throttleAmbientPerform,
  type AmbientRuntimeState,
} from './ambient-runtime';

const CATEGORIES = ['玩', '小动作', '吃', '余额', '时节'];

describe('throttleAmbientPerform（花活频率节流门 · V2-P2-11Y）', () => {
  it('从未派发过 → 放行', () => {
    expect(throttleAmbientPerform(INITIAL_AMBIENT_RUNTIME_STATE, 1_000_000).allowed).toBe(true);
  });

  it('★ 距上次太近 → 拒绝，并如实说明距上次多久', () => {
    const state: AmbientRuntimeState = {
      lastPerformAt: 1_000_000,
      recentClipIds: ['玩-1'],
      lastCategory: '玩',
    };
    const decision = throttleAmbientPerform(state, 1_000_000 + 30_000);
    expect(decision.allowed).toBe(false);
    expect(decision.allowed === false ? decision.reason : '').toContain('30s');
    expect(decision.allowed === false ? decision.reason : '').toContain('最小间隔');
  });

  it('超过最小间隔 → 放行', () => {
    const state: AmbientRuntimeState = {
      lastPerformAt: 1_000_000,
      recentClipIds: [],
      lastCategory: '玩',
    };
    expect(
      throttleAmbientPerform(state, 1_000_000 + AMBIENT_MIN_INTERVAL_MS + 1).allowed,
    ).toBe(true);
  });

  it('★ 阈值可注入（回退成本 = 改一个参数，不动代码）', () => {
    const state: AmbientRuntimeState = {
      lastPerformAt: 1_000_000,
      recentClipIds: [],
      lastCategory: '玩',
    };
    expect(throttleAmbientPerform(state, 1_000_000 + 1, 0).allowed).toBe(true);
    expect(throttleAmbientPerform(state, 1_000_000 + 1, 10_000).allowed).toBe(false);
  });

  it('时钟回拨（now < lastPerformAt）→ 仍然拒绝（不得因回拨而放开）', () => {
    const state: AmbientRuntimeState = {
      lastPerformAt: 1_000_000,
      recentClipIds: [],
      lastCategory: '玩',
    };
    const decision = throttleAmbientPerform(state, 500_000);
    expect(decision.allowed).toBe(false);
    expect(decision.allowed === false ? decision.reason : '').not.toContain('NaN');
  });
});

describe('markAmbientPerformed（记录一次成功派发）', () => {
  it('记录时刻、类别，并维护最近 clipId（去重 + 只留最近几条）', () => {
    let state = markAmbientPerformed(INITIAL_AMBIENT_RUNTIME_STATE, '玩-1', '玩', 5_000);
    expect(state.lastPerformAt).toBe(5_000);
    expect(state.lastCategory).toBe('玩');
    expect(state.recentClipIds).toEqual(['玩-1']);

    state = markAmbientPerformed(state, '玩-2', '玩', 9_000);
    expect(state.recentClipIds).toEqual(['玩-2', '玩-1']);

    // 重复同一条 → 不出现两次，且移到最前
    state = markAmbientPerformed(state, '玩-2', '玩', 13_000);
    expect(state.recentClipIds).toEqual(['玩-2', '玩-1']);

    // 最多保留 3 条
    state = markAmbientPerformed(state, '吃-1', '吃', 17_000);
    state = markAmbientPerformed(state, '吃-2', '吃', 21_000);
    expect(state.recentClipIds.length).toBeLessThanOrEqual(3);
    expect(state.recentClipIds[0]).toBe('吃-2');
  });

  it('★ 不修改传入的旧状态（纯函数）', () => {
    const before: AmbientRuntimeState = {
      lastPerformAt: 1,
      recentClipIds: ['a'],
      lastCategory: '玩',
    };
    const snapshot = JSON.stringify(before);
    markAmbientPerformed(before, 'b', '吃', 2);
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

describe('buildAmbientGuidance（给模型看的花活引导）', () => {
  it('★ 引导里必须写清「怎么写标记」与「可选类别」（模型不知道就永远不会写）', () => {
    const guidance = buildAmbientGuidance(INITIAL_AMBIENT_RUNTIME_STATE, 1_000_000, CATEGORIES);
    expect(guidance).toContain('[花活:类别]');
    expect(guidance).toContain('intent');
    for (const category of CATEGORIES) {
      expect(guidance).toContain(category);
    }
  });

  it('明确告诉模型「不需要时不要加」（否则模型会每轮都写）', () => {
    const guidance = buildAmbientGuidance(INITIAL_AMBIENT_RUNTIME_STATE, 1_000_000, CATEGORIES);
    expect(guidance).toContain('不要加');
  });

  it('★ 刚做过花活 → 明确叫停这一轮', () => {
    const state = markAmbientPerformed(INITIAL_AMBIENT_RUNTIME_STATE, '玩-1', '玩', 1_000_000);
    const guidance = buildAmbientGuidance(state, 1_000_000 + 10_000, CATEGORIES);
    expect(guidance).toContain('不要');
    expect(guidance).toContain('10s');
    expect(guidance).toContain('玩');
  });

  it('隔了很久 → 只陈述事实，不下命令', () => {
    const state = markAmbientPerformed(INITIAL_AMBIENT_RUNTIME_STATE, '玩-1', '玩', 1_000_000);
    const guidance = buildAmbientGuidance(state, 1_000_000 + 600_000, CATEGORIES);
    expect(guidance).toContain('上一次');
    expect(guidance).toContain('600s');
  });

  it('从未做过 → 不编造「上一次」（如实）', () => {
    const guidance = buildAmbientGuidance(INITIAL_AMBIENT_RUNTIME_STATE, 1_000_000, CATEGORIES);
    expect(guidance).not.toContain('上一次');
    expect(guidance).not.toContain('NaN');
  });
});

describe('composePersonaPrompt（拼进真正生效的 persona）', () => {
  it('base + 引导 → 两段都在（引导不能把 base 吃掉）', () => {
    const composed = composePersonaPrompt('你是「小鲸」。', '【表演】可以写 [花活:玩]');
    expect(composed).toContain('你是「小鲸」。');
    expect(composed).toContain('[花活:玩]');
  });

  it('引导为空 → 原样返回 base（不追加空行）', () => {
    expect(composePersonaPrompt('你是「小鲸」。', '')).toBe('你是「小鲸」。');
    expect(composePersonaPrompt('你是「小鲸」。', '   ')).toBe('你是「小鲸」。');
  });

  it('base 为空 → 只返回引导（不留前导空行）', () => {
    expect(composePersonaPrompt('', '【表演】x')).toBe('【表演】x');
  });
});
