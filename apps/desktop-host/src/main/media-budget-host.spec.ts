/**
 * V2-P2-11P 单测：批量生成预算闸门 + 生产计划。
 *
 * 覆盖的不变量：
 *   - **十类阻断各自独立触发**（缺预算 / 条款未核对 / 额度未观察 / 额度未确认 /
 *     认证未就绪 / 额度用尽 / 缺成本预估 / 成本超额 / 件数超额 / 批次为空）；
 *   - **任一阻断成立即不放行**，且 blockers 与 reasons 一一对应、顺序稳定；
 *   - **闸门不过就不产生产计划**（这是闸门唯一的强制点）；
 *   - **契约层兜底**：gate.allowed=false 的计划被 MediaBatchPlanSchema 直接拒绝；
 *   - **不预填任何额度数字**：判定只读台账里人工录入的值，缺失即阻断；
 *   - 批次目录与件数据**真实清单**核对，且小星条目**全部禁镜像**。
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  ipcMain: { handle: vi.fn() },
  dialog: { showOpenDialog: vi.fn() },
}));

import { ipcMain } from 'electron';
import {
  MediaBatchPlanSchema,
  type MediaPlatformLedgerEntry,
  type MediaPlatformQuotaSnapshot,
} from '@workbench/shared-protocol';
import {
  evaluateBudgetGate,
  isQuotaExhausted,
  listBatches,
  matchActionByFileName,
  planBatch,
  readActionList,
  registerMediaBudgetIpc,
  sanitizeFileNamePart,
  suggestFileName,
} from './media-budget-host';
import type { XiaoxingActionList } from './xiaoxing-prompt-export';

const REAL_LIST_PATH = join(__dirname, '..', '..', '..', '..', 'packages/pet-renderer/assets/gemini-astral/action-list-v2.json');
const REAL_PROVENANCE_PATH = join(__dirname, '..', '..', '..', '..', 'packages/pet-renderer/assets/gemini-astral/asset-provenance.json');
const REAL_ASSETS_ROOT = join(__dirname, '..', '..', '..', '..', 'packages/pet-renderer/assets');

let dir = '';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'whale-budget-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.clearAllMocks();
});

function quota(overrides: Partial<MediaPlatformQuotaSnapshot> = {}): MediaPlatformQuotaSnapshot {
  return {
    source: 'manual_observation',
    observedAt: 1,
    planName: 'free',
    authState: 'authenticated',
    windows: [
      {
        windowKind: 'daily',
        label: '每日',
        status: 'ok',
        usedPercent: null,
        remainingPercent: null,
        usedTokens: null,
        remainingTokens: null,
        usedRequests: 10,
        remainingRequests: 90,
        resetsAt: null,
      },
    ],
    balance: null,
    summary: '人工观察',
    note: '',
    confirmed: true,
    ...overrides,
  };
}

function entry(overrides: Partial<MediaPlatformLedgerEntry> = {}): MediaPlatformLedgerEntry {
  return {
    platformId: 'doubao',
    platformName: '豆包',
    authorization: {
      allowCommercial: false,
      allowLivestream: false,
      allowRedistribution: false,
      aiLabelRequired: false,
      termsNote: '',
      status: 'reviewed',
      reviewedAt: 1,
    },
    quota: quota(),
    usage: { spentUsd: 0, spentJobs: 0, lastPlanId: null, updatedAt: null },
    updatedAt: 1,
    ...overrides,
  };
}

/** 假编译器（单测不依赖真素材）：形状与 11N 的提示词包一致 */
const fakeCompile = (actionId: string) => ({
  prompt: '主提示词:' + actionId,
  negativePrompt: '负面词:' + actionId,
  references: [{ id: 'anchor', usage: '身份锚', sha256: 'abc123', fileUrl: 'file:///tmp/anchor.png' }],
  spec: { fps: 24, durationMs: 10042 },
});

function request(overrides: Record<string, unknown> = {}) {
  return {
    platformId: 'doubao',
    batchIds: ['B0-管线验证'],
    estimatedCostPerJobUsd: 0.5,
    budget: { maxCostUsd: 10, spentUsd: 2, maxJobs: 20, spentJobs: 5, maxConcurrent: 3 },
    ledgerEntry: entry(),
    ...overrides,
  } as never;
}

