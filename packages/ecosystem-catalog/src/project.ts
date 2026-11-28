/**
 * 各域权威 → 目录条目的投影（ECO-04 · H §5）。
 *
 * 每个 `project*` 函数只做一件事：把某个域**已有的**数据结构翻译成
 * `EcosystemComponent`。它不读磁盘、不探测进程、不改任何状态——
 * 需要运行态的地方（`satisfied` / `connectionState` / `processState`）
 * 由调用方在装配时传入，投影函数本身保持纯。
 *
 * 这是「状态只读」边界的实现方式：投影函数没有写接口，
 * 所以目录层不可能在投影时意外改动任何域。
 */
import {
  EcosystemComponentSchema,
  type EcosystemComponent,
  type EcosystemComponentType,
  type ComponentVerification,
  type InstallState,
} from '@workbench/shared-protocol';
import { deriveComponentId, normalizeNameSegment } from './identity';
import {
  inferLicenseScopeFromSpdx,
  licenseScopeToAssetState,
  mapAssetLicenseScope,
  mapSongLicenseScope,
  type LicenseMapping,
} from './license-map';

/** 投影的公共输入：只带「必须由调用方提供」的上下文，其余走各域默认值 */
interface ProjectionBase {
  namespace: string;
  /** 目录层持久化的安装态（来自 SQLite），缺省 not-installed */
  installState?: InstallState;
  verification?: ComponentVerification;
}

/**
 * 归一化一条投影：补 componentId、按许可算 assetLicenseState、过一遍 Zod。
 *
 * **为什么最后要过 Zod**：各域 manifest 是历史演进的产物，字段可能缺、类型可能歪。
 * 投影函数本身写得再仔细，也挡不住上游塞进一个 `undefined`。让 schema 在边界上
 * 兜底，坏数据会立刻炸在装配处而不是变成 UI 里一个空白卡片。
 *
 * 入参是**部分**字段：schema 里绝大多数字段带默认值，投影函数只需给「这个域真的知道」的部分。
 * 唯一的必填是 `componentId` / `componentType` / `name` / `namespace`。
 */
function finalize(
  raw: Pick<EcosystemComponent, 'componentId' | 'componentType' | 'name' | 'namespace'>
    & Partial<EcosystemComponent>,
): EcosystemComponent {
  return EcosystemComponentSchema.parse({
    ...raw,
    assetLicenseState: raw.assetLicenseState
      ?? (raw.licenseScope === undefined ? undefined : licenseScopeToAssetState(raw.licenseScope).assetLicenseState),
  });
}

/** 内置能力（native）：代码内的能力清单常量，非各域 manifest */
export interface NativeCapabilityInput extends ProjectionBase {
  name: string;
  displayName: string;
  version?: string;
  description?: string;
  providedCapabilities?: EcosystemComponent['providedCapabilities'];
  requiredPermissions?: EcosystemComponent['requiredPermissions'];
  /** 支持的 characterId；空 = 全部 */
  supportedCharacters?: string[];
}

export function projectNative(input: NativeCapabilityInput): EcosystemComponent {
  return finalize({
    componentId: deriveComponentId({
      componentType: 'native',
      namespace: input.namespace,
      name: normalizeNameSegment(input.name),
    }),
    componentType: 'native',
    name: input.name,
    displayName: input.displayName,
    namespace: input.namespace,
    version: input.version ?? '',
    description: input.description ?? '',
    sourceType: 'built-in',
    license: 'original-owned',
    licenseScope: 'original-owned',
    licenseScopeSource: 'declared',
    publisher: 'whale',
    providedCapabilities: input.providedCapabilities ?? [],
    requiredPermissions: input.requiredPermissions ?? [],
    supportedCharacters: input.supportedCharacters ?? [],
    // native 能力随软件走，永远是「已安装」
    installState: 'installed',
    enabledScope: 'global',
    processState: 'running',
    verification: input.verification ?? { level: 'none' },
  });
}

/** 插件（plugin）：读 `PluginManifest` 形状（含可选扩展字段） */
export interface PluginInput extends ProjectionBase {
  id: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  license?: string;
  enabled: boolean;
  trustLevel: 'builtin-trusted' | 'third-party-isolated';
  processState: EcosystemComponent['processState'];
  permissionState: EcosystemComponent['permissionState'];
  health: EcosystemComponent['health'];
  extensions?: string[];
  tools?: Array<{ name: string; riskTier?: EcosystemComponent['providedCapabilities'][number]['riskTier'] }>;
  requiredPermissions?: EcosystemComponent['requiredPermissions'];
  /** H §5：以下为需扩 manifest 的可选字段，缺省时退回保守值 */
  sourceRepository?: string;
  sourceCommit?: string;
  contentHash?: string;
}

