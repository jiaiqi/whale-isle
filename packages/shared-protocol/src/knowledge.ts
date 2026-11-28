/**
 * Whale Isle V2 — 游戏攻略知识、来源溯源、版本/Mod 兼容与实玩验证闭环契约（V2-P2-01 / Blueprint 17 §7.3）
 *
 * V2-P4-04A（外部参考融合第一切片，`docs/v2/evidence/EXTERNAL-FUSION-C-incremental-design.md` §3.1–3.2）：
 * - 追加「可复核证据引用」：`EvidenceLocator` 指向材料里的真实位置（行号 / 网页 / 时间码 / 页码 / 图区），
 *   `EvidenceRef` 绑定 materialId + locator + 来源修订 + 材料 SHA-256 + 抽取状态；
 * - 追加知识生命周期 `unitState`（candidate / verified / promoted / archived）与证据级别 `evidenceLevel`；
 * - 全部为可选字段或带默认值的新字段，**不新增必填、不重命名既有字段**：旧记录与 P2-01 的 64 例夹具原样可解析。
 *
 * 命名口径（设计书 §3.1）：鲸屿字段名优先，外部来源（Envoy 的 `source_block_id` / `source_revision` /
 * `read_v1.py` 的 locator 类型）一律由适配器翻译，契约里不出现外部进程的命名。
 */
import { z } from 'zod';

export const GameKnowledgeSourceTypeSchema = z.enum([
  'official',
  'wiki',
  'community',
  'video',
  'user',
  'experience',
]);
export type GameKnowledgeSourceType = z.infer<typeof GameKnowledgeSourceTypeSchema>;

export const GameKnowledgeStatusSchema = z.enum([
  'unverified',
  'partially-verified',
  'verified',
  'outdated',
  'rejected',
]);
export type GameKnowledgeStatus = z.infer<typeof GameKnowledgeStatusSchema>;

export const GuideCompatibilityStatusSchema = z.enum([
  'compatible',
  'uncertain',
  'outdated',
  'mod-mismatch',
]);
export type GuideCompatibilityStatus = z.infer<typeof GuideCompatibilityStatusSchema>;

export const GuideProvenanceSchema = z.object({
  gameId: z.string().min(1).default('stardew'),
  sourceType: GameKnowledgeSourceTypeSchema.default('wiki'),
  sourceTitle: z.string().min(1).optional(),
  sourceUri: z.string().min(1).optional(),
  gameVersion: z.string().min(1).optional(),
  modContext: z.array(z.string().min(1)).default([]),
  retrievedAt: z.string().min(1).optional(),
});
export type GuideProvenance = z.infer<typeof GuideProvenanceSchema>;

export const GameRuntimeContextSchema = z.object({
  gameId: z.string().min(1).default('stardew'),
  gameVersion: z.string().min(1).optional(),
  installedMods: z.array(z.string().min(1)).default([]),
});
export type GameRuntimeContext = z.infer<typeof GameRuntimeContextSchema>;

export const GuideCompatibilityReportSchema = z.object({
  status: GuideCompatibilityStatusSchema,
  versionMatch: z.enum(['match', 'mismatch', 'unknown']),
  modMatch: z.enum(['match', 'missing-mods', 'unknown']),
  missingMods: z.array(z.string().min(1)).default([]),
  warnings: z.array(z.string().min(1)).default([]),
});
export type GuideCompatibilityReport = z.infer<typeof GuideCompatibilityReportSchema>;

/** 证据定位（V2-P4-04A）：指向材料里可被人类复核的一个真实位置；禁止指向不存在的位置 */
export const EvidenceLocatorSchema = z
  .discriminatedUnion('kind', [
    z.object({
      kind: z.literal('text'),
      /** 材料原文行号（1 基，含首尾） */
      startLine: z.number().int().positive(),
      endLine: z.number().int().positive(),
    }),
    z.object({
      kind: z.literal('web'),
      url: z.string().min(1),
      selector: z.string().min(1).optional(),
      quote: z.string().min(1).optional(),
    }),
    z.object({
      kind: z.literal('video'),
      startMs: z.number().int().nonnegative(),
      endMs: z.number().int().positive(),
    }),
    z.object({ kind: z.literal('pdf'), page: z.number().int().positive() }),
    z.object({
      kind: z.literal('image-region'),
      x: z.number().nonnegative(),
      y: z.number().nonnegative(),
      w: z.number().positive(),
      h: z.number().positive(),
    }),
  ])
  .refine(
    (locator) => {
      if (locator.kind === 'text') return locator.endLine >= locator.startLine;
      if (locator.kind === 'video') return locator.endMs > locator.startMs;
      return true;
    },
    { message: '定位区间非法（结束位置必须不早于起始位置）' },
  );
export type EvidenceLocator = z.infer<typeof EvidenceLocatorSchema>;

/** 材料抽取状态：`failed` 时证据不得用于把知识升为 verified */
export const EvidenceExtractionSchema = z.enum(['complete', 'partial', 'failed', 'unknown']);
export type EvidenceExtraction = z.infer<typeof EvidenceExtractionSchema>;

/**
 * 一条可复核证据引用。
 * `materialId` 指向材料（权威），`evidenceId` 指向「材料里的一个位置」——两者分开，
 * 才能表达「同一材料多处引用」与「材料重抓后旧证据失效」。
 */
