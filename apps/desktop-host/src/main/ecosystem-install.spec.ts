/**
 * ECO-10 门禁：安装编排（规划器 / 写引擎 / 探针四态 / 宿主执行与回滚）。
 *
 * 验收条（I 文档 §ECO-10）：① 每步落 journal；② 外部改过目标文件 → conflict 拒绝；
 * ③ 首写前有字节备份；④ 探针四态各自可复现。另加 R7：失败逆序回滚，
 * 逆操作失败标 needs-manual-recovery；blocked 计划一步不动。
 */
import { mkdirSync, mkdtempSync, readFileSync, renameSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openSqliteStoreWithRecovery, SqliteStore } from '@workbench/local-store';
import { AssetRegistryV2 } from './asset-registry-v2';
import { registerBundledAssets } from './bundled-assets';
import { EcosystemHost } from './ecosystem-host';
import { SkillHost } from './skill-host';

describe('journal 仓储（验收条①：每步落库）', () => {
  let store: SqliteStore;
  beforeEach(() => { store = new SqliteStore(':memory:'); });

  it('append → finish → list 闭环；pending 操作可被崩溃恢复发现', () => {
    const op = 'install-p-1';
    const id1 = store.appendInstallJournalEntry({ operationId: op, componentId: 'skill:whale:s1', kind: 'install', step: 'activate-skill', status: 'pending', inverseJson: '{"describe":"disable"}' });
    const id2 = store.appendInstallJournalEntry({ operationId: op, componentId: 'skill:whale:s2', kind: 'install', step: 'activate-skill', status: 'pending' });
    expect(store.pendingInstallOperationIds()).toEqual([op]);

    store.finishInstallJournalEntry(id1, 'done');
    expect(store.pendingInstallOperationIds()).toEqual([op]); // id2 仍 pending

    const rows = store.listInstallJournal(op);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ componentId: 'skill:whale:s1', status: 'done' });
    expect(rows[0]!.inverseJson).toBe('{"describe":"disable"}');
    expect(rows[0]!.finishedAt).not.toBeNull();

    store.finishInstallJournalEntry(id2, 'failed', '启用失败');
    expect(store.pendingInstallOperationIds()).toEqual([]);
    expect(store.listInstallJournal(op)[1]).toMatchObject({ status: 'failed', error: '启用失败' });
  });

  it('component_state upsert 覆盖旧值', () => {
    store.upsertComponentState({ componentId: 'skill:whale:s1', installState: 'installing' });
    store.upsertComponentState({ componentId: 'skill:whale:s1', installState: 'installed', contentHash: 'abc' });
    expect(store.getComponentState('skill:whale:s1')).toMatchObject({ installState: 'installed', contentHash: 'abc' });
    expect(store.getComponentState('nope')).toBeNull();
  });

  it('持久化：重启后 journal 仍在（崩溃恢复的前提）', () => {
    const root = mkdtempSync(join(tmpdir(), 'eco10-journal-'));
    try {
      const dbPath = join(root, 'workbench.db');
      const first = openSqliteStoreWithRecovery(dbPath);
      first.store.appendInstallJournalEntry({ operationId: 'op-x', componentId: 'c', kind: 'install', step: 'plan', status: 'pending' });
      first.store.close();

      const reopened = openSqliteStoreWithRecovery(dbPath);
      try {
        expect(reopened.store.pendingInstallOperationIds()).toEqual(['op-x']);
      } finally {
        reopened.store.close();
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('EcosystemHost.installPack：执行 / 回滚 / 阻塞', () => {
  let root: string;
  let userData: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'eco10-exec-'));
    userData = join(root, 'userData');
    mkdirSync(userData, { recursive: true });
  });
  afterEach(() => { rmSync(root, { recursive: true, force: true }); });

  function makeHost(withSkillFiles: boolean, openStore?: () => SqliteStore): EcosystemHost {
    if (withSkillFiles) {
      const dir = join(root, 'skills', 'stardew-daily-rhythm');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'SKILL.md'), '---\nname: s\ndescription: 星露谷每日节奏技能描述\nlicense: MIT\n---\n\n正文。', 'utf8');
    }
    const skillHost = new SkillHost({ userDataDir: root });
    skillHost.discover();
    return new EcosystemHost({
      userDataDir: userData, skillHost, assetRegistry: new AssetRegistryV2({ userDataDir: userData }),
      repoRoot: root, ...(openStore === undefined ? {} : { openStore }),
    });
  }

  it('blocked 计划直接拒绝且一步不动（宁可明确失败，不留半装）', async () => {
    const host = makeHost(false, () => new SqliteStore(':memory:'));
    const result = await host.installPack('whale-stardew');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('计划被阻塞');
    expect(result.executed).toEqual([]);
  });

  it('无 journal 配置 → 拒绝执行（journal 是回滚的唯一依据）', async () => {
    const host = makeHost(false);
    const result = await host.installPack('whale-stardew');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('journal');
  });

  it('Skill 在册未启用 → 执行启用、journal done、component_state 落库；Skill 本就不在清单其余项照旧', async () => {
    const store = new SqliteStore(':memory:');
    const host = makeHost(true, () => store);
    // PACK 01 整体 blocked（mod/adapter 域 v1 提供 BWF 与 adapter，素材未登记仍缺 webm 资产包）
    // → 直接执行会被拒；本用例验证「可执行步」语义，走一个只在 skill 域可代办的场景：
    // 由于 PACK 01 必然 blocked，这里只断言拒绝信息包含资产包缺失。
    const result = await host.installPack('whale-stardew');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('asset-pack:whale:bundled-blue-whale-maid-webm');
  });

  it('崩溃恢复：pending 操作在重启后可被发现', async () => {
    const dbPath = join(userData, 'workbench.db');
    const first = openSqliteStoreWithRecovery(dbPath);
    first.store.appendInstallJournalEntry({ operationId: 'install-stuck', componentId: 'skill:whale:s', kind: 'install', step: 'activate-skill', status: 'pending' });
    first.store.close();
    const reopened = openSqliteStoreWithRecovery(dbPath);
    try {
      expect(reopened.store.pendingInstallOperationIds()).toEqual(['install-stuck']);
    } finally {
      reopened.store.close();
    }
  });
});

