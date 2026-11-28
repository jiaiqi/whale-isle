/**
 * ECO-10 门禁：安装编排纯函数层（规划器 / 写引擎 / 探针四态）。
 *
 * 放在 catalog 包内（src 直跑）而非 desktop-host——后者经 dist 运行，
 * v8 覆盖率计不到本文件源码，会把 54 个分支全算成未覆盖拖垮全仓 90% 门槛。
 * 宿主执行层（journal / 回滚 / 崩溃恢复）在 `apps/desktop-host/.../ecosystem-install.spec.ts`。
 */
import { describe, expect, it } from 'vitest';
import { planPackInstall, probeHealth, stagedWrite, type WriteFsLike } from './install-planner';

describe('planPackInstall：规划器', () => {
  const baseRequired = [
    { componentId: 'native:whale:a', displayName: 'A', present: true, meetsVerification: true },
    { componentId: 'skill:whale:s1', displayName: 'S1', present: true, meetsVerification: true },
    { componentId: 'skill:whale:s2', displayName: 'S2', present: true, meetsVerification: true },
    { componentId: 'game-mod:stardew:BWF', displayName: 'BWF', present: false, meetsVerification: false, hint: '需 SMAPI 真机' },
  ];
  const actions = {
    isSkill: (id: string) => id.startsWith('skill:'),
    isAsset: (id: string) => id.startsWith('asset-pack:'),
    skillEnabled: (id: string) => id.endsWith('s1'),
  };

  it('在册未启用的 Skill → activate-skill（先于 already-satisfied 判定）', () => {
    const plan = planPackInstall('p', { status: 'incomplete', required: baseRequired }, actions);
    const kinds = Object.fromEntries(plan.steps.map((s) => [s.componentId, s.kind]));
    expect(kinds['native:whale:a']).toBe('already-satisfied');
    expect(kinds['skill:whale:s1']).toBe('already-satisfied');
    expect(kinds['skill:whale:s2']).toBe('activate-skill');
    expect(kinds['game-mod:stardew:BWF']).toBe('manual');
    expect(plan.steps.find((s) => s.componentId === 'skill:whale:s2')!.executable).toBe(true);
    expect(plan.steps.find((s) => s.componentId === 'skill:whale:s2')!.inverse).toEqual({ describe: 'disable skill:whale:s2' });
  });

  it('manual 缺失是 blocker；blocked 时计划一步不动', () => {
    const plan = planPackInstall('p', { status: 'incomplete', required: baseRequired }, actions);
    expect(plan.status).toBe('blocked');
    expect(plan.blockers).toEqual([{ componentId: 'game-mod:stardew:BWF', detail: '需 SMAPI 真机' }]);
    for (const step of plan.steps) {
      if (step.kind === 'manual' || step.kind === 'already-satisfied') expect(step.executable).toBe(false);
    }
  });

  it('asset 缺失走 manual：有 hint 透传，无 hint 给兜底说明（不渲染空文案）', () => {
    const withHint = planPackInstall('p', {
      status: 'incomplete',
      required: [{ componentId: 'asset-pack:whale:x', displayName: 'X', present: false, meetsVerification: false, hint: '先跑 sync' }],
    }, actions);
    expect(withHint.steps[0]!.kind).toBe('manual');
    expect(withHint.steps[0]!.detail).toBe('先跑 sync');

    const noHint = planPackInstall('p', {
      status: 'incomplete',
      required: [{ componentId: 'asset-pack:whale:x', displayName: 'X', present: false, meetsVerification: false }],
    }, actions);
    expect(noHint.steps[0]!.detail).toContain('登记在启动时执行');
  });

  it('在册但验证等级不足且非 Skill → manual（目录层不改验证等级，只升不降由证据工单驱动）', () => {
    const plan = planPackInstall('p', {
      status: 'incomplete',
      required: [{ componentId: 'native:whale:x', displayName: 'X', present: true, meetsVerification: false }],
    }, actions);
    expect(plan.steps[0]!.kind).toBe('manual');
    expect(plan.steps[0]!.detail).toContain('验证等级不足');
    expect(plan.status).toBe('blocked');
  });

  it('在册但等级不足的 Skill：先激活（补救动作）仍记 blocker——激活不改变等级', () => {
    const plan = planPackInstall('p', {
      status: 'incomplete',
      required: [{ componentId: 'skill:whale:s3', displayName: 'S3', present: true, meetsVerification: false }],
    }, actions);
    const step = plan.steps[0]!;
    expect(step.kind).toBe('activate-skill');
    expect(step.executable).toBe(true);
    expect(plan.status).toBe('blocked');
    expect(plan.blockers).toEqual([{ componentId: 'skill:whale:s3', detail: '验证等级不足（激活不改变等级，需证据工单升级）' }]);
  });

  it('在册且等级达标且已启用的 Skill → already-satisfied（不重复激活）', () => {
    const plan = planPackInstall('p', {
      status: 'ready',
      required: [{ componentId: 'skill:whale:s1', displayName: 'S1', present: true, meetsVerification: true }],
    }, actions);
    expect(plan.steps[0]!.kind).toBe('already-satisfied');
    expect(plan.status).toBe('ready');
  });

  it('全部达标 → ready 零 blocker；已启用 Skill → already-satisfied，未启用的仍需 activate', () => {
    const plan = planPackInstall('p', {
      status: 'ready',
      required: baseRequired.filter((r) => r.componentId !== 'game-mod:stardew:BWF'),
    }, actions);
    expect(plan.status).toBe('ready');
    expect(plan.blockers).toEqual([]);
    const kinds = Object.fromEntries(plan.steps.map((s) => [s.componentId, s.kind]));
    expect(kinds['native:whale:a']).toBe('already-satisfied');
    expect(kinds['skill:whale:s1']).toBe('already-satisfied');
    // 未启用的 Skill 即便在册达标也仍需激活——ready 是「依赖齐备」，不是「都已生效」
    expect(kinds['skill:whale:s2']).toBe('activate-skill');
    expect(plan.steps.every((s) => s.kind === 'already-satisfied' || s.executable)).toBe(true);
  });
});

