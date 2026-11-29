/**
 * 氛围动作放行门（ECO-15 · 纯函数，零 DOM 零时钟依赖）。
 *
 * **AI-first 红线的实现边界**：本门只回答「**现在能不能播一条氛围动作**」，
 * 绝不回答「播哪一条」——选择仍归 pickAmbient / pickWeightedDistinct /
 * pickBalanceClipId / pickIdleMix 既有职责，氛围链与剧本链/事件链的
 * 优先级关系也不由本门改变（剧本独占是本门的**输入**，不是它的决策）。
 *
 * 把 pet-stage/main.ts ambientLoop 里散装的前置校验集中成一次判定：
 * 决策与执行分离（同 `ended.ts` 先例），门可独立单测，执行层只看 `allowed`。
 */

/** 放行门的全部输入（宿主显式传入，门不自取时钟/DOM） */
export interface AmbientGateInput {
  /** 睡眠模式（安静陪伴态） */
  asleep: boolean;
  /**
   * 省电模式（宿主侧「闲置 30s 降帧」开关）。
   *
   * ★ 与 `msSinceLastEvent` 的**基准时钟不同**：省电看的是「宿主活动时钟」
   *   （鼠标/窗口活动），空闲窗看的是「外部事件时钟」（弹幕/游戏/语音）。
   *   两者都是 30s 阈值，但基准不同 → 无人碰鼠标时**省电先到期**。
   *   故本字段只表示「宿主是否已进入省电」，**不表示**「氛围链是否该播」。
   */
  powerSaver: boolean;
  /** 剧本段独占舞台（V2-P2-11E：氛围链不得抢台） */
  scriptActive: boolean;
  /** 动作库预览播放中（用户手动触发的预览不抢） */
  previewing: boolean;
  /** 上一次用户事件（交互/档位/弹幕）距今 ms；负值视为刚发生 */
  msSinceLastEvent: number;
  /** 空闲触发阈值（AMBIENT_IDLE_MS） */
  idleThresholdMs: number;
  /** 当前时刻的当天分钟数（0..1440）——安静窗判定用 */
  minuteOfDay: number;
  /** 即将播放的条目的安静窗（来自池条目；缺省无窗） */
  entryQuietRange?: { startMinute: number; endMinute: number };
  /** 该条目是否冷却中（冷却表由宿主持有，门只收结论） */
  coolingDown: boolean;
  /** 池是否为空（空池时门不放行——挑选用兜底属选择层职责，但空池连兜底对象都无时不该进门） */
  poolEmpty: boolean;
  /** 渲染器就绪（manifest 已加载） */
  rendererReady: boolean;
}

export type AmbientGateDecision = import('@workbench/shared-protocol').AmbientGateDecision;

/**
 * 逐条前置校验，**首拒即返**——原因字符串直接可进日志/UI。
 * 顺序按「越早知道越便宜」排：状态类（睡眠/省电/剧本）→ 时序类（空闲窗/冷却）→ 内容类（池/安静窗）。
 */
export function gateAmbientAction(input: AmbientGateInput): AmbientGateDecision {
  if (!input.rendererReady) {
    return { allowed: false, reason: '渲染器未就绪（manifest 未加载）' };
  }
  if (input.asleep) {
    return { allowed: false, reason: '睡眠模式：安静陪伴态，不播氛围动作' };
  }
  // ★ 省电**不再一票否决**氛围链（V2-P2-11V 修复）。
  //   原因：省电的宿主时钟（鼠标/窗口活动）与空闲窗的事件时钟（弹幕/游戏/语音）**不是同一个**
  //   → 两者同为 30s 阈值时，**无人碰鼠标的场景下省电先到期**，氛围链被永久挡死
  //   （实测：门判定停在「省电模式：暂停氛围链」，根本走不到空闲窗判定）。
  //   省电的真实语义是「降帧省电」，不是「不许有动作」；它只该影响**渲染帧率**，不该掐掉内容。
  //   ★ 保留字段与入参形状（向后兼容，既有调用方与单测零改动），只改判定语义。
  if (input.scriptActive) {
    // V2-P2-11E：剧本段独占舞台——氛围片段会顶掉剧片段，「播完→续播」当场断掉
    return { allowed: false, reason: '剧本播放中：氛围链不得抢台' };
  }
  if (input.previewing) {
    return { allowed: false, reason: '动作库预览播放中：不抢台' };
  }
  if (input.msSinceLastEvent < input.idleThresholdMs) {
    return {
      allowed: false,
      reason: `空闲窗未到：距上次事件 ${Math.round(input.msSinceLastEvent / 1000)}s（阈值 ${Math.round(input.idleThresholdMs / 1000)}s）`,
    };
  }
  if (input.coolingDown) {
    return { allowed: false, reason: '该动作冷却中（同动作 60s 内不重复）' };
  }
  if (input.poolEmpty) {
    return { allowed: false, reason: '氛围池为空（manifest.ambientPool 无条目）' };
  }
  if (input.entryQuietRange !== undefined) {
    const { startMinute, endMinute } = input.entryQuietRange;
    const m = input.minuteOfDay;
    // 安静窗支持跨午夜（如 1380..420：23:00 到次日 07:00）
    const inQuiet = startMinute <= endMinute
      ? m >= startMinute && m < endMinute
      : m >= startMinute || m < endMinute;
    if (inQuiet) {
      return {
        allowed: false,
        reason: `该动作处于安静窗（${fmt(startMinute)}–${fmt(endMinute)}，当前 ${fmt(m)}）`,
      };
    }
  }
  return { allowed: true, reason: '全部前置校验通过' };
}

function fmt(minute: number): string {
  return `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}
