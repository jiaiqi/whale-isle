/**
 * V2-P2-11M 平台台账模型单测——纯函数层（决策与 UI 分离，便于确定性验证）。
 *
 * ★ 重点验证的不是「能算出来」，而是**诚实口径不被破坏**：
 *   1. 新建条目时授权三开关全 false、状态 pending、额度为空；
 *   2. 种子台账**不预填任何额度数字**（不得硬编码历史额度）；
 *   3. pending 状态下摘要必须说「未核对」，不得说成「允许」；
 *   4. 额度窗口状态推导：没填=未知，剩余为 0=用尽。
 */
import { describe, expect, it } from 'vitest';
import {
  LEDGER_WINDOW_KINDS,
  PLATFORM_SEEDS,
  applyUsageFromPlan,
  buildQuotaWindow,
  deriveWindowStatus,
  seedPlatformEntry,
  seedPlatformLedger,
  summarizeAuthorization,
} from './platform-ledger-model';

describe('V2-P2-11M 平台台账：窗口状态推导', () => {
  it('没填剩余 = 未知；剩余为 0 = 用尽；剩余 > 0 = 正常', () => {
    expect(deriveWindowStatus(null, null)).toBe('unknown');
    expect(deriveWindowStatus(3, null)).toBe('unknown');
    expect(deriveWindowStatus(5, 0)).toBe('exhausted');
    expect(deriveWindowStatus(2, 3)).toBe('ok');
  });

  it('已用与剩余相加为 0 时判为用尽', () => {
    expect(deriveWindowStatus(0, 0)).toBe('exhausted');
  });
});

describe('V2-P2-11M 平台台账：额度窗口落契约形状', () => {
  it('人工录入映射到既有额度窗口（次数口径，百分比留空不编造）', () => {
    const window = buildQuotaWindow({
      kind: 'daily',
      label: '每日',
      used: 2,
      remaining: 3,
      resetsAt: '2026-12-01 00:00',
    });
    expect(window.windowKind).toBe('daily');
    expect(window.usedRequests).toBe(2);
    expect(window.remainingRequests).toBe(3);
    expect(window.status).toBe('ok');
    // 百分比/Token 口径本仓**没有实测** → 留空，不推算
    expect(window.usedPercent).toBeNull();
    expect(window.remainingPercent).toBeNull();
    expect(window.usedTokens).toBeNull();
    expect(window.resetsAt).toBe('2026-12-01 00:00');
  });

  it('重置时间留空或只有空白 → null（不写空字符串占位）', () => {
    expect(buildQuotaWindow({ kind: 'total', label: '总额', used: null, remaining: null, resetsAt: '   ' }).resetsAt).toBeNull();
    expect(buildQuotaWindow({ kind: 'total', label: '总额', used: null, remaining: null, resetsAt: '' }).resetsAt).toBeNull();
  });
});

describe('V2-P2-11M 平台台账：新建条目与种子', () => {
  it('新建条目：授权三开关全 false、状态 pending、额度未观察', () => {
    const entry = seedPlatformEntry('doubao', '豆包', 1_764_000_000_000);
    expect(entry.authorization.allowCommercial).toBe(false);
    expect(entry.authorization.allowLivestream).toBe(false);
    expect(entry.authorization.allowRedistribution).toBe(false);
    expect(entry.authorization.status).toBe('pending');
    expect(entry.authorization.reviewedAt).toBeNull();
    expect(entry.quota).toBeNull();
    expect(entry.updatedAt).toBe(1_764_000_000_000);
  });

  it('种子台账只有平台身份，不预填任何额度数字', () => {
    const ledger = seedPlatformLedger(1_764_000_000_000);
    expect(ledger.length).toBe(PLATFORM_SEEDS.length);
    for (const entry of ledger) {
      expect(entry.quota).toBeNull();
      expect(entry.authorization.allowCommercial).toBe(false);
      expect(entry.authorization.status).toBe('pending');
    }
    // 序列化后不得出现任何额度数值（没有窗口、没有余额）
    const serialized = JSON.stringify(ledger);
    expect(serialized).not.toContain('usedRequests');
    expect(serialized).not.toContain('remainingRequests');
    expect(serialized).not.toContain('windows');
    expect(serialized).not.toContain('balance');
  });

  it('额度窗口只覆盖 daily/weekly/monthly/total 四个口径', () => {
    expect(LEDGER_WINDOW_KINDS.map((k) => k.kind)).toEqual(['daily', 'weekly', 'monthly', 'total']);
  });
});

describe('V2-P2-11M 平台台账：授权摘要不得美化', () => {
  it('pending = 尚未核对，摘要必须如实说出来（不得说成「允许」）', () => {
    const entry = seedPlatformEntry('doubao', '豆包', 1);
    const summary = summarizeAuthorization(entry);
    expect(summary).toContain('尚未核对');
    // 不得出现任何开关结论（商用= / 直播= / 再分发=）——未核对就没有结论
    expect(summary).not.toContain('商用=');
    expect(summary).not.toContain('直播=');
    expect(summary).not.toContain('再分发=');
  });

  it('已核对时如实反映三个开关', () => {
    const entry = seedPlatformEntry('doubao', '豆包', 1);
    entry.authorization.status = 'reviewed';
    entry.authorization.allowLivestream = true;
    const summary = summarizeAuthorization(entry);
    expect(summary).toContain('商用=不允许');
    expect(summary).toContain('直播=允许');
    expect(summary).toContain('再分发=不允许');
  });
});

describe('V2-P2-11S 台账累计消耗回填', () => {
  it('新条目累计消耗全零（不预填任何历史消耗）', () => {
    const base = seedPlatformEntry('doubao', '豆包', 1);
    expect(base.usage.spentUsd).toBe(0);
    expect(base.usage.spentJobs).toBe(0);
    expect(base.usage.lastPlanId).toBeNull();
    expect(base.usage.updatedAt).toBeNull();
  });

  it('回填作业单消耗：累加进台账累计', () => {
    const base = seedPlatformEntry('doubao', '豆包', 1);
    const once = applyUsageFromPlan(base, { planId: 'plan-1', totalJobs: 5, totalEstimatedCostUsd: 2.5 }, 100);
    expect(once.usage.spentUsd).toBe(2.5);
    expect(once.usage.spentJobs).toBe(5);
    expect(once.usage.lastPlanId).toBe('plan-1');
    expect(once.usage.updatedAt).toBe(100);
  });

  it('同一份作业单不重复累加（点两次不能双倍消耗）', () => {
    const base = seedPlatformEntry('doubao', '豆包', 1);
    const plan = { planId: 'plan-1', totalJobs: 5, totalEstimatedCostUsd: 2.5 };
    const once = applyUsageFromPlan(base, plan, 100);
    const twice = applyUsageFromPlan(once, plan, 200);
    expect(twice.usage.spentUsd).toBe(2.5);
    expect(twice.usage.spentJobs).toBe(5);
  });

  it('换一份作业单则继续累加', () => {
    const base = seedPlatformEntry('doubao', '豆包', 1);
    const once = applyUsageFromPlan(base, { planId: 'plan-1', totalJobs: 5, totalEstimatedCostUsd: 2.5 }, 100);
    const next = applyUsageFromPlan(once, { planId: 'plan-2', totalJobs: 3, totalEstimatedCostUsd: 1 }, 300);
    expect(next.usage.spentUsd).toBe(3.5);
    expect(next.usage.spentJobs).toBe(8);
    expect(next.usage.lastPlanId).toBe('plan-2');
  });
});
