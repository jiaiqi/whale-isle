import { describe, expect, it } from 'vitest';
import {
  PetActionScriptSchema,
  PetAvatarManifestSchema,
  type PetActionScript,
  type PetAvatarClip,
  type PetAvatarManifest,
} from '@workbench/shared-protocol';
import {
  createActionCooldownTable,
  createScriptPlayer,
  decideScriptCue,
  handleScriptEnded,
  pickDistinct,
  pickWeightedDistinct,
  selectScript,
} from './action-runtime';

/**
 * [SIMULATION] V2-P2-11C 动作运行时三件套：
 * 去重（移植 dsh-pet pickers.ts 三层语义）／冷却（鲸屿自研）／剧本选择与续播决策（移植 cues.ts 结构）
 */

const script = (over: Partial<PetActionScript> = {}): PetActionScript =>
  PetActionScriptSchema.parse({
    scriptId: 's1',
    characterId: 'char_gemini_astral',
    actionState: 'idle',
    kind: 'ONE_SHOT',
    semantic: '测试动作',
    trigger: { event: 'danmaku', conditions: [] },
    timeline: { durationMs: 1000, fps: 24, keyframes: [] },
    ...over,
  });

const clip = (clipId: string): PetAvatarClip =>
  ({ clipId, webmPath: `webm/${clipId}.webm`, loop: true, playbackRate: 1, fps: 24, weight: 1 }) as PetAvatarClip;

const manifestOf = (
  scripts: PetActionScript[],
  actions: Array<{ actionState: string; clips: PetAvatarClip[] }> = [
    { actionState: 'idle', clips: [clip('idle-1')] },
  ],
): PetAvatarManifest =>
  PetAvatarManifestSchema.parse({
    petId: 'gemini-astral',
    renderer: 'webm-alpha',
    licenseScope: 'COMMERCIAL_READY',
    actions,
    scripts,
  });

// ─────────────────────────────────────────────────────────────────────────
// 1. 动作去重（移植 dsh-pet pickers.ts:10-15,31-37）
// ─────────────────────────────────────────────────────────────────────────
describe('pickDistinct：动作去重（dsh-pet 三层语义）', () => {
  it('排除当前正播项', () => {
    const pool = ['a', 'b', 'c'];
    const picked = pickDistinct(pool, 'a', { rng: () => 0 });
    expect(picked?.item).toBe('b');
    expect(picked?.source).toBe('distinct');
  });

  it('候选池被排除空时退回原池（宁可重复也不返回 undefined）', () => {
    const picked = pickDistinct(['a'], 'a', { rng: () => 0 });
    expect(picked?.item).toBe('a');
    expect(picked?.source).toBe('fallback');
  });

  it('原池本身为空返回 null（dsh-pet 假定池非空，鲸屿要 null 安全）', () => {
    expect(pickDistinct([], 'a')).toBeNull();
    expect(pickDistinct([], null)).toBeNull();
  });

  it('无当前项时全池参与', () => {
    expect(pickDistinct(['a', 'b'], null, { rng: () => 0 })?.item).toBe('a');
    expect(pickDistinct(['a', 'b'], undefined, { rng: () => 0 })?.item).toBe('a');
  });

  it('对象池需显式 equals（按 clipId 比较而非引用）', () => {
    const pool = [{ clipId: 'a' }, { clipId: 'b' }];
    const picked = pickDistinct(pool, { clipId: 'a' }, {
      rng: () => 0,
      equals: (x, y) => x.clipId === y.clipId,
    });
    expect(picked?.item.clipId).toBe('b');
  });
});

