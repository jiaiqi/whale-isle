/**
 * Whale Isle V2 — Gemini 娘（双子星灵 / Astral Gemini）角色身份锁契约
 *
 * 工单：V2-P2-10（Gemini 娘原创定妆候选与角色身份锚点）
 * 真源：docs/v2/prompts/gemini-character-sheet.md
 *
 * 设计依据（Owner V3.0 修订，不得擅自删除以下核心特征）：
 *   1 蓝紫长发 / 2 双丸子头 / 3 一紫一金异色瞳 / 4 猫耳 / 5 蓬松猫尾
 *   6 AI 模型拟人世界观 / 7 2.5 头身 / 8 星空魔法少女服装 / 9 精致日系萌系风格
 *
 * 权利口径：本角色为鲸屿自有原创设计。Gemini 名称仅为 AI 模型拟人角色名，
 * 不代表 Google 官方授权或背书；公开发布前须另行完成商标与授权审查。
 */
import { z } from 'zod';

/** 固定候选配色（V3.0 硬约束，禁止在后续生成中漂移） */
export const GEMINI_ASTRAL_PALETTE = {
  deepSpaceBlue: '#414C99',
  starViolet: '#8371CE',
  nebulaViolet: '#D5B5ED',
  moonlightWhite: '#F6F1FF',
  starlightGold: '#EAC36A',
  auroraCyan: '#A4DCEB',
} as const;

export const GeminiAstralPaletteKeySchema = z.enum([
  'deepSpaceBlue',
  'starViolet',
  'nebulaViolet',
  'moonlightWhite',
  'starlightGold',
  'auroraCyan',
]);
export type GeminiAstralPaletteKey = z.infer<typeof GeminiAstralPaletteKeySchema>;

/**
 * 异色瞳固定左右方向：以「正面观察者」为基准。
 * 观察者左侧 = 星辰紫；观察者右侧 = 星辉金。两者绝对不可互换。
 */
export const GeminiAstralHeterochromiaSchema = z.object({
  viewerLeftEye: z.literal('starViolet'),
  viewerRightEye: z.literal('starlightGold'),
  irisDetail: z.string().min(1),
});
export type GeminiAstralHeterochromia = z.infer<typeof GeminiAstralHeterochromiaSchema>;

/** 固定核心特征清单——后续三视图/表情/姿态/VRM 全部沿用 */
export const GEMINI_ASTRAL_CORE_FEATURES = [
  'longBlueVioletHair',
  'twinHairBuns',
  'heterochromiaPurpleGold',
  'catEars',
  'fluffyCatTail',
  'aiModelPersonification',
  'headBodyRatio2_5',
  'stellarMagicGirlOutfit',
  'refinedJapaneseMoeStyle',
] as const;

export const GeminiAstralCoreFeatureSchema = z.enum(GEMINI_ASTRAL_CORE_FEATURES);
export type GeminiAstralCoreFeature = z.infer<typeof GeminiAstralCoreFeatureSchema>;

/** 唯一允许在后续生产中变更的维度 */
export const GeminiAstralMutableDimensionSchema = z.enum([
  'pose',
  'expression',
  'viewpoint',
  'scene',
  'optionalProps',
]);
export type GeminiAstralMutableDimension = z.infer<typeof GeminiAstralMutableDimensionSchema>;

/** 禁止变更项：任何后续生成命中其一即视为违规，必须重做 */
export const GEMINI_ASTRAL_FORBIDDEN_CHANGES = [
  '不得改为蓝紫长发以外的发色或发长',
  '不得删除、合并或镜像双丸子头',
  '不得互换紫瞳与金瞳的左右方向',
  '不得删除猫耳或猫尾，不得追加第二对耳/第二条尾',
  '不得改为写实人体比例，必须保持 2.5 头身',
  '不得替换星空魔法少女服装结构或固定配色',
  '不得移除双星交轨徽记',
  '不得使用 Google G 标志、官方 Gemini Logo 或任何商业品牌标志',
  '不得在后续生成中重新设计角色五官与脸型',
  '不得把上装改回画出乳房轮廓线、乳沟线或阴影线的露胸款，胸衣必须完整包覆胸部',
  '不得把裙腰下移到肚脐以下大范围裸露，裸露带止于肚脐正下方一点点',
] as const;

/** 定妆候选的三套独立设计方向（脸型/发束/剪影/徽记结构各自独立） */
export const GeminiAstralCandidateVariantSchema = z.enum(['a', 'b', 'c']);
export type GeminiAstralCandidateVariant = z.infer<typeof GeminiAstralCandidateVariantSchema>;

/** 单套定妆候选的自述设计差异——用于相似性审查留痕 */
export const GeminiAstralCandidateDesignSchema = z.object({
  variant: GeminiAstralCandidateVariantSchema,
  faceShape: z.string().min(1),
  hairStrandStructure: z.string().min(1),
  outfitSilhouette: z.string().min(1),
  emblemStructure: z.string().min(1),
  accessoryStructure: z.string().min(1),
});
export type GeminiAstralCandidateDesign = z.infer<typeof GeminiAstralCandidateDesignSchema>;

