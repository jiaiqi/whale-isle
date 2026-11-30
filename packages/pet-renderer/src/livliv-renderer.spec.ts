/**
 * V2-P3-10C：LivLiveRenderer 单元测试。
 *
 * 策略：SDK Player 经 `LivlivPlayerFactory` 注入（本包无 DOM lib）——Fake Player 记录全部调用并
 * 可手工喳帧（onFrame），验证：装载契约、报告面（renderReady/capabilities/parameterRange 过滤）、
 * 动作映射（act/setExpression/setAway/away 特判）、包络完成（completed/interrupted）、
 * applyCommand 三通道路由、失败保旧与画布复用（dispose 不 release）。
 */
import { describe, expect, it } from 'vitest';
import { PetAvatarManifestSchema } from '@workbench/shared-protocol';
import { LivLiveRenderer } from './livliv-renderer';
import type { LivlivPlayerFactory, LivlivPlayerLike, LivlivPose, MeshRendererHost } from './types';

const HREF = '/models/p01.livliv';
const SHA = 'a'.repeat(64);

const MANIFEST = PetAvatarManifestSchema.parse({
  petId: 'livliv-poc',
  renderer: 'livliv',
  licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
  width: 360,
  height: 520,
  assetVersion: 'v1',
  meshModel: {
    kind: 'livliv',
    formatVersion: 4,
    packagePath: HREF,
    sha256: SHA,
    motions: [
      { motionId: 'happy_maid', triggerKind: 'action', triggerId: 'nod' },
      { motionId: 'sleep_mute', triggerKind: 'action', triggerId: 'away' },
      { motionId: 'thinking_tail_wag', triggerKind: 'expression', triggerId: 'shy' },
    ],
  },
  actions: [{ actionState: 'idle', clips: [{ clipId: 'idle-1', webmPath: 'assets/x/idle-1.webm' }] }],
});

const RANGES: Record<string, [number, number]> = {
  angleX: [-30, 30],
  eyeLOpen: [0, 1],
  mouthOpen: [0, 1],
  notARealParam: [0, 1], // 未登记参数 → 报告面必须过滤掉
};

function makeFakePlayer() {
  const calls: string[] = [];
  const params: Record<string, number> = {};
  const player: LivlivPlayerLike & {
    onFrame?: (pose: LivlivPose) => void;
    onContextLost?: () => void;
  } = {
    params,
    idle: true,
    onFrame: undefined,
    onContextLost: undefined,
    load: async (source) => {
      calls.push(`load:${source}`);
      return { format: 'livliv-model', version: 4, size: [512, 768], fullBody: true, expressions: [{ id: 'smile' }] };
    },
    setExpression: (id, weight) => {
      calls.push(`expr:${id}:${weight ?? 1}`);
      return id !== 'unknown_id';
    },
    act: (action, strength) => calls.push(`act:${action}:${strength ?? 1}`),
    setAway: (on) => calls.push(`away:${on}`),
    lookAt: (x, y) => calls.push(`look:${x},${y ?? 0}`),
    use: () => () => undefined,
    dispose: () => calls.push('dispose'),
  };
  return {
    player,
    calls,
    /** 渲染器 load 时赋了 onFrame → 从这里喳帧 */
    frame(pose: LivlivPose): void {
      player.onFrame?.(pose);
    },
    contextLost(): void {
      player.onContextLost?.();
    },
  };
}

function makeHost() {
  const calls: string[] = [];
  let mounted = 0;
  let detached = 0;
  const host: MeshRendererHost = {
    // V2-P3-10D：每实例句柄——每次 mount 独立 handle（旧画布在新 renderReady 前不拆）
    mountCanvas: (size) => {
      mounted += 1;
      calls.push(`mount:${size.width}x${size.height}`);
      return {
        canvas: { tag: `canvas-${mounted}` },
        setVisible: (visible: boolean) => calls.push(`vis:${visible}`),
        detach: () => {
          detached += 1;
          calls.push('detach');
        },
      };
    },
    applyLayout: () => undefined,
    applySquash: () => undefined,
    setDevBadge: (text) => calls.push(`badge:${text ?? ''}`),
  };
  return { host, calls, mountedOf: () => mounted, detachedOf: () => detached };
}

