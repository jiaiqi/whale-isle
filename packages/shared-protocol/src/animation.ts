import { z } from 'zod';

/**
 * Whale Isle V2 — 桌宠动画资产与动作剧本契约
 *
 * 工单：V2-P2-11（小星 Gemini 娘动画资产生产与 dsh-pet 制作方法融合）
 * 参考：dsh-pet @ 556547af0c7fddb266b21f9e33662002288e5232（代码 MIT / 素材 CC BY-NC-SA 4.0）
 * 方法来源：仅借 dsh-pet 的「统一锚点 + 十秒分镜 + 母版归一化 + 世代号防旧回调」方法结构，
 *           **不搬运其角色图、提示词正文或任何大肥鱼形象描述**。
 *
 * 与既有契约的正交关系：
 *   - `PetActionState`（11 态）回答「桌宠此刻处于什么行为/情绪」。
 *   - `PetActionKind`（本文件）回答「这个片段如何播放」。
 *   二者正交，**不得把 kind 塞进 PetActionState**——那会让既有 manifest 与音频租约存量数据全部失效。
 */

/**
 * 动作播放类型（需求书第八节）。
 *
 * - ONE_SHOT：普通单次动画，结束回到规定姿态
 * - LOOP：持续循环，首尾姿态及运动相位相容
 * - ENTER：进入持续状态（如「入睡」）
 * - EXIT：退出持续状态（如「醒来」）
 * - DIRECTIONAL：具有明确朝向的动作
 * - EVENT：由真实软件事件触发的表现
 */
export const PetActionKindSchema = z.enum([
  'ONE_SHOT',
  'LOOP',
  'ENTER',
  'EXIT',
  'DIRECTIONAL',
  'EVENT',
]);
export type PetActionKind = z.infer<typeof PetActionKindSchema>;

/**
 * 睡眠等持续状态的分段角色（dsh-pet sleep-machine 的 start/loop/end 三段接力）。
 *
 * 既有 `PetAvatarClip.loop: boolean` 只能表达「循环 / 非循环」二元，无法表达三段接力，
 * 故新增正交维度；既有 clip 无此字段时默认不参与分段编排（保持向后兼容）。
 */
export const AnimationSegmentRoleSchema = z.enum(['start', 'loop', 'end']);
export type AnimationSegmentRole = z.infer<typeof AnimationSegmentRoleSchema>;

/** 动作朝向。'none' 表示该动作无明确朝向（不做镜像决策）。 */
export const AnimationFacingSchema = z.enum(['left', 'right', 'none']);
export type AnimationFacing = z.infer<typeof AnimationFacingSchema>;

/** 触发条件的字段比较算子 */
export const AnimationConditionOperatorSchema = z.enum([
  'eq',
  'ne',
  'gt',
  'lt',
  'gte',
  'lte',
  'in',
]);
export type AnimationConditionOperator = z.infer<typeof AnimationConditionOperatorSchema>;

/** 单条触发条件：字段 + 算子 + 值 */
export const AnimationConditionSchema = z.object({
  field: z.string().min(1),
  op: AnimationConditionOperatorSchema,
  value: z.unknown(),
});
export type AnimationCondition = z.infer<typeof AnimationConditionSchema>;

/**
 * 动作触发条件。
 *
 * `event` 是**真实软件事件名**（如 'danmaku' / 'click' / 'rice_level' / 'game_action'），
 * 不是剧情描述。动作标签不得授予真实工具执行权限。
 */
export const AnimationTriggerSchema = z.object({
  event: z.string().min(1),
  regex: z.string().optional(),
  conditions: z.array(AnimationConditionSchema).default([]),
});
export type AnimationTrigger = z.infer<typeof AnimationTriggerSchema>;

/** 关键帧：时刻 + 姿态 + 次级运动 */
export const AnimationKeyframeSchema = z.object({
  atMs: z.number().int().nonnegative(),
  /** 该时刻的姿态描述（与 Character Bible 的表情规则协同） */
  pose: z.string().optional(),
  /** 次级运动（尾巴摆动、发丝飘动、披肩抖动等） */
  secondaryMotion: z.array(z.string()).default([]),
  note: z.string().optional(),
});
export type AnimationKeyframe = z.infer<typeof AnimationKeyframeSchema>;