describe('stagedWrite：写引擎（R4）', () => {
  function makeFakeFs(initial: Record<string, string> = {}): WriteFsLike & { files: Map<string, Buffer> } {
    const files = new Map(Object.entries(initial).map(([k, v]) => [k, Buffer.from(v, 'utf8')]));
    return {
      files,
      existsSync: (p) => files.has(p),
      readFileSync: (p) => {
        const buf = files.get(p);
        if (buf === undefined) throw new Error(`ENOENT ${p}`);
        return buf;
      },
      writeFileSync: (p, data, options) => {
        if (options?.flag === 'wx' && files.has(p)) throw new Error('EEXIST');
        files.set(p, Buffer.from(data));
      },
      renameSync: (from, to) => {
        const buf = files.get(from);
        if (buf === undefined) throw new Error(`ENOENT ${from}`);
        files.delete(from);
        files.set(to, buf);
      },
      copyFileSync: (from, to) => {
        const buf = files.get(from);
        if (buf === undefined) throw new Error(`ENOENT ${from}`);
        files.set(to, buf);
      },
    };
  }

  const TARGET = '/data/config.json';
  const CONTENT = Buffer.from('new-content', 'utf8');

  it('首次创建：stage → 回读 → rename 落位，无备份', () => {
    const fs = makeFakeFs();
    const result = stagedWrite(fs, { targetPath: TARGET, content: CONTENT });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.backupPath).toBeNull();
      expect(fs.files.get(TARGET)!.toString()).toBe('new-content');
      expect(fs.files.has(result.stagedPath)).toBe(false);
    }
  });

  it('验收条②：目标被外部改过（hash 不符）→ conflict 拒绝，目标不被触碰', () => {
    const fs = makeFakeFs({ [TARGET]: 'externally-modified' });
    const result = stagedWrite(fs, { targetPath: TARGET, content: CONTENT, expectedCurrentSha256: 'deadbeef' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('conflict');
      expect(result.detail).toContain('已被外部修改');
    }
    expect(fs.files.get(TARGET)!.toString()).toBe('externally-modified');
  });

  it('验收条③：覆盖已有目标时先写字节备份（备份内容 = 旧内容）', () => {
    const fs = makeFakeFs({ [TARGET]: 'old-bytes' });
    const result = stagedWrite(fs, { targetPath: TARGET, content: CONTENT });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.backupPath).not.toBeNull();
      expect(fs.files.get(result.backupPath!)!.toString()).toBe('old-bytes');
      expect(fs.files.get(TARGET)!.toString()).toBe('new-content');
    }
  });

  it('expectedCurrentSha256 与当前内容相符 → 正常落位（冲突校验只在 hash 不符时拒绝）', () => {
    const probe = makeFakeFs({ [`${TARGET}.probe`]: 'current-bytes' });
    const shaResult = stagedWrite(probe, { targetPath: `${TARGET}.probe2`, content: Buffer.from('current-bytes', 'utf8') });
    expect(shaResult.ok).toBe(true);
    const sha = shaResult.ok ? shaResult.sha256 : '';
    const fs = makeFakeFs({ [TARGET]: 'current-bytes' });
    const result = stagedWrite(fs, { targetPath: TARGET, content: CONTENT, expectedCurrentSha256: sha });
    expect(result.ok).toBe(true);
    if (result.ok) expect(fs.files.get(TARGET)!.toString()).toBe('new-content');
  });

  it('stage 回读不一致 → io-error 且不落位（不信任 write 返回值）', () => {
    const base = makeFakeFs();
    const fs: WriteFsLike = {
      ...base,
      readFileSync: (p) => (p.includes('.whale-stage-') ? Buffer.from('corrupted') : base.readFileSync(p)),
    };
    const result = stagedWrite(fs, { targetPath: TARGET, content: CONTENT });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('io-error');
      expect(result.detail).toContain('回读 hash 不一致');
    }
    expect(base.files.has(TARGET)).toBe(false);
  });

  it('stage 同名残留（wx EEXIST）→ io-error 不覆盖', () => {
    const fs = makeFakeFs();
    fs.files.set(`${TARGET}.whale-stage-0`, Buffer.from('stale'));
    const result = stagedWrite(fs, { targetPath: TARGET, content: CONTENT, now: () => 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('io-error');
    expect(fs.files.has(TARGET)).toBe(false);
  });

  it('写盘异常 → io-error 带原因', () => {
    const fs = makeFakeFs();
    const broken: WriteFsLike = { ...fs, renameSync: () => { throw new Error('EBUSY'); } };
    const result = stagedWrite(broken, { targetPath: TARGET, content: CONTENT });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.detail).toBe('EBUSY');
  });
});

