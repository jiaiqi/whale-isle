/**
 * ECO-11 门禁：版本锁定（R2）+ 更新差异与权限差审批（R5）。
 */
import { describe, expect, it } from 'vitest';
import { EcosystemComponentSchema, type EcosystemComponent } from '@workbench/shared-protocol';
import { diffUpdate, evaluateUpdate, resolvePinnedSource } from './update-diff';
import { projectGameMod, projectPlugin, projectSkill } from './project';

const modOf = (overrides: {
  sourceCommit?: string; sourceRelease?: string; sourceRepository?: string;
  requiredPermissions?: EcosystemComponent['requiredPermissions'];
  version?: string; sourceFiles?: string[];
}): EcosystemComponent => {
  const component = projectGameMod({
    namespace: 'stardew', gameId: 'stardew', uniqueId: 'SomeMod', name: 'Some Mod',
    version: overrides.version ?? '1.0.0',
    enabled: true, loaded: true, license: 'MIT',
    sourceRepository: overrides.sourceRepository ?? 'o/r',
    ...(overrides.sourceCommit === undefined ? {} : { sourceCommit: overrides.sourceCommit }),
    ...(overrides.sourceFiles === undefined ? {} : { sourceFiles: overrides.sourceFiles }),
  });
  // GameModInput 没有 requiredPermissions / sourceFiles 入参（投影时由域决定）——测试在产出后补
  return {
    ...component,
    ...(overrides.requiredPermissions === undefined ? {} : { requiredPermissions: overrides.requiredPermissions }),
    ...(overrides.sourceFiles === undefined ? {} : { sourceFiles: overrides.sourceFiles }),
  };
};

