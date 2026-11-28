/**
 * 平台授权台账 + 免费额度台账面板（V2-P2-11M）——Owner 手工留档「每个平台能怎么用、还剩多少额度」。
 *
 * ── 这一屏解决什么 ──
 *   手动生产路线要反复消耗外部平台的免费额度，也要反复面对「这平台到底能不能商用/直播」。
 *   此前本仓**既不查也不记**：额度无处留档，授权结论无处可查，每次都得回平台页面重新看。
 *   这一屏把两件事都变成**可留档的人工事实**。
 *
 * ── 诚实性铁律（本面板全程遵守）──
 *   ① **额度只能人工观察后录入**：本仓没有这些平台的授权查询接口，而「批量注册账号 /
 *      绕过限流 / 验证码 / 非授权接口」是明文红线——**绝不提供「一键查额度」按钮**；
 *      额度**以账号实际页面为准**，本仓不查、不推算、不硬编码任何历史额度数字。
 *   ② **授权结论是人工审核**：三开关默认全 false，且**本仓不提供一键放开入口**
 *      （放开需权利人授权 + Gemini 名称商标审查，是人工决策，不是 UI 能放的事）。
 *   ③ **未确认的快照不可作为决策依据**：`confirmed=false` 的额度快照只是占位，卡片上标红。
 *   ④ **契约形状复用**：额度窗口 / 余额 / 认证状态直接复用 REQ-MOD-01 的既有诚实额度形状，
 *      **不另造第二套额度契约**。
 */
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Coins, Scale, Trash2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { MediaBatchPlan, MediaPlatformLedgerEntry, QuotaAuthState } from '@workbench/shared-protocol';
import {
  LEDGER_WINDOW_KINDS,
  applyUsageFromPlan,
  buildQuotaWindow,
  seedPlatformEntry,
  summarizeAuthorization,
} from './platform-ledger-model';
import type { MediaBatchPlanResponse } from '../../../main/media-budget-host';

interface EditableWindow {
  used: string;
  remaining: string;
  resetsAt: string;
}