function makeRenderer() {
  const fake = makeFakePlayer();
  const hostBundle = makeHost();
  const factory: LivlivPlayerFactory = (canvas, options) => {
    hostBundle.calls.push(`factory:${options.followPointer}:${canvas !== null}`);
    return { player: fake.player, parameterRanges: RANGES };
  };
  const renderer = new LivLiveRenderer({ host: hostBundle.host, playerFactory: factory });
  return { renderer, fake, hostBundle };
}

const QUIET: LivlivPose = { params: { mouthOpen: 0, vowel: 0, angleX: 0, angleZ: 0, bodyX: 0, eyeBallX: 0 } };

describe('LivLiveRenderer（V2-P3-10C）', () => {
  it('load：非 livliv / 缺 meshModel 拒绝；成功路径挂画布、上徽标、报告 renderReady + 能力 + 量程过滤', async () => {
    const { renderer, fake, hostBundle } = makeRenderer();
    await expect(renderer.load({ ...MANIFEST, renderer: 'webm-alpha' })).rejects.toMatchObject({ code: 'NO_MANIFEST' });
    const noMesh = PetAvatarManifestSchema.parse({ ...MANIFEST });
    // 用类型合法但删除 meshModel 的样本：parse 后 undefined
    const bare = PetAvatarManifestSchema.parse({ ...MANIFEST, meshModel: undefined });
    expect(noMesh.meshModel).toBeDefined();
    await expect(renderer.load(bare)).rejects.toMatchObject({ code: 'NO_MANIFEST' });
    await renderer.load(MANIFEST);
    expect(hostBundle.mountedOf()).toBe(1);
    expect(hostBundle.calls).toContain('factory:true:true');
    expect(hostBundle.calls.some((c) => c.startsWith('badge:DEV-ASSET-ONLY'))).toBe(true);
    expect(fake.calls).toContain(`load:${HREF}`);
    const report = renderer.getReport();
    expect(report?.renderReady).toBe(true);
    expect(report?.capabilities).toContain('webgl2');
    expect(report?.capabilities).toContain('expression_set');
    expect(report?.capabilities).toContain('chain_physics');
    expect(report?.capabilities).toContain('fullbody_anchors');
    expect(report?.parameterRange.map((r) => r.id)).toEqual(['angleX', 'eyeLOpen', 'mouthOpen']); // 未登记参数被过滤
    expect(renderer.devWatermark).toBe(true);
    expect(renderer.manifest?.petId).toBe('livliv-poc');
  });

  it('load 失败：CLIP_LOAD_FAILED + 画布摘除 + Player 已释放（但不 release）；旧画面交给宿主回落', async () => {
    const { renderer, fake, hostBundle } = makeRenderer();
    let failOnce = true;
    const realLoad = fake.player.load.bind(fake.player);
    fake.player.load = async (source) => {
      if (failOnce) {
        failOnce = false;
        throw new Error('boom');
      }
      return realLoad(source);
    };
    await expect(renderer.load(MANIFEST)).rejects.toMatchObject({ code: 'CLIP_LOAD_FAILED' });
    expect(hostBundle.detachedOf()).toBe(1);
    expect(fake.calls).toContain('dispose');
    expect(hostBundle.calls.some((c) => c.startsWith('factory:'))).toBe(true);
    // 失败后可重试装载（画布复用，不 release）
    await renderer.load(MANIFEST);
    expect(hostBundle.mountedOf()).toBe(2);
    expect(renderer.getReport()?.renderReady).toBe(true);
  });

  it('play：idle 不打盹 / action 词表 act / away 词表 setAway / expression setExpression；未映射动作拒绝', async () => {
    const { renderer, fake } = makeRenderer();
    await renderer.load(MANIFEST);
    expect(renderer.currentAction()).toBe('idle'); // defaultAction=idle 在 load 末尾登记
    await renderer.play('idle', { force: true }); // load 已登记 current=idle → 需 force 才真正驱动
    expect(fake.calls).toContain('away:false');
    await renderer.play('happy_maid');
    expect(fake.calls).toContain('act:nod:1');
    expect(renderer.currentAction()).toBe('happy_maid');
    await renderer.play('sleep_mute');
    expect(fake.calls).toContain('away:true');
    await renderer.play('thinking_tail_wag');
    expect(fake.calls).toContain('expr:shy:1');
    await expect(renderer.play('walk')).rejects.toMatchObject({ code: 'ACTION_NOT_IN_MANIFEST' });
  });

  it('包络：动作后 |Δparams| < ε 连续 8 帧 → completed；被新动作替换 → interrupted', async () => {
    const { renderer, fake } = makeRenderer();
    await renderer.load(MANIFEST);
    await renderer.play('happy_maid');
    // 动作进行中：帧间大变化
    let v = 0;
    fake.frame({ params: { mouthOpen: (v += 0.4), vowel: 0, angleX: (v += 0.1), angleZ: 0, bodyX: (v += 0.2), eyeBallX: 0 } });
    fake.frame({ params: { mouthOpen: (v += 0.4), vowel: 0, angleX: (v += 0.1), angleZ: 0, bodyX: (v += 0.2), eyeBallX: 0 } });
    expect(renderer.getReport()?.motionCompletion).toBeUndefined();
    // 收敛：8 帧静止 → completed
    for (let i = 0; i < 9; i += 1) fake.frame(QUIET);
    expect(renderer.getReport()?.motionCompletion?.status).toBe('completed');
    expect(renderer.getReport()?.motionCompletion?.motionId).toBe('happy_maid');
    // 再触发一个动作，随即被替换 → interrupted
    await renderer.play('thinking_tail_wag', { force: true });
    await renderer.play('happy_maid', { force: true });
    const completion = renderer.getReport()?.motionCompletion;
    expect(completion?.status).toBe('interrupted');
    expect(completion?.motionId).toBe('thinking_tail_wag');
  });

  it('applyCommand：lip_sync 写 params（wide→+1 / round→−1）；gaze explicit/pointer；expression；assetVersion 不符忽略', async () => {
    const { renderer, fake } = makeRenderer();
    await renderer.load(MANIFEST);
    const cmd = (patch: Record<string, unknown>) => ({
      target: { ...TARGET },
      motionChannel: 'lip_sync',
      lipSync: { timestampMs: 0, durationMs: 60, viseme: 'wide', amplitude: 0.6, rmsDb: -20 },
      weight: 1,
      priority: 'vocal_lipsync',
      interruptibility: 'immediate',
      ...patch,
    });
    renderer.applyCommand(cmd({}) as never);
    expect(fake.player.params.mouthOpen).toBe(0.6);
    expect(fake.player.params.vowel).toBe(1);
    renderer.applyCommand(cmd({ lipSync: { ...cmd({}).lipSync, viseme: 'round' } }) as never);
    expect(fake.player.params.vowel).toBe(-1);
    renderer.applyCommand(cmd({ motionChannel: 'gaze', gaze: { x: 0.3, y: -0.2, target: 'explicit' }, lipSync: undefined }) as never);
    expect(fake.calls).toContain('look:0.3,-0.2');
    renderer.applyCommand(cmd({ motionChannel: 'gaze', gaze: { x: 0, y: 0, target: 'pointer' }, lipSync: undefined }) as never);
    expect(fake.calls).toContain('look:null,0');
    renderer.applyCommand(cmd({ motionChannel: 'expression', expression: 'shy', intensity: 0.5, lipSync: undefined }) as never);
    expect(fake.calls).toContain('expr:shy:0.5');
    // assetVersion 不符 → 整条忽略（params 未被写入）
    const before = fake.player.params.mouthOpen;
    renderer.applyCommand(cmd({ target: { ...TARGET, assetVersion: 'wrong-version' } }) as never);
    expect(fake.player.params.mouthOpen).toBe(before);
  });

  it('dispose：Player dispose（不 release）+ 画布摘除 + 状态清空；contextLost 上报', async () => {
    const { renderer, fake, hostBundle } = makeRenderer();
    await renderer.load(MANIFEST);
    fake.contextLost();
    expect(renderer.getReport()?.contextLost).toBe(true);
    expect(renderer.getReport()?.renderReady).toBe(false);
    renderer.dispose();
    expect(fake.calls).toContain('dispose');
    expect(hostBundle.detachedOf()).toBeGreaterThanOrEqual(1);
    expect(renderer.getReport()).toBeNull();
    expect(renderer.manifest).toBeNull();
  });
});

