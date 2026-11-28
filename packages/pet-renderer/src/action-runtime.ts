/**
 * 动作运行时三件套（V2-P2-11C）：动作去重 + per-action 冷却 + 剧本选择与续播决策。
 *
 * 参考：dsh-pet @ 556547af0c7fddb266b21f9e33662002288e5232（代码 MIT / 素材 CC BY-NC-SA 4.0）
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 方法来源与诚实边界（逐条标注「移植」与「自研」，禁止把自研说成移植）
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * 1. **动作去重** —— 移植 dsh-pet `shared/pickers.ts:10-15,31-37` 的三层语义：
 *    ① 排除当前正播项；② 候选池被排除空时**退回原池**（宁可重复也不返回 undefined）；
 *    ③ 轮换式选择同样排除当前。实现为 TypeScript 重写（需支持权重与可注入 rng 以便确定性单测）。
 *
 * 2. **per-action 冷却** —— **鲸屿自研扩展，dsh-pet 没有对应实现**。
 *    dsh-pet 全仓唯一的 cooldown 是 `client/pet/device-tilt.ts:17` 的 `SHAKE_COOLDOWN_MS`，
 *    那是**设备摇晃防抖**（与动作无关），不可当作动作冷却的移植来源。
 *    本项依据本仓契约 `PetActionScript.cooldownMs`（V2-P2-11 新增，默认 0 = 不冷却）自研。
 *
 * 3. **剧本选择与续播决策** —— 移植 dsh-pet `animation/cues.ts:41-67` `decideEndedCue`
 *    的「**纯决策 + 只回答该走哪条分支**」结构（不碰 DOM、不读时钟、不上报回执），
 *    按本仓 `PetActionScript` 契约（kind / fallback / cooldownMs / weight）重写为 TS。
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 4. 「真实 ended 事件」与自动续播（V2-P2-11D 落地）
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * dsh-pet 第 10 项要求播放器暴露「这一段真的播完了」回调；鲸屿
 * `PetAvatarRenderer.play()` 的 resolve 时机是**新画面已上屏**（零黑帧承诺），
 * **不是播完**。V2-P2-11D 把 ended 下沉为 `VideoHandle.onEnded` 抽象层
 * （webm 走 DOM 原生 `ended`、sprite 走末帧到达），并由
 * `ended.ts` 统一落地 dsh-pet 的三条次序纪律（只认前台 / 世代号丢弃迟到 /
 * 回执先于 return），本文件只负责**续播执行**。
 *
 * ⚠️ 口径提醒：`decideScriptCue` 是**纯决策**（移植 dsh-pet cues.ts 结构）；
 * `handleScriptEnded` 是把决策落到 `playById` / `replayCurrent` / idle 的执行壳，
 * 属鲸屿编排层（dsh-pet 侧对应 `animation.ts` 的 DOM 操作，不在本包职责内）。
 */
import type { PetActionScript, PetAvatarClip, PetAvatarManifest } from '@workbench/shared-protocol';

// ═══════════════════════════════════════════════════════════════════════════
// 1. 动作去重（移植 dsh-pet pickers.ts 三层语义）
// ═══════════════════════════════════════════════════════════════════════════

/** 去重来源：'distinct' = 成功避开当前正播项；'fallback' = 排除后候选池为空，已退回原池。 */
export type PickSource = 'distinct' | 'fallback';

export interface DistinctPick<T> {
  item: T;
  source: PickSource;
}

export interface PickOptions<T> {
  /** 随机源；缺省 `Math.random`。注入后行为完全确定，便于单测。 */
  rng?: () => number;
  /** 相等判定；缺省用 `===`。对象类型需显式传入（如按 clipId / scriptId 比较）。 */
  equals?: (a: T, b: T) => boolean;
}

/**
 * 等概率去重抽（dsh-pet `pick(pool, exclude)` 语义）。
 *
 * 三层纪律照搬：① 排除当前正播项 → ② 排除后池空则**退回原池**（宁可重复也不返回 undefined）
 * → ③ 原池本身为空才返回 null（dsh-pet 假定池非空，鲸屿要 null 安全）。
 */
export function pickDistinct<T>(
  pool: readonly T[],
  current: T | null | undefined,
  options: PickOptions<T> = {},
): DistinctPick<T> | null {
  if (pool.length === 0) return null;
  const equals = options.equals ?? ((a: T, b: T) => a === b);
  const rng = options.rng ?? Math.random;
  const rest = current === null || current === undefined ? pool : pool.filter((item) => !equals(item, current));
  const source: PickSource = rest.length === 0 ? 'fallback' : 'distinct';
  const src = rest.length === 0 ? pool : rest;
  const index = Math.min(src.length - 1, Math.floor(rng() * src.length));
  return { item: src[index]!, source };
}

