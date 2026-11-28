/**
 * 外部产物处理与候选审核面板（V2-P2-11L）——把 V2-P2-11H 的**处理段**搬进软件。
 *
 * ── 这一屏解决什么 ──
 * 11H 的处理段（探测 → 抠像 → 归一化 → 转码 → **像素级 alpha 实测**）此前只有 CLI，
 * 用户得在终端里跑、把 JSON 报告复制回软件。11K 的注册面板只接受**已经处理好的 WebM**。
 * 这一屏把两段接上：
 *   ① 外部平台产物（mp4/mov/webm）→ 选动作 → 填平台与权利 → **处理并入库**（真实 ffmpeg + Chromium 抽帧）
 *   ② 候选池（带**实测报告**：alpha 证据等级 / 透明占比 / 脚底偏差 / 编码规格 / 告警）→ 人工通过或否决
 *   ③ 通过后**一键注册为动作**（直接复用 11K 的注册通道，路径即候选产出物）
 *
 * ── 诚实性铁律 ──
 * ① **不发起任何生成调用**：这里只处理用户从外部平台带回的产物（protocol=manual）；
 * ② **平台/模型/参数原样记录**，不美化、不猜测、不写历史额度（额度以账号实际页面为准）；
 * ③ **免费生成权 ≠ 商用权**：权利三开关**默认全 false**，界面不提供放开入口
 *    （放开需权利人授权 + 商标审查，是人工决策）；
 * ④ **alpha 证据等级如实展示**（chromium-frame / intermediate-frame / none），不把标签当像素证据。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Film, FlaskConical, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { PetActionCatalogItem, PetActionCatalogResponse } from '../../../main/pet-action-host';
import type { MediaPlatformLedgerEntry } from '@workbench/shared-protocol';
import { summarizeAuthorization } from './platform-ledger-model';
import { ActionPromptPanel } from './action-prompt-panel';

/** 候选池视图（主进程 media gateway 的 job/candidate 投影）。 */
interface CandidateView {
  candidateId: string;
  jobId: string;
  characterId: string;
  poseOrSlot: string;
  filePath: string;
  status: string;
  provenance?: {
    sourceType?: string;
    license?: string;
    allowCommercial?: boolean;
    allowLivestream?: boolean;
    allowRedistribution?: boolean;
    modelProvider?: string;
    modelId?: string;
    reviewNotes?: string[];
  };
  videoProcess?: {
    alphaSource?: string;
    keying?: string;
    output?: {
      valid?: boolean;
      codec?: string;
      width?: number;
      height?: number;
      fps?: number;
      durationMs?: number;
      hasAlpha?: boolean;
      alphaOpaqueRatio?: number;
      alphaTransparentRatio?: number;
      footlineDeviationPx?: number;
      warnings?: string[];
      errors?: string[];
    };
    warnings?: string[];
  };
  qaWarnings?: string[];
}

interface JobView {
  jobId: string;
  characterId: string;
  providerId: string;
  modelId: string;
  status: string;
  error?: string;
  candidates: CandidateView[];
}

const ALPHA_SOURCE_LABEL: Record<string, string> = {
  'chromium-frame': '真实解码器实测（Chromium）',
  'intermediate-frame': '中间帧推断（未实测）',
  none: '未实测',
};

