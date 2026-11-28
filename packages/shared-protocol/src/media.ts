/**
 * Whale Isle V2 — MediaGenerationGateway、Character Bible、10 态资产管线与溯源契约（V2-P2-03 / Blueprint 06）
 */
import { z } from 'zod';
import { MediaBudgetSchema, WebmClipInspectionSchema } from './animation';
import {
  QuotaAuthStateSchema,
  QuotaBalanceMetricSchema,
  QuotaWindowMetricSchema,
} from './quota';

/** Blueprint 06 §8：统一十态资产管线 */
export const AssetPipelineStatusSchema = z.enum([
  'draft',
  'generating',
  'candidate',
  'processing',
  'validation_failed',
  'review_required',
  'approved',
  'published',
  'deprecated',
  'restricted',
]);
export type AssetPipelineStatus = z.infer<typeof AssetPipelineStatusSchema>;

export const MediaProviderKindSchema = z.enum([
  'local-coding-agent',
  'online-image-api',
  'online-3d-api',
  'local-3d-service',
  // V2-P2-11H：三种视频生产模式
  // · manual-import：用户在外部平台（豆包 / Flow / 即梦 / PixVerse…）生成后**手动导入**
  // · online-video-api：官方授权的视频生成 API
  // · local-video-local：本机推理工作流（MLX / ComfyUI 等）
  'manual-import',
  'online-video-api',
  'local-video-local',
]);
export type MediaProviderKind = z.infer<typeof MediaProviderKindSchema>;

export const MediaProviderCapabilitySchema = z.object({
  providerId: z.string().min(1),
  label: z.string().min(1),
  kind: MediaProviderKindSchema,
  protocol: z.string().min(1),
  supportsImageGen: z.boolean(),
  supportsImageEdit: z.boolean().default(false),
  supportsMultiRef: z.boolean().default(false),
  supports3dGen: z.boolean().default(false),
  /**
   * 是否支持视频生成（V2-P2-11）。
   *
   * ★ 诚实口径：缺省 false。仅当 Provider **实际**接通了视频生成并经真机验证时
   * 才可置 true——不得因「Provider 理论上支持」而宣称本仓已具备视频能力。
   */
  supportsVideoGen: z.boolean().default(false),
  /**
   * 是否支持**手动导入视频**（V2-P2-11H）。
   *
   * ★ 诚实口径：手动 Provider **自己不生成**视频（用户在外部平台生成后导入），
   *   故它的 `supportsVideoGen` 恒为 false，本位只表示「本仓能接收并处理用户带回来的视频产物」。
   */
  supportsManualVideoImport: z.boolean().default(false),
  available: z.boolean(),
  requiresOnlineBilling: z.boolean(),
  capabilityNote: z.string().default(''),
  verifiedStatus: z.enum(['real-device-verified', 'adapter-only']).default('adapter-only'),
});
export type MediaProviderCapability = z.infer<typeof MediaProviderCapabilitySchema>;

export const CharacterBibleRefSchema = z.object({
  role: z.enum(['front', 'side', 'back', 'portrait', 'sheet']),
  path: z.string().min(1),
  sha256: z.string().optional(),
  approved: z.boolean().default(false),
});
export type CharacterBibleRef = z.infer<typeof CharacterBibleRefSchema>;

export const CharacterBibleSchema = z.object({
  characterId: z.string().min(1),
  displayName: z.string().min(1),
  version: z.number().int().positive().default(1),
  referenceImages: z.array(CharacterBibleRefSchema).default([]),
  traits: z.object({
    hairstyle: z.string().default(''),
    eyes: z.string().default(''),
    palette: z.array(z.string()).default([]),
    outfit: z.string().default(''),
    proportions: z.string().default('2.5头身 Q 版'),
    signatureAccessories: z.array(z.string()).default([]),
  }),
  expressionRules: z.array(z.string()).default([]),
  styleConstraints: z.array(z.string()).default([]),
  forbiddenChanges: z.array(z.string()).default([]),
  updatedAt: z.string().min(1),
});
export type CharacterBible = z.infer<typeof CharacterBibleSchema>;

/** Blueprint 06 §9：资产来源与授权矩阵 */
export const AssetProvenanceSchema = z.object({
  sourceType: z.enum(['ai-generated', 'user-upload', 'third-party-import']),
  author: z.string().optional(),
  repoOrUrl: z.string().optional(),
  license: z.string().min(1),
  allowCommercial: z.boolean(),
  allowLivestream: z.boolean(),
  allowRedistribution: z.boolean(),
  modelProvider: z.string().optional(),
  modelId: z.string().optional(),
  inputRefPaths: z.array(z.string()).default([]),
  generatedAt: z.string().min(1),
  sha256: z.string().min(1),
  reviewNotes: z.array(z.string()).default([]),
});
export type AssetProvenance = z.infer<typeof AssetProvenanceSchema>;

/**
 * 视频探测结果（V2-P2-11H）——**ffprobe 实测**，不是生成器声明。
 *
 * ★ 为什么要单独一份探测契约：手动导入的源文件来自用户外部平台（豆包 / Flow / 即梦 /
 *   PixVerse…），格式与编码**完全不可控**（可能是 mp4 / mov / webm，分辨率与帧率各异，
 *   可能带 alpha 也可能不带）。入库前必须**实测**它是什么，而不是相信用户或平台的描述。
 */
