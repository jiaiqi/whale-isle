/**
 * ECO-04 门禁：许可枚举映射（H §3.3）。
 *
 * 验收条要求「五套许可枚举各取一个值映射到 §3.3 且幂等」。本 spec 按那五套逐一验证，
 * 并重点守住三处**语义陷阱**——它们都是「看起来能映射，实际会误导用户」的地方：
 *
 *   1. `licensed_livestream`（可直播唱）≠ 可随软件分发 → `needs-authorization`
 *   2. `CC-BY-NC-*` 的任何解释都不能变成可商用 → `dev-only-non-commercial`
 *   3. `GPL-*` 在本仓是传染性红线 → `prohibited`，不能给「可再分发」的错觉
 */
import { describe, expect, it } from 'vitest';
import {
  canDistributeAsset,
  inferLicenseScopeFromSpdx,
  licenseScopeToAssetState,
  mapAssetLicenseScope,
  mapSongLicenseScope,
} from './license-map';

describe('第一套：素材/角色/音色二值枚举（DEV_ONLY_NON_COMMERCIAL | COMMERCIAL_READY）', () => {
  it('两值各自映射，且幂等', () => {
    expect(mapAssetLicenseScope('COMMERCIAL_READY')).toEqual({ licenseScope: 'commercial-ok', licenseScopeSource: 'declared' });
    expect(mapAssetLicenseScope('DEV_ONLY_NON_COMMERCIAL')).toEqual({ licenseScope: 'dev-only-non-commercial', licenseScopeSource: 'declared' });
    // 幂等：同值反复映射结果一致
    for (let i = 0; i < 5; i++) {
      expect(mapAssetLicenseScope('COMMERCIAL_READY').licenseScope).toBe('commercial-ok');
    }
  });

  it('media.ts 的第三值 REVIEW_REQUIRED → needs-authorization', () => {
    expect(mapAssetLicenseScope('REVIEW_REQUIRED')).toEqual({ licenseScope: 'needs-authorization', licenseScopeSource: 'declared' });
  });

  it('未知值 → unknown 且 source 为 unknown（不猜）', () => {
    expect(mapAssetLicenseScope('SOMETHING_NEW')).toEqual({ licenseScope: 'unknown', licenseScopeSource: 'unknown' });
    expect(mapAssetLicenseScope('')).toEqual({ licenseScope: 'unknown', licenseScopeSource: 'unknown' });
  });
});

describe('第二套：歌曲许可五值（SongLicenseScope）', () => {
  it('五值逐一映射', () => {
    expect(mapSongLicenseScope('original_owned').licenseScope).toBe('original-owned');
    expect(mapSongLicenseScope('licensed_commercial').licenseScope).toBe('commercial-ok');
    expect(mapSongLicenseScope('dev_only_non_commercial').licenseScope).toBe('dev-only-non-commercial');
    expect(mapSongLicenseScope('unlicensed').licenseScope).toBe('prohibited');
  });

  it('语义陷阱：licensed_livestream 是表演权，不是分发权 → needs-authorization', () => {
    const mapping = mapSongLicenseScope('licensed_livestream');
    expect(mapping.licenseScope).toBe('needs-authorization');
    expect(mapping.licenseScope).not.toBe('commercial-ok');
    // 该许可在三个渠道全部不放行——直播能唱不等于能打进安装包
    for (const channel of ['local-development', 'livestream', 'commercial-distribution'] as const) {
      expect(canDistributeAsset(mapping.licenseScope, channel).allowed).toBe(false);
    }
  });

  it('unlicensed → prohibited，任何渠道都拦', () => {
    for (const channel of ['local-development', 'livestream', 'commercial-distribution'] as const) {
      const result = canDistributeAsset('prohibited', channel);
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('禁止使用');
    }
  });

  it('未知歌曲许可值 → unknown（不猜）', () => {
    expect(mapSongLicenseScope('brand_new_scope')).toEqual({ licenseScope: 'unknown', licenseScopeSource: 'unknown' });
    expect(mapSongLicenseScope('')).toEqual({ licenseScope: 'unknown', licenseScopeSource: 'unknown' });
  });
});