const TARGET = {
  characterId: 'livliv-poc',
  petInstanceId: 'pet-window-1',
  embodimentInstanceId: 'desktop-1',
  assetVersion: 'v1',
  generation: 3,
};

describe('LivLiveRenderer 分支补强（Gate 3 覆盖率）', () => {
  const TARGET_OK = { characterId: 'livliv-poc', petInstanceId: 'w', embodimentInstanceId: 'd', assetVersion: 'v1', generation: 1 };

  it('factory 抛错 → NO_FACTORY 且不残留画布；fresh dispose 无副作用', async () => {
    const hostBundle = makeHost();
    const boom = new LivLiveRenderer({
      host: hostBundle.host,
      playerFactory: () => {
        throw new Error('webgl2 unavailable');
      },
    });
    await expect(boom.load(MANIFEST)).rejects.toMatchObject({ code: 'NO_FACTORY' });
    expect(hostBundle.detachedOf()).toBe(1); // 构造失败也要摘画布
    expect(hostBundle.calls.some((c) => c.startsWith('badge:DEV-ASSET-ONLY'))).toBe(true);
    boom.dispose(); // 未装载时 dispose：不崩、无多余 detach（canvas=null 分支）
    expect(hostBundle.detachedOf()).toBe(1);
  });

  it('模型无表情词表 → capabilities 不含 expression_set；defaultAction 非 idle 时 load 即登记', async () => {
    const fake = makeFakePlayer();
    const baseLoad = fake.player.load.bind(fake.player);
    fake.player.load = async (source: string) => {
      const info = await baseLoad(source);
      return { ...info, expressions: [] };
    };
    let captured: LivlivPlayerLike | null = null;
    const renderer = new LivLiveRenderer({
      host: makeHost().host,
      playerFactory: (_canvas, _opts) => {
        captured = fake.player;
        return { player: fake.player, parameterRanges: RANGES };
      },
    });
    const noExpr = PetAvatarManifestSchema.parse({
      ...MANIFEST,
      meshModel: { ...MANIFEST.meshModel!, motions: [] },
      defaultAction: 'idle',
    });
    await renderer.load(noExpr);
    expect(renderer.getReport()?.capabilities).not.toContain('expression_set');
    expect(captured).not.toBeNull();
  });

  it('表情不被模型接受（setExpression=false）→ 如实不播、不入包络；defaultAction 命中 motions 右侧分支', async () => {
    const manifest = PetAvatarManifestSchema.parse({
      ...MANIFEST,
      defaultAction: 'happy_maid', // 命中 motions.find 右侧分支（load 末尾登记）
      meshModel: {
        ...MANIFEST.meshModel!,
        motions: [...MANIFEST.meshModel!.motions, { motionId: 'rage_spray', triggerKind: 'expression', triggerId: 'unknown_id' }],
      },
    });
    const { renderer, fake } = makeRenderer();
    await renderer.load(manifest);
    expect(renderer.currentAction()).toBe('happy_maid');
    await renderer.play('rage_spray');
    expect(fake.calls).toContain('expr:unknown_id:1');
    expect(renderer.getReport()?.motionCompletion).toBeUndefined(); // 不接受 → 不入包络
    expect(renderer.currentAction()).toBe('rage_spray');
  });

  it('applyCommand 边界：lip_sync 缺帧 / gaze 缺 gaze / body_pose 未知 motionId / fx 通道 → 全部如实忽略', async () => {
    const { renderer, fake } = makeRenderer();
    await renderer.load(MANIFEST);
    const base = { target: TARGET_OK, weight: 1, priority: 'idle_ambient' as const, interruptibility: 'immediate' as const };
    renderer.applyCommand({ ...base, motionChannel: 'lip_sync' } as never); // 缺帧
    renderer.applyCommand({ ...base, motionChannel: 'gaze' } as never); // 缺 gaze
    renderer.applyCommand({ ...base, motionChannel: 'body_pose', motionId: 'nope' } as never); // 未知 motionId
    renderer.applyCommand({ ...base, motionChannel: 'fx' } as never); // 不在 capabilities
    expect(fake.calls.filter((c) => c.startsWith('act:') || c.startsWith('expr:') || c.startsWith('look:'))).toEqual([]);
    expect(fake.player.params.mouthOpen).toBeUndefined();
  });
});