export function projectPlugin(input: PluginInput): EcosystemComponent {
  const mapping: LicenseMapping = input.license === undefined
    ? { licenseScope: 'unknown', licenseScopeSource: 'unknown' }
    : inferLicenseScopeFromSpdx(input.license);
  const capabilities: EcosystemComponent['providedCapabilities'] = [
    ...(input.extensions ?? []).map((id) => ({ kind: 'extension' as const, id })),
    ...(input.tools ?? []).map((tool) => ({
      kind: 'tool' as const,
      id: tool.name,
      ...(tool.riskTier === undefined ? {} : { riskTier: tool.riskTier }),
    })),
  ];
  return finalize({
    componentId: deriveComponentId({
      componentType: 'plugin',
      namespace: input.namespace,
      name: normalizeNameSegment(input.id),
    }),
    componentType: 'plugin',
    name: input.id,
    displayName: input.name,
    namespace: input.namespace,
    version: input.version,
    description: input.description ?? '',
    sourceType: input.trustLevel === 'builtin-trusted' ? 'built-in' : 'local-dir',
    ...(input.sourceRepository === undefined ? {} : { sourceRepository: input.sourceRepository }),
    ...(input.sourceCommit === undefined ? {} : { sourceCommit: input.sourceCommit }),
    ...(input.contentHash === undefined ? {} : { contentHash: input.contentHash }),
    publisher: input.author ?? '',
    license: input.license ?? 'UNKNOWN',
    licenseScope: mapping.licenseScope,
    licenseScopeSource: mapping.licenseScopeSource,
    providedCapabilities: capabilities,
    requiredPermissions: input.requiredPermissions ?? [],
    installState: input.installState ?? 'installed',
    enabledScope: input.enabled ? 'global' : 'disabled',
    processState: input.processState,
    permissionState: input.permissionState,
    health: input.health,
    verification: input.verification ?? { level: 'none' },
  });
}

/** Skill（skill）：读 `AgentSkillManifest` */
export interface SkillInput extends ProjectionBase {
  manifest: {
    id: string;
    name: string;
    description: string;
    version: string;
    source: string;
    license: string;
    scope: 'global' | 'character' | 'task';
    declaredPermissions: readonly string[];
    dependencies: readonly string[];
    safetyStatus: 'clean' | 'warning' | 'blocked';
    enabled: boolean;
  };
  /** 目录层解析依赖的结果（未解析的保留 name 并标 resolved=false） */
  resolvedDependencies?: EcosystemComponent['dependencies'];
}

export function projectSkill(input: SkillInput): EcosystemComponent {
  const { manifest } = input;
  const mapping = inferLicenseScopeFromSpdx(manifest.license);
  // blocked 的 Skill 即便 enabled=true 也不该被当成可用——安全扫描的结论优先
  const usable = manifest.enabled && manifest.safetyStatus !== 'blocked';
  return finalize({
    componentId: deriveComponentId({
      componentType: 'skill',
      namespace: input.namespace,
      name: normalizeNameSegment(manifest.id),
    }),
    componentType: 'skill',
    name: manifest.id,
    displayName: manifest.name,
    namespace: input.namespace,
    version: manifest.version,
    description: manifest.description,
    sourceType: manifest.source === 'local' ? 'local-dir' : 'user-provided',
    publisher: '',
    license: manifest.license,
    licenseScope: mapping.licenseScope,
    licenseScopeSource: mapping.licenseScopeSource,
    // Skill 的 dependencies 是字符串数组，升级成结构化依赖；解析由调用方补
    dependencies: input.resolvedDependencies ?? manifest.dependencies.map((name) => ({
      name, kind: 'required' as const, resolved: false,
    })),
    requiredPermissions: manifest.declaredPermissions.map((resource) => ({ resource, policy: 'declared' })),
    installState: input.installState ?? 'installed',
    enabledScope: usable ? manifest.scope : 'disabled',
    processState: 'not-running',
    health: manifest.safetyStatus === 'blocked'
      ? { status: 'error', summary: '安全扫描 blocked，不可启用', restarts: 0 }
      : manifest.safetyStatus === 'warning'
        ? { status: 'warn', summary: '安全扫描有警告', restarts: 0 }
        : { status: 'ok', restarts: 0 },
    verification: input.verification ?? { level: 'none' },
  });
}