/**
 * 正式定妆锚点（Owner 2026-11-28 选定候选 B）。
 * 此后所有三视图 / 表情 / 姿态 / WebM / Live2D / VRM 产出均以该图为唯一身份锚点。
 */
export const GEMINI_ASTRAL_ANCHOR = {
  variant: 'b' as const,
  filePath: 'packages/pet-renderer/assets/gemini-astral/gemini-astral-anchor.png',
  sha256: 'f9b03735ca5acd6f5ce282189cd5546820a92bc05bbff555488bcae08429b2e4',
  width: 1024,
  height: 1536,
  approvedAt: '2026-11-28T11:18:00.000Z',
  /**
   * 本图 = 候选 B 经三轮服装修订后的 rev3（见同目录 gemini-astral-anchor-rev3.png）。
   * 候选 B 原件保留为 gemini-costume-candidate-b.png（sha a90ed5b1…eb9b）作历史留痕。
   */
  revision: 'rev3' as const,
  /** rev3 的四维设计细节——后续生成必须逐项沿用（按 rev3 实际渲染核对，非候选期设计稿） */
  design: {
    faceShape: '柔和方圆脸，腮线开阔，双眼更大更开，神情自信',
    hairStrandStructure: '三股盘绕辫丸子头（更高更饱满）+ 细金色星环发绳',
    outfitSilhouette:
      '露颈深 V 紧身胸衣（完整包覆胸部、不画任何轮廓线，仅上胸留一小片平坦无特征皮肤）；高腰双层扇贝短裙，裙腰位于肚脐正下方一点点，裸露带仅露出肚脐及其下少许；短款离肩泡袖 + 不对称星图披肩',
    emblemStructure:
      '锐角四芒星核双星交轨徽记（紫星核 + 金星核 + 倾斜金椭圆轨道环），贯穿胸前、腰间与靴侧',
    accessoryStructure: '双星交轨锐角小发夹，固定在角色左侧（正面观察者右侧）',
  },
} as const;

/** 定妆候选登记项：与 media.ts 的 AssetProvenance 对齐，保留来源与审查留痕 */
export const GeminiAstralCostumeCandidateSchema = z.object({
  candidateId: z.string().min(1),
  characterId: z.literal('char_gemini_astral'),
  variant: GeminiAstralCandidateVariantSchema,
  filePath: z.string().min(1),
  sha256: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  mimeType: z.literal('image/png'),
  /** 纯文本生成：未使用任何第三方角色图作为输入 */
  generationInput: z.literal('text-only'),
  promptPath: z.string().min(1),
  design: GeminiAstralCandidateDesignSchema,
  similarityReview: z.object({
    reviewedAt: z.string().min(1),
    baselineAssets: z.array(z.string().min(1)).min(1),
    verdict: z.enum(['distinct_enough', 'needs_redesign']),
    notes: z.array(z.string()).default([]),
  }),
  /** 未经 Owner 确认前不得晋升为正式身份锚点 */
  status: z.enum(['candidate', 'approved', 'rejected']),
  createdAt: z.string().min(1),
});
export type GeminiAstralCostumeCandidate = z.infer<typeof GeminiAstralCostumeCandidateSchema>;

/** 角色身份锁：Owner 确认定妆后成为唯一事实源 */
export const GeminiAstralIdentityLockSchema = z.object({
  characterId: z.literal('char_gemini_astral'),
  displayName: z.literal('Gemini 娘'),
  title: z.literal('双子星灵 / Astral Gemini'),
  version: z.number().int().positive().default(1),
  coreFeatures: z.array(GeminiAstralCoreFeatureSchema).min(1),
  palette: z.array(GeminiAstralPaletteKeySchema).min(1),
  heterochromia: GeminiAstralHeterochromiaSchema,
  hair: z.object({
    color: z.string().min(1),
    length: z.string().min(1),
    buns: z.literal(2),
    ahoge: z.boolean(),
    bangStyle: z.string().min(1),
  }),
  catEars: z.literal(1),
  catTail: z.literal(1),
  headBodyRatio: z.literal('2.5'),
  outfit: z.object({
    top: z.string().min(1),
    collar: z.string().min(1),
    shoulderCape: z.string().min(1),
    chestEmblem: z.string().min(1),
    waist: z.string().min(1),
    skirt: z.string().min(1),
    socks: z.string().min(1),
    shoes: z.string().min(1),
  }),
  props: z.object({
    wand: z.string().min(1),
    book: z.string().min(1),
    note: z.string().min(1),
  }),
  expressionRules: z.array(z.string()).default([]),
  styleConstraints: z.array(z.string()).default([]),
  forbiddenChanges: z.array(z.string()).min(1),
  mutableDimensions: z.array(GeminiAstralMutableDimensionSchema).min(1),
  /** 定妆锚点图（Owner 确认后写入唯一身份锚点） */
  anchorImage: z.object({
    path: z.string().min(1),
    sha256: z.string().min(1),
    approvedAt: z.string().min(1),
  }).optional(),
  updatedAt: z.string().min(1),
});
export type GeminiAstralIdentityLock = z.infer<typeof GeminiAstralIdentityLockSchema>;
