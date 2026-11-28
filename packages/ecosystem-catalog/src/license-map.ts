/**
 * 许可枚举映射（ECO-04 · H §3.3）。
 *
 * 仓库里现在有**五套互不相同的许可枚举**，语义并不一一对应：
 *
 *   1. `character.ts` / `voice.ts` / `index.ts`：`DEV_ONLY_NON_COMMERCIAL | COMMERCIAL_READY`
 *   2. `voice.ts` 的 `SongLicenseScope`：`original_owned | licensed_commercial |
 *      licensed_livestream | dev_only_non_commercial | unlicensed`
 *   3. `media.ts` 的 `LicenseDistributionCheck`：`DEV_ONLY_NON_COMMERCIAL |
 *      COMMERCIAL_READY | REVIEW_REQUIRED`
 *   4. `pet-renderer` 的素材清单：同 1，但值是字符串常量而非 schema
 *   5. NOTICES 里的 `⛔` 行（禁止使用）
 *
 * 目录层**不删不改**这五套（那会破坏 90%+ 覆盖的既有单测与跨语言生成），
 * 只新增一个派生枚举并做映射。映射的原则是「宁可保守」：
 * 语义不确定时给 `needs-authorization` 或 `unknown`，绝不给 `commercial-ok`。
 *
 * 纯函数、无 IO。
 */
import type { AssetLicenseState, LicenseScope, LicenseScopeSource } from '@workbench/shared-protocol';

/** 映射结果：不仅给出统一枚举，还说明这个结论是「作者声明的」还是「我们推的」 */
export interface LicenseMapping {
  licenseScope: LicenseScope;
  licenseScopeSource: LicenseScopeSource;
}

/**
 * 歌曲许可（`SongLicenseScope`）→ 统一枚举。
 *
 * 关键陷阱：`licensed_livestream` 是「可在直播里唱」但**不等于可随软件分发**——
 * 直播表演权和复制分发权是两件事。映射成 `needs-authorization` 而不是 `commercial-ok`，
 * 因为「能播」不蕴含「能打进安装包」。
 */
export function mapSongLicenseScope(raw: string): LicenseMapping {
  switch (raw) {
    case 'original_owned':
      return { licenseScope: 'original-owned', licenseScopeSource: 'declared' };
    case 'licensed_commercial':
      return { licenseScope: 'commercial-ok', licenseScopeSource: 'declared' };
    case 'licensed_livestream':
      return { licenseScope: 'needs-authorization', licenseScopeSource: 'declared' };
    case 'dev_only_non_commercial':
      return { licenseScope: 'dev-only-non-commercial', licenseScopeSource: 'declared' };
    case 'unlicensed':
      return { licenseScope: 'prohibited', licenseScopeSource: 'declared' };
    default:
      return { licenseScope: 'unknown', licenseScopeSource: 'unknown' };
  }
}

/**
 * 素材 / 角色 / 音色的 `DEV_ONLY_NON_COMMERCIAL | COMMERCIAL_READY` 二值 → 统一枚举。
 *
 * 二值枚举没有区分「可商用」与「可再分发」：`COMMERCIAL_READY` 同时蕴含两者
 * （这正是它被这样命名的原因），所以映射到 `commercial-ok` 是准确的，
 * 不需要额外要求 `attribution`——署名义务由 `attribution` 字段单独承载，
 * 不改变许可范围本身。
 */
export function mapAssetLicenseScope(raw: string): LicenseMapping {
  switch (raw) {
    case 'COMMERCIAL_READY':
      return { licenseScope: 'commercial-ok', licenseScopeSource: 'declared' };
    case 'DEV_ONLY_NON_COMMERCIAL':
      return { licenseScope: 'dev-only-non-commercial', licenseScopeSource: 'declared' };
    case 'REVIEW_REQUIRED':
      return { licenseScope: 'needs-authorization', licenseScopeSource: 'declared' };
    default:
      return { licenseScope: 'unknown', licenseScopeSource: 'unknown' };
  }
}

/**
 * 从 SPDX 标识推断许可范围。
 *
 * **只在没有声明字段可用时调用**——推断结果 `licenseScopeSource` 恒为 `inferred`，
 * UI 必须能区分「作者写了 MIT」与「我们从 LICENSE 文件猜的」。
 *
 * 保守边界：
 *   - `CC-BY-NC-*` 一律 `dev-only-non-commercial`（NC = 非商用，任何「也许能商用」的解释都是错的）；
 *   - `GPL-*` / `AGPL-*` 给 `prohibited` 而非 `redistribution-with-attribution`——
 *     本仓 AGENTS §2.2 有 GPL 传染性红线，映射层必须与此一致，不能留出「可再分发」的错觉；
 *   - `LGPL-*` **不与 GPL 合并**：LGPL 是弱 copyleft，允许动态链接而不传染整个作品，
 *     把它判成 `prohibited` 是过度保守的失真。给 `needs-authorization`——可用但须法务确认
 *     采用方式（动态链接 vs 静态链接 vs 改源码），由人来定，不由映射层替人拍板；
 *   - 未知 SPDX 给 `unknown`，不猜。
 */