describe('probeHealth：探针四态（验收条④）', () => {
  const now = 1_000_000;

  it('absent：声明会运行但没有进程/端点/文件', () => {
    const probe = probeHealth({ present: false, ready: false, lastHeartbeatAt: null, now, staleThresholdMs: 30_000 });
    expect(probe.state).toBe('absent');
    expect(probe.detail).toContain('没有进程');
  });

  it('loading：有但无心跳 / 心跳新鲜但未就绪', () => {
    expect(probeHealth({ present: true, ready: false, lastHeartbeatAt: null, now, staleThresholdMs: 30_000 }).state).toBe('loading');
    expect(probeHealth({ present: true, ready: false, lastHeartbeatAt: now - 1000, now, staleThresholdMs: 30_000 }).state).toBe('loading');
  });

  it('stale：心跳超过阈值', () => {
    const probe = probeHealth({ present: true, ready: false, lastHeartbeatAt: now - 31_000, now, staleThresholdMs: 30_000 });
    expect(probe.state).toBe('stale');
    expect(probe.detail).toContain('31');
  });

  it('armed：有、心跳新鲜、就绪；无心跳但就绪标记为真 → armed', () => {
    expect(probeHealth({ present: true, ready: true, lastHeartbeatAt: now - 1000, now, staleThresholdMs: 30_000 }).state).toBe('armed');
    expect(probeHealth({ present: true, ready: true, lastHeartbeatAt: null, now, staleThresholdMs: 30_000 }).state).toBe('armed');
  });
});
