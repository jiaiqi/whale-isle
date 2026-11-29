/**
 * V2-P3-10B：实时表演契约（RT2D-G §3 / 任务书 §10–§11）。
 *
 * 定位（ADR-007，owner 2026-11-30 采纳）：`LivLivRenderer`（10C）等实时网格渲染后端的
 * 「命令 → 上报 → 跨进程快照」三面契约。设计边界（RT2D-G §3「LLM 边界」）：
 * - LLM/编排层只产出**高层语义**（motionId / expression / gaze.target / motionChannel）；
 * - 参数插值、冲突消解、物理更新全部在渲染器 + PerformanceDirector 内确定性完成；
 * - 本文件**不含**任何顶点/网格/程序化字段。
 *
 * 命名纪律（RT2D-G §3.2 ★）：
 * - `RealtimeMotionChannel` 是表演通道（§11 八通道），**不得**与 voice.ts 的
 *   `PerformanceChannel`（版权分发渠道）混用；
 * - `priority` 复用 voice.ts 的 `PerformancePriorityLayer`（六层优先级，performance.ts 消费）；
 * - `lipSync` 复用 voice.ts 的 `LipSyncFrameSchema`（viseme + amplitude），不另造口型格式。
 */
import { z } from 'zod';
import { LipSyncFrameSchema, PerformancePriorityLayerSchema } from './voice';

// ───────────────────────── 表演通道（§11 八通道） ─────────────────────────

/** 表演通道：一次命令只属于一个通道；同层多通道由上层按 weight × fade 混合（10F） */
export const RealtimeMotionChannelSchema = z.enum([
  'lip_sync',
  'expression',
  'gaze',
  'body_pose',
  'physics',
  'prop',
  'fx',
  'locomotion',
]);
export type RealtimeMotionChannel = z.infer<typeof RealtimeMotionChannelSchema>;

// ───────────────────────── 规范参数集（§10 parameterRange 的并集） ─────────────────────────

/**
 * 规范参数 id（跨后端并集，命名对齐 Live2D/Cubism 惯例以便映射表直读）。
 * 后端把规范 id 映射到各自实现：LivLive 15 固定参数 / Cubism Param* / VRM BlendShape / p2lrt Param*。
 * 某后端不支持某参数时**不报错**——以 `RealtimeCapability`/`parameterRange` 上报真实可用面。
 */
export const RealtimeParameterIdSchema = z.enum([
  'angleX', 'angleY', 'angleZ', 'bodyAngleX', 'bodyAngleZ', 'breath',
  'eyeLOpen', 'eyeROpen', 'eyeSmile', 'gazeX', 'gazeY', 'browY', 'browAngle',
  'mouthOpen', 'mouthForm', 'vowel', 'blush', 'armAngle', 'handAngle',
]);
export type RealtimeParameterId = z.infer<typeof RealtimeParameterIdSchema>;

/** 参数量程：由渲染器在加载模型后按**真实支持面**上报（任务书 §10；不预写死数值区间） */
export const RealtimeParameterRangeSchema = z
  .object({
    id: RealtimeParameterIdSchema,
    min: z.number(),
    max: z.number(),
    default: z.number(),
  })
  .superRefine((range, ctx) => {
    if (range.min > range.max) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['min'], message: 'min 不得大于 max' });
      return;
    }
    if (range.default < range.min || range.default > range.max) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['default'],
        message: `default 必须落在 [min, max] = [${range.min}, ${range.max}] 内`,
      });
    }
  });
export type RealtimeParameterRange = z.infer<typeof RealtimeParameterRangeSchema>;

// ───────────────────────── LivLiv 动作词表（manifest.meshModel.motions 消费） ─────────────────────────

/** LivLive 固定短动作 id（RT2D-G §1：5 硬编码短动作 + away 待机离场；`.livliv` 包内动作只能按 id 触发） */
export const LivlivMotionActionSchema = z.enum(['nod', 'shake', 'tilt', 'hop', 'shy', 'away']);
export type LivlivMotionAction = z.infer<typeof LivlivMotionActionSchema>;

// ───────────────────────── 视线（§10 gaze） ─────────────────────────