describe('pickWeightedDistinct：按权重去重抽', () => {
  const weighted = (id: string, weight: number) => ({ id, weight });

  it('权重决定命中概率；rng 注入后完全确定', () => {
    const pool = [weighted('a', 1), weighted('b', 99)];
    expect(pickWeightedDistinct(pool, null, { rng: () => 0, weightOf: (x) => x.weight })?.item.id).toBe('a');
    expect(pickWeightedDistinct(pool, null, { rng: () => 0.5, weightOf: (x) => x.weight })?.item.id).toBe('b');
  });

  it('去重优先于权重：当前项被排除', () => {
    const pool = [weighted('a', 100), weighted('b', 1)];
    const picked = pickWeightedDistinct(pool, weighted('a', 100), {
      rng: () => 0,
      weightOf: (x) => x.weight,
      equals: (x, y) => x.id === y.id,
    });
    expect(picked?.item.id).toBe('b');
    expect(picked?.source).toBe('distinct');
  });

  it('排除后池空退回原池（source=fallback）', () => {
    const picked = pickWeightedDistinct([weighted('a', 1)], weighted('a', 1), {
      rng: () => 0,
      weightOf: (x) => x.weight,
      equals: (x, y) => x.id === y.id,
    });
    expect(picked?.item.id).toBe('a');
    expect(picked?.source).toBe('fallback');
  });

  it('全为 0 权重退回等概率（权重配错不导致完全不播）', () => {
    const pool = [weighted('a', 0), weighted('b', 0)];
    expect(pickWeightedDistinct(pool, null, { rng: () => 0, weightOf: (x) => x.weight })?.item.id).toBe('a');
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 2. per-action 冷却（鲸屿自研扩展；dsh-pet 无对应实现）
// ─────────────────────────────────────────────────────────────────────────
describe('createActionCooldownTable：per-action 冷却', () => {
  it('从未播放过 → 不冷却', () => {
    const table = createActionCooldownTable();
    expect(table.isCoolingDown('a', 1_000)).toBe(false);
  });

  it('播放后在冷却窗口内 → 冷却中', () => {
    const table = createActionCooldownTable();
    table.markPlayed('a', 1_000, 5_000);
    expect(table.isCoolingDown('a', 1_000)).toBe(true);
    expect(table.isCoolingDown('a', 5_999)).toBe(true);
  });

  it('窗口过后 → 不再冷却', () => {
    const table = createActionCooldownTable();
    table.markPlayed('a', 1_000, 5_000);
    expect(table.isCoolingDown('a', 6_000)).toBe(false);
    expect(table.isCoolingDown('a', 99_999)).toBe(false);
  });

  it('cooldownMs=0 → 永不冷却（与契约默认值一致）', () => {
    const table = createActionCooldownTable();
    table.markPlayed('a', 1_000, 0);
    expect(table.isCoolingDown('a', 1_001)).toBe(false);
  });

  it('冷却按动作 id 独立互不影响', () => {
    const table = createActionCooldownTable();
    table.markPlayed('a', 1_000, 5_000);
    expect(table.isCoolingDown('b', 1_001)).toBe(false);
  });

  it('prune 清理过期条目', () => {
    const table = createActionCooldownTable();
    table.markPlayed('a', 1_000, 5_000);
    table.markPlayed('b', 1_000, 60_000);
    expect(table.size).toBe(2);
    table.prune(10_000);
    expect(table.size).toBe(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 3. 剧本选择与续播决策（移植 dsh-pet cues.ts 的纯决策结构）
// ─────────────────────────────────────────────────────────────────────────
describe('decideScriptCue：剧本续播决策', () => {
  it('无剧本 → random', () => {
    expect(decideScriptCue({ script: null, scripts: [] })).toEqual({ kind: 'random' });
  });

  it('LOOP 段意外结束 → continue-loop', () => {
    expect(decideScriptCue({ script: script({ kind: 'LOOP' }), scripts: [] })).toEqual({ kind: 'continue-loop' });
  });

  it('ENTER 段播完 → advance 到同 actionState 的 LOOP 段（三段接力骨架）', () => {
    const enter = script({ scriptId: 'sleep-start', kind: 'ENTER', actionState: 'sleep' });
    const loop = script({ scriptId: 'sleep-loop', kind: 'LOOP', actionState: 'sleep' });
    expect(decideScriptCue({ script: enter, scripts: [enter, loop] })).toEqual({ kind: 'advance', scriptId: 'sleep-loop' });
  });

  it('ENTER 段无对应 LOOP → idle', () => {
    const enter = script({ scriptId: 'sleep-start', kind: 'ENTER', actionState: 'sleep' });
    expect(decideScriptCue({ script: enter, scripts: [enter] })).toEqual({ kind: 'idle' });
  });

  it('EVENT 段播完 → 轮换到同 actionState 的其他剧本', () => {
    const first = script({ scriptId: 'e1', kind: 'EVENT', actionState: 'work' });
    const second = script({ scriptId: 'e2', kind: 'EVENT', actionState: 'work' });
    expect(decideScriptCue({ script: first, scripts: [first, second] })).toEqual({ kind: 'advance', scriptId: 'e2' });
  });

  it('ONE_SHOT / EXIT / DIRECTIONAL 播完 → idle', () => {
    expect(decideScriptCue({ script: script({ kind: 'ONE_SHOT' }), scripts: [] })).toEqual({ kind: 'idle' });
    expect(decideScriptCue({ script: script({ kind: 'EXIT' }), scripts: [] })).toEqual({ kind: 'idle' });
    expect(decideScriptCue({ script: script({ kind: 'DIRECTIONAL' }), scripts: [] })).toEqual({ kind: 'idle' });
  });
});

describe('selectScript：按事件选剧本', () => {
  it('按 trigger.event 匹配', () => {
    const table = createActionCooldownTable();
    const danmaku = script({ scriptId: 'd1', trigger: { event: 'danmaku', conditions: [] } });
    const click = script({ scriptId: 'c1', trigger: { event: 'click', conditions: [] } });
    expect(selectScript({ scripts: [danmaku, click], event: 'danmaku', now: 0, cooldown: table })?.script.scriptId).toBe('d1');
    expect(selectScript({ scripts: [danmaku, click], event: 'click', now: 0, cooldown: table })?.script.scriptId).toBe('c1');
  });

  it('已否决（rejected）的剧本永不参与', () => {
    const table = createActionCooldownTable();
    const rejected = script({ scriptId: 'r1', reviewStatus: 'rejected' });
    expect(selectScript({ scripts: [rejected], event: 'danmaku', now: 0, cooldown: table })).toBeNull();
  });

  it('冷却中的剧本被过滤', () => {
    const table = createActionCooldownTable();
    const a = script({ scriptId: 'a' });
    table.markPlayed('a', 1_000, 5_000);
    expect(selectScript({ scripts: [a], event: 'danmaku', now: 2_000, cooldown: table })?.source).toBe('relaxed');
  });

  it('多维筛空时逐级放宽（先放宽去重，再放宽冷却）', () => {
    const table = createActionCooldownTable();
    const a = script({ scriptId: 'a' });
    table.markPlayed('a', 1_000, 5_000);
    // 冷却中 + 又是当前项 → 两级都空 → 仍能选出（source=relaxed）
    const picked = selectScript({ scripts: [a], event: 'danmaku', now: 2_000, currentScriptId: 'a', cooldown: table });
    expect(picked?.script.scriptId).toBe('a');
    expect(picked?.source).toBe('relaxed');
  });

  it('force 忽略冷却与去重', () => {
    const table = createActionCooldownTable();
    const a = script({ scriptId: 'a' });
    table.markPlayed('a', 1_000, 5_000);
    const picked = selectScript({ scripts: [a], event: 'danmaku', now: 2_000, currentScriptId: 'a', cooldown: table, force: true });
    expect(picked?.script.scriptId).toBe('a');
  });

  it('无匹配事件 → null', () => {
    const table = createActionCooldownTable();
    expect(selectScript({ scripts: [script()], event: 'other', now: 0, cooldown: table })).toBeNull();
  });

  it('非法正则不抛错，一律不匹配', () => {
    const table = createActionCooldownTable();
    const bad = script({ scriptId: 'bad', trigger: { event: 'danmaku', regex: '([', conditions: [] } });
    expect(selectScript({ scripts: [bad], event: 'danmaku', now: 0, cooldown: table })).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 4. playScript 通道
// ─────────────────────────────────────────────────────────────────────────
describe('createScriptPlayer：playScript 通道', () => {
  it('触发事件 → 选剧本 → 找片段 → 播放 → 记冷却', async () => {
    const table = createActionCooldownTable();
    const played: Array<{ clipId: string; loop: boolean }> = [];
    const player = createScriptPlayer({
      manifest: () => manifestOf([script({ scriptId: 'd1', cooldownMs: 3_000 })]),
      playClip: async (c) => {
        played.push({ clipId: c.clipId, loop: c.loop });
      },
      cooldown: table,
      now: () => 1_000,
    });
    const result = await player.trigger('danmaku');
    expect(result?.scriptId).toBe('d1');
    expect(played).toEqual([{ clipId: 'idle-1', loop: false }]);
    expect(table.isCoolingDown('d1', 1_500)).toBe(true);
    expect(player.lastScriptId).toBe('d1');
  });

  it('LOOP 型剧本播放时 loop=true', async () => {
    const table = createActionCooldownTable();
    const played: boolean[] = [];
    const player = createScriptPlayer({
      manifest: () => manifestOf([script({ scriptId: 'l1', kind: 'LOOP' })]),
      playClip: async (c) => {
        played.push(c.loop);
      },
      cooldown: table,
      now: () => 0,
    });
    await player.trigger('danmaku');
    expect(played).toEqual([true]);
  });

  it('无匹配剧本 → null 且如实记录 lastError', async () => {
    const player = createScriptPlayer({
      manifest: () => manifestOf([]),
      playClip: async () => undefined,
      cooldown: createActionCooldownTable(),
      now: () => 0,
    });
    expect(await player.trigger('danmaku')).toBeNull();
    expect(player.lastError).toBe('no-script');
  });

  it('片段缺失 → 走 fallback；仍缺失则 lastError=no-clip', async () => {
    const table = createActionCooldownTable();
    const withFallback = createScriptPlayer({
      manifest: () => manifestOf([script({ scriptId: 'f1', actionState: 'missing', fallback: { actionState: 'idle' } })], [
        { actionState: 'idle', clips: [clip('idle-1')] },
      ]),
      playClip: async () => undefined,
      cooldown: table,
      now: () => 0,
    });
    expect((await withFallback.trigger('danmaku'))?.scriptId).toBe('f1');
    expect(withFallback.lastError).toBe('fallback-used');

    const noFallback = createScriptPlayer({
      manifest: () => manifestOf([script({ scriptId: 'f2', actionState: 'missing' })], [
        { actionState: 'idle', clips: [clip('idle-1')] },
      ]),
      playClip: async () => undefined,
      cooldown: createActionCooldownTable(),
      now: () => 0,
    });
    expect(await noFallback.trigger('danmaku')).toBeNull();
    expect(noFallback.lastError).toBe('no-clip');
  });

  it('fallback 点名 clipId → 精确命中该片段（V2-P2-11E）', async () => {
    const played: string[] = [];
    const player = createScriptPlayer({
      manifest: () => manifestOf(
        [script({ scriptId: 'f3', actionState: 'missing', fallback: { actionState: 'sleep_mute', clipId: '睡觉-起来' } })],
        [{ actionState: 'sleep_mute', clips: [clip('睡觉-循环'), clip('睡觉-起来')] }],
      ),
      playClip: async (c) => { played.push(c.clipId); },
      cooldown: createActionCooldownTable(),
      now: () => 0,
    });
    expect((await player.trigger('danmaku'))?.scriptId).toBe('f3');
    // 点名命中「睡觉-起来」而不是槽位首个「睡觉-循环」
    expect(played).toEqual(['睡觉-起来']);
    expect(player.lastError).toBe('fallback-used');
  });

  it('播放失败 → 不记冷却、lastError 如实回填', async () => {
    const table = createActionCooldownTable();
    const player = createScriptPlayer({
      manifest: () => manifestOf([script({ scriptId: 'x1', cooldownMs: 3_000 })]),
      playClip: async () => {
        throw new Error('CLIP_PLAY_FAILED');
      },
      cooldown: table,
      now: () => 1_000,
    });
    expect(await player.trigger('danmaku')).toBeNull();
    expect(player.lastError).toBe('CLIP_PLAY_FAILED');
    expect(table.isCoolingDown('x1', 1_100)).toBe(false);
  });

  it('playById：按 id 直播，不经事件匹配 / 冷却 / 去重', async () => {
    const table = createActionCooldownTable();
    const played: string[] = [];
    // 触发事件是 danmaku，但这里按 id 直接播另一个事件类型的剧本
    const other = script({ scriptId: 'other', trigger: { event: 'click', conditions: [] }, cooldownMs: 60_000 });
    const player = createScriptPlayer({
      manifest: () => manifestOf([other]),
      playClip: async (_c, s) => {
        played.push(s.scriptId);
      },
      cooldown: table,
      now: () => 1_000,
    });
    expect((await player.playById('other'))?.scriptId).toBe('other');
    expect(played).toEqual(['other']);
  });

  it('playById：id 不存在 / 无清单 → null 并如实记 lastError', async () => {
    const player = createScriptPlayer({
      manifest: () => manifestOf([script({ scriptId: 'a' })]),
      playClip: async () => undefined,
      cooldown: createActionCooldownTable(),
      now: () => 0,
    });
    expect(await player.playById('missing')).toBeNull();
    expect(player.lastError).toBe('no-script');

    const noManifest = createScriptPlayer({
      manifest: () => null,
      playClip: async () => undefined,
      cooldown: createActionCooldownTable(),
      now: () => 0,
    });
    expect(await noManifest.playById('a')).toBeNull();
    expect(noManifest.lastError).toBe('no-manifest');
  });

  it('replayCurrent：无当前剧本 → null + lastError=no-current', async () => {
    const player = createScriptPlayer({
      manifest: () => manifestOf([script({ scriptId: 'a' })]),
      playClip: async () => undefined,
      cooldown: createActionCooldownTable(),
      now: () => 0,
    });
    expect(await player.replayCurrent()).toBeNull();
    expect(player.lastError).toBe('no-current');
  });

  it('replayCurrent：重播当前剧本（LOOP 段续播用）', async () => {
    const played: string[] = [];
    const loop = script({ scriptId: 'loop-1', kind: 'LOOP' });
    const player = createScriptPlayer({
      manifest: () => manifestOf([loop]),
      playClip: async (_c, s) => {
        played.push(s.scriptId);
      },
      cooldown: createActionCooldownTable(),
      now: () => 0,
    });
    await player.trigger('danmaku');
    await player.replayCurrent();
    expect(played).toEqual(['loop-1', 'loop-1']);
  });

  it('currentScript：返回当前剧本；未触发过 → null', async () => {
    const player = createScriptPlayer({
      manifest: () => manifestOf([script({ scriptId: 'a' })]),
      playClip: async () => undefined,
      cooldown: createActionCooldownTable(),
      now: () => 0,
    });
    expect(player.currentScript()).toBeNull();
    await player.trigger('danmaku');
    expect(player.currentScript()?.scriptId).toBe('a');
  });

  it('cueAfterEnded 走纯决策', () => {
    const enter = script({ scriptId: 'sleep-start', kind: 'ENTER', actionState: 'sleep' });
    const loop = script({ scriptId: 'sleep-loop', kind: 'LOOP', actionState: 'sleep' });
    const player = createScriptPlayer({
      manifest: () => manifestOf([enter, loop]),
      playClip: async () => undefined,
      cooldown: createActionCooldownTable(),
      now: () => 0,
    });
    expect(player.cueAfterEnded(enter)).toEqual({ kind: 'advance', scriptId: 'sleep-loop' });
    expect(player.cueAfterEnded(null)).toEqual({ kind: 'random' });
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 5. 「片段真的播完了」的续播执行（V2-P2-11D）
// ─────────────────────────────────────────────────────────────────────────
describe('handleScriptEnded：播完自动续播', () => {
  const sleepActions = [
    { actionState: 'idle', clips: [clip('idle-1')] },
    { actionState: 'sleep_mute', clips: [clip('sleep-1')] },
  ];

  const build = (
    scripts: PetActionScript[],
    currentScriptId: string | null,
    actions: Array<{ actionState: string; clips: PetAvatarClip[] }> = sleepActions,
  ): {
    played: string[];
    idles: number;
    player: ReturnType<typeof createScriptPlayer>;
    run: () => Promise<string>;
  } => {
    const played: string[] = [];
    const idles = { count: 0 };
    const player = createScriptPlayer({
      manifest: () => manifestOf(scripts, actions),
      playClip: async (_c, s) => {
        played.push(s.scriptId);
      },
      cooldown: createActionCooldownTable(),
      now: () => 0,
      // 注入固定 rng → 多剧本同事件时的选择确定，用例不随机
      rng: () => 0,
    });
    return {
      played,
      get idles() {
        return idles.count;
      },
      player,
      run: () =>
        handleScriptEnded({
          currentScriptId: () => currentScriptId,
          player,
          playIdle: () => {
            idles.count += 1;
          },
        }),
    };
  };

  it('当前片段不是剧本片段（氛围链）→ 不触发任何续播', async () => {
    const enter = script({ scriptId: 'sleep-start', kind: 'ENTER', actionState: 'sleep_mute' });
    const loop = script({ scriptId: 'sleep-loop', kind: 'LOOP', actionState: 'sleep_mute' });
    const h = build([enter, loop], null);
    expect(await h.run()).toBe('none');
    expect(h.played).toEqual([]);
    expect(h.idles).toBe(0);
  });

  it('ENTER 段播完 → advance 到 LOOP 段（睡眠三段接力）', async () => {
    // 触发事件各不相同 → 选择确定，不受随机权重影响
    const enter = script({ scriptId: 'sleep-start', kind: 'ENTER', actionState: 'sleep_mute', trigger: { event: 'sleep_enter', conditions: [] } });
    const loop = script({ scriptId: 'sleep-loop', kind: 'LOOP', actionState: 'sleep_mute', trigger: { event: 'sleep_loop', conditions: [] } });
    const h = build([enter, loop], 'sleep-start');
    await h.player.trigger('sleep_enter'); // 先播 ENTER 段
    expect(h.played).toEqual(['sleep-start']);
    expect(await h.run()).toBe('advanced');
    expect(h.played).toEqual(['sleep-start', 'sleep-loop']);
  });

  it('LOOP 段播完 → 重播当前剧本', async () => {
    const loop = script({ scriptId: 'sleep-loop', kind: 'LOOP', actionState: 'sleep_mute' });
    const h = build([loop], 'sleep-loop');
    await h.player.trigger('danmaku'); // 先播 LOOP 段
    expect(await h.run()).toBe('replayed');
    expect(h.played).toEqual(['sleep-loop', 'sleep-loop']);
  });

  it('ONE_SHOT 段播完 → 回到 idle', async () => {
    const one = script({ scriptId: 'one', kind: 'ONE_SHOT' });
    const h = build([one], 'one');
    await h.player.trigger('danmaku');
    expect(await h.run()).toBe('idle');
    expect(h.idles).toBe(1);
  });

  it('EVENT 段无同类可轮换 → 回到 idle', async () => {
    const evt = script({ scriptId: 'evt', kind: 'EVENT', actionState: 'idle' });
    const h = build([evt], 'evt');
    await h.player.trigger('danmaku');
    expect(await h.run()).toBe('idle');
    expect(h.idles).toBe(1);
  });

  it('续播目标缺片段 → 如实报告未接上（none），不谎报已推进', async () => {
    // ENTER 段靠 fallback 落到 idle 片段能播；它要 advance 到的 LOOP 段
    // 与之同 actionState（sleep_mute）却没有片段也没有 fallback → 接不上
    const enter = script({
      scriptId: 'enter-1',
      kind: 'ENTER',
      actionState: 'sleep_mute',
      fallback: { actionState: 'idle' },
      trigger: { event: 'danmaku', conditions: [] },
    });
    const loop = script({
      scriptId: 'loop-1',
      kind: 'LOOP',
      actionState: 'sleep_mute',
      trigger: { event: 'sleep_loop', conditions: [] },
    });
    const h = build([enter, loop], 'enter-1', [{ actionState: 'idle', clips: [clip('idle-1')] }]);
    await h.player.trigger('danmaku');
    expect(h.played).toEqual(['enter-1']);
    expect(await h.run()).toBe('none');
    expect(h.idles).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 6. segment 感知的片段选择（V2-P2-11E 睡眠三段）
// ─────────────────────────────────────────────────────────────────────────
describe('segmentRole：分段接力的片段选择', () => {
  /** 睡眠三段槽位：loop 段排首位（weight 1），start/end 段 weight 0。 */
  const sleepManifest = (): PetAvatarManifest =>
    manifestOf(
      [
        script({ scriptId: 'sleep-start', kind: 'ENTER', segmentRole: 'start', actionState: 'sleep_mute' }),
        script({ scriptId: 'sleep-loop', kind: 'LOOP', segmentRole: 'loop', actionState: 'sleep_mute' }),
        script({ scriptId: 'sleep-end', kind: 'EXIT', segmentRole: 'end', actionState: 'sleep_mute' }),
      ],
      [
        {
          actionState: 'sleep_mute',
          clips: [
            { ...clip('睡觉-循环'), segmentRole: 'loop', kind: 'LOOP' },
            { ...clip('睡觉-开始'), segmentRole: 'start', kind: 'ENTER', loop: false, weight: 0 },
            { ...clip('睡觉-起来'), segmentRole: 'end', kind: 'EXIT', loop: false, weight: 0 },
          ],
        },
      ],
    );

  const playerOf = (manifest: PetAvatarManifest, played: string[]): ReturnType<typeof createScriptPlayer> =>
    createScriptPlayer({
      manifest: () => manifest,
      playClip: async (c) => {
        played.push(c.clipId);
      },
      cooldown: createActionCooldownTable(),
      now: () => 0,
    });

  it('按剧本 segmentRole 精确选中对应片段（三段各归其位）', async () => {
    const played: string[] = [];
    const player = playerOf(sleepManifest(), played);
    await player.playById('sleep-start');
    await player.playById('sleep-loop');
    await player.playById('sleep-end');
    expect(played).toEqual(['睡觉-开始', '睡觉-循环', '睡觉-起来']);
  });

  it('剧本无 segmentRole → 取槽位首个片段（既有行为逐位不变）', async () => {
    const played: string[] = [];
    const manifest = manifestOf([script({ scriptId: 'plain', actionState: 'sleep_mute' })], [
      {
        actionState: 'sleep_mute',
        clips: [
          { ...clip('睡觉-循环'), segmentRole: 'loop' },
          { ...clip('睡觉-开始'), segmentRole: 'start' },
        ],
      },
    ]);
    await playerOf(manifest, played).playById('plain');
    expect(played).toEqual(['睡觉-循环']);
  });

  it('槽位内没有该 segmentRole 的片段 → 回落到槽位首个片段（不报错）', async () => {
    const played: string[] = [];
    const manifest = manifestOf([script({ scriptId: 's', segmentRole: 'end', actionState: 'sleep_mute' })], [
      {
        actionState: 'sleep_mute',
        clips: [{ ...clip('睡觉-循环'), segmentRole: 'loop' }],
      },
    ]);
    await playerOf(manifest, played).playById('s');
    expect(played).toEqual(['睡觉-循环']);
  });

  it('三段同槽位 → ENTER 段播完能按同 actionState 找到 LOOP 段接力', () => {
    const manifest = sleepManifest();
    const enter = manifest.scripts.find((s) => s.scriptId === 'sleep-start');
    const loop = manifest.scripts.find((s) => s.scriptId === 'sleep-loop');
    expect(enter?.actionState).toBe(loop?.actionState);
    expect(decideScriptCue({ script: enter ?? null, scripts: manifest.scripts })).toEqual({
      kind: 'advance',
      scriptId: 'sleep-loop',
    });
  });
});
