/**
 * 大脑模式与 AI-First 安全暂停状态机（T-M6-70 → V2-P1-06 / ADR-002 D-103）：
 *   - 'llm'          大脑开启且可用，完全由 LLM 自主决策（RulePlanner.decide 0 调用）
 *   - 'paused'       默认故障安全态：LLM 不可用（缺 Key / 异常 / 连续失范）且未显式开启规则代驾时，
 *                    暂停高级自主决策并通知用户（0 次 RulePlanner 调用）
 *   - 'rule'         用户显式选择切至 RulePlanner 离线/测试模式
 *   - 'rule-standin' 仅当显式传入 allowRuleStandin=true（兼容或测试模式）时才启用的规则临时代驾
 */

export type BrainMode = 'llm' | 'paused' | 'rule' | 'rule-standin';

/**
 * 网关抖动后的「再试一次」决策（真机 2026-11-29 第2年春16：14:40 单次抖动 → 19:00 只发心跳、0 动作）。
 *
 * 只做一件事：**未到连续失败阈值时**给出一个短暂等待 + 明确说明「不是卡死」；
 * 已达阈值返回 null，交给调用方走既有安全暂停/规则代驾路径。
 * 不引入规则代驾、不静默降级——只是「再试一次」，符合 ADR-002 D-103。
 */
export function gatewayRetryDecision(sw: BrainSwitch): { kind: 'wait'; seconds: number; reason: string } | null {
  if (sw.isUnavailable()) return null;
  return { kind: 'wait', seconds: 15, reason: 'LLM 网关调用失败（限流/超时/网络），等待重试——不是卡死，下一轮重新决策' };
}

export type StandinTrigger = 'missing-key' | 'timeout' | 'parse-failure' | 'command-noncompliant';

export interface BrainSwitchOptions {
  /** 初始用户模式（默认 'llm'） */
  initialMode?: 'llm' | 'rule';
  /** 是否允许在 LLM 异常时自动切入 RulePlanner 代驾（默认 false：遵循 ADR-002 D-103 安全暂停） */
  allowRuleStandin?: boolean;
  /** 连续无法解析/越权输出上限（默认 3） */
  maxParseFailures?: number;
  /**
   * 网关失败「持续多久」才安全暂停（默认 90 秒），以及连续失败次数上限（默认 4）。
   *
   * 真机 2026-11-29 第2年春16：14:40 网关**单次**抖动（「所有候选均失败（1 次尝试）」）
   * 就进入 paused，此后 14:50–19:00 只有 keepalive 心跳、**0 个动作**，一整个下午被浪费。
   * 网络抖动/429 这类失败等十几秒就能恢复，直接停摆的代价远大于多试一次。
   *
   * ★ 判据用**时间**而非「失败几次」：一次 decide 内部本来就有晨间计划 + 步决策两次调用，
   *   按次数计会让「一次抖动」被算成两次、照样停摆。持续 90 秒都调不通才是真的不可用。
   * 这里只做「再试一次」——不是规则代驾，不违反 ADR-002 D-103（不可用时仍安全暂停）。
   */
  gatewayFailureGraceMs?: number;
  /** 连续网关失败次数硬上限（兜底：极短间隔内狂刷失败也不无限重试，默认 4）。 */
  maxGatewayFailures?: number;
  /** 强制命令连续不合规输出上限（默认 2） */
  maxCommandNonCompliance?: number;
  /** 暂停/代驾期间探测 LLM 恢复的现实时间间隔（默认 2 分钟 = 120_000ms） */
  probeIntervalMs?: number;
  /** 动态探测当前是否有可用供应商 Key */
  isKeyAvailable?: () => boolean;
  /** 时钟注入（便于确定性单测） */
  now?: () => number;
  /** 状态切换通知（发射 AutodriveEvent { type: 'brain', mode, reason }） */
  onModeChange?: (mode: BrainMode, reason: string) => void;
}

export class BrainSwitch {
  private desiredMode: 'llm' | 'rule';
  private currentMode: BrainMode;
  private standinTrigger: StandinTrigger | null = null;
  private standinReason = '';
  private lastProbeAt = 0;
  private consecutiveParseFailures = 0;
  private consecutiveCommandNonCompliance = 0;
  private consecutiveGatewayFailures = 0;

  private readonly allowRuleStandin: boolean;
  private readonly maxParseFailures: number;
  private readonly maxCommandNonCompliance: number;
  private readonly maxGatewayFailures: number;
  private readonly gatewayFailureGraceMs: number;
  /** 本轮「连续网关失败」的起点时刻（成功后清零）；null = 当前没有失败在累积。 */
  private gatewayFailureSince: number | null = null;
  private readonly probeIntervalMs: number;
  private readonly isKeyAvailable: () => boolean;
  private readonly now: () => number;
  private onModeChange?: (mode: BrainMode, reason: string) => void;

