/**
 * 动画资产与动作剧本契约单测（V2-P2-11）
 *
 * 覆盖：动作播放类型枚举、分段角色、动作剧本必填与默认、
 *      异色瞳角色的禁镜像闸门、视频 Provider 诚实口径、预算闸门、webm 质检报告。
 */
import { describe, expect, it } from 'vitest';
import {
  AnimationSegmentRoleSchema,
  MediaBudgetSchema,
  MediaVideoJobRequestSchema,
  MediaVideoJobSnapshotSchema,
  MediaVideoProviderCapabilitySchema,
  PetActionKindSchema,
  PetActionScriptSchema,
  WebmClipInspectionSchema,
} from './animation';
import { PetAvatarManifestSchema, PetAvatarClipSchema } from './index';

const baseScript = {
  scriptId: 'idle-breathe',
  characterId: 'char_gemini_astral',
  actionState: 'idle',
  kind: 'LOOP' as const,
  semantic: '原地待机呼吸，偶尔眨��',
  trigger: { event: 'ambient_idle', conditions: [] },
  timeline: {
    durationMs: 10_000,
    fps: 24,
    keyframes: [{ atMs: 0, pose: '站立' }, { atMs: 5_000, pose: '站立' }],
  },
  startPose: '站立',
  endPose: '站立',
};