/** 动作时间轴 */
export const AnimationTimelineSchema = z.object({
  durationMs: z.number().int().positive(),
  fps: z.number().int().min(1).max(120).default(24),
  keyframes: z.array(AnimationKeyframeSchema).default([]),
});
export type AnimationTimeline = z.infer<typeof AnimationTimelineSchema>;

/** 角色根位置偏移（相对归一化母版的角色根锚点） */
export const AnimationRootOffsetSchema = z.object({
  x: z.number().default(0),
  y: z.number().default(0),
});
export type AnimationRootOffset = z.infer<typeof AnimationRootOffsetSchema>;

/**
 * 运动边界（相对角色根位置的安全范围）。
 *
 * 需求书第十一节要求区分「主体身体锚点 / 道具范围 / 尾巴范围 / 全部画面边界」，
 * 此处给主体与道具两档，尾巴范围由素材自带的 alpha 包围盒隐式承载。
 */
export const AnimationMotionBoundsSchema = z.object({
  minX: z.number().default(0),
  maxX: z.number().default(0),
  minY: z.number().default(0),
  maxY: z.number().default(0),
});
export type AnimationMotionBounds = z.infer<typeof AnimationMotionBoundsSchema>;

/** 安全边距（占画幅比例，0~0.5） */
export const AnimationSafeMarginSchema = z.object({
  top: z.number().min(0).max(0.5).default(0.15),
  bottom: z.number().min(0).max(0.5).default(0.1),
  left: z.number().min(0).max(0.5).default(0.1),
  right: z.number().min(0).max(0.5).default(0.1),
});
export type AnimationSafeMargin = z.infer<typeof AnimationSafeMarginSchema>;

/** 音频策略：none=无声 / duck=让位给语音 / exclusive=独占 */
export const AnimationAudioPolicySchema = z.enum(['none', 'duck', 'exclusive']);
export type AnimationAudioPolicy = z.infer<typeof AnimationAudioPolicySchema>;

/** 资源预算（单片段上限，超限拒绝晋升） */
export const AnimationBudgetSchema = z.object({
  maxSizeBytes: z.number().int().positive().optional(),
  maxDurationMs: z.number().int().positive().optional(),
});
export type AnimationBudget = z.infer<typeof AnimationBudgetSchema>;

/** 回退策略：资源缺失或生成失败时退回的合法动作 */
export const AnimationFallbackSchema = z.object({
  actionState: z.string().min(1),
  clipId: z.string().optional(),
});
export type AnimationFallback = z.infer<typeof AnimationFallbackSchema>;

/**
 * 动作剧本（需求书第六节逐项字段）。
 *
 * 与 `CharacterBible` 分工：Bible 承载**角色静态设定**（外观、表情规则、风格约束），
 * ActionScript 承载**单个动作的元数据**（何时播、怎么播、边界在哪、失败怎么退）。
 * 两者不混装——把时间轴塞进 Bible 会污染角色身份语义。
 */
