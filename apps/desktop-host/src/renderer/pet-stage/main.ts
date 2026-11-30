/**
 * pet-stage 渲染层装配（T-M1-02）：WebmVideoRenderer + alpha 穿透探针 + 拖拽甩抛。
 * 注意：webm 资产不入库（DEV_ONLY_NON_COMMERCIAL），未放置资产时舞台为透明空窗——属预期。
 */
import { findManifestClip, createActionCooldownTable, createScriptPlayer, handleScriptEnded, mergePoseEffects, normalizePoseEffect, pickWeightedDistinct, PoseSkinRenderer, resolveMirrorAllowed, SpritesheetRenderer, toPlayableAmbientClip, WebmVideoRenderer, pickAmbient, poseEffectOffsets, poseEffectSvg, spriteFrameIndex, spriteFrameRect, type ManifestClipHit, type RendererHost, type ScriptPlayer, type SpriteAudioController, type VideoHandle , LivLiveRenderer, type MeshRendererHost, type LivlivPlayerFactory, type LivlivPlayerLike, type LivlivModelInfo } from '@workbench/pet-renderer';
import { classifyAutodriveReceipt, GAME_EVENT_ACTION_MAP, RICE_LEVEL_ACTION_MAP } from '@workbench/pet-renderer/emotion-map';
import { PetActionStateSchema, type PetActionState, type PetAvatarClip, type PetBubbleKind, type PetBubbleMood } from '@workbench/shared-protocol';
import { Player as LivlivPlayer, PARAM_RANGES as LivlivParamRanges } from '@livliv-dev/player';
import { ALPHA_THRESHOLD, createAlphaProbe } from './alpha-probe';
import { bubbleTick, createBubbleLifecycle, showBubble, speakerIdle, speechResult, speechStarted, type BubbleLifecycleState } from './bubble-lifecycle';
import { createInteractionState, DIZZY_ACTIONS, dockEdgeFor, headPat, recordShake, setAsleep, settleWorkGrudge, shouldBlockWhileAsleep, shouldEnterPowerSaver, type ShakeContext } from './interaction';
import { createGlide, createSlingshot, createThrow, velocityFromSamples, type Bounds, type DragSample } from './drag-throw';
import { poseSamplePoint } from './pose-hit';
import {
  MAX_PENDING_PREVIEWS,
  prunePendingPreviews,
  resolvePreviewTarget,
  type PreviewRequest,
} from './preview-target';
import { resolveHitZone } from './hit-zones';
import { createPatrolState, stepPatrol, type PatrolState } from './patrol-controller';
import type { PetDesktopPrefs } from '@workbench/shared-protocol';
import { AudioLeaseManager } from './audio-lease';
import {
  ALL_BUBBLE_KINDS,
  moodForTrigger,
  mountBubbleWidgets,
  type BubbleFontId,
  type BubbleKind,
  type BubbleRect,
  type BubbleStageContext,
  type BubbleWidgets,
  type CharacterFacing,
  type ScreenEdgeHint,
  type ShowBubbleOptions,
  type StageBox,
} from './widgets/bubbles';
import { mountRiceBowlWidget } from './widgets/rice-bowl-widget';
import { buildPlaybackLease, sampleVisemeTimeline, type SpeakRequest } from './tts-router';
import { pickIdleMix } from './idle-mix';
import { videoFactory as stageVideoFactory } from './video-factory';
import { filterAmbientClips, pickBalanceClipId } from './ambient-filter';
import { gateAmbientAction } from '@workbench/pet-renderer/ambient-gate';
import { glyphColors, glyphParticles, isReadingOrSearchingPose, type GlyphConfig } from './glyph-effects';

interface PetStageBridge {
  ready: boolean;
  setPassthrough(state: 'passthrough' | 'interactive'): Promise<boolean>;
  forceInteractive(on: boolean): Promise<boolean>;
  getState(): Promise<'passthrough' | 'interactive'>;
  screenBounds(): Promise<Bounds & { windowBounds: Bounds; displayId: string }>;
  mousePoint(): Promise<{ x: number; y: number }>;
  winPosition(): Promise<[number, number] | null>;
  dragTo(x: number, y: number): Promise<[number, number] | null>;
  prefsGet(): Promise<PetDesktopPrefs>;
  prefsSet(update: Partial<PetDesktopPrefs>): Promise<PetDesktopPrefs>;
  windowPrefsGet(agentId: string): Promise<{ scale: number; locked: boolean; characterId: string } | null>;
  windowPrefsSet(agentId: string, update: { scale?: number; locked?: boolean; characterId?: string }): Promise<unknown>;
  onWindowPrefsChanged?(handler: (prefs: { scale: number; locked: boolean; characterId: string }) => void): void;
  dockWindow?(agentId: string, edge: 'left' | 'right' | null): Promise<unknown>;
  clearDock?(agentId: string): Promise<{ ok: boolean }>;
  pokeLine?(agentId: string): Promise<{ ok: boolean; characterId?: string; line?: string }>;
  setPeek?(active: boolean): Promise<{ ok: boolean }>;
  onGlobalPrefsChanged?(handler: (prefs: PetDesktopPrefs) => void): () => void;
  onCoopSpeaker?(handler: (event: { activeAgentId: string | null; speakerName: string; state: 'speaking' | 'idle'; voiceId?: string }) => void): void;
  onSpeechResult?(handler: (event: { agentId: string; speakerName: string; status: 'completed' | 'failed' | 'timeout' | 'interrupted' | 'cancelled'; text?: string }) => void): () => void;
  onGameDockState?(handler: (payload: { active: boolean }) => void): () => void;
  onLipSync?(handler: (event: { agentId: string; frame: { viseme: string; amplitude: number } }) => void): () => void;
  onPetAction?(handler: (event: { agentId: string; action: string }) => void): void;
  onPetBubble?(handler: (event: { agentId: string; text: string; kind?: PetBubbleKind; mood?: PetBubbleMood; ttlMs?: number }) => void): void;
  onPetState?(handler: (event: { agentId: string; state?: unknown }) => void): void;
  onScaleChanged?(handler: (scale: number) => void): void;
  characterManifest(id: string): Promise<{ ok: boolean; manifest?: unknown; error?: string }>;
  /** T-M6-48：CrossPet pose-skin 预置台词（character.json.lines） */
  crossPetLines(characterId: string): Promise<Record<string, string[]>>;
  /** T-M6-48：友谊涨分（摸头/戳/协作）与睡眠态上报（提醒免打扰） */
  friendRecord?(characterId: string, action: 'pat' | 'poke' | 'chat' | 'cowork' | 'cofinish'): Promise<unknown>;
  sleepState?(agentId: string, asleep: boolean): void;
  /** T-M6-48：当天首次见面问候（主进程按日去重） */
  friendMeet?(characterId: string): Promise<string>;
  /** T-M6-48：多宠互撞 */
  onPetBump?(handler: (payload: { partner: string; partnerName: string }) => void): void;
  /** T-M6-48：eggs 彩蛋被点中 → 逃跑关窗 */
  petFlee?(agentId: string): Promise<{ ok: boolean; fled?: boolean }>;
  petAssemble?(): Promise<{ ok: boolean; windows: unknown[] }>;
  petDismiss?(): Promise<{ ok: boolean; closed: number }>;
  petEggSummon?(): Promise<{ ok: boolean; agentId?: string; name?: string; error?: string }>;
  /** T-M6-65：双宠彩蛋小剧场 + 抓包 */
  petEggTheater?(): Promise<{ ok: boolean; agentId?: string; script?: unknown; error?: string }>;
  eggCatch?(): Promise<{ ok: boolean; caught?: boolean; error?: string }>;
  onEggTheaterMode?(handler: (payload: { active: boolean }) => void): void;
  petOpenNotebook?(): Promise<{ ok: boolean }>;
  characterList?(): Promise<Array<{ id: string; displayName: string; packId?: string }>>;
  petSummon?(characterId: string): Promise<{ ok: boolean; agentId?: string; error?: string }>;
  /** T-M6-63：工作跟随代理/验收台按姿态名直放 */
  onPetPose?(handler: (payload: { pose: string; line?: string; source?: 'work-follow' | 'bench' }) => void): void;
  /** T-M6-64：工作跟随悬浮任务卡（≤4 张，仅标题/状态） */
  onWorkCards?(handler: (payload: { cards: Array<{ sessionId: string; title: string; state: 'running' | 'asking' | 'done' | 'error' }> }) => void): void;
  customPoseConfig?(characterId: string): Promise<{ ok: boolean; correctedPose?: string; longThink?: { after: number; pose: string }; pokePose?: string; fx?: Record<string, string>; egg?: boolean; idleActions?: string[]; glyph?: { fill?: string; stroke?: string; text?: string }; apps?: string[]; lines?: Record<string, string[]> }>;
  /** T-M6-55：时段/节日首见登场（主进程按角色+日期+键去重） */
  customGreeting?(characterId: string): Promise<{ ok: boolean; greeting?: { key: string; pose: string; line: string } | null }>;
  /** T-M6-55：验收台参考线与姿态轮播 */
  onBenchGuides?(handler: (payload: { on: boolean }) => void): void;
  onBenchCarousel?(handler: (payload: { on: boolean; pose?: string; index?: number; total?: number }) => void): void;
  /** 自定义角色热重载：重新读取注册表与 manifest（零重启） */
  reloadCharacters?(): Promise<{ ok: boolean; count?: number }>;
  /** T-M6-53：验收台暂停/睡眠演练与创作中心/验收台入口 */
  onBenchSleep?(handler: (payload: { asleep: boolean }) => void): void;
  onPauseEvents?(handler: (payload: { paused: boolean }) => void): void;
  openCreator?(): Promise<{ ok: boolean }>;
  openBench?(): Promise<{ ok: boolean }>;
  openContextMenu?(agentId: string): Promise<{ ok: boolean }>;
  /** T-M6-49：本机驱动口/工作跟随下发 */
  onPetSay?(handler: (payload: { text: string }) => void): void;
  onPetWake?(handler: () => void): void;
  onPetCrown?(handler: (payload: { on: boolean }) => void): void;
  onCharacterChanged?(handler: (character: { id: string; anchorRatio: number }) => void): void;
  riceStatus(): Promise<{ balance: number; budget: number; consumedToday: number; level: string }>;
  appMeta(): Promise<{ transparent: boolean; frame: boolean; alwaysOnTop: boolean; skipTaskbar: boolean; testMode: boolean }>;
  forceAlpha?(alpha: number): Promise<boolean>;
  onTestAlpha?(handler: (alpha: number) => void): void;
}

declare global {
  interface Window {
    petStage: PetStageBridge;
  }
}

const bridge = window.petStage;
/**
 * 多桌宠：窗口身份只从 URL hash 读取（`#/pet-stage?agentId=...&characterId=...`）。
 * 无 hash 的旧启动方式回落 default，保持单窗兼容。
 */
function readPetStageContext(): { agentId: string; characterId?: string } {
  const decode = (url: URLSearchParams): { agentId: string; characterId?: string } => {
    const agentId = url.get('agentId')?.trim() || 'default';
    const characterId = url.get('characterId')?.trim() || undefined;
    return { agentId, ...(characterId === undefined ? {} : { characterId }) };
  };
  const hashQuery = location.hash.includes('?') ? location.hash.slice(location.hash.indexOf('?') + 1) : '';
  if (hashQuery !== '') return decode(new URLSearchParams(hashQuery));
  return decode(new URLSearchParams(location.search));
}
const petContext = readPetStageContext();
const interaction = createInteractionState();
let dockedEdge: 'left' | 'right' | null = null;
let dockHomeEdge: 'left' | 'right' | null = null;
const dockedAgentId = petContext.agentId;
let pointerOnStage = false;
let lastActivityAt = Date.now();
let powerSaver = false;
let bubbleState: BubbleLifecycleState = createBubbleLifecycle();
let bubbleVoiceEnabled = true;
/** T-M6-63：气泡字号独立缩放（null=跟随人物 scale）、随包气泡字体与窗口显示层级 */
let bubbleFontScalePref: number | null = null;
let bubbleFontIdPref: BubbleFontId = 'shangshou-gummy';
let currentWindowLayer: 'always' | 'follow-ai' | 'normal' = 'always';
/** T-M6-64：自主巡逻 / 工作忙碌 / 任务卡 */
let patrolEnabled = true;
let patrolState: PatrolState = createPatrolState(Date.now());
let patrolClipActive = false;
let patrolFlipped = false;

// ── V2-P2-11C：动作运行时三件套接线（去重 + 冷却 + 剧本通道） ──
// 氛围链 per-action 冷却；动作剧本 per-action 冷却（两者互不干扰）。
const ambientCooldown = createActionCooldownTable();
const scriptCooldown = createActionCooldownTable();
// 氛围链去重基准：dsh-pet 三层语义之①「排除当前正播项」。
let lastAmbientClipId: string | null = null;
let workBusy = false;
let workAsking = false;
let gameDockActive = false;
let autodriveBusyUntil = 0;
bridge.onGameDockState?.((payload) => {
  gameDockActive = payload.active;
  void Promise.all([bridge.winPosition(), bridge.screenBounds()]).then(([pos, bounds]) => {
    if (pos !== null) updateEdgeHint(pos[0], bounds.windowBounds ?? bounds, dockedEdge);
  }).catch(() => undefined);
});
let workCardCount = 0;
let wasWorkBusy = false;
let lastWorkShakeLineAt = 0;
let sleepTransitionTimer: ReturnType<typeof setTimeout> | null = null;
/** T-M6-65：彩蛋小剧场进行中（点击彩蛋窗 = 抓包，不逃跑） */
let eggTheaterActive = false;
bridge.onEggTheaterMode?.((payload) => { eggTheaterActive = payload.active; });
let clickTimer: ReturnType<typeof setTimeout> | null = null;
let lastDizzyVisual = 0;
let slingshotRaf = 0;
const isEventForThisPet = (agentId: string | undefined): boolean =>
  agentId === undefined ? petContext.agentId === 'default' : agentId === '*' || agentId === petContext.agentId;
const stage = document.getElementById('stage') as HTMLDivElement;
const badgeEl = document.getElementById('dev-badge') as HTMLDivElement;
let widgets: BubbleWidgets | null = null;
let bubbleFacing: CharacterFacing = 'center';
let bubbleEdgeHint: ScreenEdgeHint = null;
let bubbleWorkCardCount = 0;
let bubbleRiceVisible = false;
let bubbleFontScale = 1;

function syncBubbleContext(): void {
  if (widgets === null) return;
  const stageW = BASE_STAGE.width * petScale;
  const stageH = BASE_STAGE.height * petScale;
  const occupied: BubbleRect[] = [];
  if (bubbleWorkCardCount > 0) {
    occupied.push({
      x: Math.max(0, stageW - 158),
      y: 4,
      width: 156,
      height: Math.min(132, bubbleWorkCardCount * 28 + 12),
    });
  }
  if (bubbleRiceVisible) {
    occupied.push({
      x: Math.max(0, Math.round(stageW / 2 - 64)),
      y: Math.max(0, stageH - 32),
      width: 128,
      height: 30,
    });
  }
  widgets.setContext({
    anchor: { xRatio: 0.5, headYRatio: 0.34, facing: bubbleFacing },
    edgeHint: bubbleEdgeHint,
    occupied,
    fontScale: bubbleFontScale,
  });
}

