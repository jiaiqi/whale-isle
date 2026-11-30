import { describe, expect, it } from 'vitest';
import {
  applyProgressEvent,
  emptyProgressMarks,
  evaluateProgress,
  PROGRESS_MAX_CONSECUTIVE_FAILURES,
  PROGRESS_QUIET_MS,
  PROGRESS_STUCK_MS,
  type ProgressMarks,
} from './progress-sentinel';

const T0 = 1_700_000_000_000;

function at(offsetMs: number): number {
  return T0 + offsetMs;
}

function receipt(patch: Partial<Parameters<typeof applyProgressEvent>[1]> = {}): Parameters<typeof applyProgressEvent>[1] {
  return { type: 'receipt', tool: 'till', status: 'COMPLETED', effect: 'verified-change', ...patch };
}

function runEvents(list: Array<[Parameters<typeof applyProgressEvent>[1], number]>): ProgressMarks {
  let marks = emptyProgressMarks();
  for (const [event, offsetMs] of list) marks = applyProgressEvent(marks, event, at(offsetMs));
  return marks;
}

describe('progress-sentinel（无进展哨兵）', () => {
  it('未托管时 idle，不占用告警面', () => {
    const marks = runEvents([[receipt(), 0]]);
    const verdict = evaluateProgress(marks, at(0), false);
    expect(verdict.level).toBe('idle');
    expect(verdict.title).toBe('未在托管');
  });

  it('有真实世界推进时判定 ok，并给出距今分钟数', () => {
    const marks = runEvents([
      [receipt(), 0],
      [receipt({ tool: 'water' }), 5 * 60_000],
    ]);
    const verdict = evaluateProgress(marks, at(8 * 60_000), true);
    expect(verdict.level).toBe('ok');
    expect(verdict.detail).toContain('3 分钟前');
  });

  it('连续失败达到阈值 → stuck，附失败计数', () => {
    let marks = runEvents([[receipt(), 0]]);
    for (let i = 0; i < PROGRESS_MAX_CONSECUTIVE_FAILURES; i += 1) {
      marks = applyProgressEvent(marks, receipt({ status: 'FAILED', effect: 'no-effect' }), at(60_000 + i * 1_000));
    }
    const verdict = evaluateProgress(marks, at(2 * 60_000), true);
    expect(verdict.level).toBe('stuck');
    expect(verdict.detail).toContain(`连续 ${PROGRESS_MAX_CONSECUTIVE_FAILURES} 次`);
  });

  it('失败后被 COMPLETED 回执归零，回到 ok', () => {
    let marks = runEvents([[receipt(), 0]]);
    for (let i = 0; i < 3; i += 1) {
      marks = applyProgressEvent(marks, receipt({ status: 'UNCERTAIN', effect: 'unknown' }), at(60_000 + i * 1_000));
    }
    expect(evaluateProgress(marks, at(2 * 60_000), true).consecutiveFailures).toBe(3);
    marks = applyProgressEvent(marks, receipt({}), at(3 * 60_000));
    const verdict = evaluateProgress(marks, at(4 * 60_000), true);
    expect(verdict.level).toBe('ok');
    expect(verdict.consecutiveFailures).toBe(0);
  });

  it('界面上已推进（verified-change）也计入世界推进', () => {
    const marks = runEvents([
      [receipt({ status: 'COMPLETED', effect: 'verified-change', tool: 'sleep' }), 0],
    ]);
    expect(evaluateProgress(marks, at(PROGRESS_STUCK_MS + 60_000), true).level).toBe('stuck');
  });

  it('45 分钟无世界推进 → stuck（上次真实推进距今）', () => {
    const marks = runEvents([[receipt(), 0]]);
    const verdict = evaluateProgress(marks, at(PROGRESS_STUCK_MS + 60_000), true);
    expect(verdict.level).toBe('stuck');
    expect(verdict.detail).toContain('46 分钟前');
  });

  it('「27 心跳 0 动作」形态：托管 20 分钟只有心跳/状态，无任何回执 → quiet', () => {
    let marks = emptyProgressMarks();
    for (let i = 0; i < 27; i += 1) {
      marks = applyProgressEvent(marks, { type: 'watchdog' }, at(i * 30_000));
      marks = applyProgressEvent(marks, { type: 'state', clock: '6:40AM' }, at(i * 30_000 + 5_000));
    }
    const verdict = evaluateProgress(marks, at(PROGRESS_QUIET_MS + 30_000), true);
    expect(verdict.level).toBe('quiet');
    expect(verdict.detail).toContain('没有任何动作回执');
  });

  it('有动作回执但从未确认世界推进 → quiet（界面在动 ≠ 世界在动）', () => {
    const marks = runEvents([
      [receipt({ status: 'COMPLETED', effect: 'already-satisfied' }), 0],
    ]);
    const verdict = evaluateProgress(marks, at(PROGRESS_QUIET_MS + 60_000), true);
    expect(verdict.level).toBe('quiet');
    expect(verdict.detail).toContain('未确认世界推进');
  });

  it('20 分钟无世界推进（未到 stuck）→ quiet 提示看一眼', () => {
    const marks = runEvents([[receipt(), 0]]);
    const verdict = evaluateProgress(marks, at(PROGRESS_QUIET_MS + 60_000), true);
    expect(verdict.level).toBe('quiet');
  });

  it('state/decision/user/objective 等非回执事件不构成进展信号', () => {
    const marks = runEvents([
      [{ type: 'state', clock: '6:40AM' }, 0],
      [{ type: 'decision', intent: '去看看' }, 10_000],
      [{ type: 'user', summary: '继续' }, 20_000],
      [{ type: 'objective' }, 30_000],
    ]);
    const verdict = evaluateProgress(marks, at(PROGRESS_QUIET_MS + 120_000), true);
    expect(verdict.level).toBe('quiet');
    expect(verdict.detail).toContain('没有任何动作回执');
  });

  it('applyProgressEvent 不修改入参（纯派生）', () => {
    const marks = emptyProgressMarks();
    const next = applyProgressEvent(marks, receipt(), at(0));
    expect(marks.lastActionAtMs).toBeNull();
    expect(next.lastActionAtMs).toBe(at(0));
    expect(next.startedAtMs).toBe(at(0));
  });
});
