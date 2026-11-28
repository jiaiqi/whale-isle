/**
 * Whale Isle V2 — 开放生态、插件进程隔离、Agent Skills、双向 MCP 与 Harness 契约（V2-P2-02 / Blueprint 04）
 */
import { z } from 'zod';

export const PluginTrustLevelSchema = z.enum(['builtin-trusted', 'third-party-isolated']);
export type PluginTrustLevel = z.infer<typeof PluginTrustLevelSchema>;

export const ToolRiskTierSchema = z.enum([
  'P0_READ',
  'P1_PREPARE',
  'P2_REVERSIBLE_WRITE',
  'P3_EXTERNAL_WRITE',
  'P4_SENSITIVE',
  'P5_FORBIDDEN',
]);
export type ToolRiskTier = z.infer<typeof ToolRiskTierSchema>;

export const PluginSandboxStatusSchema = z.enum(['idle', 'running', 'crashed', 'stopped']);
export type PluginSandboxStatus = z.infer<typeof PluginSandboxStatusSchema>;

export const PluginSandboxHealthSchema = z.object({
  pluginId: z.string().min(1),
  trustLevel: PluginTrustLevelSchema,
  isolated: z.boolean(),
  status: PluginSandboxStatusSchema,
  restarts: z.number().int().min(0),
  timeoutMs: z.number().int().positive(),
  lastError: z.string().optional(),
});
export type PluginSandboxHealth = z.infer<typeof PluginSandboxHealthSchema>;

export const SkillScopeSchema = z.enum(['global', 'character', 'task']);
export type SkillScope = z.infer<typeof SkillScopeSchema>;

export const SkillSafetyStatusSchema = z.enum(['clean', 'warning', 'blocked']);
export type SkillSafetyStatus = z.infer<typeof SkillSafetyStatusSchema>;

export const AgentSkillManifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  version: z.string().min(1).default('1.0.0'),
  source: z.string().min(1).default('local'),
  license: z.string().min(1).default('UNKNOWN'),
  scope: SkillScopeSchema.default('global'),
  declaredPermissions: z.array(z.string().min(1)).default([]),
  dependencies: z.array(z.string().min(1)).default([]),
  hasReferences: z.boolean().default(false),
  hasScripts: z.boolean().default(false),
  hasAssets: z.boolean().default(false),
  safetyStatus: SkillSafetyStatusSchema,
  safetyFindings: z.array(z.string().min(1)).default([]),
  enabled: z.boolean().default(false),
  rootDir: z.string().min(1),
});
export type AgentSkillManifest = z.infer<typeof AgentSkillManifestSchema>;

export const McpTransportTypeSchema = z.enum(['stdio', 'streamable-http']);
export type McpTransportType = z.infer<typeof McpTransportTypeSchema>;

export const McpServerConfigSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  transport: McpTransportTypeSchema,
  endpoint: z.string().min(1).optional(),
  command: z.string().min(1).optional(),
  args: z.array(z.string()).default([]),
  authHeader: z.string().min(1).optional(),
  timeoutMs: z.number().int().positive().default(10_000),
});
export type McpServerConfig = z.infer<typeof McpServerConfigSchema>;

export const McpToolDescriptorSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(''),
  inputSchema: z.record(z.string(), z.unknown()).default({}),
});
export type McpToolDescriptor = z.infer<typeof McpToolDescriptorSchema>;

export const McpResourceDescriptorSchema = z.object({
  uri: z.string().min(1),
  name: z.string().min(1),
  mimeType: z.string().optional(),
  description: z.string().optional(),
});
export type McpResourceDescriptor = z.infer<typeof McpResourceDescriptorSchema>;

export const McpPromptDescriptorSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  arguments: z.array(z.object({
    name: z.string().min(1),
    required: z.boolean().default(false),
  })).default([]),
});
export type McpPromptDescriptor = z.infer<typeof McpPromptDescriptorSchema>;