function updateEdgeHint(winX: number, wb: { minX: number; maxX: number }, docked: 'left' | 'right' | null): void {
  const next: ScreenEdgeHint = docked !== null
    ? docked
    : gameDockActive
      ? 'right'
      : winX <= wb.minX + 48
        ? 'left'
        : winX >= wb.maxX - 48
          ? 'right'
          : null;
  if (next !== bubbleEdgeHint) {
    bubbleEdgeHint = next;
    syncBubbleContext();
  }
}

function updateFacingFromSprite(flip: boolean, walkingDir?: -1 | 1): void {
  let next: CharacterFacing = 'center';
  if (renderer instanceof SpritesheetRenderer) {
    const raw = renderer.activeClip()?.facing ?? null;
    if (raw === 'left' || raw === 'right') {
      next = flip ? (raw === 'left' ? 'right' : 'left') : raw;
    } else if (walkingDir !== undefined) {
      next = walkingDir < 0 ? 'left' : 'right';
    }
  } else if (walkingDir !== undefined) {
    next = walkingDir < 0 ? 'left' : 'right';
  }
  if (next !== bubbleFacing) {
    bubbleFacing = next;
    syncBubbleContext();
  }
}

// ---- RendererHost（真实 DOM） ----
const host: RendererHost = {
  mountVideo(handle) {
    const el = handle.el as HTMLVideoElement;
    el.style.opacity = '0';
    stage.appendChild(el);
  },
  showVideo(handle) {
    (handle.el as HTMLVideoElement).style.opacity = '1';
  },
  hideVideo(handle) {
    (handle.el as HTMLVideoElement).style.opacity = '0';
  },
  detachVideo(handle) {
    (handle.el as HTMLVideoElement).remove();
  },
  setDevBadge(text) {
    // D5 用户豁免（2026-11-21）：本地自用不显示非商用提示 UI；licenseScope 数据与台账登记保持完整。
    // 公开/商用前必须恢复显示（还原为：badgeEl.textContent = text ?? ''; badgeEl.style.display = text ? 'block' : 'none';）
    badgeEl.style.display = 'none';
    if (text) console.debug('[pet-stage] DEV 素材标记（UI 已按 D5 豁免隐藏）：', text);
  },
  applyLayout(layout) {
    stage.style.left = `${layout.offsetX}px`;
    stage.style.top = `${layout.offsetY}px`;
  },
  applySquash(pose) {
    stage.style.scale = `${pose.scaleX} ${pose.scaleY}`;
  },
};

// V2-P2-11J：视频工厂抽到独立模块（E2E 要用**生产代码**验证「注册进清单的片段真的会被播出来」）
const videoFactory = stageVideoFactory;

let renderer: WebmVideoRenderer | SpritesheetRenderer | PoseSkinRenderer | LivLiveRenderer = new WebmVideoRenderer({ host, videoFactory });

/**
 * V2-P2-11C：动作剧本通道（真实软件事件 → 选剧本 → 找片段 → 播放 → 记冷却）。
 *
 * 清单 `scripts` 为空时脚本通道返回 null，调用方走原路径 → **既有角色行为逐位不变**。
 * `manifest` 取值函数而非快照：角色切换会换清单。
 */
/**
 * V2-P2-11D：当前正在播的**剧本片段** id（非剧本片段为 null）。
 *
 * 只有剧本片段播完才触发剧本续播；氛围链 / 槽位片段播完不得误触发。
 */
let activeScriptId: string | null = null;

const scriptPlayer: ScriptPlayer = createScriptPlayer({
  manifest: () => renderer.manifest,
  playClip: async (clip, script) => {
    try {
      // V2-P2-11E：剧本段**独占舞台**——先取消待播的氛围回落计时器，
      // 否则它会在 6s 后把剧片段顶成 idle，掐断「播完 → 续播」链路。
      if (previewTimer !== null) {
        clearTimeout(previewTimer);
        previewTimer = null;
      }
      // V2-P2-11E：片段归属到剧本的语义槽位（契约层 actionState 是 string，
      // 这里按契约枚举校验后再传给渲染器；不是合法槽位就不归属，保持原行为）。
      const slot = PetActionStateSchema.safeParse(script.actionState);
      const owner = slot.success ? slot.data : undefined;
      if (renderer instanceof SpritesheetRenderer) {
        await renderer.playClip(clip, owner);
      } else if (renderer instanceof WebmVideoRenderer) {
        await renderer.playClip(clip, owner);
      } else {
        throw new Error('POSE_SKIN_NO_CLIP_CHANNEL');
      }
      activeScriptId = script.scriptId;
    } catch (error) {
      activeScriptId = null;
      throw error;
    }
  },
  cooldown: scriptCooldown,
  now: () => Date.now(),
});

/**
 * V2-P2-11D E2E 探针：记录「这一段真的播完了」的**真实结束信号**。
 *
 * ★ 记录的是渲染器**真实上报**的结束信号（webm = DOM 原生 `ended`；
 *   sprite = 末帧到达），不是定时器估算——用于 REAL-DEVICE 验收取证。
 * ★ 仅在 testMode（PET_STAGE_E2E=1）下经 `__petStageTest` 暴露；线上不改变任何行为。
 * ★ 只保留最近 64 条，避免长跑内存增长。
 */
const endedProbeLog: Array<{ at: number; kind: string; action: string | null }> = [];

/**
 * V2-P2-11D：订阅「当前片段真的播完了」，驱动动作剧本自动续播。
 *
 * 这是 dsh-pet 第 10 项「真实 ended 事件」的执行侧：
 * 渲染器按「只认前台 / 世代号丢弃迟到 / 回执先于 return」三条纪律过滤后上报，
 * 这里按纯决策结果续播（决策与执行分离，便于单测）。
 */
function subscribeRendererEnded(): void {
  renderer.onEnded?.(() => {
    endedProbeLog.push({
      at: Date.now(),
      kind: renderer instanceof SpritesheetRenderer ? 'sprite' : renderer instanceof PoseSkinRenderer ? 'pose' : 'webm',
      action: renderer.currentAction(),
    });
    if (endedProbeLog.length > 64) endedProbeLog.splice(0, endedProbeLog.length - 64);
    // 这一段已经播完了 → 先摘掉「当前剧本片段」标记。
    // 续播成功时 playById → playClip 会重新写入新的 scriptId；
    // 续播接不上时保持 null，避免 idle 片段播完时反复触发同一条续播决策。
    const endedScriptId = activeScriptId;
    activeScriptId = null;
    void handleScriptEnded({
      currentScriptId: () => endedScriptId,
      player: scriptPlayer,
      playIdle: () => safePlayAction('idle'),
    });
  });
}
subscribeRendererEnded();

/** 触发一个动作剧本；返回 false 表示没有匹配的剧本（调用方应走原路径）。 */
async function triggerScript(event: string, options?: { force?: boolean }): Promise<boolean> {
  const script = await scriptPlayer.trigger(event, options);
  return script !== null;
}

/** T-M6-48：CrossPet 姿势图句柄（<img> 交叉淡入）。 */
class PoseImageSurface implements VideoHandle {
  readonly src: string;
  readonly el: HTMLImageElement;
  constructor(src: string) {
    this.src = src;
    this.el = document.createElement('img');
    this.el.crossOrigin = 'anonymous';
    this.el.draggable = false;
    this.el.decoding = 'async';
    this.el.style.position = 'absolute';
    this.el.style.width = `${BASE_STAGE.width}px`;
    this.el.style.height = `${BASE_STAGE.height}px`;
    this.el.style.objectFit = 'contain';
    this.el.style.opacity = '0';
    this.el.style.transition = 'opacity 220ms ease';
  }
  play(): Promise<void> {
    // 创建时机可能晚于初始 applyStageScale；这里按当前缩放补一次，避免小窗时图超出舞台
    this.el.style.width = `${BASE_STAGE.width * petScale}px`;
    this.el.style.height = `${BASE_STAGE.height * petScale}px`;
    return new Promise((resolve, reject) => {
      this.el.onload = () => resolve();
      this.el.onerror = () => reject(new Error(`姿势图加载失败：${this.src}`));
      this.el.src = this.src;
      if (this.el.complete && this.el.naturalWidth > 0) resolve();
    });
  }
  pause(): void { /* 静态图无需暂停 */ }
  detach(): void { this.el.remove(); }
}

const poseImageFactory = (src: string): PoseImageSurface => new PoseImageSurface(src);

/** CrossPet 姿势 → 头顶 SVG 动效（T-M6-48）。 */
const POSE_EFFECTS: Record<string, string> = {
  pat: 'heart', happy: 'sparkle', proud: 'sparkle', coaxed: 'heart', hum: 'note',
  sleeping: 'zzz', sulk: 'zzz', puffed: 'steam', redhot: 'steam', annoyed: 'anger', dizzy: 'anger',
};
const poseEffectLayer = document.createElement('div');
poseEffectLayer.id = 'pose-effect-layer';
poseEffectLayer.style.cssText = 'position:absolute;left:50%;top:0;transform:translateX(-50%);pointer-events:none;z-index:6;display:flex;gap:2px';
stage.appendChild(poseEffectLayer);
let lastEffect = '';
function renderPoseEffect(raw: string | null): void {
  // 自定义 fx 先用别名归一（celebrate/priceDown…），未识别不画空壳
  const kind = raw === null ? null : normalizePoseEffect(raw);
  if (kind === lastEffect) return;
  lastEffect = kind ?? '';
  poseEffectLayer.innerHTML = '';
  if (kind === null) return;
  const svg = poseEffectSvg(kind);
  for (const offset of poseEffectOffsets(kind)) {
    const holder = document.createElement('span');
    holder.style.cssText = `position:absolute;transform:translate(${offset.dx}px,${offset.dy}px);animation:poseFloat 1.6s ease-in-out ${offset.delayMs}ms infinite`;
    holder.innerHTML = svg;
    poseEffectLayer.appendChild(holder);
  }
}
setInterval(() => {
  if (!(renderer instanceof PoseSkinRenderer)) { renderPoseEffect(null); return; }
  renderPoseEffect(renderer.effectOf(renderer.currentAction() ?? 'idle'));
}, 700);

class CanvasSpriteSurface implements VideoHandle {
  readonly src: string;
  readonly el: HTMLCanvasElement;
  private image: HTMLImageElement | null = null;
  private raf = 0;
  private paused = false;
  private lastDrawAt = 0;
  private lastFrameIndex = 0;
  /** V2-P2-11D：末帧到达即「这一段真的播完了」（sprite-sheet 无 DOM ended，用真实末帧信号）。 */
  private endedHandler: (() => void) | null = null;
  constructor(src: string, private readonly meta: SpriteMeta, private readonly rate: number) {
    this.src = src;
    this.el = document.createElement('canvas');
    this.el.width = meta.frameWidth;
    this.el.height = meta.frameHeight;
    this.el.style.position = 'absolute';
    this.el.style.width = `${BASE_STAGE.width}px`;
    this.el.style.height = `${BASE_STAGE.height}px`;
  }
  async play(loop: boolean): Promise<void> {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`精灵图加载失败：${this.src}`));
      img.src = this.src;
    });
    this.image = image;
    const start = performance.now();
    const draw = (now: number): void => {
      if (this.paused) return;
      if (powerSaver && now - this.lastDrawAt < 1000 / 30) { this.raf = requestAnimationFrame(draw); return; }
      this.lastDrawAt = now;
      const ctx = this.el.getContext('2d');
      if (ctx !== null && this.image !== null) {
        const index = spriteFrameIndex(this.meta, (now - start) * this.rate, loop);
        this.lastFrameIndex = index;
        const rect = spriteFrameRect(this.meta, index);
        ctx.clearRect(0, 0, this.meta.frameWidth, this.meta.frameHeight);
        ctx.drawImage(this.image, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, this.meta.frameWidth, this.meta.frameHeight);
      }
      if (!loop && spriteFrameIndex(this.meta, (now - start) * this.rate, false) >= this.meta.frameCount - 1) {
        // 真实结束信号：末帧到达即上报，只触发一次
        const handler = this.endedHandler;
        this.endedHandler = null;
        handler?.();
        return;
      }
      this.raf = requestAnimationFrame(draw);
    };
    const ctx = this.el.getContext('2d');
    if (ctx !== null) {
      const rect = spriteFrameRect(this.meta, 0);
      ctx.clearRect(0, 0, this.meta.frameWidth, this.meta.frameHeight);
      ctx.drawImage(image, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, this.meta.frameWidth, this.meta.frameHeight);
    }
    this.raf = requestAnimationFrame(draw);
  }
  onEnded(handler: () => void): void {
    this.endedHandler = handler;
  }
  pause(): void { this.paused = true; cancelAnimationFrame(this.raf); }
  detach(): void { this.pause(); this.el.remove(); }
  frameIndex(): number { return this.lastFrameIndex; }
}

let activeSpriteAudio: HTMLAudioElement | null = null;
let sfxVolume = 0.7;
let speakerDucking = false;
function createSpriteAudio(): SpriteAudioController {
  let ownedAudio: HTMLAudioElement | null = null;
  return {
    async play(src, opts) {
      activeSpriteAudio?.pause();
      const audio = new Audio(src);
      ownedAudio = audio;
      activeSpriteAudio = audio;
      audio.volume = opts.volume;
      await audio.play();
    },
    stop() {
      ownedAudio?.pause();
      if (activeSpriteAudio === ownedAudio) activeSpriteAudio = null;
      ownedAudio = null;
    },
    setVolume(volume) {
      sfxVolume = volume;
      if (ownedAudio !== null) ownedAudio.volume = speakerDucking ? volume * 0.15 : volume;
    },
  };
}
const surfaceFactory = (src: string, meta: SpriteMeta, rate: number): VideoHandle => new CanvasSpriteSurface(src, meta, rate);


// 装载当前角色真形象清单（T-M6-21：manifest 经主进程契约校验后由 IPC 下发，不再写死 blue-whale-maid）
type PetAvatarManifest = import('@workbench/shared-protocol').PetAvatarManifest;
type SpriteMeta = import('@workbench/shared-protocol').PetSpriteMeta;
/** 当前窗口正显示的角色（友谊记分 / pose 台词用）。 */
let currentCharacterId = petContext.characterId ?? 'blue-whale-maid';
/**
 * **当前已加载清单**归属的角色 id（V2-P2-11Z）。
 *
 * ★ 与 `currentCharacterId` 是**两个不同的时刻**：
 *   `currentCharacterId` 在 `loadCharacterManifest` **入口**就被改（表示「目标是谁」），
 *   而本变量在清单**真正加载完成**后才改（表示「现在手里拿的是谁的清单」）。
 *   预览判定必须用**后者** —— 拿「目标」当「现状」会把还没切过来的角色误判成就绪。
 */
let manifestReadyCharacterId: string | null = null;
/**
 * 挂起的预览请求（V2-P2-11Z）：角色还没切过来时先收着，清单就绪后重放。
 * ★ 宁可晚一点播，也**不能拿旧角色的清单去播新角色的片段**。
 */