export const MediaVideoProbeSchema = z.object({
  /** 容器名（ffprobe format_name，如 matroska,webm / mov,mp4,m4a） */
  container: z.string().min(1),
  /** 视频编码（vp9 / h264 / hevc…） */
  codec: z.string().min(1),
  /**
   * 像素格式（yuv420p / yuva420p…）
   *
   * ★ 注意：ffprobe 对 **VP9-Alpha WebM 报的仍是 `yuv420p`**（matroska 不暴露 alpha 轨），
   *   所以本字段**不能**用来判断产物是否带 alpha——alpha 真值一律以抽帧实测为准。
   */
  pixFmt: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** 平均帧率（r_frame_rate 的分数值，如 24/1 → 24） */
  fps: z.number().nonnegative(),
  durationMs: z.number().nonnegative(),
  sizeBytes: z.number().int().nonnegative(),
  /**
   * 是否带 alpha 轨（WebM 的 `ALPHA_MODE=1` 轨标记）。
   *
   * ★ 重要坑位：ffmpeg 的 matroska 解复用器**不暴露** VP9 的 alpha 轨，
   *   所以「有轨标记」≠「像素真的透明」。像素级 alpha 真值必须由 Chromium
   *   （应用真实解码器）抽帧实测——见 `MediaVideoProcessReportSchema.alphaSource`。
   */
  hasAlphaTrack: z.boolean(),
  sha256: z.string().min(1),
  warnings: z.array(z.string()).default([]),
  errors: z.array(z.string()).default([]),
});
export type MediaVideoProbe = z.infer<typeof MediaVideoProbeSchema>;

/** 抠像方式（V2-P2-11H）。 */
export const MediaVideoKeyingModeSchema = z.enum([
  /** 源已带 alpha 或本身就是目标格式 → 不做抠像 */
  'none',
  /** 色键抠像（绿幕/蓝幕），参数由用户按实际拍摄给出 */
  'chroma',
  /** 导入人工抠像结果（matte 视频或图片，与源合成） */
  'manual-matte',
]);
export type MediaVideoKeyingMode = z.infer<typeof MediaVideoKeyingModeSchema>;

/**
 * 手动导入请求（V2-P2-11H）——用户在外部平台生成完，把产物带回来登记。
 *
 * ★ 必记三件事（否则资产无法追责）：
 *   ① **平台/模型/参数**（原样记录，不美化、不猜测）；
 *   ② **权利声明**（免费生成权 ≠ 商用权，分开记）；
 *   ③ **期望规格**（来自动作清单：640×360 / 24fps / 10.042s）。
 */
export const MediaManualImportRequestSchema = z.object({
  characterId: z.string().min(1),
  /** 动作标识（对应 action-list-v2 的 actionId，如「睡觉-开始」） */
  actionId: z.string().min(1),
  /** 源文件绝对路径 */
  sourceFilePath: z.string().min(1),
  platform: z.object({
    /** 平台标识（doubao / flow / jimeng / pixverse / local…） */
    platformId: z.string().min(1),
    label: z.string().min(1),
    /** 平台上的模型名（原样记录，不写历史额度） */
    modelId: z.string().min(1),
    /** 生成参数原样记录（分辨率/时长/种子/提示词摘要…） */
    generationParams: z.string().default(''),
    generatedAt: z.string().min(1),
  }),
  rights: z.object({
    license: z.string().min(1),
    /** 免费生成权限 ≠ 商业使用权限，分开记 */
    allowCommercial: z.boolean(),
    allowLivestream: z.boolean(),
    allowRedistribution: z.boolean(),
    /** 平台是否要求 AI 生成内容标识 */
    aiLabelRequired: z.boolean().default(false),
    /** 适用服务条款 / 授权说明摘要 */
    termsNote: z.string().default(''),
  }),
  keying: z.object({
    mode: MediaVideoKeyingModeSchema.default('none'),
    /** 色键颜色（0xRRGGBB），mode=chroma 时必填 */
    keyColor: z.string().regex(/^0x[0-9A-Fa-f]{6}$/).optional(),
    /** 色键容差 0~1 */
    similarity: z.number().min(0).max(1).optional(),
    /** 色键边缘过渡 0~1 */
    blend: z.number().min(0).max(1).optional(),
    /** 人工抠像结果文件（mode=manual-matte 时必填） */
    matteFilePath: z.string().optional(),
  }).default({ mode: 'none' }),
  expected: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    durationMs: z.number().int().positive(),
    fps: z.number().int().positive(),
  }),
});
export type MediaManualImportRequest = z.infer<typeof MediaManualImportRequestSchema>;

/**
 * 视频处理报告（V2-P2-11H）——一次手动导入的**实测**结果。
 *
 * ★ `alphaSource` 如实标注 alpha 真值来自哪里：
 *   · `chromium-frame`：应用真实解码器（Chromium）抽帧实测——最可信；
 *   · `intermediate-frame`：抠像后的中间帧实测（ffmpeg 读得到 alpha 时的路径）。
 */
export const MediaVideoProcessReportSchema = z.object({
  input: MediaVideoProbeSchema,
  /** 产出物的质检报告（复用 WebmClipInspection 契约——验收基线一致） */
  output: WebmClipInspectionSchema,
  keying: MediaVideoKeyingModeSchema,
  alphaSource: z.enum(['chromium-frame', 'intermediate-frame', 'none']),
  outputPath: z.string().min(1),
  outputSha256: z.string().min(1),
  warnings: z.array(z.string()).default([]),
});
export type MediaVideoProcessReport = z.infer<typeof MediaVideoProcessReportSchema>;

