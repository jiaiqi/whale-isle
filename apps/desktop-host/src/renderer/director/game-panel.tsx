/**
 * 三游戏共玩页共享区块（T-M6-25）。
 *
 * 从星露谷（App.tsx 内联）与泰拉瑞亚（terraria-panel.tsx）抽出的同构区块：
 * 连接引导条 / 当前动作 / 目标链 / 回执时间线 / 实时指标 / 快捷指令 / 折叠式高级诊断。
 * 视觉与文案基线取自设计稿 design/stardew.html（conn-banner 三态 + details.diag 折叠）。
 *
 * 原则：区块只渲染真实数据——回执来自游戏侧真实回执，连接状态来自主进程只读探活，
 * 任何未连接/未就绪都如实展示引导，不显示虚假的「已连接」。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, PlugZap, RefreshCw, Rocket, ShieldCheck, SlidersHorizontal, Square, Users } from 'lucide-react';
import { summarizeAutodriveQuality, formatRate } from '@workbench/game-bridge-mcp/metrics';
import type {
  AutodriveEventView,
  GameHealthView,
  GameId,
  StardewCabinLayoutView,
  StardewFarmTypeView,
  StardewLanguageCodeView,
  StardewLaunchDefaultsView,
  StardewLaunchOptionsView,
  StardewLaunchPhaseView,
  StardewLaunchPrefsView,
  StardewLaunchStateView,
  StardewLaunchStatusView,
  StardewStorageModeView,
} from './bridge';
import { EmptyIllustration } from './shell/empty-illustration';

/** 回执状态色（语义色 token，深浅主题通用） */
export const GAME_STATUS_COLOR: Record<string, { bg: string; line: string; text: string }> = {
  COMPLETED: { bg: 'var(--green-dim)', line: 'var(--green)', text: 'var(--green)' },
  UNCERTAIN: { bg: 'var(--amber-dim)', line: 'var(--amber)', text: 'var(--amber)' },
  FAILED: { bg: 'var(--red-dim)', line: 'var(--red)', text: 'var(--red)' },
  ERROR: { bg: 'var(--red-dim)', line: 'var(--red)', text: 'var(--red)' },
  TIMEOUT: { bg: 'var(--violet-dim)', line: 'var(--violet)', text: 'var(--violet)' },
};

export const GAME_FULL_NAME: Record<GameId, string> = {
  stardew: '星露谷物语',
  terraria: '泰拉瑞亚',
  dst: '饥荒：联机版',
};

const GAME_STATUS_LABEL: Record<string, string> = {
  COMPLETED: '完成',
  UNCERTAIN: '不确定',
  FAILED: '失败',
  ERROR: '错误',
  TIMEOUT: '超时',
};

/** 工具名中文化（英文留在括号，方便对照日志；未知工具原样显示，绝不臆造） */
const TOOL_LABEL: Record<string, string> = {
  travel_to: '前往（travel_to）',
  fish: '钓鱼（fish）',
  water_crops: '浇水（water_crops）',
  harvest_crops: '收获（harvest_crops）',
  till_area: '耕地（till_area）',
  plant_seeds: '播种（plant_seeds）',
  clear_area: '清理（clear_area）',
  forage: '采集（forage）',
  tidy_backpack: '整理背包（tidy_backpack）',
  ship_items: '出货（ship_items）',
  store_items: '存入箱子（store_items）',
  take_items: '取回物品（take_items）',
  trash_item: '扔掉（trash_item）',
  eat: '吃东西（eat）',
  read_mail: '读信（read_mail）',
  quest_board: '任务板（quest_board）',
  donate_bundles: '捐赠收集包（donate_bundles）',
  bundle_info: '查看收集包（bundle_info）',
  sleep: '睡觉（sleep）',
  craft: '制作（craft）',
  place_item: '摆放物品（place_item）',
  open_shop: '打开商店（open_shop）',
  buy: '购买（buy）',
  sell: '出售（sell）',
  interact: '交互（interact）',
  use_tool: '使用工具（use_tool）',
  explore_mine: '探索矿洞（explore_mine）',
  fight: '战斗（fight）',
  dialogue: '对话（dialogue）',
  close_menu: '关闭界面（close_menu）',
  skip_event: '跳过剧情（skip_event）',
  set_name: '起名（set_name）',
  festival: '节日（festival）',
  update_notes: '记笔记（update_notes）',
  reserve_items: '预留物品（reserve_items）',
};

export function toolLabel(tool: string | undefined): string {
  if (tool === undefined || tool === '') return 'idle';
  return TOOL_LABEL[tool] ?? tool;
}

/** 回执状态中文（未知状态原样显示） */
export function statusLabel(status: string | undefined): string {
  if (status === undefined || status === '') return '—';
  return GAME_STATUS_LABEL[status] ?? status;
}

export type ReceiptFilter = 'all' | 'COMPLETED' | 'UNCERTAIN' | 'FAILED';