let pendingPreviews: PreviewRequest[] = [];
/** 自定义角色的纠正/长思考姿态（T-M6-53）与闲时动作/飘字/前台应用（T-M6-55） */
let poseConfig: {
  correctedPose?: string;
  longThink?: { after: number; pose: string };
  pokePose?: string;
  fx?: Record<string, string>;
  egg?: boolean;
  idleActions?: string[];
  glyph?: GlyphConfig;
  apps?: string[];
  lines?: Record<string, string[]>;
} | null = null;
/** 当前实际播放的姿态名（参考线角标用；未知时回退动作槽位） */
let lastPoseName = 'idle';
let lastFailureAt = 0;
let longThinkTimer: ReturnType<typeof setTimeout> | null = null;
let playInFlight = false;
let queuedPlayAction: PetActionState | null = null;
let queuedPlayTimer: ReturnType<typeof setTimeout> | null = null;
/** 串行/合并播放切换请求：避免快速事件流触发 WebmVideoRenderer「禁止并发切换」未捕获异常。 */
function safePlayAction(action: PetActionState): void {
  if (playInFlight) {
    queuedPlayAction = action;
    return;
  }
  playInFlight = true;
  const playbackRenderer = renderer;
  void playbackRenderer.play(action)
    .catch((err: unknown) => {
      if (playbackRenderer !== renderer) return;
      if (err instanceof Error && err.message.includes('禁止并发切换')) {
        queuedPlayAction = action;
        if (queuedPlayTimer === null) {
          queuedPlayTimer = setTimeout(() => {
            if (playbackRenderer !== renderer) return;
            queuedPlayTimer = null;
            const retry = queuedPlayAction;
            queuedPlayAction = null;
            if (retry !== null) safePlayAction(retry);
          }, 90);
        }
      }
    })
    .finally(() => {
      if (playbackRenderer !== renderer) return;
      playInFlight = false;
      const next = queuedPlayAction;
      if (next !== null && queuedPlayTimer === null) {
        queuedPlayAction = null;
        if (next !== action) safePlayAction(next);
      }
    });
}
let manifestLoadSeq = 0;
async function loadCharacterManifest(id: string): Promise<void> {
  const seq = ++manifestLoadSeq;
  currentCharacterId = id;
  const res = await bridge.characterManifest(id);
  if (seq !== manifestLoadSeq) return;
  if (!res.ok || res.manifest === undefined) throw new Error(res.error ?? 'manifest 不可用');
  const rawManifest = res.manifest as PetAvatarManifest;
  // webmPath 为仓库视角（assets/...）→ 渲染进程相对 html 改写为 ./assets/...
  for (const action of rawManifest.actions) {
    for (const clip of action.clips) {
      if (clip.webmPath.startsWith('assets/')) clip.webmPath = `./${clip.webmPath}`;
    }
  }
  // 自定义角色配置必须先取：fx 要并入 PoseSkinRenderer，pokePose/egg 后续交互直接消费
  const config = bridge.customPoseConfig === undefined
    ? null
    : await bridge.customPoseConfig(id).catch(() => null);
  if (seq !== manifestLoadSeq) return;
  const poseLines = rawManifest.renderer === 'pose-skin'
    ? await bridge.crossPetLines(id).catch(() => ({}))
    : undefined;
  if (seq !== manifestLoadSeq) return;
  // 每次加载独立持有资源；过期请求只能清理自己的实例。
  let nextRenderer: typeof renderer;
  if (rawManifest.renderer === 'sprite-sheet') {
    nextRenderer = new SpritesheetRenderer({
      host,
      surfaceFactory,
      audio: createSpriteAudio(),
      sfxVolume,
      spriteMetaLoader: async (src) => (await fetch(src)).json() as Promise<unknown>,
    });
  } else if (rawManifest.renderer === 'pose-skin') {
    nextRenderer = new PoseSkinRenderer({
      host,
      imageFactory: poseImageFactory,
      lines: poseLines ?? {},
      effects: mergePoseEffects(POSE_EFFECTS, config?.ok === true ? config.fx : undefined),
    });
  } else if (rawManifest.renderer === 'livliv') {
    nextRenderer = new LivLiveRenderer({
      host: livlivMeshHost,
      playerFactory: livlivPlayerFactory,
      onContextLost: () => console.warn('[pet-stage] livliv WebGL context lost（渲染器一次性自动重建，V2-P3-10D）'),
    });
  } else if (rawManifest.renderer === 'live2d') {
    // V2-P3-10B（RT2D-A1 §0.1）：未接线渲染器**显式拒绝**——旧路径的终极 else 会把
    //   'live2d' 清单静默交给 WebmVideoRenderer，把「渲染后端缺失」伪装成「换了种素材」，
    //   真机只看到角色消失而无任何日志线索。'live2d' 留给 Cubism（08C）；
    //   'livliv' 已由 V2-P3-10C 接入（上方分支先于本分支命中）。
    throw new Error(
      `[pet-stage] renderer='live2d' 尚无渲染实现（拒绝静默回落 webm）：Cubism 路线见 08C`,
    );
  } else {
    nextRenderer = new WebmVideoRenderer({ host, videoFactory });
  }
  try {
    await nextRenderer.load(rawManifest);
    if (seq !== manifestLoadSeq) {
      nextRenderer.dispose();
      return;
    }
    renderer.dispose();
    // V2-P3-10C：livliv 自家画布（data-livliv-canvas）不是旧渲染器残留——刚 swap 上来就被这里删掉
    //   会导致「renderReady=true 但画布已脱离 DOM」（12A 时期同类坑的 fa38009 变体）
    for (const media of stage.querySelectorAll('video, canvas, img')) {
      if (media.hasAttribute('data-livliv-canvas')) continue;
      media.remove();
    }
    renderer = nextRenderer;
    // V2-P2-11D：渲染器实例换了 → 重新订阅「片段播完」（旧实例的订阅随 dispose 失效）
    subscribeRendererEnded();
    playInFlight = false;
    queuedPlayAction = null;
    if (queuedPlayTimer !== null) {
      clearTimeout(queuedPlayTimer);
      queuedPlayTimer = null;
    }
    await nextRenderer.play('idle');
    if (seq !== manifestLoadSeq) {
      nextRenderer.dispose();
      return;
    }
  } catch (error) {
    nextRenderer.dispose();
    if (seq !== manifestLoadSeq) return;
    throw error;
  }
  poseConfig = config?.ok === true ? config : null;
  lastFailureAt = 0;
  if (longThinkTimer !== null) { clearTimeout(longThinkTimer); longThinkTimer = null; }
  // ★ V2-P2-11Y 可观测位：**当前窗口已加载的清单属于哪个角色**。
  //   角色切换走 `void loadCharacterManifest(character.id)`（异步、不阻塞调用方），
  //   切换后有一段窗口期 `renderer.manifest` 仍是**旧角色**的 →
  //   「预览精确到条」会因精确定位落空而**回落播槽位**（播的是旧角色的片段）。
  //   这是 11U 已记录的既有缺陷（`patch` 不重载窗口，偏好与实际清单短暂不同步）。
  //   ★ 本刀**不修产品侧**（修它要改角色切换的同步语义，超出本刀范围），
  //     但把「窗口当前是谁」挂到 DOM → E2E 能等它就绪，排障时一眼可辨。
  document.documentElement.dataset.petCharacterId = id;
  // ★ V2-P2-11Z：清单就绪 → 标记 + 重放挂起的预览请求。
  manifestReadyCharacterId = id;
  const replay = prunePendingPreviews(pendingPreviews, id);
  pendingPreviews = [];
  for (const request of replay) {
    if (resolvePreviewTarget(request, manifestReadyCharacterId).play) {
      // ★ 走**同一份**播放逻辑（不重走 handler → 不重复刷空闲时钟）
      playPreviewRequest(request);
    }
  }
}
void (async () => {
  const globals = await bridge.prefsGet();
  let characterId = petContext.characterId;
  if (characterId === undefined) {
    const own = await bridge.windowPrefsGet(petContext.agentId).catch(() => null);
    characterId = own?.characterId ?? globals.characterId;
  }
  await loadCharacterManifest(characterId);
  playGreeting(characterId);
})().catch((error) => console.warn('[pet-stage] 角色清单未就绪（回退占位渲染）：', error));
bridge.onCharacterChanged?.((character) => {
  // manager 只会向 default 窗口发送全局角色快切；各联机窗角色由 URL/窗口 prefs 固定
  void loadCharacterManifest(character.id)
    .then(() => playGreeting(character.id))
    .catch((error) => console.warn('[pet-stage] 角色切换失败：', error));
});

/**
 * 首见登场（T-M6-55）：自定义角色的节日姿态 → 时段姿态 → 缺图回退原每日问候。
 * 去重在主进程（角色 id + 日期 + 键），这里只负责播图与弹台词。
 */
function playGreeting(characterId: string): void {
  void (async () => {
    const custom = bridge.customGreeting === undefined
      ? null
      : await bridge.customGreeting(characterId).catch(() => null);
    const greeting = custom?.ok === true ? custom.greeting ?? null : null;
    if (greeting !== null) {
      if (renderer instanceof PoseSkinRenderer) {
        try {
          await renderer.playPose(greeting.pose);
          lastPoseName = greeting.pose;
        } catch {
          /* 缺图已由主进程过滤，播放失败仍继续弹问候 */
        }
      }
      if (greeting.line !== '') {
        widgets?.show('hint', greeting.line, { ttlMs: 9_000, mood: moodForTrigger('greeting') });
      }
      lastEventAt = Date.now();
      return;
    }
    const line = await bridge.friendMeet?.(characterId).catch(() => '') ?? '';
    if (line === '') return;
    widgets?.show('hint', line, { ttlMs: 9_000, mood: moodForTrigger('greeting') });
  })();
}

// ---- T-M5-16（D16）：动作库预览 + ambient 空闲随机链 + 三层情绪映射 ----
let lastEventAt = Date.now();
let previewTimer: ReturnType<typeof setTimeout> | null = null;
const AMBIENT_IDLE_MS = 30_000;   // 空闲 30s 播一条氛围动作
const AMBIENT_COOLDOWN_MS = 60_000; // 同一氛围动作 60s 内不重复（V2-P2-11C；dsh-pet 无此机制，鲸屿自研）
const AMBIENT_PLAY_MS = 6_000;    // 播 6s 回 idle

// 预览：Shell 动作库页点击 → main pets:preview → preload 桥 petStage.onPetPreview → 本窗即播
const petStageBridge = (window as unknown as {
  petStage?: {
    onPetPreview?: (h: (d: { action: string; clipId: string | null }) => void) => void;
    onPreviewClip?: (h: (d: { characterId: string; clipId: string }) => void) => void;
    onPetRice?: (h: (d: { level: string; balance: number }) => void) => void;
    riceStatus?: () => Promise<{ balance: number; budget: number; consumedToday: number; level: string }>;
  };
}).petStage;
// D16：饭碗档位 → 桌宠动作（hungry→饿瘪/starving→睡觉/fed_buff→开吃/full→女仆礼）
// 2026-11-22 改版：饭碗默认隐藏（hover 桌宠显示 / 米量 <15% 强制亮灯），并随档位事件实时刷新真实米量
let hoverOnPet = false;
let lastRiceRatio = 1;
let currentRiceLevel = 'ok';
type AmbientManifestClip = import('@workbench/shared-protocol').PetAvatarManifest['ambientPool'][number];
/** T-M6-63：关于素材库里的整段动画（ambientPool）→ 以真实 clip 元数据包装成可播放片段。 */
function playAmbientClip(clip: AmbientManifestClip, loop = false): boolean {
  if (!(renderer instanceof SpritesheetRenderer)) return false;
  // V2-P2-11D：氛围片段不是剧本片段 → 播完不得触发剧本续播
  activeScriptId = null;
  const full = {
    ...clip,
    loop,
    playbackRate: 1,
    fps: Math.round(clip.sprite?.sampleFps ?? 12),
    weight: 1,
  } as PetAvatarClip;
  void renderer.playClip(full).catch(() => undefined);
  if (!loop) {
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      previewTimer = null;
      void renderer.play('idle').catch(() => undefined);
      lastPoseName = 'idle';
    }, AMBIENT_PLAY_MS);
  }
  return true;
}

/** 饭碗档位变化/点击饭碗：优先播真实「余额-*」动画，没有则静默回退原动作映射。 */
function playBalanceClip(level: string): void {
  if (!(renderer instanceof SpritesheetRenderer)) return;
  const manifest = renderer.manifest;
  if (manifest === null) return;
  const clipId = pickBalanceClipId(manifest.ambientPool, level, lastRiceRatio);
  if (clipId === null) return;
  const clip = manifest.ambientPool.find((entry) => entry.clipId === clipId);
  if (clip !== undefined) playAmbientClip(clip, false);
}
/** 饭碗显隐统一入口：hover 或饿态（<15%）才显示，平时不占桌面视觉（widget 在下方挂载，回调晚于初始化） */
function refreshRiceWidget(ratio?: number): void {
  if (ratio !== undefined) {
    lastRiceRatio = Math.min(Math.max(ratio, 0), 1);
    riceBowlWidget.setRatio(lastRiceRatio);
  }
  const visible = hoverOnPet || lastRiceRatio < 0.15;
  if (visible) riceBowlWidget.show();
  else riceBowlWidget.hide();
  if (bubbleRiceVisible !== visible) {
    bubbleRiceVisible = visible;
    syncBubbleContext();
  }
}
if (petStageBridge?.onPetRice) {
  petStageBridge.onPetRice((detail) => {
    if (shouldBlockWhileAsleep(interaction, 'rice')) return;
    currentRiceLevel = detail.level;
    // T-M6-63：先尝试播放素材包里的真实「余额-*」动画（6 档映射）
    playBalanceClip(detail.level);
    const action = RICE_LEVEL_ACTION_MAP[detail.level as keyof typeof RICE_LEVEL_ACTION_MAP];
    if (action && !(renderer instanceof SpritesheetRenderer)) void renderer.play(action).catch(() => undefined);
    lastEventAt = Date.now(); // 档位事件抑制 ambient 链
    // 随档位事件刷新真实米量：budget 从 bridge 异步读取（widget 已在下方挂载，此处回调晚于初始化）
    void petStageBridge?.riceStatus?.().then((st) => {
      if (st.budget > 0) refreshRiceWidget(detail.balance / st.budget);
    }).catch(() => undefined);
  });
}
/**
 * 播「清单里的这一条」（V2-P2-11W）——按渲染器类型分派。
 *
 * ★ 三种渲染器的 `playClip` 签名不同（webm / sprite 带 `action`，pose-skin 不带且只认 pose 名），
 *   故必须分派；**不跨层调 `play(action)`** —— 那是「播整个槽位」语义，
 *   槽位内多片段时按权重随机挑，**正是「点 A 播 B」的根源**。
 */
function playManifestClipHit(hit: ManifestClipHit): void {
  if (renderer instanceof PoseSkinRenderer) {
    void renderer.playPose(hit.clip.clipId).catch(() => undefined);
  } else if (renderer instanceof WebmVideoRenderer) {
    void renderer.playClip(hit.clip, hit.action).catch(() => undefined);
  } else if (renderer instanceof LivLiveRenderer) {
    // livliv：命中槽位 = 语义动作（meshModel.motions 映射）；未映射由渲染器显式拒绝（catch 吞掉防中断链路）
    void renderer.play(hit.action ?? 'idle').catch(() => undefined);
  } else {
    void renderer.playClip(hit.clip).catch(() => undefined);
  }
}

/**
 * 播一条预览请求（V2-P2-11Z 抽出，供「收到请求」与「清单就绪后重放」**共用同一份逻辑**）。
 *
 * ★ 抽出理由：重放时不能再走 `petStageBridge.onPetPreview`（那是**注册函数**，不是 handler），
 *   更不能把这段逻辑抄两份（抄两份必然漂移）。
 */