export const McpAuditEntrySchema = z.object({
  timestamp: z.number().int().nonnegative(),
  method: z.string().min(1),
  scope: z.string().min(1),
  actor: z.string().min(1),
  allowed: z.boolean(),
  detail: z.string().default(''),
});
export type McpAuditEntry = z.infer<typeof McpAuditEntrySchema>;

export const HarnessProtocolTypeSchema = z.enum(['acp', 'cli-exec', 'mcp']);
export type HarnessProtocolType = z.infer<typeof HarnessProtocolTypeSchema>;

export const HarnessIntegrationLevelSchema = z.enum(['protocol', 'config', 'execution', 'deep']);
export type HarnessIntegrationLevel = z.infer<typeof HarnessIntegrationLevelSchema>;

// ───────────────────────────── 生态与能力中心（ECO-04） ─────────────────────────────
//
// 设计来源：docs/v2/evidence/EXTERNAL-FUSION-H-ecosystem-center-design.md §3。
// 定位：跨类型只读目录层 + 安装编排器的**契约**。这里只定义「一个组件长什么样」，
// 不定义运行时；目录层本身是纯投影，删掉它各域照常运行。
//
// 三条不夺权边界（H §2）：状态只读 / 动作转发 / 身份只编不造。
// 因此本文件的所有字段都是**投影结果的形状**，没有任何写接口。

/** 十类组件（H §3.1）：8 类实体 + 2 类组合 */
export const EcosystemComponentTypeSchema = z.enum([
  'native',
  'plugin',
  'mcp-server',
  'skill',
  'game-mod',
  'provider',
  'adapter',
  'asset-pack',
  'capability-pack',
  'workflow',
]);
export type EcosystemComponentType = z.infer<typeof EcosystemComponentTypeSchema>;

/**
 * 许可范围：一套统一枚举，映射自各域原有的五套（H §3.3）。
 * **不删除也不改写**旧枚举——旧值仍在各自 manifest 里，目录层只做映射，
 * 避免破坏既有单测与跨语言生成。
 */
export const LicenseScopeSchema = z.enum([
  /** 鲸屿原创或已受让 */
  'original-owned',
  /** 可商用可再分发：MIT / Apache-2.0 / OFL / CC0 / CC-BY */
  'commercial-ok',
  /** 可再分发但须署名或同方式共享：CC BY / CC BY-SA */
  'redistribution-with-attribution',
  /** 仅本地开发测试，禁止商用 */
  'dev-only-non-commercial',
  /** 用户私人资产，不随软件分发 */
  'user-private',
  /** 需额外授权才能进公开链路 */
  'needs-authorization',
  /** 未声明 */
  'unknown',
  /** 禁止使用 */
  'prohibited',
]);
export type LicenseScope = z.infer<typeof LicenseScopeSchema>;

/** 许可范围是作者声明的、我们推的、还是根本不知道（H §3.2） */
export const LicenseScopeSourceSchema = z.enum(['declared', 'inferred', 'unknown']);
export type LicenseScopeSource = z.infer<typeof LicenseScopeSourceSchema>;

/** 组件从哪来（H §3.2「来源」） */
export const ComponentSourceTypeSchema = z.enum([
  'bundled',
  'built-in',
  'local-dir',
  'local-archive',
  'git-release',
  'git-commit',
  'user-provided',
  'external-engine',
  'development',
]);
export type ComponentSourceType = z.infer<typeof ComponentSourceTypeSchema>;

/**
 * 验证等级（H §3.4）：证据分级首次进代码。
 * 规则：只升不降，由工单完工时写入；`none` 与 `simulation` **不得**在 UI 渲染为「已验证」。
 */
export const VerificationLevelSchema = z.enum([
  'none',
  'simulation',
  'e2e-host',
  'real-device',
  'real-platform',
]);
export type VerificationLevel = z.infer<typeof VerificationLevelSchema>;

