/**
 * V2-P3-10B：实时表演契约单测（RT2D-G §3）。
 *
 * 策略：纯 Zod 契约测试——合法/非法样本逐字段验证边界（缺省值、范围、跨字段 refine），
 * 并验证 manifest 增量字段对**既有清单字节级兼容**（旧清单无新字段仍可解析）。
 */
import { describe, expect, it } from 'vitest';
import {
  LivlivMotionActionSchema,
  MotionCompletionStatusSchema,
  PerformanceStateSnapshotSchema,
  RealtimeCapabilitySchema,
  RealtimeInterruptibilitySchema,
  RealtimeMotionChannelSchema,
  RealtimeParameterIdSchema,
  RealtimeParameterRangeSchema,
  RealtimePerformanceCommandSchema,
  RealtimeGazeSchema,
  PetAvatarManifestSchema,
  PetRendererTypeSchema,
} from './index';

const TARGET = {
  characterId: 'gemini-astral-proto',
  petInstanceId: 'pet-window-1',
  embodimentInstanceId: 'desktop-1',
  assetVersion: '9f2c…ab01',
  generation: 7,
};

const LIP_SYNC_FRAME = {
  timestampMs: 320,
  durationMs: 90,
  viseme: 'wide' as const,
  amplitude: 0.72,
  rmsDb: -18.4,
};

/** 既有清单的最小合法样本（fa38009 基线字段，无任何 10B 新字段）——字节级兼容的验收基准 */
const LEGACY_MANIFEST = {
  petId: 'xiaojing',
  renderer: 'webm-alpha',
  licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
  actions: [{ actionState: 'idle', clips: [{ clipId: 'idle-1', webmPath: 'assets/xiaojing/idle-1.webm' }] }],
};