function playPreviewRequest(detail: { action: string; clipId: string | null; characterId?: string }): void {
  const manifest = renderer.manifest;
  if (detail.clipId === '__random__' && manifest !== null && manifest.ambientPool.length > 0) {
    const picked = pickAmbient(manifest);
    const ambientEntry = manifest.ambientPool.find((c) => c.clipId === picked.clipId);
    if (renderer instanceof PoseSkinRenderer) {
      void renderer.playPose(picked.clipId).then(() => { lastPoseName = picked.clipId; }).catch(() => undefined);
    } else if (renderer instanceof LivLiveRenderer) {
      // livliv PoC：闲时呼吸/眨眼由 SDK idle 自演（RT2D-G §6「闲时不是花活」），氛围池不进
    } else if (ambientEntry !== undefined) {
      // ★ V2-P2-11W：复用共享补齐规则（与 11V 空闲链、11U 精确预览同一份 `toPlayableAmbientClip`）
      void renderer.playClip(toPlayableAmbientClip(ambientEntry)).catch(() => undefined);
    }
  } else if (detail.clipId) {
    // ★ V2-P2-11W：精确定位并播「Owner 点的那一条」。
    //   旧行为：`renderer.play(slotAction)` → 渲染器在**槽位内按权重随机挑** → 「点 A 播 B」。
    const hit = manifest === null ? null : findManifestClip(manifest, detail.clipId);
    if (hit !== null) {
      playManifestClipHit(hit);
    } else {
      // 清单里没有这一条 → 回落既有语义（播槽位），不猜
      void renderer.play(detail.action as PetActionState).catch(() => undefined);
    }
  } else {
    void renderer.play(detail.action as PetActionState).catch(() => undefined);
  }
  if (previewTimer) clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    previewTimer = null;
    safePlayAction('idle');
  }, AMBIENT_PLAY_MS);
}

if (petStageBridge?.onPetPreview) {
  petStageBridge.onPetPreview((detail) => {
    // ★ V2-P2-11X：预览是一次**外部交互**，必须刷新空闲时钟。
    //   否则桌宠仍被判为「已空闲 30s」→ 11V 的空闲链随时插播一条氛围片段，**打断正在预览的片段**
    //   （11W/11X 的 E2E 偶发失败的根因）。
    lastEventAt = Date.now();
    // ★ V2-P2-11Z：角色还没切过来 → **挂起**，等清单就绪后重放。
    //   旧行为：直接用**旧角色**的清单去定位新角色的 clipId → 落空 → 回落播旧角色的槽位
    //   → **桌宠播了旧角色的动作**。
    const target = resolvePreviewTarget(detail, manifestReadyCharacterId);
    if (target.pending) {
      pendingPreviews = [...prunePendingPreviews(pendingPreviews, manifestReadyCharacterId), detail]
        .slice(-MAX_PENDING_PREVIEWS);
      return;
    }
    playPreviewRequest(detail);
  });
}
// ── V2-P2-11U：精确预览「指定角色的指定片段」 ──
// 既有 `pet:preview` 走的是「槽位命中就播整个槽位」——槽位内多片段时按权重**随机挑**，
// 会出现「Owner 点 A、桌宠播 B」。预览必须**播指定的那一条**：
//   ① 先在动作槽位里找（V2-P2-11T 提升的 ambient_pool 75 条在这里）；
//   ② 再到氛围池里找（不在任何槽位的氛围片段）；
//   ③ 两处都没有 → 本窗角色的清单里没有这条 → **不播也不假装**。
if (petStageBridge?.onPreviewClip) {
  petStageBridge.onPreviewClip((detail) => {
    // ★ V2-P2-11X：同 `onPetPreview` —— 精确预览也是一次外部交互，刷新空闲时钟。
    lastEventAt = Date.now();
    const manifest = renderer.manifest;
    if (manifest === null) return;
    // ★ V2-P2-11W：与既有 `pet:preview` 共用同一条查找规则（不各写一遍，避免漂移）
    const hit = findManifestClip(manifest, detail.clipId);
    if (hit === null) return;
    playManifestClipHit(hit);
    // 预览完回待机（与既有 preview 同一节奏）
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      previewTimer = null;
      safePlayAction('idle');
    }, AMBIENT_PLAY_MS);
  });
}
// T-M6-53：验收台暂停真实事件 / 睡眠演练
let eventsPaused = false;
bridge.onPauseEvents?.((payload) => { eventsPaused = payload.paused; });
bridge.onBenchSleep?.((payload) => {
  if (payload.asleep) { if (!interaction.asleep) toggleSleep(); }
  else if (interaction.asleep) wakeUp();
});

// T-M6-53：按姿态名直放（pose-skin）；缺失回退已由主进程解析
bridge.onPetPose?.((payload) => {
  // 验收台演练期间屏蔽真实工作跟随事件（bench 自身除外）
  if (eventsPaused && payload.source !== 'bench') return;
  if (!(renderer instanceof PoseSkinRenderer)) return;
  void renderer.playPose(payload.pose).then(() => {
    lastPoseName = payload.pose;
    // T-M6-55：读文件/搜索 → 代码符号飘字；回 idle 立即清空
    if (isReadingOrSearchingPose(payload.pose)) showGlyphs();
    else if (payload.pose === 'idle') clearGlyphs();
    if (payload.line !== undefined && payload.line !== '') {
      widgets?.show('hint', payload.line, { ttlMs: 8_000 });
    }
    lastEventAt = Date.now();
  }).catch(() => undefined);
});

// ── T-M6-55：代码符号飘字层（阅读/搜索姿态触发，省电自动关闭） ──
const glyphLayer = document.createElement('div');
glyphLayer.id = 'glyph-layer';
glyphLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5';
stage.appendChild(glyphLayer);
const glyphKeyframes = document.createElement('style');
glyphKeyframes.textContent = '@keyframes whaleGlyphFloat{0%{opacity:0;transform:translateY(0) rotate(var(--glyph-rotate,0deg))}18%{opacity:.92}100%{opacity:0;transform:translateY(-86px) rotate(var(--glyph-rotate,0deg))}}';
document.head.appendChild(glyphKeyframes);
let glyphActive = false;
function clearGlyphs(): void {
  if (glyphLayer.childElementCount > 0) glyphLayer.replaceChildren();
  glyphActive = false;
}
function showGlyphs(): void {
  if (powerSaver) return;
  clearGlyphs();
  const colors = glyphColors(poseConfig?.glyph ?? null);
  for (const particle of glyphParticles(poseConfig?.glyph ?? null)) {
    const el = document.createElement('span');
    el.textContent = particle.symbol;
    el.style.cssText = `position:absolute;left:${particle.leftPercent}%;bottom:${particle.bottomPx}px;
      font:700 ${particle.sizePx}px ui-monospace, SFMono-Regular, Menlo, monospace;
      color:${colors.fill};-webkit-text-stroke:1px ${colors.stroke};paint-order:stroke fill;
      opacity:0;--glyph-rotate:${particle.rotateDeg}deg;
      animation:whaleGlyphFloat ${particle.durationMs}ms ease-out ${particle.delayMs}ms forwards;`;
    glyphLayer.appendChild(el);
  }
  glyphActive = true;
}

// ── T-M6-55：验收台参考线层（90% 身高虚线框 + 97% 脚底基线 + 当前姿态角标） ──
const guideLayer = document.createElement('div');
guideLayer.id = 'guide-layer';
guideLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:9;display:none';
guideLayer.innerHTML = [
  '<div style="position:absolute;left:14%;right:14%;top:7%;height:90%;border:1.5px dashed rgba(111,183,255,.62);border-radius:10px"></div>',
  '<div style="position:absolute;left:0;right:0;top:97%;border-top:1.5px dashed rgba(48,209,88,.85)"></div>',
  '<div style="position:absolute;left:6px;top:97%;transform:translateY(-13px);font:9px ui-monospace,monospace;color:#7ee2a8;background:rgba(8,14,24,.72);padding:1px 5px;border-radius:5px">97% 脚底基线</div>',
  '<div style="position:absolute;left:6px;top:7%;font:9px ui-monospace,monospace;color:#9ccfff;background:rgba(8,14,24,.72);padding:1px 5px;border-radius:5px">90% 身高</div>',
  '<div id="guide-label" style="position:absolute;right:6px;top:4px;font:10px ui-monospace,monospace;color:#cfe6ff;background:rgba(8,14,24,.78);padding:2px 6px;border-radius:6px;border:1px solid rgba(111,183,255,.4)">姿态 idle</div>',
].join('');
stage.appendChild(guideLayer);
const guideLabel = guideLayer.querySelector('#guide-label') as HTMLDivElement | null;
function setGuidesVisible(on: boolean): void {
  guideLayer.style.display = on ? 'block' : 'none';
  if (on) updateGuideLabel(lastPoseName);
}
function updateGuideLabel(pose: string): void {
  if (guideLabel !== null) guideLabel.textContent = `姿态 ${pose} · 1.5s 轮播`;
}
bridge.onBenchGuides?.((payload) => { setGuidesVisible(payload.on); });
bridge.onBenchCarousel?.((payload) => {
  if (!payload.on) {
    setGuidesVisible(false);
    lastPoseName = 'idle';
    clearGlyphs();
    return;
  }
  setGuidesVisible(true);
  if (payload.pose !== undefined) {
    lastPoseName = payload.pose;
    updateGuideLabel(payload.pose);
  }
});

// T-M6-48：两只桌宠撞在一起 → Q 弹互撞 + 吐槽（主进程按真实窗口几何触发）
bridge.onPetBump?.((payload) => {
  if (shouldBlockWhileAsleep(interaction, 'ambient')) return;
  // V2-P2-11C：先问动作剧本通道有没有匹配「碰撞」的真实事件剧本；
  // 清单没有 scripts 时直接走原路径 → 既有角色行为逐位不变。
  if ((renderer.manifest?.scripts.length ?? 0) > 0) {
    void triggerScript('pet_bump').then((handled) => {
      if (!handled) void renderer.play('clumsy_panic').catch(() => undefined);
    });
  } else {
    void renderer.play('clumsy_panic').catch(() => undefined);
  }
  stage.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }],
    { duration: 260, iterations: 2 },
  );
  widgets?.show('reaction', `哎呀，撞到${payload.partnerName}了，你走路不看路呀！`, {
    ttlMs: 6_000,
    mood: moodForTrigger('bump'),
  });
  lastEventAt = Date.now();
});
// T-M6-49：本机驱动口 say（保留原右下角经典半透蓝泡） / wake / 工作跟随戴皇冠
bridge.onPetSay?.((payload) => {
  wakeUp();
  widgets?.show('legacy', payload.text, { ttlMs: 8_000 });
  void renderer.play('happy_maid').catch(() => undefined);
  lastEventAt = Date.now();
});
bridge.onPetWake?.(() => { wakeUp(); });
const crownLayer = document.createElement('div');
crownLayer.id = 'crown-layer';
crownLayer.style.cssText = 'position:absolute;left:50%;top:-6px;transform:translateX(-50%);z-index:7;pointer-events:none;display:none';
crownLayer.innerHTML = '<svg viewBox="0 0 32 22" width="34" height="24" aria-label="大活皇冠"><path d="M2 19 3.5 6l7 5L16 3l5.5 8 7-5L30 19Z" fill="#ffd166" stroke="#c99a1e" stroke-width="1.2" stroke-linejoin="round"/><rect x="4" y="19" width="24" height="2.4" rx="1.2" fill="#e0a92a"/></svg>';
stage.appendChild(crownLayer);
bridge.onPetCrown?.((payload) => {
  crownLayer.style.display = payload.on ? 'block' : 'none';
  if (payload.on) {
    widgets?.show('notice', '大活干完啦，戴上小皇冠！', { ttlMs: 8_000 });
  }
});

// ── T-M6-64：工作跟随悬浮任务卡（≥2 张或存在 asking 才显示；零 emoji，内联 SVG） ──
const workCardsLayer = document.createElement('div');
workCardsLayer.id = 'work-cards-layer';
workCardsLayer.style.cssText = 'position:absolute;right:4px;top:8px;display:none;flex-direction:column;gap:4px;z-index:8;pointer-events:none;max-width:150px';
stage.appendChild(workCardsLayer);
const workCardKeyframes = document.createElement('style');
workCardKeyframes.textContent = [
  '@keyframes whaleWorkSpin{to{transform:rotate(360deg)}}',
  '@keyframes whaleWorkPulse{0%,100%{opacity:.45}50%{opacity:1}}',
].join('');
document.head.appendChild(workCardKeyframes);
const WORK_CARD_ICONS: Record<'running' | 'asking' | 'done' | 'error', string> = {
  running: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="#8cc8ff" stroke-width="1.6" style="animation:whaleWorkSpin 1.1s linear infinite"><path d="M8 1.8a6.2 6.2 0 1 0 6.2 6.2"/></svg>',
  asking: '<svg viewBox="0 0 16 16" width="11" height="11" style="animation:whaleWorkPulse 1.2s ease-in-out infinite"><circle cx="8" cy="8" r="4" fill="#ffb454"/></svg>',
  done: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="#30d158" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5 6.2 12 13 4.5"/></svg>',
  error: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="#ff6b6b" stroke-width="2" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
};
function renderWorkCards(cards: Array<{ sessionId: string; title: string; state: 'running' | 'asking' | 'done' | 'error' }>): void {
  const visible = cards.length >= 2 || cards.some((card) => card.state === 'asking');
  workCardsLayer.style.display = visible ? 'flex' : 'none';
  workCardsLayer.replaceChildren();
  const nextCount = visible ? Math.min(4, cards.length) : 0;
  if (nextCount !== bubbleWorkCardCount) {
    bubbleWorkCardCount = nextCount;
    syncBubbleContext();
  }
  if (!visible) return;
  for (const card of cards.slice(0, 4)) {
    const row = document.createElement('div');
    const color = card.state === 'done' ? 'rgba(48,209,88,.55)' : card.state === 'error' ? 'rgba(255,107,107,.6)' : card.state === 'asking' ? 'rgba(255,180,84,.6)' : 'rgba(10,132,255,.5)';
    row.style.cssText = `display:flex;align-items:center;gap:5px;padding:4px 6px;border-radius:8px;background:rgba(12,20,32,.82);border:1px solid ${color};color:#dfe9f6;font:10px/1.3 "PingFang SC",system-ui,sans-serif;`;
    row.innerHTML = WORK_CARD_ICONS[card.state];
    const label = document.createElement('span');
    label.textContent = card.title.trim() === '' ? '未命名任务' : card.title.slice(0, 26);
    label.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:118px';
    row.appendChild(label);
    workCardsLayer.appendChild(row);
  }
}
/** 工作结束秋后算账：按记仇值播生气姿态 + 说对应台词（没有台词就只演动作）。 */
function settleAfterWork(): void {
  const grudge = settleWorkGrudge(interaction);
  if (grudge === null) return;
  const pose = grudge === 'workRedhot' ? 'redhot' : grudge === 'workPuffed' ? 'puffed' : 'annoyed';
  if (renderer instanceof PoseSkinRenderer && renderer.availablePoses().includes(pose)) {
    void renderer.playPose(pose).catch(() => undefined);
  } else {
    void renderer.play(DIZZY_ACTIONS[interaction.level]).catch(() => undefined);
  }
  const line = poseConfig?.lines?.[grudge]?.[0];
  if (line !== undefined) {
    widgets?.show('reaction', line, { ttlMs: 8_000, mood: moodForTrigger('grudge') });
  }
  lastEventAt = Date.now();
}
bridge.onWorkCards?.((payload) => {
  const cards = Array.isArray(payload.cards) ? payload.cards.slice(0, 4) : [];
  workCardCount = cards.length;
  workAsking = cards.some((card) => card.state === 'asking');
  workBusy = cards.some((card) => card.state === 'running' || card.state === 'asking');
  renderWorkCards(cards);
  if (workBusy) {
    if (patrolState.status === 'walking') {
      patrolState = { status: 'idle', nextAt: Date.now() + 30_000, endsAt: 0, direction: patrolState.direction };
      stopPatrolClip();
    }
  } else if (wasWorkBusy) {
    settleAfterWork();
  }
  wasWorkBusy = workBusy;
  lastEventAt = Date.now();
});

