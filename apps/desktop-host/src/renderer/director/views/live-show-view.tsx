/**
 * 直播导演台（IA-1 / LV-1，V2-P5-UIUX-01）：给「开播」一个一级页面。
 *
 * 布局：事故横幅 → 开播控制 → 开播前检查单 → 节目实况（点歌队列/礼物答谢/互动）→ 弹幕流水 → 规划中。
 *
 * 诚实边界：
 * - 真实平台（抖音 dyhub / B站 / YouTube）未接线：只展示状态，不放假按钮；
 * - 本地回放会话全程 [SIMULATION] 徽章（对齐审计红线：演示数据必须在 UI 上如实标记）；
 * - 所有数据来自 shared-protocol 契约快照（v2LiveSnapshot），不伪造指标；
 * - 「规划中」卡明确标注未实现，只描述现状，不承诺日期。
 */
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CircleCheck, CircleDashed, ListChecks, Mic2, Play, Radio, ShieldAlert, ShieldCheck, Square, MonitorPlay } from 'lucide-react';
import type { LiveRuntimeSnapshot } from '@workbench/shared-protocol';
import type { Tab } from '../shell/sidebar';

const PLATFORM_LABEL: Record<string, string> = {
  douyin_dyhub: '抖音（dyhub）',
  bilibili_open: 'B站（开放平台）',
  youtube_live: 'YouTube Live',
  local_replay: '[SIMULATION] 本地回放',
};

const CONNECTION_LABEL: Record<string, string> = {
  idle: '未连接',
  connecting: '连接中',
  connected: '已连接',
  degraded: '降级',
  disconnected: '已断开',
};

/** 真实平台接线状态：全部未接线，如实展示（后续工单接入后更新此表） */
const REAL_PLATFORMS = ['douyin_dyhub', 'bilibili_open', 'youtube_live'] as const;

function PreviewBadge(): React.JSX.Element {
  return (
    <span
      className="mono"
      style={{
        fontSize: 8.5, padding: '1px 5px', borderRadius: 99, letterSpacing: 0.5,
        color: 'var(--amber)', border: '1px dashed var(--amber-line)', background: 'var(--amber-dim)',
      }}
    >[SIMULATION]</span>
  );
}

function PlannedBadge(): React.JSX.Element {
  return (
    <span
      className="mono"
      style={{
        fontSize: 8.5, padding: '1px 5px', borderRadius: 99, letterSpacing: 0.5,
        color: 'var(--text-3)', border: '1px solid var(--line)', background: 'transparent',
      }}
    >规划中 · 未实现</span>
  );
}

export interface LiveShowViewProps {
  onOpenTab: (tab: Tab) => void;
}