describe('V2-P2-11 动画契约', () => {
  it('动作播放类型恰为六种且不可扩展', () => {
    expect(PetActionKindSchema.options).toEqual([
      'ONE_SHOT',
      'LOOP',
      'ENTER',
      'EXIT',
      'DIRECTIONAL',
      'EVENT',
    ]);
    expect(PetActionKindSchema.safeParse('CONTINUOUS').success).toBe(false);
  });

  it('分段角色仅 start/loop/end（睡眠三段接力）', () => {
    expect(AnimationSegmentRoleSchema.options).toEqual(['start', 'loop', 'end']);
    expect(AnimationSegmentRoleSchema.safeParse('middle').success).toBe(false);
  });

  it('动作剧本最小合法形态通过，缺关键字段即拒', () => {
    const ok = PetActionScriptSchema.parse(baseScript);
    expect(ok.scriptId).toBe('idle-breathe');
    expect(ok.kind).toBe('LOOP');
    expect(ok.facing).toBe('none');
    expect(ok.mirrorAllowed).toBe(true);
    expect(ok.interruptible).toBe(true);
    expect(ok.weight).toBe(10);
    expect(ok.cooldownMs).toBe(0);
    expect(ok.audioPolicy).toBe('none');
    expect(ok.reviewStatus).toBe('draft');

    const { semantic: _drop, ...missing } = baseScript;
    expect(PetActionScriptSchema.safeParse(missing).success).toBe(false);
    const { trigger: _drop2, ...missing2 } = baseScript;
    expect(PetActionScriptSchema.safeParse(missing2).success).toBe(false);
    const { timeline: _drop3, ...missing3 } = baseScript;
    expect(PetActionScriptSchema.safeParse(missing3).success).toBe(false);
  });

  it('异色瞳角色可显式禁镜像，且缺省保持既有角色行为不变', () => {
    // 缺省 true —— 小鲸等既有角色镜像行为不变
    expect(PetActionScriptSchema.parse(baseScript).mirrorAllowed).toBe(true);
    // 小星显式禁镜像
    const locked = PetActionScriptSchema.parse({ ...baseScript, mirrorAllowed: false });
    expect(locked.mirrorAllowed).toBe(false);
    // clip 侧同样有该闸门；缺省为 undefined，运行时按 `!== false` 判定（即缺省允许镜像）
    const clip = PetAvatarClipSchema.parse({
      clipId: '待机',
      webmPath: 'assets/x/idle.webm',
      mirrorAllowed: false,
    });
    expect(clip.mirrorAllowed).toBe(false);
    expect(PetAvatarClipSchema.parse({ clipId: 'a', webmPath: 'b' }).mirrorAllowed).toBeUndefined();
  });

  it('动作剧本可携带身份锚点版本与哈希（角色外观更新不得静默混用版本）', () => {
    const withAnchor = PetActionScriptSchema.parse({
      ...baseScript,
      identityAnchor: {
        path: 'packages/pet-renderer/assets/gemini-astral/gemini-astral-anchor.png',
        sha256: 'f9b03735ca5acd6f5ce282189cd5546820a92bc05bbff555488bcae08429b2e4',
        revision: 'rev3',
      },
    });
    expect(withAnchor.identityAnchor?.revision).toBe('rev3');
    expect(withAnchor.identityAnchor?.sha256).toHaveLength(64);
    // 无锚点时允许（缺省不放行由生产方把关），但字段形状非法时拒绝
    expect(
      PetActionScriptSchema.safeParse({ ...baseScript, identityAnchor: { path: 'x' } }).success,
    ).toBe(false);
  });

  it('manifest 可挂动作剧本且缺省为空数组（既有 manifest 保持合法）', () => {
    const manifest = PetAvatarManifestSchema.parse({
      petId: 'blue-whale-maid',
      renderer: 'webm-alpha',
      licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
      actions: [
        { actionState: 'idle', clips: [{ clipId: 'idle', webmPath: 'assets/x/idle.webm' }] },
      ],
    });
    expect(manifest.scripts).toEqual([]);
    const withScripts = PetAvatarManifestSchema.parse({
      petId: 'gemini-astral',
      renderer: 'webm-alpha',
      licenseScope: 'COMMERCIAL_READY',
      actions: [
        { actionState: 'idle', clips: [{ clipId: 'idle', webmPath: 'assets/x/idle.webm' }] },
      ],
      scripts: [baseScript],
    });
    expect(withScripts.scripts).toHaveLength(1);
    expect(withScripts.scripts[0]?.kind).toBe('LOOP');
  });

  it('clip 可标注 kind 与 segmentRole（睡眠三段契约化）', () => {
    const start = PetAvatarClipSchema.parse({
      clipId: '睡觉-开始',
      webmPath: 'assets/x/sleep-start.webm',
      kind: 'ENTER',
      segmentRole: 'start',
      loop: false,
    });
    expect(start.kind).toBe('ENTER');
    expect(start.segmentRole).toBe('start');
    expect(start.loop).toBe(false);
    // 既有 clip 无 kind/segmentRole 时仍合法（向后兼容）
    const legacy = PetAvatarClipSchema.parse({ clipId: 'a', webmPath: 'b' });
    expect(legacy.kind).toBeUndefined();
    expect(legacy.segmentRole).toBeUndefined();
  });

  it('剧本可标注 segmentRole（V2-P2-11E：与 clip 段位配对）', () => {
    const start = PetActionScriptSchema.parse({
      scriptId: 'sleep-start',
      characterId: 'char_gemini_astral',
      actionState: 'sleep_mute',
      kind: 'ENTER',
      segmentRole: 'start',
      semantic: '入睡过渡',
      trigger: { event: 'sleep_enter', conditions: [] },
      timeline: { durationMs: 10042, fps: 24, keyframes: [] },
    });
    expect(start.segmentRole).toBe('start');
    expect(start.kind).toBe('ENTER');
    // 缺省 = 该剧本不参与分段编排（既有剧本行为逐位不变）
    const legacy = PetActionScriptSchema.parse({
      scriptId: 's1',
      characterId: 'char_gemini_astral',
      actionState: 'idle',
      kind: 'ONE_SHOT',
      semantic: '测试动作',
      trigger: { event: 'danmaku', conditions: [] },
      timeline: { durationMs: 1000, fps: 24, keyframes: [] },
    });
    expect(legacy.segmentRole).toBeUndefined();
    // 非法段位拒绝
    expect(() => PetActionScriptSchema.parse({
      scriptId: 's2',
      characterId: 'char_gemini_astral',
      actionState: 'idle',
      kind: 'ONE_SHOT',
      segmentRole: 'middle',
      semantic: '非法段位',
      trigger: { event: 'danmaku', conditions: [] },
      timeline: { durationMs: 1000, fps: 24, keyframes: [] },
    })).toThrow();
  });

  it('视频 Provider 能力位诚实：尾帧锁定默认 false，不得凭空宣称', () => {
    const cap = MediaVideoProviderCapabilitySchema.parse({
      providerId: 'p1',
      supportsImageToVideo: true,
      supportsTextToVideo: false,
      supportsDurationControl: true,
      supportsFirstFrameLock: true,
    });
    expect(cap.supportsLastFrameLock).toBe(false);
    expect(cap.supportsTextToVideo).toBe(false);
    // 首帧锁定是必须显式声明的字段，漏写即拒
    expect(
      MediaVideoProviderCapabilitySchema.safeParse({
        providerId: 'p1',
        supportsImageToVideo: true,
        supportsTextToVideo: false,
        supportsDurationControl: true,
      }).success,
    ).toBe(false);
  });

  it('视频任务请求必须带参考图（图生视频以角色参考图为输入）', () => {
    const req = MediaVideoJobRequestSchema.parse({
      characterId: 'char_gemini_astral',
      providerId: 'p1',
      modelId: 'm1',
      prompt: '待机呼吸',
      referenceImagePaths: ['packages/pet-renderer/assets/gemini-astral/gemini-astral-anchor.png'],
      durationMs: 10_000,
    });
    expect(req.durationMs).toBe(10_000);
    expect(req.fps).toBe(24);
    expect(req.aspect).toBe('16:9');
    // 无参考图即拒 —— 不允许纯文本凭空生成角色动作
    expect(
      MediaVideoJobRequestSchema.safeParse({
        characterId: 'c',
        providerId: 'p1',
        modelId: 'm1',
        prompt: 'x',
        durationMs: 5000,
      }).success,
    ).toBe(false);
  });

  it('视频任务快照覆盖异步三段式状态且失败原因如实承载', () => {
    const snap = MediaVideoJobSnapshotSchema.parse({
      jobId: 'j1',
      status: 'polling',
      operationId: 'op-1',
      progress: 0.5,
      updatedAt: '2026-11-28T00:00:00.000Z',
    });
    expect(snap.status).toBe('polling');
    expect(snap.operationId).toBe('op-1');
    expect(snap.costUsd).toBe(0);
    const failed = MediaVideoJobSnapshotSchema.parse({
      jobId: 'j2',
      status: 'failed',
      error: 'provider 402 insufficient credits',
      updatedAt: '2026-11-28T00:00:00.000Z',
    });
    expect(failed.error).toContain('402');
  });

  it('预算闸门要求正数上限与已花费非负', () => {
    const b = MediaBudgetSchema.parse({ maxCostUsd: 20, maxJobs: 5 });
    expect(b.spentUsd).toBe(0);
    expect(b.maxConcurrent).toBe(2);
    expect(MediaBudgetSchema.safeParse({ maxCostUsd: 0, maxJobs: 5 }).success).toBe(false);
    expect(MediaBudgetSchema.safeParse({ maxCostUsd: 20, maxJobs: 0 }).success).toBe(false);
  });

  it('webm 质检报告以实测 alpha 为准，不采信生成器声明', () => {
    const report = WebmClipInspectionSchema.parse({
      valid: false,
      codec: 'vp9',
      width: 640,
      height: 360,
      hasAlpha: false,
      warnings: ['alpha 缺失：黑底'],
      errors: ['ALPHA_LOST'],
    });
    expect(report.hasAlpha).toBe(false);
    expect(report.valid).toBe(false);
    expect(report.errors).toContain('ALPHA_LOST');
    // 默认值必须诚实：未测即视为无 alpha / 全不透明
    const bare = WebmClipInspectionSchema.parse({ valid: false });
    expect(bare.alphaOpaqueRatio).toBe(1);
    expect(bare.alphaTransparentRatio).toBe(0);
    expect(bare.loopSeamless).toBe(false);
  });
});