describe('第三套：SPDX 推断（licenseScopeSource 恒为 inferred）', () => {
  it('宽松许可 → commercial-ok', () => {
    for (const spdx of ['MIT', 'ISC', 'BSD-3-Clause', 'Apache-2.0', 'OFL-1.1', 'CC0-1.0']) {
      const mapping = inferLicenseScopeFromSpdx(spdx);
      expect(mapping.licenseScope).toBe('commercial-ok');
      expect(mapping.licenseScopeSource).toBe('inferred');
    }
  });

  it('语义陷阱：CC-BY-NC-* 任何变体都是非商用', () => {
    for (const spdx of ['CC-BY-NC-4.0', 'CC-BY-NC-SA-4.0', 'CC-BY-NC-ND-4.0']) {
      const mapping = inferLicenseScopeFromSpdx(spdx);
      expect(mapping.licenseScope).toBe('dev-only-non-commercial');
      // 且不允许商用分发
      expect(canDistributeAsset(mapping.licenseScope, 'commercial-distribution').allowed).toBe(false);
    }
  });

  it('语义陷阱：GPL / AGPL 在本仓是红线 → prohibited（不给「可再分发」错觉）', () => {
    for (const spdx of ['GPL-3.0', 'GPL-2.0', 'AGPL-3.0']) {
      const mapping = inferLicenseScopeFromSpdx(spdx);
      expect(mapping.licenseScope).toBe('prohibited');
      expect(mapping.licenseScope).not.toBe('redistribution-with-attribution');
    }
  });

  it('LGPL 不与 GPL 合并：弱 copyleft 可用但须法务确认 → needs-authorization', () => {
    // 把 LGPL 判成 prohibited 是过度保守的失真——它允许动态链接而不传染
    const mapping = inferLicenseScopeFromSpdx('LGPL-3.0');
    expect(mapping.licenseScope).toBe('needs-authorization');
    expect(mapping.licenseScope).not.toBe('prohibited');
    expect(canDistributeAsset(mapping.licenseScope, 'commercial-distribution').allowed).toBe(false);
  });

  it('CC-BY / CC-BY-SA → 可再分发须署名', () => {
    expect(inferLicenseScopeFromSpdx('CC-BY-4.0').licenseScope).toBe('redistribution-with-attribution');
    expect(inferLicenseScopeFromSpdx('CC-BY-SA-4.0').licenseScope).toBe('redistribution-with-attribution');
  });

  it('未知 SPDX → unknown，不猜', () => {
    expect(inferLicenseScopeFromSpdx('Some-Custom-License')).toEqual({ licenseScope: 'unknown', licenseScopeSource: 'inferred' });
    expect(inferLicenseScopeFromSpdx('UNKNOWN')).toEqual({ licenseScope: 'unknown', licenseScopeSource: 'unknown' });
    expect(inferLicenseScopeFromSpdx('')).toEqual({ licenseScope: 'unknown', licenseScopeSource: 'unknown' });
  });

  it('大小写不敏感（LICENSE 文件里常见小写）', () => {
    expect(inferLicenseScopeFromSpdx('mit').licenseScope).toBe('commercial-ok');
    expect(inferLicenseScopeFromSpdx('apache-2.0').licenseScope).toBe('commercial-ok');
  });
});

describe('licenseScope → assetLicenseState 映射', () => {
  it('八值全覆盖', () => {
    expect(licenseScopeToAssetState('original-owned').assetLicenseState).toBe('commercial-ok');
    expect(licenseScopeToAssetState('commercial-ok').assetLicenseState).toBe('commercial-ok');
    expect(licenseScopeToAssetState('redistribution-with-attribution').assetLicenseState).toBe('attribution');
    expect(licenseScopeToAssetState('dev-only-non-commercial').assetLicenseState).toBe('dev-only');
    expect(licenseScopeToAssetState('user-private').assetLicenseState).toBe('user-private');
    expect(licenseScopeToAssetState('needs-authorization').assetLicenseState).toBe('needs-authorization');
    expect(licenseScopeToAssetState('unknown').assetLicenseState).toBe('unknown');
    expect(licenseScopeToAssetState('prohibited').assetLicenseState).toBe('prohibited');
  });
});

describe('canDistributeAsset：三分发渠道', () => {
  it('本地开发：除禁止项外全放行（这正是 DEV_ONLY 的含义）', () => {
    expect(canDistributeAsset('dev-only-non-commercial', 'local-development').allowed).toBe(true);
    expect(canDistributeAsset('user-private', 'local-development').allowed).toBe(true);
    expect(canDistributeAsset('prohibited', 'local-development').allowed).toBe(false);
    expect(canDistributeAsset('unknown', 'local-development').allowed).toBe(false);
  });

  it('直播：dev-only 与 user-private 被拦', () => {
    expect(canDistributeAsset('dev-only-non-commercial', 'livestream').allowed).toBe(false);
    expect(canDistributeAsset('user-private', 'livestream').allowed).toBe(false);
    expect(canDistributeAsset('commercial-ok', 'livestream').allowed).toBe(true);
    expect(canDistributeAsset('original-owned', 'livestream').allowed).toBe(true);
  });

  it('商用分发：dev-only 被拦，attribution 放行但要求署名', () => {
    expect(canDistributeAsset('dev-only-non-commercial', 'commercial-distribution').allowed).toBe(false);
    const attribution = canDistributeAsset('redistribution-with-attribution', 'commercial-distribution');
    expect(attribution.allowed).toBe(true);
    expect(attribution.reason).toContain('署名');
  });

  it('unknown 一律不放行——「没查到许可」不等于「可以用」', () => {
    for (const channel of ['local-development', 'livestream', 'commercial-distribution'] as const) {
      const result = canDistributeAsset('unknown', channel);
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('未声明');
    }
  });

  it('每个拒绝都有可读原因（UI 要能告诉用户为什么被拦）', () => {
    for (const scope of ['prohibited', 'unknown', 'needs-authorization', 'dev-only-non-commercial', 'user-private'] as const) {
      const result = canDistributeAsset(scope, 'commercial-distribution');
      expect(result.allowed).toBe(false);
      expect(result.reason.length).toBeGreaterThan(0);
    }
  });
});