/** 游戏 Mod（game-mod）：读 `StardewModInfo` 形状 + 探测结果 */
export interface GameModInput extends ProjectionBase {
  gameId: string;
  /** Mod 的唯一名（`manifest.json` 的 UniqueID 或目录名） */
  uniqueId: string;
  name: string;
  version: string;
  author?: string;
  description?: string;
  /** 文件名层面的启用态（改名启停机制） */
  enabled: boolean;
  /** `/settings` 探测到的真实加载态——与 enabled 是两件事 */
  /**
   * 游戏内真实加载态。
   * `'unknown'` 表示**未探测**（如目录层 v1 只登记不探活）——与 `false`（探测过、
   * 确实没加载）是两回事：把「没探测」渲染成「已启用但未加载」的 degraded 警告
   * 会误导用户去查 SMAPI 日志，属于 UI 伪造。
   */
  loaded: boolean | 'unknown';
  gameVersionRange?: string;
  sourceRepository?: string;
  sourceCommit?: string;
  contentHash?: string;
  license?: string;
  /** 运行时前置：SMAPI / 游戏本体等 */
  runtimeRequirements?: EcosystemComponent['runtimeRequirements'];
  /** 未探测（loaded='unknown'）时由调用方给出健康占位；探测过则由投影器按 loaded 判定 */
  health?: EcosystemComponent['health'];
}

export function projectGameMod(input: GameModInput): EcosystemComponent {
  const mapping: LicenseMapping = input.license === undefined
    ? { licenseScope: 'unknown', licenseScopeSource: 'unknown' }
    : inferLicenseScopeFromSpdx(input.license);
  return finalize({
    componentId: deriveComponentId({
      componentType: 'game-mod',
      namespace: input.gameId,
      name: normalizeNameSegment(input.uniqueId),
    }),
    componentType: 'game-mod',
    name: input.uniqueId,
    displayName: input.name,
    namespace: input.gameId,
    version: input.version,
    description: input.description ?? '',
    sourceType: input.sourceRepository === undefined ? 'bundled' : 'git-release',
    ...(input.sourceRepository === undefined ? {} : { sourceRepository: input.sourceRepository }),
    ...(input.sourceCommit === undefined ? {} : { sourceCommit: input.sourceCommit }),
    ...(input.contentHash === undefined ? {} : { contentHash: input.contentHash }),
    publisher: input.author ?? '',
    license: input.license ?? 'UNKNOWN',
    licenseScope: mapping.licenseScope,
    licenseScopeSource: mapping.licenseScopeSource,
    ...(input.gameVersionRange === undefined ? {} : { gameVersionRange: input.gameVersionRange }),
    runtimeRequirements: input.runtimeRequirements ?? [],
    installState: input.installState ?? 'installed',
    enabledScope: input.enabled ? 'global' : 'disabled',
    // 启用了但没加载 → degraded，这是真机最常见的「改了名没生效」；
    // loaded === 'unknown'（未探测）→ not-running，绝不能伪装成 degraded
    processState: input.enabled
      ? (input.loaded === 'unknown' ? 'not-running' : input.loaded ? 'running' : 'degraded')
      : 'stopped',
    health: input.enabled && input.loaded === false
      ? { status: 'warn', summary: '已启用但游戏内未加载（检查 SMAPI 日志）', restarts: 0 }
      : (input.health ?? { status: input.loaded === 'unknown' ? 'unknown' : 'ok', restarts: 0 }),
    verification: input.verification ?? { level: 'none' },
  });
}

/** Provider（provider）：模型 / 语音 / 生图 / 3D / 浏览器 / Harness / 直播平台 */
export interface ProviderInput extends ProjectionBase {
  kind: 'model' | 'tts' | 'image' | 'three-d' | 'browser' | 'harness' | 'live-platform';
  providerId: string;
  displayName: string;
  version?: string;
  description?: string;
  enabled: boolean;
  /** 探针结论：缺 Key / 不可达 / 可用 */
  connectionState: EcosystemComponent['connectionState'];
  health: EcosystemComponent['health'];
  verifiedLevel?: ComponentVerification['level'];
  verifiedAt?: string;
  verifiedNote?: string;
}