describe('resolvePinnedSource：R2 来源锁定', () => {
  it('commit SHA 最硬；release tag 次之', () => {
    expect(resolvePinnedSource({ sourceType: 'git-release', sourceCommit: 'abc123' }))
      .toEqual({ ok: true, pin: 'abc123', pinKind: 'commit' });
    expect(resolvePinnedSource({ sourceType: 'git-release', sourceRelease: 'v1.2.0' }))
      .toEqual({ ok: true, pin: 'v1.2.0', pinKind: 'release' });
  });

  it('验收条③：main / master / HEAD 被拒——上游随时会变与声明过是什么不能共存', () => {
    for (const branch of ['main', 'master', 'HEAD', 'Default', 'latest']) {
      const result = resolvePinnedSource({ sourceType: 'git-release', branch });
      expect(result.ok, branch).toBe(false);
      if (!result.ok) expect(result.reason).toContain('R2');
    }
  });

  it('非漂移分支可接受（如 v1.6-stable），但标记为 branch 级锁定', () => {
    expect(resolvePinnedSource({ sourceType: 'git-release', branch: 'v1.6-stable' }))
      .toEqual({ ok: true, pin: 'v1.6-stable', pinKind: 'branch' });
  });

  it('什么都没有 → 未锁定拒绝；bundled/built-in 不适用', () => {
    const result = resolvePinnedSource({ sourceType: 'git-release' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('未锁定');
    expect(resolvePinnedSource({ sourceType: 'bundled' }).ok).toBe(true);
    expect(resolvePinnedSource({ sourceType: 'built-in' }).ok).toBe(true);
  });
});

describe('diffUpdate：三项差异 + R5 审批判定', () => {
  it('版本变化本身不触发审批——需要审批的是「能做什么」的变化', () => {
    const oldC = projectSkill({
      namespace: 'whale',
      manifest: { id: 's', name: 'S', description: '', version: '1.0.0', source: 'local', license: 'MIT', scope: 'global', declaredPermissions: [], dependencies: [], safetyStatus: 'clean', enabled: true },
    });
    const newC = { ...oldC, version: '1.1.0' };
    const diff = diffUpdate(oldC, newC);
    expect(diff.versionDiff.changed).toBe(true);
    expect(diff.requiresApproval).toBe(false);
  });

  it('验收条①：新增权限 → requiresApproval 且给 R5 理由', () => {
    const oldC = modOf({ sourceCommit: 'a' });
    const newC = modOf({
      sourceCommit: 'b', version: '2.0.0',
      requiredPermissions: [{ resource: 'fs:write', policy: 'ask', riskTier: 'P3_EXTERNAL_WRITE' }],
    });
    const diff = diffUpdate(oldC, newC);
    expect(diff.permissionDiff.added).toHaveLength(1);
    expect(diff.requiresApproval).toBe(true);
    expect(diff.approvalReason).toContain('R5');
  });

  it('验收条②：权限缩小直接通过', () => {
    const oldC = modOf({
      sourceCommit: 'a',
      requiredPermissions: [
        { resource: 'fs:write', policy: 'ask', riskTier: 'P3_EXTERNAL_WRITE' },
        { resource: 'net:http', policy: 'allow' },
      ],
    });
    const newC = modOf({ sourceCommit: 'b', version: '2.0.0', requiredPermissions: [{ resource: 'fs:write', policy: 'ask', riskTier: 'P3_EXTERNAL_WRITE' }] });
    const diff = diffUpdate(oldC, newC);
    expect(diff.permissionDiff.removed.map((r) => r.resource)).toEqual(['net:http']);
    expect(diff.requiresApproval).toBe(false);
  });

  it('同 resource 的 riskTier 提级也算权限扩大', () => {
    const oldC = modOf({ sourceCommit: 'a', requiredPermissions: [{ resource: 'fs:write', policy: 'ask', riskTier: 'P1_PREPARE' }] });
    const newC = modOf({ sourceCommit: 'b', version: '2.0.0', requiredPermissions: [{ resource: 'fs:write', policy: 'ask', riskTier: 'P4_SENSITIVE' }] });
    const diff = diffUpdate(oldC, newC);
    expect(diff.permissionDiff.changed).toEqual([{ resource: 'fs:write', from: 'ask/P1_PREPARE', to: 'ask/P4_SENSITIVE' }]);
    expect(diff.requiresApproval).toBe(true);
  });

  it('riskTier 降级不算权限扩大', () => {
    const oldC = modOf({ sourceCommit: 'a', requiredPermissions: [{ resource: 'fs:write', policy: 'ask', riskTier: 'P4_SENSITIVE' }] });
    const newC = modOf({ sourceCommit: 'b', version: '2.0.0', requiredPermissions: [{ resource: 'fs:write', policy: 'ask', riskTier: 'P1_PREPARE' }] });
    expect(diffUpdate(oldC, newC).requiresApproval).toBe(false);
  });

  it('文件差异：added/removed 分列', () => {
    const oldC = modOf({ sourceCommit: 'a', sourceFiles: ['a.json', 'b.json'] });
    const newC = modOf({ sourceCommit: 'b', version: '2.0.0', sourceFiles: ['b.json', 'c.json'] });
    const diff = diffUpdate(oldC, newC);
    expect(diff.fileDiff).toEqual({ added: ['c.json'], removed: ['a.json'], changed: [] });
  });

  it('投影产出过 Zod（diffUpdate 的入参是真实组件）', () => {
    const component = projectPlugin({
      namespace: 'builtin', id: 'x', name: 'X', version: '1.0.0', enabled: true,
      trustLevel: 'builtin-trusted', processState: 'running', permissionState: 'granted',
      health: { status: 'ok', restarts: 0 },
    });
    expect(() => EcosystemComponentSchema.parse(component)).not.toThrow();
  });
});

describe('evaluateUpdate：锁定 + 差异一次预检', () => {
  it('来源钉了 commit → 允许（审批按权限差另行判定）', () => {
    const result = evaluateUpdate(
      modOf({ sourceCommit: 'a' }),
      modOf({ sourceCommit: 'b', version: '2.0.0' }),
    );
    expect(result.allowed).toBe(true);
    expect(result.lockIssues).toEqual([]);
  });

  it('来源只有漂移分支 → 拒绝并列出两侧 lockIssue', () => {
    // projectGameMod 无 branch 字段——用 commit 缺省构造 git-release 来源
    const loose = modOf({ sourceRepository: 'o/r' });
    const result = evaluateUpdate(loose, loose);
    expect(result.allowed).toBe(false);
    expect(result.lockIssues).toHaveLength(2);
    expect(result.lockIssues[0]).toContain('未锁定');
  });
});
