/**
 * `@workbench/ecosystem-catalog` — 生态与能力中心的目录层（ECO-04）。
 *
 * 定位：**跨类型只读投影 + 确定性组件身份 + 许可枚举映射**。
 * 不持有任何领域状态，不提供任何写接口；删掉本包各域照常运行（H §2「退路」）。
 *
 * 装配方式（宿主侧，ECO-08 接线时用）：
 * ```
 * const catalog = new EcosystemCatalog()
 *   .register(nativeSource())
 *   .register({ domain: 'plugin', snapshot: () => plugins.map(projectPlugin) })
 *   .register({ domain: 'skill', snapshot: () => skills.map(projectSkill) });
 * const { components, failures } = await catalog.snapshot();
 * ```
 */
export { deriveComponentId, normalizeNameSegment, parseComponentId } from './identity';
export {
  canDistributeAsset,
  inferLicenseScopeFromSpdx,
  licenseScopeToAssetState,
  mapAssetLicenseScope,
  mapSongLicenseScope,
  type DistributionChannel,
  type LicenseMapping,
} from './license-map';
export {
  describeConflicts,
  EcosystemCatalog,
  resolveDependencies,
  type CatalogSnapshot,
  type EcosystemSource,
} from './catalog';
export {
  projectAdapter,
  projectAssetPack,
  projectMcpServer,
  projectCapabilityPack,
  projectGameMod,
  projectNative,
  projectPlugin,
  projectProvider,
  projectSkill,
  projectSongAsset,
  type AdapterInput,
  type AssetPackInput,
  type McpServerInput,
  type CapabilityPackInput,
  type GameModInput,
  type NativeCapabilityInput,
  type PluginInput,
  type ProviderInput,
  type SkillInput,
  type SongAssetInput,
} from './project';
export {
  nativeCapabilityNames,
  nativeComponents,
  nativeSource,
} from './native-registry';
export {
  BUILT_IN_PACKS,
  WHALE_COMPANION_PACK,
  WHALE_KNOWLEDGE_PACK,
  WHALE_STARDEW_PACK,
  meetsVerification,
  minVerification,
  packComponent,
  resolveBuiltInPacks,
  resolveCapabilityPack,
  type PackRequirementResolution,
  type PackResolution,
} from './packs';
export {
  planPackInstall,
  probeHealth,
  stagedWrite,
  type HealthProbeState,
  type InstallActionKind,
  type InstallPlan,
  type InstallStep,
  type PlanActions,
  type StagedWriteResult,
  type WriteFsLike,
} from './install-planner';
export {
  diffUpdate,
  evaluateUpdate,
  resolvePinnedSource,
  type FileDiff,
  type PermissionDiff,
  type UpdateDiff,
} from './update-diff';
export {
  planPackUninstall,
  planRecovery,
  type RecoveryChoice,
  type RecoveryJournalRow,
  type RecoveryPlan,
  type UninstallComponentPlan,
  type UninstallPlan,
} from './recovery';
export {
  validateCapabilityPackJson,
  validateFile,
  validateManifestJson,
  validateMcpServerJson,
  validateProviderJson,
  validateSkillMarkdown,
  type ValidateKind,
  type ValidateOutcome,
} from './validate';
