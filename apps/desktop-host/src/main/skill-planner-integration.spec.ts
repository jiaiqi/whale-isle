/**
 * ECO-05 门禁：LlmPlanner 与 Skill 的集成（验收条 ④⑤ 的端到端部分）。
 *
 * `skill-tool.spec.ts` 已覆盖纯函数层；这里验证**接线是否真的生效**：
 *   ① 注入 `skillAccess` 后，决策 prompt 里出现 Skill 索引；
 *   ② 模型输出 `read_skill` 时，宿主读正文并塞回对话、**不把该动作发往游戏**；
 *   ③ 不注入 `skillAccess` 时完全无 Skill 痕迹（旧行为零变化）。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LlmPlanner } from '@workbench/game-bridge-mcp';
import { parseGameState, type GameStateSnapshot } from '@workbench/game-bridge-mcp';
import { SkillHost } from './skill-host';

const STATE_OK = `时间：第1年春16日 07:30（Tue），天气：晴
金钱：640g  体力：98/270  生命：100/100
## 当前界面
无（可以自由行动）
## 位置
地点：Farm（泡泡湾农场）
## 背包（序号: 物品）
0: 斧头
背包空位：8 个（共 12 格）`;

const state = (raw = STATE_OK): GameStateSnapshot => parseGameState(raw);

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'eco05-int-')); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

const makeSkill = (id: string, description: string, body: string): void => {
  const dir = join(root, 'skills', id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), `---\nname: ${id}\n description: ${description}\nlicense: MIT\ndescription: ${description}\n---\n\n${body}`, 'utf8');
};

describe('LlmPlanner + Skill 接线', () => {
  it('注入 skillAccess 后 prompt 里出现 Skill 索引', async () => {
    makeSkill('farming', '春季作物轮作与浇水节奏', '# 农活\n先收获再浇水。');
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    host.enable('farming');

    const prompts: string[] = [];
    let call = 0;
    const planner = new LlmPlanner({
      chat: async (_slot, messages) => {
        prompts.push(messages.map((m) => m.content).join('\n'));
        call += 1;
        // 首轮是晨间计划（不吃 Skill 索引），次轮才是决策
        if (call === 1) return { content: '{"plan":[{"goal":"浇水","why":"晴"}],"mood":"平稳"}' };
        return { content: '{"tool":"forage","args":{},"intent":"采集"}' };
      },
      skillAccess: host,
    });
    await planner.decide(state());
    await planner.decide(state());
    const decisionPrompt = prompts.at(-1)!;
    expect(decisionPrompt).toContain('farming');
    expect(decisionPrompt).toContain('春季作物轮作');
    expect(decisionPrompt).toContain('read_skill');
  });

  it('未注入 skillAccess 时 prompt 里没有任何 Skill 痕迹（旧行为零变化）', async () => {
    const prompts: string[] = [];
    let call = 0;
    const planner = new LlmPlanner({
      chat: async (_slot, messages) => {
        prompts.push(messages.map((m) => m.content).join('\n'));
        call += 1;
        if (call === 1) return { content: '{"plan":[{"goal":"浇水","why":"晴"}],"mood":"平稳"}' };
        return { content: '{"tool":"forage","args":{},"intent":"采集"}' };
      },
    });
    await planner.decide(state());
    await planner.decide(state());
    expect(prompts.at(-1)).not.toContain('可用技能');
    expect(prompts.at(-1)).not.toContain('read_skill');
  });

  it('模型输出 read_skill → 宿主读正文塞回对话，最终决策是游戏动作（不发往游戏）', async () => {
    makeSkill('farming', '春季作物轮作', '# 农活正文\n先收获再浇水，雨天跳过。');
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    host.enable('farming');

    const turns: string[] = [];
    let call = 0;
    const planner = new LlmPlanner({
      chat: async (_slot, messages) => {
        turns.push(messages.map((m) => m.content).join('\n---\n'));
        call += 1;
        if (call === 1) return { content: '{"tool":"read_skill","args":{"id":"farming"}}' };
        return { content: '{"tool":"harvest_crops","args":{},"intent":"先收获"}' };
      },
      skillAccess: host,
    });
    const decision = await planner.decide(state());

    // 最终决策是真实游戏动作，不是 read_skill
    expect(decision).toMatchObject({ kind: 'act', tool: 'harvest_crops' });
    // 第二轮 prompt 里含第一轮读到的正文
    expect(turns[1]).toContain('先收获再浇水');
    expect(turns[1]).toContain('不发往游戏');
  });

  it('read_skill 读不存在的技能 → 原因回给模型，仍能继续决策', async () => {
    makeSkill('farming', '春季作物轮作', '正文');
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    host.enable('farming');

    const turns: string[] = [];
    let call = 0;
    const planner = new LlmPlanner({
      chat: async (_slot, messages) => {
        turns.push(messages.map((m) => m.content).join('\n---\n'));
        call += 1;
        if (call === 1) return { content: '{"tool":"read_skill","args":{"id":"nope"}}' };
        return { content: '{"tool":"forage","args":{},"intent":"采集"}' };
      },
      skillAccess: host,
    });
    const decision = await planner.decide(state());
    expect(decision).toMatchObject({ kind: 'act', tool: 'forage' });
    expect(turns[1]).toContain('技能不存在');
  });

  it('连续读超过 2 个技能 → 不再读，逼模型输出动作', async () => {
    makeSkill('a', '技能 A 描述', '正文 A');
    makeSkill('b', '技能 B 描述', '正文 B');
    makeSkill('c', '技能 C 描述', '正文 C');
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    for (const s of host.list()) host.enable(s.id);

    const turns: string[] = [];
    let call = 0;
    const planner = new LlmPlanner({
      chat: async (_slot, messages) => {
        turns.push(messages.map((m) => m.content).join('\n---\n'));
        call += 1;
        if (call === 1) return { content: '{"tool":"read_skill","args":{"id":"a"}}' };
        if (call === 2) return { content: '{"tool":"read_skill","args":{"id":"b"}}' };
        if (call === 3) return { content: '{"tool":"read_skill","args":{"id":"c"}}' };
        return { content: '{"tool":"forage","args":{},"intent":"采集"}' };
      },
      skillAccess: host,
    });
    const decision = await planner.decide(state());
    expect(decision).toMatchObject({ kind: 'act', tool: 'forage' });
    // 第三次读取被拒，提示里明确「已读满」
    expect(turns.some((t) => t.includes('已读满'))).toBe(true);
    // 技能 c 的正文从未被塞进对话
    expect(turns.every((t) => !t.includes('正文 C'))).toBe(true);
  });
});