export function LiveShowView({ onOpenTab }: LiveShowViewProps): React.JSX.Element {
  const [snap, setSnap] = useState<LiveRuntimeSnapshot | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    let disposed = false;
    const refresh = (): void => {
      void window.directorBridge.v2LiveSnapshot().then((snapshot) => {
        if (!disposed) setSnap(snapshot);
      }).catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, 1500);
    return () => { disposed = true; window.clearInterval(timer); };
  }, []);

  const startLocalReplay = async (): Promise<void> => {
    setStarting(true);
    try {
      const res = await window.directorBridge.v2LiveSessionStart({ platform: 'local_replay', roomId: 'tide-room-1' });
      if (res.ok) toast.success('本地回放会话已开始（[SIMULATION] 联调用，非真实直播）');
      else toast.error(res.error ?? '开播失败');
      if (res.snapshot) setSnap(res.snapshot);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setStarting(false);
    }
  };

  const endSession = async (): Promise<void> => {
    try {
      const res = await window.directorBridge.v2LiveSessionEnd('manual_end');
      if (res.ok) toast.success(`已下播${res.summary ? `：弹幕 ${res.summary.danmakuCount} · 礼物 ${res.summary.giftCount} · 点歌 ${res.summary.songAcceptedCount}` : ''}`);
      else toast.error('下播失败');
      if (res.snapshot) setSnap(res.snapshot);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    }
  };

  const active = snap?.active ?? false;
  const stage = snap?.obsStage ?? null;
  const engagement = stage?.engagement ?? null;
  const connectionState = stage?.connectionState ?? 'idle';
  const danmaku = [...(stage?.recentDanmaku ?? [])].slice(-8).reverse();
  const gifts = [...(snap?.recentGiftThanks ?? [])].slice(0, 3);
  const queue = snap?.songQueue ?? [];
  const blockedCount = snap?.blockedSongLog.length ?? 0;

  // 事故横幅（LV-2）：只在有真实异常时出现，不渲染装饰性告警
  const alerts: Array<{ tone: 'red' | 'amber'; text: string }> = [];
  if (snap?.halted === true) alerts.push({ tone: 'red', text: '急停锁定：直播演艺动作已停止，解除后才能开播' });
  if (connectionState === 'degraded') alerts.push({ tone: 'amber', text: '连接降级：弹幕/推流可能断续，注意节目节奏' });
  if ((stage?.moderationAlerts ?? 0) > 0) alerts.push({ tone: 'amber', text: `护栏拦截 ${stage?.moderationAlerts} 条（防封护栏在保护这个账号）` });
  if ((stage?.realPlatformVerified ?? false) === false && active && stage?.platform !== 'local_replay') {
    alerts.push({ tone: 'amber', text: '平台事件尚未实播验真（realPlatformVerified=false）：数据未经真实平台核对' });
  }

  const checklist = [
    {
      icon: <MonitorPlay size={12} />,
      label: 'OBS 浏览器源',
      detail: '把 /obs 透明挂件地址加进 OBS 浏览器源（18780，token 鉴权）',
      action: '去 OBS 挂件页',
      onAction: (): void => onOpenTab('obs'),
    },
    {
      icon: <ShieldCheck size={12} />,
      label: '形象许可核对',
      detail: '开播前在「资产与许可」核对当前形象的 licenseScope；NC/非商用素材禁止公开直播商用',
      action: '去资产与许可',
      onAction: (): void => onOpenTab('assets'),
    },
    {
      icon: engagement?.config.enabled === true ? <CircleCheck size={12} /> : <CircleDashed size={12} />,
      label: '互动护栏',
      detail: engagement === null
        ? '开播并启用后可见（欢迎/礼物答谢/点赞庆祝规则）'
        : `已${engagement.config.enabled ? '启用' : '停用'} · 全局间隔 ${Math.round(engagement.config.globalCooldownMs / 1000)} 秒`,
      action: '去生命中枢设置',
      onAction: (): void => onOpenTab('life'),
    },
    {
      icon: <Mic2 size={12} />,
      label: '点歌授权台账',
      detail: '点歌前需在点歌台登记歌曲、伴奏与授权来源（黑名单自动拦截）',
      action: '去点歌台',
      onAction: (): void => onOpenTab('song'),
    },
  ] as const;

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-5">
      <header className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold"><Radio size={18} /> 直播导演台</h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-2)' }}>
            开播控制 · 开播前检查单 · 节目实况 · 弹幕流水 —— 真实平台推流尚未接线，当前可用本地回放联调全链路
          </p>
        </div>
        <span className={`pill ${active ? 'pill-green' : ''}`}><Radio size={11} />{active ? '会话进行中' : '未开播'}</span>
      </header>

      {alerts.map((alert) => (
        <div
          key={alert.text}
          className="mb-3 flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
          style={alert.tone === 'red'
            ? { background: 'var(--red-dim)', border: '1px solid var(--red-line)', color: 'var(--red)' }
            : { background: 'var(--amber-dim)', border: '1px solid var(--amber-line)', color: 'var(--amber)' }}
          role="alert"
        >
          <ShieldAlert size={13} />
          <span>{alert.text}</span>
        </div>
      ))}

      <section className="card mb-4 px-4 py-3">
        <h2 className="mb-2 text-sm font-semibold">开播控制</h2>
        {active && stage !== null ? (
          <div className="flex flex-wrap items-center gap-2">
            {stage.platform === 'local_replay' ? <PreviewBadge /> : null}
            <span className="pill pill-green">{PLATFORM_LABEL[stage.platform] ?? stage.platform}</span>
            <span className={`pill ${connectionState === 'connected' ? 'pill-green' : 'pill-amber'}`}>{CONNECTION_LABEL[connectionState] ?? connectionState}</span>
            <span className="pill">房间 {stage.roomId}</span>
            <span className="pill">场景 {stage.sceneId}</span>
            <button
              type="button"
              className="wb-ctrl"
              style={{ padding: '5px 12px', fontSize: 11, fontWeight: 650 }}
              onClick={() => void endSession()}
            >
              <Square size={12} />
              <span>结束本场（归档）</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill">未开播</span>
            <button
              type="button"
              data-v2-live-start-local
              disabled={starting}
              className="wb-ctrl"
              style={{ padding: '5px 12px', fontSize: 11, fontWeight: 650 }}
              onClick={() => void startLocalReplay()}
            >
              <Play size={12} />
              <span>开始本地回放会话</span>
            </button>
            <PreviewBadge />
            <span className="text-[11px]" style={{ color: 'var(--text-2)' }}>
              本地回放用于联调互动规则、点歌队列与 OBS 挂件，不是真实直播。
            </span>
          </div>
        )}
        <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--line)' }}>
          <p className="mb-1.5 text-[11px]" style={{ color: 'var(--text-2)' }}>真实平台（开播需先完成授权与防封护栏验收，当前均未接线）：</p>
          <div className="flex flex-wrap gap-2">
            {REAL_PLATFORMS.map((platform) => (
              <span key={platform} className="pill" style={{ opacity: 0.6 }} data-v2-live-platform={platform} title="真实平台接线属于后续工单；接入前不提供开播按钮">
                {PLATFORM_LABEL[platform]} · 待接线
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="card mb-4 px-4 py-3">
        <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><ListChecks size={14} /> 开播前检查单</h2>
        <div className="flex flex-col gap-2">
          {checklist.map((item) => (
            <div key={item.label} className="flex items-center gap-2 text-xs">
              <span style={{ color: 'var(--text-2)' }}>{item.icon}</span>
              <span className="font-semibold">{item.label}</span>
              <span style={{ color: 'var(--text-2)' }}>{item.detail}</span>
              <button type="button" className="pill cursor-pointer" onClick={item.onAction}>{item.action} →</button>
            </div>
          ))}
        </div>
      </section>

      <section className="card mb-4 px-4 py-3">
        <h2 className="mb-2 text-sm font-semibold">节目实况</h2>
        {!active || stage === null ? (
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>未开播：节目实况（场景/表情/点歌队列/礼物答谢）在开播后出现真实数据。</p>
        ) : (
          <div className="flex flex-col gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="pill">表情 {stage.expression}</span>
              <span className="pill">{stage.activeSongTitle !== null ? `正在唱：${stage.activeSongTitle}` : '当前没有在唱歌'}</span>
              {stage.lyrics !== null && <span className="pill">歌词帧同步中</span>}
            </div>
            <div>
              <p className="mb-1 font-semibold">点歌队列（{queue.length} 首被拒 {blockedCount} 首）</p>
              {queue.length === 0 ? (
                <p style={{ color: 'var(--text-2)' }}>队列为空：开播且启用互动后，观众可按规则点歌。</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {queue.slice(0, 5).map((item) => (
                    <li key={item.queueId} className="flex items-center gap-2">
                      <span className="mono" style={{ color: 'var(--text-3)' }}>{item.status}</span>
                      <span className="font-semibold">{item.title}</span>
                      <span style={{ color: 'var(--text-2)' }}>{item.requesterName} 点播</span>
                      {!item.rightsAllowed && <span className="pill pill-amber" title={item.rightsReasons.join('；')}>授权未过</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="mb-1 font-semibold">礼物与关注答谢</p>
              {gifts.length === 0 ? (
                <p style={{ color: 'var(--text-2)' }}>暂无（开播后按连击合并答谢）。</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {gifts.map((batch) => (
                    <li key={batch.batchId}>
                      {batch.kind === 'gift' ? '🎁' : '⭐'} {batch.mergedText}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {engagement !== null && (
              <div>
                <p className="mb-1 font-semibold">互动（点赞 {engagement.likes} · 目标{engagement.goalReached ? '已达成' : '未达成'}）</p>
                <div className="flex flex-wrap gap-2">
                  {engagement.leaderboard.slice(0, 3).map((entry) => (
                    <span key={entry.uid} className="pill">#{entry.rank} {entry.nickname} ×{entry.count}</span>
                  ))}
                  {engagement.leaderboard.length === 0 && <span style={{ color: 'var(--text-2)' }}>榜单还没有人</span>}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="card mb-4 px-4 py-3">
        <h2 className="mb-2 text-sm font-semibold">弹幕流水</h2>
        {stage !== null && stage.platform === 'local_replay' && <div className="mb-2"><PreviewBadge /> 本地合成弹幕（含压测剧本），不是真实观众。</div>}
        {danmaku.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>还没有弹幕。开播且启用互动后按 P0/P1/P2 优先级流水展示。</p>
        ) : (
          <ul className="flex flex-col gap-1 text-xs">
            {danmaku.map((item) => (
              <li key={item.eventId} className="flex items-center gap-2">
                <span className={`mono pill ${item.priority === 'P0' ? 'pill-red' : item.priority === 'P1' ? 'pill-amber' : ''}`} style={{ fontSize: 8.5, padding: '1px 5px', borderRadius: 99 }}>{item.priority}</span>
                <span className="font-semibold">{item.nickname}</span>
                <span style={{ color: 'var(--text-2)' }}>{item.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card mb-4 px-4 py-3">
        <h2 className="mb-2 text-sm font-semibold">接下来（按路线图，全部未实现）</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            ['节目状态机', '打游戏 ↔ 点歌 ↔ 杂谈自动切换，游戏卡住不硬撑（节目单可视化在此页）'],
            ['唱歌 SVS / RVC 全链路', '点歌台已有授权台账；声源 Worker 部署与授权干声素材待 owner'],
            ['跳舞动作编排', '当前只有生命中枢 sing-and-dance 演示，无编排页'],
            ['社交平台浏览代理', '抖音/小红书浏览、点赞与评论；账号护栏与验证码人工交接在生命中枢'],
            ['真实平台推流与弹幕直连', '抖音主线为 dyhub；接入后本页平台按钮才会点亮'],
            ['开播数据复盘', '下播归档摘要（现有）扩展为高光切片与翻车复盘'],
          ].map(([title, detail]) => (
            <div key={title} className="rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--line)', opacity: 0.75 }}>
              <p className="mb-1 flex items-center gap-1.5 font-semibold"><PlannedBadge />{title}</p>
              <p style={{ color: 'var(--text-2)' }}>{detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