// ---- autodrive 事件驱动（T-M5-02 宿主层）：回执 → 动作映射（人格化） ----
type AutodriveEventLite = {
  type: 'state' | 'decision' | 'receipt' | 'watchdog' | 'cycle-end' | 'user' | 'objective' | 'human-control';
  tool?: string; status?: string; summary?: string; intent?: string; clock?: string;
  /** T-M6-57 目标生命周期（本窗只消费回执文案，不单独绘制） */
  objective?: string | null; reason?: 'set' | 'replaced' | 'cancel' | 'done' | 'switch' | 'in-game' | 'resume';
  /** T-M6-73 临时接管（本窗不绘制，仅接收以保持类型收敛） */
  active?: boolean;
  /** T-M6-27 会话归属：联机端点事件（agentId）与旧 generation 事件不驱动主桌宠 */
  agentId?: string; generation?: number;
};
if (window.directorBridge?.onAutodriveEvent) {
  let latestGeneration = -1;
  window.directorBridge.onAutodriveEvent((event: AutodriveEventLite) => {
    // T-M6-38：只消费本窗 agent 的事件；无 agentId 的旧单机事件只归 default，
    // 避免单机自驾回执把其他联机桌宠也带着播动作/气泡。
    if (!isEventForThisPet(event.agentId)) return;
    if (eventsPaused) return;
    // T-M6-53：出错/打断后 3 分钟内再次对话 → 播放自定义 correctedPose（一次性）
    if (event.type === 'receipt' && (event.status === 'FAILED' || event.status === 'UNCERTAIN')) lastFailureAt = Date.now();
    if (event.type === 'receipt' && event.tool === 'chat_reply' && lastFailureAt > 0 && Date.now() - lastFailureAt < 180_000) {
      if (poseConfig?.correctedPose !== undefined && renderer instanceof PoseSkinRenderer) {
        void renderer.playPose(poseConfig.correctedPose).catch(() => undefined);
      }
      lastFailureAt = 0;
    }
    // 长思考：decision 后超过 longThink.after 秒仍未完成 → 切 deepthink 姿态
    if (longThinkTimer !== null) { clearTimeout(longThinkTimer); longThinkTimer = null; }
    if (event.type === 'decision' && poseConfig?.longThink !== undefined && renderer instanceof PoseSkinRenderer) {
      const { after, pose } = poseConfig.longThink;
      longThinkTimer = setTimeout(() => {
        longThinkTimer = null;
        if (renderer instanceof PoseSkinRenderer) void renderer.playPose(pose).catch(() => undefined);
      }, Math.max(1, after) * 1_000);
    }
    if (event.type === 'decision' || event.type === 'receipt' || event.type === 'state') {
      autodriveBusyUntil = Date.now() + 45_000;
    } else if (event.type === 'cycle-end') {
      autodriveBusyUntil = 0;
    }
    if (shouldBlockWhileAsleep(interaction, event.type === 'receipt' ? 'work' : 'thought')) return;
    lastActivityAt = Date.now();
    if (dockedEdge !== null && event.type !== 'state' && event.type !== 'cycle-end') {
      const edge = dockedEdge;
      dockedEdge = null;
      void bridge.dockWindow?.(dockedAgentId, null);
      if (edge !== null && !gameDockActive) scheduleDockBack(edge);
    }
    // 旧会话的迟到事件（切游戏/重启后）不得再驱动动画与内心戏
    if (typeof event.generation === 'number') {
      if (event.generation < latestGeneration) return;
      latestGeneration = event.generation;
    }
    lastEventAt = Date.now();
    // 多语义气泡：decision 意图 → thought；chat_reply → dialog；chat_order → legacy；反射吐槽 → reaction；游戏时钟 → status
    if (event.type === 'decision' && typeof event.intent === 'string' && event.intent.length > 0) {
      widgets?.show('thought', event.intent, { mood: moodForTrigger('decision') });
    }
    if (event.type === 'receipt' && (event.tool === 'chat_reply' || event.tool === 'chat_order') && event.summary) {
      const voiceBridge = (window as unknown as { directorBridge?: { voiceConfigGet?: () => Promise<{ enabled: boolean }> } }).directorBridge;
      void voiceBridge?.voiceConfigGet?.().then((config) => { bubbleVoiceEnabled = config.enabled; }).catch(() => undefined);
      const effect = showBubble(bubbleState, event.summary, Date.now(), bubbleVoiceEnabled);
      bubbleState = effect.state;
      const bubbleKind: BubbleKind = event.tool === 'chat_order' ? 'legacy' : 'dialog';
      widgets?.show(bubbleKind, event.summary, { voiceManaged: true });
      widgets?.setDialogMuted(effect.muted);
    } else if (event.type === 'receipt' && typeof event.tool === 'string' && event.tool.startsWith('reflex_') && event.summary) {
      widgets?.show('reaction', event.summary, { ttlMs: 7_000, mood: moodForTrigger('reflex') });
    }
    if (event.type === 'receipt' && event.status && event.tool !== 'autodrive') {
      const kind = classifyAutodriveReceipt(event.status, event.tool ?? '', event.summary ?? '');
      const action = GAME_EVENT_ACTION_MAP[kind];
      if (action) safePlayAction(action);
    }
    if (event.type === 'decision') safePlayAction('game_focus');
    if (event.type === 'state' && typeof event.clock === 'string') {
      widgets?.show('status', `星露谷 ${event.clock}`);
    }
  });
}

const stageVoiceStyle = document.createElement('style');
stageVoiceStyle.textContent = [
  '#stage{transition:transform 75ms ease-out;}',
  'html[data-voice-speaking="true"]:not([data-power-saver="true"]) #stage{transform:translateY(calc(var(--pet-lip-amplitude, 0) * -4px));}',
  'html[data-power-saver="true"] #stage{transition:none !important;transform:none !important;}',
].join('');
document.head.appendChild(stageVoiceStyle);

// ── T-M6-38：多桌宠发言态 / 定向动作 / 定向气泡 ──
// 同一时刻最多一只 speaking；非发言桌宠切倾听微动作，idle 后回无事态。
let listeningToTeammate = false;
bridge.onCoopSpeaker?.((event) => {
  speakerDucking = event.state === 'speaking';
  if (renderer instanceof SpritesheetRenderer) renderer.setSpeakerActive(speakerDucking);
  if (event.state === 'speaking') {
    if (event.activeAgentId === petContext.agentId) {
      bubbleState = speechStarted(bubbleState).state;
      document.documentElement.dataset.voiceSpeaking = interaction.asleep ? 'false' : 'true';
      widgets?.setDialogSpeaking(!interaction.asleep);
      listeningToTeammate = false;
      lastEventAt = Date.now();
      // 现有角色动作库没有独立 talk 槽位：用「认真状态」承载开口播报，避免假装有口型资产
      void renderer.play('game_focus').catch(() => undefined);
    } else if (event.activeAgentId !== null) {
      document.documentElement.dataset.voiceSpeaking = 'false';
      widgets?.setDialogSpeaking(false);
      listeningToTeammate = true;
      void renderer.play('thinking_tail_wag').catch(() => undefined);
    }
  } else {
    document.documentElement.dataset.voiceSpeaking = 'false';
    widgets?.setDialogSpeaking(false);
    const effect = speakerIdle(bubbleState);
    bubbleState = effect.state;
    if (effect.hide) widgets?.hideDialog();
    if (listeningToTeammate) {
      listeningToTeammate = false;
      void renderer.play('idle').catch(() => undefined);
    }
  }
});
bridge.onSpeechResult?.((event) => {
  if (!isEventForThisPet(event.agentId)) return;
  if (event.text !== undefined && bubbleState.text !== '' && event.text !== bubbleState.text) {
    return;
  }
  document.documentElement.dataset.voiceSpeaking = 'false';
  widgets?.setDialogSpeaking(false);
  const effect = speechResult(bubbleState, event.status);
  bubbleState = effect.state;
  if (effect.hide) {
    if (event.status === 'cancelled') widgets?.hide('dialog');
    else widgets?.hideDialog();
  }
  widgets?.setDialogMuted(effect.muted);
  document.documentElement.dataset.viseme = 'closed';
  document.documentElement.style.setProperty('--pet-lip-amplitude', '0');
});
bridge.onLipSync?.((event) => {
  if (!isEventForThisPet(event.agentId)) return;
  document.documentElement.dataset.viseme = event.frame.viseme;
  document.documentElement.style.setProperty('--pet-lip-amplitude', String(event.frame.amplitude));
  const active = event.frame.viseme !== 'closed' && event.frame.amplitude > 0.02 && !interaction.asleep;
  document.documentElement.dataset.voiceSpeaking = active ? 'true' : 'false';
  widgets?.setDialogSpeaking(active);
});
bridge.onPetAction?.((event) => {
  if (!isEventForThisPet(event.agentId)) return;
  lastEventAt = Date.now();
  void renderer.play(event.action as PetActionState).catch(() => undefined);
});
bridge.onPetBubble?.((event) => {
  if (!isEventForThisPet(event.agentId)) return;
  lastEventAt = Date.now();
  widgets?.show(
    event.kind ?? 'dialog',
    event.text,
    {
      ...(event.ttlMs !== undefined ? { ttlMs: event.ttlMs } : {}),
      ...(event.mood !== undefined ? { mood: event.mood } : {}),
    },
  );
});
bridge.onPetState?.((event) => {
  if (!isEventForThisPet(event.agentId)) return;
  lastEventAt = Date.now();
  if (typeof event.state === 'string') widgets?.show('status', event.state);
});

// ---- alpha 穿透探针 ----
const probeCanvas = document.createElement('canvas');
probeCanvas.width = 1;
probeCanvas.height = 1;
const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
let stageOffset = { x: 0, y: 0 };
/** T-M6-20 缩放倍率：舞台/窗口按此倍率同步放大，探针采样需把窗口坐标换算回视频原始坐标 */
let petScale = 1;
const BASE_STAGE = { width: 400, height: 260 };
const originalApplyLayout = host.applyLayout.bind(host);
host.applyLayout = (layout) => {
  stageOffset = { x: layout.offsetX, y: layout.offsetY };
  originalApplyLayout(layout);
  applyStageScale();
};

/** 直接放大 CSS 尺寸（不用 transform，避免与 Q 弹的 scale 属性互相干扰）；脚线 offset 同比例 */
function applyStageScale(): void {
  stage.style.width = `${BASE_STAGE.width * petScale}px`;
  stage.style.height = `${BASE_STAGE.height * petScale}px`;
  stage.style.left = `${stageOffset.x * petScale}px`;
  stage.style.top = `${stageOffset.y * petScale}px`;
  for (const video of stage.querySelectorAll('video')) {
    video.style.width = `${BASE_STAGE.width * petScale}px`;
    video.style.height = `${BASE_STAGE.height * petScale}px`;
  }
  for (const canvas of stage.querySelectorAll('canvas')) {
    canvas.style.width = `${BASE_STAGE.width * petScale}px`;
    canvas.style.height = `${BASE_STAGE.height * petScale}px`;
  }
  // T-M6-51：CrossPet pose-skin 用 <img> 渲染，必须与 video/canvas 同步缩放
  for (const img of stage.querySelectorAll('img')) {
    img.style.width = `${BASE_STAGE.width * petScale}px`;
    img.style.height = `${BASE_STAGE.height * petScale}px`;
  }
  applyBubbleFontScale();
  widgets?.setStageBox({ width: BASE_STAGE.width * petScale, height: BASE_STAGE.height * petScale });
  syncBubbleContext();
}

/** T-M6-63：气泡字号 = 独立倍率优先，否则跟随人物 scale（CSS 变量由气泡样式消费）。 */
function applyBubbleFontScale(): void {
  const scale = Math.min(1.6, Math.max(0.7, bubbleFontScalePref ?? petScale));
  document.documentElement.style.setProperty('--pet-bubble-font-scale', String(scale));
  bubbleFontScale = scale;
  syncBubbleContext();
}

/** 在指定标签中选择当前可见透明度最高的元素（避开 opacity=0 的待命画面）。 */
function activeMediaOf<T extends HTMLElement>(selector: string): T | null {
  let best: T | null = null;
  let bestOpacity = 0.05;
  for (const el of stage.querySelectorAll<T>(selector)) {
    const opacity = Number(getComputedStyle(el).opacity);
    if (opacity > bestOpacity) {
      best = el;
      bestOpacity = opacity;
    }
  }
  return best;
}

/** 当前可见的姿势图（交叉淡入期间取透明度最高的那张）。 */
function activePoseImage(): HTMLImageElement | null {
  const best = activeMediaOf<HTMLImageElement>('img');
  return best !== null && best.naturalWidth > 0 ? best : null;
}

/**
 * <img> + object-fit: contain 的 alpha 采样：先把舞台坐标换算到图片实际绘制矩形，
 * 再映射到 natural 像素并只画 1×1 到探针画布。
 */
function samplePoseImageAlpha(img: HTMLImageElement, vx: number, vy: number): number {
  const point = poseSamplePoint(BASE_STAGE.width, BASE_STAGE.height, img.naturalWidth, img.naturalHeight, vx, vy);
  if (point === null) return 0;
  try {
    probeCtx?.clearRect(0, 0, 1, 1);
    probeCtx?.drawImage(img, point.sx, point.sy, 1, 1, 0, 0, 1, 1);
    return probeCtx?.getImageData(0, 0, 1, 1).data[3] ?? 0;
  } catch {
    return 0;
  }
}

/** 同步采样舞台局部坐标 (vx, vy) 处的像素 alpha；越界或读图失败统一返回 0（透明不可拖）。 */
/**
 * V2-P3-10C：LivLiveRenderer 注入面（RT2D-G §4）——真实 `@livliv-dev/player` Player 在本文件构造
 * （渲染器包无 DOM lib），画布由宿主创建并挂进 #stage。
 *
 * V2-P3-10D：**每实例画布句柄**——mountCanvas 每次返回独立句柄，旧画布在新 renderReady 前不拆
 * （livliv→livliv 切换窗口期新旧两块共存：新画布 opacity:0 隐藏，旧模型继续可见且可被 alpha
 * 探针采样——activeMediaOf 按 opacity 择优，天然选到旧画布）。
 *
 * 诚实边界：SDK 画布**自带 LivLiv 角标且不可关闭**（API.md "The mark"，Apache-2.0 使用 SDK 的合规义务）；
 * `preserveDrawingBuffer` 由 SDK 内部开启 → alpha 探针可经 drawImage 回读 WebGL 像素。
 */