describe('V2-P2-11P 批量生成预算闸门', () => {
  it('缺预算闸门即阻断（不得默认无限额度）', () => {
    const decision = evaluateBudgetGate({ request: request({ budget: undefined }), plannedJobs: 5 });
    expect(decision.allowed).toBe(false);
    expect(decision.blockers).toContain('budget_not_configured');
    expect(decision.remainingCostUsd).toBeNull();
    expect(decision.remainingJobs).toBeNull();
  });

  it('平台条款未核对即阻断（pending 不得当作已授权）', () => {
    const pending = entry();
    pending.authorization = { ...pending.authorization, status: 'pending', reviewedAt: null };
    const decision = evaluateBudgetGate({ request: request({ ledgerEntry: pending }), plannedJobs: 5 });
    expect(decision.allowed).toBe(false);
    expect(decision.blockers).toContain('authorization_not_reviewed');
  });

  it('额度从未观察过即阻断（额度只能人工录入）', () => {
    const decision = evaluateBudgetGate({ request: request({ ledgerEntry: entry({ quota: null }) }), plannedJobs: 5 });
    expect(decision.allowed).toBe(false);
    expect(decision.blockers).toContain('quota_not_observed');
  });

  it('额度快照未经人工确认即阻断（confirmed=false 不可作决策依据）', () => {
    const decision = evaluateBudgetGate({
      request: request({ ledgerEntry: entry({ quota: quota({ confirmed: false }) }) }),
      plannedJobs: 5,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.blockers).toContain('quota_not_confirmed');
  });

  it('账号认证状态未就绪即阻断（unknown / missing_key / auth_failed）', () => {
    for (const authState of ['unknown', 'missing_key', 'auth_failed'] as const) {
      const decision = evaluateBudgetGate({
        request: request({ ledgerEntry: entry({ quota: quota({ authState }) }) }),
        plannedJobs: 5,
      });
      expect(decision.allowed).toBe(false);
      expect(decision.blockers).toContain('auth_state_not_ready');
    }
    const ok = evaluateBudgetGate({
      request: request({ ledgerEntry: entry({ quota: quota({ authState: 'no_auth_required' }) }) }),
      plannedJobs: 5,
    });
    expect(ok.blockers).not.toContain('auth_state_not_ready');
  });

  it('额度窗口全部用尽即阻断；一个都没录则不判用尽', () => {
    const exhausted = quota({
      windows: [
        {
          windowKind: 'daily',
          label: '每日',
          status: 'exhausted',
          usedPercent: null,
          remainingPercent: null,
          usedTokens: null,
          remainingTokens: null,
          usedRequests: 100,
          remainingRequests: 0,
          resetsAt: null,
        },
      ],
    });
    expect(isQuotaExhausted(exhausted)).toBe(true);
    expect(isQuotaExhausted(quota({ windows: [] }))).toBe(false);
    const decision = evaluateBudgetGate({ request: request({ ledgerEntry: entry({ quota: exhausted }) }), plannedJobs: 5 });
    expect(decision.blockers).toContain('quota_exhausted');
  });

  it('缺单件成本预估即阻断（填 0 表示免费，与未填区分）', () => {
    const missing = evaluateBudgetGate({ request: request({ estimatedCostPerJobUsd: null }), plannedJobs: 5 });
    expect(missing.allowed).toBe(false);
    expect(missing.blockers).toContain('cost_estimate_missing');
    const free = evaluateBudgetGate({ request: request({ estimatedCostPerJobUsd: 0 }), plannedJobs: 5 });
    expect(free.blockers).not.toContain('cost_estimate_missing');
    expect(free.plannedCostUsd).toBe(0);
  });

  it('预估总成本超出剩余预算即阻断；剩余 = maxCostUsd - spentUsd', () => {
    const decision = evaluateBudgetGate({
      request: request({ estimatedCostPerJobUsd: 5, budget: { maxCostUsd: 10, spentUsd: 9, maxJobs: 20, spentJobs: 0, maxConcurrent: 2 } }),
      plannedJobs: 5,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.blockers).toContain('cost_exceeds_remaining');
    expect(decision.remainingCostUsd).toBe(1);
  });

  it('任务数超出剩余件数即阻断；剩余 = maxJobs - spentJobs', () => {
    const decision = evaluateBudgetGate({
      request: request({ budget: { maxCostUsd: 100, spentUsd: 0, maxJobs: 10, spentJobs: 8, maxConcurrent: 2 } }),
      plannedJobs: 5,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.blockers).toContain('job_count_exceeds_remaining');
    expect(decision.remainingJobs).toBe(2);
  });

  it('批次为空即阻断', () => {
    const decision = evaluateBudgetGate({ request: request(), plannedJobs: 0 });
    expect(decision.allowed).toBe(false);
    expect(decision.blockers).toContain('batch_empty');
  });

  it('十项条件全满足才放行：剩余预算 / 剩余件数 / 建议批大小如实给出', () => {
    const decision = evaluateBudgetGate({ request: request(), plannedJobs: 5 });
    expect(decision.allowed).toBe(true);
    expect(decision.blockers).toHaveLength(0);
    expect(decision.reasons).toHaveLength(0);
    expect(decision.remainingCostUsd).toBe(8);
    expect(decision.remainingJobs).toBe(15);
    expect(decision.plannedCostUsd).toBe(2.5);
    expect(decision.suggestedBatchSize).toBe(3);
  });

  it('建议批大小不超过 maxConcurrent', () => {
    const decision = evaluateBudgetGate({
      request: request({ budget: { maxCostUsd: 100, spentUsd: 0, maxJobs: 100, spentJobs: 0, maxConcurrent: 2 } }),
      plannedJobs: 5,
    });
    expect(decision.suggestedBatchSize).toBe(2);
  });

  it('阻断原因与说明一一对应、顺序稳定', () => {
    const decision = evaluateBudgetGate({
      request: request({ budget: undefined, estimatedCostPerJobUsd: null, ledgerEntry: entry({ quota: null }) }),
      plannedJobs: 0,
    });
    expect(decision.blockers).toEqual([
      'batch_empty',
      'budget_not_configured',
      'quota_not_observed',
      'cost_estimate_missing',
    ]);
    expect(decision.reasons).toHaveLength(decision.blockers.length);
    expect(decision.reasons[0]).toContain('批次为空');
  });
});

describe('V2-P2-11P 生产计划', () => {
  const list = (): XiaoxingActionList => readActionList(REAL_LIST_PATH);

  it('批次目录与真实清单核对：5 个批次、合计 114 件', () => {
    const batches = listBatches(list());
    expect(batches.length).toBe(5);
    expect(batches.reduce((sum, batch) => sum + batch.itemCount, 0)).toBe(114);
    expect(batches[0]?.batchId).toBe('B0-管线验证');
  });

  it('闸门不过就不产生产计划', () => {
    const result = planBatch({
      actionList: list(),
      request: request({ estimatedCostPerJobUsd: null }),
      now: 1,
      planId: 'plan-test',
      compile: fakeCompile,
    });
    expect(result.decision.allowed).toBe(false);
    expect(result.plan).toBeNull();
  });

  it('闸门通过才产生产计划：件数 / 成本 / 禁镜像如实带上', () => {
    const result = planBatch({
      actionList: list(),
      request: request({ batchIds: ['B0-管线验证'], estimatedCostPerJobUsd: 0.5 }),
      now: 1,
      planId: 'plan-test',
      compile: fakeCompile,
    });
    expect(result.decision.allowed).toBe(true);
    expect(result.plan).not.toBeNull();
    const plan = result.plan;
    expect(plan?.totalJobs).toBe(5);
    expect(plan?.totalEstimatedCostUsd).toBe(2.5);
    expect(plan?.items.every((item) => item.mirrorAllowed === false)).toBe(true);
    expect(plan?.gate.allowed).toBe(true);
    expect(plan?.items[0]?.durationMs).toBe(10042);
  });

  it('每条都带编译好的提示词 / 负面词 / 参考图 / 规格（作业单可直接拿去生成）', () => {
    const result = planBatch({
      actionList: list(),
      request: request({ batchIds: ['B0-管线验证'], estimatedCostPerJobUsd: 0.5 }),
      now: 1,
      planId: 'plan-test',
      compile: fakeCompile,
    });
    const plan = result.plan;
    expect(plan).not.toBeNull();
    const first = plan?.items[0];
    expect(first?.prompt).toContain('主提示词:');
    expect(first?.negativePrompt).toContain('负面词:');
    expect(first?.references.length).toBe(1);
    expect(first?.references[0]?.fileUrl.startsWith('file://')).toBe(true);
    expect(first?.spec.fps).toBe(24);
  });

  it('提示词编译失败 → 整批不产计划（不产半成品作业单）', () => {
    expect(() => planBatch({
      actionList: list(),
      request: request({ batchIds: ['B0-管线验证'] }),
      now: 1,
      planId: 'plan-test',
      compile: () => null,
    })).toThrow(/提示词编译失败/);
  });

  it('契约层兜底：gate.allowed=false 的计划被直接拒绝', () => {
    const result = planBatch({
      actionList: list(),
      request: request(),
      now: 1,
      planId: 'plan-test',
      compile: fakeCompile,
    });
    const plan = result.plan;
    expect(plan).not.toBeNull();
    const tampered = { ...plan, gate: { ...plan!.gate, allowed: false } };
    expect(MediaBatchPlanSchema.safeParse(tampered).success).toBe(false);
  });
});

describe('V2-P2-11P IPC 装配', () => {
  it('注册 pet:batch-plan 通道', () => {
    registerMediaBudgetIpc({
      actionListPath: REAL_LIST_PATH,
      provenancePath: REAL_PROVENANCE_PATH,
      petAssetsRoot: REAL_ASSETS_ROOT,
    });
    expect(ipcMain.handle).toHaveBeenCalledWith('pet:batch-plan', expect.any(Function));
  });

  it('请求不合法时如实报错（不静默放行）', () => {
    registerMediaBudgetIpc({
      actionListPath: REAL_LIST_PATH,
      provenancePath: REAL_PROVENANCE_PATH,
      petAssetsRoot: REAL_ASSETS_ROOT,
    });
    const handler = vi.mocked(ipcMain.handle).mock.calls[0]?.[1] as (e: unknown, input: unknown) => { ok: boolean; error?: string };
    const result = handler({}, { platformId: '' });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('批量生成预检请求不合法');
  });

  it('批次目录为空选择时只回目录，不判定闸门、不产计划', () => {
    registerMediaBudgetIpc({
      actionListPath: REAL_LIST_PATH,
      provenancePath: REAL_PROVENANCE_PATH,
      petAssetsRoot: REAL_ASSETS_ROOT,
    });
    const handler = vi.mocked(ipcMain.handle).mock.calls[0]?.[1] as (e: unknown, input: unknown) => { ok: boolean; batches?: Array<{ batchId: string }>; plan?: unknown; decision?: unknown };
    const result = handler({}, { platformId: 'doubao', batchIds: [], ledgerEntry: entry() });
    expect(result.ok).toBe(true);
    expect(result.batches?.length).toBe(5);
    expect(result.plan).toBeNull();
    expect(result.decision).toBeUndefined();
  });

  it('清单缺失时如实报错（不静默给空清单）', () => {
    registerMediaBudgetIpc({
      actionListPath: join(dir, 'missing.json'),
      provenancePath: REAL_PROVENANCE_PATH,
      petAssetsRoot: REAL_ASSETS_ROOT,
    });
    const handler = vi.mocked(ipcMain.handle).mock.calls[0]?.[1] as (e: unknown, input: unknown) => { ok: boolean; error?: string };
    const result = handler({}, { platformId: 'doubao', batchIds: ['B0-管线验证'], ledgerEntry: entry() });
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it('清单损坏时如实报错', () => {
    const broken = join(dir, 'broken.json');
    writeFileSync(broken, '{ not json', 'utf8');
    registerMediaBudgetIpc({ actionListPath: broken, provenancePath: REAL_PROVENANCE_PATH, petAssetsRoot: REAL_ASSETS_ROOT });
    const handler = vi.mocked(ipcMain.handle).mock.calls[0]?.[1] as (e: unknown, input: unknown) => { ok: boolean; error?: string };
    const result = handler({}, { platformId: 'doubao', batchIds: ['B0-管线验证'], ledgerEntry: entry() });
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });
});

describe('V2-P2-11R 按文件名反查动作', () => {
  it('建议文件名 = 3 位序号 + 规范化显示名（不含扩展名，Owner 保留原扩展名）', () => {
    expect(suggestFileName(2, '螃蟹式横挪', '')).toBe('002-螃蟹式横挪');
    expect(suggestFileName(114, '星辰吐泡泡特效', '.mp4')).toBe('114-星辰吐泡泡特效.mp4');
  });

  it('文件名非法字符被替换、首尾空白与开头的点被去掉', () => {
    expect(sanitizeFileNamePart('a/b\\c:d*e?f"g<h>i|j')).toBe('a-b-c-d-e-f-g-h-i-j');
    expect(sanitizeFileNamePart('  前后空白  ')).toBe('前后空白');
    expect(sanitizeFileNamePart('...开头有点')).toBe('开头有点');
  });

  it('按约定文件名能反查到动作', () => {
    const list = readActionList(REAL_LIST_PATH);
    const hit = matchActionByFileName(list, '/tmp/out/002-螃蟹式横挪.mp4');
    expect(hit?.actionId).toBe('螃蟹走路');
    expect(hit?.displayName).toBe('螃蟹式横挪');
    expect(hit?.index).toBe(2);
  });

  it('容忍平台自己加的后缀，但序号必须与显示名严格对应（同名不同序号不误配）', () => {
    const list = readActionList(REAL_LIST_PATH);
    expect(matchActionByFileName(list, '/tmp/out/002-螃蟹式横挪_1.mp4')?.actionId).toBe('螃蟹走路');
    expect(matchActionByFileName(list, '/tmp/out/112-螃蟹式横挪.mp4')).toBeNull();
  });

  it('匹配不上就返回 null（**绝不猜**）', () => {
    const list = readActionList(REAL_LIST_PATH);
    expect(matchActionByFileName(list, '/tmp/out/doubao_20240101.mp4')).toBeNull();
    expect(matchActionByFileName(list, '/tmp/out/999-不存在.mp4')).toBeNull();
    expect(matchActionByFileName(list, '')).toBeNull();
  });

  it('作业单每条都带建议文件名', () => {
    const result = planBatch({
      actionList: readActionList(REAL_LIST_PATH),
      request: request({ batchIds: ['B0-管线验证'], estimatedCostPerJobUsd: 0.5 }),
      now: 1,
      planId: 'plan-test',
      compile: fakeCompile,
    });
    const names = result.plan?.items.map((item) => item.suggestedFileName) ?? [];
    expect(names).toHaveLength(5);
    // 闭环断言：作业单给出的建议文件名**一定能反查回同一个动作**
    const list = readActionList(REAL_LIST_PATH);
    for (const name of names) {
      const hit = matchActionByFileName(list, '/tmp/out/' + name + '.mp4');
      expect(hit).not.toBeNull();
    }
    expect(matchActionByFileName(list, '/tmp/out/002-螃蟹式横挪.mp4')?.actionId).toBe('螃蟹走路');
  });

  it('IPC pet:match-action：命中返回动作，未命中返回空串，缺路径如实报错', () => {
    registerMediaBudgetIpc({
      actionListPath: REAL_LIST_PATH,
      provenancePath: REAL_PROVENANCE_PATH,
      petAssetsRoot: REAL_ASSETS_ROOT,
    });
    const handler = vi.mocked(ipcMain.handle).mock.calls[1]?.[1] as (e: unknown, input: unknown) => { ok: boolean; actionId?: string; error?: string };
    const hit = handler({}, { filePath: '/tmp/out/002-螃蟹式横挪.mp4' });
    expect(hit.ok).toBe(true);
    expect(hit.actionId).toBe('螃蟹走路');
    const miss = handler({}, { filePath: '/tmp/out/random.mp4' });
    expect(miss.ok).toBe(true);
    expect(miss.actionId).toBe('');
    const empty = handler({}, '');
    expect(empty.ok).toBe(false);
    expect(empty.error).toBeTruthy();
  });
});