describe('V2-P3-10B 实时表演契约', () => {
  it('命令：完整合法样本解析；fadeIn/fadeOut 缺省 120/180', () => {
    const cmd = RealtimePerformanceCommandSchema.parse({
      target: TARGET,
      motionId: 'nod-hello',
      motionChannel: 'body_pose',
      weight: 0.8,
      priority: 'emotion_gesture',
      interruptibility: 'on_complete',
    });
    expect(cmd.fadeInMs).toBe(120);
    expect(cmd.fadeOutMs).toBe(180);
    expect(cmd.target.generation).toBe(7);
  });

  it('命令：lip_sync 通道必须携带 lipSync 帧（取消语义 = closed 帧）；非 lip_sync 通道无此要求', () => {
    const missing = RealtimePerformanceCommandSchema.safeParse({
      target: TARGET,
      motionChannel: 'lip_sync',
      weight: 1,
      priority: 'vocal_lipsync',
      interruptibility: 'immediate',
    });
    expect(missing.success).toBe(false);
    const withFrame = RealtimePerformanceCommandSchema.safeParse({
      target: TARGET,
      motionChannel: 'lip_sync',
      lipSync: { ...LIP_SYNC_FRAME, viseme: 'closed', amplitude: 0 },
      weight: 1,
      priority: 'vocal_lipsync',
      interruptibility: 'immediate',
    });
    expect(withFrame.success).toBe(true);
    const bodyPose = RealtimePerformanceCommandSchema.safeParse({
      target: TARGET,
      motionChannel: 'body_pose',
      weight: 1,
      priority: 'emotion_gesture',
      interruptibility: 'on_complete',
    });
    expect(bodyPose.success).toBe(true);
  });

  it('命令：weight 越界 / 非法通道 / 非法优先级 拒绝', () => {
    const base = { target: TARGET, motionChannel: 'gaze', weight: 0.5, priority: 'idle_ambient', interruptibility: 'on_complete' };
    expect(RealtimePerformanceCommandSchema.safeParse({ ...base, weight: 1.5 }).success).toBe(false);
    expect(
      RealtimePerformanceCommandSchema.safeParse({ ...base, motionChannel: 'dance_solo' }).success,
    ).toBe(false);
    expect(RealtimePerformanceCommandSchema.safeParse({ ...base, priority: 'uber' }).success).toBe(false);
  });

  it('parameterRange：min>max 拒绝；default 出界拒绝；合法样本通过', () => {
    expect(RealtimeParameterRangeSchema.safeParse({ id: 'eyeLOpen', min: 1, max: 0, default: 0 }).success).toBe(false);
    expect(RealtimeParameterRangeSchema.safeParse({ id: 'eyeLOpen', min: 0, max: 1, default: 1.2 }).success).toBe(false);
    expect(RealtimeParameterRangeSchema.safeParse({ id: 'eyeLOpen', min: 0, max: 1, default: 1 }).success).toBe(true);
  });

  it('gaze：x/y 限 [-1,1]；target 可 null', () => {
    expect(RealtimeGazeSchema.safeParse({ x: 0.4, y: -0.2, target: 'explicit' }).success).toBe(true);
    expect(RealtimeGazeSchema.safeParse({ x: 0, y: 0, target: null }).success).toBe(true);
    expect(RealtimeGazeSchema.safeParse({ x: 1.4, y: 0, target: 'pointer' }).success).toBe(false);
  });

  it('枚举面：八通道 / 十九参数 / 九能力 / 三中断语义 / 三完成状态', () => {
    expect(RealtimeMotionChannelSchema.options).toEqual([
      'lip_sync', 'expression', 'gaze', 'body_pose', 'physics', 'prop', 'fx', 'locomotion',
    ]);
    expect(RealtimeParameterIdSchema.options).toHaveLength(19);
    expect(RealtimeCapabilitySchema.options).toContain('pose_snapshot');
    expect(RealtimeInterruptibilitySchema.options).toEqual(['never', 'on_complete', 'immediate']);
    expect(MotionCompletionStatusSchema.options).toEqual(['completed', 'interrupted', 'failed']);
  });

  it('快照：params 键必须是登记参数 id；instanceKind 三值；staleAfterMs 必须为正', () => {
    const base = {
      sessionId: 'session-1',
      characterId: 'gemini-astral-proto',
      embodimentInstanceId: 'obs-1',
      assetVersion: '9f2c…ab01',
      generation: 3,
      seq: 41,
      monotonicMs: 90123.4,
      expression: null,
    };
    const ok = PerformanceStateSnapshotSchema.safeParse({
      ...base,
      instanceKind: 'obs',
      params: { mouthOpen: 0.4, gazeX: -0.3 },
      activeChannels: ['lip_sync', 'gaze'],
      staleAfterMs: 1500,
    });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.activeChannels).toEqual(['lip_sync', 'gaze']); // default 生效路径外的显式值
    const badKey = PerformanceStateSnapshotSchema.safeParse({
      ...base,
      instanceKind: 'desktop',
      params: { mouthOpenY: 0.4 },
      staleAfterMs: 1500,
    });
    expect(badKey.success).toBe(false);
    const stale = PerformanceStateSnapshotSchema.safeParse({
      ...base,
      instanceKind: 'desktop',
      params: {},
      staleAfterMs: 0,
    });
    expect(stale.success).toBe(false);
    const badKind = PerformanceStateSnapshotSchema.safeParse({
      ...base,
      instanceKind: 'streamdeck',
      params: {},
      staleAfterMs: 1500,
    });
    expect(badKind.success).toBe(false);
  });

  it('manifest 兼容：旧清单（无 10B 字段）解析后 assetVersion/meshModel 均 undefined，既有构造侧类型不变', () => {
    const parsed = PetAvatarManifestSchema.parse(LEGACY_MANIFEST);
    expect(parsed.assetVersion).toBeUndefined();
    expect(parsed.meshModel).toBeUndefined();
    expect(PetRendererTypeSchema.options).toContain('livliv');
  });

  it('manifest：renderer=livliv 合法；meshModel 完整样本解析；sha256 非法拒绝', () => {
    const mesh = {
      kind: 'livliv',
      formatVersion: 4,
      packagePath: 'assets/livliv/sample-model.livliv',
      sha256: 'a'.repeat(64),
      motions: [
        { motionId: 'nod-hello', triggerKind: 'action', triggerId: 'nod' },
        { motionId: 'smile-soft', triggerKind: 'expression', triggerId: 'smile' },
      ],
    };
    const parsed = PetAvatarManifestSchema.parse({ ...LEGACY_MANIFEST, renderer: 'livliv', assetVersion: 'b'.repeat(64), meshModel: mesh });
    expect(parsed.meshModel?.motions).toHaveLength(2);
    expect(PetAvatarManifestSchema.safeParse({ ...LEGACY_MANIFEST, meshModel: { ...mesh, sha256: 'zz' } }).success).toBe(false);
  });

  it('manifest：action 触发词不在 LivLiv 白名单拒绝；expression 触发任意 id 放行；motions 缺省 []', () => {
    const mesh = (triggerId: string, triggerKind: 'action' | 'expression' = 'action') => ({
      kind: 'livliv',
      formatVersion: 4,
      packagePath: 'assets/livliv/m.livliv',
      sha256: 'c'.repeat(64),
      motions: [{ motionId: 'm1', triggerKind, triggerId }],
    });
    const bad = PetAvatarManifestSchema.safeParse({ ...LEGACY_MANIFEST, renderer: 'livliv', meshModel: mesh('wink') });
    expect(bad.success).toBe(false);
    const goodExpression = PetAvatarManifestSchema.parse({ ...LEGACY_MANIFEST, renderer: 'livliv', meshModel: mesh('sparkle_eyes', 'expression') });
    expect(goodExpression.meshModel?.motions[0]?.triggerId).toBe('sparkle_eyes');
    const empty = PetAvatarManifestSchema.parse({ ...LEGACY_MANIFEST, renderer: 'livliv', meshModel: { kind: 'livliv', formatVersion: 4, packagePath: 'p', sha256: 'd'.repeat(64) } });
    expect(empty.meshModel?.motions).toEqual([]);
    expect(LivlivMotionActionSchema.options).toEqual(['nod', 'shake', 'tilt', 'hop', 'shy', 'away']);
  });
});