describe('LivLiveRenderer 生命周期（V2-P3-10D）', () => {
  it('句柄隔离：livliv→livliv 切换期间旧画布不拆；各实例只 dispose 自己的句柄；上屏时序 vis:false→renderReady→vis:true', async () => {
    const hostBundle = makeHost();
    const factory: LivlivPlayerFactory = () => ({ player: makeFakePlayer().player, parameterRanges: RANGES });
    const first = new LivLiveRenderer({ host: hostBundle.host, playerFactory: factory });
    await first.load(MANIFEST);
    expect(hostBundle.mountedOf()).toBe(1);
    expect(hostBundle.detachedOf()).toBe(0);
    // 上屏时序：mount → vis:false（renderReady 前隐藏）→ … → vis:true
    const mountIdx = hostBundle.calls.indexOf('mount:360x520');
    expect(hostBundle.calls[mountIdx + 1]).toBe('vis:false');
    expect(hostBundle.calls.lastIndexOf('vis:true')).toBeGreaterThan(mountIdx);
    // 第二个渲染器挂第二块画布：旧画布仍在舞台（旧模型继续显示）
    const second = new LivLiveRenderer({ host: hostBundle.host, playerFactory: factory });
    await second.load(MANIFEST);
    expect(hostBundle.mountedOf()).toBe(2);
    expect(hostBundle.detachedOf()).toBe(0); // ★ 关键：第二个 mount 不得拆第一个的画布
    first.dispose();
    expect(hostBundle.detachedOf()).toBe(1); // 只有 first 的句柄被摘
    second.dispose();
    expect(hostBundle.detachedOf()).toBe(2);
  });

  it('pause/resume：idle 翻转 + 命令闸（pause 时 lip_sync 不写 params）；resume 后恢复', async () => {
    const { renderer, fake } = makeRenderer();
    await renderer.load(MANIFEST);
    renderer.pause();
    expect(fake.player.idle).toBe(false);
    renderer.applyCommand({
      target: { characterId: 'livliv-poc', petInstanceId: 'w', embodimentInstanceId: 'd', assetVersion: 'v1', generation: 1 },
      motionChannel: 'lip_sync',
      lipSync: { timestampMs: 0, durationMs: 60, viseme: 'wide', amplitude: 0.7, rmsDb: -20 },
      weight: 1,
      priority: 'vocal_lipsync',
      interruptibility: 'immediate',
    } as never);
    expect(fake.player.params.mouthOpen).toBeUndefined(); // 命令闸关闭
    renderer.resume();
    expect(fake.player.idle).toBe(true);
    renderer.applyCommand({
      target: { characterId: 'livliv-poc', petInstanceId: 'w', embodimentInstanceId: 'd', assetVersion: 'v1', generation: 2 },
      motionChannel: 'lip_sync',
      lipSync: { timestampMs: 0, durationMs: 60, viseme: 'wide', amplitude: 0.7, rmsDb: -20 },
      weight: 1,
      priority: 'vocal_lipsync',
      interruptibility: 'immediate',
    } as never);
    expect(fake.player.params.mouthOpen).toBe(0.7);
  });

  it('contextLost 一次性重建：死画布 release + 新画布 + 新 Player + 重载同包 → renderReady 恢复（contextLost 留历史标记）', async () => {
    const hostBundle = makeHost();
    let built = 0;
    const makePlayer = (): ReturnType<typeof makeFakePlayer> => makeFakePlayer();
    const players: ReturnType<typeof makeFakePlayer>[] = [];
    const factory: LivlivPlayerFactory = () => {
      built += 1;
      const bundle = makePlayer();
      players.push(bundle);
      return { player: bundle.player, parameterRanges: RANGES };
    };
    const renderer = new LivLiveRenderer({ host: hostBundle.host, playerFactory: factory, recoveryDelayMs: 0 });
    await renderer.load(MANIFEST);
    players[0]!.contextLost();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(built).toBe(2); // 重建：第二个 Player
    expect(players[0]!.calls).toContain('dispose'); // 旧 Player 已 dispose（release 语义在 Fake 上不可区分，但重建必经 dispose）
    expect(hostBundle.detachedOf()).toBe(1); // 死画布摘除
    expect(hostBundle.mountedOf()).toBe(2); // 新画布挂载
    expect(players[1]!.calls).toContain(`load:${HREF}`); // 重载同一包
    const report = renderer.getReport();
    expect(report?.renderReady).toBe(true);
    expect(report?.contextLost).toBe(true); // 历史标记
    expect(hostBundle.calls.lastIndexOf('vis:true')).toBeGreaterThan(hostBundle.calls.lastIndexOf('vis:false'));
    // 重建后的 Player 可继续喳帧（onFrame 已重新接线）
    players[1]!.frame(QUIET);
    const pose = renderer.getPose();
    expect(pose).not.toBeNull();
    expect(pose?.params.mouthOpen).toBe(0);
    // 二次丢失（发生在重建后的 Player 上）：不再自动重建（每实例上限 1 次）→ 徽标显式告知
    hostBundle.calls.length = 0;
    players[1]!.contextLost();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(built).toBe(2);
    expect(hostBundle.calls.some((c) => c.startsWith('badge:WebGL 上下文丢失且无法自动重建'))).toBe(true);
  });

  it('重建失败 → 徽标显式告知（严禁静默黑屏）+ renderReady=false，且不再重试', async () => {
    const hostBundle = makeHost();
    let built = 0;
    const first = makeFakePlayer();
    const factory: LivlivPlayerFactory = () => {
      built += 1;
      if (built === 1) return { player: first.player, parameterRanges: RANGES };
      const broken = makeFakePlayer();
      broken.player.load = async () => {
        throw new Error('disk gone');
      };
      return { player: broken.player, parameterRanges: RANGES };
    };
    const renderer = new LivLiveRenderer({ host: hostBundle.host, playerFactory: factory, recoveryDelayMs: 0 });
    await renderer.load(MANIFEST);
    first.contextLost();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(built).toBe(2); // 重建只尝试一次
    expect(hostBundle.calls.some((c) => c.startsWith('badge:WebGL 上下文重建失败'))).toBe(true);
    expect(renderer.getReport()?.renderReady).toBe(false);
  });
});
