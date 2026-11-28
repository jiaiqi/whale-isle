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
import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Coins, Scale, Trash2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { MediaPlatformLedgerEntry } from '@workbench/shared-protocol';
import {
  LEDGER_WINDOW_KINDS,
  buildQuotaWindow,
  seedPlatformEntry,
  summarizeAuthorization,
} from './platform-ledger-model';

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
        authState: entry.quota?.authState ?? 'unknown',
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
                              authState: entry.quota?.authState ?? 'unknown',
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
                    <button
                      type="button"
                      data-platform-ledger-quota-save={entry.platformId}
                      className="btn-pill ghost mt-1.5"
                      onClick={() => { saveQuota(entry); }}
                    >
                      <CheckCircle2 size={11} />留档额度快照
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