/** 只读探活轮询（主进程 game:health；不触发任何游戏动作）。面板不可见时可关停轮询。 */
export function useGameHealth(
  gameId: GameId,
  endpoint?: string,
  pollMs = 15_000,
  enabled = true,
): { report: GameHealthView | null; probing: boolean; reprobe: () => void } {
  const [report, setReport] = useState<GameHealthView | null>(null);
  const [probing, setProbing] = useState(false);

  const probe = useCallback(async (): Promise<void> => {
    setProbing(true);
    try {
      const res = await window.directorBridge.gameHealth(gameId, endpoint);
      setReport(res);
    } catch {
      setReport(null);
    } finally {
      setProbing(false);
    }
  }, [gameId, endpoint]);

  useEffect(() => {
    if (!enabled) return;
    void probe();
    const timer = setInterval(() => { void probe(); }, Math.max(3_000, pollMs));
    return () => clearInterval(timer);
  }, [probe, pollMs, enabled]);

  return { report, probing, reprobe: () => { void probe(); } };
}

const STARDEW_LAUNCH_TERMINAL: readonly StardewLaunchStateView[] = ['ready', 'timeout', 'failed', 'not_installed'];

/** 状态中文名（未知状态原样显示，不臆造） */
export const STARDEW_LAUNCH_LABEL: Record<StardewLaunchStateView, string> = {
  not_installed: '未检测到游戏',
  launching: '正在启动',
  waiting_mcp: '等待游戏就绪',
  ready: '已就绪',
  timeout: '等待超时',
  failed: '启动失败',
};

export const STARDEW_PHASE_LABEL: Record<StardewLaunchPhaseView, string> = {
  idle: '待命',
  probing: '环境探测',
  spawning: '拉起 SMAPI',
  waiting_bwf: '等待 BWF 端口',
  waiting_title: '等待标题画面',
  syncing_avatar: '同步像素形象',
  creating_save: '自动创建新档',
  loading_save: '自动载入存档',
  waiting_world: '进入第 1 天中',
  waiting_lan_server: '等待联机房主 LAN 监听',
  ready: '已就绪',
  failed: '失败',
};

const FARM_TYPE_OPTIONS: ReadonlyArray<readonly [StardewFarmTypeView, string]> = [
  ['standard', '标准农场'],
  ['meadowlands', '草原农场（1.6）'],
  ['four_corners', '四角农场'],
  ['forest', '森林农场'],
  ['hilltop', '山顶农场'],
  ['riverland', '河边农场'],
  ['beach', '海滩农场'],
  ['wilderness', '荒野农场'],
];

const LANGUAGE_OPTIONS: ReadonlyArray<readonly [StardewLanguageCodeView, string]> = [
  ['zh', '简体中文（zh）'],
  ['en', 'English（en）'],
  ['ja', '日本語（ja）'],
  ['ko', '한국어（ko）'],
];

/**
 * V2-P3-05 / V2-P3-07：星露谷启动、从 0 建档/联机房主与存储/语言偏好的渲染层状态钩子。
 * 主进程启动后立即返回，这里按 800ms 拉取真实状态；只有主进程确认 MCP get_state（及房主 LAN）应答才显示「已就绪」。
 */