export const MediaCandidateItemSchema = z.object({
  candidateId: z.string().min(1),
  jobId: z.string().min(1),
  characterId: z.string().min(1),
  poseOrSlot: z.string().min(1),
  filePath: z.string().min(1),
  mimeType: z.string().min(1),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  sha256: z.string().min(1),
  status: AssetPipelineStatusSchema,
  provenance: AssetProvenanceSchema,
  /** 视频候选的实测处理报告（图像候选无此字段） */
  videoProcess: MediaVideoProcessReportSchema.optional(),
  qaWarnings: z.array(z.string()).default([]),
  createdAt: z.string().min(1),
  reviewedAt: z.string().optional(),
  reviewerNote: z.string().optional(),
});
export type MediaCandidateItem = z.infer<typeof MediaCandidateItemSchema>;

export const MediaJobStatusSchema = z.enum([
  'queued',
  'generating',
  // V2-P2-11：视频生成是「提交 → 轮询 → 下载」三段式，需要中间态可观测
  'polling',
  'downloading',
  'review_required',
  'approved',
  'failed',
  'cancelled',
]);
export type MediaJobStatus = z.infer<typeof MediaJobStatusSchema>;

export const MediaJobSnapshotSchema = z.object({
  jobId: z.string().min(1),
  characterId: z.string().min(1),
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  status: MediaJobStatusSchema,
  total: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  candidates: z.array(MediaCandidateItemSchema).default([]),
  error: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type MediaJobSnapshot = z.infer<typeof MediaJobSnapshotSchema>;

export const MediaJobSubmitRequestSchema = z.object({
  characterId: z.string().min(1),
  providerId: z.string().min(1),
  // V2-P2-11H：manual = 不发起任何生成调用，只建一个「等用户投喂产物」的任务
  protocol: z.enum(['openai', 'gemini', 'codex-cli', 'manual']),
  baseUrl: z.string().url().optional(),
  modelId: z.string().min(1),
  poses: z.array(z.string().min(1)).min(1).max(24),
  size: z.string().regex(/^\d{2,5}x\d{2,5}$/).default('1024x1024'),
  prompt: z.string().default(''),
  bible: CharacterBibleSchema.optional(),
  referenceImagePaths: z.array(z.string().min(1)).max(8).optional(),
});
export type MediaJobSubmitRequest = z.infer<typeof MediaJobSubmitRequestSchema>;

// ───────────────────────── 3D 生成与 Blender/VRM 管线（V2-P2-04 / Blueprint 06 §3 & §7） ─────────────────────────
export const Mesh3dProviderProtocolSchema = z.enum([
  'hunyuan3d-http',
  'tripo-http',
  'meshy-http',
  'custom-3d-http',
]);
export type Mesh3dProviderProtocol = z.infer<typeof Mesh3dProviderProtocolSchema>;

export const BlenderToolchainStatusSchema = z.object({
  available: z.boolean(),
  binary: z.string().nullable(),
  version: z.string().optional(),
  vrmAddonDetected: z.boolean().default(false),
  installHint: z.string(),
});
export type BlenderToolchainStatus = z.infer<typeof BlenderToolchainStatusSchema>;

export const VrmInspectionReportSchema = z.object({
  valid: z.boolean(),
  format: z.enum(['vrm-0.x', 'vrm-1.0', 'glb', 'invalid']),
  meshCount: z.number().int().nonnegative(),
  materialCount: z.number().int().nonnegative(),
  skinCount: z.number().int().nonnegative(),
  hasHumanoidRig: z.boolean(),
  missingCoreBones: z.array(z.string()).default([]),
  blendShapeNames: z.array(z.string()).default([]),
  hasLipSyncVisemes: z.boolean(),
  vrmVersion: z.string().optional(),
  licenseNote: z.string().optional(),
  sha256: z.string().min(1),
  errors: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
});
export type VrmInspectionReport = z.infer<typeof VrmInspectionReportSchema>;

export const Pipeline3dStageSchema = z.enum([
  'queued',
  'generating_mesh',
  'blender_postprocess',
  'qa_inspecting',
  'review_required',
  'approved',
  'published',
  'validation_failed',
  'failed',
]);
export type Pipeline3dStage = z.infer<typeof Pipeline3dStageSchema>;

export const Pipeline3dRequestSchema = z.object({
  characterId: z.string().min(1),
  providerId: z.string().min(1),
  protocol: Mesh3dProviderProtocolSchema,
  endpoint: z.string().url(),
  modelId: z.string().min(1).default('hunyuan3d-2'),
  inputImagePaths: z.array(z.string().min(1)).min(1).max(4),
  prompt: z.string().default(''),
  targetPolycount: z.number().int().min(1000).max(200000).default(25000),
  exportVrm: z.boolean().default(true),
  runBlenderPostprocess: z.boolean().default(true),
});
export type Pipeline3dRequest = z.infer<typeof Pipeline3dRequestSchema>;

export const Pipeline3dJobSnapshotSchema = z.object({
  jobId: z.string().min(1),
  characterId: z.string().min(1),
  providerId: z.string().min(1),
  stage: Pipeline3dStageSchema,
  rawMeshPath: z.string().optional(),
  processedVrmPath: z.string().optional(),
  inspection: VrmInspectionReportSchema.optional(),
  provenance: AssetProvenanceSchema.optional(),
  blenderLog: z.string().optional(),
  error: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type Pipeline3dJobSnapshot = z.infer<typeof Pipeline3dJobSnapshotSchema>;

/** V2-P2-05：Character Bible 更新与参考图挂载契约 */
export const CharacterBibleUpsertRequestSchema = z.object({
  characterId: z.string().min(1),
  displayName: z.string().min(1),
  referenceImages: z.array(CharacterBibleRefSchema).optional(),
  traits: z
    .object({
      hairstyle: z.string().default(''),
      eyes: z.string().default(''),
      palette: z.array(z.string()).default([]),
      outfit: z.string().default(''),
      proportions: z.string().default('2.5头身 Q 版'),
      signatureAccessories: z.array(z.string()).default([]),
    })
    .default({
      hairstyle: '',
      eyes: '',
      palette: [],
      outfit: '',
      proportions: '2.5头身 Q 版',
      signatureAccessories: [],
    }),
  expressionRules: z.array(z.string()).default([]),
  styleConstraints: z.array(z.string()).default([]),
  forbiddenChanges: z.array(z.string()).default([]),
});
export type CharacterBibleUpsertRequest = z.infer<typeof CharacterBibleUpsertRequestSchema>;

export const CharacterBibleAttachRefRequestSchema = z.object({
  characterId: z.string().min(1),
  role: z.enum(['front', 'side', 'back', 'portrait', 'sheet']),
  path: z.string().min(1),
  approved: z.boolean().default(false),
});
export type CharacterBibleAttachRefRequest = z.infer<typeof CharacterBibleAttachRefRequestSchema>;

/** V2-P2-05：Live2D / 2D 分层资产质检与商业隔离契约 */
export const Live2dLayerRoleSchema = z.enum([
  'hair_front',
  'hair_back',
  'eyes',
  'brows',
  'mouth',
  'face',
  'body',
  'outfit',
  'accessory',
  'other',
]);
export type Live2dLayerRole = z.infer<typeof Live2dLayerRoleSchema>;

export const Live2dAssetInspectionSchema = z.object({
  valid: z.boolean(),
  format: z.enum(['cubism-model3', 'layered-2d-pack', 'unknown']),
  model3Path: z.string().optional(),
  mocPath: z.string().optional(),
  textures: z.array(z.string()).default([]),
  detectedLayers: z.array(Live2dLayerRoleSchema).default([]),
  missingRecommendedLayers: z.array(Live2dLayerRoleSchema).default([]),
  expressions: z.array(z.string()).default([]),
  motions: z.array(z.string()).default([]),
  parameters: z.array(z.string()).default([]),
  hasMouthOpenParam: z.boolean(),
  hasEyeBlinkParams: z.boolean(),
  hasHeadAngleParams: z.boolean(),
  lipSyncReady: z.boolean(),
  physicsPresent: z.boolean(),
  sha256: z.string().min(1),
  warnings: z.array(z.string()).default([]),
  errors: z.array(z.string()).default([]),
});
export type Live2dAssetInspection = z.infer<typeof Live2dAssetInspectionSchema>;

export const AssetDistributionChannelSchema = z.enum([
  'local_personal',
  'livestream_public',
  'commercial_distribution',
  'redistribution',
]);
export type AssetDistributionChannel = z.infer<typeof AssetDistributionChannelSchema>;

export const LicenseDistributionCheckSchema = z.object({
  allowed: z.boolean(),
  channel: AssetDistributionChannelSchema,
  license: z.string().min(1),
  licenseScope: z.enum(['DEV_ONLY_NON_COMMERCIAL', 'COMMERCIAL_READY', 'REVIEW_REQUIRED']),
  reason: z.string().min(1),
  attributionRequired: z.boolean(),
  attributionText: z.string().optional(),
});
export type LicenseDistributionCheck = z.infer<typeof LicenseDistributionCheckSchema>;

export const Asset2dStudioPackageSchema = z.object({
  packageId: z.string().min(1),
  characterId: z.string().min(1),
  displayName: z.string().min(1),
  kind: z.enum(['live2d', 'layered-2d', 'sprite-2d', 'crosspet-import']),
  rootDir: z.string().min(1),
  status: AssetPipelineStatusSchema,
  provenance: AssetProvenanceSchema,
  live2dInspection: Live2dAssetInspectionSchema.optional(),
  poseCount: z.number().int().nonnegative().default(0),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type Asset2dStudioPackage = z.infer<typeof Asset2dStudioPackageSchema>;

/** V2-P2-05：CrossPet 全量合法导入契约 */
export const CrossPetImportRequestSchema = z.object({
  sourceDir: z.string().min(1).optional(),
  characterIds: z.array(z.string().min(1)).optional(),
  overwrite: z.boolean().default(false),
  includeSkins: z.boolean().default(true),
  includeEggs: z.boolean().default(true),
  bindCharacterBible: z.boolean().default(true),
});
export type CrossPetImportRequest = z.infer<typeof CrossPetImportRequestSchema>;

export const CrossPetImportedEntrySchema = z.object({
  slug: z.string().min(1),
  customId: z.string().min(1),
  characterId: z.string().min(1),
  displayName: z.string().min(1),
  category: z.enum(['base', 'skin', 'egg']),
  poseCount: z.number().int().nonnegative(),
  skipped: z.boolean(),
  reason: z.string().optional(),
  licenseScope: z.literal('DEV_ONLY_NON_COMMERCIAL'),
  attribution: z.string().min(1),
  bibleUpdated: z.boolean(),
  provenance: AssetProvenanceSchema,
});
export type CrossPetImportedEntry = z.infer<typeof CrossPetImportedEntrySchema>;

export const CrossPetImportResultSchema = z.object({
  ok: z.boolean(),
  sourceDir: z.string().min(1),
  licenseFileFound: z.boolean(),
  licenseTextSummary: z.string(),
  totalDiscovered: z.number().int().nonnegative(),
  importedCount: z.number().int().nonnegative(),
  skippedCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  entries: z.array(CrossPetImportedEntrySchema),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
});
export type CrossPetImportResult = z.infer<typeof CrossPetImportResultSchema>;

/** V2-P2-06：11 步游戏像素人物流水线与 Stardew Avatar Mod 导出核验契约 */
export const PixelPipelineStepSchema = z.object({
  step: z.number().int().min(1).max(11),
  id: z.string().min(1),
  label: z.string().min(1),
  status: z.enum(['ok', 'warn', 'failed', 'skipped']),
  detail: z.string(),
});
export type PixelPipelineStep = z.infer<typeof PixelPipelineStepSchema>;

export const PixelSpriteQaReportSchema = z.object({
  valid: z.boolean(),
  tier: z.enum(['1x', '2x', '4x']),
  width: z.number().int().nonnegative(),
  height: z.number().int().nonnegative(),
  cols: z.number().int().nonnegative(),
  rows: z.number().int().nonnegative(),
  cellWidth: z.number().int().nonnegative(),
  cellHeight: z.number().int().nonnegative(),
  emptyCells: z.number().int().nonnegative(),
  opaquePixels: z.number().int().nonnegative(),
  colorCount: z.number().int().nonnegative(),
  warnings: z.array(z.string()).default([]),
  errors: z.array(z.string()).default([]),
});
export type PixelSpriteQaReport = z.infer<typeof PixelSpriteQaReportSchema>;

export const PixelAvatarJobRequestSchema = z.object({
  characterId: z.string().min(1),
  displayName: z.string().min(1),
  sourcePngPath: z.string().min(1),
  tier: z.enum(['1x', '2x', '4x']).default('2x'),
  sourceType: z.enum(['ai-generated', 'user-upload', 'third-party-import']).default('user-upload'),
  license: z.string().min(1).default('SELF_OWNED_COMMERCIAL'),
  allowCommercial: z.boolean().default(true),
  allowLivestream: z.boolean().default(true),
  allowRedistribution: z.boolean().default(false),
  author: z.string().optional(),
  maxEmptyCells: z.number().int().min(0).max(24).default(4),
});
export type PixelAvatarJobRequest = z.infer<typeof PixelAvatarJobRequestSchema>;

export const PixelAvatarJobSnapshotSchema = z.object({
  jobId: z.string().min(1),
  characterId: z.string().min(1),
  displayName: z.string().min(1),
  tier: z.enum(['1x', '2x', '4x']),
  status: AssetPipelineStatusSchema,
  compiledPrompt: z.string().min(1),
  sourcePngPath: z.string().min(1),
  outputPngPath: z.string().optional(),
  qa: PixelSpriteQaReportSchema.optional(),
  provenance: AssetProvenanceSchema.optional(),
  steps: z.array(PixelPipelineStepSchema),
  exportedModsDir: z.string().optional(),
  error: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type PixelAvatarJobSnapshot = z.infer<typeof PixelAvatarJobSnapshotSchema>;

export const StardewAvatarExportVerificationSchema = z.object({
  ok: z.boolean(),
  modDir: z.string().min(1),
  modInstalled: z.boolean(),
  dllCompiled: z.boolean(),
  dllSha256: z.string().optional(),
  dllMatchesPublish: z.boolean().optional(),
  manifestVersion: z.string().optional(),
  uniqueId: z.string().optional(),
  activeAvatarValid: z.boolean(),
  syncedCharacterId: z.string().optional(),
  spriteValid: z.boolean(),
  spriteFile: z.string().optional(),
  spriteTier: z.enum(['1x', '2x', '4x']).optional(),
  spriteWidth: z.number().int().nonnegative().optional(),
  spriteHeight: z.number().int().nonnegative().optional(),
  realDeviceInGameVisualVerified: z.literal(false),
  issues: z.array(z.string()),
  warnings: z.array(z.string()),
});
export type StardewAvatarExportVerification = z.infer<typeof StardewAvatarExportVerificationSchema>;

/** V2-P2-07：统一十态 AssetRegistry、舞台/场景与声音资产创作及版本回滚契约 */
export const AssetRegistryCategorySchema = z.enum([
  'avatar_2d',
  // V2-P2-11：动画片段（VP9-Alpha WebM）纳入统一资产治理，享受版本化与回滚
  'avatar_webm',
  'live2d',
  'vrm_3d',
  'pixel_sprite',
  'stage_background',
  'desktop_wallpaper',
  'sound_sfx',
  'voice_bgm',
  'character_bible',
]);
export type AssetRegistryCategory = z.infer<typeof AssetRegistryCategorySchema>;

export const StageSceneInspectionSchema = z.object({
  valid: z.boolean(),
  mimeType: z.string().min(1),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  aspectRatio: z.string().optional(),
  isHdOrAbove: z.boolean(),
  sha256: z.string().min(1),
  warnings: z.array(z.string()).default([]),
  errors: z.array(z.string()).default([]),
});
export type StageSceneInspection = z.infer<typeof StageSceneInspectionSchema>;

export const SoundAssetInspectionSchema = z.object({
  valid: z.boolean(),
  format: z.enum(['wav', 'mp3', 'ogg', 'm4a', 'unknown']),
  sizeBytes: z.number().int().nonnegative(),
  sampleRate: z.number().int().positive().optional(),
  channels: z.number().int().positive().optional(),
  bitsPerSample: z.number().int().positive().optional(),
  durationMs: z.number().int().nonnegative().optional(),
  peakAmplitude: z.number().min(0).max(1).optional(),
  clippingDetected: z.boolean(),
  sha256: z.string().min(1),
  warnings: z.array(z.string()).default([]),
  errors: z.array(z.string()).default([]),
});
export type SoundAssetInspection = z.infer<typeof SoundAssetInspectionSchema>;

export const AssetVersionRecordSchema = z.object({
  versionId: z.string().min(1),
  versionNumber: z.number().int().positive(),
  status: AssetPipelineStatusSchema,
  snapshotPath: z.string().min(1),
  fileName: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  sha256: z.string().min(1),
  provenance: AssetProvenanceSchema,
  note: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type AssetVersionRecord = z.infer<typeof AssetVersionRecordSchema>;

export const AssetRegistryEntrySchema = z.object({
  assetId: z.string().min(1),
  characterId: z.string().min(1),
  displayName: z.string().min(1),
  category: AssetRegistryCategorySchema,
  activeVersionId: z.string().nullable(),
  previousActiveVersionId: z.string().nullable(),
  versions: z.array(AssetVersionRecordSchema),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type AssetRegistryEntry = z.infer<typeof AssetRegistryEntrySchema>;

export const AssetIntegrityCheckSchema = z.object({
  ok: z.boolean(),
  assetId: z.string().min(1),
  versionId: z.string().min(1),
  expectedSha256: z.string().min(1),
  actualSha256: z.string().optional(),
  reason: z.string().min(1),
});
export type AssetIntegrityCheck = z.infer<typeof AssetIntegrityCheckSchema>;

export const CommercialCleanExportResultSchema = z.object({
  ok: z.boolean(),
  channel: AssetDistributionChannelSchema,
  outputDir: z.string().min(1),
  manifestPath: z.string().min(1),
  exportedAssets: z.array(
    z.object({
      assetId: z.string().min(1),
      versionId: z.string().min(1),
      category: AssetRegistryCategorySchema,
      fileName: z.string().min(1),
      sha256: z.string().min(1),
      license: z.string().min(1),
    }),
  ),
  blockedAssets: z.array(
    z.object({
      assetId: z.string().min(1),
      versionId: z.string().nullable(),
      license: z.string().min(1),
      reason: z.string().min(1),
    }),
  ),
  exportedCount: z.number().int().nonnegative(),
  blockedCount: z.number().int().nonnegative(),
});
export type CommercialCleanExportResult = z.infer<typeof CommercialCleanExportResultSchema>;

// ── V2-P2-11M：平台授权台账 + 免费额度台账 ──────────────────────────────
//
// ★ 为什么是「人工观察」而不是「程序查询」：
//   视频生成平台（豆包 / Google Flow / 即梦 / PixVerse…）**没有本仓已授权的查询接口**，
//   而「批量注册账号 / 绕过限流 / 验证码 / 非授权接口」是明文红线。
//   故额度只能由 Owner **在账号实际页面看到后手工录入**——本仓只做留档，
//   **不查、不推算、不编造、不硬编码任何历史额度数字**。
//
// ★ 契约形状复用：额度窗口 / 余额 / 认证状态直接复用 REQ-MOD-01 的既有诚实额度形状
//   （`QuotaWindowMetric` / `QuotaBalanceMetric` / `QuotaAuthState`），
//   **不另造第二套额度契约**；本切片只新增「人工观察」这一层包装与平台授权结论。

/**
 * 平台授权结论（**人工审核**）——「这个平台的条款允许怎么用」。
 *
 * ★ 铁律：
 *   1. 三个开关默认全 `false`，且本仓**不提供一键放开入口**（需权利人授权 + 商标审查，是人工决策）；
 *   2. `status='pending'` 表示**尚未核对过平台条款**——不得当作「允许」；
 *   3. 条款摘要由人工摘录，原样记录，不美化。
 */
export const MediaPlatformAuthorizationSchema = z.object({
  /** 该平台条款是否允许**商业使用**产出物 */
  allowCommercial: z.boolean().default(false),
  /** 该平台条款是否允许**直播使用**产出物 */
  allowLivestream: z.boolean().default(false),
  /** 该平台条款是否允许**再分发**产出物 */
  allowRedistribution: z.boolean().default(false),
  /** 平台是否要求 AI 生成内容标识 */
  aiLabelRequired: z.boolean().default(false),
  /** 适用服务条款摘要（人工摘录，原样记录） */
  termsNote: z.string().default(''),
  /** 审核结论状态：`pending` = 尚未核对条款 */
  status: z.enum(['pending', 'reviewed', 'restricted']).default('pending'),
  /** 人工审核时刻（毫秒）；`status='reviewed'` 时必填 */
  reviewedAt: z.number().int().nonnegative().nullable().default(null),
}).refine(
  (val) => val.status !== 'reviewed' || val.reviewedAt !== null,
  { message: 'status=reviewed 必须带人工审核时刻（reviewedAt）', path: ['reviewedAt'] },
);
export type MediaPlatformAuthorization = z.infer<typeof MediaPlatformAuthorizationSchema>;

/**
 * 免费额度快照（**人工观察**）——Owner 在平台账号页面看到的额度，原样录入。
 *
 * ★ 铁律：
 *   1. `source` 恒为 `manual_observation`——**程序没有授权接口去查**，绝不编造余额或配额；
 *   2. 额度**以账号实际页面为准**；本仓只留档，不做预测、不做推算、不缓存历史额度；
 *   3. `confirmed=false` 的快照**不可作为决策依据**（只是占位/草稿）。
 *
 * 额度窗口与余额**复用** REQ-MOD-01 的既有形状，不另造契约。
 */
export const MediaPlatformQuotaSnapshotSchema = z.object({
  /** 数据来源：恒为人工观察（本仓无授权查询接口） */
  source: z.literal('manual_observation'),
  /** 人工观察时刻（毫秒） */
  observedAt: z.number().int().nonnegative(),
  /** 观察到的套餐名（人工填，原样记录） */
  planName: z.string().nullable().default(null),
  /** 认证状态（人工判断） */
  authState: QuotaAuthStateSchema.default('unknown'),
  /** 免费额度窗口（daily / weekly / monthly / total 等，原样录入） */
  windows: z.array(QuotaWindowMetricSchema).default([]),
  /** 余额（含免费额度与付费余额，原样录入） */
  balance: QuotaBalanceMetricSchema.nullable().default(null),
  /** 一句话摘要（人工写） */
  summary: z.string().min(1),
  /** 观察备注：页面位置 / 原文文案 / 截图路径 */
  note: z.string().default(''),
  /** 是否已被人工确认过；false = 仅占位，**不可作为决策依据** */
  confirmed: z.boolean().default(false),
});
export type MediaPlatformQuotaSnapshot = z.infer<typeof MediaPlatformQuotaSnapshotSchema>;

/**
 * 本平台累计消耗（V2-P2-11S）——由**已完成的作业单**回填。
 *
 * 为什么要有它：预算闸门算「还剩多少」需要**已花**的真实值。
 * 若只让 Owner 手填「已花 USD / 已用件数」，那个数字迟早会忘 → 剩余预算形同虚设。
 * 本字段是**剩余预算的真值来源**；同一份作业单不重复累加（按 planId 判定）。
 */
export const MediaPlatformUsageSchema = z.object({
  /** 累计已花成本（美元）；回填的是作业单里记的**预估**值 */
  spentUsd: z.number().nonnegative().default(0),
  /** 累计已提交件数 */
  spentJobs: z.number().int().nonnegative().default(0),
  /** 最近一次回填的作业单 id（防重复回填） */
  lastPlanId: z.string().nullable().default(null),
  /** 最近一次回填时刻（毫秒） */
  updatedAt: z.number().int().nonnegative().nullable().default(null),
});
export type MediaPlatformUsage = z.infer<typeof MediaPlatformUsageSchema>;

/** 平台台账条目：每个平台一条（授权结论 + 额度快照） */
export const MediaPlatformLedgerEntrySchema = z.object({
  /** 平台标识（如 doubao / flow / jimeng / pixverse） */
  platformId: z.string().min(1),
  /** 平台显示名 */
  platformName: z.string().min(1),
  /** 授权结论（人工审核）；**缺省 = 尚未核对条款**（三开关全 false、状态 pending） */
  authorization: MediaPlatformAuthorizationSchema.default({
    allowCommercial: false,
    allowLivestream: false,
    allowRedistribution: false,
    aiLabelRequired: false,
    termsNote: '',
    status: 'pending',
    reviewedAt: null,
  }),
  /** 免费额度快照（人工观察）；null = **尚未观察过** */
  quota: MediaPlatformQuotaSnapshotSchema.nullable().default(null),
  /** 累计消耗（作业单完成后回填）——**剩余预算的真值来源** */
  usage: MediaPlatformUsageSchema.default({ spentUsd: 0, spentJobs: 0, lastPlanId: null, updatedAt: null }),
  /** 本条记录最后更新时刻（毫秒） */
  updatedAt: z.number().int().nonnegative(),
});
export type MediaPlatformLedgerEntry = z.infer<typeof MediaPlatformLedgerEntrySchema>;

/** 台账全量（一个平台一条） */
export const MediaPlatformLedgerSchema = z.array(MediaPlatformLedgerEntrySchema);
export type MediaPlatformLedger = z.infer<typeof MediaPlatformLedgerSchema>;

/**
 * V2-P2-11P：批量生成预算闸门（需求书第九节「不未经授权批量消耗付费额度」）。
 *
 * 背景：MediaBudget 契约在 V2-P2-11 已落地，但**全仓零消费**——闸门只是纸面。
 * 本切片把它变成**可执行判定**：批量提交视频生成任务前必须先过这道闸门，
 * 过不了就**产不出生产计划**（计划即「拿去平台生成什么」的那份清单）。
 *
 * 诚实边界：
 *   1. 额度与授权结论**只能人工观察 / 人工审核后录入**（本仓没有平台的授权查询接口，
 *      「批量注册账号 / 绕过限流 / 验证码 / 非授权接口」是明文红线）；
 *   2. 单件成本预估是 **Owner 填的假设**，不是平台报价——闸门只按填进来的数算；
 *   3. 闸门管的是**本仓这一条提交路径**；Owner 若自己开浏览器去平台批量生成，本仓管不了。
 */

/** 预算闸门阻断原因码（全部为「如实阻断」，不存在「先放行再补」） */
export const MediaBudgetBlockerSchema = z.enum([
  'batch_empty',
  'budget_not_configured',
  'authorization_not_reviewed',
  'quota_not_observed',
  'quota_not_confirmed',
  'auth_state_not_ready',
  'quota_exhausted',
  'cost_estimate_missing',
  'cost_exceeds_remaining',
  'job_count_exceeds_remaining',
]);
export type MediaBudgetBlocker = z.infer<typeof MediaBudgetBlockerSchema>;

/** 闸门判定结论（blockers 与 reasons 一一对应，顺序稳定） */
export const MediaBudgetDecisionSchema = z.object({
  allowed: z.boolean(),
  blockers: z.array(MediaBudgetBlockerSchema),
  /** 与 blockers 一一对应的人话说明 */
  reasons: z.array(z.string()),
  plannedJobs: z.number().int().nonnegative(),
  plannedCostUsd: z.number().nonnegative(),
  /** 剩余预算（美元）；null = 未设闸门，无从得知 */
  remainingCostUsd: z.number().nonnegative().nullable(),
  /** 剩余可提交件数；null = 未设闸门，无从得知 */
  remainingJobs: z.number().int().nonnegative().nullable(),
  /** 建议批大小（不超过 maxConcurrent） */
  suggestedBatchSize: z.number().int().min(1).max(16),
});
export type MediaBudgetDecision = z.infer<typeof MediaBudgetDecisionSchema>;

/** 生产计划里的单件规格 */
export const MediaBatchPlanItemSchema = z.object({
  index: z.number().int().positive(),
  actionId: z.string().min(1),
  displayName: z.string().min(1),
  batch: z.string().min(1),
  durationMs: z.number().int().positive(),
  fps: z.number().int().positive(),
  estimatedCostUsd: z.number().nonnegative(),
  /** 禁镜像闸门（小星异色瞳 + 不对称服装 → 一律 false） */
  mirrorAllowed: z.boolean(),
  /**
   * 主提示词（贴进外部平台）。
   * 与 11N 的提示词面板**同一份输出**——复用 11I 的编译纯函数，不另写一套近似实现。
   */
  prompt: z.string().min(1),
  /** 独立负面提示词 */
  negativePrompt: z.string().min(1),
  /** 适用参考图（**只含已批准的**）；给的是本机 file:// URL */
  references: z.array(z.object({
    id: z.string().min(1),
    usage: z.string().min(1),
    sha256: z.string().min(1),
    fileUrl: z.string().min(1),
  })),
  /** 生成规格（画幅 / fps / 时长 / 归一化 / 编码等） */
  spec: z.record(z.string(), z.unknown()),
  /**
   * 建议文件名（Owner 在平台下载后按此重命名）。
   * 11L 导入时按文件名**反查**动作——批量生产 114 项时，
   * 「从下拉里手工找动作」是最容易错的一步，改名比选对更不容易出错。
   */
  suggestedFileName: z.string().min(1),
});
export type MediaBatchPlanItem = z.infer<typeof MediaBatchPlanItemSchema>;

/**
 * 生产计划（= 拿去平台生成的那份清单）。
 * 契约层强制：gate.allowed 必须为 true —— 计划只可能在闸门通过时存在。
 */
export const MediaBatchPlanSchema = z
  .object({
    planId: z.string().min(1),
    characterId: z.string().min(1),
    platformId: z.string().min(1),
    createdAt: z.number().int().nonnegative(),
    items: z.array(MediaBatchPlanItemSchema).min(1),
    totalJobs: z.number().int().positive(),
    totalEstimatedCostUsd: z.number().nonnegative(),
    suggestedBatchSize: z.number().int().min(1).max(16),
    gate: MediaBudgetDecisionSchema,
  })
  .refine((plan) => plan.gate.allowed === true, {
    message: '生产计划只在预算闸门通过时产出（gate.allowed 必须为 true）',
    path: ['gate', 'allowed'],
  });
export type MediaBatchPlan = z.infer<typeof MediaBatchPlanSchema>;

/** 批量生成预检请求 */
export const MediaBatchPlanRequestSchema = z.object({
  platformId: z.string().min(1),
  /** 选中的批次名（清单里的批次标识，如 B0-管线验证）；空 = 只查批次目录 */
  batchIds: z.array(z.string().min(1)).default([]),
  /** 单件预估成本（美元）；null = 未填（闸门阻断；0 是有效值 = 这批免费） */
  estimatedCostPerJobUsd: z.number().nonnegative().nullable().default(null),
  /** 预算闸门；缺省 = 未设闸门（闸门阻断） */
  budget: MediaBudgetSchema.optional(),
  /** 平台台账条目（授权结论 + 额度快照） */
  ledgerEntry: MediaPlatformLedgerEntrySchema,
});
export type MediaBatchPlanRequest = z.infer<typeof MediaBatchPlanRequestSchema>;