export const PetActionScriptSchema = z.object({
  scriptId: z.string().min(1),
  characterId: z.string().min(1),
  /** 语义槽位锚（复用既有 PetActionState 的取值域，契约层以 string 保持正交） */
  actionState: z.string().min(1),
  /** 播放类型 */
  kind: PetActionKindSchema,
  /**
   * 分段接力中的角色（V2-P2-11E）。
   *
   * ★ 与 `PetAvatarClip.segmentRole` 配对：剧本声明「我是哪一段」，
   *   槽位里的片段声明「我是哪一段」，运行时据此**精确选中**对应片段。
   *
   * 背景（dsh-pet 睡眠三段）：start / loop / end 三段素材齐备，但同属一个语义槽位，
   *   靠「取槽位第一个 clip」无法区分三段——必须显式标段。
   *
   * 语义：缺省 = 该剧本不参与分段编排（取槽位首个片段，与既有行为逐位一致）。
   */
  segmentRole: AnimationSegmentRoleSchema.optional(),
  /** 动作语义（人话描述这个动作在演什么） */
  semantic: z.string().min(1),
  /** 触发条件 */
  trigger: AnimationTriggerSchema,
  /** 时间轴 */
  timeline: AnimationTimelineSchema,
  /** 起始姿态 */
  startPose: z.string().optional(),
  /** 结束姿态 */
  endPose: z.string().optional(),
  /** 朝向 */
  facing: AnimationFacingSchema.default('none'),
  /**
   * 是否允许水平镜像。
   *
   * ★ 异色瞳角色的关键闸门：小星 Gemini 娘有「观察者左紫右金」异色瞳与不对称服装
   * （披肩、发饰固定在角色左侧），镜像会直接违反角色身份锁的禁改项。
   *
   * 缺省 true 保持既有角色（小鲸）行为不变；禁镜像角色必须显式置 false。
   * （本契约为新增，无下游手工构造依赖，故可用 `.default(true)`；
   *  clip 侧的 `PetAvatarClip.mirrorAllowed` 因影响既有类型面故用 `.optional()`。）
   */
  mirrorAllowed: z.boolean().default(true),
  /** 过渡套装（进入/退出该状态时穿脱的服装） */
  transitionOutfit: z.string().optional(),
  /** 角色根位置 */
  rootOffset: AnimationRootOffsetSchema.optional(),
  /** 运动边界 */
  motionBounds: AnimationMotionBoundsSchema.optional(),
  /** 道具（要求「无→有→无」闭环的动作必须登记） */
  props: z.array(z.string()).default([]),
  /** 情绪 */
  emotion: z.string().optional(),
  /** 安全边距 */
  safeMargin: AnimationSafeMarginSchema.optional(),
  /** 可打断性：false 表示用户交互不得抢占该动作 */
  interruptible: z.boolean().default(true),
  /** 权重（0~100，与既有 clip.weight 同量纲） */
  weight: z.number().min(0).max(100).default(10),
  /** 冷却（毫秒） */
  cooldownMs: z.number().int().nonnegative().default(0),
  /** 音频策略 */
  audioPolicy: AnimationAudioPolicySchema.default('none'),
  /** 回退策略 */
  fallback: AnimationFallbackSchema.optional(),
  /** 资源预算 */
  budget: AnimationBudgetSchema.optional(),
  /** 身份锚点版本与哈希——动作提示词与视频生成请求必须记录实际引用的锚点版本 */
  identityAnchor: z.object({
    path: z.string().min(1),
    sha256: z.string().min(1),
    revision: z.string().optional(),
  }).optional(),
  /** 生成记录（引用 AssetProvenance / MediaJobSnapshot） */
  generationRecord: z.array(z.string()).default([]),
  /** 审核状态 */
  reviewStatus: z.enum(['draft', 'generated', 'reviewing', 'approved', 'rejected']).default('draft'),
});
export type PetActionScript = z.infer<typeof PetActionScriptSchema>;

/**
 * 视频生成 Provider 能力位（需求书第九节）。
 *
 * ★ 诚实口径：没有真实首尾帧控制能力的服务不得宣称支持精确首尾衔接。
 * `supportsFirstFrameLock` 只在 Provider **实际**支持锁定首帧时为 true。
 */
export const MediaVideoProviderCapabilitySchema = z.object({
  providerId: z.string().min(1),
  supportsImageToVideo: z.boolean(),
  supportsTextToVideo: z.boolean(),
  supportsDurationControl: z.boolean(),
  /** 首帧锁定（角色一致性关键） */
  supportsFirstFrameLock: z.boolean(),
  /** 尾帧锁定（精确首尾衔接）——大多数服务不支持，默认 false */
  supportsLastFrameLock: z.boolean().default(false),
  maxDurationMs: z.number().int().optional(),
  maxReferenceImages: z.number().int().min(0).max(8).optional(),
});
export type MediaVideoProviderCapability = z.infer<typeof MediaVideoProviderCapabilitySchema>;