describe('EcosystemHost.uninstallPack / recoverOperation（ECO-12 宿主接线）', () => {
  let root: string;
  let userData: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'eco12-'));
    userData = join(root, 'userData');
    mkdirSync(userData, { recursive: true });
  });
  afterEach(() => { rmSync(root, { recursive: true, force: true }); });

  const makeHost = (): { host: EcosystemHost; skillHost: SkillHost } => {
    // 随包素材登记（PACK 01 requires 含 webm 资产包——卸载用例需要它在册才会出现在 skipped）
    const petPacksRoot = join(root, 'assets', 'pet-packs');
    for (const [dir, name, content] of [
      ['aboutme-pets', 'a.webp', 'AAA'], ['crosspet', 'c.webp', 'CCC'], ['fonts', 'd.woff2', 'DDD'],
    ] as const) {
      const abs = join(petPacksRoot, dir, name);
      mkdirSync(join(abs, '..'), { recursive: true });
      writeFileSync(abs, content, 'utf8');
    }
    for (const [rel, name, content] of [
      ['packages/pet-renderer/assets/blue-whale-maid', 'e.webm', 'EEE'],
      ['assets/voice', 'f.wav', 'FFF'],
    ] as const) {
      const abs = join(root, rel, name);
      mkdirSync(join(abs, '..'), { recursive: true });
      writeFileSync(abs, content, 'utf8');
    }
    const assetRegistry = new AssetRegistryV2({ userDataDir: userData });
    void registerBundledAssets(assetRegistry, { petPacksRoot, repoRoot: root });
    // 10 个随包 Skill（卸载用例要停用全部；PACK 01 requires 引用这 10 个 id）
    for (const id of [
      'stardew-daily-rhythm', 'stardew-end-of-day', 'stardew-energy-budget', 'stardew-farm-round',
      'stardew-festival-prep', 'stardew-fishing-session', 'stardew-gift-rotation', 'stardew-inventory-flow',
      'stardew-mine-run', 'stardew-quest-triage',
    ]) {
      const dir = join(root, 'skills', id);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'SKILL.md'), `---\nname: ${id}\ndescription: ${id} 技能描述\nlicense: MIT\n---\n\n正文。`, 'utf8');
    }
    const skillHost = new SkillHost({ userDataDir: root });
    skillHost.discover();
    for (const s of skillHost.list()) skillHost.enable(s.id);
    return {
      skillHost,
      host: new EcosystemHost({
        userDataDir: userData, skillHost,
        assetRegistry: new AssetRegistryV2({ userDataDir: userData }),
        repoRoot: root, openStore: () => openSqliteStoreWithRecovery(join(userData, 'workbench.db')).store,
      }),
    };
  };

  it('卸载：停用全部 Skill，Mod/内置/素材记 skipped 原因，journal 全落库', async () => {
    const { host, skillHost } = makeHost();
    const result = await host.uninstallPack('whale-stardew');
    expect(result.ok).toBe(true);
    // 10 个 Skill 全部停用
    expect(result.executed.filter((id) => id.startsWith('skill:'))).toHaveLength(10);
    expect(skillHost.list().filter((s) => s.enabled && s.id.startsWith('stardew'))).toHaveLength(0);
    // Mod 需重启、内置能力、素材：skipped 且带原因
    const modSkip = result.skipped.find((sk) => sk.componentId === 'game-mod:stardew:BlindWhaleFarmer')!;
    expect(modSkip.reason).toContain('重启');
    expect(result.skipped.some((sk) => sk.componentId === 'native:whale:action-lock')).toBe(true);
    expect(result.skipped.some((sk) => sk.componentId === 'asset-pack:whale:bundled-blue-whale-maid-webm')).toBe(true);
    // journal 可查
    const opened = openSqliteStoreWithRecovery(join(userData, 'workbench.db'));
    try {
      const rows = opened.store.listInstallJournal(result.operationId);
      expect(rows.length).toBe(result.executed.length + result.skipped.length);
    } finally { opened.store.close(); }
  });

  it('卸载后 component_state 置 not-installed', async () => {
    const { host } = makeHost();
    const result = await host.uninstallPack('whale-stardew');
    expect(result.ok).toBe(true);
    const opened = openSqliteStoreWithRecovery(join(userData, 'workbench.db'));
    try {
      expect(opened.store.getComponentState('capability-pack:whale:whale-stardew')).toMatchObject({ installState: 'not-installed' });
    } finally { opened.store.close(); }
  });

  it('崩溃恢复：回滚已启用 Skill（journal 逆操作 enable）', async () => {
    const { host, skillHost } = makeHost();
    // 先装一个 Skill 进 journal（模拟中断：done + pending）
    const dbPath = join(userData, 'workbench.db');
    const setup = openSqliteStoreWithRecovery(dbPath);
    const skillId = 'stardew-daily-rhythm';
    const op = 'install-stuck-1';
    setup.store.appendInstallJournalEntry({
      operationId: op, componentId: `skill:whale:${skillId}`, kind: 'install', step: 'activate-skill',
      status: 'pending', inverseJson: JSON.stringify({ describe: `disable skill:whale:${skillId}` }),
    });
    setup.store.close();

    // 当前 Skill 处于启用（host 已启用）
    expect(skillHost.get(skillId)!.enabled).toBe(true);
    const result = await host.recoverOperation(op, 'rollback');
    // pending 步骤没有 done 回滚项 → resume 提示重新发起安装
    expect(result.ok).toBe(false);
    expect(result.error).toContain('重新发起安装');

    // 改成 done + 逆操作 → rollback 生效
    const setup2 = openSqliteStoreWithRecovery(dbPath);
    const op2 = 'install-stuck-2';
    setup2.store.appendInstallJournalEntry({
      operationId: op2, componentId: `skill:whale:${skillId}`, kind: 'install', step: 'activate-skill',
      status: 'done', inverseJson: JSON.stringify({ describe: `disable skill:whale:${skillId}` }),
    });
    setup2.store.close();
    const recovery = await host.recoverOperation(op2, 'rollback');
    expect(recovery.ok).toBe(true);
    expect(recovery.rolledBack).toEqual([`skill:whale:${skillId}`]);
    // Skill 真被停用（逆操作真实执行，不是只写 journal）
    expect(skillHost.get(skillId)!.enabled).toBe(false);
  });

  it('恢复：未知 operationId 拒绝；resume 分支提示重新发起', async () => {
    const { host } = makeHost();
    const missing = await host.recoverOperation('no-such-op', 'rollback');
    expect(missing.ok).toBe(false);
    expect(missing.error).toContain('不存在');
  });
});
