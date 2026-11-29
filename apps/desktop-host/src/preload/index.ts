/**
 * preload 桥（contextIsolation 开启）：renderer ↔ main 的唯一通道。
 * forceAlpha 仅在 PET_STAGE_E2E=1 时暴露（运行期安全锁）。
 */
import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { PetBubbleKind, PetBubbleMood } from '@workbench/shared-protocol';

const TEST_MODE = process.env.PET_STAGE_E2E === '1';

/**
 * 中控台桥（T-dir-01，Magpie 交互思想）：供应商凭据/模型发现只经主进程。
 * 明文 key 只上行、永不下行——渲染进程拿到的只有掩码。
 */
contextBridge.exposeInMainWorld('directorBridge', {
  saveProviderKey: (providerId: string, plainKey: string): Promise<{ ok: boolean; error?: string; mask?: string }> =>
    ipcRenderer.invoke('providers:save-key', providerId, plainKey),
  providerKeyMask: (providerId: string): Promise<{ ok: boolean; error?: string; mask?: string }> =>
    ipcRenderer.invoke('providers:key-mask', providerId),
  // T-M6-66①：Key 来源与可用性（已加载 / 解密失败需重填 / 系统加密不可用 / mock 隔离库）
  providerVaultStatus: (providerIds: string[]): Promise<unknown> =>
    ipcRenderer.invoke('providers:vault-status', providerIds),
  copyProviderKey: (providerId: string): Promise<{ ok: boolean; error?: string; mask?: string }> =>
    ipcRenderer.invoke('providers:copy-key', providerId),
  checkProviderBalance: (providerId: string): Promise<{ ok: boolean; error?: string; text?: string; raw?: string }> =>
    ipcRenderer.invoke('providers:check-balance', providerId),
  discoverModels: (args: { providerId: string; baseUrl: string; protocol?: 'openai' | 'anthropic' }): Promise<{ ok: boolean; error?: string; models?: string[] }> =>
    ipcRenderer.invoke('providers:discover-models', args),
  testProviderChat: (args: { providerId: string; baseUrl: string; modelId: string; protocol?: 'openai' | 'anthropic'; decision?: boolean }): Promise<{ ok: boolean; error?: string; latencyMs?: number }> =>
    ipcRenderer.invoke('providers:test-chat', args),
  openKeyConsole: (url: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('providers:open-external', url),
  providerImportPickFile: (): Promise<{ ok: boolean; path?: string; error?: string }> =>
    ipcRenderer.invoke('providers:import-pick-file'),
  providerImportScan: (args: { source: 'magpie' | 'ccswitch' | 'file'; filePath?: string }): Promise<unknown> =>
    ipcRenderer.invoke('providers:import-scan', args),
  providerImportApply: (args: { source: 'magpie' | 'ccswitch' | 'file'; filePath?: string; selectedIds: string[]; policy: 'skip' | 'overwrite' }): Promise<unknown> =>
    ipcRenderer.invoke('providers:import-apply', args),
  // autodrive（T-M5-02）：启停/插队/事件订阅（事件经桥中继为 CustomEvent）
  autodriveStart: (gameId?: 'stardew' | 'terraria' | 'dst'): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('autodrive:start', gameId),
  autodriveStop: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('autodrive:stop'),
  autodriveObjectiveStatus: (): Promise<{ ok: boolean; objective: string | null }> => ipcRenderer.invoke('autodrive:objective-status'),
  autodriveClearObjective: (): Promise<{ ok: boolean; had?: boolean; objective?: string }> => ipcRenderer.invoke('autodrive:clear-objective'),
  autodriveStatus: (): Promise<{ running: boolean; gameId?: 'stardew' | 'terraria' | 'dst'; sessionId?: string; generation?: number; humanControl?: boolean; events?: unknown[] }> => ipcRenderer.invoke('autodrive:status'),
  // T-M6-73 临时接管：active=true 让 AI 立刻停手（取消在飞动作、停决策与 keepalive），false 交还并返回摘要
  autodriveSetHumanControl: (active: boolean): Promise<{
    ok: boolean;
    humanControl: boolean;
    summary?: string | null;
    warning?: string;
    gameSync?: { applied: boolean; reachable: boolean; supported: boolean; playerInControl: boolean };
  }> => ipcRenderer.invoke('autodrive:set-human-control', active),
  // T-M6-27：expectedSessionId 用于拒绝来自已切换会话的迟到指令（可选，省略保持兼容）
  autodriveDirective: (tool: string, args: Record<string, unknown>, intent: string, expectedSessionId?: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('autodrive:directive', tool, args, intent, expectedSessionId),
  onAutodriveEvent: (handler: (event: unknown) => void) => {
    ipcRenderer.on('autodrive:event', (_e, event) => handler(event));
  },
  // 三游戏桥接探活（T-M6-25）：只读探测 18080/18090/18100，返回 online/reachable/offline 三态
  gameHealth: (gameId: 'stardew' | 'terraria' | 'dst', endpoint?: string): Promise<unknown> =>
    ipcRenderer.invoke('game:health', gameId, endpoint),
  // DST 状态快照（补齐 T-M7-D5 面板缺失的 /state 注入）
  gameDstState: (): Promise<unknown> => ipcRenderer.invoke('game:dst-state'),
  // V2-P3-05 / V2-P3-07 星露谷启动与从 0 建档/建角色（E2E 下主进程装配假启动器）
  stardewLaunch: (options?: Record<string, unknown>): Promise<unknown> =>
    ipcRenderer.invoke('stardew:launch', options ?? {}),
  stardewLaunchStatus: (): Promise<unknown> => ipcRenderer.invoke('stardew:launch-status'),
  stardewLaunchCancel: (): Promise<unknown> => ipcRenderer.invoke('stardew:launch-cancel'),
  stardewLaunchPrefsGet: (): Promise<unknown> => ipcRenderer.invoke('stardew:launch-prefs-get'),
  stardewLaunchPrefsSet: (update: Record<string, unknown>): Promise<unknown> =>
    ipcRenderer.invoke('stardew:launch-prefs-set', update),
  stardewLaunchDefaults: (): Promise<unknown> => ipcRenderer.invoke('stardew:launch-defaults'),
  // harness（T-M6-02）：ACP agents 统管
  harnessPresets: (): Promise<Array<{ id: string; label: string; command: string | null; authHint: string }>> =>
    ipcRenderer.invoke('harness:presets'),
  harnessStart: (presetId: string): Promise<{ ok: boolean; error?: string; authMethods?: string[] }> =>
    ipcRenderer.invoke('harness:start', presetId),
  harnessPrompt: (presetId: string, text: string): Promise<{ ok: boolean; error?: string; sessionId?: string }> =>
    ipcRenderer.invoke('harness:prompt', presetId, text),
  harnessPermission: (presetId: string, requestId: number, outcome: 'allow' | 'always' | 'reject'): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('harness:permission', presetId, requestId, outcome),
  harnessStop: (presetId: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('harness:stop', presetId),
  harnessStatus: (): Promise<Array<{ presetId: string; label: string; running: boolean; sessions: string[] }>> =>
    ipcRenderer.invoke('harness:status'),
  // T-M6-31：外部插件生产链路（发现/启停/工具/审批/错误）
  pluginList: (): Promise<unknown> => ipcRenderer.invoke('plugin:list'),
  pluginToggle: (id: string, enabled: boolean): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('plugin:toggle', id, enabled),
  pluginTools: (): Promise<Array<{ name: string; pluginId: string; policy: 'allow' | 'ask' | 'deny'; description: string }>> =>
    ipcRenderer.invoke('plugin:tools'),
  pluginInvoke: (name: string, args?: unknown): Promise<{ ok: boolean; result?: unknown; error?: string }> =>
    ipcRenderer.invoke('plugin:invoke', name, args ?? {}),
  pluginApprove: (name: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('plugin:approve', name),
  pluginErrors: (): Promise<Array<{ id: string; error: string; phase: string }>> => ipcRenderer.invoke('plugin:errors'),
  pluginClearErrors: (): Promise<void> => ipcRenderer.invoke('plugin:clear-errors'),
  onPluginEvent: (handler: (event: { event: string; payload: unknown }) => void): void => {
    ipcRenderer.on('plugin:event', (_e, event) => handler(event));
  },
  // T-M6-37 直播最小链路（[SIMULATION] 回放 + 真实 hub 管线）
  liveIngest: (raw: unknown): Promise<{ status: string; reason?: string }> => ipcRenderer.invoke('live:ingest', raw),
  liveReplay: (): Promise<number> => ipcRenderer.invoke('live:replay'),
  liveSnapshot: (): Promise<unknown> => ipcRenderer.invoke('live:snapshot'),
  liveHistory: (): Promise<unknown> => ipcRenderer.invoke('live:history'),
  liveClear: (): Promise<void> => ipcRenderer.invoke('live:clear'),
  onLiveBatch: (handler: (batch: unknown) => void): void => {
    ipcRenderer.on('live:batch', (_e, batch) => handler(batch));
  },
  onHarnessEvent: (handler: (event: unknown) => void) => {
    ipcRenderer.on('harness:event', (_e, event) => handler(event));
  },
  // pets 动作库（T-M5-16，D16）：manifest + 预览
  petsManifest: (): Promise<{ ok: boolean; manifest?: unknown; error?: string }> => ipcRenderer.invoke('pets:manifest'),
  petsPreview: (action: string, clipId: string | null): Promise<{ ok: boolean }> => ipcRenderer.invoke('pets:preview', action, clipId),
  // T-M6-45 随包素材目录（全量动作/槽位/皮肤/字体）与素材根路径
  petStudioCatalog: (): Promise<unknown> => ipcRenderer.invoke('pet:studio-catalog'),
  petPacksRoot: (): Promise<string> => ipcRenderer.invoke('pet:packs-root'),
  // V2-P2-11K：动作片段注册（把外部平台处理好的 WebM 注册成桌宠真的会播的动作）
  petActionCatalog: (): Promise<unknown> => ipcRenderer.invoke('pet:action-catalog'),
  petActionClips: (characterId: string): Promise<unknown> => ipcRenderer.invoke('pet:action-clips', characterId),
  petActionClipImport: (input: unknown): Promise<unknown> => ipcRenderer.invoke('pet:action-clip-import', input),
  petActionClipUnregister: (input: unknown): Promise<unknown> => ipcRenderer.invoke('pet:action-clip-unregister', input),
  petActionClipRollback: (input: unknown): Promise<unknown> => ipcRenderer.invoke('pet:action-clip-rollback', input),
  petActionPickVideo: (): Promise<{ ok: boolean; path?: string }> => ipcRenderer.invoke('pet:action-pick-video'),
  // V2-P2-11T：把内置角色 fork 成 userData 下的可写副本（清单可写 → 能注册新动作）
  petCharacterFork: (input: unknown): Promise<unknown> => ipcRenderer.invoke('pet:character-fork', input),
  // V2-P2-11U：精确预览「某个角色的某一条片段」（只发给那个角色的桌宠窗口）
  petPreviewClip: (input: unknown): Promise<unknown> => ipcRenderer.invoke('pet:preview-clip', input),
  // V2-P2-11X：让桌宠做个花活（按类别挑一条氛围片段 → 精确派发给该角色的桌宠窗口）
  petAmbientPerform: (input: unknown): Promise<unknown> => ipcRenderer.invoke('pet:ambient-perform-intent', input),
  /** V2-P2-11Y：花活运行时只读诊断（返回真正进 LLM 的 persona prompt 与节流状态） */
  petAmbientRuntimeStatus: (): Promise<unknown> => ipcRenderer.invoke('pet:ambient-runtime-status'),
  // V2-P2-11N：按动作取提示词包（主提示词 / 负面词 / 生成规格 / 适用参考图）
  petActionPrompt: (actionId: string): Promise<unknown> => ipcRenderer.invoke('pet:action-prompt', actionId),
  // V2-P2-11P：批量生成预检（预算闸门 + 生产计划；**不调用任何平台、不产生费用**）
  petBatchPlan: (input: unknown): Promise<unknown> => ipcRenderer.invoke('pet:batch-plan', input),
  // V2-P2-11R：按文件名反查动作（匹配不上就如实说匹配不上，绝不猜）
  petMatchAction: (input: unknown): Promise<unknown> => ipcRenderer.invoke('pet:match-action', input),
  // 饭碗档位（D16）：投喂与余额查询（autodrive 扣米在主进程）
  riceFeed: (grains: number): Promise<{ ok: boolean; balance: number }> => ipcRenderer.invoke('rice:feed', grains),
  riceStatus: (): Promise<{ balance: number; budget: number; consumedToday: number; level: string }> => ipcRenderer.invoke('rice:status'),
  // T-M6-65：DeepSeek/GLM 峰谷时段（中控台与托盘时间条）
  peakStatus: (): Promise<{ period: 'peak' | 'off-peak'; minutesOfDay: number; nextSwitchInMinutes: number; characterId: string; family: boolean; enabled: boolean; peakOutfitDay: string; peakOutfitOffPeak: string }> => ipcRenderer.invoke('pet:peak-status'),
  // T-M6-21 多角色注册表（切换由主进程写 prefs + 广播桌宠窗重载）
  characterList: (): Promise<Array<{ id: string; displayName: string; builtin: boolean; licenseScope: string; voiceId: string; packId?: string }>> => ipcRenderer.invoke('pet:character-list'),
  characterSelect: (id: string): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('pet:character-select', id),
  // 角色清单（V2-P2-11T：工坊要读副本角色的清单——内置角色在 petStage 分组里，中控台也读得到）
  characterManifest: (id: string): Promise<{ ok: boolean; manifest?: unknown; error?: string }> =>
    ipcRenderer.invoke('pet:character-manifest', id),
  // T-M6-22 多桌宠联机 agent 池
  coopEndpoints: (): Promise<unknown> => ipcRenderer.invoke('coop:endpoints'),
  coopStart: (id: string): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('coop:start', id),
  coopStop: (id: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('coop:stop', id),
  coopEndpointsSave: (endpoints: unknown[]): Promise<{ ok: boolean; error?: string; endpoints?: unknown[] }> =>
    ipcRenderer.invoke('coop:endpoints-save', endpoints),
  coopBlackboardGet: (): Promise<{ snapshot: unknown; messages: unknown[] }> => ipcRenderer.invoke('coop:blackboard-get'),
  coopGoalSet: (goal: unknown): Promise<{ ok: boolean; error?: string; goal?: unknown }> => ipcRenderer.invoke('coop:goal-set', goal),
  coopChatSend: (input: { text: string; mentions?: string[] }): Promise<{ ok: boolean; error?: string; route?: string; fallback?: boolean }> =>
    ipcRenderer.invoke('coop:chat-send', input),
  coopHuddleStart: (input?: { goalTitle?: string; reason?: string; note?: string }): Promise<{ ok: boolean; error?: string; fallback?: boolean; rounds?: number }> =>
    ipcRenderer.invoke('coop:huddle-start', input),
  coopLaunchStatus: (): Promise<unknown> => ipcRenderer.invoke('coop:launch-status'),
  // T-M6-47 DST 向导：token 只上行（主进程 0600 落盘），状态只回布尔
  coopDstStatus: (): Promise<{ clusterDir: string; tokenSaved: boolean; overridesSaved: boolean; sidecarEntry: string; sidecarAvailable: boolean; agents: Array<{ id: string; routingId: string; characterId: string }> }> =>
    ipcRenderer.invoke('coop:dst-status'),
  coopDstSaveToken: (token: string): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('coop:dst-save-token', token),
  coopLaunchHuman: (gameId: string): Promise<{ ok: boolean; error?: string; pid?: number }> => ipcRenderer.invoke('coop:launch-human', gameId),
  coopLaunchAi: (agentId: string): Promise<{ ok: boolean; error?: string; pid?: number; profileModsDir?: string; port?: number }> => ipcRenderer.invoke('coop:launch-ai', agentId),
  coopHelpRequest: (input: { agentId: string; reason: string }): Promise<{ ok: boolean; error?: string; mode?: string; helperAgentId?: string; fallback?: boolean }> =>
    ipcRenderer.invoke('coop:help-request', input),
  onCoopBlackboardUpdate: (handler: (payload: unknown) => void): (() => void) => {
    const listener = (_e: unknown, payload: unknown): void => handler(payload);
    ipcRenderer.on('coop:blackboard-update', listener);
    return () => ipcRenderer.removeListener('coop:blackboard-update', listener);
  },
  onCoopCommsMessage: (handler: (message: unknown) => void): (() => void) => {
    const listener = (_e: unknown, message: unknown): void => handler(message);
    ipcRenderer.on('coop:comms-message', listener);
    return () => ipcRenderer.removeListener('coop:comms-message', listener);
  },
  // T-M6-38 多桌宠窗口（agentId 级独立坐标/缩放/锁定）
  petWindowOpen: (agentId: string, characterId?: string): Promise<{ ok: boolean; error?: string; window?: unknown }> =>
    ipcRenderer.invoke('pet:window-open', agentId, characterId),
  petWindowClose: (agentId: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('pet:window-close', agentId),
  petWindowList: (): Promise<Array<{ agentId: string; characterId: string; visible: boolean; locked: boolean; bounds: { x: number; y: number; width: number; height: number } }>> =>
    ipcRenderer.invoke('pet:window-list'),
  petWindowPrefsSet: (agentId: string, update: { scale?: number; locked?: boolean; characterId?: string }): Promise<unknown> =>
    ipcRenderer.invoke('pet:window-prefs-set', agentId, update),
  onPetWindowListChanged: (handler: (list: unknown) => void): (() => void) => {
    const listener = (_e: unknown, list: unknown): void => handler(list);
    ipcRenderer.on('pet:window-list-changed', listener);
    return () => ipcRenderer.removeListener('pet:window-list-changed', listener);
  },
  petPackCatalog: (): Promise<unknown> => ipcRenderer.invoke('pet:pack-catalog'),
  petPackImport: (input?: { all?: boolean; packSlugs?: string[] }): Promise<unknown> => ipcRenderer.invoke('pet:pack-import', input),
  onPetPackImportProgress: (handler: (progress: unknown) => void): (() => void) => {
    const listener = (_e: unknown, progress: unknown): void => handler(progress);
    ipcRenderer.on('pet:pack-import-progress', listener);
    return () => ipcRenderer.removeListener('pet:pack-import-progress', listener);
  },
  onCoopSpeaker: (handler: (event: unknown) => void): (() => void) => {
    const listener = (_e: unknown, event: unknown): void => handler(event);
    ipcRenderer.on('coop:speaker', listener);
    return () => ipcRenderer.removeListener('coop:speaker', listener);
  },
  // 桌宠桌面偏好（T-M6-20 缩放滑块 / T-M6-19 拖拽手感）
  prefsGet: (): Promise<unknown> => ipcRenderer.invoke('pet:prefs-get'),
  prefsSet: (update: Record<string, unknown>): Promise<unknown> => ipcRenderer.invoke('pet:prefs-set', update),
  onGlobalPrefsChanged: (handler: (prefs: unknown) => void): (() => void) => {
    const listener = (_e: unknown, prefs: unknown): void => handler(prefs);
    ipcRenderer.on('pet:global-prefs-changed', listener);
    return () => ipcRenderer.removeListener('pet:global-prefs-changed', listener);
  },
  // 运行时大脑配置（Dexie 套餐/槽位 → 主进程 gateway；不含任何密钥）
  brainApplyConfig: (config: unknown): Promise<unknown> => ipcRenderer.invoke('brain:apply-config', config),
  // LLM 大脑（T-M6-01 完整版）
  plannerSwitch: (mode: 'rule' | 'llm'): Promise<{ ok: boolean; error?: string; mode?: string }> => ipcRenderer.invoke('planner:switch', mode),
  plannerStatus: (): Promise<{ mode: string; llmReady: boolean }> => ipcRenderer.invoke('planner:status'),
  chatSay: (text: string): Promise<{ ok: boolean; error?: string; reply?: string; reflex?: boolean }> => ipcRenderer.invoke('chat:say', text),
  guidesLoad: (): Promise<{ ok: boolean; error?: string; topics?: string[] }> => ipcRenderer.invoke('guides:load'),
  // 语音（D11 第一版：macOS say 引擎）
  voiceSpeak: (text: string, scene: 'normal' | 'inner' | 'p0'): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('voice:speak', { text, scene }),
  // T-M6-33：实际语音后端（mcode / say / unsupported），界面如实展示
  voiceBackend: (): Promise<{ backend: 'mcode' | 'say' | 'unsupported'; detail: string }> =>
    ipcRenderer.invoke('voice:backend'),
  voiceConfigGet: (): Promise<{ enabled: boolean; innerVoice: boolean; volume: number; ratePercent: number; voice: string; pitchMul: number }> =>
    ipcRenderer.invoke('voice:config:get'),
  voiceConfigSet: (patch: { enabled?: boolean; innerVoice?: boolean; volume?: number; ratePercent?: number; voice?: string; pitchMul?: number; voiceId?: string }): Promise<{ enabled: boolean; innerVoice: boolean; volume: number; ratePercent: number; voice: string; pitchMul: number; voiceId: string }> =>
    ipcRenderer.invoke('voice:config:set', patch),
  voiceCatalog: (): Promise<{
    voices: Array<{ id: string; label: string; desc: string }>;
    modes: Array<{ id: string; label: string; emotion: string; pitch: number; speed: number; volume: number }>;
    currentVoiceId: string;
  }> => ipcRenderer.invoke('voice:catalog'),
  voiceAudition: (voiceId: string, mode: string, text?: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('voice:audition', voiceId, mode, text),
  // T-M6-46 语音中心：9 角色声线绑定条（每角色独立覆盖，落 userData/voice-bindings.json）
  voiceCharacterBindings: (): Promise<Array<{ characterId: string; displayName: string; voiceId: string; defaultVoiceId: string; overridden: boolean }>> =>
    ipcRenderer.invoke('voice:character-bindings'),
  voiceCharacterBind: (characterId: string, voiceId: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('voice:character-bind', characterId, voiceId),
  // 星露谷 Mod 管理（T-M6-06）：只经主进程读写玩家 Mods 目录
  modsState: (): Promise<unknown> => ipcRenderer.invoke('mods:state'),
  // BWF 游戏内 HUD 开关（T-M6-16）：默认关闭；主进程持久化 + /settings 运行时下发
  modsSetBwfHud: (value: boolean): Promise<{
    ok: boolean; showHud?: boolean; applied?: boolean; needsGameRestart?: boolean; gameOffline?: boolean; error?: string;
  }> => ipcRenderer.invoke('mods:set-bwf-hud', value),
  modsSetBwfPort: (port: number): Promise<{
    ok: boolean; port?: number; configSynced?: boolean; configUpdated?: boolean; configPath?: string; warning?: string; needsGameRestart?: boolean; error?: string;
  }> => ipcRenderer.invoke('mods:set-bwf-port', port),
  modsSetDir: (dir: string): Promise<unknown> => ipcRenderer.invoke('mods:set-dir', dir),
  modsScan: (): Promise<unknown> => ipcRenderer.invoke('mods:scan'),
  modsToggle: (folderName: string, enabled: boolean): Promise<unknown> => ipcRenderer.invoke('mods:toggle', folderName, enabled),
  modsInstallZip: (): Promise<unknown> => ipcRenderer.invoke('mods:install-zip'),
  modsOpenDir: (): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('mods:open-dir'),
  // 记忆图谱（T-M5-04）
  memoryQuery: (query: string): Promise<{
    ok: boolean;
    context: string;
    hits: Array<{ text: string; score: number; type: string }>;
    totalNodes: number;
  }> => ipcRenderer.invoke('memory:query', query),
  memoryDiary: (day?: string): Promise<{ ok: boolean; day?: string; text?: string; error?: string }> =>
    ipcRenderer.invoke('memory:diary', day),
  memoryStats: (): Promise<{ nodes: number; edges: number; lastDay: string | null }> =>
    ipcRenderer.invoke('memory:stats'),
  memoryWipe: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('memory:wipe'),
  memoryGraph: (): Promise<unknown> => ipcRenderer.invoke('memory:graph'),
  memoryPin: (id: string, pinned: boolean): Promise<{ ok: boolean }> => ipcRenderer.invoke('memory:pin', id, pinned),
  webuiInfo: (): Promise<{ ok: boolean; port: number; token: string }> => ipcRenderer.invoke('webui:info'),
  // T-M6-48：小本子 / 互聊 / 多宠召唤（中控台）
  friendNotebook: (characterId: string): Promise<unknown> => ipcRenderer.invoke('friendship:notebook', characterId),
  friendNoteAdd: (characterId: string, text: string): Promise<{ ok: boolean; note?: unknown; error?: string }> =>
    ipcRenderer.invoke('friendship:note-add', characterId, text),
  friendWipe: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('friendship:wipe'),
  friendPairChat: (): Promise<{ ok: boolean; aName?: string; aText?: string; bName?: string; bText?: string; error?: string }> =>
    ipcRenderer.invoke('friendship:pair-chat'),
  // T-M6-65：冷启动只读历史补录（幂等；只回扫描文件数与补录轮数）
  friendBackfillHistory: (): Promise<{ ok: boolean; already?: boolean; scannedFiles?: number; rounds?: number; busiestDate?: string; byFamily?: Record<string, number>; error?: string }> =>
    ipcRenderer.invoke('friendship:backfill-history'),
  friendGreeting: (characterId: string): Promise<string> => ipcRenderer.invoke('friendship:greeting', characterId),
  friendMeet: (characterId: string): Promise<string> => ipcRenderer.invoke('friendship:meet', characterId),
  petSummon: (characterId: string): Promise<{ ok: boolean; agentId?: string; error?: string }> => ipcRenderer.invoke('pet:summon', characterId),
  petAssemble: (): Promise<{ ok: boolean; windows: unknown[] }> => ipcRenderer.invoke('pet:assemble'),
  petDismiss: (): Promise<{ ok: boolean; closed: number }> => ipcRenderer.invoke('pet:dismiss'),
  petEggSummon: (): Promise<{ ok: boolean; agentId?: string; characterId?: string; name?: string; error?: string }> => ipcRenderer.invoke('pet:egg-summon'),
  // T-M6-60 托盘快捷浮窗：显示/暂藏、安静睡眠、贴边、退出与 WebUI 复制
  petWindowsVisible: (visible: boolean): Promise<{ ok: boolean; visible: boolean; count: number; error?: string }> =>
    ipcRenderer.invoke('pet:windows-visible', visible),
  petSleepAll: (asleep: boolean): Promise<{ ok: boolean; asleep: boolean; count: number; error?: string }> =>
    ipcRenderer.invoke('pet:sleep-all', asleep),
  petSleepStatus: (): Promise<{ ok: boolean; asleep: boolean; count: number }> => ipcRenderer.invoke('pet:sleep-status'),
  petDockAll: (): Promise<{ ok: boolean; docked: number; error?: string }> => ipcRenderer.invoke('pet:dock-all'),
  openDirector: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('ui:open-director'),
  openBench: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('ui:open-bench'),
  appQuit: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('app:quit'),
  hidePopover: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('tray:popover-hide'),
  copyText: (text: string): Promise<boolean> =>
    ipcRenderer.invoke('app:copy-text', String(text)).then((result: { ok: boolean }) => result.ok),
  // T-M6-49：跨 AI 工作跟随
  workFollowStatus: (): Promise<unknown> => ipcRenderer.invoke('work-follow:status'),
  workFollowIngest: (event: unknown): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('work-follow:ingest', event),
  workFollowMode: (mode: 'single' | 'multi'): Promise<unknown> => ipcRenderer.invoke('work-follow:mode', mode),
  workFollowCliStatus: (): Promise<unknown> => ipcRenderer.invoke('work-follow:cli-status'),
  workFollowCliInstall: (source: string): Promise<unknown> => ipcRenderer.invoke('work-follow:cli-install', source),
  workFollowCliUninstall: (source: string): Promise<unknown> => ipcRenderer.invoke('work-follow:cli-uninstall', source),
  workFollowCliSnippet: (source: string): Promise<{ ok: boolean; snippet: string }> => ipcRenderer.invoke('work-follow:cli-snippet', source),
  workFollowSelfTest: (): Promise<{ ok: boolean; elapsedMs: number; error?: string }> => ipcRenderer.invoke('work-follow:self-test'),
  workFollowPresencePolicy: (policy: 'idle-leave' | 'app-exit' | 'always-with-app'): Promise<unknown> => ipcRenderer.invoke('work-follow:presence-policy', policy),
  workFollowLogWatch: (enabled: boolean): Promise<unknown> => ipcRenderer.invoke('work-follow:log-watch', enabled),
  onWorkFollowUpdate: (handler: (status: unknown) => void): () => void => {
    const listener = (_e: unknown, status: unknown): void => handler(status);
    ipcRenderer.on('work-follow:update', listener);
    return () => ipcRenderer.removeListener('work-follow:update', listener);
  },
  onOpenPetNotebook: (handler: () => void): void => { ipcRenderer.on('pet:open-notebook', () => handler()); },
  // T-M6-53：创作中心 / 验收台
  pathForFile: (file: File): string => webUtils.getPathForFile(file),
  creatorPoseTiers: (): Promise<unknown> => ipcRenderer.invoke('creator:pose-tiers'),
  creatorCompileCharacter: (input: unknown): Promise<{ ok: boolean; prompt: string }> => ipcRenderer.invoke('creator:compile-character', input),
  creatorCompileEgg: (input: unknown): Promise<{ ok: boolean; prompt: string }> => ipcRenderer.invoke('creator:compile-egg', input),
  creatorPickImages: (): Promise<{ ok: boolean; paths?: string[] }> => ipcRenderer.invoke('creator:pick-images'),
  creatorPickFolder: (): Promise<{ ok: boolean; folder?: string }> => ipcRenderer.invoke('creator:pick-folder'),
  creatorImport: (input: unknown): Promise<{ ok: boolean; id?: string; poses?: string[]; avatar?: string; portrait?: string; warnings?: string[]; error?: string }> => ipcRenderer.invoke('creator:import', input),
  creatorGenerateEggLines: (input: unknown): Promise<{ ok: boolean; lines?: Record<string, string[]>; error?: string }> => ipcRenderer.invoke('creator:generate-egg-lines', input),
  creatorImageGenProviders: (descriptors: unknown): Promise<{ ok: boolean; detected?: number; configured?: number; codex?: { detected: boolean; backend: 'codex-imagegen' | 'codex-exec' | null; loggedIn: boolean; installHint: string; loginHint: string }; providers?: Array<{ id: string; name: string; protocol: 'openai' | 'gemini' | 'codex-cli'; baseUrl: string; models: string[] }> }> => ipcRenderer.invoke('creator:image-gen-providers', descriptors),
  creatorGenerateBatch: (input: unknown): Promise<{ ok: boolean; jobId?: string; items?: Array<{ pose: string; status: string; file?: string; error?: string }>; error?: string }> => ipcRenderer.invoke('creator:generate-batch', input),
  creatorRegenerateOne: (input: unknown): Promise<{ ok: boolean; jobId?: string; item?: { pose: string; status: string; file?: string; error?: string }; error?: string }> => ipcRenderer.invoke('creator:regenerate-one', input),
  creatorCommitDraft: (input: unknown): Promise<{ ok: boolean; id?: string; poses?: string[]; warnings?: string[]; error?: string }> => ipcRenderer.invoke('creator:commit-draft', input),
  onCreatorGenProgress: (handler: (progress: { jobId: string; pose: string; status: 'queued' | 'generating' | 'done' | 'failed'; index: number; total: number; dataUrl?: string; file?: string; error?: string }) => void): (() => void) => {
    const listener = (_event: unknown, progress: { jobId: string; pose: string; status: 'queued' | 'generating' | 'done' | 'failed'; index: number; total: number; dataUrl?: string; file?: string; error?: string }): void => handler(progress);
    ipcRenderer.on('creator:gen-progress', listener);
    return () => { ipcRenderer.removeListener('creator:gen-progress', listener); };
  },
  creatorListCustom: (): Promise<Array<{ id: string; name: string; poses: string[] }>> => ipcRenderer.invoke('creator:list-custom'),
  creatorCompileStardewSprite: (input: { name: string; characterId?: string; traits?: string; tier?: '1x' | '2x' | '4x' }): Promise<{ ok: boolean; prompt: string }> => ipcRenderer.invoke('creator:compile-stardew-sprite', input),
  creatorCharacterReference: (characterId: string): Promise<{ ok: boolean; path?: string; dataUrl?: string; label?: string }> => ipcRenderer.invoke('creator:character-reference', characterId),
  creatorGenerateStardewSprite: (input: unknown): Promise<{ ok: boolean; dataUrl?: string; emptyCells?: number; tier?: '1x' | '2x' | '4x'; width?: number; height?: number; hasRaw?: boolean; usedReference?: string; error?: string }> => ipcRenderer.invoke('creator:generate-stardew-sprite', input),
  creatorReprocessStardewSprite: (input: { characterId: string; tier: '1x' | '2x' | '4x' }): Promise<{ ok: boolean; dataUrl?: string; emptyCells?: number; tier?: '1x' | '2x' | '4x'; width?: number; height?: number; hasRaw?: boolean; error?: string }> => ipcRenderer.invoke('creator:reprocess-stardew-sprite', input),
  creatorStardewSpriteGet: (characterId: string): Promise<{ ok: boolean; dataUrl?: string; tier?: '1x' | '2x' | '4x'; width?: number; height?: number; hasRaw?: boolean; error?: string }> => ipcRenderer.invoke('creator:stardew-sprite-get', characterId),
  stardewAvatarState: (): Promise<{ enabled: boolean; liveliness: boolean; modsDir: string | null; modInstalled: boolean; modCompiled: boolean; modNeedsUpdate: boolean; syncedCharacterId: string | null; syncedDisplayName: string | null; syncedSpriteReady: boolean; syncedSpriteTier: '1x' | '2x' | '4x' | null; syncedSpriteSize: { width: number; height: number } | null }> => ipcRenderer.invoke('stardew-avatar:state'),
  stardewAvatarSetEnabled: (next: boolean): Promise<{ enabled: boolean; liveliness: boolean; modsDir: string | null; modInstalled: boolean; modCompiled: boolean; modNeedsUpdate: boolean; syncedCharacterId: string | null; syncedDisplayName: string | null; syncedSpriteReady: boolean; syncedSpriteTier: '1x' | '2x' | '4x' | null; syncedSpriteSize: { width: number; height: number } | null }> => ipcRenderer.invoke('stardew-avatar:set-enabled', next),
  stardewAvatarSetLiveliness: (next: boolean): Promise<{ enabled: boolean; liveliness: boolean; modsDir: string | null; modInstalled: boolean; modCompiled: boolean; modNeedsUpdate: boolean; syncedCharacterId: string | null; syncedDisplayName: string | null; syncedSpriteReady: boolean; syncedSpriteTier: '1x' | '2x' | '4x' | null; syncedSpriteSize: { width: number; height: number } | null }> => ipcRenderer.invoke('stardew-avatar:set-liveliness', next),
  onStardewAvatarChanged: (handler: () => void): (() => void) => {
    const listener = (): void => handler();
    ipcRenderer.on('stardew-avatar:changed', listener);
    return () => { ipcRenderer.removeListener('stardew-avatar:changed', listener); };
  },
  stardewAvatarInstall: (): Promise<{ ok: boolean; error?: string; compiled?: boolean }> => ipcRenderer.invoke('stardew-avatar:install'),
  stardewAvatarUninstall: (): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('stardew-avatar:uninstall'),
  stardewAvatarSyncNow: (): Promise<{ ok: boolean; error?: string; sprite?: boolean; tier?: '1x' | '2x' | '4x' }> => ipcRenderer.invoke('stardew-avatar:sync-now'),
  stardewAvatarApplyCharacter: (characterId: string): Promise<{ ok: boolean; error?: string; sprite?: boolean; tier?: '1x' | '2x' | '4x' }> => ipcRenderer.invoke('stardew-avatar:apply-character', characterId),
  customList: (): Promise<{ entries: Array<{ id: string; characterId: string; name: string; poses: string[]; reactTo: string | string[]; outfit: string; actionCount: number }>; errors: string[] }> => ipcRenderer.invoke('custom:list'),
  customGet: (id: string): Promise<{ ok: boolean; id?: string; name?: string; poses?: string[]; data?: unknown; error?: string }> => ipcRenderer.invoke('custom:get', id),
  customSave: (id: string, input: unknown): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('custom:save', id, input),
  customRename: (id: string, name: string): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('custom:rename', id, name),
  customClone: (input: { builtinId: string; newId: string; displayName?: string }): Promise<{ ok: boolean; characterId?: string; error?: string }> => ipcRenderer.invoke('custom:clone', input),
  customReload: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('custom:reload'),
  acceptanceCatalog: (): Promise<unknown> => ipcRenderer.invoke('acceptance:catalog'),
  acceptancePause: (paused: boolean): Promise<{ ok: boolean; paused: boolean }> => ipcRenderer.invoke('acceptance:pause', paused),
  acceptancePose: (pose: string): Promise<{ ok: boolean; pose?: string; fallback?: boolean }> => ipcRenderer.invoke('acceptance:pose', pose),
  acceptanceCarousel: (on: boolean, intervalMs?: number): Promise<{ ok: boolean; on?: boolean; poses?: string[]; intervalMs?: number; error?: string }> => ipcRenderer.invoke('acceptance:carousel', on, intervalMs),
  acceptanceGuides: (on: boolean): Promise<{ ok: boolean; on?: boolean }> => ipcRenderer.invoke('acceptance:guides', on),
  acceptanceRun: (scenarioId: string): Promise<unknown> => ipcRenderer.invoke('acceptance:run', scenarioId),
  acceptanceRunAll: (): Promise<unknown> => ipcRenderer.invoke('acceptance:run-all'),
  acceptanceReport: (): Promise<{ ok: boolean; markdown?: string }> => ipcRenderer.invoke('acceptance:report'),
  onOpenCreator: (handler: () => void): void => { ipcRenderer.on('ui:open-creator', () => handler()); },
  onOpenBench: (handler: () => void): void => { ipcRenderer.on('ui:open-bench', () => handler()); },
  // V2-P0-02 & V2-P1-01：V2 微内核健康、12 域角色快照、LifeRuntime 与紧急停止通道
  v2KernelHealth: (): Promise<unknown> => ipcRenderer.invoke('v2:kernel-health'),
  v2KernelLogs: (limit?: number): Promise<unknown[]> => ipcRenderer.invoke('v2:kernel-logs', limit),
  v2CharacterState: (): Promise<unknown> => ipcRenderer.invoke('v2:character-state'),
  v2CharacterSnapshot: (): Promise<unknown> => ipcRenderer.invoke('v2:character-snapshot'),
  v2AddGoal: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:character-goal-add', input),
  v2AddCommitment: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:character-commitment-add', input),
  v2RecordPreference: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:character-preference-record', input),
  v2BindModel: (modelRef: string | null): Promise<unknown> => ipcRenderer.invoke('v2:character-model-bind', modelRef),
  v2SelectActivity: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:life-activity-select', input),
  v2EmergencyHalt: (reason?: string): Promise<unknown> => ipcRenderer.invoke('v2:emergency-halt', reason),
  v2Resume: (mode?: 'autonomous' | 'coop' | 'command' | 'manual_takeover'): Promise<unknown> =>
    ipcRenderer.invoke('v2:resume', mode),
  v2VoiceProviders: (): Promise<unknown[]> => ipcRenderer.invoke('v2:voice-providers'),
  v2VoiceIdentity: (): Promise<unknown> => ipcRenderer.invoke('v2:voice-identity'),
  v2VoiceIdentityUpdate: (patch: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-identity-update', patch),
  v2VoiceMixerState: (): Promise<unknown> => ipcRenderer.invoke('v2:voice-mixer-state'),
  v2VoiceTrackStart: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-track-start', input),
  v2VoiceTrackStop: (trackId: string): Promise<boolean> => ipcRenderer.invoke('v2:voice-track-stop', trackId),
  v2VoiceOutputRoute: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-output-route', input),
  v2VoiceSynthesizePreview: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-synthesize-preview', input),
  v2VoiceDesignPreview: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-design-preview', input),
  v2VoiceCloneSampleInfo: (): Promise<unknown> => ipcRenderer.invoke('v2:voice-clone-sample-info'),
  v2VoiceCloneSampleSave: (filePath: string): Promise<unknown> => ipcRenderer.invoke('v2:voice-clone-sample-save', { filePath }),
  v2VoiceCloneSampleClear: (): Promise<unknown> => ipcRenderer.invoke('v2:voice-clone-sample-clear'),
  v2VoiceReferenceInfo: (): Promise<unknown> => ipcRenderer.invoke('v2:voice-reference-info'),
  v2VoiceReferenceGenerate: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-reference-generate', input),
  // 音色工坊 2.0：版本管理 / 多角色绑定 / 收藏归档 / 授权撤销 / 体检 / 候选生成取消 / 克隆（含 AI 设计直选） / 缓存与连通测试
  v2VoiceWorkshopState: (): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-state'),
  v2VoiceWorkshopGenerate: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-generate', input),
  v2VoiceWorkshopCancelJob: (jobId: string): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-cancel-job', jobId),
  v2VoiceWorkshopAudition: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-audition', input),
  v2VoiceWorkshopVersionAudition: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-version-audition', input),
  v2VoiceWorkshopFreeze: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-freeze', input),
  v2VoiceWorkshopCloneCreate: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-clone-create', input),
  v2VoiceWorkshopBind: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-bind', input),
  v2VoiceWorkshopUnbind: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-unbind', input),
  v2VoiceWorkshopFavorite: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-favorite', input),
  v2VoiceWorkshopArchive: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-archive', input),
  v2VoiceWorkshopRevokeConsent: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-revoke-consent', input),
  v2VoiceWorkshopRename: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-rename', input),
  v2VoiceWorkshopDelete: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-delete', input),
  v2VoiceWorkshopReadAudio: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-read-audio', input),
  v2VoiceWorkshopRollback: (versionId: string): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-rollback', versionId),
  v2VoiceWorkshopConsistency: (versionId?: string): Promise<unknown> => ipcRenderer.invoke('v2:voice-workshop-consistency', versionId),
  v2VoiceCacheStats: (): Promise<unknown> => ipcRenderer.invoke('v2:voice-cache-stats'),
  v2VoiceCacheClear: (): Promise<unknown> => ipcRenderer.invoke('v2:voice-cache-clear'),
  v2VoiceRouterTest: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:voice-router-test', input),
  v2VoicePersonaExtract: (characterName?: string): Promise<unknown> => ipcRenderer.invoke('v2:voice-persona-extract', characterName),
  v2ProviderQuota: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:provider-quota', input),
  v2ProviderQuotaMatrix: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:provider-quota-matrix', input),
  v2MemoryAdd: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:memory-add', input),
  v2MemoryQuery: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:memory-query', input),
  // 04C/D：证据化知识固定通道，不暴露任意 MCP 工具或命令执行。
  v2KnowledgeSourceStatus: (): Promise<unknown> => ipcRenderer.invoke('v2:knowledge-source-status'),
  v2KnowledgeList: (): Promise<unknown> => ipcRenderer.invoke('v2:knowledge-list'),
  v2KnowledgeImport: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:knowledge-import', input),
  v2KnowledgeEvidence: (materialId?: string): Promise<unknown> => ipcRenderer.invoke('v2:knowledge-evidence', materialId),
  v2KnowledgeReceipts: (knowledgeId?: string): Promise<unknown> => ipcRenderer.invoke('v2:knowledge-receipts', knowledgeId),
  v2KnowledgeAssess: (knowledgeId: string): Promise<unknown> => ipcRenderer.invoke('v2:knowledge-assess', knowledgeId),
  v2KnowledgeExecute: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:knowledge-execute', input),
  v2VideoStoryboard: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:video-storyboard', input),
  v2AsrTranscribe: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:asr-transcribe', input),
  v2MemoryConsolidate: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:memory-consolidate', input),
  v2MemoryCorrect: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:memory-correct', input),
  v2MemoryHardDelete: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:memory-hard-delete', input),
  v2MemoryDeletionAudits: (): Promise<unknown[]> => ipcRenderer.invoke('v2:memory-deletion-audits'),
  v2MediaProviders: (descriptors?: unknown[]): Promise<unknown[]> => ipcRenderer.invoke('v2:media-providers', descriptors),
  v2MediaJobs: (characterId?: string): Promise<unknown[]> => ipcRenderer.invoke('v2:media-jobs', characterId),
  v2MediaSubmit: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:media-submit', input),
  v2MediaReview: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:media-review', input),
  v2MediaCancel: (jobId: string): Promise<unknown> => ipcRenderer.invoke('v2:media-cancel', jobId),
  // V2-P2-11L：手动导入视频（处理段）——不发起任何生成调用，只处理用户从外部平台带回的产物
  v2MediaManualImport: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:media-manual-import', input),
  v23dToolchain: (): Promise<unknown> => ipcRenderer.invoke('v2:3d-toolchain'),
  v23dJobs: (characterId?: string): Promise<unknown[]> => ipcRenderer.invoke('v2:3d-jobs', characterId),
  v23dSubmit: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:3d-submit', input),
  v23dReview: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:3d-review', input),
  v2BibleList: (): Promise<unknown[]> => ipcRenderer.invoke('v2:bible-list'),
  v2BibleGet: (characterId: string): Promise<unknown> => ipcRenderer.invoke('v2:bible-get', characterId),
  v2BibleUpsert: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:bible-upsert', input),
  v2BibleAttachRef: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:bible-attach-ref', input),
  v2BiblePromoteJob: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:bible-promote-job', input),
  v22dInspect: (targetPath: string): Promise<unknown> => ipcRenderer.invoke('v2:2d-inspect', targetPath),
  v22dRegister: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:2d-register', input),
  v22dList: (characterId?: string): Promise<unknown[]> => ipcRenderer.invoke('v2:2d-list', characterId),
  v22dCheckDistribution: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:2d-check-distribution', input),
  v2CrossPetImport: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:crosspet-import', input),
  v2PixelJobs: (characterId?: string): Promise<unknown[]> => ipcRenderer.invoke('v2:pixel-jobs', characterId),
  v2PixelRun: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:pixel-run', input),
  v2PixelReview: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:pixel-review', input),
  v2PixelExportStardew: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:pixel-export-stardew', input),
  v2PixelVerifyStardew: (modsDir?: string): Promise<unknown> => ipcRenderer.invoke('v2:pixel-verify-stardew', modsDir),
  v2AssetList: (filter?: unknown): Promise<unknown[]> => ipcRenderer.invoke('v2:asset-list', filter),
  v2AssetBundledReport: (): Promise<unknown> => ipcRenderer.invoke('v2:asset-bundled-report'),
  v2AssetGet: (assetId: string): Promise<unknown> => ipcRenderer.invoke('v2:asset-get', assetId),
  v2AssetRegister: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:asset-register', input),
  v2AssetTransition: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:asset-transition', input),
  v2AssetVerify: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:asset-verify', input),
  v2AssetRollback: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:asset-rollback', input),
  v2AssetExportClean: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:asset-export-clean', input),
  // ECO-05：Skills（发现根 / 启停 / scope / 正文 / 规划器索引）
  v2SkillList: (filter?: unknown): Promise<unknown[]> => ipcRenderer.invoke('v2:skill-list', filter),
  v2SkillRoots: (): Promise<unknown[]> => ipcRenderer.invoke('v2:skill-roots'),
  v2SkillEnable: (id: string): Promise<unknown> => ipcRenderer.invoke('v2:skill-enable', id),
  v2SkillDisable: (id: string): Promise<unknown> => ipcRenderer.invoke('v2:skill-disable', id),
  v2SkillScope: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:skill-scope', input),
  v2SkillUninstall: (id: string): Promise<unknown> => ipcRenderer.invoke('v2:skill-uninstall', id),
  v2SkillRead: (id: string): Promise<unknown> => ipcRenderer.invoke('v2:skill-read', id),
  v2SkillIndex: (): Promise<string> => ipcRenderer.invoke('v2:skill-index'),
  // ECO-08：生态中心只读快照（组件/能力包/失败域）
  v2EcosystemSnapshot: (): Promise<unknown> => ipcRenderer.invoke('v2:ecosystem-snapshot'),
  // ECO-10：安装编排（预览计划 / 执行 / 崩溃恢复未完成操作查询）
  v2EcosystemInstallPlan: (packId: string): Promise<unknown> => ipcRenderer.invoke('v2:ecosystem-install-plan', packId),
  v2EcosystemInstallPack: (packId: string): Promise<unknown> => ipcRenderer.invoke('v2:ecosystem-install-pack', packId),
  v2EcosystemPendingOps: (): Promise<unknown> => ipcRenderer.invoke('v2:ecosystem-pending-ops'),
  v2EcosystemUninstallPack: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:ecosystem-uninstall-pack', input),
  v2EcosystemRecoverOp: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:ecosystem-recover-op', input),
  v2StageSceneCreate: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:stage-scene-create', input),
  v2SoundSfxCreate: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:sound-sfx-create', input),
  v2CoopSnapshot: (): Promise<unknown> => ipcRenderer.invoke('v2:coop-snapshot'),
  v2CoopRoomCreate: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-room-create', input),
  v2CoopParticipantJoin: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-participant-join', input),
  v2CoopTaskAction: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-task-action', input),
  v2CoopResourceReserve: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-resource-reserve', input),
  v2CoopResourceCheck: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-resource-check', input),
  v2CoopModCompat: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-mod-compat', input),
  v2CoopRecovery: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-recovery', input),
  v2CoopBodyBind: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-body-bind', input),
  v2CoopBodyLeases: (): Promise<unknown> => ipcRenderer.invoke('v2:coop-body-leases'),
  v2CoopHumanTakeover: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-human-takeover', input),
  v2CoopActionRoute: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-action-route', input),
  v2CoopBodyActionBegin: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-body-action-begin', input),
  v2CoopBodyActionFinish: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:coop-body-action-finish', input),
  v2PerfSnapshot: (): Promise<unknown> => ipcRenderer.invoke('v2:perf-snapshot'),
  v2PerfSilenceCheck: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:perf-silence-check', input),
  v2PerfSpeechPlan: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:perf-speech-plan', input),
  v2PerfSingStart: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:perf-sing-start', input),
  v2PerfTick: (positionMs: number): Promise<unknown> => ipcRenderer.invoke('v2:perf-tick', positionMs),
  v2PerfStop: (reason?: string): Promise<unknown> => ipcRenderer.invoke('v2:perf-stop', reason),
  v2StageSwitchBackend: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:stage-switch-backend', input),
  v2StageCommand: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:stage-command', input),
  v2SongCapabilities: (): Promise<unknown> => ipcRenderer.invoke('v2:song-capabilities'),
  v2SongRequest: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:song-request', input),
  v2SongSnapshot: (): Promise<unknown> => ipcRenderer.invoke('v2:song-snapshot'),
  v2SongPlaybackHead: (): Promise<unknown> => ipcRenderer.invoke('v2:song-playback-head'),
  v2SongCancel: (requestId: string): Promise<unknown> => ipcRenderer.invoke('v2:song-cancel', requestId),
  v2SongShutdown: (reason?: string): Promise<unknown> => ipcRenderer.invoke('v2:song-shutdown', reason),
  v2SingingMaterialsDir: (): Promise<unknown> => ipcRenderer.invoke('v2:singing-materials-dir'),
  v2SingingMaterialsState: (): Promise<unknown> => ipcRenderer.invoke('v2:singing-materials-state'),
  v2SingingMaterialsScan: (): Promise<unknown> => ipcRenderer.invoke('v2:singing-materials-scan'),
  v2SingingMaterialsOpenDir: (): Promise<unknown> => ipcRenderer.invoke('v2:singing-materials-open-dir'),
  v2LiveSnapshot: (): Promise<unknown> => ipcRenderer.invoke('v2:live-snapshot'),
  v2LiveSessionStart: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:live-session-start', input),
  v2LiveSessionEnd: (reason?: string): Promise<unknown> => ipcRenderer.invoke('v2:live-session-end', reason),
  v2LiveIngest: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:live-ingest', input),
  v2LiveSongRequest: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:live-song-request', input),
  v2LiveObsStage: (): Promise<unknown> => ipcRenderer.invoke('v2:live-obs-stage'),
  v2LiveSummaries: (): Promise<unknown[]> => ipcRenderer.invoke('v2:live-summaries'),
  v2AutoSnapshot: (): Promise<unknown> => ipcRenderer.invoke('v2:auto-snapshot'),
  v2AutoAccountRegister: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:auto-account-register', input),
  v2AutoProfileEnsure: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:auto-profile-ensure', input),
  v2AutoProfileCookies: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:auto-profile-cookies', input),
  v2AutoBrowserExec: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:auto-browser-exec', input),
  v2AutoLease: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:auto-lease', input),
  // V2-P3-04E：Digital Life L1（只读浏览会话 / 能力矩阵 / 内容理解）
  v2SocialSnapshot: (): Promise<unknown> => ipcRenderer.invoke('v2:social-snapshot'),
  v2SocialCapabilityUpsert: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-capability-upsert', input),
  v2SocialPlan: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-plan', input),
  v2SocialStart: (sessionId: string): Promise<unknown> => ipcRenderer.invoke('v2:social-start', sessionId),
  v2SocialPause: (sessionId: string): Promise<unknown> => ipcRenderer.invoke('v2:social-pause', sessionId),
  v2SocialComplete: (sessionId: string): Promise<unknown> => ipcRenderer.invoke('v2:social-complete', sessionId),
  v2SocialAbort: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-abort', input),
  v2SocialRecordViewed: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-record-viewed', input),
  v2SocialUnderstand: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-understand', input),
  v2SocialAutostartSettings: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-autostart-settings', input),
  // V2-P3-04H：抖音 L1 只读真实平台（真实冒烟 / owner 扫码登录）
  v2SocialDouyinSmoke: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-douyin-smoke', input ?? {}),
  v2SocialDouyinFeed: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-douyin-feed', input),
  v2SocialDouyinLogin: (): Promise<unknown> => ipcRenderer.invoke('v2:social-douyin-login'),
  v2SocialCommentSettings: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-comment-settings', input),
  v2SocialCommentHistory: (input?: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-comment-history', input ?? {}),
  v2SocialCommentVerify: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:social-comment-verify', input),
  v2AutoAccountExport: (): Promise<unknown> => ipcRenderer.invoke('v2:auto-account-export'),
  v2AutoP5Confirm: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:auto-p5-confirm', input),
  v2AutoHandoffs: (): Promise<unknown[]> => ipcRenderer.invoke('v2:auto-handoffs'),
  v2AutoHandoffComplete: (handoffId: string, outcome?: 'completed' | 'cancelled'): Promise<unknown> =>
    ipcRenderer.invoke('v2:auto-handoff-complete', handoffId, outcome),
  v2AutoCharacterPurge: (characterId: string): Promise<unknown> => ipcRenderer.invoke('v2:auto-character-purge', characterId),
  v2AutoInputStatus: (): Promise<unknown> => ipcRenderer.invoke('v2:auto-input-status'),
  v2AutoInputSimulate: (deviceId?: string): Promise<unknown> => ipcRenderer.invoke('v2:auto-input-simulate', deviceId),
  v2AutoExecInput: (input: unknown): Promise<unknown> => ipcRenderer.invoke('v2:auto-exec-input', input),
  v2StorageCheck: (): Promise<{ ok: boolean; engine: string; schemaVersion: string | null; recovered: boolean; integrity: string }> =>
    ipcRenderer.invoke('v2:storage-check'),
  ...(TEST_MODE
    ? {
        trayPopoverTest: (action: 'open' | 'hide' | 'bounds'): Promise<{ ok: boolean; bounds?: unknown; visible?: boolean }> =>
          ipcRenderer.invoke('test:tray-popover', action),
      }
    : {}),
});

contextBridge.exposeInMainWorld('petStage', {
  ready: true,
  setPassthrough: (state: 'passthrough' | 'interactive') => ipcRenderer.invoke('passthrough:set', state),
  forceInteractive: (on: boolean): Promise<boolean> => ipcRenderer.invoke('passthrough:force', on),
  getState: (): Promise<'passthrough' | 'interactive'> => ipcRenderer.invoke('passthrough:get'),
  screenBounds: () => ipcRenderer.invoke('screen:bounds'),
  mousePoint: () => ipcRenderer.invoke('cursor:point'),
  winPosition: (): Promise<[number, number] | null> => ipcRenderer.invoke('win:get-position'),
  dragTo: (x: number, y: number): Promise<[number, number] | null> => ipcRenderer.invoke('win:drag-to', x, y),
  // T-M6-19：桌宠桌面偏好（位置/缩放/拖拽手感/角色/联机端点）文件 KV
  prefsGet: (): Promise<unknown> => ipcRenderer.invoke('pet:prefs-get'),
  prefsSet: (update: Record<string, unknown>): Promise<unknown> => ipcRenderer.invoke('pet:prefs-set', update),
  // T-M6-38：按 agentId 隔离的窗口坐标/缩放/锁定
  windowPrefsGet: (agentId: string): Promise<unknown> => ipcRenderer.invoke('pet:window-prefs-get', agentId),
  windowPrefsSet: (agentId: string, update: { scale?: number; locked?: boolean; characterId?: string }): Promise<unknown> =>
    ipcRenderer.invoke('pet:window-prefs-set', agentId, update),
  pokeLine: (agentId: string): Promise<{ ok: boolean; characterId?: string; line?: string }> => ipcRenderer.invoke('pet:poke-line', agentId),
  dockWindow: (agentId: string, edge: 'left' | 'right' | null): Promise<unknown> =>
    edge === null ? ipcRenderer.invoke('pet:window-undock', agentId) : ipcRenderer.invoke('pet:window-dock', agentId, edge),
  clearDock: (agentId: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('pet:window-clear-dock', agentId),
  setPeek: (active: boolean): Promise<{ ok: boolean }> => ipcRenderer.invoke('pet:peek', active),
  onGlobalPrefsChanged: (handler: (prefs: unknown) => void): (() => void) => {
    const listener = (_e: unknown, prefs: unknown): void => handler(prefs);
    ipcRenderer.on('pet:global-prefs-changed', listener);
    return () => ipcRenderer.removeListener('pet:global-prefs-changed', listener);
  },
  onWindowPrefsChanged: (handler: (prefs: { scale: number; locked: boolean; characterId: string }) => void): void => {
    ipcRenderer.on('pet:window-prefs-changed', (_e, prefs) => handler(prefs));
  },
  onCoopSpeaker: (handler: (event: { activeAgentId: string | null; speakerName: string; state: 'speaking' | 'idle'; voiceId?: string }) => void): void => {
    ipcRenderer.on('coop:speaker', (_e, event) => handler(event));
  },
  onSpeechResult: (handler: (event: { agentId: string; speakerName: string; status: 'completed' | 'failed' | 'timeout' | 'interrupted' | 'cancelled'; text?: string }) => void): () => void => {
    const listener = (_e: unknown, event: { agentId: string; speakerName: string; status: 'completed' | 'failed' | 'timeout' | 'interrupted' | 'cancelled'; text?: string }): void => handler(event);
    ipcRenderer.on('pet:speech-result', listener);
    return () => ipcRenderer.removeListener('pet:speech-result', listener);
  },
  onGameDockState: (handler: (payload: { active: boolean }) => void): (() => void) => {
    const listener = (_e: unknown, payload: { active: boolean }): void => handler(payload);
    ipcRenderer.on('pet:game-dock-state', listener);
    return () => ipcRenderer.removeListener('pet:game-dock-state', listener);
  },
  onLipSync: (handler: (event: { agentId: string; frame: { viseme: string; amplitude: number; rmsDb: number; timestampMs: number; durationMs: number } }) => void): () => void => {
    const listener = (_e: unknown, event: { agentId: string; frame: { viseme: string; amplitude: number; rmsDb: number; timestampMs: number; durationMs: number } }): void => handler(event);
    ipcRenderer.on('pet:lip-sync', listener);
    return () => ipcRenderer.removeListener('pet:lip-sync', listener);
  },
  onPetAction: (handler: (event: { agentId: string; action: string }) => void): void => {
    ipcRenderer.on('pet:action', (_e, event) => handler(event));
  },
  onPetBubble: (handler: (event: { agentId: string; text: string; kind?: PetBubbleKind; mood?: PetBubbleMood; ttlMs?: number }) => void): void => {
    ipcRenderer.on('pet:bubble', (_e, event) => handler(event));
  },
  onPetState: (handler: (event: { agentId: string; state?: unknown }) => void): void => {
    ipcRenderer.on('pet:state', (_e, event) => handler(event));
  },
  onScaleChanged: (handler: (scale: number) => void): void => {
    ipcRenderer.on('pet:scale-changed', (_e, scale: number) => handler(scale));
  },
  // T-M6-21 多角色：manifest 与切换事件
  characterManifest: (id: string): Promise<{ ok: boolean; manifest?: unknown; error?: string }> =>
    ipcRenderer.invoke('pet:character-manifest', id),
  crossPetLines: (characterId: string): Promise<Record<string, string[]>> =>
    ipcRenderer.invoke('pet:crosspet-lines', characterId),
  // T-M6-48 友谊 / 小本子 / 互聊 / 提醒
  friendRecord: (characterId: string, action: 'pat' | 'poke' | 'chat' | 'cowork' | 'cofinish'): Promise<unknown> =>
    ipcRenderer.invoke('friendship:record', characterId, action),
  sleepState: (agentId: string, asleep: boolean): void => { ipcRenderer.send('pet:sleep-state', agentId, asleep); },
  petFlee: (agentId: string): Promise<{ ok: boolean; fled?: boolean }> => ipcRenderer.invoke('pet:flee', agentId),
  petAssemble: (): Promise<{ ok: boolean; windows: unknown[] }> => ipcRenderer.invoke('pet:assemble'),
  petDismiss: (): Promise<{ ok: boolean; closed: number }> => ipcRenderer.invoke('pet:dismiss'),
  petEggSummon: (): Promise<{ ok: boolean; agentId?: string; characterId?: string; name?: string; error?: string }> => ipcRenderer.invoke('pet:egg-summon'),
  petEggTheater: (): Promise<{ ok: boolean; agentId?: string; script?: unknown; error?: string }> => ipcRenderer.invoke('pet:egg-theater'),
  eggCatch: (): Promise<{ ok: boolean; caught?: boolean; error?: string }> => ipcRenderer.invoke('egg:catch'),
  petOpenNotebook: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('pet:open-notebook'),
  customPoseConfig: (characterId: string): Promise<{ ok: boolean; correctedPose?: string; longThink?: { after: number; pose: string }; pokePose?: string; fx?: Record<string, string>; egg?: boolean; idleActions?: string[]; glyph?: { fill?: string; stroke?: string; text?: string }; apps?: string[]; lines?: Record<string, string[]> }> =>
    ipcRenderer.invoke('custom:pose-config', characterId),
  customGreeting: (characterId: string): Promise<{ ok: boolean; greeting?: { key: string; pose: string; line: string } | null }> =>
    ipcRenderer.invoke('custom:greeting', characterId),
  onPetPose: (handler: (payload: { pose: string; line?: string; source?: 'work-follow' | 'bench' }) => void): void => {
    ipcRenderer.on('pet:pose', (_e, payload: { pose: string; line?: string; source?: 'work-follow' | 'bench' }) => handler(payload));
  },
  /** T-M6-65：彩蛋小剧场进行中 → 点击彩蛋窗走抓包分支（不再逃跑） */
  onEggTheaterMode: (handler: (payload: { active: boolean }) => void): void => {
    ipcRenderer.on('pet:egg-theater-mode', (_e, payload: { active: boolean }) => handler(payload));
  },
  // T-M6-64：工作跟随任务卡（≤4 张，仅标题/状态）
  onWorkCards: (handler: (payload: { cards: Array<{ sessionId: string; title: string; state: 'running' | 'asking' | 'done' | 'error' }> }) => void): void => {
    ipcRenderer.on('pet:work-cards', (_e, payload: { cards: Array<{ sessionId: string; title: string; state: 'running' | 'asking' | 'done' | 'error' }> }) => handler(payload));
  },
  onBenchGuides: (handler: (payload: { on: boolean }) => void): void => {
    ipcRenderer.on('pet:guides', (_e, payload: { on: boolean }) => handler(payload));
  },
  onBenchCarousel: (handler: (payload: { on: boolean; pose?: string; index?: number; total?: number }) => void): void => {
    ipcRenderer.on('pet:carousel', (_e, payload: { on: boolean; pose?: string; index?: number; total?: number }) => handler(payload));
  },
  reloadCharacters: (): Promise<{ ok: boolean; count?: number }> => ipcRenderer.invoke('pet:reload-characters'),
  onBenchSleep: (handler: (payload: { asleep: boolean }) => void): void => {
    ipcRenderer.on('pet:bench-sleep', (_e, payload: { asleep: boolean }) => handler(payload));
  },
  onPauseEvents: (handler: (payload: { paused: boolean }) => void): void => {
    ipcRenderer.on('pet:pause-events', (_e, payload: { paused: boolean }) => handler(payload));
  },
  openCreator: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('ui:open-creator'),
  openBench: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('ui:open-bench'),
  openContextMenu: (agentId: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('pet:context-menu', agentId),
  characterList: (): Promise<Array<{ id: string; displayName: string; packId?: string }>> => ipcRenderer.invoke('pet:character-list'),
  petSummon: (characterId: string): Promise<{ ok: boolean; agentId?: string; error?: string }> => ipcRenderer.invoke('pet:summon', characterId),
  onPetBump: (handler: (payload: { partner: string; partnerName: string }) => void): void => {
    ipcRenderer.on('pet:bump', (_e, payload: { partner: string; partnerName: string }) => handler(payload));
  },
  // T-M6-49 本机驱动口 / 工作跟随
  onPetSay: (handler: (payload: { text: string }) => void): void => { ipcRenderer.on('pet:say', (_e, payload: { text: string }) => handler(payload)); },
  onPetWake: (handler: () => void): void => { ipcRenderer.on('pet:wake', () => handler()); },
  onPetCrown: (handler: (payload: { on: boolean }) => void): void => { ipcRenderer.on('pet:crown', (_e, payload: { on: boolean }) => handler(payload)); },
  onCharacterChanged: (handler: (character: { id: string; anchorRatio: number }) => void): void => {
    ipcRenderer.on('pet:character-changed', (_e, c: { id: string; anchorRatio: number }) => handler(c));
  },
  // T-M1-05 改版：桌宠窗自拉饭碗余额（默认隐藏 / hover 显示 / 饿态亮灯）
  riceStatus: (): Promise<{ balance: number; budget: number; consumedToday: number; level: string }> =>
    ipcRenderer.invoke('rice:status'),
  appMeta: () => ipcRenderer.invoke('app:meta'),
  // T-M5-16：动作库预览中继（main → pet-stage 窗）
  onPetPreview: (handler: (detail: { action: string; clipId: string | null }) => void) => {
    ipcRenderer.on('pet:preview', (_e, detail: { action: string; clipId: string | null }) => handler(detail));
  },
  // V2-P2-11U：精确预览中继（main → 目标角色的 pet-stage 窗）
  onPreviewClip: (handler: (detail: { characterId: string; clipId: string }) => void) => {
    ipcRenderer.on('pet:preview-clip', (_e, detail: { characterId: string; clipId: string }) => handler(detail));
  },
  onPetRice: (handler: (detail: { level: string; balance: number }) => void) => {
    ipcRenderer.on('pet:rice', (_e, detail: { level: string; balance: number }) => handler(detail));
  },
  ...(TEST_MODE
    ? {
        forceAlpha: (alpha: number) => ipcRenderer.invoke('test:force-alpha', alpha),
        testGlobalAltPeek: (point: { x: number; y: number }, altDown: boolean) => ipcRenderer.invoke('test:alt-peek', point, altDown),
        testFullscreenApply: (rect: { x: number; y: number; width: number; height: number } | null) => ipcRenderer.invoke('test:fullscreen-apply', rect),
        // main 中继 test:force-alpha → 转发为 renderer 可见的 CustomEvent
        onTestAlpha: (handler: (alpha: number) => void) => {
          ipcRenderer.on('pet-stage:test-alpha', (_event, alpha: number) => handler(alpha));
        },
      }
    : {}),
});