/**
 * 按权重去重抽（dsh-pet `pickCategoryAction`「先按权重选分类、类内去重抽」的合并版）。
 *
 * 权重口径与 `pickAmbient` 一致：全为 0 时退回等概率（与 `WebmVideoRenderer.pickClip` 同款兜底），
 * 避免「权重配错就完全不播」。
 */
export function pickWeightedDistinct<T>(
  pool: readonly T[],
  current: T | null | undefined,
  options: PickOptions<T> & { weightOf: (item: T) => number },
): DistinctPick<T> | null {
  if (pool.length === 0) return null;
  const equals = options.equals ?? ((a: T, b: T) => a === b);
  const rng = options.rng ?? Math.random;
  const rest = current === null || current === undefined ? pool : pool.filter((item) => !equals(item, current));
  const source: PickSource = rest.length === 0 ? 'fallback' : 'distinct';
  const src = rest.length === 0 ? pool : rest;

  const total = src.reduce((sum, item) => sum + Math.max(0, options.weightOf(item)), 0);
  if (total <= 0) {
    const index = Math.min(src.length - 1, Math.floor(rng() * src.length));
    return { item: src[index]!, source };
  }
  let roll = rng() * total;
  for (const item of src) {
    roll -= Math.max(0, options.weightOf(item));
    if (roll <= 0) return { item, source };
  }
  return { item: src[src.length - 1]!, source };
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. per-action 冷却（鲸屿自研扩展；dsh-pet 无对应实现）
// ═══════════════════════════════════════════════════════════════════════════

export interface ActionCooldownTable {
  /** 该动作此刻是否处于冷却中（冷却窗口从「开始播放」起算）。 */
  isCoolingDown(actionId: string, now: number): boolean;
  /** 标记一次播放；cooldownMs 为 0 表示不进入冷却（仍记录，便于观测）。 */
  markPlayed(actionId: string, now: number, cooldownMs: number): void;
  /** 清理已过期的条目，避免长跑内存增长。 */
  prune(now: number): void;
  /** 当前记录的条目数。 */
  readonly size: number;
}

/**
 * 冷却表：按动作 id 记录「上次开始播放的时刻」。
 *
 * 冷却窗口 = `now - lastPlayedAt < cooldownMs`；`cooldownMs = 0` 表示永不冷却
 * （与 `PetActionScript.cooldownMs` 的契约默认值一致）。
 */
export function createActionCooldownTable(): ActionCooldownTable {
  const entries = new Map<string, { lastPlayedAt: number; cooldownMs: number }>();
  return {
    isCoolingDown(actionId: string, now: number): boolean {
      const entry = entries.get(actionId);
      if (entry === undefined) return false;
      if (entry.cooldownMs <= 0) return false;
      return now - entry.lastPlayedAt < entry.cooldownMs;
    },
    markPlayed(actionId: string, now: number, cooldownMs: number): void {
      entries.set(actionId, { lastPlayedAt: now, cooldownMs: Math.max(0, cooldownMs) });
    },
    prune(now: number): void {
      for (const [id, entry] of entries) {
        if (now - entry.lastPlayedAt >= entry.cooldownMs) entries.delete(id);
      }
    },
    get size(): number {
      return entries.size;
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. 剧本选择与续播决策（移植 dsh-pet cues.ts 的纯决策结构）
// ═══════════════════════════════════════════════════════════════════════════

/** 剧本播完之后该走哪条分支。 */
export type ScriptCue =
  | { kind: 'ignore' }
  | { kind: 'continue-loop' }
  | { kind: 'advance'; scriptId: string }
  | { kind: 'fallback'; scriptId: string }
  | { kind: 'idle' }
  | { kind: 'random' };

export interface ScriptCueInput {
  /** 刚播完（或刚结束）的剧本。 */
  script: PetActionScript | null;
  /** 剧本全集，用于找下一段 / 回退目标。 */
  scripts: readonly PetActionScript[];
}

/**
 * 决定剧本播完之后进哪条分支（纯决策，不碰 DOM、不读时钟、不上报回执）。
 *
 * 映射到 `PetActionScript.kind`：
 * - `LOOP` → continue-loop（循环段意外结束就继续循环）
 * - `ENTER` → 找同 `actionState` 的 `LOOP` 剧本接力（睡眠三段 start→loop→end 的骨架）
 * - `EVENT` → 同 `actionState` 的其他剧本轮换（dsh-pet work-rotate 思想）
 * - `EXIT` / `ONE_SHOT` / `DIRECTIONAL` → idle
 */
export function decideScriptCue(input: ScriptCueInput): ScriptCue {
  const { script, scripts } = input;
  if (script === null) return { kind: 'random' };
  if (script.kind === 'LOOP') return { kind: 'continue-loop' };
  if (script.kind === 'ENTER') {
    const loop = scripts.find(
      (s) => s.actionState === script.actionState && s.kind === 'LOOP' && s.scriptId !== script.scriptId,
    );
    return loop === undefined ? { kind: 'idle' } : { kind: 'advance', scriptId: loop.scriptId };
  }
  if (script.kind === 'EVENT') {
    const rotate = scripts.find(
      (s) => s.actionState === script.actionState && s.scriptId !== script.scriptId && s.reviewStatus !== 'rejected',
    );
    return rotate === undefined ? { kind: 'idle' } : { kind: 'advance', scriptId: rotate.scriptId };
  }
  return { kind: 'idle' };
}

export interface SelectScriptInput {
  /** 剧本全集。 */
  scripts: readonly PetActionScript[];
  /** 真实软件事件名（如 'danmaku' / 'click' / 'rice_level'），不是剧情描述。 */
  event: string;
  /** 当前时刻（冷却窗口判定用）。 */
  now: number;
  /** 当前正在播放的剧本 id（去重用）。 */
  currentScriptId?: string | null;
  /** 冷却表。 */
  cooldown: ActionCooldownTable;
  rng?: () => number;
  /** 强制忽略冷却与去重（用户显式点播）。 */
  force?: boolean;
}

export type SelectScriptSource = 'selected' | 'relaxed';

export interface SelectScriptResult {
  script: PetActionScript;
  /** 'selected' = 严格档命中（既不在冷却、也不是当前项）；'relaxed' = 走了逐级放宽。 */
  source: SelectScriptSource;
}

/**
 * 按事件选一个剧本：事件匹配 → 冷却过滤 → 去重 → 按权重抽。
 *
 * 多维过滤被筛空时**逐级放宽**（dsh-pet「池空退回原池」精神在多维过滤下的推广）：
 * 先放宽去重 → 再放宽冷却 → 最后全量。放宽结果标记 `source: 'relaxed'`，便于观测与测试。
 */
export function selectScript(input: SelectScriptInput): SelectScriptResult | null {
  const { scripts, event, now, cooldown } = input;
  const force = input.force === true;
  const matches = scripts.filter((s) => {
    if (s.reviewStatus === 'rejected') return false;
    if (s.trigger.event !== event) return false;
    if (s.trigger.regex !== undefined && s.trigger.regex !== '') {
      try {
        return new RegExp(s.trigger.regex).test(event);
      } catch {
        return false; // 非法正则一律不匹配，不抛错打断运行时
      }
    }
    return true;
  });
  if (matches.length === 0) return null;

  const byId = (a: PetActionScript, b: PetActionScript): boolean => a.scriptId === b.scriptId;
  const notCooling = matches.filter((s) => !cooldown.isCoolingDown(s.scriptId, now));
  const notCurrent = matches.filter((s) => s.scriptId !== input.currentScriptId);

  // 逐级放宽：严格档（既不在冷却、也不是当前项）命中算正常选中，其余档命中算放宽。
  const tiers: Array<{ items: PetActionScript[]; source: SelectScriptSource }> = force
    ? [{ items: matches, source: 'selected' }]
    : [
        { items: notCurrent.filter((s) => !cooldown.isCoolingDown(s.scriptId, now)), source: 'selected' },
        { items: notCurrent, source: 'relaxed' },
        { items: notCooling, source: 'relaxed' },
        { items: matches, source: 'relaxed' },
      ];

  for (const tier of tiers) {
    if (tier.items.length === 0) continue;
    const picked = pickWeightedDistinct(tier.items, null, {
      rng: input.rng,
      equals: byId,
      weightOf: (s) => s.weight,
    });
    if (picked === null) continue;
    return { script: picked.item, source: tier.source };
  }
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════
// 4. playScript 通道（触发式播放；「播完自动续播」待 renderer ended 回调落地）
// ═══════════════════════════════════════════════════════════════════════════

export interface ScriptPlayerDeps {
  /** 资产清单来源（角色切换会换清单，故用取值函数而非快照）。 */
  manifest: () => PetAvatarManifest | null;
  /**
   * 播放一段片段；resolve = 新画面已上屏（零黑帧承诺），**不是播完**。
   *
   * 第二个参数带上剧本本体：宿主据此判断「当前片段是不是剧本片段」——
   * 只有剧本片段播完才触发剧本续播，氛围链片段播完不得误触发。
   */
  playClip: (clip: PetAvatarClip, script: PetActionScript) => Promise<void>;
  cooldown: ActionCooldownTable;
  /** 当前时刻（冷却窗口判定用）。 */
  now: () => number;
  rng?: () => number;
}

export interface ScriptPlayer {
  /** 按真实事件触发一个剧本并播放；无匹配剧本或片段缺失时返回 null。 */
  trigger(event: string, options?: { force?: boolean }): Promise<PetActionScript | null>;
  /**
   * 按 scriptId 直接播放一个剧本（续播决策的 advance / fallback 分支用）。
   *
   * 与 `trigger` 的区别：**不经过事件匹配、冷却过滤与去重**——
   * 续播是上一段的既定后继，不是新的随机选择。
   */
  playById(scriptId: string): Promise<PetActionScript | null>;
  /** 重播当前剧本（LOOP 段意外结束时的 continue-loop 分支用）。 */
  replayCurrent(): Promise<PetActionScript | null>;
  /** 剧本播完后的续播决策（纯决策）。 */
  cueAfterEnded(script: PetActionScript | null): ScriptCue;
  /** 当前正在播放的剧本（无则 null）——供续播决策取「刚播完的是哪个剧本」。 */
  currentScript(): PetActionScript | null;
  /** 最近一次成功触发的剧本 id。 */
  readonly lastScriptId: string | null;
  /** 最近一次失败原因（如实回填，不吞掉）。 */
  readonly lastError: string | null;
}

/**
 * 动作剧本播放器：把「事件 → 选剧本 → 找片段 → 播放 → 记冷却」串成一条通道。
 *
 * 冷却从**开始播放**起算（playClip resolve 即已上屏），不是从播完起算。
 */
export function createScriptPlayer(deps: ScriptPlayerDeps): ScriptPlayer {
  let lastScriptId: string | null = null;
  let lastError: string | null = null;

  /**
   * 槽位内取片段：给了 clipId 就精确命中，否则取首个。
   *
   * 用于 `fallback`（回退策略允许点名具体片段）。
   */
  const clipInSlot = (
    manifest: PetAvatarManifest,
    actionState: string,
    clipId?: string,
  ): PetAvatarClip | null => {
    const slot = manifest.actions.find((a) => a.actionState === actionState);
    if (slot === undefined) return null;
    if (clipId !== undefined) {
      const matched = slot.clips.find((c) => c.clipId === clipId);
      if (matched !== undefined) return matched;
    }
    return slot.clips[0] ?? null;
  };

  /**
   * 按剧本选片段：**优先按剧本的 segmentRole 精确命中**（分段接力）。
   *
   * ★ 背景（V2-P2-11E 睡眠三段）：start / loop / end 三段同属一个语义槽位，
   *   靠「取槽位首个 clip」无法区分三段——必须显式标段。
   * ★ 缺省（剧本无 segmentRole）→ 取槽位首个 clip，与既有行为**逐位一致**。
   */
  const clipOf = (manifest: PetAvatarManifest, script: PetActionScript): PetAvatarClip | null => {
    const slot = manifest.actions.find((a) => a.actionState === script.actionState);
    if (slot === undefined) return null;
    if (script.segmentRole !== undefined) {
      const matched = slot.clips.find((c) => c.segmentRole === script.segmentRole);
      if (matched !== undefined) return matched;
    }
    return slot.clips[0] ?? null;
  };

  /** 播放一个已选定的剧本（trigger / playById / replayCurrent 共用同一条路径）。 */
  const playScript = async (script: PetActionScript): Promise<PetActionScript | null> => {
    const manifest = deps.manifest();
    if (manifest === null) {
      lastError = 'no-manifest';
      return null;
    }
    let clip = clipOf(manifest, script);
    if (clip === null && script.fallback !== undefined) {
      clip = clipInSlot(manifest, script.fallback.actionState, script.fallback.clipId);
      if (clip !== null) lastError = 'fallback-used';
    }
    if (clip === null) {
      lastError = 'no-clip';
      return null;
    }
    try {
      // 必须复制后再改 loop：直接改会污染清单里的 clip 对象。
      await deps.playClip({ ...clip, loop: script.kind === 'LOOP' }, script);
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      return null;
    }
    lastScriptId = script.scriptId;
    deps.cooldown.markPlayed(script.scriptId, deps.now(), script.cooldownMs);
    return script;
  };

  return {
    async trigger(event: string, options: { force?: boolean } = {}): Promise<PetActionScript | null> {
      lastError = null;
      const manifest = deps.manifest();
      if (manifest === null) {
        lastError = 'no-manifest';
        return null;
      }
      const picked = selectScript({
        scripts: manifest.scripts,
        event,
        now: deps.now(),
        currentScriptId: lastScriptId,
        cooldown: deps.cooldown,
        rng: deps.rng,
        force: options.force === true,
      });
      if (picked === null) {
        lastError = 'no-script';
        return null;
      }
      return playScript(picked.script);
    },
    async playById(scriptId: string): Promise<PetActionScript | null> {
      lastError = null;
      const manifest = deps.manifest();
      if (manifest === null) {
        lastError = 'no-manifest';
        return null;
      }
      const script = manifest.scripts.find((s) => s.scriptId === scriptId);
      if (script === undefined) {
        lastError = 'no-script';
        return null;
      }
      return playScript(script);
    },
    async replayCurrent(): Promise<PetActionScript | null> {
      lastError = null;
      if (lastScriptId === null) {
        lastError = 'no-current';
        return null;
      }
      return this.playById(lastScriptId);
    },
    cueAfterEnded(script: PetActionScript | null): ScriptCue {
      return decideScriptCue({ script, scripts: deps.manifest()?.scripts ?? [] });
    },
    currentScript(): PetActionScript | null {
      if (lastScriptId === null) return null;
      return deps.manifest()?.scripts.find((s) => s.scriptId === lastScriptId) ?? null;
    },
    get lastScriptId(): string | null {
      return lastScriptId;
    },
    get lastError(): string | null {
      return lastError;
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 5. 「片段真的播完了」的续播执行（V2-P2-11D）
// ═══════════════════════════════════════════════════════════════════════════

/** 续播执行的结果（便于观测与单测断言）。 */
export type ScriptContinuationOutcome =
  /** 当前片段不是剧本片段（如氛围链片段）→ 不做任何续播 */
  | 'none'
  /** 已推进到下一个剧本（advance / fallback 分支） */
  | 'advanced'
  /** 已重播当前剧本（continue-loop 分支） */
  | 'replayed'
  /** 已回到 idle */
  | 'idle';

export interface ScriptEndedHandlerDeps {
  /**
   * 当前正在播的**剧本** id。
   *
   * 返回 null 表示「当前片段不是剧本片段」（氛围链片段、巡逻片段等），
   * 此时**不得**触发任何剧本续播——否则氛围动画播完会误拉起剧本。
   */
  currentScriptId: () => string | null;
  /** 剧本播放器。 */
  player: ScriptPlayer;
  /** 回到 idle（宿主侧的 `safePlayAction('idle')`）。 */
  playIdle: () => void;
}

/**
 * 「这一段真的播完了」→ 按纯决策结果续播（dsh-pet `cues.ts` 的执行侧）。
 *
 * 决策仍由 `decideScriptCue` 给出（纯函数、可单测），本函数只负责执行：
 * - `advance` / `fallback` → `playById`（**不经过事件匹配 / 冷却 / 去重**）
 * - `continue-loop` → `replayCurrent`
 * - `idle` → 回调宿主回到 idle
 * - `ignore` / `random` → 不动作
 *
 * ★ 与 dsh-pet 的差异：dsh-pet 在 `animation.ts` 里直接操作 DOM；
 * 鲸屿把 DOM 动作留给宿主（`playIdle` 回调），本包保持无 DOM 依赖、可单测。
 */
export async function handleScriptEnded(deps: ScriptEndedHandlerDeps): Promise<ScriptContinuationOutcome> {
  if (deps.currentScriptId() === null) return 'none';
  const cue = deps.player.cueAfterEnded(deps.player.currentScript());
  switch (cue.kind) {
    case 'advance':
    case 'fallback':
      // 目标剧本缺片段时 playById 返回 null → 如实报告「没接上」，不谎报已推进
      return (await deps.player.playById(cue.scriptId)) === null ? 'none' : 'advanced';
    case 'continue-loop':
      return (await deps.player.replayCurrent()) === null ? 'none' : 'replayed';
    case 'idle':
      deps.playIdle();
      return 'idle';
    case 'ignore':
    case 'random':
      return 'none';
  }
}
