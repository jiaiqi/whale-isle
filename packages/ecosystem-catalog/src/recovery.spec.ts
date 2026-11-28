/**
 * ECO-12 门禁：卸载规划（R6/R8 + 引用计数）与崩溃恢复（R7）。
 */
import { describe, expect, it } from 'vitest';
import { CapabilityPackManifestSchema, type EcosystemComponent } from '@workbench/shared-protocol';
import { nativeComponents } from './native-registry';
import { planPackUninstall, planRecovery, type RecoveryJournalRow } from './recovery';
import { projectAssetPack, projectGameMod, projectSkill } from './project';
import { WHALE_STARDEW_PACK } from './packs';

const webmAsset = (): EcosystemComponent =>
  projectAssetPack({
    namespace: 'whale', packId: 'bundled-blue-whale-maid-webm', displayName: '小鲸 WebM',
    licenseScopeRaw: 'DEV_ONLY_NON_COMMERCIAL',
  });

const skill = (id: string): EcosystemComponent =>
  projectSkill({
    namespace: 'whale',
    manifest: { id, name: id, description: '', version: '1.0.0', source: 'local', license: 'MIT', scope: 'global', declaredPermissions: [], dependencies: [], safetyStatus: 'clean', enabled: true },
  });

describe('planPackUninstall：引用计数与 R8', () => {
  it('共享组件（另有引用）只解引用不卸载；归零组件按类型给动作', () => {
    const components = [...nativeComponents(), skill('stardew-daily-rhythm'), webmAsset()];
    const plan = planPackUninstall(
      WHALE_STARDEW_PACK,
      components,
      new Map([['native:whale:llm-planner', 1]]), // llm-planner 被别的包引用
    );
    expect(plan.dereferenced).toBe(WHALE_STARDEW_PACK.requires.length);
    const kept = plan.kept.map((k) => k.componentId);
    expect(kept).toContain('native:whale:llm-planner');
    // skill 与 webm 资产包无其他引用 → 可卸
    expect(plan.toRemove.some((r) => r.componentId === 'skill:whale:stardew-daily-rhythm' && r.action === 'deactivate-skill')).toBe(true);
    expect(plan.toRemove.some((r) => r.componentId === 'asset-pack:whale:bundled-blue-whale-maid-webm' && r.action === 'unregister-asset')).toBe(true);
    // native 无其他引用 → none（内置能力不随包卸载）
    expect(plan.toRemove.some((r) => r.componentId === 'native:whale:action-lock' && r.action === 'none')).toBe(true);
  });

  it('R8：用户数据默认保留；显式 purge 才清理', () => {
    const components = [...nativeComponents(), skill('stardew-daily-rhythm'), webmAsset()];
    const keep = planPackUninstall(WHALE_STARDEW_PACK, components, new Map());
    const purge = planPackUninstall(WHALE_STARDEW_PACK, components, new Map(), { userData: 'purge' });
    const keepSkill = keep.toRemove.find((r) => r.action === 'deactivate-skill')!;
    const purgeSkill = purge.toRemove.find((r) => r.action === 'deactivate-skill')!;
    expect(keepSkill.userData).toBe('keep');
    expect(purgeSkill.userData).toBe('purge');
    const keepStep = keep.steps.find((st) => st.componentId === keepSkill.componentId)!;
    const purgeStep = purge.steps.find((st) => st.componentId === purgeSkill.componentId)!;
    expect(keepStep.detail).toContain('保留');
    expect(purgeStep.detail).toContain('清理');
  });

  it('R6：SMAPI Mod 卸载给重启提示且步骤不可热执行', () => {
    const components = [
      ...nativeComponents(),
      projectGameMod({
        namespace: 'stardew', gameId: 'stardew', uniqueId: 'BlindWhaleFarmer', name: 'BWF',
        version: '1.2.0', enabled: true, loaded: 'unknown', license: 'MIT',
      }),
    ];
    const plan = planPackUninstall(WHALE_STARDEW_PACK, components, new Map());
    const mod = plan.toRemove.find((r) => r.componentId === 'game-mod:stardew:BlindWhaleFarmer')!;
    expect(mod.action).toBe('notify-restart');
    expect(mod.restartNote).toContain('R6');
    expect(mod.restartNote).toContain('重启');
    const step = plan.steps.find((st) => st.componentId === 'game-mod:stardew:BlindWhaleFarmer')!;
    expect(step.executable).toBe(false); // 重启类步骤目录层不可代执行
  });

  it('Skill 卸载步骤可执行且带逆操作（enable）', () => {
    const components = [...nativeComponents(), skill('stardew-daily-rhythm'), webmAsset()];
    const plan = planPackUninstall(WHALE_STARDEW_PACK, components, new Map());
    const step = plan.steps.find((st) => st.componentId === 'skill:whale:stardew-daily-rhythm')!;
    expect(step.executable).toBe(true);
    expect(step.inverse).toEqual({ describe: 'enable skill:whale:stardew-daily-rhythm' });
  });

  it('清单过 Zod（入参真实）', () => {
    expect(() => CapabilityPackManifestSchema.parse(WHALE_STARDEW_PACK)).not.toThrow();
  });
});