export function projectProvider(input: ProviderInput): EcosystemComponent {
  return finalize({
    componentId: deriveComponentId({
      componentType: 'provider',
      namespace: input.namespace,
      name: normalizeNameSegment(`${input.kind}-${input.providerId}`),
    }),
    componentType: 'provider',
    name: `${input.kind}:${input.providerId}`,
    displayName: input.displayName,
    namespace: input.namespace,
    version: input.version ?? '',
    description: input.description ?? '',
    sourceType: 'built-in',
    publisher: '',
    license: 'UNKNOWN',
    licenseScope: 'unknown',
    licenseScopeSource: 'unknown',
    providedCapabilities: [{ kind: 'extension', id: `provider:${input.kind}` }],
    installState: input.installState ?? 'installed',
    enabledScope: input.enabled ? 'global' : 'disabled',
    connectionState: input.connectionState,
    health: input.health,
    verification: input.verifiedLevel === undefined
      ? (input.verification ?? { level: 'none' })
      : { level: input.verifiedLevel, ...(input.verifiedAt === undefined ? {} : { at: input.verifiedAt }), ...(input.verifiedNote === undefined ? {} : { note: input.verifiedNote }) },
  });
}

/** 适配器（adapter）：游戏 / 平台 / 设备 */
export interface AdapterInput extends ProjectionBase {
  /** `stardew` / `terraria` / `dst` / `douyin` … */
  adapterId: string;
  displayName: string;
  version?: string;
  enabled: boolean;
  connectionState: EcosystemComponent['connectionState'];
  health: EcosystemComponent['health'];
  providedCapabilities?: EcosystemComponent['providedCapabilities'];
}

export function projectAdapter(input: AdapterInput): EcosystemComponent {
  return finalize({
    componentId: deriveComponentId({
      componentType: 'adapter',
      namespace: input.namespace,
      name: normalizeNameSegment(input.adapterId),
    }),
    componentType: 'adapter',
    name: input.adapterId,
    displayName: input.displayName,
    namespace: input.namespace,
    version: input.version ?? '',
    description: '',
    sourceType: 'built-in',
    publisher: 'whale',
    license: 'original-owned',
    licenseScope: 'original-owned',
    licenseScopeSource: 'declared',
    providedCapabilities: input.providedCapabilities ?? [],
    installState: input.installState ?? 'installed',
    enabledScope: input.enabled ? 'global' : 'disabled',
    connectionState: input.connectionState,
    health: input.health,
    verification: input.verification ?? { level: 'none' },
  });
}

/** 资产包（asset-pack）：随包素材与用户资产 */
export interface AssetPackInput extends ProjectionBase {
  packId: string;
  displayName: string;
  version?: string;
  description?: string;
  /** 旧枚举原文（`DEV_ONLY_NON_COMMERCIAL` 等）或 SPDX */
  licenseScopeRaw?: string;
  spdxLicense?: string;
  sourceRepository?: string;
  sourceCommit?: string;
  contentHash?: string;
  fileCount?: number;
  bytes?: number;
  /** 支持的 characterId；空 = 全部 */
  supportedCharacters?: string[];
}

export function projectAssetPack(input: AssetPackInput): EcosystemComponent {
  // 优先用旧枚举（各域已声明），没有才退回 SPDX 推断——声明优于推断
  const mapping: LicenseMapping = input.licenseScopeRaw === undefined
    ? inferLicenseScopeFromSpdx(input.spdxLicense ?? 'UNKNOWN')
    : mapAssetLicenseScope(input.licenseScopeRaw);
  return finalize({
    componentId: deriveComponentId({
      componentType: 'asset-pack',
      namespace: input.namespace,
      name: normalizeNameSegment(input.packId),
    }),
    componentType: 'asset-pack',
    name: input.packId,
    displayName: input.displayName,
    namespace: input.namespace,
    version: input.version ?? '',
    description: input.description ?? '',
    sourceType: input.sourceRepository === undefined ? 'bundled' : 'git-commit',
    ...(input.sourceRepository === undefined ? {} : { sourceRepository: input.sourceRepository }),
    ...(input.sourceCommit === undefined ? {} : { sourceCommit: input.sourceCommit }),
    ...(input.contentHash === undefined ? {} : { contentHash: input.contentHash }),
    publisher: '',
    license: input.spdxLicense ?? input.licenseScopeRaw ?? 'UNKNOWN',
    licenseScope: mapping.licenseScope,
    licenseScopeSource: mapping.licenseScopeSource,
    providedCapabilities: [{ kind: 'asset-kind', id: 'pet-asset' }],
    supportedCharacters: input.supportedCharacters ?? [],
    installState: input.installState ?? 'installed',
    enabledScope: 'global',
    processState: 'not-running',
    verification: input.verification ?? { level: 'none' },
  });
}

/** 歌曲素材专用的资产投影（走 `SongLicenseScope` 五值映射） */
export interface SongAssetInput extends ProjectionBase {
  songId: string;
  title: string;
  licenseScopeRaw: string;
  attribution?: string;
}