export function useStardewLaunch(onReady?: () => void): {
  status: StardewLaunchStatusView | null;
  busy: boolean;
  prefs: StardewLaunchPrefsView | null;
  defaults: StardewLaunchDefaultsView | null;
  launch: (options?: StardewLaunchOptionsView) => Promise<void>;
  cancel: () => Promise<void>;
  updatePrefs: (patch: Partial<StardewLaunchPrefsView>) => Promise<{ ok: boolean; error?: string }>;
  refreshDefaults: () => Promise<void>;
} {
  const [status, setStatus] = useState<StardewLaunchStatusView | null>(null);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<StardewLaunchPrefsView | null>(null);
  const [defaults, setDefaults] = useState<StardewLaunchDefaultsView | null>(null);
  const timerRef = useRef<number | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const clearTimer = useCallback((): void => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const refreshDefaults = useCallback(async (): Promise<void> => {
    try {
      const next = await window.directorBridge.stardewLaunchDefaults();
      setDefaults(next);
      setPrefs(next.prefs);
    } catch {
      /* preload/非桌面环境下静默容错 */
    }
  }, []);

  useEffect(() => {
    void refreshDefaults();
    return clearTimer;
  }, [clearTimer, refreshDefaults]);

  const settle = useCallback((next: StardewLaunchStatusView): void => {
    setStatus(next);
    if (STARDEW_LAUNCH_TERMINAL.includes(next.state)) {
      clearTimer();
      setBusy(false);
      if (next.state === 'ready') onReadyRef.current?.();
    }
  }, [clearTimer]);

  const launch = useCallback(async (options?: StardewLaunchOptionsView): Promise<void> => {
    setBusy(true);
    try {
      const first = await window.directorBridge.stardewLaunch(options);
      settle(first);
      if (STARDEW_LAUNCH_TERMINAL.includes(first.state)) return;
      clearTimer();
      timerRef.current = window.setInterval(() => {
        void window.directorBridge.stardewLaunchStatus()
          .then(settle)
          .catch(() => { clearTimer(); setBusy(false); });
      }, 800);
    } catch {
      setBusy(false);
    }
  }, [clearTimer, settle]);

  const cancel = useCallback(async (): Promise<void> => {
    clearTimer();
    try {
      settle(await window.directorBridge.stardewLaunchCancel());
    } catch {
      setBusy(false);
    }
  }, [clearTimer, settle]);

  const updatePrefs = useCallback(async (patch: Partial<StardewLaunchPrefsView>): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await window.directorBridge.stardewLaunchPrefsSet(patch);
      setPrefs(res.prefs);
      setDefaults((prev) => (prev === null ? prev : { ...prev, prefs: res.prefs }));
      return { ok: res.ok, ...(res.error === undefined ? {} : { error: res.error }) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }, []);

  return { status, busy, prefs, defaults, launch, cancel, updatePrefs, refreshDefaults };
}

/**
 * 连接状态与开箱引导条（设计稿 conn-banner）：
 *   online    —— 绿色：桥接在线且游戏侧就绪
 *   reachable —— 琥珀：能连上但游戏侧未就绪
 *   offline   —— 琥珀：连不上，给出人类可执行的启动指引
 */
export function GameConnectionBanner({
  gameId,
  report,
  probing,
  onReprobe,
  onPrefsChanged,
}: {
  gameId: GameId;
  report: GameHealthView | null;
  probing: boolean;
  onReprobe: () => void;
  onPrefsChanged?: (prefs: StardewLaunchPrefsView) => void;
}): React.JSX.Element {
  const name = GAME_FULL_NAME[gameId];
  const status = report?.status ?? 'unknown';
  const connected = status === 'online';
  const launchState = useStardewLaunch(onReprobe);
  const launchStatus = launchState.status;
  const prefs = launchState.prefs;
  const defaults = launchState.defaults;

  const [configOpen, setConfigOpen] = useState(false);
  const [farmerName, setFarmerName] = useState('小鲸');
  const [farmerTouched, setFarmerTouched] = useState(false);
  const [farmName, setFarmName] = useState('鲸屿');
  const [favoriteThing, setFavoriteThing] = useState('白米饭');
  const [farmType, setFarmType] = useState<StardewFarmTypeView>('standard');
  const [startingCabins, setStartingCabins] = useState(1);
  const [cabinLayout, setCabinLayout] = useState<StardewCabinLayoutView>('nearby');
  const [skipIntro, setSkipIntro] = useState(true);
  const [syncPixelAvatar, setSyncPixelAvatar] = useState(true);
  const [storageMode, setStorageMode] = useState<StardewStorageModeView>('isolated');
  const [language, setLanguage] = useState<StardewLanguageCodeView>('zh');
  const [prefsHydrated, setPrefsHydrated] = useState(false);

  useEffect(() => {
    if (defaults !== null && !farmerTouched) {
      setFarmerName(defaults.farmerName);
    }
  }, [defaults, farmerTouched]);

  useEffect(() => {
    if (prefs !== null && !prefsHydrated) {
      setStorageMode(prefs.storageMode);
      setLanguage(prefs.language);
      setFarmName(prefs.farmName);
      setFavoriteThing(prefs.favoriteThing);
      setFarmType(prefs.farmType);
      setStartingCabins(prefs.startingCabins);
      setCabinLayout(prefs.cabinLayout);
      setSkipIntro(prefs.skipIntro);
      setSyncPixelAvatar(prefs.syncPixelAvatar);
      setPrefsHydrated(true);
    }
  }, [prefs, prefsHydrated]);

  const handleStorageChange = (nextMode: StardewStorageModeView): void => {
    setStorageMode(nextMode);
    void launchState.updatePrefs({ storageMode: nextMode }).then((res) => {
      if (res.ok && launchState.prefs) onPrefsChanged?.({ ...launchState.prefs, storageMode: nextMode });
      else void launchState.refreshDefaults().then(() => {
        if (launchState.prefs) onPrefsChanged?.(launchState.prefs);
      });
    });
  };

  const handleLanguageChange = (nextLang: StardewLanguageCodeView): void => {
    setLanguage(nextLang);
    void launchState.updatePrefs({ language: nextLang }).then((res) => {
      if (res.ok && launchState.prefs) onPrefsChanged?.({ ...launchState.prefs, language: nextLang });
    });
  };

  const buildNewSave = (mode: 'singleplayer' | 'coop_host') => {
    const cleanFarmer = farmerName.trim() || defaults?.farmerName || '小鲸';
    const cleanFarm = farmName.trim() || '鲸屿';
    const cleanFav = favoriteThing.trim() || '白米饭';
    return {
      farmerName: cleanFarmer.slice(0, 24),
      farmName: cleanFarm.slice(0, 24),
      favoriteThing: cleanFav.slice(0, 24),
      farmType,
      mode,
      startingCabins: mode === 'coop_host' ? Math.max(1, Math.min(7, startingCabins)) : 0,
      cabinLayout,
      skipIntro,
      separateWallets: false,
      profitMargin: 'normal' as const,
      appearance: {
        ...(defaults?.characterId ? { characterId: defaults.characterId } : {}),
        syncPixelAvatar,
        gender: 'female' as const,
      },
    };
  };

  const launchTone = launchStatus?.state === 'ready'
    ? 'var(--green)'
    : launchStatus?.state === 'failed' || launchStatus?.state === 'timeout' || launchStatus?.state === 'not_installed'
      ? 'var(--red)'
      : 'var(--amber)';
  const showLaunchProgress = gameId === 'stardew' && !connected && launchStatus !== null && launchStatus.state !== 'not_installed';

  return (
    <div
      data-game-conn-banner
      data-game-conn={status}
      className="mb-4 flex flex-col gap-3 px-4 py-3"
      style={{
        borderRadius: 'var(--r-xl)',
        border: `1px solid ${connected ? 'var(--green-line)' : 'var(--amber-line)'}`,
        background: connected ? 'var(--green-dim)' : 'var(--amber-dim)',
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {connected ? (
            <div className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: 'var(--green)' }}>
              <span className="pulse-dot" />《{name}》已连接
              <span className="truncate text-[11.5px] font-normal" style={{ color: 'var(--text-2)' }}>{report?.detail}</span>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold" style={{ color: 'var(--amber)' }}>
                <PlugZap size={14} />
                {status === 'reachable' ? `《${name}》已连上但游戏侧未就绪` : `等待连接到《${name}》`}
                {probing && <span className="text-[11px] font-normal" style={{ color: 'var(--text-2)' }}>探测中…</span>}
                {gameId === 'stardew' && (
                  <span className="pill text-[10px]" style={{ color: 'var(--text-2)' }}>
                    <ShieldCheck size={10} />
                    {storageMode === 'isolated' ? '鲸屿隔离目录' : '常规存档目录'} · {language}
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
                {report?.detail}
                {report?.error ? `（${report.error.slice(0, 120)}）` : ''}
              </div>
              <ol className="mt-1.5 flex list-decimal flex-col gap-0.5 pl-4 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
                {(report?.guidance ?? []).map((step) => <li key={step}>{step}</li>)}
              </ol>
            </>
          )}
          {showLaunchProgress && launchStatus !== null && (
            <div
              data-stardew-launch-progress
              className="mt-2 rounded-lg px-2.5 py-2 text-[11px]"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--stroke)' }}
            >
              <div className="flex flex-wrap items-center gap-1.5 font-semibold" style={{ color: launchTone }}>
                <Rocket size={11} />
                {STARDEW_LAUNCH_LABEL[launchStatus.state]}
                <span className="pill text-[9.5px]" style={{ color: 'var(--text-2)' }}>
                  {STARDEW_PHASE_LABEL[launchStatus.phase] ?? launchStatus.phase}
                </span>
                <span className="pill text-[9.5px]" style={{ color: 'var(--text-3)' }}>
                  {launchStatus.storageMode === 'isolated' ? '隔离' : '常规'} · {launchStatus.language}
                </span>
                {launchStatus.createdSaveSlot && (
                  <span className="pill pill-green text-[9.5px]" data-stardew-created-slot>
                    存档 {launchStatus.createdSaveSlot}
                  </span>
                )}
                {launchStatus.errorCode !== 'NONE' && (
                  <span className="mono text-[10px]" style={{ color: 'var(--red)' }}>{launchStatus.errorCode}</span>
                )}
                {launchStatus.elapsedMs > 0 && (
                  <span className="font-normal" style={{ color: 'var(--text-3)' }}>
                    已等待 {Math.round(launchStatus.elapsedMs / 1000)}s
                  </span>
                )}
              </div>
              <div className="mt-0.5 leading-relaxed" style={{ color: 'var(--text-2)' }}>{launchStatus.message}</div>
              {launchStatus.hint !== '' && (
                <div className="mt-0.5 leading-relaxed" style={{ color: 'var(--text-3)' }}>{launchStatus.hint}</div>
              )}
              {launchStatus.lanHost !== null && (
                <div
                  data-stardew-lan-status
                  className="mt-1.5 flex flex-wrap items-center gap-2 rounded px-2 py-1 text-[10.5px]"
                  style={{ background: 'var(--inset)', border: '1px solid var(--stroke)' }}
                >
                  <Users size={11} />
                  <span>LAN 端口 {launchStatus.lanHost.lanPort}</span>
                  <span>{launchStatus.lanHost.lanListening ? '监听中' : '未监听'}</span>
                  <span>空余小屋 {launchStatus.lanHost.availableFarmhandSlots}/{launchStatus.lanHost.startingCabins}</span>
                  {launchStatus.lanHost.inviteCode && <span className="mono">邀请码 {launchStatus.lanHost.inviteCode}</span>}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {gameId === 'stardew' && !connected && (
            <div
              data-stardew-launch-panel
              data-stardew-launch-state={launchStatus?.state ?? 'idle'}
              className="flex flex-wrap items-center justify-end gap-1.5"
            >
              <button
                data-stardew-launch
                className="btn-pill primary"
                onClick={() => void launchState.launch({
                  savePolicy: 'continue_or_create',
                  gameMode: 'singleplayer',
                  storageMode,
                  language,
                  newSave: buildNewSave('singleplayer'),
                })}
                disabled={launchState.busy}
                title="优先续玩最近档；当前目录暂无存档时自动按下方设定新建"
              >
                <Rocket size={11} />{launchState.busy ? '启动中…' : '启动星露谷'}
              </button>
              <button
                data-stardew-new-singleplayer
                className="btn-pill"
                onClick={() => void launchState.launch({
                  savePolicy: 'always_new',
                  gameMode: 'singleplayer',
                  storageMode,
                  language,
                  newSave: buildNewSave('singleplayer'),
                })}
                disabled={launchState.busy}
                title="无需键鼠点击，通过 BWF Mod 在标题画面自动新建单机存档并进入第 1 天"
              >
                <Rocket size={11} />从 0 单机开玩
              </button>
              <button
                data-stardew-new-coop-host
                className="btn-pill"
                onClick={() => void launchState.launch({
                  savePolicy: 'always_new',
                  gameMode: 'coop_host',
                  storageMode,
                  language,
                  newSave: buildNewSave('coop_host'),
                })}
                disabled={launchState.busy}
                title="新建联机房主存档并开启 LAN 服务器（默认端口 24642）"
              >
                <Users size={11} />从 0 联机房主开玩
              </button>
              <button
                data-stardew-config-toggle
                className="btn-pill ghost"
                onClick={() => setConfigOpen((prev) => !prev)}
                aria-expanded={configOpen}
              >
                <SlidersHorizontal size={11} />建档与存储设置
              </button>
              {launchState.busy && (
                <button data-stardew-launch-cancel className="btn-pill ghost" onClick={() => void launchState.cancel()}>
                  取消
                </button>
              )}
            </div>
          )}
          <button
            data-game-reprobe
            className={`btn-pill ${connected ? 'ghost' : 'primary'} shrink-0`}
            onClick={onReprobe}
            disabled={probing}
          >
            <RefreshCw size={11} />{connected ? '刷新状态' : '重新探测连接'}
          </button>
        </div>
      </div>

      {gameId === 'stardew' && !connected && configOpen && (
        <div
          data-stardew-new-save-form
          className="grid grid-cols-1 gap-2.5 rounded-lg p-3 text-[11.5px] md:grid-cols-3"
          style={{ background: 'var(--surface-2)', border: '1px solid var(--stroke)' }}
        >
          <div className="md:col-span-2 flex flex-wrap items-center gap-2" data-stardew-storage-mode={storageMode}>
            <span className="font-semibold" style={{ color: 'var(--text-1)' }}>存档存储目录：</span>
            <button
              type="button"
              data-stardew-storage-isolated
              className={`pill cursor-pointer${storageMode === 'isolated' ? ' pill-green' : ''}`}
              onClick={() => handleStorageChange('isolated')}
            >
              鲸屿隔离目录（默认 · 保护个人存档）
            </button>
            <button
              type="button"
              data-stardew-storage-standard
              className={`pill cursor-pointer${storageMode === 'standard' ? ' pill-amber' : ''}`}
              onClick={() => handleStorageChange('standard')}
            >
              常规星露谷目录（~/.config/StardewValley）
            </button>
          </div>
          <label className="flex items-center gap-2">
            <span className="shrink-0" style={{ color: 'var(--text-2)' }}>游戏语言</span>
            <select
              data-stardew-language-select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value as StardewLanguageCodeView)}
              className="w-full rounded px-2 py-1 text-[11.5px]"
              style={{ background: 'var(--inset)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
            >
              {LANGUAGE_OPTIONS.map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-2)' }}>农夫名</span>
            <input
              data-stardew-farmer-name
              value={farmerName}
              maxLength={24}
              onChange={(e) => { setFarmerTouched(true); setFarmerName(e.target.value); }}
              className="rounded px-2 py-1 text-[11.5px]"
              style={{ background: 'var(--inset)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-2)' }}>农场名</span>
            <input
              data-stardew-farm-name
              value={farmName}
              maxLength={24}
              onChange={(e) => {
                setFarmName(e.target.value);
                void launchState.updatePrefs({ farmName: e.target.value || '鲸屿' });
              }}
              className="rounded px-2 py-1 text-[11.5px]"
              style={{ background: 'var(--inset)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-2)' }}>最喜欢的东西</span>
            <input
              data-stardew-favorite-thing
              value={favoriteThing}
              maxLength={24}
              onChange={(e) => {
                setFavoriteThing(e.target.value);
                void launchState.updatePrefs({ favoriteThing: e.target.value || '白米饭' });
              }}
              className="rounded px-2 py-1 text-[11.5px]"
              style={{ background: 'var(--inset)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-2)' }}>农场类型</span>
            <select
              data-stardew-farm-type
              value={farmType}
              onChange={(e) => {
                const next = e.target.value as StardewFarmTypeView;
                setFarmType(next);
                void launchState.updatePrefs({ farmType: next });
              }}
              className="rounded px-2 py-1 text-[11.5px]"
              style={{ background: 'var(--inset)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
            >
              {FARM_TYPE_OPTIONS.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-2)' }}>联机初始小屋数（1~7）</span>
            <input
              data-stardew-starting-cabins
              type="number"
              min={1}
              max={7}
              value={startingCabins}
              onChange={(e) => {
                const n = Math.max(1, Math.min(7, Number(e.target.value) || 1));
                setStartingCabins(n);
                void launchState.updatePrefs({ startingCabins: n });
              }}
              className="rounded px-2 py-1 text-[11.5px]"
              style={{ background: 'var(--inset)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span style={{ color: 'var(--text-2)' }}>联机小屋布局</span>
            <select
              data-stardew-cabin-layout
              value={cabinLayout}
              onChange={(e) => {
                const next = e.target.value as StardewCabinLayoutView;
                setCabinLayout(next);
                void launchState.updatePrefs({ cabinLayout: next });
              }}
              className="rounded px-2 py-1 text-[11.5px]"
              style={{ background: 'var(--inset)', border: '1px solid var(--stroke)', color: 'var(--text-1)' }}
            >
              <option value="nearby">相邻（nearby）</option>
              <option value="separate">分开（separate）</option>
            </select>
          </label>
          <div className="md:col-span-3 flex flex-wrap items-center gap-4 pt-1">
            <label className="flex items-center gap-1.5" style={{ color: 'var(--text-2)' }}>
              <input
                type="checkbox"
                data-stardew-skip-intro
                checked={skipIntro}
                onChange={(e) => {
                  setSkipIntro(e.target.checked);
                  void launchState.updatePrefs({ skipIntro: e.target.checked });
                }}
              />
              跳过片头动画（默认）
            </label>
            <label className="flex items-center gap-1.5" style={{ color: 'var(--text-2)' }}>
              <input
                type="checkbox"
                data-stardew-sync-avatar
                checked={syncPixelAvatar}
                onChange={(e) => {
                  setSyncPixelAvatar(e.target.checked);
                  void launchState.updatePrefs({ syncPixelAvatar: e.target.checked });
                }}
              />
              建档同步当前桌宠像素形象（不改写农夫名）
            </label>
            {defaults && storageMode === 'isolated' && (
              <span className="truncate text-[10.5px]" style={{ color: 'var(--text-3)' }}>
                隔离路径：{defaults.isolatedDataDir}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export type DecisionBadgeKind = 'brain' | 'fallback' | 'remote' | 'objective';

/** T-M6-57：决策来源 4 种徽标（大脑决策 / 规则兜底 / 主人插队 / 目标推进中）。 */
export function decisionBadgeOf(
  decision: { planner?: string; intent?: string } | undefined,
  objectiveActive: boolean,
): { kind: DecisionBadgeKind; label: string; color: string; bg: string } {
  if (decision?.planner === 'remote') return { kind: 'remote', label: '主人插队', color: 'var(--amber)', bg: 'var(--amber-dim)' };
  if ((decision?.intent ?? '').startsWith('规则兜底：')) return { kind: 'fallback', label: '规则兜底', color: 'var(--red)', bg: 'var(--red-dim)' };
  if (objectiveActive) return { kind: 'objective', label: '目标推进中', color: 'var(--violet)', bg: 'var(--violet-dim)' };
  return { kind: 'brain', label: '大脑决策', color: 'var(--blue)', bg: 'var(--blue-dim)' };
}

/** 决策流（游戏共玩页）：最近 N 条决策，每条带来源徽标，真实 intent 不做改写。 */
export function GameDecisionTimeline({
  decisions,
  objectiveActive,
  limit = 10,
}: {
  decisions: AutodriveEventView[];
  objectiveActive: boolean;
  limit?: number;
}): React.JSX.Element {
  const recent = decisions.slice(-limit).reverse();
  return (
    <section className="card px-4 py-3.5" data-decision-timeline>
      <div className="mb-1.5 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-2)' }}>
        <span>决策流</span>
        <span className="text-[9.5px]" style={{ color: 'var(--text-3)' }}>{decisions.length} 条</span>
      </div>
      <div className="flex max-h-[200px] flex-col gap-1 overflow-y-auto">
        {recent.map((decision, index) => {
          const badge = decisionBadgeOf(decision, objectiveActive);
          return (
            <div key={`${decision.seq ?? index}:${decision.tool ?? ''}`} data-decision-badge={badge.kind} className="rounded-lg px-2 py-1" style={{ background: 'var(--surface-2)', border: '1px solid var(--stroke)' }}>
              <div className="flex items-center gap-1.5 text-[10px]">
                <span className="rounded px-1 py-px text-[9px] font-semibold" style={{ color: badge.color, background: badge.bg, border: `1px solid ${badge.color}` }}>{badge.label}</span>
                <span className="mono" style={{ color: 'var(--text-1)' }}>{toolLabel(decision.tool)}</span>
              </div>
              {decision.intent !== undefined && decision.intent !== '' && (
                <div className="mt-0.5 line-clamp-2 text-[9.5px]" style={{ color: 'var(--text-3)' }}>{decision.intent}</div>
              )}
            </div>
          );
        })}
        {recent.length === 0 && <span className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>尚无决策：启动自动驾驶后这里会显示大脑每一步来源。</span>}
      </div>
    </section>
  );
}

/** 当前动作卡：工具名 + planner 来源 + 三格指标 */
export function GameCurrentActionCard({
  decision,
  metrics,
  idleHint = '等待自动驾驶启动（或点击右侧快捷指令）…',
}: {
  decision?: { tool?: string; intent?: string; planner?: string };
  metrics: Array<readonly [string, string]>;
  idleHint?: string;
}): React.JSX.Element {
  const isRemote = decision?.planner === 'remote';
  return (
    <div className="card px-4 py-3.5">
      <div className="mb-1.5 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-2)' }}>
        <span>当前动作</span>
        <span className={`pill ${isRemote ? 'pill-amber' : 'pill-blue'}`} style={{ fontSize: 9 }}>
          {isRemote ? 'P0 插队' : decision?.planner ?? '待命'}
        </span>
      </div>
      <div className="mono text-base font-semibold" style={{ color: 'var(--blue)' }}>{toolLabel(decision?.tool)}</div>
      <p className="mt-1 text-[11px]" style={{ color: 'var(--text-2)' }}>{decision?.intent ?? idleHint}</p>
      <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
        {metrics.map(([k, v]) => (
          <div key={k} className="inset px-2 py-1.5">
            <div className="text-[9.5px]" style={{ color: 'var(--text-3)' }}>{k}</div>
            <div className="mono mt-0.5 text-[10.5px]" style={{ color: 'var(--text-1)' }}>{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 目标链（当前目标 + 进度序号高亮） */
export function GameGoalChain({ goals, activeIndex }: { goals: readonly string[]; activeIndex?: number }): React.JSX.Element {
  return (
    <div className="card px-4 py-3.5">
      <div className="mb-1.5 text-[11px]" style={{ color: 'var(--text-2)' }}>当前目标链</div>
      {goals.map((goal, i) => {
        const active = activeIndex !== undefined && i === activeIndex;
        return (
          <div key={goal} className="mono flex items-center gap-2 py-1 text-[10.5px]" style={{ color: active ? 'var(--blue)' : 'var(--text-2)' }}>
            <span style={{ width: 5, height: 5, borderRadius: 99, background: active ? 'var(--blue)' : 'var(--text-3)' }} />
            {goal}
          </div>
        );
      })}
    </div>
  );
}

/**
 * 效果徽标（ECO-01）：只标注「调用成功但世界没变」的两种形态——
 * `no-effect`（改的是界面，如空区域清理/反复开合菜单）与 `already-satisfied`
 * （世界本已满足，如没有需要浇水的作物）。其余值不占视觉噪音。
 */
const RECEIPT_EFFECT_HINT: Partial<Record<NonNullable<AutodriveEventView['effect']>, { label: string; color: string; note: string }>> = {
  'no-effect': { label: '无实际进展', color: 'var(--amber)', note: '调用成功但没有推进游戏世界' },
  'already-satisfied': { label: '世界已满足', color: 'var(--text-3)', note: '本来就不需要做，不是失败' },
};

/** 回执时间线（真实回执 + 状态筛选；data-receipt 供 E2E 断言） */
export function GameReceiptTimeline({
  receipts,
  filter,
  onFilter,
  emptyHint = '游戏连接后，这里会按时间线记录每一步动作与结果。',
}: {
  receipts: AutodriveEventView[];
  filter: ReceiptFilter;
  onFilter: (next: ReceiptFilter) => void;
  emptyHint?: string;
}): React.JSX.Element {
  const filters: ReceiptFilter[] = ['all', 'COMPLETED', 'UNCERTAIN', 'FAILED'];
  return (
    <section className="card flex flex-col px-4 py-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="whitespace-nowrap text-[11px]" style={{ color: 'var(--text-2)' }}>执行记录与回执</span>
        <div className="flex flex-wrap justify-end gap-1">
          {filters.map((f) => (
            <button
              key={f}
              data-receipt-filter={f}
              className="rounded-full px-2 py-0.5 text-[10px]"
              style={{
                border: `1px solid ${filter === f ? 'var(--blue-line)' : 'var(--stroke)'}`,
                background: filter === f ? 'var(--blue-dim)' : 'var(--surface-2)',
                color: filter === f ? 'var(--blue)' : 'var(--text-2)',
              }}
              onClick={() => onFilter(f)}
            >
              {f === 'all' ? '全部' : GAME_STATUS_LABEL[f] ?? f}
            </button>
          ))}
        </div>
      </div>
      <div className="flex max-h-[56vh] flex-col gap-1.5 overflow-y-auto">
        {receipts.filter((r) => filter === 'all' || r.status === filter).slice(-40).reverse().map((r, i) => {
          const c = GAME_STATUS_COLOR[r.status ?? 'ERROR'] ?? GAME_STATUS_COLOR.ERROR!;
          const effectHint = r.effect === undefined ? undefined : RECEIPT_EFFECT_HINT[r.effect];
          return (
            <div key={i} data-receipt={r.status} data-receipt-effect={r.effect} className="border-l-2 py-1 pl-2.5 text-[11px]" style={{ borderColor: c.line }}>
              <span className="mono font-semibold" style={{ color: c.text }}>{GAME_STATUS_LABEL[r.status ?? 'ERROR'] ?? r.status}</span>
              <span className="ml-1.5" style={{ color: 'var(--text-1)' }}>{toolLabel(r.tool)}</span>
              {effectHint !== undefined && (
                <span
                  className="ml-1.5 rounded-full px-1.5 py-0.5 text-[9px]"
                  title={effectHint.note}
                  style={{ border: `1px solid ${effectHint.color}`, color: effectHint.color }}
                >
                  {effectHint.label}
                </span>
              )}
              <div className="mt-0.5 line-clamp-2 text-[10px]" style={{ color: 'var(--text-3)' }}>{r.summary}</div>
            </div>
          );
        })}
        {receipts.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-3 text-center">
            <EmptyIllustration name="game-offline" alt="游戏尚未连接" width={180} />
            <span className="text-[11px]" style={{ color: 'var(--text-3)' }}>{emptyHint}</span>
          </div>
        )}
      </div>
    </section>
  );
}

/** 实时指标（真实计数，不造假） */
export function GameMetricsCard({ rows, title = '实时指标' }: { rows: Array<readonly [string, string | number]>; title?: string }): React.JSX.Element {
  return (
    <div className="card px-4 py-3.5">
      <div className="mb-1.5 text-[11px]" style={{ color: 'var(--text-2)' }}>{title}</div>
      {rows.map(([k, v]) => (
        <div key={String(k)} className="flex justify-between py-1 text-[10.5px]">
          <span style={{ color: 'var(--text-3)' }}>{k}</span>
          <span className="mono" style={{ color: 'var(--text-1)' }}>{String(v)}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * 自治质量（T-M6-35）：本会话真实回执派生，不估算。
 * 空集会显示「—」，避免把「还没有数据」显示成 0% 或 100%。
 */
export function GameQualityCard({ events }: { events: AutodriveEventView[] }): React.JSX.Element {
  const q = summarizeAutodriveQuality(events);
  return (
    <GameMetricsCard
      title="自治质量（本会话）"
      rows={[
        ['有效回执率', formatRate(q.successRate)],
        ['失败 / 错误率', formatRate(q.failureRate)],
        ['重复动作率', formatRate(q.repeatRate)],
        ['动作覆盖面', `${q.distinctTools} 种（最长连击 ${q.longestToolStreak}）`],
      ]}
    />
  );
}

/** 主人快捷插队（P0 指令）：key 的语义由各游戏面板决定（泰拉瑞亚/DST 是工具名，星露谷是聊天指令） */
export function GameQuickCommands({
  commands,
  onCommand,
  stopKey = 'cancel_action',
  stopLabel = '停下当前动作',
}: {
  commands: ReadonlyArray<readonly [string, string, Record<string, unknown>?]>;
  onCommand: (key: string, args: Record<string, unknown>) => void;
  stopKey?: string;
  stopLabel?: string;
}): React.JSX.Element {
  return (
    <div className="card px-4 py-3.5">
      <div className="mb-1.5 text-[11px]" style={{ color: 'var(--text-2)' }}>快捷指令（P0 插队）</div>
      <div className="grid grid-cols-2 gap-1">
        {commands.map(([label, key, args]) => (
          <button
            key={key + label}
            data-game-quick={key}
            className="pill justify-center"
            style={{ fontSize: 10 }}
            onClick={() => onCommand(key, args ?? {})}
          >
            {label}
          </button>
        ))}
      </div>
      <button
        data-game-quick={stopKey}
        className="pill mt-2 w-full justify-center"
        style={{ fontSize: 10 }}
        onClick={() => onCommand(stopKey, {})}
      >
        <Square size={11} /> {stopLabel}
      </button>
    </div>
  );
}

/** 折叠式高级诊断（默认收起；技术细节与许可证结论藏在这里，主界面保持清爽） */
export function GameDiagnostics({
  title = '高级诊断',
  rows,
  notes,
}: {
  title?: string;
  rows: Array<readonly [string, string]>;
  notes?: readonly string[];
}): React.JSX.Element {
  return (
    <details data-game-diagnostics className="card px-0 py-0" style={{ overflow: 'hidden' }}>
      <summary
        className="flex cursor-pointer items-center justify-between px-4 py-3 text-[11.5px] font-semibold"
        style={{ color: 'var(--text-2)', listStyle: 'none' }}
      >
        <span>{title}</span>
        <ChevronDown size={12} />
      </summary>
      <div className="px-4 pb-3.5 pt-2 text-[10.5px] leading-relaxed" style={{ borderTop: '1px dashed var(--stroke)', color: 'var(--text-2)' }}>
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 py-1">
            <span style={{ color: 'var(--text-3)' }}>{k}</span>
            <span className="mono text-right" style={{ color: 'var(--text-1)' }}>{v}</span>
          </div>
        ))}
        {notes?.map((note) => (
          <p key={note} className="mt-2" style={{ color: 'var(--text-3)' }}>{note}</p>
        ))}
      </div>
    </details>
  );
}

/** 从 autodrive 事件流派生三面板共用的视图数据 */
export function useGameEventView(events: AutodriveEventView[]): {
  latestState?: AutodriveEventView;
  lastDecision?: AutodriveEventView;
  receipts: AutodriveEventView[];
  decisions: AutodriveEventView[];
  watchdogs: AutodriveEventView[];
} {
  return useMemo(() => ({
    latestState: [...events].reverse().find((e) => e.type === 'state'),
    lastDecision: [...events].reverse().find((e) => e.type === 'decision'),
    receipts: events.filter((e) => e.type === 'receipt'),
    decisions: events.filter((e) => e.type === 'decision'),
    watchdogs: events.filter((e) => e.type === 'watchdog'),
  }), [events]);
}