export const ComponentVerificationSchema = z.object({
  level: VerificationLevelSchema.default('none'),
  /** ISO 时间戳：该等级证据的取得时间 */
  at: z.string().optional(),
  /** 人读备注：证据文档路径或一句话说明 */
  note: z.string().optional(),
});
export type ComponentVerification = z.infer<typeof ComponentVerificationSchema>;

/** 三平台兼容（H §3.2「兼容」）。初始全部 unverified，逐项真机后置 yes。 */
export const PlatformSupportSchema = z.enum(['yes', 'no', 'unverified']);
export type PlatformSupport = z.infer<typeof PlatformSupportSchema>;

export const PlatformCompatibilitySchema = z.object({
  'darwin-arm64': PlatformSupportSchema.default('unverified'),
  'darwin-x64': PlatformSupportSchema.default('unverified'),
  'win32-x64': PlatformSupportSchema.default('unverified'),
});
export type PlatformCompatibility = z.infer<typeof PlatformCompatibilitySchema>;

/** 运行时前置条件（node / python / smapi / 游戏本体 …），satisfied 由各域 probe() 填 */
export const RuntimeRequirementKindSchema = z.enum([
  'node', 'python', 'dotnet', 'smapi', 'tmodloader', 'dst',
  'stardew', 'ffmpeg', 'external-engine',
]);
export type RuntimeRequirementKind = z.infer<typeof RuntimeRequirementKindSchema>;

export const RuntimeRequirementSchema = z.object({
  kind: RuntimeRequirementKindSchema,
  id: z.string().min(1),
  versionRange: z.string().optional(),
  satisfied: z.boolean().default(false),
  detail: z.string().optional(),
});
export type RuntimeRequirement = z.infer<typeof RuntimeRequirementSchema>;

/** 组件间依赖（H §3.2「关系」）。`resolved` 表示目录层当前能否在册找到它。 */
export const ComponentDependencySchema = z.object({
  /** 已解析到具体组件时的 componentId */
  componentId: z.string().optional(),
  /** 未解析时的原始名称（Skill 的字符串依赖数组升级而来） */
  name: z.string().min(1),
  versionRange: z.string().optional(),
  kind: z.enum(['required', 'optional']).default('required'),
  resolved: z.boolean().default(false),
});
export type ComponentDependency = z.infer<typeof ComponentDependencySchema>;

/** 组件对外提供的能力（插件 extensions/tools、MCP tools/list、Mod 动作） */
export const ProvidedCapabilitySchema = z.object({
  kind: z.enum(['tool', 'extension', 'mcp-tool', 'action', 'asset-kind']),
  id: z.string().min(1),
  riskTier: ToolRiskTierSchema.optional(),
});
export type ProvidedCapability = z.infer<typeof ProvidedCapabilitySchema>;

/** 组件声明的权限需求（不授予，只声明） */
export const RequiredPermissionSchema = z.object({
  resource: z.string().min(1),
  policy: z.string().min(1),
  riskTier: ToolRiskTierSchema.optional(),
});
export type RequiredPermission = z.infer<typeof RequiredPermissionSchema>;

/**
 * 状态九维（H §3.2「状态」）：**分开存，绝不合并成一个「启用」**。
 * 合并会让「已安装但未启用」「已启用但进程崩了」「能用但许可不让公开」这些
 * 真实且互不相同的处境被压成一个布尔值，UI 就必然说谎。
 */
export const CatalogStateSchema = z.enum(['discovered', 'reviewed', 'rejected']);
export type CatalogState = z.infer<typeof CatalogStateSchema>;

export const InstallStateSchema = z.enum([
  'not-installed', 'installing', 'installed', 'install-failed', 'uninstalling',
]);
export type InstallState = z.infer<typeof InstallStateSchema>;

export const EnabledScopeSchema = z.enum(['global', 'character', 'task', 'disabled']);
export type EnabledScope = z.infer<typeof EnabledScopeSchema>;