  constructor(options: BrainSwitchOptions = {}) {
    this.desiredMode = options.initialMode ?? 'llm';
    this.allowRuleStandin = options.allowRuleStandin ?? false;
    this.maxParseFailures = options.maxParseFailures ?? 3;
    this.maxCommandNonCompliance = options.maxCommandNonCompliance ?? 2;
    this.maxGatewayFailures = Math.max(1, options.maxGatewayFailures ?? 4);
    this.gatewayFailureGraceMs = Math.max(0, options.gatewayFailureGraceMs ?? 90_000);
    this.probeIntervalMs = options.probeIntervalMs ?? 2 * 60_000;
    this.isKeyAvailable = options.isKeyAvailable ?? (() => true);
    this.now = options.now ?? Date.now;
    if (options.onModeChange !== undefined) this.onModeChange = options.onModeChange;
    this.currentMode = this.desiredMode === 'rule' ? 'rule' : 'llm';
  }

  setModeChangeListener(listener: ((mode: BrainMode, reason: string) => void) | undefined): void {
    this.onModeChange = listener;
  }

  get mode(): BrainMode {
    return this.currentMode;
  }

  get userMode(): 'llm' | 'rule' {
    return this.desiredMode;
  }

  get reason(): string {
    return this.standinReason;
  }

  isPaused(): boolean {
    return this.currentMode === 'paused';
  }

  isStandin(): boolean {
    return this.currentMode === 'rule-standin';
  }

  isUnavailable(): boolean {
    return this.currentMode === 'paused' || this.currentMode === 'rule-standin';
  }

  private unavailableMode(): 'paused' | 'rule-standin' {
    return this.allowRuleStandin ? 'rule-standin' : 'paused';
  }

  private actionSuffix(): string {
    return this.allowRuleStandin ? '切换规则代驾' : '已安全暂停高级自主决策';
  }

  /** 用户手动切换「大脑开 / 大脑关」 */
  setUserMode(next: 'llm' | 'rule', reason?: string): void {
    this.desiredMode = next;
    this.consecutiveParseFailures = 0;
    this.consecutiveCommandNonCompliance = 0;
    this.consecutiveGatewayFailures = 0;
    this.gatewayFailureSince = null;
    if (next === 'rule') {
      this.standinTrigger = null;
      this.standinReason = reason ?? '手动切换为规则日程';
      this.transition('rule', this.standinReason);
      return;
    }
    if (!this.isKeyAvailable()) {
      this.enterStandin('missing-key', reason ?? `未配置可用供应商 Key，${this.actionSuffix()}`);
      return;
    }
    this.standinTrigger = null;
    this.standinReason = '';
    this.transition('llm', reason ?? '切换为 LLM 自主大脑');
  }

  /**
   * 决定本轮应该尝试调 LLM（返回 true）还是跳过 LLM（返回 false）：
   * - 'rule' 模式：恒 false
   * - 缺 Key：进入/保持 'paused'（或 'rule-standin'），返回 false
   * - 'llm' 模式且有 Key：true
   * - 'paused' / 'rule-standin' 模式且有 Key：缺 Key 恢复时立即重试，其余每 probeIntervalMs 探测一次
   */
  shouldTryLlm(): boolean {
    if (this.desiredMode === 'rule') return false;
    const keyReady = this.isKeyAvailable();
    if (!keyReady) {
      const target = this.unavailableMode();
      if (this.currentMode !== target || this.standinTrigger !== 'missing-key') {
        this.enterStandin('missing-key', `未配置可用供应商 Key，${this.actionSuffix()}`);
      }
      return false;
    }
    if (this.currentMode === 'llm') return true;
    if (this.standinTrigger === 'missing-key') {
      this.lastProbeAt = this.now();
      return true;
    }
    const elapsed = this.now() - this.lastProbeAt;
    if (elapsed >= this.probeIntervalMs) {
      this.lastProbeAt = this.now();
      return true;
    }
    return false;
  }

  /** LLM 成功产出一个合规决策（或成功完成恢复探测）：清零计数并立即交回 'llm' */
  recordSuccess(): void {
    this.consecutiveParseFailures = 0;
    this.consecutiveCommandNonCompliance = 0;
    this.consecutiveGatewayFailures = 0;
    this.gatewayFailureSince = null;
    if (this.desiredMode === 'llm' && this.currentMode !== 'llm') {
      this.standinTrigger = null;
      this.standinReason = '';
      this.transition('llm', 'LLM 探测恢复正常，交回自主决策');
    }
  }