const livlivMeshHost: MeshRendererHost = {
  mountCanvas(size) {
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.style.position = 'absolute';
    canvas.style.left = '0';
    canvas.style.top = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.opacity = '0'; // renderReady 前隐藏（句柄 setVisible(true) 上屏）
    canvas.dataset.livlivCanvas = '1';
    stage.appendChild(canvas);
    return {
      canvas,
      setVisible(visible: boolean) {
        canvas.style.opacity = visible ? '1' : '0';
      },
      detach() {
        canvas.remove();
      },
    };
  },
  applyLayout(layout) {
    // 画布 CSS 已铺满舞台；宽度/高度跟随舞台盒（SDK 逐帧读 canvas 尺寸）。
    // 切换窗口期舞台上可能有新旧两块画布 → 全部同步尺寸（同一舞台盒，无害）
    for (const canvas of stage.querySelectorAll<HTMLCanvasElement>('canvas[data-livliv-canvas]')) {
      canvas.width = Math.round(layout.width);
      canvas.height = Math.round(layout.height);
    }
  },
  applySquash(pose) {
    // 与 webm/sprite 同一落点：#stage 变换（canvas 是 stage 子元素，随舞台缩放）
    stage.style.transformOrigin = '50% 100%';
    stage.style.transform = `scale(${pose.scaleX}, ${pose.scaleY})`;
  },
  setDevBadge(text) {
    badgeEl.textContent = text;
    badgeEl.style.display = text === null ? 'none' : 'block';
  },
};
const livlivPlayerFactory: LivlivPlayerFactory = (canvas, options) => {
  if (!(LivlivPlayer.isSupported())) throw new Error('WebGL2 不可用（LivLiv Player.isSupported()=false）');
  const player = new LivlivPlayer(canvas as HTMLCanvasElement, {
    idle: true,
    followPointer: options.followPointer ? 'page' : false,
    autoplay: true,
    renderWhenHidden: false,
  });
  // 结构化边界：SDK Params 含方法，注入面只需要可写数值键（12A 注入模式同款，接缝处一次性收窄）
  const playerLike = player as unknown as LivlivPlayerLike & { params: Record<string, number> };
  return { player: playerLike, parameterRanges: LivlivParamRanges as unknown as Record<string, [number, number]> };
};

function sampleAlphaAtStage(vx: number, vy: number): number {
  if (vx < 0 || vy < 0 || vx >= BASE_STAGE.width || vy >= BASE_STAGE.height) return 0;
  const video = activeMediaOf<HTMLVideoElement>('video');
  if (video !== null && video.readyState >= 2) {
    try {
      probeCtx?.clearRect(0, 0, 1, 1);
      ctxDraw(video, vx * video.videoWidth / BASE_STAGE.width, vy * video.videoHeight / BASE_STAGE.height);
      return probeCtx?.getImageData(0, 0, 1, 1).data[3] ?? 0;
    } catch {
      return 0;
    }
  }
  const sprite = activeMediaOf<HTMLCanvasElement>('canvas');
  if (sprite !== null) {
    const px = Math.round(vx * sprite.width / BASE_STAGE.width);
    const py = Math.round(vy * sprite.height / BASE_STAGE.height);
    if (px < 0 || py < 0 || px >= sprite.width || py >= sprite.height) return 0;
    const ctx = sprite.getContext('2d');
    if (ctx !== null) {
      try {
        return ctx.getImageData(px, py, 1, 1).data[3] ?? 0;
      } catch {
        return 0;
      }
    }
    // V2-P3-10C：WebGL 画布（livliv）没有 2d context → 经离屏探针 drawImage 回读
    //   （SDK preserveDrawingBuffer:true 使 drawImage 可靠；首帧前 alpha=0 属正常穿透）
    try {
      probeCtx?.clearRect(0, 0, 1, 1);
      probeCtx?.drawImage(sprite, px, py, 1, 1, 0, 0, 1, 1);
      return probeCtx?.getImageData(0, 0, 1, 1).data[3] ?? 0;
    } catch {
      return 0;
    }
  }
  const pose = activePoseImage();
  if (pose !== null) return samplePoseImageAlpha(pose, vx, vy);
  return 0;
}

async function sampleAlpha(): Promise<number> {
  const point = await bridge.mousePoint();
  const winPos = await bridge.winPosition();
  if (!winPos) return 0;
  const vx = (point.x - winPos[0]) / petScale - stageOffset.x;
  const vy = (point.y - winPos[1]) / petScale - stageOffset.y;
  return sampleAlphaAtStage(vx, vy);
}

function ctxDraw(video: HTMLVideoElement, sx: number, sy: number): void {
  probeCtx?.drawImage(video, sx, sy, 1, 1, 0, 0, 1, 1);
}

const probe = createAlphaProbe({
  sample: sampleAlpha,
  apply: (state) => void bridge.setPassthrough(state),
  intervalMs: 50,
});
probe.start();

// ---- T-M6-43 交互、防打扰与省电 ----
let altPeeking = false;
let powerSaverEnabled = true;
const setPeek = (active: boolean): void => {
  if (altPeeking === active) return;
  altPeeking = active;
  if (active) probe.stop(); else probe.start();
  void bridge.setPeek?.(active);
};
/** 当前角色全部动作片段（动作槽 + 氛围池），用于按关键词找素材。 */
function allSpriteClips(): AmbientManifestClip[] {
  const manifest = renderer.manifest;
  if (manifest === null) return [];
  return [...manifest.actions.flatMap((action) => action.clips), ...manifest.ambientPool] as AmbientManifestClip[];
}

function findSpecialClip(pattern: RegExp): AmbientManifestClip | null {
  if (!(renderer instanceof SpritesheetRenderer)) return null;
  return allSpriteClips().find((clip) => pattern.test(clip.clipId)) ?? null;
}

/** 睡眠/惊醒过渡：循环播一次过渡动作，最多 durationMs 后执行 after（不进入 ambient 计时）。 */
function playSleepTransition(clip: AmbientManifestClip, durationMs: number, after: () => void): void {
  if (sleepTransitionTimer !== null) clearTimeout(sleepTransitionTimer);
  playAmbientClip(clip, true);
  sleepTransitionTimer = setTimeout(() => {
    sleepTransitionTimer = null;
    after();
  }, durationMs);
}

const wakeUp = (): void => {
  if (!interaction.asleep) return;
  setAsleep(interaction, false);
  bridge.sleepState?.(dockedAgentId, false);
  // V2-P2-11E：移植 dsh-pet 睡眠状态机的「入睡被打断不播起来」语义——
  // 当前还停在入睡过渡（ENTER 段没播完）就取消这次入睡，不播「起来」段。
  const current = scriptPlayer.currentScript();
  if (current?.kind === 'ENTER') {
    // V2-P2-11E：入睡被打断 → 当前剧片段（ENTER 段）作废。
    // 必须清掉剧本上下文：否则陈旧的 ENTER 剧本会在下一次「任意片段播完」时
    // 误推进到 LOOP 段，把**清醒**的桌宠拉进睡眠循环。
    activeScriptId = null;
    void renderer.play('idle').catch(() => undefined);
    lastEventAt = Date.now();
    return;
  }
  // 清单有睡眠三段剧本 → 走剧本通道（end 段播完 → 真实 ended → 自动回 idle）
  void triggerScript('sleep_exit').then((handled) => {
    if (handled) {
      lastEventAt = Date.now();
      return;
    }
    // 清单没有睡眠剧本 → 旧路径
    const startled = findSpecialClip(/打瞌睡被惊醒/);
    if (startled !== null) {
      playSleepTransition(startled, 2_000, () => { void renderer.play('idle').catch(() => undefined); });
    } else {
      void renderer.play('idle').catch(() => undefined);
    }
    lastEventAt = Date.now();
  });
};
const toggleSleep = (): void => {
  if (interaction.asleep) { wakeUp(); return; }
  setAsleep(interaction, true);
  bridge.sleepState?.(dockedAgentId, true);
  headPat(interaction);
  // V2-P2-11E：清单有睡眠三段剧本 → 走剧本通道
  // （start 段一次性播完 → 真实 ended → 自动接 loop 段）
  void triggerScript('sleep_enter').then((handled) => {
    if (handled) return;
    // 清单没有睡眠剧本 → 旧路径（过渡片段 → sleep_mute 槽位）
    const transition = findSpecialClip(/原地小憩沉眠|哈欠连天/);
    if (transition !== null) {
      playSleepTransition(transition, 2_500, () => { void renderer.play('sleep_mute').catch(() => undefined); });
    } else {
      void renderer.play('sleep_mute').catch(() => undefined);
    }
  });
};
/** 右键「戳一下」：自定义角色优先用自己的 pokePose，缺图才回退内置 rage_spray。 */
const playPokePose = (): void => {
  const custom = poseConfig?.pokePose;
  if (custom !== undefined && custom !== '' && renderer instanceof PoseSkinRenderer && renderer.availablePoses().includes(custom)) {
    void renderer.playPose(custom).catch(() => { void renderer.play('rage_spray').catch(() => undefined); });
    return;
  }
  void renderer.play('rage_spray').catch(() => undefined);
};
const showPokeLine = (): void => {
  void bridge.pokeLine?.(dockedAgentId).then((result) => {
    if (result.ok && result.line !== undefined) {
      widgets?.show('reaction', result.line, { ttlMs: 10_000, mood: moodForTrigger('poke') });
    }
  }).catch(() => undefined);
};
/** 部位点击：头=摸头/两段哄好；脸=戳脸；身体=挠痒。 */
const patHeadOnce = (): void => {
  wakeUp();
  const pat = headPat(interaction);
  lastDizzyVisual = pat.level;
  void bridge.friendRecord?.(currentCharacterId, 'pat').catch(() => undefined);
  // 串门彩蛋：CrossPet egg-* 与 userData 里 egg:true 的自定义角色被点中都逃跑（关窗）
  if (poseConfig?.egg === true || currentCharacterId.startsWith('crosspet-egg-')) {
    widgets?.show('reaction', '被抓住了！下次再来串门～', {
      ttlMs: 4_000,
      mood: moodForTrigger('egg'),
    });
    setTimeout(() => { void bridge.petFlee?.(dockedAgentId).catch(() => undefined); }, 900);
    return;
  }
  lastActivityAt = Date.now();
  if (pat.stage !== 'normal') {
    if (renderer instanceof PoseSkinRenderer && renderer.availablePoses().includes(pat.stage)) {
      void renderer.playPose(pat.stage).catch(() => undefined);
    }
    const line = poseConfig?.lines?.[pat.stage]?.[0];
    if (line !== undefined) {
      widgets?.show('hint', line, { ttlMs: 8_000, mood: moodForTrigger('coax') });
    }
    return;
  }
  void renderer.play('happy_maid').catch(() => undefined);
};
const pokeFaceOnce = (): void => {
  wakeUp();
  void bridge.friendRecord?.(currentCharacterId, 'poke').catch(() => undefined);
  playPokePose();
  showPokeLine();
  lastActivityAt = Date.now();
};
const tickleBodyOnce = (): void => {
  wakeUp();
  void bridge.friendRecord?.(currentCharacterId, 'poke').catch(() => undefined);
  if (renderer instanceof SpritesheetRenderer) {
    const tickle = findSpecialClip(/点击回应-挠痒咯咯笑/);
    if (tickle !== null) {
      playAmbientClip(tickle, false);
      lastActivityAt = Date.now();
      return;
    }
  }
  void renderer.play('happy_maid').catch(() => undefined);
  lastActivityAt = Date.now();
};
/** 当前可见精灵的屏幕矩形（交叉淡入期间取透明度最高者）。 */
function activeVisualRect(): { top: number; bottom: number } | null {
  let best: HTMLElement | null = null;
  let bestOpacity = 0.05;
  for (const el of stage.querySelectorAll<HTMLElement>('video, canvas, img')) {
    const opacity = Number(getComputedStyle(el).opacity);
    if (opacity > bestOpacity) {
      best = el;
      bestOpacity = opacity;
    }
  }
  if (best === null) return null;
  const rect = best.getBoundingClientRect();
  return { top: rect.top, bottom: rect.bottom };
}
window.addEventListener('keydown', (event) => {
  if ((event.key === 's' || event.key === 'S') && !(event.target instanceof HTMLInputElement)) {
    if (!event.repeat) toggleSleep();
  }
});
stage.addEventListener('mouseenter', () => {
  pointerOnStage = true;
  lastActivityAt = Date.now();
  if (dockBackTimer !== null) {
    clearTimeout(dockBackTimer);
    dockBackTimer = null;
  }
  if (dockedEdge !== null) {
    const edge = dockHomeEdge;
    dockedEdge = null;
    void bridge.dockWindow?.(dockedAgentId, null);
    if (edge !== null && !gameDockActive) scheduleDockBack(edge);
  }
});
stage.addEventListener('mouseleave', () => { pointerOnStage = false; setPeek(false); });
let pendingClickY = 0;
stage.addEventListener('click', (event) => {
  if (dragMoved) return;
  // 彩蛋剧场：抓包分支（不再走摸头逃跑）
  if (eggTheaterActive) {
    void bridge.eggCatch?.().catch(() => undefined);
    return;
  }
  if (interaction.asleep) { wakeUp(); return; }
  pendingClickY = event.clientY;
  if (clickTimer !== null) clearTimeout(clickTimer);
  clickTimer = setTimeout(() => {
    clickTimer = null;
    const rect = activeVisualRect();
    const zone = rect === null ? 'body' : resolveHitZone(pendingClickY, rect.top, rect.bottom);
    if (zone === 'head') patHeadOnce();
    else if (zone === 'face') pokeFaceOnce();
    else tickleBodyOnce();
  }, 240);
});
stage.addEventListener('dblclick', (event) => {
  if (clickTimer !== null) { clearTimeout(clickTimer); clickTimer = null; }
  cancelAnimationFrame(slingshotRaf);
  void (async () => {
    const screen = await bridge.screenBounds();
    const position = await bridge.winPosition();
    if (position === null) return;
    const wb = screen.windowBounds ?? screen;
    const start = { x: position[0], y: position[1] };
    const sim = createSlingshot({
      start,
      bounds: { minX: wb.minX, minY: wb.minY, maxX: wb.maxX, maxY: wb.maxY },
      direction: event.clientX < window.innerWidth / 2 ? -1 : 1,
      amplitudePx: 96,
    });
    const started = performance.now();
    const step = (now: number): void => {
      const pos = sim.step(16);
      void bridge.dragTo(pos.x, pos.y);
      host.applySquash(renderer.squashPoseAt(now - started, 1.2));
      if (!sim.done()) slingshotRaf = requestAnimationFrame(step);
      else {
        void bridge.dragTo(start.x, start.y);
        host.applySquash({ scaleX: 1, scaleY: 1 });
        lastActivityAt = Date.now();
      }
    };
    slingshotRaf = requestAnimationFrame(step);
  })();
});
setInterval(() => {
  const bubbleEffect = bubbleTick(bubbleState, Date.now());
  bubbleState = bubbleEffect.state;
  if (bubbleEffect.hide) widgets?.hideDialog();
  // 画面自愈：若清单已装载但舞台上无任何不透明可见媒体元素且无切换在途，立即恢复 idle 避免突然消失
  if (renderer.manifest !== null && !playInFlight && activeMediaOf<HTMLElement>('video, canvas, img') === null) {
    safePlayAction(renderer.currentAction() ?? 'idle');
  }
  const idle = Date.now() - lastActivityAt;
  const next = shouldEnterPowerSaver(lastActivityAt, Date.now(), powerSaverEnabled, 30_000);
  if (next !== powerSaver) {
    powerSaver = next;
    document.documentElement.dataset.powerSaver = String(next);
    // 省电模式立即关掉飘字粒子（不再为装饰性动画唤醒 GPU）
    if (next && glyphActive) clearGlyphs();
    // V2-P3-10D：livliv 暂停恢复（ParametricRenderer——idle 停 + 命令闸；webm/sprite 走各自 FPS/可见性机制）
    if (renderer instanceof LivLiveRenderer) {
      if (next) renderer.pause();
      else renderer.resume();
    }
  }
  if (interaction.asleep && idle > 90_000 && Math.random() < 0.05) {
    widgets?.show('thought', '唔……梦里也有好多米饭……', {
      ttlMs: 6_000,
      mood: moodForTrigger('sleep'),
    });
  }
}, 5_000);
const applyGlobalPrefs = (p: PetDesktopPrefs): void => {
  powerSaverEnabled = p.powerSaverEnabled;
  sfxVolume = p.sfxVolume;
  bubbleFontScalePref = p.bubbleFontScale ?? null;
  bubbleFontIdPref = p.bubbleFontId ?? 'shangshou-gummy';
  currentWindowLayer = p.windowLayer;
  patrolEnabled = p.patrolEnabled;
  applyBubbleFontScale();
  widgets?.setFont(bubbleFontIdPref);
  if (renderer instanceof SpritesheetRenderer) {
    renderer.setSfxEnabled(p.sfxEnabled);
    renderer.setSfxVolume(p.sfxVolume);
  }
};
void bridge.prefsGet().then(applyGlobalPrefs).catch(() => undefined);
bridge.onGlobalPrefsChanged?.(applyGlobalPrefs);