export const ComponentProcessStateSchema = z.enum([
  'not-running', 'starting', 'running', 'degraded', 'crashed', 'stopped',
]);
export type ComponentProcessState = z.infer<typeof ComponentProcessStateSchema>;

export const ComponentConnectionStateSchema = z.enum([
  'disconnected', 'connecting', 'connected', 'auth-required', 'unreachable',
]);
export type ComponentConnectionState = z.infer<typeof ComponentConnectionStateSchema>;

export const ComponentPermissionStateSchema = z.enum([
  'none-declared', 'granted', 'partially-granted', 'denied', 'revoked',
]);
export type ComponentPermissionState = z.infer<typeof ComponentPermissionStateSchema>;

/** 资产许可状态：从 licenseScope + 分发渠道派生，与 licenseScope 不是同一件事 */
export const AssetLicenseStateSchema = z.enum([
  'not-applicable', 'commercial-ok', 'attribution', 'dev-only',
  'user-private', 'needs-authorization', 'unknown', 'prohibited',
]);
export type AssetLicenseState = z.infer<typeof AssetLicenseStateSchema>;

export const ComponentHealthSchema = z.object({
  status: z.enum(['ok', 'warn', 'error', 'unknown']).default('unknown'),
  summary: z.string().optional(),
  lastProbeAt: z.string().optional(),
  restarts: z.number().int().min(0).default(0),
});
export type ComponentHealth = z.infer<typeof ComponentHealthSchema>;

/**
 * 目录条目（H §3.2）：六组字段。
 * 所有「各域已有」的字段都是投影，缺省值保证旧 manifest 不改也能投影出条目。
 */
export const EcosystemComponentSchema = z.object({
  // ── 身份 ──
  /** 确定性派生：`${componentType}:${namespace}:${name}`，重启不变（H §2「身份只编不造」） */
  componentId: z.string().min(1),
  componentType: EcosystemComponentTypeSchema,
  name: z.string().min(1),
  displayName: z.string().default(''),
  namespace: z.string().min(1),
  version: z.string().default(''),
  description: z.string().default(''),

  // ── 来源 ──
  sourceType: ComponentSourceTypeSchema.default('built-in'),
  sourceRepository: z.string().optional(),
  sourceCommit: z.string().optional(),
  sourceRelease: z.string().optional(),
  sourceFiles: z.array(z.string()).default([]),
  publisher: z.string().default(''),
  contentHash: z.string().optional(),

  // ── 许可 ──
  license: z.string().default('UNKNOWN'),
  licenseScope: LicenseScopeSchema.default('unknown'),
  licenseScopeSource: LicenseScopeSourceSchema.default('unknown'),
  attribution: z.string().optional(),
  /** 生成式素材必须登记输入资产；`allowed` 明确能否再创作 */
  derivatives: z.object({
    of: z.array(z.string()).default([]),
    allowed: z.boolean().default(false),
  }).optional(),

  // ── 兼容 ──
  hostCompatibility: z.object({
    minHostVersion: z.string().optional(),
    maxHostVersion: z.string().optional(),
    manifestSchemaVersion: z.string().optional(),
  }).default({}),
  platformCompatibility: PlatformCompatibilitySchema.default({
    'darwin-arm64': 'unverified', 'darwin-x64': 'unverified', 'win32-x64': 'unverified',
  }),
  runtimeRequirements: z.array(RuntimeRequirementSchema).default([]),
  gameVersionRange: z.string().optional(),

  // ── 关系 ──
  dependencies: z.array(ComponentDependencySchema).default([]),
  conflicts: z.array(z.string()).default([]),
  providedCapabilities: z.array(ProvidedCapabilitySchema).default([]),
  requiredPermissions: z.array(RequiredPermissionSchema).default([]),
  /** 支持的 characterId；空数组 = 全部角色 */
  supportedCharacters: z.array(z.string()).default([]),

  // ── 状态（九维分开） ──
  catalogState: CatalogStateSchema.default('discovered'),
  installState: InstallStateSchema.default('not-installed'),
  enabledScope: EnabledScopeSchema.default('disabled'),
  characterIds: z.array(z.string()).default([]),
  processState: ComponentProcessStateSchema.default('not-running'),
  connectionState: ComponentConnectionStateSchema.default('disconnected'),
  verification: ComponentVerificationSchema.default({ level: 'none' }),
  permissionState: ComponentPermissionStateSchema.default('none-declared'),
  assetLicenseState: AssetLicenseStateSchema.default('not-applicable'),
  // Zod 4 的 `.default()` 要求完整对象（不像 Zod 3 能靠子字段默认值凑齐）
  health: ComponentHealthSchema.default({ status: 'unknown', restarts: 0 }),
});
export type EcosystemComponent = z.infer<typeof EcosystemComponentSchema>;

