/**
 * Whale Isle V2 「V2 生命中枢」（V2-P1-05）
 * 全量对接 P1 真实 IPC：
 *   - 12 域 CharacterCore + LifeRuntime 活动切换 + 目标/约定写入
 *   - VoiceProvider 实测状态 + 独立 VoiceIdentity + 多轨 AudioMixer + 口型包络预览
 *   - 四级诚实额度矩阵（严禁编造未知余额）
 *   - 五类记忆查询 + 模糊印象归纳 + 级联真删除（Self 保护 + 无明文审计）
 *   - P2/P3 未实现能力以 StageBadge 诚实标注阶段状态，不放假按钮
 */
import { useCallback, useEffect, useState } from 'react';
import { LiveEngagementConfigSchema, type LiveEngagementConfig } from '@workbench/shared-protocol';
import { toast } from 'sonner';
import {
  Activity,
  AudioLines,
  Brain,
  Compass,
  Database,
  Gamepad2,
  Gauge,
  Hand,
  KeyRound,
  Layers,
  Monitor,
  Music2,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { DouyinBrowseEvidence, DouyinFeedKind, DouyinFeedSelection } from '@workbench/character-core';

/** 仅展示用的流标签；不从 character-core 值导入，避免把主进程 Node 依赖打进渲染包 */
const DOUYIN_FEED_KINDS = ['public', 'recommended', 'following'] as const satisfies readonly DouyinFeedKind[];
const DOUYIN_FEED_LABELS: Record<DouyinFeedKind, string> = {
  public: '公开精选',
  recommended: '推荐',
  following: '关注',
};
import type {
  AudioMixerSnapshot,
  BlenderToolchainStatus,
  BrowserComputerSnapshot,
  BrowserTaskOutcome,
  BrowseSession,
  CharacterCoreSnapshot,
  CoopModCompatibilityReport,
  CoopRuntimeSnapshot,
  LifeActivityKind,
  LiveRuntimeSnapshot,
  MemoryCategory,
  MemoryDeletionAudit,
  PerformanceSnapshot,
  ProviderQuotaMatrix,
  ProviderQuotaReport,
  SingProviderStatus,
  SocialPlatformCapabilityEntry,
  SocialPlatformId,
  SocialAutostartSnapshot,
  SocialCommentHistory,
  SocialCommentActionStatus,
  StageBackendKind,
  StageRuntimeSnapshot,
  VoiceProviderStatus,
} from '@workbench/shared-protocol';
import type { DirectorBridge, V2MemoryQueryResult } from '../bridge';
import { PageHead } from '../shell/page-head';
import { EmptyIllustration } from '../shell/empty-illustration';
import { LicenseBadge, SonarRing, StageBadge } from '../v2/signature-widgets';

const ACTIVITIES: Array<{ mode: LifeActivityKind; label: string }> = [
  { mode: 'companion', label: '桌面陪伴' },
  { mode: 'gaming', label: '游戏共玩' },
  { mode: 'creative', label: '创作思考' },
  { mode: 'resting', label: '静息睡眠' },
];

const MEMORY_CATEGORIES: Array<{ id: MemoryCategory; label: string }> = [
  { id: 'working', label: '工作记忆 Working' },
  { id: 'episodic', label: '情景 Episodic' },
  { id: 'semantic', label: '语义 Semantic' },
  { id: 'relational', label: '关系 Relational' },
  { id: 'self', label: '自我 Self（受保护）' },
];

const DEFAULT_QUOTA_PROVIDERS = [
  'deepseek-official',
  'kimi-moonshot',
  'minimax',
  'openrouter',
  'siliconflow',
  'opencode-go',
  'ollama-local',
  'openai',
];

function formatQuotaMetric(report: ProviderQuotaReport): string {
  if (!report.queryable) return '未知（该供应商无查询接口，绝不编造）';
  const parts: string[] = [];
  if (report.balance !== null) {
    const cur = report.balance.currency ?? '';
    if (report.balance.remaining !== null) parts.push(`剩余 ${cur}${report.balance.remaining}`);
    else if (report.balance.total !== null) parts.push(`总额 ${cur}${report.balance.total}`);
  }
  for (const w of report.windows) {
    if (w.remainingPercent !== null) parts.push(`${w.label}: 余 ${w.remainingPercent}%`);
    else if (w.usedPercent !== null) parts.push(`${w.label}: 已用 ${w.usedPercent}%`);
  }
  return parts.length > 0 ? parts.join(' · ') : report.summary;
}

function LiveEngagementSettings(): React.JSX.Element {
  const [draft, setDraft] = useState<LiveEngagementConfig | null>(null);
  const [state, setState] = useState<LiveRuntimeSnapshot | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let disposed = false;
    void window.directorBridge.prefsGet().then((prefs) => {
      if (!disposed) setDraft(LiveEngagementConfigSchema.parse(prefs.liveEngagement));
    }).catch(() => { if (!disposed) setMessage('配置读取失败，请重新进入本页。'); });
    const refresh = (): void => {
      void window.directorBridge.v2LiveSnapshot().then((snapshot) => { if (!disposed) setState(snapshot); })
        .catch(() => { if (!disposed) setState(null); });
    };
    refresh();
    const timer = window.setInterval(refresh, 1500);
    return () => { disposed = true; window.clearInterval(timer); };
  }, []);
  if (!draft) return <p role="status">{message || '正在读取直播互动设置…'}</p>;
  const patch = (update: Partial<LiveEngagementConfig>): void => { setDraft({ ...draft, ...update }); setMessage(''); };
  const validation = LiveEngagementConfigSchema.safeParse(draft);
  const progress = state?.obsStage.engagement;
  const save = async (): Promise<void> => {
    if (!validation.success) return;
    setSaving(true);
    try {
      await window.directorBridge.prefsSet({ liveEngagement: validation.data });
      const stored = LiveEngagementConfigSchema.parse((await window.directorBridge.prefsGet()).liveEngagement);
      if (JSON.stringify(stored) !== JSON.stringify(validation.data)) throw new Error('设置未保存，请检查输入后重试');
      setState(await window.directorBridge.v2LiveSnapshot());
      setMessage('已保存，本场立即生效；进度与冷却保持。');
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setSaving(false); }
  };
  return (
    <section className="inset space-y-3 p-3 text-xs" data-live-engagement-settings>
      <h3 className="text-sm font-semibold">直播互动编排</h3>
      <p style={{ color: 'var(--text-2)' }}>默认关闭。只消费本场关注、礼物与点赞事件；气泡不抢语音，点歌须过版权门禁，当前切片不自动真唱。</p>
      <label className="flex min-h-8 items-center gap-2"><input type="checkbox" data-engagement-enabled checked={draft.enabled} onChange={(e) => patch({ enabled: e.target.checked })} />启用互动规则与 OBS 挂件</label>
      <div className="flex flex-wrap gap-3">
        {([['showRules', '规则卡'], ['showLikeGoal', '点赞进度'], ['showLeaderboard', '投喂榜']] as const).map(([field, text]) => (
          <label key={field} className="flex min-h-8 items-center gap-2"><input type="checkbox" checked={draft[field]} onChange={(e) => patch({ [field]: e.target.checked })} />{text}</label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">点赞目标<input className="input w-full" type="number" min="1" max="1000000000" data-engagement-goal value={draft.likeGoal} onChange={(e) => patch({ likeGoal: e.target.valueAsNumber })} /></label>
        <label className="space-y-1">点赞重置周期<select className="input w-full" value={draft.resetAfterMs} onChange={(e) => patch({ resetAfterMs: Number(e.target.value) })}><option value="0">每场重置</option><option value="3600000">每小时</option><option value="86400000">每 24 小时</option></select></label>
        <label className="space-y-1">投喂榜口径<select className="input w-full" data-engagement-metric value={draft.leaderboardMetric} onChange={(e) => patch({ leaderboardMetric: e.target.value === 'value' ? 'value' : 'count' })}><option value="count">份心意（礼物份数）</option><option value="value">币值（事件合计标价）</option></select></label>
        <label className="space-y-1">榜单人数<input className="input w-full" type="number" min="1" max="10" value={draft.topN} onChange={(e) => patch({ topN: e.target.valueAsNumber })} /></label>
        <label className="space-y-1">全局最短间隔（秒）<input className="input w-full" type="number" min="1" max="300" value={draft.globalCooldownMs / 1000} onChange={(e) => patch({ globalCooldownMs: e.target.valueAsNumber * 1000 })} /></label>
      </div>
      <details>
        <summary className="cursor-pointer py-2">编辑触发规则与表演</summary>
        <div className="space-y-3">
          {draft.rules.map((rule, index) => {
            const updateRule = (update: Partial<typeof rule>): void => patch({ rules: draft.rules.map((item, i) => i === index ? { ...item, ...update } : item) });
            return <fieldset key={rule.id} className="space-y-2 rounded-lg border p-3" style={{ borderColor: 'var(--stroke)' }}>
              <legend>{rule.trigger === 'follow' ? '关注' : rule.trigger === 'gift' ? '礼物' : rule.trigger === 'gift_cumulative' ? '累计礼物（本场）' : '点赞目标'}</legend>
              <label className="flex min-h-8 items-center gap-2"><input type="checkbox" checked={rule.enabled} onChange={(e) => updateRule({ enabled: e.target.checked })} />启用此规则</label>
              <label className="block">触发类型<select className="input w-full" data-engagement-rule-trigger={rule.id} value={rule.trigger} onChange={(e) => { const trigger = e.target.value as typeof rule.trigger; updateRule(trigger === 'gift_cumulative' && rule.minGiftValue < 1 ? { trigger, minGiftValue: 1 } : { trigger }); }}><option value="follow">关注</option><option value="gift">单次礼物</option><option value="gift_cumulative">累计礼物（本场每位观众首次达标）</option><option value="like_goal">点赞目标</option></select></label>
              {rule.trigger === 'gift' && <label className="block">单次合计币值下限（0 = 任意礼物）<input className="input w-full" type="number" min="0" max="1000000" value={rule.minGiftValue} onChange={(e) => updateRule({ minGiftValue: e.target.valueAsNumber })} /></label>}
              {rule.trigger === 'gift_cumulative' && <label className="block">本场累计币值门槛（每位观众首次达到后触发一次）<input className="input w-full" type="number" min="1" max="1000000" data-engagement-cumulative-threshold={rule.id} value={rule.minGiftValue} onChange={(e) => updateRule({ minGiftValue: e.target.valueAsNumber })} /></label>}
              <label className="block">同人冷却（秒）<input className="input w-full" type="number" min="1" max="86400" value={rule.cooldownMs / 1000} onChange={(e) => updateRule({ cooldownMs: e.target.valueAsNumber * 1000 })} /></label>
              <label className="block">表演类型<select className="input w-full" value={rule.action.type} onChange={(e) => updateRule({ action: e.target.value === 'song_request' ? { type: 'song_request', title: '小鲸原创欢迎曲' } : { type: 'bubble', text: '谢谢大家的陪伴！' } })}><option value="bubble">感谢气泡</option><option value="song_request">提交点歌请求（须授权）</option></select></label>
              <label className="block">{rule.action.type === 'bubble' ? '气泡台词' : '点歌曲名'}<input className="input w-full" maxLength={120} value={rule.action.type === 'bubble' ? rule.action.text : rule.action.title} onChange={(e) => updateRule({ action: rule.action.type === 'bubble' ? { type: 'bubble', text: e.target.value } : { type: 'song_request', title: e.target.value } })} /></label>
            </fieldset>;
          })}
        </div>
      </details>
      <p style={{ color: 'var(--text-2)' }}>使用确定性规则文案；请勿填写概率诱导、抽奖、未成年人消费或刷量引导内容。币值为事件标价，不是结算到账。</p>
      {!validation.success && <p role="alert">配置无效：{validation.error.issues[0]?.message}</p>}
      <button type="button" className="btn-pill primary" data-engagement-save disabled={saving || !validation.success} onClick={() => void save()}>{saving ? '保存中…' : '保存互动设置'}</button>
      <p role="status">{message}</p>
      {progress && <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--stroke)' }} data-engagement-preview>
        <p>{state?.active ? state.adapter.platform === 'local_replay' ? '[SIMULATION] 本地回放' : '本场事件' : '未开播'} · {progress.config.enabled ? '互动已启用' : '互动已关闭'}</p>
        <p className="mono">点赞 {progress.likes.toLocaleString()} / {progress.config.likeGoal.toLocaleString()} {progress.goalReached ? '· 目标已达成' : ''}</p>
        <progress aria-label="本周期点赞进度" value={Math.min(progress.likes, progress.config.likeGoal)} max={progress.config.likeGoal} style={{ width: '100%', accentColor: 'var(--accent)' }} />
        <ul className="space-y-1">{progress.ruleCards.map((rule) => <li key={rule.id}>{rule.text}</li>)}</ul>
        <p>投喂榜：{progress.leaderboard.length ? progress.leaderboard.map((donor) => `${donor.rank}. ${donor.nickname} ${donor[progress.config.leaderboardMetric]}${progress.config.leaderboardMetric === 'count' ? '份' : '币'}`).join('；') : '尚无礼物事件'}</p>
        <p style={{ color: 'var(--text-2)' }}>OBS 页面沿用「OBS 透明挂件 → 复制 OBS 源地址」，三张卡在开播且启用后可见。</p>
      </div>}
    </section>
  );
}

export function LifeConsoleView({
  snapshot,
  onSnapshotChanged,
}: {
  snapshot: CharacterCoreSnapshot | null;
  onSnapshotChanged: () => Promise<void>;
}): React.JSX.Element {
  const [storageInfo, setStorageInfo] = useState<{ ok: boolean; engine: string; schemaVersion: string | null; integrity: string } | null>(null);
  const [voiceProviders, setVoiceProviders] = useState<VoiceProviderStatus[]>([]);
  const [mixer, setMixer] = useState<AudioMixerSnapshot | null>(null);
  const [lipCount, setLipCount] = useState<number | null>(null);
  const [quotaMatrix, setQuotaMatrix] = useState<ProviderQuotaMatrix | null>(null);
  const [quotaLoading, setQuotaLoading] = useState(false);

  const [goalDraft, setGoalDraft] = useState('');
  const [commitDraft, setCommitDraft] = useState('');

  const [memQuery, setMemQuery] = useState('');
  const [memFilter, setMemFilter] = useState<MemoryCategory | 'all'>('all');
  const [memHits, setMemHits] = useState<V2MemoryQueryResult['hits']>([]);
  const [memAddCategory, setMemAddCategory] = useState<MemoryCategory>('episodic');
  const [memAddText, setMemAddText] = useState('');
  const [audits, setAudits] = useState<MemoryDeletionAudit[]>([]);
  const [busy, setBusy] = useState(false);

  // V2-P3-01 表演总控 & 2D/Live2D/VRM/OBS StageRuntime 实时状态
  const [perfSnap, setPerfSnap] = useState<PerformanceSnapshot | null>(null);
  const [stageSnap, setStageSnap] = useState<StageRuntimeSnapshot | null>(null);
  const [singBackends, setSingBackends] = useState<SingProviderStatus[]>([]);
  // V2-P2 创作工坊 & 联机协作实时基数
  const [p2Summary, setP2Summary] = useState<{
    blender: BlenderToolchainStatus | null;
    bibleCount: number;
    assetCount: number;
    coopRoom: CoopRuntimeSnapshot | null;
    compatReport: CoopModCompatibilityReport | null;
  }>({ blender: null, bibleCount: 0, assetCount: 0, coopRoom: null, compatReport: null });
  const [liveSnap, setLiveSnap] = useState<LiveRuntimeSnapshot | null>(null);
  // V2-P3-03 受控 Browser Use / Computer Use
  const [autoSnap, setAutoSnap] = useState<BrowserComputerSnapshot | null>(null);
  const [lastBrowserOutcome, setLastBrowserOutcome] = useState<BrowserTaskOutcome | null>(null);
  const [acctDraft, setAcctDraft] = useState({ characterId: 'char_xiaojing', platform: 'bilibili', username: '', secret: '' });
  // V2-P3-04E：Digital Life L1 社区只读浏览
  const [socialSnap, setSocialSnap] = useState<Awaited<ReturnType<DirectorBridge['v2SocialSnapshot']>> | null>(null);
  const [commentDay, setCommentDay] = useState(() => {
    const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [commentOffset, setCommentOffset] = useState(0);
  const [commentHistory, setCommentHistory] = useState<SocialCommentHistory | null>(null);
  const [commentError, setCommentError] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentVideoUrl, setCommentVideoUrl] = useState('');
  // 只轮询本机状态；此处不加载抖音、不触发模型或发送。
  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        const [snapshot, history] = await Promise.all([
          window.directorBridge.v2SocialSnapshot(),
          window.directorBridge.v2SocialCommentHistory({ dayKey: commentDay, offset: commentOffset, limit: 25 }),
        ]);
        if (!cancelled) { setSocialSnap(snapshot); setCommentHistory(history); setCommentError(''); }
      } catch (error) { if (!cancelled) setCommentError(error instanceof Error ? error.message : String(error)); }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [commentDay, commentOffset]);
  const [socialDraft, setSocialDraft] = useState({ platform: 'bilibili' as SocialPlatformId, objective: '' });

  const loadAll = useCallback(async (): Promise<void> => {
    const [storage, providers, mix, auditRows, perfRes, blender, bibles, assets, coop, liveRes, auto, social] = await Promise.all([
      window.directorBridge.v2StorageCheck().catch(() => null),
      window.directorBridge.v2VoiceProviders().catch(() => []),
      window.directorBridge.v2VoiceMixerState().catch(() => null),
      window.directorBridge.v2MemoryDeletionAudits().catch(() => []),
      window.directorBridge.v2PerfSnapshot().catch(() => null),
      window.directorBridge.v23dToolchain().catch(() => null),
      window.directorBridge.v2BibleList().catch(() => []),
      window.directorBridge.v2AssetList().catch(() => []),
      window.directorBridge.v2CoopSnapshot().catch(() => null),
      window.directorBridge.v2LiveSnapshot().catch(() => null),
      window.directorBridge.v2AutoSnapshot().catch(() => null),
      window.directorBridge.v2SocialSnapshot().catch(() => null),
    ]);
    if (storage !== null) setStorageInfo(storage);
    setVoiceProviders(providers);
    if (mix !== null) setMixer(mix);
    setAudits(auditRows);
    if (perfRes !== null) {
      setPerfSnap(perfRes.performance);
      setStageSnap(perfRes.stage);
      setSingBackends(perfRes.singBackends);
    }
    if (liveRes !== null) setLiveSnap(liveRes);
    if (auto !== null) setAutoSnap(auto);
    if (social !== null) setSocialSnap(social);
    setP2Summary((prev) => ({
      ...prev,
      blender,
      bibleCount: bibles.length,
      assetCount: assets.length,
      coopRoom: coop,
    }));
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const refreshQuotas = async (): Promise<void> => {
    setQuotaLoading(true);
    try {
      const matrix = await window.directorBridge.v2ProviderQuotaMatrix({
        providerIds: DEFAULT_QUOTA_PROVIDERS,
        includeCli: true,
      });
      setQuotaMatrix(matrix);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '额度探针查询失败');
    } finally {
      setQuotaLoading(false);
    }
  };

  const handleSelectActivity = async (mode: LifeActivityKind): Promise<void> => {
    setBusy(true);
    try {
      const res = await window.directorBridge.v2SelectActivity({
        mode,
        reason: 'V2 生命中枢切换活动',
        source: 'user_command',
      });
      if (!res.accepted) {
        toast.warning(`活动切换被拒绝：${res.reason ?? '未知原因'}`);
      } else {
        toast.success(`已切换活动状态：${mode}`);
      }
      await onSnapshotChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleAddGoal = async (): Promise<void> => {
    const title = goalDraft.trim();
    if (title === '') return;
    setBusy(true);
    try {
      await window.directorBridge.v2AddGoal({ title, priority: 80, relatedActivity: 'companion' });
      setGoalDraft('');
      toast.success(`已添加目标：${title}`);
      await onSnapshotChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleAddCommitment = async (): Promise<void> => {
    const title = commitDraft.trim();
    if (title === '') return;
    setBusy(true);
    try {
      await window.directorBridge.v2AddCommitment({ partnerId: 'owner', partnerName: '主人', title });
      setCommitDraft('');
      toast.success(`已记下约定：${title}`);
      await onSnapshotChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleStartTestBgm = async (): Promise<void> => {
    await window.directorBridge.v2VoiceTrackStart({
      trackId: 'bgm-console-preview',
      kind: 'bgm',
      label: 'V2 中枢伴奏轨',
      gain: 0.65,
    });
    setMixer(await window.directorBridge.v2VoiceMixerState());
    toast.success('已开启多轨 AudioMixer 伴奏轨');
  };

  const handleStopTestBgm = async (): Promise<void> => {
    await window.directorBridge.v2VoiceTrackStop('bgm-console-preview');
    setMixer(await window.directorBridge.v2VoiceMixerState());
    toast('已停止伴奏轨');
  };

  const handleLipPreview = async (): Promise<void> => {
    const res = await window.directorBridge.v2VoiceSynthesizePreview({
      text: '主人，这是 V2 多轨语音与口型包络测试。',
    });
    setLipCount(res.lipFrames.length);
    toast.success(`已生成 ${res.lipFrames.length} 帧口型包络（${res.providerKind}）`);
  };

  const runMemSearch = async (q = memQuery, cat = memFilter): Promise<void> => {
    const term = q.trim() === '' ? '小' : q.trim();
    const res = await window.directorBridge.v2MemoryQuery({
      query: term,
      ...(cat === 'all' ? {} : { categories: [cat] }),
      topN: 15,
      recordRecall: false,
    });
    setMemHits(res.hits);
  };

  const handleAddMemory = async (): Promise<void> => {
    const text = memAddText.trim();
    if (text === '') return;
    const res = await window.directorBridge.v2MemoryAdd({
      nodeType: 'event',
      category: memAddCategory,
      text,
      emotionWeight: 0.7,
    });
    if (res.ok) {
      setMemAddText('');
      setMemQuery(text);
      toast.success(`已写入 ${memAddCategory} 记忆节点`);
      await runMemSearch(text, memFilter);
    } else {
      toast.error(res.error ?? '写入失败');
    }
  };

  const handleHardDelete = async (nodeId: string): Promise<void> => {
    const res = await window.directorBridge.v2MemoryHardDelete({
      nodeId,
      reason: 'V2 中枢主动级联删除',
    });
    if (res.deleted) {
      toast.success(`已完成级联真删除（清理 ${res.deletedNodeIds?.length ?? 1} 个节点与审计归档）`);
      setMemHits((prev) => prev.filter((h) => h.id !== nodeId));
      setAudits(await window.directorBridge.v2MemoryDeletionAudits());
    } else {
      toast.warning(`删除被保护策略拦截：${res.blockedReason ?? '未知'}`);
    }
  };

  const handleConsolidate = async (): Promise<void> => {
    const res = await window.directorBridge.v2MemoryConsolidate({ minInteractions: 2 });
    toast.success(`模糊印象归纳完成：新增/更新 ${res.impressions.length} 条关系印象`);
  };

  const handleSwitchStageBackend = async (backend: StageBackendKind): Promise<void> => {
    const res = await window.directorBridge.v2StageSwitchBackend({ backend });
    if (!res.ok || !res.stage) {
      toast.error(res.error ?? '舞台维度切换失败');
      return;
    }
    setStageSnap(res.stage);
    toast.success(`已无缝切换至 ${backend}（保留角色与歌词状态）`);
  };

  const handleDemoSingAndDance = async (): Promise<void> => {
    const startRes = await window.directorBridge.v2PerfSingStart({
      request: {
        requestId: `ui-sing-${Date.now().toString(36)}`,
        characterId: snapshot?.identity.characterId ?? 'char_xiaojing',
        voiceProfileId: snapshot?.voiceIdentity.voiceProfileId ?? 'qiaopi_mengmei',
        mode: 'svs',
        channel: 'livestream_public',
        song: {
          songId: 'tidepaper-morning-song',
          title: '鲸屿晨雾',
          durationMs: 6000,
          accompanimentTrackPath: 'assets/audio/tide-accomp.wav',
          lyrics: [
            { index: 0, startMs: 0, endMs: 2200, primaryText: '潮汐漫过晨雾里的石阶', secondaryText: 'Tide laps gently across misty stone steps' },
            { index: 1, startMs: 2200, endMs: 6000, primaryText: '小鲸为你点亮海图的星光', secondaryText: 'Xiaojing lights up starlight on the sea chart' },
          ],
          rights: {
            songLicense: 'original_owned',
            accompanimentLicense: 'original_owned',
            lyricsLicense: 'original_owned',
            voiceModelAuthorized: true,
            voiceConsentSource: 'whale-isle-original',
          },
        },
      },
      danceRoutine: {
        routineId: 'tide-wave-dance',
        title: '晨汐挥手舞',
        durationMs: 6000,
        cues: [
          { cueId: 'cue-wave', atMs: 0, durationMs: 2200, poseId: 'wave_arms', vrmMotionTag: 'dance_wave', expressionId: 'happy' },
          { cueId: 'cue-spin', atMs: 2200, durationMs: 3800, poseId: 'spin_smile', vrmMotionTag: 'dance_spin', expressionId: 'singing' },
        ],
      },
    });
    if (!startRes.ok) {
      toast.error(startRes.error ?? '试演启动失败');
      return;
    }
    const ticked = await window.directorBridge.v2PerfTick(2500);
    setPerfSnap(ticked.performance);
    setStageSnap(ticked.stage);
    setMixer(ticked.performance.mixer);
    toast.success(`已同步唱跳与双语歌词（后端模式：${startRes.result?.backendMode ?? 'preview_guide_tone'}）`);
  };

  const handleTestNcBlock = async (): Promise<void> => {
    const res = await window.directorBridge.v2PerfSingStart({
      request: {
        requestId: `ui-nc-${Date.now().toString(36)}`,
        characterId: snapshot?.identity.characterId ?? 'char_xiaojing',
        voiceProfileId: snapshot?.voiceIdentity.voiceProfileId ?? 'qiaopi_mengmei',
        mode: 'svs',
        channel: 'livestream_public',
        song: {
          songId: 'nc-demo-song',
          title: '非商用曲目测试',
          durationMs: 3000,
          rights: {
            songLicense: 'dev_only_non_commercial',
            accompanimentLicense: 'original_owned',
            lyricsLicense: 'original_owned',
            voiceModelAuthorized: true,
            voiceConsentSource: 'test-consent',
          },
        },
      },
    });
    if (!res.ok) {
      toast.warning(`版权门禁已生效阻断：${res.result?.rightsCheck.reasons.join('；') ?? res.error ?? '禁止进入公开直播'}`);
    }
  };

  const handleStopPerformance = async (): Promise<void> => {
    const res = await window.directorBridge.v2PerfStop('ui_stop');
    setPerfSnap(res.performance);
    setStageSnap(res.stage);
    setMixer(res.performance.mixer);
    toast('表演已停演归零');
  };

  const handleScanCoopMods = async (): Promise<void> => {
    const res = await window.directorBridge.v2CoopModCompat();
    if (!res.ok || !res.report) {
      toast.warning(res.error ?? '未检测到星露谷 Mods 目录');
      return;
    }
    setP2Summary((prev) => ({ ...prev, compatReport: res.report ?? null }));
    toast.success(`星露谷 Mods 扫描完成：BWF ${res.report.bwfReady ? '就绪' : '缺件'} · 发现 ${res.report.hostModCount} 个 Mod`);
  };

  const refreshAuto = async (): Promise<void> => {
    setAutoSnap(await window.directorBridge.v2AutoSnapshot());
  };

  const handleRegisterAccount = async (): Promise<void> => {
    const { characterId, platform, username, secret } = acctDraft;
    if (characterId.trim() === '' || platform.trim() === '' || username.trim() === '' || secret.trim() === '') {
      toast.warning('请填写角色、平台、账号与凭据（凭据只在主进程加密保存）');
      return;
    }
    const registered = await window.directorBridge.v2AutoAccountRegister({
      characterId: characterId.trim(),
      platform: platform.trim(),
      username: username.trim(),
      plainSecret: secret,
    });
    setAcctDraft((prev) => ({ ...prev, secret: '', username: '' }));
    if (!registered.ok) {
      toast.error(registered.error ?? '账号写入失败');
      return;
    }
    const accountId = registered.entry?.accountId;
    if (accountId) {
      const profile = await window.directorBridge.v2AutoProfileEnsure({ characterId: characterId.trim(), accountId });
      if (!profile.ok) toast.error(profile.error ?? '隔离 Profile 创建失败');
    }
    await refreshAuto();
    toast.success(`账号已写入隔离库（${registered.entry?.maskedSecret ?? '••••'}），明文不会下行`);
  };

  const handleAcquireDesktopLease = async (): Promise<void> => {
    const res = await window.directorBridge.v2AutoLease({
      action: 'acquire',
      deviceId: 'host-primary',
      holderId: 'director-ui',
      characterId: snapshot?.identity.characterId ?? 'char_xiaojing',
      purpose: '中控台手动申请桌面租约',
    });
    await refreshAuto();
    if (!res.ok) toast.warning(`桌面租约申请被拒绝：${res.reason ?? '未知'}`);
    else toast.success(`已获得桌面独占租约：${res.lease?.leaseId ?? ''}`);
  };

  const handleSimulateHumanInput = async (): Promise<void> => {
    const res = await window.directorBridge.v2AutoInputSimulate('host-primary');
    await refreshAuto();
    toast(
      res.preemptedLease
        ? `已模拟用户物理输入：桌面租约 ${res.preemptedLease.leaseId} 被撤销（游戏租约不受影响）`
        : '已模拟用户物理输入：当前没有桌面租约可撤销',
    );
  };

  const handleDryRunInput = async (): Promise<void> => {
    const res = await window.directorBridge.v2AutoExecInput({
      leaseId: autoSnap?.activeLeases[0]?.leaseId ?? null,
      step: { kind: 'click', x: 10, y: 10, detail: '中控台 OS 输入 dry-run' },
    });
    await refreshAuto();
    toast(`OS 输入执行器：${res.code} · ${res.detail}`);
  };

  const handleRunBrowserRead = async (): Promise<void> => {
    const profile = autoSnap?.profiles[0];
    if (!profile) {
      toast.warning('请先注册账号并创建隔离 Profile');
      return;
    }
    const outcome = await window.directorBridge.v2AutoBrowserExec({
      taskId: `ui-read-${Date.now().toString(36)}`,
      characterId: profile.characterId,
      profileId: profile.profileId,
      url: 'https://example.com/',
      action: 'read',
    });
    setLastBrowserOutcome(outcome);
    await refreshAuto();
    toast[outcome.ok ? 'success' : 'warning'](
      outcome.ok ? `确定性读取完成：${outcome.runner.engine}` : `浏览器任务暂停：${outcome.pauseReason}`,
    );
  };

  const handleCompleteHandoff = async (handoffId: string): Promise<void> => {
    const res = await window.directorBridge.v2AutoHandoffComplete(handoffId, 'completed');
    await refreshAuto();
    if (!res.ok) toast.error(res.error ?? '交接单处理失败');
    else toast.success('已确认人类完成验证，Profile 恢复可用');
  };

  const handleP5Confirm = async (): Promise<void> => {
    const res = await window.directorBridge.v2AutoP5Confirm({
      taskId: 'ui-p5-demo',
      action: 'payment',
      url: 'https://example.com/checkout',
    });
    await refreshAuto();
    if (!res.ok || !res.token) toast.error(res.error ?? 'P5 令牌签发失败');
    else toast.success(`已签发一次性 P5 确认令牌（${Math.round(((res.expiresAt ?? 0) - Date.now()) / 1000)}s 内有效，单次消费）`);
  };

  const handlePurgeCharacter = async (): Promise<void> => {
    const characterId = snapshot?.identity.characterId ?? 'char_xiaojing';
    const res = await window.directorBridge.v2AutoCharacterPurge(characterId);
    await refreshAuto();
    toast.success(`已级联清理 ${characterId}：账号 ${res.accountsRemoved} 个 / Profile ${res.profilesRemoved} 个（租约审计保留）`);
  };

  const activeEmbodiment = snapshot?.embodiments.find((e) => e.active) ?? snapshot?.embodiments[0];
  const lastAutoRecord =
    socialSnap !== null && socialSnap.autostart.recent.length > 0
      ? socialSnap.autostart.recent[socialSnap.autostart.recent.length - 1]!
      : null;

  // ---- V2-P3-04E：Digital Life L1 社区只读浏览操作 ----
  const refreshSocial = async (): Promise<void> => {
    setSocialSnap(await window.directorBridge.v2SocialSnapshot().catch(() => null));
  };
  /** 自主发起开关：默认关闭；改完立即生效（宿主侧持久化到 v2-social-autostart.json） */
  const handleSocialAutostart = async (patch: { enabled?: boolean }): Promise<void> => {
    const res = await window.directorBridge.v2SocialAutostartSettings(patch);
    if (!res.ok) {
      toast.error(`设置未生效：${res.error ?? '未知原因'}`);
    } else {
      toast.success(patch.enabled === undefined ? '已更新自主发起设置' : patch.enabled ? '自主发起已开启' : '自主发起已关闭');
    }
    await refreshSocial();
  };
  const handleSocialPlan = async (): Promise<void> => {
    if (socialDraft.objective.trim() === '') {
      toast.error('先写清本次浏览目标（目标必填，禁止无目的漫游）');
      return;
    }
    const res = await window.directorBridge.v2SocialPlan({
      platform: socialDraft.platform,
      objective: socialDraft.objective.trim(),
    });
    if (res.ok) {
      toast.success('浏览会话已规划（L1 只读）');
      setSocialDraft((prev) => ({ ...prev, objective: '' }));
    } else {
      toast.error(`规划被拒：${res.error ?? '未知原因'}`);
    }
    await refreshSocial();
  };
  const handleSocialAction = async (action: 'start' | 'pause' | 'complete' | 'abort', sessionId: string): Promise<void> => {
    const res =
      action === 'start' ? await window.directorBridge.v2SocialStart(sessionId)
        : action === 'pause' ? await window.directorBridge.v2SocialPause(sessionId)
          : action === 'complete' ? await window.directorBridge.v2SocialComplete(sessionId)
            : await window.directorBridge.v2SocialAbort({ sessionId, reason: 'user_stopped' });
    if (!res.ok) toast.error(res.error ?? '操作失败');
    await refreshSocial();
  };
  const handleSocialCapabilityVerify = async (platform: SocialPlatformId): Promise<void> => {
    // 声明「已实测」：操作者声明刚人工实测过该平台 read_public（诚实口径：由人点，不由程序编）
    const res = await window.directorBridge.v2SocialCapabilityUpsert({
      platform,
      capability: 'read_public',
      channel: 'browser_ui',
      allowed: true,
      riskLevel: 'P2',
      lastVerifiedAt: Date.now(),
      notes: '中控台人工声明已实测',
    });
    if (res.ok) toast.success(`${platform} read_public 已标记实测`);
    await refreshSocial();
  };
  /** V2-P3-04H：抖音真实冒烟（真联网、只读公开页；通过后来源才会置真） */
  const handleDouyinSmoke = async (): Promise<void> => {
    const feed = socialSnap?.douyin.feed ?? 'public';
    toast.info(`正在真实读取抖音「${DOUYIN_FEED_LABELS[feed]}」公开内容（≥3 条，约 15–30 秒）…`);
    const res = await window.directorBridge.v2SocialDouyinSmoke({ limit: 5, feed });
    const evidence = res.evidence;
    if (res.ok) {
      const used = evidence?.usedFeed ?? feed;
      toast.success(
        used === feed
          ? `抖音「${DOUYIN_FEED_LABELS[feed]}」冒烟通过：读到 ${evidence?.itemsRead ?? 0} 条，来源已置为已实测`
          : `抖音冒烟只读到公开精选 ${evidence?.itemsRead ?? 0} 条；「${DOUYIN_FEED_LABELS[feed]}」未验证，来源保持未实测`,
      );
    } else {
      toast.error(`抖音冒烟未通过：${res.error ?? evidence?.failureReason ?? '未知原因'}`);
    }
    await refreshSocial();
  };
  /** 只切换首选流；未验证就如实显示，不拿公开精选兜底结果冒充个性化已验证 */
  const handleDouyinFeedChange = async (feed: DouyinFeedKind): Promise<void> => {
    const res = await window.directorBridge.v2SocialDouyinFeed({ feed });
    if (!res.ok) toast.error(res.error ?? '切换抖音信息流失败');
    else if (!res.feedVerified) {
      toast.info(`已切到「${DOUYIN_FEED_LABELS[feed]}」；该流尚未通过真实冒烟，来源保持未实测`);
    }
    await refreshSocial();
  };
  /** V2-P3-04H：需要登录时才开可见窗，由 owner 亲手扫码；不代填密码、不导出凭据 */
  const handleDouyinLogin = async (): Promise<void> => {
    const res = await window.directorBridge.v2SocialDouyinLogin();
    if (res.ok) toast.success('已打开独立 Profile 登录窗，请用抖音 App 扫码（登录态只留本机）');
    else toast.error(res.error ?? '打开登录窗失败');
    await refreshSocial();
  };

  const handleCommentToggle = async (): Promise<void> => {
    setCommentBusy(true);
    try {
      const result = await window.directorBridge.v2SocialCommentSettings({ enabled: !socialSnap?.douyin.comments.settings.enabled });
      if (!result.ok) toast.error(result.error ?? '评论设置失败');
      await refreshSocial();
    } catch (error) { toast.error(String(error)); } finally { setCommentBusy(false); }
  };
  const handleCommentVerify = async (): Promise<void> => {
    setCommentBusy(true);
    try {
      const result = await window.directorBridge.v2SocialCommentVerify({ url: commentVideoUrl.trim() });
      if (result.ok) toast.success('真实单条评论回读确认，评论能力已验证');
      else toast.error(result.error ?? result.action?.reason ?? '没有确认发送成功');
      await refreshSocial();
      setCommentHistory(await window.directorBridge.v2SocialCommentHistory({ dayKey: commentDay, offset: commentOffset, limit: 25 }));
    } catch (error) { toast.error(String(error)); } finally { setCommentBusy(false); }
  };
  const commentStatusLabels: Record<SocialCommentActionStatus, string> = {
    pending: '等待回执', sent: '已确认发送', failed: '失败并暂停', skipped: '已跳过', uncertain: '结果不确定 · 不重发',
  };

  return (
    <div data-v2-life-console className="wb-page space-y-4 rise">
      <PageHead
        eyebrow="此刻 · 生命中枢"
        eyebrowIcon={Compass}
        title={<>{snapshot?.identity.displayName ?? '小鲸'} · 数字生命与统一舞台</>}
        description={(
          <>
            12 域单一事实源（活动：<b style={{ color: 'var(--text-1)' }}>{snapshot?.activityState.mode ?? 'companion'}</b> ·
            情绪：<b style={{ color: 'var(--text-1)' }}>{snapshot?.emotion.label ?? '平静'}</b> ·
            驱动：<b style={{ color: 'var(--text-1)' }}>{snapshot?.motivation.reason ?? '桌面陪伴'}</b>）—— 全量直连 Electron 主进程，无虚假数值。
          </>
        )}
        meta={(
          <>
            <SonarRing
              expression={snapshot?.activityState.expression ?? 'idle'}
              halted={snapshot?.activityState.halted ?? false}
              size={22}
            />
            <span className="mono pill">{snapshot?.identity.characterId ?? 'char_xiaojing'}</span>
            {activeEmbodiment && <LicenseBadge scope={activeEmbodiment.licenseScope} compact />}
            {storageInfo && (
              <span className={`pill mono ${storageInfo.ok ? 'pill-green' : 'pill-red'}`} style={{ fontSize: 10 }}>
                <Database size={10} />
                {storageInfo.engine} · v{storageInfo.schemaVersion ?? '?'} · {storageInfo.integrity}
              </span>
            )}
          </>
        )}
        actions={(
          <button
            type="button"
            className="btn-pill ghost"
            onClick={() => { void onSnapshotChanged(); void loadAll(); }}
          >
            <RefreshCw size={12} />刷新全舱
          </button>
        )}
      />

      {/* Grid 1: CharacterCore & LifeRuntime + Multi-Track Voice */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3 px-5 py-4" data-v2-character-section>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <Sparkles size={14} style={{ color: 'var(--blue)' }} />
              12 域 CharacterCore 与 LifeRuntime
            </h2>
            <span className="mono text-[11px]" style={{ color: 'var(--text-3)' }}>
              主脑绑定：{snapshot?.activityState.activeModelRef ?? '未绑定'}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ACTIVITIES.map((act) => {
              const active = snapshot?.activityState.mode === act.mode;
              return (
                <button
                  key={act.mode}
                  type="button"
                  data-v2-activity={act.mode}
                  disabled={busy}
                  onClick={() => void handleSelectActivity(act.mode)}
                  className={`pill cursor-pointer ${active ? 'pill-blue' : ''}`}
                >
                  <Activity size={10} />
                  <span>{act.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {/* Goals */}
            <div className="inset min-w-0 space-y-2 p-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>活跃目标栈（Goals）</span>
                <span className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>
                  {snapshot?.goals.length ?? 0} 条
                </span>
              </div>
              <div className="flex gap-1.5">
                <input
                  data-v2-goal-input
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void handleAddGoal(); }}
                  placeholder="新增小鲸目标…"
                  className="min-w-0 flex-1 rounded-lg px-2.5 py-1 text-xs outline-none"
                  style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
                />
                <button
                  type="button"
                  data-v2-goal-add
                  disabled={busy}
                  onClick={() => void handleAddGoal()}
                  className="btn-pill primary"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                >
                  <Plus size={11} />添加
                </button>
              </div>
              <div className="max-h-36 min-w-0 space-y-1 overflow-y-auto overflow-x-hidden">
                {(snapshot?.goals ?? []).slice(-6).reverse().map((g) => (
                  <div key={g.goalId} data-v2-goal-item className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-[11px]" style={{ background: 'var(--surface)', border: '1px solid var(--stroke)' }}>
                    <span className="min-w-0 flex-1 truncate font-medium" title={g.title}>{g.title}</span>
                    <span className="mono shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px]" style={{ color: 'var(--text-3)', background: 'var(--inset)', whiteSpace: 'nowrap' }}>{g.status}</span>
                  </div>
                ))}
                {(snapshot?.goals.length ?? 0) === 0 && (
                  <p className="text-[11px]" style={{ color: 'var(--text-3)' }}>尚无长期/短期目标</p>
                )}
              </div>
            </div>

            {/* Commitments */}
            <div className="inset min-w-0 space-y-2 p-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>主仆约定账本（Commitments）</span>
                <span className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>
                  {snapshot?.commitments.length ?? 0} 条
                </span>
              </div>
              <div className="flex gap-1.5">
                <input
                  data-v2-commitment-input
                  value={commitDraft}
                  onChange={(e) => setCommitDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void handleAddCommitment(); }}
                  placeholder="新增共同约定…"
                  className="min-w-0 flex-1 rounded-lg px-2.5 py-1 text-xs outline-none"
                  style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
                />
                <button
                  type="button"
                  data-v2-commitment-add
                  disabled={busy}
                  onClick={() => void handleAddCommitment()}
                  className="btn-pill ghost"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                >
                  <Plus size={11} />记下
                </button>
              </div>
              <div className="max-h-36 min-w-0 space-y-1 overflow-y-auto overflow-x-hidden">
                {(snapshot?.commitments ?? []).slice(-6).reverse().map((c) => (
                  <div key={c.commitmentId} data-v2-commitment-item className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-[11px]" style={{ background: 'var(--surface)', border: '1px solid var(--stroke)' }}>
                    <span className="min-w-0 flex-1 truncate font-medium" title={c.title}>{c.title}</span>
                    <span className="mono shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px]" style={{ color: 'var(--text-3)', background: 'var(--inset)', whiteSpace: 'nowrap' }}>{c.status}</span>
                  </div>
                ))}
                {(snapshot?.commitments.length ?? 0) === 0 && (
                  <p className="text-[11px]" style={{ color: 'var(--text-3)' }}>尚无已登记约定</p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* VoiceProvider & Multi-Track AudioMixer */}
        <section className="card space-y-3 px-5 py-4" data-v2-voice-section>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <AudioLines size={14} style={{ color: 'var(--green)' }} />
              VoiceIdentity · 多轨 AudioMixer · 口型同步
            </h2>
            <span className="mono pill" style={{ fontSize: 10 }}>
              声线 {snapshot?.voiceIdentity.voiceProfileId ?? 'qiaopi_mengmei'}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {voiceProviders.map((vp) => (
              <span
                key={vp.kind}
                className={`pill mono ${vp.available && !vp.degraded ? 'pill-green' : vp.available ? 'pill-amber' : ''}`}
                style={{ fontSize: 10 }}
                title={vp.detail}
              >
                {vp.kind} ({vp.quality}{vp.available ? '' : ' · 未就绪'})
              </span>
            ))}
          </div>

          <div className="inset space-y-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                活跃音轨：<b>{mixer?.tracks.length ?? 0}</b> · 自动压低（Ducking）：
                <b>{mixer?.duckingActive ? '生效中' : '待命'}</b>
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-v2-mixer-start-bgm
                  onClick={() => void handleStartTestBgm()}
                  className="btn-pill green"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                >
                  <Play size={10} />启伴奏轨
                </button>
                <button
                  type="button"
                  data-v2-mixer-stop-bgm
                  onClick={() => void handleStopTestBgm()}
                  className="btn-pill ghost"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                >
                  <Square size={10} />停伴奏轨
                </button>
                <button
                  type="button"
                  data-v2-lip-preview
                  onClick={() => void handleLipPreview()}
                  className="btn-pill violet"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                >
                  口型包络预览{lipCount !== null ? ` (${lipCount}帧)` : ''}
                </button>
              </div>
            </div>
            {(mixer?.tracks ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {mixer!.tracks.map((t) => (
                  <span key={t.trackId} data-v2-mixer-track={t.trackId} className="pill pill-blue mono" style={{ fontSize: 10 }}>
                    {t.kind} · {t.label} · 路由 {t.outputDeviceId}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <StageBadge stage="P3" label="统一舞台与导唱已接线 · 待实机神经歌声与3D画布" />
            <StageBadge stage="P2" label="创作工坊与人机联机已接线 · 待实机客户端" />
            <StageBadge stage="P4" label="Social L2→L3 社区发布未开启" />
          </div>
        </section>
      </div>

      {/* Section B2: V2-P3-01 PerformanceDirector & Unified 2D/Live2D/VRM Stage + P2 Studio/Coop */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3 px-5 py-4" data-v2-perf-section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <Music2 size={14} style={{ color: 'var(--accent)' }} />
              统一表演舞台（SingEngine SVS/SVC · 双语歌词 · 2D/Live2D/VRM）
            </h2>
            <span className="pill mono" style={{ fontSize: 10 }}>
              舞台模式：{perfSnap?.mode ?? 'idle'} · 渲染：{stageSnap?.activeBackend ?? 'desktop-2d'}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['desktop-2d', 'live2d', 'vrm-3d', 'obs-stage'] as const).map((backend) => {
              const active = stageSnap?.activeBackend === backend;
              return (
                <button
                  key={backend}
                  type="button"
                  data-v2-stage-backend={backend}
                  onClick={() => void handleSwitchStageBackend(backend)}
                  className={`pill cursor-pointer mono ${active ? 'pill-blue' : ''}`}
                  style={{ fontSize: 10.5 }}
                >
                  <Layers size={10} />
                  <span>{backend}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-v2-perf-demo-sing
              onClick={() => void handleDemoSingAndDance()}
              className="btn-pill primary"
              style={{ padding: '4.5px 12px', fontSize: 11.5 }}
            >
              <Play size={11} />试演原创唱跳 + 双语歌词
            </button>
            <button
              type="button"
              data-v2-perf-nc-test
              onClick={() => void handleTestNcBlock()}
              className="btn-pill ghost"
              style={{ padding: '4.5px 11px', fontSize: 11 }}
            >
              测试 NC 直播版权拦截
            </button>
            <button
              type="button"
              data-v2-perf-stop
              onClick={() => void handleStopPerformance()}
              className="btn-pill ghost"
              style={{ padding: '4.5px 11px', fontSize: 11 }}
            >
              <Square size={10} />停演归零
            </button>
          </div>

          <div className="inset space-y-1.5 p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {singBackends.map((b) => (
                <span key={b.mode} className="pill mono" style={{ fontSize: 10 }} title={b.detail}>
                  {b.mode.toUpperCase()}: {b.backend}
                </span>
              ))}
              {stageSnap?.devWatermarkActive && (
                <span className="pill pill-amber mono" style={{ fontSize: 10 }}>DEV 水印保护激活</span>
              )}
            </div>
            {perfSnap?.lyrics.activeLine ? (
              <div className="pt-1">
                <div className="wb-display text-sm" style={{ color: 'var(--text-1)' }}>
                  {perfSnap.lyrics.activeLine.primaryText}
                </div>
                {perfSnap.lyrics.activeLine.secondaryText && (
                  <div className="wb-serif-quote text-[11.5px]">{perfSnap.lyrics.activeLine.secondaryText}</div>
                )}
              </div>
            ) : (
              <div className="text-[11px]" style={{ color: 'var(--text-3)' }}>
                当前未在唱歌：可点击「试演原创唱跳」或切换 2D/Live2D/VRM/OBS 化身检验跨维度状态保留。
              </div>
            )}
          </div>
        </section>

        <section className="card space-y-3 px-5 py-4" data-v2-p2-summary>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <Wand2 size={14} style={{ color: 'var(--sea, var(--blue))' }} />
              创作工坊资产与星露谷联机协作态势（V2-P2 实盘数据）
            </h2>
            <button
              type="button"
              data-v2-coop-compat-btn
              onClick={() => void handleScanCoopMods()}
              className="btn-pill ghost"
              style={{ padding: '4px 10px', fontSize: 11 }}
            >
              <Gamepad2 size={11} />扫描本机联机 Mods
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="inset p-2.5">
              <div className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>Character Bible</div>
              <div className="wb-display text-lg">{p2Summary.bibleCount}</div>
            </div>
            <div className="inset p-2.5">
              <div className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>十态 AssetRegistry</div>
              <div className="wb-display text-lg">{p2Summary.assetCount}</div>
            </div>
            <div className="inset p-2.5">
              <div className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>Blender 3D 工具链</div>
              <div className="mono mt-1 text-[11px]" style={{ color: p2Summary.blender?.available ? 'var(--green)' : 'var(--amber)' }}>
                {p2Summary.blender?.available ? '已安装就绪' : '本机未安装'}
              </div>
            </div>
          </div>

          <div className="inset space-y-1 p-3 text-[11.5px]" style={{ color: 'var(--text-2)' }}>
            <div>
              联机房间：<b>{p2Summary.coopRoom?.roomId ?? '待开房'}</b> · 状态：<b>{p2Summary.coopRoom?.status ?? 'idle'}</b>
            </div>
            {p2Summary.compatReport ? (
              <div>
                本机 Mods 预检：BWF {p2Summary.compatReport.bwfReady ? '就绪' : '缺失'} ·
                已安装 {p2Summary.compatReport.hostModCount} 个 Mod · 可联机：{p2Summary.compatReport.canStartCoop ? '是' : '否'}
              </div>
            ) : (
              <div style={{ color: 'var(--text-3)' }}>
                点击「扫描本机联机 Mods」读取本地星露谷 SMAPI Mods 目录兼容性。
              </div>
            )}
          </div>

          <LiveEngagementSettings />
          <div className="inset space-y-2 p-3 text-[11.5px]" data-v2-live-section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold" style={{ color: 'var(--text-1)' }}>
                V2-P3-02 直播中控：{liveSnap?.active ? `${liveSnap.adapter.platform} · ${liveSnap.adapter.connectionState}` : '未开播'}
              </span>
              <span className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>
                场次摘要 {liveSnap?.summaryCount ?? 0} · 拦截点歌 {liveSnap?.blockedSongLog.length ?? 0}
              </span>
            </div>
            {!liveSnap?.active && (
              <div className="flex flex-col items-center gap-1.5 py-2 text-center">
                <EmptyIllustration name="live-offline" alt="尚未开播" width={140} />
                <span className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>未开播：可先开本地回放会话；真实平台流需要先完成授权配置。</span>
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {!liveSnap?.active ? (
                <button
                  type="button"
                  data-v2-live-start
                  onClick={() => void window.directorBridge.v2LiveSessionStart({ platform: 'local_replay', roomId: 'tide-room-1' }).then((r) => {
                    if (r.snapshot) setLiveSnap(r.snapshot);
                    void onSnapshotChanged();
                    toast.success('已开启本地回放直播会话（SIMULATION）');
                  })}
                  className="btn-pill primary"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                >开启直播中控</button>
              ) : (
                <button
                  type="button"
                  data-v2-live-end
                  onClick={() => void window.directorBridge.v2LiveSessionEnd('manual_end').then((r) => {
                    if (r.snapshot) setLiveSnap(r.snapshot);
                    void onSnapshotChanged();
                    toast.success(`已下播并归档场次摘要（共 ${r.summary?.totalEvents ?? 0} 条事件）`);
                  })}
                  className="btn-pill ghost"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                >下播归档</button>
              )}
              <button
                type="button"
                data-v2-live-song-nc
                onClick={() => void window.directorBridge.v2LiveSongRequest({ title: '大肥鱼非商用曲', requesterUid: 'ui', requesterName: '观众', autoPerform: true }).then((r) => {
                  if (r.snapshot) setLiveSnap(r.snapshot);
                  if (!r.ok) toast.warning(`点歌已拦截：${r.item?.rightsReasons.join('；') ?? '版权不符'}`);
                })}
                className="btn-pill ghost"
                style={{ padding: '4px 10px', fontSize: 11 }}
              >点歌拦截测试</button>
            </div>
          </div>
        </section>
      </div>

      {/* Section B3: V2-P3-03 受控 Browser Use / Computer Use（ADR-004 双租约分离） */}
      <section className="card space-y-3 px-5 py-4" data-v2-browser-section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <ShieldCheck size={14} style={{ color: 'var(--green)' }} />
            受控 Browser Use 与 Computer Use（P3-03 实盘）
          </h2>
          <span className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>
            桌面租约 {autoSnap?.activeLeases.length ?? 0} · 待人工交接 {autoSnap?.pendingHandoffs.length ?? 0} ·
            OS 输入 {autoSnap?.inputExecutor.mode ?? 'disabled'}
          </span>
        </div>

        <div className="grid gap-2 md:grid-cols-2">
          <div className="inset space-y-1.5 p-3 text-[11.5px]" data-v2-auto-accounts>
            <div className="font-semibold" style={{ color: 'var(--text-1)' }}>
              <KeyRound size={11} className="inline" /> 账号凭据（仅掩码，明文永不下行）
            </div>
            {(autoSnap?.accounts.length ?? 0) === 0 ? (
              <div style={{ color: 'var(--text-3)' }}>暂无账号，注册后自动创建按角色隔离的 Profile。</div>
            ) : (
              autoSnap!.accounts.map((acc) => (
                <div key={acc.accountId} className="flex flex-wrap items-center gap-1.5" data-v2-auto-account={acc.accountId}>
                  <span className="pill pill-green mono" style={{ fontSize: 10 }}>{acc.platform}</span>
                  <span>{acc.username}</span>
                  <span className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>{acc.maskedSecret || '已撤销'}</span>
                </div>
              ))
            )}
            <div className="flex flex-wrap gap-1.5 pt-1">
              <input
                data-v2-auto-character-input
                value={acctDraft.characterId}
                onChange={(e) => setAcctDraft((prev) => ({ ...prev, characterId: e.target.value }))}
                placeholder="characterId"
                className="w-32 rounded-lg px-2 py-1 text-[11px] outline-none"
                style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
              />
              <input
                data-v2-auto-platform-input
                value={acctDraft.platform}
                onChange={(e) => setAcctDraft((prev) => ({ ...prev, platform: e.target.value }))}
                placeholder="平台"
                className="w-24 rounded-lg px-2 py-1 text-[11px] outline-none"
                style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
              />
              <input
                data-v2-auto-username-input
                value={acctDraft.username}
                onChange={(e) => setAcctDraft((prev) => ({ ...prev, username: e.target.value }))}
                placeholder="账号名"
                className="w-28 rounded-lg px-2 py-1 text-[11px] outline-none"
                style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
              />
              <input
                data-v2-auto-secret-input
                type="password"
                value={acctDraft.secret}
                onChange={(e) => setAcctDraft((prev) => ({ ...prev, secret: e.target.value }))}
                placeholder="凭据（只上行）"
                className="w-32 rounded-lg px-2 py-1 text-[11px] outline-none"
                style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
              />
              <button type="button" data-v2-auto-account-register onClick={() => void handleRegisterAccount()} className="btn-pill green" style={{ padding: '4px 10px', fontSize: 11 }}>
                <Plus size={11} />注册
              </button>
            </div>
          </div>

          <div className="inset space-y-1.5 p-3 text-[11.5px]" data-v2-auto-profiles>
            <div className="font-semibold" style={{ color: 'var(--text-1)' }}>
              <Monitor size={11} className="inline" /> 隔离 Profile 与双租约
            </div>
            {(autoSnap?.profiles.length ?? 0) === 0 ? (
              <div style={{ color: 'var(--text-3)' }}>暂无隔离 Profile。</div>
            ) : (
              autoSnap!.profiles.map((profile) => (
                <div key={profile.profileId} className="flex flex-wrap items-center gap-1.5" data-v2-auto-profile={profile.profileId}>
                  <span className="pill mono" style={{ fontSize: 10 }}>{profile.profileId}</span>
                  <span className="pill pill-blue" style={{ fontSize: 10 }}>{profile.status}</span>
                  <span className="text-[10px]" style={{ color: 'var(--text-3)' }}>Cookie {profile.cookieCount} · 独立目录 {profile.isolatedFromUserDaily ? '是' : '否'}</span>
                </div>
              ))
            )}
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button type="button" data-v2-auto-lease-acquire onClick={() => void handleAcquireDesktopLease()} className="btn-pill primary" style={{ padding: '4px 10px', fontSize: 11 }}>
                <Hand size={11} />申请桌面租约
              </button>
              <button type="button" data-v2-auto-human-simulate onClick={() => void handleSimulateHumanInput()} className="btn-pill ghost" style={{ padding: '4px 10px', fontSize: 11 }}>
                模拟用户键鼠输入
              </button>
              <button type="button" data-v2-auto-dry-run onClick={() => void handleDryRunInput()} className="btn-pill ghost" style={{ padding: '4px 10px', fontSize: 11 }}>
                OS 输入 dry-run
              </button>
              <button type="button" data-v2-auto-browser-read onClick={() => void handleRunBrowserRead()} className="btn-pill ghost" style={{ padding: '4px 10px', fontSize: 11 }}>
                <Play size={11} />确定性读取
              </button>
            </div>
            <div className="text-[10.5px]" style={{ color: 'var(--text-2)' }}>
              OS 输入执行器：{autoSnap?.inputExecutor.enabled ? '已开启' : '默认关闭（dry-run）'} ·
              权限 {autoSnap?.inputExecutor.permission ?? 'unknown'} · dry-run {autoSnap?.inputExecutor.dryRunCount ?? 0} 次 ·
              检测器 {autoSnap?.inputMonitor.running ? '运行中' : '未运行'}（已识别 {autoSnap?.inputMonitor.detected ?? 0} 次，
              排除合成事件 {autoSnap?.inputMonitor.syntheticExcluded ?? 0} 次）
            </div>
            <div className="text-[10px]" style={{ color: 'var(--text-3)' }}>
              桌面租约只管 OS 合成键鼠与前台窗口；游戏角色租约只认 F7 / 界面开关 / P0 急停。外部 Harness 不受本租约约束。
            </div>
          </div>
        </div>

        {(autoSnap?.pendingHandoffs.length ?? 0) > 0 && (
          <div className="inset space-y-1.5 p-3 text-[11.5px]" data-v2-auto-handoffs>
            <div className="font-semibold" style={{ color: 'var(--amber)' }}>
              <ShieldAlert size={11} className="inline" /> 待人类处理（验证码/登录/风控，绝不自动绕过）
            </div>
            {autoSnap!.pendingHandoffs.map((handoff) => (
              <div key={handoff.handoffId} className="flex flex-wrap items-center gap-2" data-v2-auto-handoff={handoff.handoffId}>
                <span className="pill pill-amber mono" style={{ fontSize: 10 }}>{handoff.reason}</span>
                <span className="min-w-0 flex-1 truncate">{handoff.url}</span>
                <button type="button" data-v2-auto-handoff-complete={handoff.handoffId} onClick={() => void handleCompleteHandoff(handoff.handoffId)} className="btn-pill green" style={{ padding: '3px 9px', fontSize: 10 }}>
                  人类已完成
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-[10.5px]" style={{ color: 'var(--text-2)' }}>
          <button type="button" data-v2-auto-p5-confirm onClick={() => void handleP5Confirm()} className="btn-pill ghost" style={{ padding: '4px 10px', fontSize: 11 }}>
            <KeyRound size={11} />签发一次性 P5 确认（{autoSnap?.p5ConfirmationCount ?? 0} 待用）
          </button>
          <button type="button" data-v2-auto-character-purge onClick={() => void handlePurgeCharacter()} className="btn-pill ghost" style={{ padding: '4px 10px', fontSize: 11 }}>
            <Trash2 size={11} />级联清理当前角色账号与 Profile
          </button>
          {lastBrowserOutcome && (
            <span data-v2-auto-last-outcome className="mono" style={{ color: 'var(--text-3)' }}>
              最近任务：{lastBrowserOutcome.pauseReason} · {lastBrowserOutcome.runner.engine}/{lastBrowserOutcome.runner.status}
              {lastBrowserOutcome.runner.injectionSignals.length > 0 ? ` · 注入特征 ${lastBrowserOutcome.runner.injectionSignals.join('/')}` : ''}
            </span>
          )}
        </div>
      </section>

      {/* Section B4: V2-P3-04E Digital Life L1 社区只读浏览（能力矩阵门禁 + 会话状态机） */}
      <section className="card space-y-3 px-5 py-4" data-v2-social-section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Compass size={14} style={{ color: 'var(--blue)' }} />
            社区数字生活 · 浏览与受限评论
          </h2>
          <span className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>
            自治等级 {socialSnap?.autonomyLevel ?? 'l1_readonly'} · 能力 {socialSnap?.capabilities.length ?? 0} 项 ·
            会话 {socialSnap?.sessions.length ?? 0} 个
          </span>
        </div>
        <p className="text-[11px]" style={{ color: 'var(--text-3)' }}>
          浏览会话保持 L1 只读；抖音顶层评论使用下方独立开关与额度，不经逐条人工审核。
          平台能力须「已授权 + 已实测」双条件齐备才放行（未实测显示 lastVerifiedAt=0）。
        </p>

        <div className="inset space-y-1.5 p-3 text-[11.5px]" data-v2-social-autostart>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold" style={{ color: 'var(--text-1)' }}>自主发起（默认关闭）</div>
            <button
              type="button"
              data-v2-social-autostart-toggle
              onClick={() => void handleSocialAutostart({ enabled: !(socialSnap?.autostart.settings.enabled ?? false) })}
              className={`btn-pill ${socialSnap?.autostart.settings.enabled ? 'green' : 'ghost'}`}
              style={{ padding: '3px 10px', fontSize: 10.5 }}
            >
              {socialSnap?.autostart.settings.enabled ? '已开启 · 点击关闭' : '已关闭 · 点击开启'}
            </button>
          </div>
          {socialSnap === null ? (
            <div style={{ color: 'var(--text-3)' }}>尚未读取到自主发起状态。</div>
          ) : (
            <div className="grid gap-1.5 md:grid-cols-2">
              <div data-v2-social-autostart-next>
                <div className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>下次可发起</div>
                <div style={{ color: 'var(--text-2)' }}>
                  {socialSnap.autostart.decision.canStart
                    ? '现在可以发起'
                    : socialSnap.autostart.decision.nextEligibleAt !== null
                      ? `不早于 ${new Date(socialSnap.autostart.decision.nextEligibleAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
                      : '暂无排期'}
                </div>
                <div className="mono text-[10px]" data-v2-social-autostart-reason style={{ color: 'var(--text-3)' }}>
                  {socialSnap.autostart.decision.canStart ? '—' : `${socialSnap.autostart.decision.blockReason ?? ''}：${socialSnap.autostart.decision.detail}`}
                </div>
              </div>
              <div data-v2-social-autostart-active>
                <div className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>当前会话</div>
                {socialSnap.autostart.activeSession === null ? (
                  <div style={{ color: 'var(--text-2)' }}>无进行中的会话</div>
                ) : (
                  <div style={{ color: 'var(--text-2)' }}>
                    {socialSnap.autostart.activeSession.platform} · {socialSnap.autostart.activeSession.itemsViewed}/
                    {socialSnap.autostart.activeSession.maxItems} 条 · {socialSnap.autostart.activeSession.status}
                  </div>
                )}
              </div>
              <div data-v2-social-autostart-today>
                <div className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>今日用量（{socialSnap.autostart.dayKey}）</div>
                <div style={{ color: 'var(--text-2)' }}>
                  {socialSnap.autostart.today.sessions}/{socialSnap.autostart.settings.maxSessionsPerDay} 次 ·{' '}
                  {Math.round(socialSnap.autostart.today.usedMs / 60000)}/{Math.round(socialSnap.autostart.settings.dailyBudgetMs / 60000)} 分钟
                  {socialSnap.autostart.consecutiveFailures > 0 ? ` · 连续失败 ${socialSnap.autostart.consecutiveFailures} 次` : ''}
                </div>
              </div>
              <div data-v2-social-autostart-recent>
                <div className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>最近 5 次</div>
                {socialSnap.autostart.recent.length === 0 ? (
                  <div style={{ color: 'var(--text-3)' }}>还没有自主发起的记录。</div>
                ) : (
                  socialSnap.autostart.recent
                    .slice()
                    .reverse()
                    .map((record) => (
                      <div key={record.sessionId} className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>
                        {new Date(record.startedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} ·{' '}
                        {record.outcome} · {record.stopReason} · {record.itemsViewed} 条
                      </div>
                    ))
                )}
              </div>
            </div>
          )}
          {socialSnap !== null && !socialSnap.autostart.executorReady ? (
            <div className="text-[10.5px]" data-v2-social-autostart-executor style={{ color: 'var(--amber, #b45309)' }}>
              执行器骨架已接线（候选来源 → 逐条读取 → 内容理解，含理解配额），但
              {socialSnap.autostart.executor.sources.length === 0
                ? '当前没有任何候选来源：真实平台在逐项声明并实测能力之前一律不接。'
                : `当前来源：${socialSnap.autostart.executor.sources
                    .map((source) => `${source.sourceId}（${source.kind === 'local_fixture' ? '本地夹具，未接真实平台' : source.verified ? '真实平台·已实测' : '真实平台·未实测'}）`)
                    .join('、')}。`}
              因此即使开关打开也不会发起，避免空会话白吃当日预算。
            </div>
          ) : null}
        </div>

        {/* V2-P3-04H：抖音 L1 只读真实平台（真实冒烟 + owner 扫码登录） */}
        <div className="inset space-y-1.5 p-3 text-[11.5px]" data-v2-social-douyin>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold" style={{ color: 'var(--text-1)' }}>抖音 L1 只读（首个真实平台）</div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                data-v2-social-douyin-feed-select
                value={socialSnap?.douyin.feed ?? 'public'}
                onChange={(event) => void handleDouyinFeedChange(event.target.value as DouyinFeedKind)}
                disabled={socialSnap !== null && !socialSnap.douyin.available}
                className="mono"
                style={{ fontSize: 10.5, padding: '3px 6px' }}
              >
                {DOUYIN_FEED_KINDS.map((feed) => (
                  <option key={feed} value={feed}>{DOUYIN_FEED_LABELS[feed]}</option>
                ))}
              </select>
              <button
                type="button"
                data-v2-social-douyin-smoke
                onClick={() => void handleDouyinSmoke()}
                disabled={socialSnap !== null && !socialSnap.douyin.available}
                className="btn-pill green"
                style={{ padding: '3px 10px', fontSize: 10.5 }}
              >
                真实冒烟（读 3 条）
              </button>
              <button
                type="button"
                data-v2-social-douyin-login
                onClick={() => void handleDouyinLogin()}
                disabled={socialSnap !== null && !socialSnap.douyin.available}
                className="btn-pill ghost"
                style={{ padding: '3px 10px', fontSize: 10.5 }}
              >
                打开登录窗（扫码）
              </button>
            </div>
          </div>
          {socialSnap === null ? (
            <div style={{ color: 'var(--text-3)' }}>尚未读取到抖音源状态。</div>
          ) : (
            <>
              <div className="mono text-[10px]" data-v2-social-douyin-status style={{ color: 'var(--text-3)' }}>
                首选「{DOUYIN_FEED_LABELS[socialSnap.douyin.feed]}」·{' '}
                {socialSnap.douyin.feedVerified ? '该流已实测（可运行）' : '该流未实测（绝不发起）'} ·{' '}
                {socialSnap.douyin.loggedIn ? '已登录' : '未登录'} ·{' '}
                {socialSnap.douyin.loginWindowOpen ? '登录窗已开' : '登录窗未开'}
              </div>
              <div className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>
                公开精选匿名可读；推荐/关注需 owner 亲手扫码登录，且登录后仍要跑一次真实冒烟才算该流已验证。
                未登录、被平台重定向或所选流无候选时，会如实回落公开精选，并把「请求流/实际流/回落原因」写进证据，不假装已登录。
                此处只验证只读浏览；评论须单独核验。触发验证码/风控立即停下，不绕过。
              </div>
              <div className="mono text-[10px]" data-v2-social-douyin-selection style={{ color: 'var(--text-3)' }}>
                {socialSnap.douyin.selection === null
                  ? '本进程还没有抓取过候选流。'
                  : `上次抓取：请求「${DOUYIN_FEED_LABELS[socialSnap.douyin.selection.requested]}」→ 实际「${DOUYIN_FEED_LABELS[socialSnap.douyin.selection.used]}」· ${socialSnap.douyin.selection.loggedIn ? '已登录' : '未登录'}${socialSnap.douyin.selection.detail === '' ? ' · 无回落' : ` · ${socialSnap.douyin.selection.detail}`}`}
              </div>
              <div className="mono text-[10px]" data-v2-social-douyin-evidence style={{ color: 'var(--text-3)' }}>
                {socialSnap.douyin.evidence === null
                  ? `「${DOUYIN_FEED_LABELS[socialSnap.douyin.feed]}」还没跑过真实冒烟；来源保持未实测。`
                  : `「${DOUYIN_FEED_LABELS[socialSnap.douyin.feed]}」上次冒烟 ${new Date(socialSnap.douyin.evidence.verifiedAt).toLocaleString('zh-CN')} · 请求 ${DOUYIN_FEED_LABELS[socialSnap.douyin.evidence.requestedFeed]} / 实际 ${DOUYIN_FEED_LABELS[socialSnap.douyin.evidence.usedFeed]} · 读到 ${socialSnap.douyin.evidence.itemsRead}/${socialSnap.douyin.evidence.candidates} 条 · 耗时 ${Math.round(socialSnap.douyin.evidence.durationMs / 1000)}s · 读取失败 ${socialSnap.douyin.evidence.readFailures} 次 · ${socialSnap.douyin.evidence.ok ? '通过' : `未通过：${socialSnap.douyin.evidence.failureReason}`}${socialSnap.douyin.evidence.fallbackReason === '' ? '' : ` · 回落：${socialSnap.douyin.evidence.fallbackReason}`}`}
              </div>
              <div className="mono text-[10px]" data-v2-social-douyin-last-tick style={{ color: 'var(--text-3)' }}>
                上次自主 tick：{lastAutoRecord === null
                  ? '本进程还没有自主发起的记录。'
                  : `${new Date(lastAutoRecord.startedAt).toLocaleString('zh-CN')} · ${lastAutoRecord.outcome} · ${lastAutoRecord.stopReason} · ${lastAutoRecord.itemsViewed} 条 · 耗时 ${Math.round(lastAutoRecord.durationMs / 1000)}s`}
              </div>
            </>
          )}
        </div>

        <div className="inset space-y-3 p-4 text-xs" data-v2-social-comments>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">抖音 · 有限自动评论</h3>
            <button type="button" className={`btn-pill ${socialSnap?.douyin.comments.settings.enabled ? 'green' : 'ghost'}`}
              data-v2-comment-toggle aria-pressed={socialSnap?.douyin.comments.settings.enabled ?? false}
              disabled={!socialSnap?.douyin.comments.ledgerReady || (commentBusy && !socialSnap.douyin.comments.settings.enabled)}
              onClick={() => void handleCommentToggle()} style={{ minHeight: 32 }}>
              {socialSnap?.douyin.comments.settings.enabled ? '立即停止评论' : '开启有限自动评论'}
            </button>
          </div>
          <p style={{ color: 'var(--text-2)' }}>
            使用当前账号，覆盖他人公开视频；模型决定是否评论，无需逐条审核。默认关闭。
            浏览正常结束后最多尝试发送一条；发送原文与结果都保存在本机，可按日期查看。
          </p>
          {socialSnap && <>
            <p data-v2-comment-status role="status" style={{ color: 'var(--text-2)' }}>
              {socialSnap.douyin.comments.settings.enabled ? '开关已开启' : '开关已关闭'} · {socialSnap.douyin.comments.capability.verified ? '真实单条核验有效' : '真实发送尚未验证，自动评论不会执行'}
              {socialSnap.douyin.comments.busy ? ' · 正在执行抖音任务' : ''}
            </p>
            <p style={{ color: 'var(--text-2)' }}>
              今日已确认 {socialSnap.douyin.comments.today.sent} 条 · 不确定 {socialSnap.douyin.comments.today.uncertain} 条 · 失败 {socialSnap.douyin.comments.today.failed} 条 · 跳过 {socialSnap.douyin.comments.today.skipped} 条 · 剩余尝试 {socialSnap.douyin.comments.remainingToday} 次
            </p>
            <p style={{ color: 'var(--text-3)' }}>
              每日 ≤{socialSnap.douyin.comments.settings.maxPerDay} 次尝试，最近一小时 ≤{socialSnap.douyin.comments.settings.maxPerHour} 次，间隔 ≥{socialSnap.douyin.comments.settings.minIntervalMs / 60000} 分钟；00–08 禁发，同视频 30 天冷却。失败和不确定同样占用尝试额度，不自动重发。
            </p>
            {socialSnap.douyin.comments.blockedReason && <p role="alert" data-v2-comment-blocked style={{ color: 'var(--text-1)' }}>已暂停：{socialSnap.douyin.comments.blockedReason}</p>}
          </>}
          <details>
            <summary className="cursor-pointer py-1">首次真实单条核验（会尝试公开发送一条）</summary>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 space-y-1">公开视频链接
                <input type="url" className="w-full" data-v2-comment-video-url value={commentVideoUrl}
                  onChange={event => setCommentVideoUrl(event.target.value)} placeholder="https://www.douyin.com/video/…" />
              </label>
              <button type="button" className="btn-pill ghost" data-v2-comment-verify style={{ minHeight: 32 }}
                disabled={commentBusy || !socialSnap?.douyin.comments.settings.enabled || !commentVideoUrl.trim() || socialSnap.douyin.comments.busy}
                onClick={() => void handleCommentVerify()}>{commentBusy ? '正在核验…' : '发送一条并核验'}</button>
            </div>
            <p className="mt-2" style={{ color: 'var(--text-3)' }}>需先在本软件登录窗扫码；仍受额度、内容与风控约束。模型可以选择跳过，只有可靠回读确认后才验证评论能力。</p>
          </details>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <h3 className="font-semibold">AI 每天做了什么 · 评论记录</h3>
            <label className="flex items-center gap-2">查看日期
              <input type="date" value={commentDay} data-v2-comment-history-day
                onChange={event => { if (event.target.value) { setCommentDay(event.target.value); setCommentOffset(0); setCommentHistory(null); } }} />
            </label>
          </div>
          {commentError ? <p role="alert">记录读取失败：{commentError}</p> : commentHistory === null ? <p>正在读取本机记录…</p> : commentHistory.actions.length === 0 ? (
            <p style={{ color: 'var(--text-3)' }} data-v2-comment-empty>这一天没有评论动作记录。开关关闭时不会自动发送。</p>
          ) : <ol className="space-y-3" data-v2-comment-history>
            {commentHistory.actions.map(action => <li key={action.actionId} className="space-y-1 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
              <div className="flex flex-wrap justify-between gap-2"><time dateTime={new Date(action.createdAt).toISOString()}>{new Date(action.createdAt).toLocaleString('zh-CN')}</time><strong>{commentStatusLabels[action.status]}</strong></div>
              <p style={{ color: 'var(--text-2)' }}>{action.targetTitle || '视频'}{action.targetAuthor ? ` · ${action.targetAuthor}` : ''}</p>
              <p className="select-text break-words" style={{ overflowWrap: 'anywhere', color: 'var(--text-2)' }}>{action.targetUrl}</p>
              <blockquote className="select-text whitespace-pre-wrap" style={{ color: 'var(--text-1)', overflowWrap: 'anywhere' }}>{action.text || '（未生成发送文本）'}</blockquote>
              <p style={{ color: 'var(--text-2)' }}>{action.reason}</p>
              {action.modelId && <p style={{ color: 'var(--text-3)' }}>生成模型：{action.modelId}</p>}
            </li>)}
          </ol>}
          <div className="flex items-center justify-end gap-3">
            <button type="button" className="btn-pill ghost" disabled={commentOffset === 0} onClick={() => setCommentOffset(Math.max(0, commentOffset - 25))}>上一页</button>
            <span>{commentHistory?.total ?? 0} 条记录 · 第 {Math.floor(commentOffset / 25) + 1} 页</span>
            <button type="button" className="btn-pill ghost" disabled={!commentHistory || commentOffset + 25 >= commentHistory.total} onClick={() => setCommentOffset(commentOffset + 25)}>下一页</button>
          </div>
        </div>

        <div className="grid gap-2 md:grid-cols-2">
          <div className="inset space-y-1.5 p-3 text-[11.5px]" data-v2-social-capabilities>
            <div className="font-semibold" style={{ color: 'var(--text-1)' }}>平台能力矩阵</div>
            {(socialSnap?.capabilities.length ?? 0) === 0 ? (
              <div style={{ color: 'var(--text-3)' }}>
                暂无能力声明。人工实测某平台可读后点下方按钮声明，角色才能开始浏览（不以第三方项目能做为证据）。
              </div>
            ) : (
              socialSnap!.capabilities.map((cap) => (
                <div key={`${cap.platform}/${cap.capability}`} className="flex flex-wrap items-center gap-1.5" data-v2-social-capability={cap.platform}>
                  <span className={`pill mono${cap.allowed && cap.lastVerifiedAt > 0 ? ' pill-green' : ''}`} style={{ fontSize: 10 }}>
                    {cap.platform}/{cap.capability}
                  </span>
                  <span className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>
                    {cap.channel} · {cap.allowed ? '已授权' : '未授权'} · {cap.lastVerifiedAt > 0 ? '已实测' : '未实测'}
                  </span>
                </div>
              ))
            )}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(['bilibili', 'douyin', 'xiaohongshu', 'weibo', 'generic_web'] as const).map((platform) => (
                <button
                  key={platform}
                  type="button"
                  data-v2-social-verify={platform}
                  onClick={() => void handleSocialCapabilityVerify(platform)}
                  className="btn-pill ghost"
                  style={{ padding: '3px 8px', fontSize: 10.5 }}
                >
                  声明 {platform} 已实测可读
                </button>
              ))}
            </div>
          </div>

          <div className="inset space-y-1.5 p-3 text-[11.5px]" data-v2-social-sessions>
            <div className="font-semibold" style={{ color: 'var(--text-1)' }}>浏览会话</div>
            {(socialSnap?.sessions.length ?? 0) === 0 ? (
              <div style={{ color: 'var(--text-3)' }}>暂无会话。写下目标并规划一次只读浏览。</div>
            ) : (
              socialSnap!.sessions.map((session) => (
                <div key={session.sessionId} className="space-y-1 rounded-lg p-1.5" style={{ background: 'var(--surface-solid)' }} data-v2-social-session={session.sessionId}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="pill pill-blue mono" style={{ fontSize: 10 }}>{session.platform}</span>
                    <span className="mono text-[10px]" style={{ color: 'var(--text-2)' }}>{session.status}</span>
                    <span className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>
                      {session.itemsViewed}/{session.maxItems} 条
                      {session.stopReason ? ` · ${session.stopReason}` : ''}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-2)' }}>{session.objective}</div>
                  <div className="flex flex-wrap gap-1">
                    {session.status === 'planned' && (
                      <button type="button" data-v2-social-act="start" onClick={() => void handleSocialAction('start', session.sessionId)} className="btn-pill green" style={{ padding: '2px 8px', fontSize: 10.5 }}>
                        <Play size={10} />开始
                      </button>
                    )}
                    {session.status === 'active' && (
                      <button type="button" data-v2-social-act="pause" onClick={() => void handleSocialAction('pause', session.sessionId)} className="btn-pill ghost" style={{ padding: '2px 8px', fontSize: 10.5 }}>
                        暂停
                      </button>
                    )}
                    {(session.status === 'active' || session.status === 'paused') && (
                      <>
                        <button type="button" data-v2-social-act="complete" onClick={() => void handleSocialAction('complete', session.sessionId)} className="btn-pill ghost" style={{ padding: '2px 8px', fontSize: 10.5 }}>
                          收官
                        </button>
                        <button type="button" data-v2-social-act="abort" onClick={() => void handleSocialAction('abort', session.sessionId)} className="btn-pill ghost" style={{ padding: '2px 8px', fontSize: 10.5, color: 'var(--red)' }}>
                          <Square size={10} />中止
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
            <div className="flex flex-wrap gap-1.5 pt-1">
              <select
                data-v2-social-platform
                value={socialDraft.platform}
                onChange={(e) => setSocialDraft((prev) => ({ ...prev, platform: e.target.value as SocialPlatformId }))}
                className="rounded-lg px-2 py-1 text-[11px] outline-none"
                style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
              >
                {(['bilibili', 'douyin', 'xiaohongshu', 'weibo', 'generic_web'] as const).map((platform) => (
                  <option key={platform} value={platform}>{platform}</option>
                ))}
              </select>
              <input
                data-v2-social-objective
                value={socialDraft.objective}
                onChange={(e) => setSocialDraft((prev) => ({ ...prev, objective: e.target.value }))}
                placeholder="本次浏览目标（必填）"
                className="min-w-40 flex-1 rounded-lg px-2 py-1 text-[11px] outline-none"
                style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
              />
              <button type="button" data-v2-social-plan onClick={() => void handleSocialPlan()} className="btn-pill primary" style={{ padding: '4px 10px', fontSize: 11 }}>
                <Plus size={11} />规划只读浏览
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section C: Four-Level Honest Quota Matrix */}
      <section className="card space-y-3 px-5 py-4" data-v2-quota-section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <Gauge size={14} style={{ color: 'var(--amber)' }} />
              四级诚实额度矩阵（Official API / 第三方 / CLI 状态 / 未知）
            </h2>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-3)' }}>
              严格标明数据来源与刷新时间；未实测或不可查接口（如 OpenAI 账户接口）严禁编造余额，强制显示「未知」。
            </p>
          </div>
          <button
            type="button"
            data-v2-quota-refresh
            disabled={quotaLoading}
            onClick={() => void refreshQuotas()}
            className="btn-pill primary"
            style={{ padding: '5px 12px', fontSize: 11.5 }}
          >
            <RefreshCw size={12} />
            <span>{quotaLoading ? '探针实测中…' : '刷新真实额度矩阵'}</span>
          </button>
        </div>

        {quotaMatrix === null ? (
          <div className="inset px-4 py-3 text-xs" style={{ color: 'var(--text-3)' }}>
            点击「刷新真实额度矩阵」执行本机钥匙串 / 官方接口 / CLI 只读探测（按需请求，不空跑配额）。
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--stroke)', color: 'var(--text-3)' }}>
                  <th className="py-1.5 pr-3">服务商</th>
                  <th className="py-1.5 pr-3">诚实层级 Source</th>
                  <th className="py-1.5 pr-3">认证状态</th>
                  <th className="py-1.5 pr-3">余额 / 窗口配额</th>
                  <th className="py-1.5">实测说明</th>
                </tr>
              </thead>
              <tbody>
                {quotaMatrix.reports.map((r) => (
                  <tr
                    key={r.providerId}
                    data-v2-quota-row={r.providerId}
                    data-quota-source={r.source}
                    className="border-b"
                    style={{ borderColor: 'var(--stroke)' }}
                  >
                    <td className="py-2 pr-3 font-medium">
                      <div>{r.providerName}</div>
                      <div className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>{r.providerId}</div>
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`pill mono ${
                          r.source === 'official_api'
                            ? 'pill-green'
                            : r.source === 'cli_status' || r.source === 'verifiable_third_party'
                              ? 'pill-blue'
                              : ''
                        }`}
                        style={{ fontSize: 10 }}
                      >
                        {r.source}
                      </span>
                    </td>
                    <td className="py-2 pr-3 mono text-[11px]" style={{ color: r.authState === 'authenticated' ? 'var(--green)' : 'var(--text-2)' }}>
                      {r.authState}
                    </td>
                    <td className="py-2 pr-3 text-[11.5px]">{formatQuotaMetric(r)}</td>
                    <td className="py-2 text-[11px]" style={{ color: 'var(--text-3)' }}>
                      {r.summary}
                      {r.errorDetail ? ` · ${r.errorDetail}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section D: Five-Category Memory & Cascade Hard Delete */}
      <section className="card space-y-3 px-5 py-4" data-v2-memory-section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <Brain size={14} style={{ color: 'var(--violet)' }} />
              五类记忆 · 模糊印象归纳 · 级联真删除（Self 保护域）
            </h2>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-3)' }}>
              主动删除会级联清理衍生摘要、磁盘 JSONL 与 SQLite 常客账本，并写入无明文 DeletionAudit。
            </p>
          </div>
          <button
            type="button"
            data-v2-memory-consolidate
            onClick={() => void handleConsolidate()}
            className="btn-pill ghost"
            style={{ padding: '5px 12px', fontSize: 11.5 }}
          >
            归纳模糊印象
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className={`pill cursor-pointer ${memFilter === 'all' ? 'pill-blue' : ''}`}
            onClick={() => { setMemFilter('all'); void runMemSearch(memQuery, 'all'); }}
          >全部五类</button>
          {MEMORY_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`pill cursor-pointer ${memFilter === c.id ? 'pill-violet' : ''}`}
              onClick={() => { setMemFilter(c.id); void runMemSearch(memQuery, c.id); }}
            >{c.label}</button>
          ))}
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <div className="inset flex flex-wrap items-center gap-2 p-3">
            <input
              data-v2-memory-search
              value={memQuery}
              onChange={(e) => setMemQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void runMemSearch(); }}
              placeholder="按语义/实体检索五类记忆…"
              className="min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none"
              style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
            />
            <button
              type="button"
              data-v2-memory-search-btn
              onClick={() => void runMemSearch()}
              className="btn-pill primary"
              style={{ padding: '5px 12px', fontSize: 11 }}
            >检索</button>
          </div>

          <div className="inset flex flex-wrap items-center gap-2 p-3">
            <select
              data-v2-memory-add-category
              value={memAddCategory}
              onChange={(e) => setMemAddCategory(e.target.value as MemoryCategory)}
              className="rounded-lg px-2 py-1.5 text-xs outline-none"
              style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
            >
              {MEMORY_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.id}</option>
              ))}
            </select>
            <input
              data-v2-memory-add-text
              value={memAddText}
              onChange={(e) => setMemAddText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void handleAddMemory(); }}
              placeholder="写入新记忆条目（测试分类与真删除）…"
              className="min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none"
              style={{ background: 'var(--surface-solid)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
            />
            <button
              type="button"
              data-v2-memory-add-btn
              onClick={() => void handleAddMemory()}
              className="btn-pill green"
              style={{ padding: '5px 12px', fontSize: 11 }}
            >
              <Plus size={11} />写入
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          {memHits.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-3 text-center">
              <EmptyIllustration name="empty-memory" alt="暂无记忆命中" width={160} />
              <span className="text-[11px]" style={{ color: 'var(--text-3)' }}>还没有命中：换一个检索词，或先写入一条记忆。</span>
            </div>
          )}
          {memHits.map((hit) => (
            <div
              key={hit.id}
              data-v2-memory-hit={hit.id}
              className="flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-xs"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--stroke)' }}
            >
              <span className="pill pill-violet mono" style={{ fontSize: 10 }}>{hit.category}</span>
              <span className="pill mono" style={{ fontSize: 10 }}>{hit.certainty}</span>
              <span className="min-w-0 flex-1">{hit.text}</span>
              <span className="mono text-[10px]" style={{ color: 'var(--text-3)' }}>score {hit.score}</span>
              <button
                type="button"
                data-v2-memory-delete={hit.id}
                onClick={() => void handleHardDelete(hit.id)}
                className="pill pill-red cursor-pointer"
                style={{ fontSize: 10 }}
                title="级联真删除（Self 受保护节点会被拒绝）"
              >
                <Trash2 size={10} />真删除
              </button>
            </div>
          ))}
        </div>

        <div className="inset p-3" data-v2-deletion-audits>
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-2)' }}>
            <ShieldAlert size={11} style={{ color: 'var(--amber)' }} />
            无明文删除审计日志（{audits.length} 条 · 不留被删正文）
          </div>
          {audits.length === 0 ? (
            <span className="text-[11px]" style={{ color: 'var(--text-3)' }}>暂无删除审计</span>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {audits.slice(-6).reverse().map((a) => (
                <span key={a.auditId} className="pill mono" style={{ fontSize: 10 }}>
                  {a.targetCategory} · {a.targetNodeId.slice(0, 12)} · 清理 {a.deletedNodeIds.length} 节点
                </span>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