/**
 * 视线目标：`'pointer'` = 渲染器跟随指针自算（follow.ts 路径）；`'explicit'` = 用本命令的 x/y；
 * `null` = 交还模型默认视线。x/y 归一化到 [-1, 1]（画布坐标）。
 */
export const RealtimeGazeSchema = z.object({
  x: z.number().min(-1).max(1),
  y: z.number().min(-1).max(1),
  target: z.enum(['pointer', 'explicit']).nullable(),
});
export type RealtimeGaze = z.infer<typeof RealtimeGazeSchema>;

// ───────────────────────── 中断语义与完成上报（替代无载荷 ended） ─────────────────────────

/** 中断语义：never = P0 接管级独占；on_complete = 播完才让位；immediate = 可被同层/低层随时替换 */
export const RealtimeInterruptibilitySchema = z.enum(['never', 'on_complete', 'immediate']);
export type RealtimeInterruptibility = z.infer<typeof RealtimeInterruptibilitySchema>;

/** 动作完成上报：渲染器按**可观测包络**（参数增量 < ε 持续 N 帧）判定，不用定时器猜时长（ended.ts 纪律） */
export const MotionCompletionStatusSchema = z.enum(['completed', 'interrupted', 'failed']);
export type MotionCompletionStatus = z.infer<typeof MotionCompletionStatusSchema>;

export const MotionCompletionSchema = z.object({
  motionId: z.string().min(1),
  status: MotionCompletionStatusSchema,
  elapsedMs: z.number().nonnegative(),
});
export type MotionCompletion = z.infer<typeof MotionCompletionSchema>;

// ───────────────────────── 能力声明（替代自由字符串 capabilities） ─────────────────────────

/** 渲染器真实能力（由模型加载结果 + 渲染器确定并上报；编排层据此裁剪命令面） */
export const RealtimeCapabilitySchema = z.enum([
  'webgl2',
  'mesh_deform',
  'chain_physics',
  'lip_sync_vowel',
  'expression_set',
  'gaze',
  'fullbody_anchors',
  'pose_snapshot',
  'offline_render',
]);
export type RealtimeCapability = z.infer<typeof RealtimeCapabilitySchema>;

// ───────────────────────── 身份上下文（每条命令 / 上报 / 快照都带） ─────────────────────────

/**
 * 实时表演的身份上下文（RT2D-G §3.2）：
 * - `petInstanceId`：窗口实例（渲染层现用 IPC agentId）；同角色多开时区分；
 * - `embodimentInstanceId`：同角色同化身的多实例（桌面 / OBS / 编辑预览各自一个）；
 * - `generation`：单调递增世代号（渲染层 `manifestLoadSeq` 同语义）；过期命令/快照直接丢弃。
 */
export const RealtimeTargetSchema = z.object({
  characterId: z.string().min(1),
  petInstanceId: z.string().min(1),
  embodimentInstanceId: z.string().min(1),
  assetVersion: z.string().min(1),
  generation: z.number().int().nonnegative(),
});
export type RealtimeTarget = z.infer<typeof RealtimeTargetSchema>;

// ───────────────────────── 表演命令（编排层 → 渲染器） ─────────────────────────

/**
 * 实时表演命令。字段语义（RT2D-G §3.2 / §6）：
 * - `weight` 是**混合权重**（同层多通道加权），不是 `PetAvatarClip.weight` 的选择概率；
 * - `priority` 用六层优先级；`vocal_lipsync` 对身体层的豁免在 PerformanceDirector 内实现（10F），契约只携带；
 * - `interruptibility` 启用既有 `PetActionScript.interruptible` 的语义（animation.ts 有字段、解析端从未读取）；
 * - `fadeInMs/fadeOutMs` 缺省 120/180（RT2D-G §3.2 草案值）。
 */