function toNumber(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

const inputClass = 'mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none';
const inputStyle = {
  border: '1px solid var(--stroke-2)',
  background: 'var(--bg-elev)',
  color: 'var(--text-1)',
} as const;

export function PlatformLedgerPanel(props: {
  entries: MediaPlatformLedgerEntry[];
  onChange: (entries: MediaPlatformLedgerEntry[]) => void;
}): React.JSX.Element {
  const { entries, onChange } = props;
  const [drafts, setDrafts] = useState<Record<string, EditableWindow[]>>({});
  // V2-P2-11P：账号认证状态（人工观察）——闸门要求它非 unknown，否则「提交会不会白跑」无从判断
  const [authStates, setAuthStates] = useState<Record<string, QuotaAuthState>>({});
  const [newPlatformId, setNewPlatformId] = useState('');

  const windowsOf = useMemo(
    () => (entry: MediaPlatformLedgerEntry): EditableWindow[] => LEDGER_WINDOW_KINDS.map((kind) => {
      const existing = entry.quota?.windows.find((w) => w.windowKind === kind.kind);
      return {
        used: existing?.usedRequests === null || existing?.usedRequests === undefined ? '' : String(existing.usedRequests),
        remaining: existing?.remainingRequests === null || existing?.remainingRequests === undefined ? '' : String(existing.remainingRequests),
        resetsAt: existing?.resetsAt ?? '',
      };
    }),
    [],
  );

  const update = (platformId: string, patch: Partial<MediaPlatformLedgerEntry>): void => {
    onChange(entries.map((entry) => (
      entry.platformId === platformId
        ? { ...entry, ...patch, updatedAt: Date.now() }
        : entry
    )));
  };

  const updateAuthorization = (
    platformId: string,
    patch: Partial<MediaPlatformLedgerEntry['authorization']>,
  ): void => {
    onChange(entries.map((entry) => {
      if (entry.platformId !== platformId) return entry;
      const authorization = { ...entry.authorization, ...patch };
      // 状态改为 reviewed 时自动盖上审核时刻；改回 pending 则清空，避免留下陈旧时刻
      if (patch.status !== undefined) {
        authorization.reviewedAt = patch.status === 'reviewed' ? Date.now() : null;
      }
      return { ...entry, authorization, updatedAt: Date.now() };
    }));
  };

  const saveQuota = (entry: MediaPlatformLedgerEntry): void => {
    const draft = drafts[entry.platformId] ?? windowsOf(entry);
    const windows = LEDGER_WINDOW_KINDS.map((kind, index) => buildQuotaWindow({
      kind: kind.kind,
      label: kind.label,
      used: toNumber(draft[index]?.used ?? ''),
      remaining: toNumber(draft[index]?.remaining ?? ''),
      resetsAt: draft[index]?.resetsAt ?? '',
    }));
    const summary = `人工观察：${windows.filter((w) => w.remainingRequests !== null).length} 个窗口有记录`;
    update(entry.platformId, {
      quota: {
        source: 'manual_observation',
        observedAt: Date.now(),
        planName: entry.quota?.planName ?? null,
        authState: authStates[entry.platformId] ?? entry.quota?.authState ?? 'unknown',
        windows,
        balance: entry.quota?.balance ?? null,
        summary,
        note: entry.quota?.note ?? '',
        confirmed: entry.quota?.confirmed ?? false,
      },
    });
    toast.success('额度快照已留档（人工观察值）');
  };

  const addPlatform = (): void => {
    const id = newPlatformId.trim();
    if (id === '') { toast.error('请填写平台标识'); return; }
    if (entries.some((entry) => entry.platformId === id)) { toast.error('该平台已在台账里'); return; }
    onChange([...entries, seedPlatformEntry(id, id, Date.now())]);
    setNewPlatformId('');
  };

  const removePlatform = (platformId: string): void => {
    onChange(entries.filter((entry) => entry.platformId !== platformId));
  };

  return (
    <section
      data-platform-ledger-panel
      className="rounded-2xl p-4"
      style={{ border: '1px solid var(--stroke)', background: 'var(--surface)' }}
    >
      <header className="mb-3">
        <h2 className="text-sm font-semibold">平台授权台账 + 免费额度台账</h2>
        <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-3)' }}>
          额度只能<strong style={{ color: 'var(--text-2)' }}>人工在账号实际页面看到后录入</strong>
          ——本仓没有这些平台的授权查询接口，也**不做批量注册 / 绕过限流 / 验证码**，
          因此**不提供「一键查额度」**，额度**以账号实际页面为准**。
          授权结论为人工审核：三开关默认全 false，**本仓不提供一键放开入口**（需权利人授权 + 商标审查）。
        </p>
      </header>

      <div className="mb-3 flex items-center gap-2">
        <input
          data-platform-ledger-new-id
          value={newPlatformId}
          onChange={(event) => setNewPlatformId(event.target.value)}
          placeholder="新增平台标识（如 doubao）"
          className={`${inputClass} max-w-64`}
          style={inputStyle}
        />
        <button type="button" data-platform-ledger-add className="btn-pill ghost" onClick={addPlatform}>
          <Plus size={12} />新增平台
        </button>
      </div>

      {entries.length === 0 ? (
        <p className="text-[11.5px]" style={{ color: 'var(--text-3)' }}>台账还是空的——先新增一个平台。</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {entries.map((entry) => {
            const draft = drafts[entry.platformId] ?? windowsOf(entry);
            const setDraft = (index: number, patch: Partial<EditableWindow>): void => {
              const blank: EditableWindow = { used: '', remaining: '', resetsAt: '' };
              const next: EditableWindow[] = LEDGER_WINDOW_KINDS.map((kind, i) => {
                const current = draft[i] ?? blank;
                return i === index ? { ...current, ...patch } : current;
              });
              setDrafts({ ...drafts, [entry.platformId]: next });
            };
            const auth = entry.authorization;
            return (
              <li
                key={entry.platformId}
                data-platform-ledger-item={entry.platformId}
                className="rounded-xl px-3 py-3"
                style={{ border: '1px solid var(--stroke-2)', background: 'var(--inset)' }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    data-platform-ledger-name
                    value={entry.platformName}
                    onChange={(event) => update(entry.platformId, { platformName: event.target.value })}
                    className={`${inputClass} max-w-48`}
                    style={inputStyle}
                  />
                  <span className="rounded-full px-2 py-0.5 text-[10.5px]" style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-3)' }}>
                    {entry.platformId}
                  </span>
                  <span
                    data-platform-ledger-auth-status={entry.platformId}
                    className="rounded-full px-2 py-0.5 text-[10.5px]"
                    style={{
                      border: '1px solid var(--stroke-2)',
                      color: auth.status === 'reviewed'
                        ? 'var(--green, #7ac37a)'
                        : auth.status === 'restricted' ? 'var(--red)' : 'var(--amber, #d9a441)',
                    }}
                  >
                    授权：{auth.status === 'pending' ? '未核对' : auth.status === 'reviewed' ? '已核对' : '受限'}
                  </span>
                  {entry.quota !== null && !entry.quota.confirmed && (
                    <span
                      data-platform-ledger-unconfirmed={entry.platformId}
                      className="rounded-full px-2 py-0.5 text-[10.5px]"
                      style={{ border: '1px solid var(--stroke-2)', color: 'var(--red)' }}
                      title="未确认的额度快照不可作为决策依据"
                    >
                      <AlertTriangle size={10} className="mr-1 inline" />额度未确认
                    </span>
                  )}
                  <button
                    type="button"
                    data-platform-ledger-remove={entry.platformId}
                    className="btn-pill ghost"
                    onClick={() => { removePlatform(entry.platformId); }}
                  >
                    <Trash2 size={11} />删除
                  </button>
                </div>

                {/* ── 授权结论（人工审核）── */}
                <div className="mt-3 grid gap-2 lg:grid-cols-2">
                  <div className="rounded-lg px-3 py-2" style={{ border: '1px solid var(--stroke-2)' }}>
                    <h3 className="text-[11.5px] font-semibold" style={{ color: 'var(--text-2)' }}>
                      <Scale size={11} className="mr-1 inline" />授权结论（人工审核）
                    </h3>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-[11.5px]">
                      {([
                        ['allowCommercial', '允许商用'],
                        ['allowLivestream', '允许直播'],
                        ['allowRedistribution', '允许再分发'],
                        ['aiLabelRequired', '需 AI 标识'],
                      ] as const).map(([key, label]) => (
                        <label key={key} className="flex items-center gap-1" style={{ color: 'var(--text-2)' }}>
                          <input
                            type="checkbox"
                            data-platform-ledger-auth={key}
                            checked={auth[key]}
                            onChange={(event) => { updateAuthorization(entry.platformId, { [key]: event.target.checked }); }}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                    <label className="mt-2 block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
                      审核状态
                      <select
                        data-platform-ledger-auth-state
                        value={auth.status}
                        onChange={(event) => { updateAuthorization(entry.platformId, { status: event.target.value as 'pending' | 'reviewed' | 'restricted' }); }}
                        className={`${inputClass}`}
                        style={inputStyle}
                      >
                        <option value="pending">未核对条款</option>
                        <option value="reviewed">已核对条款</option>
                        <option value="restricted">受限（禁止商用/直播/再分发）</option>
                      </select>
                    </label>
                    <textarea
                      data-platform-ledger-terms
                      value={auth.termsNote}
                      onChange={(event) => { updateAuthorization(entry.platformId, { termsNote: event.target.value }); }}
                      placeholder="适用服务条款摘要（人工摘录，原样记录）"
                      rows={2}
                      className={`${inputClass}`}
                      style={inputStyle}
                    />
                    <p
                      data-platform-ledger-summary={entry.platformId}
                      className="mt-1 text-[10.5px]"
                      style={{ color: 'var(--text-3)' }}
                    >
                      {summarizeAuthorization(entry)}
                      {auth.reviewedAt !== null && ` · 审核于 ${new Date(auth.reviewedAt).toISOString().slice(0, 10)}`}
                    </p>
                  </div>

                  {/* ── 免费额度（人工观察）── */}
                  <div className="rounded-lg px-3 py-2" style={{ border: '1px solid var(--stroke-2)' }}>
                    <h3 className="text-[11.5px] font-semibold" style={{ color: 'var(--text-2)' }}>
                      <Coins size={11} className="mr-1 inline" />免费额度（人工观察）
                    </h3>
                    <p className="mt-1 text-[10.5px]" style={{ color: 'var(--text-3)' }}>
                      {entry.quota === null
                        ? '尚未观察过额度——请打开平台账号页面，把看到的数字填进来。'
                        : `观察于 ${new Date(entry.quota.observedAt).toISOString().slice(0, 16).replace('T', ' ')} · ${entry.quota.summary}`}
                    </p>
                    <div className="mt-1.5 flex flex-col gap-1">
                      {LEDGER_WINDOW_KINDS.map((kind, index) => (
                        <div key={kind.kind} className="flex items-center gap-1.5 text-[11px]">
                          <span className="w-10 shrink-0" style={{ color: 'var(--text-3)' }}>{kind.label}</span>
                          <input
                            data-platform-ledger-window-used={kind.kind}
                            value={draft[index]?.used ?? ''}
                            onChange={(event) => { setDraft(index, { used: event.target.value }); }}
                            placeholder="已用"
                            className={`${inputClass} mt-0`}
                            style={inputStyle}
                          />
                          <input
                            data-platform-ledger-window-remaining={kind.kind}
                            value={draft[index]?.remaining ?? ''}
                            onChange={(event) => { setDraft(index, { remaining: event.target.value }); }}
                            placeholder="剩余"
                            className={`${inputClass} mt-0`}
                            style={inputStyle}
                          />
                          <input
                            data-platform-ledger-window-resets={kind.kind}
                            value={draft[index]?.resetsAt ?? ''}
                            onChange={(event) => { setDraft(index, { resetsAt: event.target.value }); }}
                            placeholder="重置时间"
                            className={`${inputClass} mt-0`}
                            style={inputStyle}
                          />
                        </div>
                      ))}
                    </div>
                    <label className="mt-1.5 flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-2)' }}>
                      <input
                        type="checkbox"
                        data-platform-ledger-quota-confirmed
                        checked={entry.quota?.confirmed ?? false}
                        onChange={(event) => {
                          update(entry.platformId, {
                            quota: {
                              source: 'manual_observation',
                              observedAt: entry.quota?.observedAt ?? Date.now(),
                              planName: entry.quota?.planName ?? null,
                              authState: authStates[entry.platformId] ?? entry.quota?.authState ?? 'unknown',
                              windows: entry.quota?.windows ?? [],
                              balance: entry.quota?.balance ?? null,
                              summary: entry.quota?.summary ?? '人工观察（未填明细）',
                              note: entry.quota?.note ?? '',
                              confirmed: event.target.checked,
                            },
                          });
                        }}
                      />
                      我已在平台页面核对过这组数字
                    </label>
                    <label className="mt-1.5 block text-[11px]" style={{ color: 'var(--text-2)' }}>
                      账号认证状态（平台页面实际状态）
                      <select
                        data-platform-ledger-quota-auth-state
                        value={authStates[entry.platformId] ?? entry.quota?.authState ?? 'unknown'}
                        onChange={(event) => { setAuthStates({ ...authStates, [entry.platformId]: event.target.value as QuotaAuthState }); }}
                        className={inputClass}
                        style={inputStyle}
                      >
                        <option value="unknown">未确认（默认）</option>
                        <option value="authenticated">已登录可用</option>
                        <option value="no_auth_required">该平台无需登录</option>
                        <option value="missing_key">缺少 Key / 未登录</option>
                        <option value="auth_failed">认证失败</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      data-platform-ledger-quota-save={entry.platformId}
                      className="btn-pill ghost mt-1.5"
                      onClick={() => { saveQuota(entry); }}
                    >
                      <CheckCircle2 size={11} />留档额度快照
                    </button>
                    <p
                      data-platform-ledger-usage={entry.platformId}
                      className="mt-1 text-[10.5px]"
                      style={{ color: 'var(--text-3)' }}
                    >
                      累计消耗：{entry.usage.spentUsd} USD / {entry.usage.spentJobs} 件
                      {entry.usage.lastPlanId !== null && entry.usage.updatedAt !== null
                        ? `（最近回填 ${new Date(entry.usage.updatedAt).toISOString().slice(0, 10)}）`
                        : '（尚未回填任何作业单）'}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {/* V2-P2-11P：批量生成预检（预算闸门 + 生产计划） */}
      <BatchPlanGate entries={entries} onChange={onChange} />
    </section>
  );
}

/**
 * V2-P2-11P：批量生成预检（预算闸门 + 生产计划）。
 *
 * 这一块把「能不能批量生成」从口头纪律变成**一次点击的判定**：
 * 闸门只读台账里**人工录入**的授权结论与额度快照，加上 Owner 填的预算与单件成本预估，
 * 任一条不满足就**如实阻断并说明原因**；全满足才产出生产计划（拿去平台生成什么）。
 *
 * 诚实边界：
 *   - 本区块**不调用任何平台、不产生任何费用、不消耗任何额度**；
 *   - 额度以账号实际页面为准，本仓不查、不推算、不预填；
 *   - 单件成本预估是 Owner 填的假设，不是平台报价。
 */
function BatchPlanGate(props: {
  entries: MediaPlatformLedgerEntry[];
  onChange: (entries: MediaPlatformLedgerEntry[]) => void;
}): React.JSX.Element {
  const { entries, onChange } = props;
  const [batches, setBatches] = useState<Array<{ batchId: string; itemCount: number }>>([]);
  const [platformId, setPlatformId] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [costPerJob, setCostPerJob] = useState('');
  const [maxCostUsd, setMaxCostUsd] = useState('');
  const [spentUsd, setSpentUsd] = useState('');
  const [maxJobs, setMaxJobs] = useState('');
  const [spentJobs, setSpentJobs] = useState('');
  const [maxConcurrent, setMaxConcurrent] = useState('');
  const [result, setResult] = useState<MediaBatchPlanResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeEntry = entries.find((entry) => entry.platformId === platformId) ?? entries[0] ?? null;

  useEffect(() => {
    const seed = entries[0];
    if (!seed) return;
    void window.directorBridge.petBatchPlan({
      platformId: seed.platformId,
      batchIds: [],
      estimatedCostPerJobUsd: null,
      ledgerEntry: seed,
    })
      .then((raw) => {
        const typed = raw as MediaBatchPlanResponse;
        if (typed.ok && typed.batches) setBatches(typed.batches);
      })
      .catch(() => {
        /* 批次目录拿不到就如实留空——不假装有批次 */
      });
  }, [entries]);

  const toggleBatch = (batchId: string): void => {
    setSelected((prev) => (prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId]));
  };

  const copyText = async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('已复制到剪贴板');
    } catch {
      toast.error('复制失败，请改用其它方式取内容');
    }
  };

  const copyPlan = async (plan: unknown): Promise<void> => {
    await copyText(JSON.stringify(plan, null, 2));
  };

  /** 把作业单的消耗回填进台账累计（**同一份不重复累加**） */
  const applyUsage = (plan: MediaBatchPlan): void => {
    const entry = activeEntry;
    if (!entry) {
      toast.error('请先选择平台');
      return;
    }
    if (entry.usage.lastPlanId === plan.planId) {
      toast.error('这份作业单已回填过，不重复累加');
      return;
    }
    onChange(entries.map((item) => (
      item.platformId === entry.platformId ? applyUsageFromPlan(item, plan, Date.now()) : item
    )));
    toast.success('已回填：累计 ' + plan.totalEstimatedCostUsd + ' USD / ' + plan.totalJobs + ' 件');
  };

  const runGate = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const entry = activeEntry;
      if (!entry) {
        setError('请先在上面的台账里建一个平台条目');
        return;
      }
      const cost = costPerJob.trim() === '' ? null : Number(costPerJob);
      const budget = maxCostUsd.trim() === '' || maxJobs.trim() === ''
        ? undefined
        : {
            maxCostUsd: Number(maxCostUsd),
            // 留空 = 取台账累计消耗（**剩余预算的真值来源**）；手填可临时覆盖
            spentUsd: spentUsd.trim() === '' ? entry.usage.spentUsd : Number(spentUsd),
            maxJobs: Number(maxJobs),
            spentJobs: spentJobs.trim() === '' ? entry.usage.spentJobs : Number(spentJobs),
            maxConcurrent: maxConcurrent.trim() === '' ? 2 : Number(maxConcurrent),
          };
      const raw = await window.directorBridge.petBatchPlan({
        platformId: entry.platformId,
        batchIds: selected,
        estimatedCostPerJobUsd: cost,
        budget,
        ledgerEntry: entry,
      });
      const typed = raw as MediaBatchPlanResponse;
      if (!typed.ok) {
        setError(typed.error ?? '预检失败');
        setResult(null);
        return;
      }
      setResult(typed);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-4">
      <h2 className="text-[13px] font-semibold" style={{ color: 'var(--text-1)' }}>
        <Scale size={12} className="mr-1 inline" />批量生成预检（预算闸门）
      </h2>
      <p className="mt-1 text-[11px]" style={{ color: 'var(--text-3)' }}>
        闸门只读上面台账里<b>人工录入</b>的授权结论与额度快照，加上你填的预算与单件成本预估；任一条不满足就如实阻断。
        <b>本区块不调用任何平台、不产生任何费用、不消耗任何额度。</b>
      </p>

      <div className="mt-2 grid gap-2 lg:grid-cols-2">
        <div className="rounded-lg px-3 py-2" style={{ border: '1px solid var(--stroke-2)' }}>
          <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
            目标平台
            <select
              data-batch-plan-platform
              value={activeEntry?.platformId ?? ''}
              onChange={(event) => { setPlatformId(event.target.value); }}
              className={inputClass}
              style={inputStyle}
            >
              {entries.map((entry) => (
                <option key={entry.platformId} value={entry.platformId}>{entry.platformName}</option>
              ))}
            </select>
          </label>

          <div className="mt-2">
            <span className="text-[11.5px]" style={{ color: 'var(--text-2)' }}>批次（来自 114 项清单）</span>
            <div className="mt-1 flex flex-col gap-1">
              {batches.length === 0 && (
                <span className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>批次目录尚未取到</span>
              )}
              {batches.map((batch) => (
                <label key={batch.batchId} className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-2)' }}>
                  <input
                    type="checkbox"
                    data-batch-plan-batch={batch.batchId}
                    checked={selected.includes(batch.batchId)}
                    onChange={() => { toggleBatch(batch.batchId); }}
                  />
                  {batch.batchId}
                  <span style={{ color: 'var(--text-3)' }}>（{batch.itemCount} 件）</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2" style={{ border: '1px solid var(--stroke-2)' }}>
          <span className="text-[11.5px]" style={{ color: 'var(--text-2)' }}>单件预估成本与预算闸门</span>
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            <label className="block text-[10.5px]" style={{ color: 'var(--text-3)' }}>
              单件预估 USD（留空=未填，填 0=这批免费）
              <input
                data-batch-plan-cost
                value={costPerJob}
                onChange={(event) => { setCostPerJob(event.target.value); }}
                placeholder="未填"
                className={inputClass}
                style={inputStyle}
              />
            </label>
            <label className="block text-[10.5px]" style={{ color: 'var(--text-3)' }}>
              预算上限 USD（留空=未设闸门）
              <input
                data-batch-plan-max-cost
                value={maxCostUsd}
                onChange={(event) => { setMaxCostUsd(event.target.value); }}
                placeholder="未设"
                className={inputClass}
                style={inputStyle}
              />
            </label>
            <label className="block text-[10.5px]" style={{ color: 'var(--text-3)' }}>
              累计已花 USD（留空=取台账累计）
              <input
                data-batch-plan-spent-cost
                value={spentUsd}
                onChange={(event) => { setSpentUsd(event.target.value); }}
                placeholder={String(activeEntry?.usage.spentUsd ?? 0)}
                className={inputClass}
                style={inputStyle}
              />
            </label>
            <label className="block text-[10.5px]" style={{ color: 'var(--text-3)' }}>
              最大件数（留空=未设闸门）
              <input
                data-batch-plan-max-jobs
                value={maxJobs}
                onChange={(event) => { setMaxJobs(event.target.value); }}
                placeholder="未设"
                className={inputClass}
                style={inputStyle}
              />
            </label>
            <label className="block text-[10.5px]" style={{ color: 'var(--text-3)' }}>
              累计已用件数（留空=取台账累计）
              <input
                data-batch-plan-spent-jobs
                value={spentJobs}
                onChange={(event) => { setSpentJobs(event.target.value); }}
                placeholder={String(activeEntry?.usage.spentJobs ?? 0)}
                className={inputClass}
                style={inputStyle}
              />
            </label>
            <label className="block text-[10.5px]" style={{ color: 'var(--text-3)' }}>
              每批并发上限
              <input
                data-batch-plan-max-concurrent
                value={maxConcurrent}
                onChange={(event) => { setMaxConcurrent(event.target.value); }}
                placeholder="2"
                className={inputClass}
                style={inputStyle}
              />
            </label>
          </div>
          <button
            type="button"
            data-batch-plan-run
            className="btn-pill primary mt-2"
            disabled={busy}
            onClick={() => { void runGate(); }}
          >
            {busy ? '预检中…' : '跑预检（不过闸门就不产计划）'}
          </button>
        </div>
      </div>

      {error !== null && (
        <p data-batch-plan-error className="mt-2 text-[11.5px]" style={{ color: 'var(--red)' }}>{error}</p>
      )}

      {result !== null && result.decision !== undefined && (
        <div
          data-batch-plan-result
          className="mt-2 rounded-lg px-3 py-2 text-[11.5px]"
          style={{ border: '1px solid var(--stroke-2)' }}
        >
          {result.decision.allowed ? (
            <div>
              <b style={{ color: 'var(--green, #7ac37a)' }}>闸门通过</b>
              <span> · 本批 {result.decision.plannedJobs} 件</span>
              <span> · 预估总成本 {result.decision.plannedCostUsd} USD</span>
              <span> · 剩余预算 {result.decision.remainingCostUsd ?? '未知'} USD</span>
              <span> · 剩余件数 {result.decision.remainingJobs ?? '未知'}</span>
              <span> · 建议每批 {result.decision.suggestedBatchSize} 件</span>
              {result.plan !== null && result.plan !== undefined && (
                <button
                  type="button"
                  data-batch-plan-copy
                  className="btn-pill ghost ml-2"
                  onClick={() => { void copyPlan(result.plan); }}
                >
                  复制整份作业单 JSON
                </button>
              )}
            </div>
          ) : (
            <div>
              <b style={{ color: 'var(--red)' }}>闸门阻断（{result.decision.blockers.length} 项）</b>
              <ul className="mt-1 list-disc pl-4">
                {result.decision.reasons.map((reason) => (<li key={reason}>{reason}</li>))}
              </ul>
              <p className="mt-1" style={{ color: 'var(--text-3)' }}>
                未产出生产计划——闸门不过就不生成。补齐上面标红的原因后再预检。
              </p>
            </div>
          )}
        </div>
      )}

      {result !== null && result.plan !== null && result.plan !== undefined && (
        <div data-batch-plan-jobs className="mt-2 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px]" style={{ color: 'var(--text-3)' }}>
              作业单（每条自带主提示词 / 负面词 / 参考图 / 规格——**与 11N 提示词面板同一份输出**）：
            </p>
            <button
              type="button"
              data-batch-plan-apply-usage
              className="btn-pill ghost"
              onClick={() => { applyUsage(result.plan as MediaBatchPlan); }}
            >
              回填本次消耗到台账
            </button>
          </div>
          {result.plan.items.map((item) => (
            <details
              key={item.actionId}
              data-batch-plan-job={item.actionId}
              className="rounded-lg px-3 py-2"
              style={{ border: '1px solid var(--stroke-2)' }}
            >
              <summary className="text-[11.5px]" style={{ color: 'var(--text-2)' }}>
                #{item.index} {item.displayName}
                <span style={{ color: 'var(--text-3)' }}>
                  {' '}· {item.batch} · {item.durationMs}ms · {item.fps}fps · 预估 {item.estimatedCostUsd} USD
                  {' '}· 参考图 {item.references.length} 张
                  {' '}· 建议改名 {item.suggestedFileName}（保留原扩展名 → 导入时自动匹配动作）
                </span>
              </summary>
              <div className="mt-1.5 flex flex-col gap-1">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    data-batch-plan-job-copy={item.actionId}
                    className="btn-pill ghost"
                    onClick={() => { void copyText(item.prompt); }}
                  >
                    复制这条主提示词
                  </button>
                  <button
                    type="button"
                    data-batch-plan-job-negative-copy={item.actionId}
                    className="btn-pill ghost"
                    onClick={() => { void copyText(item.negativePrompt); }}
                  >
                    复制这条负面词
                  </button>
                </div>
                <pre
                  data-batch-plan-job-prompt={item.actionId}
                  className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg px-2 py-1.5 text-[10.5px]"
                  style={{ background: 'var(--inset)', color: 'var(--text-2)' }}
                >
                  {item.prompt}
                </pre>
                <pre
                  data-batch-plan-job-negative={item.actionId}
                  className="max-h-32 overflow-auto whitespace-pre-wrap rounded-lg px-2 py-1.5 text-[10.5px]"
                  style={{ background: 'var(--inset)', color: 'var(--text-3)' }}
                >
                  {item.negativePrompt}
                </pre>
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