export function projectSongAsset(input: SongAssetInput): EcosystemComponent {
  const mapping = mapSongLicenseScope(input.licenseScopeRaw);
  return finalize({
    componentId: deriveComponentId({
      componentType: 'asset-pack',
      namespace: input.namespace,
      name: normalizeNameSegment(`song-${input.songId}`),
    }),
    componentType: 'asset-pack',
    name: `song:${input.songId}`,
    displayName: input.title,
    namespace: input.namespace,
    version: '',
    description: '',
    sourceType: 'user-provided',
    publisher: '',
    license: input.licenseScopeRaw,
    licenseScope: mapping.licenseScope,
    licenseScopeSource: mapping.licenseScopeSource,
    ...(input.attribution === undefined ? {} : { attribution: input.attribution }),
    providedCapabilities: [{ kind: 'asset-kind', id: 'song' }],
    installState: input.installState ?? 'installed',
    enabledScope: 'global',
    verification: input.verification ?? { level: 'none' },
  });
}

/** MCP 服务端（mcp-server）：进程内工具面或外部进程；connectionState 由装配层给实况 */
export interface McpServerInput extends ProjectionBase {
  serverId: string;
  displayName: string;
  version?: string;
  description?: string;
  /** 对外工具数（tools/list 语义） */
  toolCount: number;
  enabled: boolean;
  connectionState?: EcosystemComponent['connectionState'];
  health?: EcosystemComponent['health'];
  /** 工具名清单（providedCapabilities: mcp-tool） */
  toolNames?: readonly string[];
}

export function projectMcpServer(input: McpServerInput): EcosystemComponent {
  return finalize({
    componentId: deriveComponentId({
      componentType: 'mcp-server',
      namespace: input.namespace,
      name: normalizeNameSegment(input.serverId),
    }),
    componentType: 'mcp-server',
    name: input.serverId,
    displayName: input.displayName,
    namespace: input.namespace,
    version: input.version ?? '',
    description: input.description ?? '',
    sourceType: 'built-in',
    publisher: 'whale',
    license: 'original-owned',
    licenseScope: 'original-owned',
    licenseScopeSource: 'declared',
    providedCapabilities: (input.toolNames ?? []).map((id) => ({ kind: 'mcp-tool' as const, id })),
    installState: input.installState ?? 'installed',
    enabledScope: input.enabled ? 'global' : 'disabled',
    connectionState: input.connectionState ?? 'connected',
    health: input.health ?? { status: 'ok', restarts: 0 },
    verification: input.verification ?? { level: 'none' },
  });
}

/** 能力包（capability-pack）：组合清单的目录投影。包不执行代码，所以 processState 恒为 not-running */
export interface CapabilityPackInput extends ProjectionBase {
  id: string;
  name: string;
  version?: string;
  description?: string;
  /** requires 的 componentId 列表（依赖解析细节在 resolution，这里只记关系） */
  requires: readonly string[];
  /** optional 的数量（逐条列出会撑爆目录条目，数量足够 UI 显示「3 项可选」） */
  optionalCount: number;
  entrypoints?: { navTab?: string; panel?: string; skillIds?: readonly string[] };
  /** 解析结论：ready / incomplete */
  status: 'ready' | 'incomplete';
}

export function projectCapabilityPack(input: CapabilityPackInput): EcosystemComponent {
  const { entrypoints } = input;
  return finalize({
    componentId: deriveComponentId({
      componentType: 'capability-pack',
      namespace: input.namespace,
      name: normalizeNameSegment(input.id),
    }),
    componentType: 'capability-pack',
    name: input.id,
    displayName: input.name,
    namespace: input.namespace,
    version: input.version ?? '',
    description: input.description ?? '',
    sourceType: 'built-in',
    publisher: 'whale',
    license: 'original-owned',
    licenseScope: 'original-owned',
    licenseScopeSource: 'declared',
    // requires 全部记为依赖关系；ready 与否由解析器给出，这里不重复判定
    dependencies: input.requires.map((componentId) => ({
      componentId,
      name: componentId,
      kind: 'required' as const,
      resolved: true,
    })),
    providedCapabilities: [
      { kind: 'extension', id: `pack:${input.id}` },
      ...(entrypoints?.skillIds?.length ? [{ kind: 'extension' as const, id: `pack:${input.id}:skills` }] : []),
    ],
    installState: input.installState ?? (input.status === 'ready' ? 'installed' : 'not-installed'),
    enabledScope: 'global',
    processState: 'not-running',
    health: input.status === 'ready'
      ? { status: 'ok', summary: '依赖齐备', restarts: 0 }
      : { status: 'warn', summary: '存在未满足的依赖（见 gaps）', restarts: 0 },
    verification: input.verification ?? { level: 'none' },
  });
}