// ───────────────────────────── Capability Pack（ECO-17 / H §6） ─────────────────────────────
//
// 定位：**可声明依赖的组合清单，不执行代码，不扩大权限**。一个 pack 只做三件事：
// ① 列出它需要的组件（带验证等级下限）；② 声明哪些必须、哪些可选；③ 给出入口。
// 安装时 InstallPlanner 把它展开成对各域权威的一串调用——那是 ECO-10 的事，
// 本契约只负责「清单长什么样、依赖怎么解析」。

/** 对单个组件的依赖要求 */
export const PackRequirementSchema = z.object({
  /** 目录层 componentId（`${type}:${ns}:${name}`） */
  componentId: z.string().min(1),
  /** 用户可读名（解析失败时 UI 仍能显示「缺什么」） */
  displayName: z.string().default(''),
  /** 该组件的验证等级不得低于此值；缺省不校验 */
  minVerification: VerificationLevelSchema.optional(),
  /** 缺失时给用户的补救提示（如「先跑 pnpm sync:pet-packs」） */
  hint: z.string().optional(),
});
export type PackRequirement = z.infer<typeof PackRequirementSchema>;

/** 装好后用户从哪进（H §6.2 entrypoints） */
export const PackEntrypointsSchema = z.object({
  /** 中控台导航页签 id（如 'stardew'） */
  navTab: z.string().optional(),
  /** 直达面板 id */
  panel: z.string().optional(),
  /** 随包启用的 Skill id 列表 */
  skillIds: z.array(z.string()).default([]),
});
export type PackEntrypoints = z.infer<typeof PackEntrypointsSchema>;

/**
 * 能力包清单。
 *
 * **权限不扩大**：pack 安装完成 ≠ 组件权限授予。每个组件的权限仍走各域自己的
 * 授予流程（插件 PolicyBroker、MCP 工具级授权表）。清单本身没有任何执行语义。
 */
export const CapabilityPackManifestSchema = z.object({
  /** 全局唯一，约定与 componentId 的 name 段一致（`whale-stardew` ↔ `capability-pack:whale:whale-stardew`） */
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  description: z.string().default(''),
  publisher: z.string().default('whale'),
  license: z.string().default('original-owned'),
  /** 缺一不可；pack 能否用由这组决定 */
  requires: z.array(PackRequirementSchema).min(1),
  /** 装了更好、缺了不影响 ready 判定（但会在 UI 如实列为「未装」） */
  optional: z.array(PackRequirementSchema).default([]),
  /** 与本包互斥的 componentId（如两个实现同一能力的 MCP） */
  conflicts: z.array(z.string()).default([]),
  // Zod 4 的 .default() 要求完整输入对象（skillIds 有 .default([]) 也仍要给），ECO-04 已踩过同款
  entrypoints: PackEntrypointsSchema.default({ skillIds: [] }),
});
export type CapabilityPackManifest = z.infer<typeof CapabilityPackManifestSchema>;