// E2E 通道：main 中继的 alpha 注入（preload onTestAlpha 已按 PET_STAGE_E2E 门控）
bridge.onTestAlpha?.((alpha) => void probe.force(alpha));

// ---- 拖拽甩抛 ----
let petLocked = false;
let dragging = false;
let dragMoved = false;
let lastPointerX = 0;
let samples: DragSample[] = [];
let throwSim: ReturnType<typeof createThrow> | null = null;
let raf = 0;
/** 抓取锚点：按下瞬间指针相对窗口左上角的真实偏移（真机修复：旧版写死 20×20 近似，
 *  抓哪里都变成「拖窗口左上角」——必须按真实偏移拖拽，桌宠才不会在按下瞬间跳位） */
let grabOffset: { x: number; y: number } | null = null;
/** T-M6-63：拖拽悬空专属动画（素材库有「拖拽/悬空」动作时循环播放，松手落地回 idle）。 */
let dragSuspended = false;
function playDragSuspended(): void {
  if (!(renderer instanceof SpritesheetRenderer)) return;
  const manifest = renderer.manifest;
  if (manifest === null) return;
  const all = [...manifest.actions.flatMap((action) => action.clips), ...manifest.ambientPool];
  const hit = all.find((clip) => clip.category === '拖拽' || /拖拽|悬空/.test(clip.clipId));
  if (hit === undefined) return;
  dragSuspended = true;
  playAmbientClip(hit as AmbientManifestClip, true);
}
function restoreAfterDrag(): void {
  if (!dragSuspended) return;
  dragSuspended = false;
  setTimeout(() => { void renderer.play('idle').catch(() => undefined); }, 120);
}

stage.addEventListener('mousedown', (event) => {
  if (event.button !== 0 || petLocked) return;
  // 二次像素复核：仅桌宠实体像素（alpha > 64）允许拖动，透明区域绝不启动拖拽。
  const alpha = sampleAlphaAtStage(event.clientX / petScale - stageOffset.x, event.clientY / petScale - stageOffset.y);
  if (alpha <= ALPHA_THRESHOLD) return;
  event.preventDefault();
  dragging = true;
  // 手动拖离 = 放弃「干活自动探出」的自动收回记忆（T-M6-64）
  if (dockBackTimer !== null) {
    clearTimeout(dockBackTimer);
    dockBackTimer = null;
  }
  dockedEdge = null;
  dockHomeEdge = null;
  void bridge.clearDock?.(dockedAgentId).catch(() => undefined);
  if (patrolState.status === 'walking') {
    patrolState = { status: 'idle', nextAt: Date.now() + 30_000, endsAt: 0, direction: patrolState.direction };
    stopPatrolClip();
  }
  playDragSuspended();
  void bridge.forceInteractive(true);
  throwSim = null;
  grabOffset = null;
  dragMoved = false;
  lastPointerX = event.screenX;
  lastActivityAt = Date.now();
  samples = [{ t: performance.now(), x: event.screenX, y: event.screenY }];
  // 按下瞬间取窗口原点 → 锚点 = 指针屏幕坐标 − 窗口原点（异步取位，就绪前的 mousemove 先不挪窗）
  void bridge.winPosition().then((pos) => {
    if (!dragging || pos === null) return;
    grabOffset = { x: event.screenX - pos[0], y: event.screenY - pos[1] };
  });
});

window.addEventListener('mousemove', (event) => {
  if (!dragging) return;
  const dx = event.screenX - lastPointerX;
  lastPointerX = event.screenX;
  if (Math.abs(dx) > 3) dragMoved = true;
  // T-M6-64：工作/等回答/多宠同忙时只记仇不打断，结束后秋后算账
  const shakeContext: ShakeContext = workAsking ? 'ask' : workCardCount >= 2 ? 'multi' : workBusy ? 'work' : 'idle';
  const shakeResult = recordShake(interaction, dx, performance.now(), shakeContext);
  if (typeof shakeResult === 'string') {
    const nowMs = Date.now();
    if (nowMs - lastWorkShakeLineAt > 4_000) {
      lastWorkShakeLineAt = nowMs;
      const line = poseConfig?.lines?.[shakeResult]?.[0];
      if (line !== undefined) {
        widgets?.show('reaction', line, { ttlMs: 5_000, mood: moodForTrigger('shake') });
      }
    }
  } else if (shakeResult !== lastDizzyVisual) {
    lastDizzyVisual = shakeResult;
    void renderer.play(DIZZY_ACTIONS[shakeResult]).catch(() => undefined);
  }
  samples.push({ t: performance.now(), x: event.screenX, y: event.screenY });
  if (grabOffset === null) return; // 锚点未就绪：跳过本帧，避免按旧偏移跳位
  void bridge.dragTo(event.screenX - grabOffset.x, event.screenY - grabOffset.y);
});

let dockBackTimer: ReturnType<typeof setTimeout> | null = null;

async function applyDockEdge(position: [number, number]): Promise<void> {
  const bounds = await bridge.screenBounds();
  const wb = bounds.windowBounds ?? bounds;
  const width = window.innerWidth;
  // 游戏贴边开启且处于贴靠状态时，禁止屏幕边缘 55% 半隐，避免游戏在屏右缘时误把桌宠推进屏幕外
  const edge = gameDockActive
    ? null
    : dockEdgeFor({ x: position[0], width }, { x: wb.minX, width: wb.maxX - wb.minX + width });
  if (edge !== dockedEdge) {
    dockedEdge = edge;
    dockHomeEdge = edge;
    if (edge !== null) await bridge.dockWindow?.(dockedAgentId, edge);
  }
  updateEdgeHint(position[0], wb, edge);
}

function scheduleDockBack(edge: 'left' | 'right'): void {
  if (dockBackTimer !== null) clearTimeout(dockBackTimer);
  dockBackTimer = setTimeout(() => {
    dockBackTimer = null;
    if (!pointerOnStage && !gameDockActive && Date.now() - lastActivityAt >= 10_000) {
      dockedEdge = edge;
      void bridge.dockWindow?.(dockedAgentId, edge);
    }
  }, 10_000);
}

window.addEventListener('blur', () => {
  if (!dragging) return;
  dragging = false;
  void bridge.forceInteractive(false);
});

window.addEventListener('mouseup', () => {
  if (!dragging) return;
  dragging = false;
  restoreAfterDrag();
  void bridge.forceInteractive(false);
  void (async () => {
    const velocity = velocityFromSamples(samples);
    const bounds = await bridge.screenBounds();
    const winPos = await bridge.winPosition();
    if (!winPos) return;
    const prefs = await bridge.prefsGet();
    const start = { x: winPos[0], y: winPos[1] };
    // 窗口左上角可达区域（已扣窗口宽高）——甩抛/惯性都必须用它，否则窗口会滑出屏幕
    const wb = bounds.windowBounds ?? bounds;
    const simBounds: Bounds = { minX: wb.minX, minY: wb.minY, maxX: wb.maxX, maxY: wb.maxY };
    const mode = prefs.dragBehavior;

    // 落定回调用释放速度驱动 Q 弹（stick 无位移也照常弹一下，手感还在）
    const settle = (impact: number): void => {
      cancelAnimationFrame(raf);
      const started = performance.now();
      const squashLoop = (now: number) => {
        const pose = renderer.squashPoseAt(now - started, Math.min(impact / 400, 2));
        host.applySquash(pose);
        if (now - started < 600) raf = requestAnimationFrame(squashLoop);
        else host.applySquash({ scaleX: 1, scaleY: 1 });
      };
      raf = requestAnimationFrame(squashLoop);
    };

    if (mode === 'gravity') {
      throwSim = createThrow({ start, velocity, bounds: simBounds });
    } else if (mode === 'glide') {
      throwSim = createGlide({ start, velocity, bounds: simBounds });
    } else {
      // stick（默认）：放哪停哪——不再创建位移模拟，窗口停在拖拽最后位置；只记位置持久化
      throwSim = null;
    }

    if (throwSim !== null) {
      let lastTs = performance.now();
      const stepLoop = (ts: number) => {
        if (!throwSim || throwSim.done()) {
          const impact = throwSim?.landingImpact() ?? Math.hypot(velocity.vx, velocity.vy) * 0.4;
          settle(impact);
          // 持久化落定后的真实位置（不是拖拽起点）——否则重启后桌宠会回到松手前的位置
          const rest = throwSim?.position() ?? start;
          void bridge.prefsSet({ position: { x: Math.round(rest.x), y: Math.round(rest.y), displayId: bounds.displayId || prefs.position.displayId } });
          void applyDockEdge([Math.round(rest.x), Math.round(rest.y)]);
          return;
        }
        const dt = ts - lastTs;
        lastTs = ts;
        const pos = throwSim.step(dt);
        void bridge.dragTo(pos.x, pos.y);
        raf = requestAnimationFrame(stepLoop);
      };
      raf = requestAnimationFrame(stepLoop);
    } else {
      settle(Math.hypot(velocity.vx, velocity.vy) * 0.4);
      // 拖拽期间窗口已跟手移动 → 用最终真实位置持久化（windowBounds 由主进程 dragTo 夹紧）
      const final = await bridge.winPosition();
      if (final !== null) {
        void bridge.prefsSet({ position: { x: final[0], y: final[1], displayId: bounds.displayId || prefs.position.displayId } });
        await applyDockEdge(final);
      }
    }
  })();
});

// ── T-M6-64：桌面自主巡逻（只在带 moving 的散步动作上按帧位移，气泡绝不翻转） ──
function findPatrolClip(): AmbientManifestClip | null {
  const withMoving = allSpriteClips().filter((clip) => Array.isArray(clip.moving) && clip.moving.length > 0);
  return withMoving.find((clip) => clip.category === '移动' || /走|跑|巡|散步|踏步/.test(clip.clipId)) ?? withMoving[0] ?? null;
}
/**
 * 禁镜像闸门（V2-P2-11B）：当前角色是否允许水平镜像。
 *
 * 角色级（清单顶层 `mirrorAllowed`）与片段级（当前 clip `mirrorAllowed`）任一显式
 * 禁镜像即禁止；缺省视为允许 → 既有角色行为完全不变。
 *
 * ★ 异色瞳角色（小星 Gemini 娘「观察者左紫右金」+ 不对称服装）被 `scaleX(-1)`
 * 镜像会直接违反角色身份锁禁改项，故这是硬闸门而非可关闭的开关。
 */
function currentMirrorAllowed(): boolean {
  const manifest = renderer.manifest;
  const clip = renderer instanceof SpritesheetRenderer ? renderer.activeClip() : null;
  return resolveMirrorAllowed(manifest, clip);
}
function applyPatrolFlip(flip: boolean): void {
  // 禁镜像闸门：禁镜像角色永不翻转精灵，方向由动画素材自身携带的 facing 表达。
  const effective = flip && currentMirrorAllowed();
  if (patrolFlipped === effective) {
    updateFacingFromSprite(effective, patrolState.status === 'walking' ? patrolState.direction : undefined);
    return;
  }
  patrolFlipped = effective;
  // 只镜像精灵元素；#stage 与气泡文字绝不翻转
  for (const el of stage.querySelectorAll<HTMLElement>('video, canvas, img')) {
    el.style.transform = effective ? 'scaleX(-1)' : '';
  }
  updateFacingFromSprite(effective, patrolState.status === 'walking' ? patrolState.direction : undefined);
}
function playPatrolClip(): void {
  const clip = findPatrolClip();
  if (clip === null) return;
  patrolClipActive = true;
  playAmbientClip(clip, true);
}
function stopPatrolClip(): void {
  const active = patrolClipActive || patrolFlipped;
  patrolClipActive = false;
  applyPatrolFlip(false);
  if (active) void renderer.play('idle').catch(() => undefined);
}
async function patrolTick(): Promise<void> {
  const nowMs = Date.now();
  if (patrolState.status === 'idle' && nowMs < patrolState.nextAt) return;
  if (eventsPaused || !patrolEnabled || !(renderer instanceof SpritesheetRenderer)) {
    if (patrolState.status === 'walking') {
      patrolState = { status: 'idle', nextAt: nowMs + 30_000, endsAt: 0, direction: patrolState.direction };
      stopPatrolClip();
    }
    return;
  }
  const position = await bridge.winPosition();
  if (position === null) return;
  const screen = await bridge.screenBounds();
  const wb = screen.windowBounds ?? screen;
  const clip = renderer instanceof SpritesheetRenderer ? renderer.activeClip() : null;
  const patrolClip = findPatrolClip();
  const result = stepPatrol(patrolState, {
    bounds: { x: position[0], y: position[1], width: window.innerWidth, height: window.innerHeight },
    workArea: { x: wb.minX, y: wb.minY, width: wb.maxX - wb.minX, height: wb.maxY - wb.minY },
    facing: clip?.facing ?? null,
    moving: clip?.moving ?? null,
    frameIndex: renderer instanceof SpritesheetRenderer ? renderer.currentFrameIndex() : 0,
    direction: patrolState.direction,
    enabled: patrolEnabled && patrolClip !== null,
    locked: petLocked,
    docked: dockedEdge !== null,
    dragging,
    asleep: interaction.asleep,
    busy: workBusy || workAsking || gameDockActive || Date.now() < autodriveBusyUntil,
    // V2-P2-11B 禁镜像闸门：异色瞳角色不得被巡逻 scaleX(-1) 镜像
    mirrorAllowed: currentMirrorAllowed(),
  }, nowMs);
  patrolState = result.state;
  if (result.started) playPatrolClip();
  if (result.stopped) stopPatrolClip();
  updateEdgeHint(position[0], wb, dockedEdge);
  if (result.walking) {
    applyPatrolFlip(result.flipX);
    if (result.dx !== 0) void bridge.dragTo(position[0] + result.dx, position[1]);
  } else if (patrolClipActive) {
    stopPatrolClip();
  }
}
setInterval(() => { void patrolTick(); }, 66);