export const RealtimePerformanceCommandSchema = z
  .object({
    target: RealtimeTargetSchema,
    /** 动作 id，命名空间 = manifest.meshModel.motions[].motionId */
    motionId: z.string().min(1).optional(),
    motionChannel: RealtimeMotionChannelSchema,
    /** 编排层声明想驱动的参数量程（可省）；**真实可用面以渲染器上报为准** */
    parameterRange: z.array(RealtimeParameterRangeSchema).optional(),
    /** 表情 id：命名空间 = 模型自带表情词表（capabilities 含 'expression_set' 才有效） */
    expression: z.string().min(1).optional(),
    /** 表情/动作强度 0..1 */
    intensity: z.number().min(0).max(1).optional(),
    gaze: RealtimeGazeSchema.optional(),
    /** 口型帧：viseme（5 态启发式，非音素）+ amplitude */
    lipSync: LipSyncFrameSchema.optional(),
    weight: z.number().min(0).max(1),
    priority: PerformancePriorityLayerSchema,
    fadeInMs: z.number().int().nonnegative().default(120),
    fadeOutMs: z.number().int().nonnegative().default(180),
    interruptibility: RealtimeInterruptibilitySchema,
  })
  .superRefine((cmd, ctx) => {
    if (cmd.motionChannel === 'lip_sync' && cmd.lipSync === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lipSync'],
        message: "motionChannel='lip_sync' 的命令必须携带 lipSync 帧（取消语义 = closed 帧、amplitude 0）",
      });
    }
  });
export type RealtimePerformanceCommand = z.infer<typeof RealtimePerformanceCommandSchema>;

// ───────────────────────── 渲染上报（渲染器 → 宿主） ─────────────────────────

/**
 * 渲染器上报（RT2D-G §3.2）：首帧真实上屏时刻、真实能力面、动作完成与 context 丢失。
 * `renderReady=false + contextLost=true` → 宿主挂回落画面并在 webglcontextrestored 后重载（10D）。
 */
export const RealtimePerformanceReportSchema = z.object({
  target: RealtimeTargetSchema,
  /** 模型加载完成且首帧已真实上屏（§9「首帧提交必须有真实画面证据」） */
  renderReady: z.boolean(),
  /** 首帧上屏时刻（monotonicMs 口径）；renderReady=false 时缺省 */
  firstFrameAtMs: z.number().nonnegative().optional(),
  capabilities: z.array(RealtimeCapabilitySchema),
  parameterRange: z.array(RealtimeParameterRangeSchema),
  motionCompletion: MotionCompletionSchema.optional(),
  contextLost: z.boolean().optional(),
});
export type RealtimePerformanceReport = z.infer<typeof RealtimePerformanceReportSchema>;

// ───────────────────────── 跨进程姿态快照（§13，10G OBS 投影消费） ─────────────────────────

/**
 * 姿态快照（桌面 → /ws 广播 → OBS / 编辑预览离线重绘）。
 * - `seq` 会话内单调递增；订阅方收到非单调 seq → 丢弃并重新拉全量快照；
 * - `monotonicMs` 用 performance.now() 口径，**不做墙钟**（跨机不可比）；
 * - `params` 是可 JSON 化的参数快照（与 LivLive PlaybackPose 同构）；键必须是规范参数 id；
 * - `staleAfterMs`：订阅方超过该时长未收到新快照 → 回退待机（超时回退是 10G 验收项）。
 */
export const PerformanceStateSnapshotSchema = z
  .object({
    sessionId: z.string().min(1),
    characterId: z.string().min(1),
    embodimentInstanceId: z.string().min(1),
    assetVersion: z.string().min(1),
    generation: z.number().int().nonnegative(),
    seq: z.number().int().nonnegative(),
    monotonicMs: z.number().nonnegative(),
    instanceKind: z.enum(['desktop', 'obs', 'editor-preview']),
    params: z.record(z.string(), z.number()),
    expression: z.string().nullable(),
    activeChannels: z.array(RealtimeMotionChannelSchema).default([]),
    staleAfterMs: z.number().positive(),
  })
  .superRefine((snapshot, ctx) => {
    for (const key of Object.keys(snapshot.params)) {
      if (!RealtimeParameterIdSchema.safeParse(key).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['params'],
          message: `params 含未登记的参数 id：${key}（合法集合见 RealtimeParameterIdSchema）`,
        });
        break;
      }
    }
  });
export type PerformanceStateSnapshot = z.infer<typeof PerformanceStateSnapshotSchema>;