export function inferLicenseScopeFromSpdx(spdx: string): LicenseMapping {
  const id = spdx.trim().toUpperCase();
  if (id === '') return { licenseScope: 'unknown', licenseScopeSource: 'unknown' };

  // LGPL：弱 copyleft，先于 GPL 判断（否则会被 /^A?GPL/ 的变体吞掉）
  if (/^LGPL/.test(id)) {
    return { licenseScope: 'needs-authorization', licenseScopeSource: 'inferred' };
  }
  // GPL / AGPL：本仓红线，禁止 vendor
  if (/^(A?GPL)/.test(id)) {
    return { licenseScope: 'prohibited', licenseScopeSource: 'inferred' };
  }
  // CC BY-NC / CC BY-NC-SA / CC BY-NC-ND：非商用，无论是否要求署名
  if (/^CC-BY-NC/.test(id)) {
    return { licenseScope: 'dev-only-non-commercial', licenseScopeSource: 'inferred' };
  }
  // CC BY / CC BY-SA：可再分发，须署名（SA 还要求同方式共享）
  if (/^CC-BY/.test(id)) {
    return { licenseScope: 'redistribution-with-attribution', licenseScopeSource: 'inferred' };
  }
  // CC0 / 公有领域
  if (id === 'CC0-1.0' || id === 'UNLICENSE' || id === 'PUBLIC-DOMAIN') {
    return { licenseScope: 'commercial-ok', licenseScopeSource: 'inferred' };
  }
  // 宽松开源许可
  if (id === 'MIT' || id === 'ISC' || id === 'BSD-2-CLAUSE' || id === 'BSD-3-CLAUSE') {
    return { licenseScope: 'commercial-ok', licenseScopeSource: 'inferred' };
  }
  if (id === 'APACHE-2.0') {
    return { licenseScope: 'commercial-ok', licenseScopeSource: 'inferred' };
  }
  // 字体许可：可商用可嵌入
  if (id === 'OFL-1.1') {
    return { licenseScope: 'commercial-ok', licenseScopeSource: 'inferred' };
  }
  if (id === 'UNKNOWN') {
    return { licenseScope: 'unknown', licenseScopeSource: 'unknown' };
  }
  return { licenseScope: 'unknown', licenseScopeSource: 'inferred' };
}

/**
 * 统一许可范围 → 资产许可状态（H §3.2 `assetLicenseState`）。
 *
 * 这两者**不是同一件事**：`licenseScope` 回答「这个资产的法律地位」，
 * `assetLicenseState` 回答「在当前分发渠道下它能不能用」。
 * 例：`dev-only-non-commercial` 的资产在「本地开发」渠道里可用（`dev-only`），
 * 在「公开分发」渠道里就是 `prohibited`。本函数只做默认映射（视为公开分发），
 * 渠道相关的判断由 `canDistributeAsset` 负责。
 */
export function licenseScopeToAssetState(scope: LicenseScope): {
  assetLicenseState: AssetLicenseState;
} {
  switch (scope) {
    case 'original-owned':
    case 'commercial-ok':
      return { assetLicenseState: 'commercial-ok' };
    case 'redistribution-with-attribution':
      return { assetLicenseState: 'attribution' };
    case 'dev-only-non-commercial':
      return { assetLicenseState: 'dev-only' };
    case 'user-private':
      return { assetLicenseState: 'user-private' };
    case 'needs-authorization':
      return { assetLicenseState: 'needs-authorization' };
    case 'prohibited':
      return { assetLicenseState: 'prohibited' };
    case 'unknown':
      return { assetLicenseState: 'unknown' };
  }
}

/** 分发渠道：决定同一许可在什么场景下可用 */
export type DistributionChannel = 'local-development' | 'livestream' | 'commercial-distribution';

/**
 * 判断某许可范围能否进某分发渠道。
 *
 * **保守优先**：`unknown` 一律不放行——「没查到许可」不等于「可以用」。
 * 返回 `reason` 是为了让 UI 能如实告诉用户为什么被拦，而不是只给一个红色感叹号。
 */
export function canDistributeAsset(
  scope: LicenseScope,
  channel: DistributionChannel,
): { allowed: boolean; reason: string } {
  if (scope === 'prohibited') {
    return { allowed: false, reason: '许可禁止使用（NOTICES ⛔ 或 GPL 传染性红线）' };
  }
  if (scope === 'unknown') {
    return { allowed: false, reason: '许可未声明，不能假定可用' };
  }
  if (scope === 'needs-authorization') {
    return { allowed: false, reason: '需额外授权（直播表演权不等于分发权）' };
  }
  if (channel === 'local-development') {
    // 开发期除禁止项外全放行，这正是 DEV_ONLY 的含义
    return { allowed: true, reason: '本地开发测试' };
  }
  if (scope === 'dev-only-non-commercial') {
    return { allowed: false, reason: '仅限本地开发测试，禁止商用或公开分发' };
  }
  if (scope === 'user-private') {
    return { allowed: false, reason: '用户私人资产，不随软件分发' };
  }
  // commercial-ok / original-owned / redistribution-with-attribution 在三个渠道均可用
  if (scope === 'redistribution-with-attribution') {
    return { allowed: true, reason: '可再分发，须保留署名（见 attribution 字段）' };
  }
  return { allowed: true, reason: scope === 'original-owned' ? '鲸屿原创或已受让' : '可商用可再分发' };
}