// ---- 情绪感知 TTS 编排（T-M2-02）：语音锁 + 口型驱动 + 动作切换 ----
/** 语音播放适配器：真实实现走 WebAudio（onended 释放租约）；此处为编排骨架（音频由 Sidecar 提供） */
const leaseManager = new AudioLeaseManager({
  adapter: {
    async play(leaseId) {
      const started = performance.now();
      await new Promise<void>((resolve) => {
        // 真实实现：<audio>.play() + onended → resolve；此处按口型时间线推进到末尾
        const timeline = visemeTimelines.get(leaseId) ?? [];
        const total = timeline.at(-1)?.atMs ?? 0;
        const tick = (): void => {
          const elapsed = performance.now() - started;
          const current = timeline.find((item) => item.atMs <= elapsed)?.viseme ?? 'closed';
          safePlayAction('idle'); // 动作切换由情绪映射决定（见下）
          void current;
          if (elapsed >= total) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    },
    abort() {
      /* 真实实现：停止 <audio> 元素 */
    },
  },
  onReceipt: (receipt) => {
    // 真实回执 → 气泡收起 / 账本落库（宿主组装层）
    void receipt;
  },
});
const visemeTimelines = new Map<string, Array<{ atMs: number; viseme: string }>>();

/** 合成结果 → 语音租约 → 播放 + 动作切换 + 口型驱动（T-M2-02 编排入口） */
function speakWithEmotion(request: SpeakRequest, leaseId: string): void {
  const { lease, visemeTimeline } = buildPlaybackLease({ leaseId, request });
  visemeTimelines.set(leaseId, visemeTimeline);
  // 情绪 → 桌宠动作切换（SPEC §3.4）
  safePlayAction(lease.actionState);
  const granted = leaseManager.acquire({
    leaseId: lease.leaseId,
    priority: lease.priority,
    ttlMs: lease.ttlMs,
    durationMs: request.durationMs,
  });
  if (granted === 'queued') {
    // 排队中：气泡先显示，说话到点再播（dsh-pet「气泡会等语音」语义）
    widgets?.show('dialog', request.text, { voiceManaged: true });
  }
}

// ---- UI 挂件（T-M1-05）：多语义智能气泡 + 赛博饭碗 ----
// 舞台 CSS 实际 400×260（窗口 400×284 留脚线 21px 余量）；旧代码按 440×300 算气泡会贴出窗右缘
widgets = mountBubbleWidgets(stage, { width: BASE_STAGE.width * petScale, height: BASE_STAGE.height * petScale });
widgets.setFont(bubbleFontIdPref);
syncBubbleContext();
void (window as unknown as { directorBridge?: { voiceConfigGet?: () => Promise<{ enabled: boolean }> } })
  .directorBridge?.voiceConfigGet?.()
  .then((config) => { bubbleVoiceEnabled = config.enabled; })
  .catch(() => undefined);
void Promise.all([bridge.winPosition(), bridge.screenBounds()]).then(([pos, bounds]) => {
  if (pos !== null) {
    const wb = bounds.windowBounds ?? bounds;
    updateEdgeHint(pos[0], wb, dockedEdge);
  }
}).catch(() => undefined);
const riceBowlWidget = mountRiceBowlWidget(stage);
// T-M6-63：点饭碗挂件 → 按当前档位播一次「余额-*」动画（没有对应素材则安静不播）
riceBowlWidget.onClick(() => {
  if (shouldBlockWhileAsleep(interaction, 'rice')) return;
  playBalanceClip(currentRiceLevel);
  lastEventAt = Date.now();
});

// 窗口锁定态同步（缩放功能已移除，固定 1× 原始比例；旧偏好残留非 1× 时自动复位）
void bridge.windowPrefsGet(petContext.agentId).then((p) => {
  if (p === null) return;
  petLocked = p.locked;
  if (p.scale !== 1) void bridge.windowPrefsSet(petContext.agentId, { scale: 1 });
}).catch(() => undefined);
bridge.onWindowPrefsChanged?.((prefs) => {
  petLocked = prefs.locked;
});

// 原生系统右键菜单（参考 dsh-pet 并融合鲸屿全功能；仅实心像素区域弹出，突破小窗边界）
stage.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  // T-M6-53：Option/Alt + 右键直达验收台（无论该点是否透明，都属显式快捷键）
  if (event.altKey && bridge.openBench !== undefined) {
    void bridge.openBench();
    return;
  }
  const alpha = sampleAlphaAtStage(event.clientX / petScale - stageOffset.x, event.clientY / petScale - stageOffset.y);
  if (alpha <= ALPHA_THRESHOLD) return;
  void bridge.openContextMenu?.(dockedAgentId);
});
// 初始米量水合 + hover 显隐（默认隐藏；<15% 饿态强制亮灯）
void bridge.riceStatus().then((st) => {
  if (st.budget > 0) refreshRiceWidget(st.balance / st.budget);
}).catch(() => undefined);
stage.addEventListener('mouseenter', () => { hoverOnPet = true; refreshRiceWidget(); });
stage.addEventListener('mouseleave', () => { hoverOnPet = false; refreshRiceWidget(); });

// E2E 就绪标记 + 测试钩子（PET_STAGE_E2E=1 门控）
void bridge.appMeta().then((meta) => {
  (window as unknown as { __petStageReady: boolean }).__petStageReady = Boolean(meta);
  if (meta.testMode) {
    (window as unknown as { __petStageTest: object }).__petStageTest = {
      reloadCharacter: (id: string) => loadCharacterManifest(id),
      playAction: (action: PetActionState) => safePlayAction(action),
      // V2-P2-11D REAL-DEVICE 验收探针：读回真实结束信号（DOM ended / 末帧到达）
      endedEvents: () => endedProbeLog.map((event) => ({ ...event })),
      // V2-P3-10C：livliv 渲染报告探针（load/首帧/capabilities/motionCompletion；非 livliv 角色返回 null）
      livlivReport: () => (renderer instanceof LivLiveRenderer ? renderer.getReport() : null),
      livlivPose: () => (renderer instanceof LivLiveRenderer ? { ...renderer.getPose(), eyeLOpenMinRecent: renderer.getEyeLOpenMinRecent() } : null),
      livlivExpressions: () => (renderer instanceof LivLiveRenderer ? renderer.getExpressionIds() : []),
      alphaState: () => probe.state(),
      // V2-P3-10D：暂停/恢复探针（省电路径 30s 太长，E2E 直驱同一方法；接线由 powerSaver 翻转消费）
      livlivPause: (on: boolean) => {
        if (!(renderer instanceof LivLiveRenderer)) return false;
        if (on) renderer.pause();
        else renderer.resume();
        return true;
      },
      applyLivlivCommand: (command: unknown) => {
        if (renderer instanceof LivLiveRenderer) {
          renderer.applyCommand(command as Parameters<LivLiveRenderer['applyCommand']>[0]);
          return true;
        }
        return false;
      },
      resetEndedEvents: () => {
        endedProbeLog.length = 0;
      },
      // V2-P2-11E：睡眠三段链路的真实用户路径（入睡 / 醒来）+ 当前睡眠态
      toggleSleep: () => toggleSleep(),
      sleepState: () => interaction.asleep,
      showBubbles(input: { thought: string; dialog: string }) {
        widgets?.showThought(input.thought);
        widgets?.showDialog(input.dialog);
      },
      hideBubbles() {
        widgets?.hideAll();
      },
      showBubble(kind: BubbleKind, text: string, opts?: ShowBubbleOptions) {
        return widgets?.show(kind, text, opts) ?? false;
      },
      hideBubble(kind: BubbleKind) {
        widgets?.hide(kind);
      },
      setBubbleContext(ctx: BubbleStageContext) {
        widgets?.setContext(ctx);
      },
      setBubbleStageBox(next: StageBox) {
        widgets?.setStageBox(next);
      },
      setBubbleFont(fontId: BubbleFontId) {
        bubbleFontIdPref = fontId;
        widgets?.setFont(fontId);
      },
      bubbleRects: () => widgets?.rects(),
      setRiceRatio: (ratio: number) => refreshRiceWidget(ratio), // 饿态（<15%）测试自动亮灯，与线上行为一致
      riceRatio: () => riceBowlWidget.ratio(),
      riceVisible: () => riceBowlWidget.visible(),
      bubbleElements: () => ({
        thought: document.querySelector('.pet-bubble--thought')?.getBoundingClientRect().toJSON() ?? null,
        dialog: document.querySelector('.pet-bubble--dialog')?.getBoundingClientRect().toJSON() ?? null,
      }),
      allBubbleElements: () => {
        const out: Record<string, {
          rect: unknown;
          tail: string;
          mood: string;
          fontFamily: string;
          hasShellSvg: boolean;
          pointerEvents: string;
          zIndex: string;
        } | null> = {};
        for (const kind of ALL_BUBBLE_KINDS) {
          const el = document.querySelector(`.pet-bubble--${kind}`) as HTMLElement | null;
          if (el === null || el.style.display === 'none') {
            out[kind] = null;
          } else {
            const cs = getComputedStyle(el);
            out[kind] = {
              rect: el.getBoundingClientRect().toJSON(),
              tail: el.dataset.tail ?? 'none',
              mood: el.dataset.bubbleMood ?? '',
              fontFamily: cs.fontFamily,
              hasShellSvg: el.querySelector('.pet-bubble__shell path') !== null,
              pointerEvents: cs.pointerEvents,
              zIndex: cs.zIndex,
            };
          }
        }
        return out;
      },
    };
  }
});


// T-M5-16：事件分类与映射（三层映射表消费端——import 已移至文件头）

// ambient 空闲随机链：30s 无事件 → 自定义 idleActions 与内置氛围池混播 6s 回 idle（T-M6-55）
const ambientLoop = setInterval(() => {
  const manifest = renderer.manifest;
  // ECO-15：散装前置校验集中为一次放行门判定（决策与执行分离，同 ended.ts 先例）。
  // 门只答「现在能不能播」，绝不选动作——选择仍归下方 pickIdleMix/filterAmbientClips/pickWeightedDistinct。
  const gate = gateAmbientAction({
    asleep: shouldBlockWhileAsleep(interaction, 'ambient'),
    powerSaver,
    scriptActive: activeScriptId !== null, // V2-P2-11E：剧本段独占舞台——氛围链不得抢台
    previewing: previewTimer !== null,
    msSinceLastEvent: Date.now() - lastEventAt,
    idleThresholdMs: AMBIENT_IDLE_MS,
    minuteOfDay: new Date().getHours() * 60 + new Date().getMinutes(),
    poolEmpty: !manifest || manifest.ambientPool.length === 0,
    rendererReady: manifest !== null,
    coolingDown: false, // per-action 冷却在候选筛选阶段判定（门只拦「本轮整体是否放行」）
  });
  // 诊断可观测（V2-P2-11V）：把最近一次门的判定挂到根元素 dataset。
  // 门返回的 `reason` 原本被直接丢弃 → 「氛围链为什么不播」在排障时完全看不见。
  // 挂到 DOM 后：E2E 直接读、开发者看一眼就懂，不依赖抓 console。
  document.documentElement.dataset.ambientGate = gate.allowed ? 'allowed' : gate.reason;
  if (!gate.allowed) return;
  if (!manifest || manifest.ambientPool.length === 0) return;
  if (renderer instanceof PoseSkinRenderer) {
    const picked = pickIdleMix({
      idleActions: poseConfig?.idleActions ?? [],
      available: renderer.availablePoses(),
      ambientIds: manifest.ambientPool.map((clip) => clip.clipId),
    });
    if (picked === null) return;
    void renderer.playPose(picked.id).then(() => { lastPoseName = picked.id; }).catch(() => { void renderer.play('idle').catch(() => undefined); });
  } else if (renderer instanceof SpritesheetRenderer) {
    // T-M6-63：三餐/节日/季节过滤 + 余额隔离；只从保留池按权重抽一条真实动画
    const pool = filterAmbientClips(manifest.ambientPool, new Date());
    if (pool.length === 0) return;
    // V2-P2-11C：先排除「上一条」与「冷却中」的，再按权重抽
    //（dsh-pet 三层语义「排除当前正播项」+ 鲸屿自研 per-action 冷却；候选被筛空则退回全池）
    const now = Date.now();
    const eligible = pool.filter(
      (entry) => entry.clip.clipId !== lastAmbientClipId && !ambientCooldown.isCoolingDown(entry.clip.clipId, now),
    );
    const source = eligible.length > 0 ? eligible : pool;
    const picked = pickWeightedDistinct(source, null, {
      rng: Math.random,
      weightOf: (entry) => entry.weight,
    });
    if (picked === null) return;
    playAmbientClip(picked.item.clip, false);
    lastAmbientClipId = picked.item.clip.clipId;
    ambientCooldown.markPlayed(picked.item.clip.clipId, now, AMBIENT_COOLDOWN_MS);
    return;
  } else {
    // V2-P2-11C：冷却 + 去重后按权重抽一条氛围片段（webm-alpha 路径）
    const now = Date.now();
    const eligible = manifest.ambientPool.filter(
      (entry) => entry.clipId !== lastAmbientClipId && !ambientCooldown.isCoolingDown(entry.clipId, now),
    );
    const source = eligible.length > 0 ? eligible : manifest.ambientPool;
    const picked = pickWeightedDistinct(source, null, {
      rng: Math.random,
      weightOf: (entry) => entry.weight,
    });
    if (picked === null) return;
    const clipId = picked.item.clipId;
    if (!picked.item.webmPath) return;
    // ★ V2-P2-11V：播**挑中的那一条**，不再是 `renderer.play(槽位)`。
    //   旧行为的后果（两条都坏）：
    //     ① 氛围片段不在任何语义槽位（内置小鲸）→ 旧实现**回落播 idle**
    //        → 这 75 条氛围片段**从来没被真正播过**，空闲链只是「触发了一次待机」；
    //     ② 就算在槽位里（V2-P2-11T 提升的 `ambient_pool`）→ `renderer.play(槽位)` 会**在槽位内
    //        按权重随机挑另一条** → 「挑 A 播 B」。
    //   ★ **不改变既有 11 个语义槽位的权重**：这里只播单条，**不往任何既有槽位里加片段**。
    //   ★ 氛围片段不是剧本片段 → 播完不得触发剧本续播（同 `playAmbientClip` 的纪律）。
    activeScriptId = null;
    if (renderer instanceof LivLiveRenderer) {
      // livliv PoC：剧本片段语义未映射（10F）——如实跳过，不冒充播放
    } else {
      void renderer.playClip(toPlayableAmbientClip(picked.item)).catch(() => undefined);
    }
    lastAmbientClipId = clipId;
    ambientCooldown.markPlayed(clipId, now, AMBIENT_COOLDOWN_MS);
  }
  previewTimer = setTimeout(() => {
    previewTimer = null;
    safePlayAction('idle');
    lastPoseName = 'idle';
  }, AMBIENT_PLAY_MS);
}, 5_000);
void ambientLoop;

// ★ V2-P2-11W：`previewActionFor`（clipId → 语义槽位）已删除 ——
//   查找与「播指定那一条」统一走 `findManifestClip` + `playManifestClipHit`（同一份规则，不再两处各写一遍）。