export function MediaCandidatePanel(props: {
  characterId: string;
  characterName: string;
  builtin: boolean;
  /** 114 项动作清单目录（由父级统一拉取，避免重复请求） */
  catalog: PetActionCatalogItem[];
  /** 语义槽位全集（取自契约） */
  slots: string[];
  /**
   * V2-P2-11M：平台授权台账 + 免费额度台账（**旁证**，不自动改写权利三开关——权利判断是人工环节）。
   */
  ledger: MediaPlatformLedgerEntry[];
  /** 注册成功后通知父级刷新「已注册片段」列表 */
  onRegistered: () => void;
}): React.JSX.Element {
  const { characterId, characterName, builtin, catalog, ledger, onRegistered } = props;
  const [jobs, setJobs] = useState<JobView[]>([]);
  const [sourcePath, setSourcePath] = useState('');
  const [actionId, setActionId] = useState('');
  const [platformId, setPlatformId] = useState('doubao');
  const [modelId, setModelId] = useState('');
  const [generationParams, setGenerationParams] = useState('');
  const [license, setLicense] = useState('外部平台产出 · 未取得商用授权');
  const [keyingMode, setKeyingMode] = useState<'none' | 'chroma' | 'manual-matte'>('none');
  const [keyColor, setKeyColor] = useState('0x00FF00');
  const [aiLabelRequired, setAiLabelRequired] = useState(true);
  const [durationMs, setDurationMs] = useState('10042');
  const [fps, setFps] = useState('24');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // V2-P2-11R：按文件名反查动作的结果提示（匹配不上就如实说匹配不上，绝不猜）
  const [matchNote, setMatchNote] = useState<string | null>(null);

  const reloadJobs = useCallback(async (): Promise<void> => {
    if (characterId === '') return;
    const list = await window.directorBridge.v2MediaJobs(characterId) as JobView[];
    setJobs(Array.isArray(list) ? list : []);
  }, [characterId]);

  useEffect(() => {
    void reloadJobs();
  }, [reloadJobs]);

  const actionItem = useMemo(
    () => catalog.find((item) => item.actionId === actionId),
    [catalog, actionId],
  );

  /** V2-P2-11M：当前平台的台账旁证（人工核对结论 + 人工观察到的额度） */
  const ledgerEntry = useMemo(
    () => ledger.find((entry) => entry.platformId === platformId.trim()),
    [ledger, platformId],
  );

  const pickAction = (id: string): void => {
    setActionId(id);
    const item = catalog.find((entry) => entry.actionId === id);
    if (item === undefined) return;
    if (item.kind === 'LOOP') setDurationMs('10042');
  };

  /**
   * V2-P2-11R：按约定文件名反查动作 → 自动预填。
   * 批量生产 114 项时，「从 114 项下拉里手工找」是最容易错的一步。
   * **匹配不上就如实说匹配不上**，绝不猜一个动作顶上。
   */
  const matchByPath = async (path: string): Promise<void> => {
    try {
      const matched = await window.directorBridge.petMatchAction(path);
      if (matched.ok && matched.actionId !== undefined && matched.actionId !== '') {
        setActionId(matched.actionId);
        setMatchNote('已按文件名自动匹配到「' + (matched.displayName ?? matched.actionId) + '」——如不对请手工改');
        const item = catalog.find((entry) => entry.actionId === matched.actionId);
        if (item?.kind === 'LOOP') setDurationMs('10042');
      } else {
        setMatchNote('文件名未匹配到清单（需形如「002-螃蟹式横挪」），请手工选择动作——不猜');
      }
    } catch {
      setMatchNote('文件名匹配失败，请手工选择动作');
    }
  };

  const pickFile = async (): Promise<void> => {
    const res = await window.directorBridge.petActionPickVideo();
    if (!res.ok || res.path === undefined) return;
    setSourcePath(res.path);
    await matchByPath(res.path);
  };

  const submit = async (): Promise<void> => {
    if (busy) return;
    if (sourcePath.trim() === '') { setError('请先选择外部平台产物文件'); return; }
    if (actionId.trim() === '') { setError('请先选择这个产物对应的动作'); return; }
    if (platformId.trim() === '' || modelId.trim() === '') {
      setError('请填写平台标识与模型名（权利追责要用，原样记录）');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await window.directorBridge.v2MediaManualImport({
        characterId,
        actionId: actionId.trim(),
        sourceFilePath: sourcePath.trim(),
        platform: {
          platformId: platformId.trim(),
          label: platformId.trim(),
          modelId: modelId.trim(),
          generationParams: generationParams.trim(),
          generatedAt: new Date().toISOString(),
        },
        rights: {
          license: license.trim(),
          // ★ 免费生成权 ≠ 商用权：三个开关默认全 false，界面不提供放开入口
          allowCommercial: false,
          allowLivestream: false,
          allowRedistribution: false,
          aiLabelRequired,
          termsNote: '',
        },
        keying: {
          mode: keyingMode,
          ...(keyingMode === 'chroma' ? { keyColor: keyColor.trim(), similarity: 0.3, blend: 0.1 } : {}),
        },
        expected: { width: 640, height: 360, durationMs: Number(durationMs) || 10042, fps: Number(fps) || 24 },
      });
      if (!res.ok) {
        setError(res.error ?? '处理失败');
        toast.error(res.error ?? '处理失败');
        return;
      }
      const job = res.job as JobView | undefined;
      const failed = job?.status === 'failed';
      toast[failed ? 'error' : 'success'](
        failed ? (job?.error ?? '处理失败') : '处理完成，候选已入库待审核',
      );
      await reloadJobs();
    } catch (reason: unknown) {
      const message = reason instanceof Error ? reason.message : String(reason);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const review = async (candidateId: string, jobId: string, decision: 'approve' | 'reject'): Promise<void> => {
    const res = await window.directorBridge.v2MediaReview({
      jobId,
      candidateId,
      decision,
      note: decision === 'approve' ? '人工目视通过（V2-P2-11L 工坊审核）' : '人工否决（V2-P2-11L 工坊审核）',
      license: license.trim(),
      allowCommercial: false,
      allowLivestream: false,
    });
    if (!res.ok) {
      toast.error(res.error ?? '审核失败');
      return;
    }
    toast.success(decision === 'approve' ? '已通过' : '已否决');
    await reloadJobs();
  };

  const registerCandidate = async (candidate: CandidateView): Promise<void> => {
    const item = catalog.find((entry) => entry.actionId === candidate.poseOrSlot);
    if (item === undefined) {
      setError(`候选动作「${candidate.poseOrSlot}」不在 114 项清单里，无法确定归属槽位`);
      return;
    }
    const res = await window.directorBridge.petActionClipImport({
      characterId,
      actionId: item.actionId,
      placement: item.placement,
      ...(item.placement === 'slot' && item.actionState !== undefined ? { actionState: item.actionState } : {}),
      sourceFilePath: candidate.filePath,
      ...(item.category !== undefined ? { category: item.category } : {}),
      ...(item.weight !== undefined ? { weight: item.weight } : {}),
    });
    if (!res.ok) {
      toast.error(res.error ?? '注册失败');
      return;
    }
    toast.success(`「${item.actionId}」已注册，桌宠现在会播它`);
    onRegistered();
  };

  const candidates = jobs.flatMap((job) => job.candidates.map((candidate) => ({ job, candidate })));

  return (
    <section
      data-media-candidate-panel
      className="rounded-2xl p-4"
      style={{ border: '1px solid var(--stroke)', background: 'var(--surface)' }}
    >
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold">① 外部产物处理与候选审核</h2>
        <span className="text-[11px]" style={{ color: 'var(--text-3)' }}>
          当前角色：{characterName}（{characterId}）· 只处理你带回来的产物，**不发起任何生成调用**
        </span>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(320px,420px)_1fr]">
        <div>
          {builtin && (
            <p
              data-media-builtin-hint
              className="mb-3 rounded-xl px-3 py-2 text-[11.5px]"
              style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-2)' }}
            >
              <AlertTriangle size={12} className="mr-1 inline" />
              内置角色的清单随包只读 → 处理与注册都请在**自定义角色**上进行。
            </p>
          )}

          <label className="mb-2 block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
            外部平台产物（mp4 / mov / webm 均可）
            <div className="mt-1 flex gap-2">
              <input
                data-media-source-path
                value={sourcePath}
                onChange={(event) => { setSourcePath(event.target.value); }}
                onBlur={(event) => { void matchByPath(event.target.value); }}
                placeholder="绝对路径"
                className="min-w-0 flex-1 rounded-xl px-3 py-1.5 text-[12px] outline-none"
                style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
              />
              <button type="button" data-media-pick className="btn-pill ghost" onClick={() => { void pickFile(); }}>
                <Film size={12} />选择…
              </button>
            </div>
          </label>

          <label className="mb-2 block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
            对应动作
            <select
              data-media-action
              value={actionId}
              onChange={(event) => pickAction(event.target.value)}
              className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
              style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
            >
              <option value="">— 选择动作 —</option>
              {catalog.map((item) => (
                <option key={item.actionId} value={item.actionId}>
                  {item.displayName}（{item.actionId}）
                </option>
              ))}
            </select>
            {matchNote !== null && (
              <p data-media-action-match-note className="mt-1 text-[10.5px]" style={{ color: 'var(--text-3)' }}>
                {matchNote}
              </p>
            )}
            <p className="mt-0.5 text-[10.5px]" style={{ color: 'var(--text-3)' }}>
              批量生成时按作业单的「建议文件名」改名（如 002-螃蟹式横挪.mp4），选文件即可自动匹配动作。
            </p>
          </label>

          {/* V2-P2-11N：选中动作后直接给出该动作的提示词包（复制到外部平台生成） */}
          <div className="mb-2">
            <ActionPromptPanel actionId={actionId} />
          </div>

          <div className="mb-2 grid grid-cols-2 gap-2">
            <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
              平台标识
              <input
                data-media-platform-id
                value={platformId}
                onChange={(event) => setPlatformId(event.target.value)}
                className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
                style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
              />
            </label>
            <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
              模型名
              <input
                data-media-model-id
                value={modelId}
                onChange={(event) => setModelId(event.target.value)}
                placeholder="原样记录"
                className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
                style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
              />
            </label>
          </div>

          <label className="mb-2 block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
            生成参数（分辨率 / 时长 / 种子，原样记录）
            <input
              data-media-generation-params
              value={generationParams}
              onChange={(event) => setGenerationParams(event.target.value)}
              className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
              style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
            />
          </label>

          <div className="mb-2 grid grid-cols-2 gap-2">
            <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
              期望时长（ms）
              <input
                data-media-duration
                value={durationMs}
                onChange={(event) => setDurationMs(event.target.value)}
                className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
                style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
              />
            </label>
            <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
              期望帧率
              <input
                data-media-fps
                value={fps}
                onChange={(event) => setFps(event.target.value)}
                className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
                style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
              />
            </label>
          </div>

          <div className="mb-2 grid grid-cols-2 gap-2">
            <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
              抠像方式
              <select
                data-media-keying
                value={keyingMode}
                onChange={(event) => setKeyingMode(event.target.value as 'none' | 'chroma' | 'manual-matte')}
                className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
                style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
              >
                <option value="none">不抠像（默认）</option>
                <option value="chroma">色键抠像（仅纯色背景有效）</option>
                <option value="manual-matte">人工抠像结果合成</option>
              </select>
            </label>
            <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
              色键颜色（0xRRGGBB）
              <input
                data-media-key-color
                value={keyColor}
                disabled={keyingMode !== 'chroma'}
                onChange={(event) => setKeyColor(event.target.value)}
                className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none disabled:opacity-50"
                style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
              />
            </label>
          </div>

          <label className="mb-3 block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
            权利声明
            <input
              data-media-license
              value={license}
              onChange={(event) => setLicense(event.target.value)}
              className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
              style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
            />
          </label>

          {/* V2-P2-11M：台账旁证——只展示人工核对结论与人工观察到的额度，**不自动改写权利三开关** */}
          <div
            data-media-ledger-evidence
            className="mb-3 rounded-xl px-3 py-2 text-[11px] leading-relaxed"
            style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-2)' }}
          >
            {ledgerEntry === undefined ? (
              <>
                <AlertTriangle size={11} className="mr-1 inline" />
                台账里没有「{platformId || '（未填平台）'}」的记录——可在「平台台账」页签补一份人工核对结论与额度观察。
              </>
            ) : (
              <>
                <span data-media-ledger-auth>台账旁证（人工核对）：{summarizeAuthorization(ledgerEntry)}</span>
                {ledgerEntry.quota === null ? (
                  <span data-media-ledger-quota> · 额度尚未观察</span>
                ) : (
                  <span data-media-ledger-quota>
                    {' '}· 额度（人工观察于 {new Date(ledgerEntry.quota.observedAt).toISOString().slice(0, 16).replace('T', ' ')}
                    {ledgerEntry.quota.confirmed ? '' : '，**未确认**'}）
                  </span>
                )}
                <span style={{ color: 'var(--text-3)' }}>
                  {' '}· 权利三开关仍以人工填写的「权利声明」为准，台账只作旁证。
                </span>
              </>
            )}
          </div>

          {error !== null && (
            <p data-media-error className="mb-2 text-[11.5px]" style={{ color: 'var(--red)' }}>{error}</p>
          )}

          <button
            type="button"
            data-media-submit
            className="btn-pill primary"
            disabled={busy || builtin}
            onClick={() => { void submit(); }}
          >
            <FlaskConical size={12} />{busy ? '处理中…' : '处理并入库'}
          </button>

          <p className="mt-3 text-[11px] leading-relaxed" style={{ color: 'var(--text-3)' }}>
            处理段只做本地确定性质检与转码（真实 ffmpeg + 真实 Chromium 抽帧）；
            商用 / 直播 / 再分发三开关**默认全 false**，界面不提供放开入口。
          </p>
        </div>

        <div>
          <h3 className="mb-2 text-[11.5px] font-semibold" style={{ color: 'var(--text-2)' }}>
            ② 候选池（{candidates.length}）— 人工审核后才能注册
          </h3>
          {candidates.length === 0 ? (
            <p className="text-[11.5px]" style={{ color: 'var(--text-3)' }}>
              还没有候选。处理一次外部产物就会出现在这里。
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {candidates.map(({ job, candidate }) => {
                const out = candidate.videoProcess?.output;
                const alphaSource = candidate.videoProcess?.alphaSource ?? 'none';
                const canRegister = candidate.status === 'approved' || candidate.status === 'published';
                return (
                  <li
                    key={candidate.candidateId}
                    data-media-candidate-item={candidate.candidateId}
                    className="rounded-xl px-3 py-2 text-[11.5px]"
                    style={{ border: '1px solid var(--stroke-2)', background: 'var(--inset)' }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold" style={{ color: 'var(--text-1)' }}>{candidate.poseOrSlot}</span>
                      <span className="rounded-full px-2 py-0.5 text-[10.5px]" style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-3)' }}>
                        {candidate.status}
                      </span>
                      <span
                        data-media-candidate-alpha
                        className="rounded-full px-2 py-0.5 text-[10.5px]"
                        style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-3)' }}
                        title="alpha 真值的证据等级"
                      >
                        alpha 证据：{ALPHA_SOURCE_LABEL[alphaSource] ?? alphaSource}
                      </span>
                      {out?.codec !== undefined && (
                        <span className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>
                          {out.codec} {out.width}×{out.height}@{out.fps}fps
                        </span>
                      )}
                    </div>
                    <div data-media-candidate-ratio className="mt-1 text-[10.5px]" style={{ color: 'var(--text-3)' }}>
                      {out?.alphaTransparentRatio !== undefined && (
                        <>透明 {out.alphaTransparentRatio.toFixed(3)} / 不透明 {out.alphaOpaqueRatio?.toFixed(3) ?? '—'} </>
                      )}
                      {out?.footlineDeviationPx !== undefined && <> · 脚底偏差 {out.footlineDeviationPx.toFixed(1)}px</>}
                      {candidate.provenance?.modelId !== undefined && <> · {candidate.provenance.modelId}</>}
                    </div>
                    {(candidate.qaWarnings ?? []).length > 0 && (
                      <ul className="mt-1 flex flex-col gap-0.5 text-[10.5px]" style={{ color: 'var(--amber, #d9a441)' }}>
                        {(candidate.qaWarnings ?? []).map((warning) => (
                          <li key={warning}>⚠ {warning}</li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        data-media-review-approve={candidate.candidateId}
                        className="btn-pill ghost"
                        onClick={() => { void review(candidate.candidateId, job.jobId, 'approve'); }}
                      >
                        <CheckCircle2 size={11} />通过
                      </button>
                      <button
                        type="button"
                        data-media-review-reject={candidate.candidateId}
                        className="btn-pill ghost"
                        onClick={() => { void review(candidate.candidateId, job.jobId, 'reject'); }}
                      >
                        <XCircle size={11} />否决
                      </button>
                      <button
                        type="button"
                        data-media-register={candidate.candidateId}
                        className="btn-pill primary"
                        disabled={!canRegister}
                        title={canRegister ? '注册为桌宠动作' : '需先人工通过'}
                        onClick={() => { void registerCandidate(candidate); }}
                      >
                        注册为动作
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