  /**
   * 单次网关超时或网络异常：**先重试**，连续失败达到 maxGatewayFailures 才安全暂停
   * （或显式启用时规则代驾）。
   *
   * 真机 2026-11-29 第2年春16 14:40–19:00：一次抖动即 paused，整下午 0 动作。
   * 返回 true 表示「本次已进入不可用态」，调用方可据此决定是否继续当轮决策。
   */
  recordGatewayFailure(detail: string): void {
    if (this.desiredMode === 'rule') return;
    // 真机 2026-11-29 冬16 07:50：暂停原因只写出「所有候选均失败（1 次尝试）」，
    // 而 GatewayError 的 attempts 里其实带着每次尝试的真实错误（超时/限流/鉴权）。
    // 直接 slice(0, 80) 会把关键信息砍掉，现场无法判断该等一等还是该检查 Key。
    // 这里把 attempts 里的「最后一次真实原因」提到前面，仍截断到 80 字。
    const lastReason = /"?(?:message|reason|error)"?\s*[:=]\s*"?([^",}]{6,72})/i.exec(detail)?.[1]?.trim();
    const head = lastReason !== undefined && lastReason !== ''
      ? `${lastReason}（原文：${detail.slice(0, 40)}）`
      : detail;
    // 已在不可用态时只刷新探测时间点：不做二次计数，避免恢复探测失败把计数刷满。
    if (this.isUnavailable()) {
      this.lastProbeAt = this.now();
      return;
    }
    this.consecutiveGatewayFailures += 1;
    if (this.gatewayFailureSince === null) this.gatewayFailureSince = this.now();
    const lastedMs = this.now() - this.gatewayFailureSince;
    // 判据：「至少失败过 2 次」且（抖动已持续超过宽限期 或 次数撞到硬上限）。
    // 只失败 1 次永远重试——一次 decide 内部有晨间计划 + 步决策两次调用，
    // 按次数计会把一次抖动算成两次、照样停摆（真机春16 的坑）。
    const shouldPause = this.consecutiveGatewayFailures >= 2
      && (lastedMs >= this.gatewayFailureGraceMs || this.consecutiveGatewayFailures >= this.maxGatewayFailures);
    if (!shouldPause) return; // 抖动窗口内：不暂停，下一轮 decide 自然重试（无规则代驾、无静默降级）
    this.enterStandin(
      'timeout',
      `LLM 调用持续异常（${this.consecutiveGatewayFailures} 次 / ${Math.round(lastedMs / 1000)}s：${head.slice(0, 68)}），${this.actionSuffix()}`,
    );
  }

  /** 记录一次无法解析或不在白名单的输出 */
  recordParseFailure(detail: string): boolean {
    this.consecutiveParseFailures += 1;
    if (this.isUnavailable()) {
      this.lastProbeAt = this.now();
      return true;
    }
    if (this.consecutiveParseFailures >= this.maxParseFailures) {
      this.enterStandin(
        'parse-failure',
        `连续 ${this.consecutiveParseFailures} 次输出无法解析或越权（${detail.slice(0, 60)}），${this.actionSuffix()}`,
      );
      return true;
    }
    return false;
  }

  /** 记录一次强制命令（/自然语言）不合规输出 */
  recordCommandNonCompliance(detail: string): boolean {
    this.consecutiveCommandNonCompliance += 1;
    if (this.isUnavailable()) {
      this.lastProbeAt = this.now();
      return true;
    }
    if (this.consecutiveCommandNonCompliance >= this.maxCommandNonCompliance) {
      this.enterStandin(
        'command-noncompliant',
        `强制命令连续 ${this.consecutiveCommandNonCompliance} 次输出不合规（${detail.slice(0, 60)}），${this.actionSuffix()}`,
      );
      return true;
    }
    return false;
  }

  enterStandin(trigger: StandinTrigger, reason: string): void {
    this.standinTrigger = trigger;
    this.standinReason = reason;
    this.lastProbeAt = this.now();
    this.transition(this.unavailableMode(), reason);
  }

  snapshot(): {
    mode: BrainMode;
    userMode: 'llm' | 'rule';
    allowRuleStandin: boolean;
    standinTrigger: StandinTrigger | null;
    standinReason: string;
    consecutiveParseFailures: number;
    consecutiveCommandNonCompliance: number;
    consecutiveGatewayFailures: number;
    gatewayFailureSinceMs: number | null;
  } {
    return {
      mode: this.currentMode,
      userMode: this.desiredMode,
      allowRuleStandin: this.allowRuleStandin,
      standinTrigger: this.standinTrigger,
      standinReason: this.standinReason,
      consecutiveParseFailures: this.consecutiveParseFailures,
      consecutiveCommandNonCompliance: this.consecutiveCommandNonCompliance,
      consecutiveGatewayFailures: this.consecutiveGatewayFailures,
      gatewayFailureSinceMs: this.gatewayFailureSince,
    };
  }

  private transition(next: BrainMode, reason: string): void {
    if (this.currentMode === next) return;
    this.currentMode = next;
    this.onModeChange?.(next, reason);
  }
}
