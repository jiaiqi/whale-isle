/**
 * ECO-05 门禁：`read_skill` 伪工具（验收条 ⑤）。
 *
 * 与 `read_guide` 同构的三条不变量：
 *   ① 每轮最多读 2 个（超限返回 `'limit'`，由调用方决定是否切代驾）；
 *   ② 读取失败给出可读原因，**不返回空串冒充「没有内容」**；
 *   ③ 正文过长时明确标注截断，让模型知道可以再读而不是以为读完了。
 */
import { describe, expect, it } from 'vitest';
import {
  formatReadSkillReply,
  handleReadGuideTurn,
  handleReadSkillTurn,
  MAX_SKILL_READS_PER_TURN,
  skillIndexParam,
  type SkillAccess,
} from './skill-tool';

type Msg = { role: 'system' | 'user' | 'assistant'; content: string };

const fakeAccess = (bodies: Record<string, string>): SkillAccess => ({
  buildIndex: () => '## 可用技能\n- a：描述',
  readBody: (id) => bodies[id] === undefined
    ? { ok: false, error: `技能不存在：${id}` }
    : { ok: true, id, name: `${id} 技能`, body: bodies[id]! },
});

describe('handleReadSkillTurn', () => {
  it('正常读取：追加 assistant 原话 + 正文回执，返回 done', () => {
    const messages: Msg[] = [];
    const result = handleReadSkillTurn({ id: 'a' }, '{"tool":"read_skill","args":{"id":"a"}}', messages, fakeAccess({ a: '正文 A' }), 0);
    expect(result).toBe('done');
    expect(messages).toHaveLength(2);
    expect(messages[0]!.role).toBe('assistant');
    expect(messages[1]!.role).toBe('user');
    expect(messages[1]!.content).toContain('正文 A');
    expect(messages[1]!.content).toContain('不发往游戏');
  });

  it(`超过 ${MAX_SKILL_READS_PER_TURN} 次返回 limit，并提示立即输出动作`, () => {
    const messages: Msg[] = [];
    const result = handleReadSkillTurn({ id: 'a' }, 'raw', messages, fakeAccess({ a: 'x' }), MAX_SKILL_READS_PER_TURN);
    expect(result).toBe('limit');
    expect(messages[1]!.content).toContain('已读满');
    expect(messages[1]!.content).toContain('具体游戏动作');
  });

  it('读取失败时把原因告诉模型（不静默）', () => {
    const messages: Msg[] = [];
    handleReadSkillTurn({ id: 'missing' }, 'raw', messages, fakeAccess({}), 0);
    expect(messages[1]!.content).toContain('技能不存在');
    expect(messages[1]!.content).toContain('不发往游戏');
  });

  it('args 缺 id 时不崩（按空 id 走不存在分支）', () => {
    const messages: Msg[] = [];
    expect(() => handleReadSkillTurn({}, 'raw', messages, fakeAccess({}), 0)).not.toThrow();
    expect(messages[1]!.content).toContain('不存在');
  });
});

describe('formatReadSkillReply', () => {
  it('正文超 4000 字时截断并标注原长度', () => {
    const long = 'x'.repeat(5000);
    const reply = formatReadSkillReply('a', { ok: true, name: 'A', body: long });
    expect(reply).toContain('截断到 4000 字');
    expect(reply).toContain('共 5000 字');
  });

  it('短正文不截断', () => {
    const reply = formatReadSkillReply('a', { ok: true, name: 'A', body: '短' });
    expect(reply).not.toContain('截断');
    expect(reply).toContain('短');
  });

  it('失败分支说明「不发往游戏」并给出后续选择', () => {
    const reply = formatReadSkillReply('a', { ok: false, error: '磁盘读不到' });
    expect(reply).toContain('磁盘读不到');
    expect(reply).toContain('不发往游戏');
  });
});

describe('skillIndexParam', () => {
  it('无 skillAccess → 空对象（调用方可安全 spread）', () => {
    expect(skillIndexParam(undefined)).toEqual({});
  });

  it('索引为空串 → 空对象（不插入空标题段）', () => {
    expect(skillIndexParam({ buildIndex: () => '', readBody: () => ({ ok: false, error: 'x' }) })).toEqual({});
    expect(skillIndexParam({ buildIndex: () => '   ', readBody: () => ({ ok: false, error: 'x' }) })).toEqual({});
  });

  it('有索引时包成 skillsIndexText', () => {
    expect(skillIndexParam(fakeAccess({}))).toEqual({ skillsIndexText: '## 可用技能\n- a：描述' });
  });
});

describe('handleReadGuideTurn（与 read_skill 同构）', () => {
  it('正常读取：读小节并格式化', () => {
    const messages: Msg[] = [];
    const result = handleReadGuideTurn({ topic: '钓鱼', section: '春季' }, 'raw', messages, {
      maxReads: 2,
      readSection: (t, s) => ({ t, s }),
      formatReply: (t, s) => `${t}#${s}`,
    }, 0);
    expect(result).toBe('done');
    expect(messages[1]!.content).toBe('钓鱼#春季');
  });

  it('section 缺省时传空串（不传 undefined 给下游）', () => {
    const messages: Msg[] = [];
    let seenSection = 'unset';
    handleReadGuideTurn({ topic: '钓鱼' }, 'raw', messages, {
      maxReads: 2,
      readSection: (_t, s) => { seenSection = s; return null; },
      formatReply: () => 'ok',
    }, 0);
    expect(seenSection).toBe('');
  });

  it('超限返回 limit', () => {
    const messages: Msg[] = [];
    const result = handleReadGuideTurn({ topic: 'x' }, 'raw', messages, {
      maxReads: 2, readSection: () => null, formatReply: () => 'ok',
    }, 2);
    expect(result).toBe('limit');
    expect(messages[1]!.content).toContain('已读满 2 节');
  });
});