/** 视频生成任务请求（图生视频） */
export const MediaVideoJobRequestSchema = z.object({
  characterId: z.string().min(1),
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  /** 关联的动作剧本 */
  scriptId: z.string().optional(),
  prompt: z.string().min(1),
  /** 图生视频输入：已批准的角色参考图 */
  referenceImagePaths: z.array(z.string().min(1)).min(1).max(8),
  durationMs: z.number().int().min(500).max(30_000),
  aspect: z.string().default('16:9'),
  fps: z.number().int().min(12).max(60).default(24),
  seed: z.number().int().optional(),
  /** 身份锚点版本与哈希（必须记录实际引用的版本） */
  identityAnchor: z.object({
    path: z.string().min(1),
    sha256: z.string().min(1),
    revision: z.string().optional(),
  }).optional(),
});
export type MediaVideoJobRequest = z.infer<typeof MediaVideoJobRequestSchema>;

/** 视频生成任务快照（异步三段式：submit → poll → download） */
export const MediaVideoJobSnapshotSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum([
    'queued',
    'submitting',
    'generating',
    'polling',
    'downloading',
    'review_required',
    'approved',
    'failed',
    'cancelled',
  ]),
  /** 轮询句柄 */
  operationId: z.string().optional(),
  /** 进度 0~1 */
  progress: z.number().min(0).max(1).default(0),
  outputPath: z.string().optional(),
  /** 已花费成本（美元） */
  costUsd: z.number().nonnegative().default(0),
  /** 失败原因（如实回填，不得吞掉） */
  error: z.string().optional(),
  updatedAt: z.string().min(1),
});
export type MediaVideoJobSnapshot = z.infer<typeof MediaVideoJobSnapshotSchema>;

/**
 * 生成预算闸门（需求书第九节「不未经授权批量消耗付费额度」）。
 *
 * 缺省全部为 undefined 表示**未设闸门**；生产方必须显式配置后才允许批量提交。
 */
export const MediaBudgetSchema = z.object({
  maxCostUsd: z.number().positive(),
  spentUsd: z.number().nonnegative().default(0),
  maxJobs: z.number().int().positive(),
  /**
   * V2-P2-11P：已提交的件数（向后兼容，默认 0）。
   * 原契约只有 spentUsd（已花成本）没有已用件数 → 闸门算不出「还能再提交几件」。
   */
  spentJobs: z.number().int().nonnegative().default(0),
  maxConcurrent: z.number().int().min(1).max(16).default(2),
});
export type MediaBudget = z.infer<typeof MediaBudgetSchema>;

/**
 * WebM 片段质检报告（需求书第十二节「Alpha 验证」）。
 *
 * 关键纪律：**不得把源视频生成器声称的透明能力当作实际 Alpha 证据**。
 * 必须实抽帧验证 `hasAlpha` 与 `alphaOpaqueRatio` / `alphaTransparentRatio`。
 */
export const WebmClipInspectionSchema = z.object({
  valid: z.boolean(),
  codec: z.string().optional(),
  width: z.number().int().nonnegative().default(0),
  height: z.number().int().nonnegative().default(0),
  /** 实测存在 alpha 轨道（不采信生成器声明） */
  hasAlpha: z.boolean().default(false),
  durationMs: z.number().int().nonnegative().default(0),
  fps: z.number().int().nonnegative().default(0),
  /** 首帧 sha256 */
  firstFrameSha256: z.string().optional(),
  /** 尾帧 sha256 */
  lastFrameSha256: z.string().optional(),
  /** 首尾帧是否像素级一致（循环段无缝的判据） */
  loopSeamless: z.boolean().default(false),
  /** 黑帧占比 */
  blackFrameRatio: z.number().min(0).max(1).default(0),
  /** 不透明像素占比（有 alpha 时应显著小于 1） */
  alphaOpaqueRatio: z.number().min(0).max(1).default(1),
  /** 完全透明像素占比 */
  alphaTransparentRatio: z.number().min(0).max(1).default(0),
  /** 角色脚底基线偏差（像素，正数表示高于标称基线） */
  footlineDeviationPx: z.number().optional(),
  warnings: z.array(z.string()).default([]),
  errors: z.array(z.string()).default([]),
});
export type WebmClipInspection = z.infer<typeof WebmClipInspectionSchema>;
