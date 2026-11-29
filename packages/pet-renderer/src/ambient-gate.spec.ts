/**
 * ECO-15 门禁：氛围动作放行门。
 *
 * 两条红线级断言：
 *   1. **门只答「能不能播」，不答「播哪条」**——返回值没有 clipId/动作选择
 *      （AI-first：选择归 pickAmbient/pickWeightedDistinct 既有职责）；
 *   2. **首拒即返**，原因字符串可直接进日志/UI。
 * 另覆盖跨午夜安静窗与每条拒绝原因。
 */
import { describe, expect, it } from 'vitest';
import { gateAmbientAction, type AmbientGateInput } from './ambient-gate';

const base = (overrides: Partial<AmbientGateInput> = {}): AmbientGateInput => ({
  asleep: false,
  powerSaver: false,
  scriptActive: false,
  previewing: false,
  msSinceLastEvent: 40_000,
  idleThresholdMs: 30_000,
  minuteOfDay: 12 * 60,
  coolingDown: false,
  poolEmpty: false,
  rendererReady: true,
  ...overrides,
});

describe('逐条前置校验（首拒即返）', () => {
  it('全部通过 → allowed 且原因可读', () => {
    const decision = gateAmbientAction(base());
    expect(decision.allowed).toBe(true);
    expect(decision.reason).toContain('通过');
  });

  it('渲染器未就绪（manifest 未加载）最先拒', () => {
    const decision = gateAmbientAction(base({ rendererReady: false, asleep: true }));
    expect(decision.reason).toContain('未就绪');
  });

  it('睡眠模式拒绝', () => {
    expect(gateAmbientAction(base({ asleep: true })).reason).toContain('睡眠');
  });

  it('省电模式**不再**否决氛围链（V2-P2-11V 复评）', () => {
    // ★ 复评（2026-11-29）：省电的宿主时钟（鼠标/窗口活动）与空闲窗的事件时钟
    //   （弹幕/游戏/语音）**不是同一个**，两者却同为 30s 阈值，且省电排在空闲窗**之前**
    //   → 无人碰鼠标的场景下省电先到期，氛围链被**永久**挡死（实测门判定停在「省电模式」）。
    //   省电的真实语义是「降帧省电」，不该掐掉内容 → 省电不再一票否决。
    const decision = gateAmbientAction(base({ powerSaver: true }));
    expect(decision.allowed).toBe(true);
    expect(decision.reason).not.toContain('省电');
  });

  it('省电不再否决时，空闲窗判定仍然逐位生效（不能被顺带放行）', () => {
    // 反证：删掉省电否决**不等于**放行一切 —— 空闲窗/冷却/池空/安静窗仍各自拒。
    const powerSaver = { powerSaver: true };
    expect(gateAmbientAction(base({ ...powerSaver, msSinceLastEvent: 10_000 })).reason).toContain('空闲窗');
    expect(gateAmbientAction(base({ ...powerSaver, coolingDown: true })).reason).toContain('冷却');
    expect(gateAmbientAction(base({ ...powerSaver, poolEmpty: true })).reason).toContain('为空');
    expect(gateAmbientAction(base({ ...powerSaver, asleep: true })).reason).toContain('睡眠');
    expect(gateAmbientAction(base({ ...powerSaver, scriptActive: true })).reason).toContain('剧本');
    expect(gateAmbientAction(base({ ...powerSaver, previewing: true })).reason).toContain('预览');
  });

  it('剧本独占拒绝（V2-P2-11E：氛围链不得抢台）', () => {
    expect(gateAmbientAction(base({ scriptActive: true })).reason).toContain('剧本');
  });

  it('预览播放中拒绝', () => {
    expect(gateAmbientAction(base({ previewing: true })).reason).toContain('预览');
  });

  it('空闲窗未到拒绝（带秒数）', () => {
    const decision = gateAmbientAction(base({ msSinceLastEvent: 10_000 }));
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toContain('10s');
    // 恰好到达阈值 → 放行
    expect(gateAmbientAction(base({ msSinceLastEvent: 30_000 })).allowed).toBe(true);
  });

  it('冷却中拒绝（同动作 60s 不重复）', () => {
    expect(gateAmbientAction(base({ coolingDown: true })).reason).toContain('冷却');
  });

  it('池空拒绝', () => {
    expect(gateAmbientAction(base({ poolEmpty: true })).reason).toContain('为空');
  });
});

describe('安静窗（池条目自带）', () => {
  it('普通窗（9:00–12:00）：窗内拒、窗外放', () => {
    const quiet = { startMinute: 9 * 60, endMinute: 12 * 60 };
    expect(gateAmbientAction(base({ minuteOfDay: 10 * 60, entryQuietRange: quiet })).allowed).toBe(false);
    expect(gateAmbientAction(base({ minuteOfDay: 14 * 60, entryQuietRange: quiet })).allowed).toBe(true);
    // 左闭右开：恰好 start 拒、恰好 end 放
    expect(gateAmbientAction(base({ minuteOfDay: 9 * 60, entryQuietRange: quiet })).allowed).toBe(false);
    expect(gateAmbientAction(base({ minuteOfDay: 12 * 60, entryQuietRange: quiet })).allowed).toBe(true);
  });

  it('跨午夜窗（23:00–07:00）：23:30 与 06:00 拒、12:00 放', () => {
    const quiet = { startMinute: 23 * 60, endMinute: 7 * 60 };
    expect(gateAmbientAction(base({ minuteOfDay: 23 * 60 + 30, entryQuietRange: quiet })).allowed).toBe(false);
    expect(gateAmbientAction(base({ minuteOfDay: 6 * 60, entryQuietRange: quiet })).allowed).toBe(false);
    expect(gateAmbientAction(base({ minuteOfDay: 12 * 60, entryQuietRange: quiet })).allowed).toBe(true);
  });

  it('无安静窗的条目全时段放行', () => {
    expect(gateAmbientAction(base({ minuteOfDay: 3 * 60 })).allowed).toBe(true);
  });
});

describe('AI-first 红线：门不做选择', () => {
  it('返回值没有任何动作选择字段（只有 allowed 与 reason）', () => {
    const decision = gateAmbientAction(base());
    const keys = Object.keys(decision).sort();
    expect(keys).toEqual(['allowed', 'reason']);
  });

  it('同样的输入永远同样的决定（门是纯判定，不是策略）', () => {
    const input = base({ minuteOfDay: 23 * 60 + 30, entryQuietRange: { startMinute: 23 * 60, endMinute: 7 * 60 } });
    expect(gateAmbientAction(input)).toEqual(gateAmbientAction(input));
    expect(gateAmbientAction(input)).toEqual(gateAmbientAction(input));
  });
});
