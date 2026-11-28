/**
 * failed-action-ledger-wiring 接线测试（V2-P4-01）。
 *
 * 这个文件只做三件事：记入失败、生成整段账本提示、生成晨间计划的两参。
 * 之前完全没有直接测试，两个「空串 → 不注入」的分支因此从未被走到，
 * 拖低了全局分支覆盖率（Gate 3 曾卡在 89.99%）。
 * 这里把「有内容 / 空内容」两种形态都固定下来。
 */
import { describe, expect, it } from 'vitest';
import {
  failedActionLedgerPromptText,
  morningPlanLedgerParams,
  morningPlanUnreachableParams,
  observeFailedAction,
} from './failed-action-ledger-wiring';
import {
  createFailedActionLedger,
  recordFailedAction,
  type FailedActionLedger,
  type FailedActionRecord,
} from './failed-action-ledger';

/** 最小宿主：只实现接线要求的两个能力 */
class MemoryHost {
  ledger: FailedActionLedger = createFailedActionLedger();

  failedActionLedgerSnapshot(): FailedActionLedger {
    return this.ledger;
  }

  recordFailedActionLedgerEntry(entry: FailedActionRecord): void {
    this.ledger = recordFailedAction(this.ledger, entry);
  }
}

const base = {
  clock: '第1年秋17日 13:40',
  dayKey: '1-秋17',
  ts: '2026-11-28T05:40:00.000Z',
};

describe('observeFailedAction', () => {
  it('成功回执不改账本', () => {
    const host = new MemoryHost();
    const out = observeFailedAction(host, {
      ...base,
      tool: 'take_items',
      status: 'COMPLETED',
      summary: '成功：取到 煤炭x10',
    });
    expect(out).toBeNull();
    expect(host.ledger.records).toHaveLength(0);
  });

  it('失败回执记入一条', () => {
    const host = new MemoryHost();
    const out = observeFailedAction(host, {
      ...base,
      tool: 'take_items',
      status: 'FAILED',
      summary: '失败：(69,16) 四周没有可以站的地方',
    });
    expect(out).not.toBeNull();
    expect(host.ledger.records).toHaveLength(1);
  });

  it('失败但摘要为空时不记入（parse 返回 null 分支）', () => {
    const host = new MemoryHost();
    const out = observeFailedAction(host, {
      ...base,
      tool: 'take_items',
      status: 'FAILED',
      summary: '',
    });
    expect(out).toBeNull();
    expect(host.ledger.records).toHaveLength(0);
  });
});

describe('failedActionLedgerPromptText', () => {
  it('空账本返回空串', () => {
    expect(failedActionLedgerPromptText(new MemoryHost(), '1-秋17')).toBe('');
  });

  it('有失败记录时给出非空提示段', () => {
    const host = new MemoryHost();
    host.recordFailedActionLedgerEntry({
      signature: 'take_items|(69,16)',
      tool: 'take_items',
      subject: '(69,16)',
      count: 5,
      lastClock: base.clock,
      lastDayKey: base.dayKey,
      todayCount: 1,
      lastSummary: '(69,16) 四周没有可以站的地方',
      lastTs: base.ts,
      firstDayKey: '1-秋5',
    });
    expect(failedActionLedgerPromptText(host, base.dayKey).trim()).not.toBe('');
  });
});

describe('morningPlanLedgerParams', () => {
  it('账本文本为空时完全不出字段（避免塞空段）', () => {
    expect(morningPlanLedgerParams('')).toEqual({});
    expect(morningPlanLedgerParams('   \n ')).toEqual({});
  });

  it('账本文本非空时带上 failedActionLedgerText', () => {
    expect(morningPlanLedgerParams('- take_items 已失败 5 次')).toEqual({
      failedActionLedgerText: '- take_items 已失败 5 次',
    });
  });

  it('unreachable 为空时不出 unreachableBrief', () => {
    expect(morningPlanLedgerParams('x', {})).toEqual({ failedActionLedgerText: 'x' });
  });

  it('unreachable 有内容时一并带上', () => {
    expect(morningPlanLedgerParams('x', { unreachableBrief: '- (69,16) 取不到' })).toEqual({
      failedActionLedgerText: 'x',
      unreachableBrief: '- (69,16) 取不到',
    });
  });
});

describe('morningPlanUnreachableParams', () => {
  it('没有确认不可达条目时返回空对象', () => {
    const host = new MemoryHost();
    host.recordFailedActionLedgerEntry({
      signature: 'move_to|AnimalShop',
      tool: 'move_to',
      subject: 'AnimalShop',
      count: 1,
      lastClock: base.clock,
      lastDayKey: base.dayKey,
      todayCount: 1,
      lastSummary: 'AnimalShop 还没开门',
      lastTs: base.ts,
      firstDayKey: '1-秋17',
    });
    expect(morningPlanUnreachableParams(host)).toEqual({});
  });

  it('累计到确认阈值时给出速查', () => {
    const host = new MemoryHost();
    for (let i = 0; i < 4; i += 1) {
      host.recordFailedActionLedgerEntry({
        signature: 'take_items|(69,16)',
        tool: 'take_items',
        subject: '(69,16)',
        count: i + 1,
        lastClock: base.clock,
        lastDayKey: base.dayKey,
        todayCount: i + 1,
        lastSummary: '(69,16) 四周没有可以站的地方',
        lastTs: base.ts,
        firstDayKey: '1-秋17',
      });
    }
    const out = morningPlanUnreachableParams(host);
    expect(out.unreachableBrief ?? '').toContain('(69,16)');
  });
});