describe('planRecovery：崩溃恢复（R7）', () => {
  const row = (over: Partial<RecoveryJournalRow> & { id: number }): RecoveryJournalRow => ({
    componentId: `c${over.id}`, kind: 'install', step: 'activate-skill', status: 'done',
    inverseJson: null, error: null, ...over,
  });

  it('有 pending 可执行步骤且无失败 → resume（继续执行剩余步骤）', () => {
    const rows = [
      row({ id: 1, status: 'done', inverseJson: '{"describe":"disable c1"}' }),
      row({ id: 2, status: 'pending', step: 'activate-skill' }),
    ];
    const plan = planRecovery('op-1', rows);
    expect(plan.choice).toBe('resume');
    expect(plan.summary).toContain('可继续执行剩余步骤');
  });

  it('失败且存在可逆 done 步骤 → rollback（逆序）', () => {
    const rows = [
      row({ id: 1, componentId: 'skill:whale:a', status: 'done', inverseJson: '{"describe":"disable a"}' }),
      row({ id: 2, componentId: 'skill:whale:b', status: 'done', inverseJson: '{"describe":"disable b"}' }),
      row({ id: 3, componentId: 'skill:whale:c', status: 'failed', error: '启用失败' }),
    ];
    const plan = planRecovery('op-2', rows);
    expect(plan.choice).toBe('rollback');
    // 逆序：后完成的先回滚
    expect(plan.rollbackSteps.map((s) => s.inverse.describe)).toEqual(['disable b', 'disable a']);
    expect(plan.summary).toContain('中断于 skill:whale:c');
    expect(plan.summary).toContain('启用失败');
  });

  it('done 步骤缺逆操作 → needs-manual-recovery（不让用户对着 id 猜）', () => {
    const rows = [row({ id: 1, status: 'done', inverseJson: null })];
    const plan = planRecovery('op-3', rows);
    expect(plan.choice).toBe('needs-manual-recovery');
    expect(plan.manualSteps[0]!.detail).toContain('需人工核对');
  });

  it('逆操作 JSON 损坏 → 归入人工，不抛错', () => {
    const rows = [row({ id: 1, status: 'done', inverseJson: '{ broken' })];
    const plan = planRecovery('op-4', rows);
    expect(plan.choice).toBe('needs-manual-recovery');
    expect(plan.rollbackSteps).toEqual([]);
  });

  it('describe 为空串的逆操作不算有效（归入人工）', () => {
    const rows = [row({ id: 1, status: 'done', inverseJson: '{"describe":""}' })];
    expect(planRecovery('op-5', rows).choice).toBe('needs-manual-recovery');
  });

  it('pending 且已有失败人工步骤 → needs-manual-recovery 优先于 resume', () => {
    const rows = [
      row({ id: 1, status: 'done', inverseJson: null }),
      row({ id: 2, status: 'pending' }),
    ];
    expect(planRecovery('op-6', rows).choice).toBe('needs-manual-recovery');
  });

  it('什么都没有 → needs-manual-recovery（不假装能恢复）', () => {
    const plan = planRecovery('op-7', [row({ id: 1, status: 'skipped' })]);
    expect(plan.choice).toBe('needs-manual-recovery');
  });
});