export const EvidenceRefSchema = z.object({
  evidenceId: z.string().min(1),
  materialId: z.string().min(1),
  locator: EvidenceLocatorSchema,
  /** 网页 etag / 文件 mtime / 视频页版本；与材料 SHA-256 互补 */
  sourceRevision: z.string().min(1).optional(),
  /** 64 位小写十六进制；大写或短哈希一律拒绝 */
  materialSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  extraction: EvidenceExtractionSchema.default('unknown'),
  capturedAt: z.string().min(1),
});
export type EvidenceRef = z.infer<typeof EvidenceRefSchema>;

/** 知识生命周期（与「事实可信度」`status` 正交，见设计书 §3.2） */
export const KnowledgeUnitStateSchema = z.enum(['candidate', 'verified', 'promoted', 'archived']);
export type KnowledgeUnitState = z.infer<typeof KnowledgeUnitStateSchema>;

/** 证据级别：沿用 `docs/v2/` 的证据分级词汇；严禁把 simulation 标成 real-device（AGENTS §2.4） */
export const EvidenceLevelSchema = z.enum([
  'real-device',
  'real-platform',
  'e2e-host',
  'simulation',
  'unverified',
]);
export type EvidenceLevel = z.infer<typeof EvidenceLevelSchema>;

/** 对齐 Blueprint 17 §7.3 `GameKnowledgeItem` */
export const GameKnowledgeItemSchema = z.object({
  knowledgeId: z.string().min(1),
  gameId: z.string().min(1).default('stardew'),
  gameVersion: z.string().min(1).optional(),
  modContext: z.array(z.string().min(1)).default([]),
  topic: z.string().min(1),
  claim: z.string().min(1),
  sourceType: GameKnowledgeSourceTypeSchema,
  sourceUri: z.string().min(1).optional(),
  sourceTitle: z.string().min(1).optional(),
  retrievedAt: z.string().min(1),
  evidenceSummary: z.string().min(1).optional(),
  confidence: z.number().min(0).max(1),
  applicability: z.array(z.string().min(1)).default([]),
  knownLimitations: z.array(z.string().min(1)).default([]),
  contradictoryEvidence: z.array(z.string().min(1)).default([]),
  status: GameKnowledgeStatusSchema,
  // ---- V2-P4-04A 追补（全部可选/带默认值，旧数据零影响） ----
  /** 可复核证据引用；空数组表示「尚未证据化」，此时不得升 verified */
  evidenceRefs: z.array(EvidenceRefSchema).default([]),
  unitState: KnowledgeUnitStateSchema.default('candidate'),
  evidenceLevel: EvidenceLevelSchema.default('unverified'),
  supersedes: z.array(z.string().min(1)).default([]),
  supersededBy: z.string().min(1).optional(),
  expiresAt: z.string().min(1).optional(),
});
export type GameKnowledgeItem = z.infer<typeof GameKnowledgeItemSchema>;

// ───────────────────────── ECO-13：Stardew Knowledge MCP 查询契约 ─────────────────────────
//
// 定位：把 guide-forager 12 专题包装成**结构化查询工具集**——结构化指「目录树 +
// 关键词检索 + 来源引用」，**不是**把 wiki 自由文本硬解析成表格 JSON（那会脆弱且
// 误导：解析失败时宁可如实 unknown）。数据源与许可随 guide-forager 归档头部
// （wiki CC BY-NC-SA 3.0 本地自用缓存 D5）。

/** 三种查询：专题目录 / 专题小节目录 / 关键词检索（可限专题） */
export const StardewKnowledgeQuerySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('list_topics') }),
  z.object({ kind: z.literal('list_sections'), topic: z.string().min(1) }),
  z.object({
    kind: z.literal('search'),
    /** 空格/逗号分隔的关键词；全部命中才算命中（AND），避免长尾噪声 */
    keywords: z.string().min(1).max(120),
    topic: z.string().min(1).optional(),
  }),
]);
export type StardewKnowledgeQuery = z.infer<typeof StardewKnowledgeQuerySchema>;

/** 一条检索命中：片段 + 可复核的来源定位（read_guide 可直达） */
export const StardewKnowledgeHitSchema = z.object({
  topic: z.string().min(1),
  sectionId: z.string().min(1),
  title: z.string().min(1),
  headingPath: z.string().default(''),
  /** 命中行前后 120 字的上下文片段 */
  snippet: z.string().min(1),
  /** 人读来源定位：`专题#小节` */
  locator: z.string().min(1),
});
export type StardewKnowledgeHit = z.infer<typeof StardewKnowledgeHitSchema>;

/**
 * 查询答案。`tool` 记录本次实际执行的 MCP 工具名（含快捷封装的真实 kind），
 * `sources` 是去重后的 `专题#小节` 列表——**每条答案必须带来源**，
 * 供模型与人类复核（与 PlayReceipt 的真实回执原则一致：不编造来源）。
 */
export const StardewKnowledgeAnswerSchema = z.object({
  ok: z.boolean(),
  tool: z.string().min(1),
  query: StardewKnowledgeQuerySchema,
  /** list_topics：专题清单（小节数降序） */
  topics: z.array(z.object({ topic: z.string().min(1), sections: z.number().int().nonnegative() })).default([]),
  /** list_sections：专题的小节目录 */
  sections: z.array(z.object({ sectionId: z.string().min(1), title: z.string().min(1), summary: z.string().default('') })).default([]),
  /** search：命中列表（按专题内小节序） */
  hits: z.array(StardewKnowledgeHitSchema).default([]),
  /** 去重来源定位 */
  sources: z.array(z.string().min(1)).default([]),
  error: z.string().optional(),
});
export type StardewKnowledgeAnswer = z.infer<typeof StardewKnowledgeAnswerSchema>;
