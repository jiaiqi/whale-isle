/**
 * V2-P3-10C：LivLiveRenderer（RT2D-G §4）——鲸屿第一个真实逐帧参数驱动的二维网格渲染后端。
 *
 * 定位（ADR-007 Accepted）：`renderer='livliv'` 清单的真实像素后端；SDK = `@livliv-dev/player@0.6.1`
 * （Apache-2.0，精确锁版），**由 pet-stage 经 `LivlivPlayerFactory` 注入**——本包无 DOM lib
 * （V2-P2-12A 决策），SDK 的 d.ts 引用 HTMLCanvasElement，不能在本包 import。
 *
 * 诚实边界（10C，待 10D/10E/10F 扩面）：
 * - 动作完成按**可观测包络**判定（姿态参数增量 < ε 连续 N 帧），不用定时器猜时长（ended.ts 纪律）；
 * - LivLiv 短动作**无原生 ended**；被新动作替换时上报 `interrupted`；
 * - `applyCommand` 只路由 capabilities 内的通道（lip_sync/expression/gaze/body_pose）；
 *   prop/fx/locomotion/physics 直写不在 10C 范围（物理由 SDK 链自演）；
 * - 快速切角色：画布复用（dispose 不 release，RT2D-G §4.1 引 release.ts）。
 */
import {
  PetRendererError,
  type LivlivModelInfo,
  type LivlivPlayerFactory,
  type LivlivPlayerLike,
  type MeshRendererHost,
  type PetAvatarRenderer,
  type PlayOptions,
  type LivlivPose,
} from './types';
import type {
  PetActionState,
  PetAvatarManifest,
  RealtimeCapability,
  RealtimePerformanceCommand,
  RealtimePerformanceReport,
  RealtimeParameterRange,
} from '@workbench/shared-protocol';
import { squashAt, type SquashPose } from './squash';
import { RealtimeParameterIdSchema } from '@workbench/shared-protocol';

/** 动作包络判定：连续 N 帧 |Δparams| 低于 ε → completed */
const MOTION_QUIET_EPSILON = 0.01;
const MOTION_QUIET_FRAMES = 8;
/** 每帧采样的参数键子集（全键差分太吵：闲时呼吸本身就在动 breath/角度键） */
const MOTION_DELTA_KEYS = ['mouthOpen', 'vowel', 'angleX', 'angleZ', 'bodyX', 'eyeBallX'] as const; // SDK Params 真实键（runtime/params.d.ts）

/** 从 SDK PARAM_RANGES（注入）构造规范 parameterRange：只保留登记在 RealtimeParameterId 内的键 */
function rangesOf(parameterRanges: Record<string, [number, number]>): RealtimeParameterRange[] {
  const out: RealtimeParameterRange[] = [];
  for (const [id, [min, max]] of Object.entries(parameterRanges)) {
    if (!RealtimeParameterIdSchema.safeParse(id).success) continue;
    out.push({ id: id as (typeof RealtimeParameterIdSchema.options)[number], min, max, default: 0 });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export interface LivLiveRendererOptions {
  host: MeshRendererHost;
  /** 真实 Player 注入（pet-stage：`new Player(canvas, …)` + SDK `PARAM_RANGES`） */
  playerFactory: LivlivPlayerFactory;
  /** 加载失败/上下文丢失时的回落回调（10C：宿主打 dev-badge 文本；挂回落画面归 10D） */
  onContextLost?: () => void;
}

export class LivLiveRenderer implements PetAvatarRenderer {
  private readonly host: MeshRendererHost;
  private readonly playerFactory: LivlivPlayerFactory;
  private readonly onContextLost: (() => void) | null;

  private player: LivlivPlayerLike | null = null;
  private manifestValue: PetAvatarManifest | null = null;
  private modelInfo: LivlivModelInfo | null = null;
  private expressionIds: string[] = [];
  private parameterRanges: Record<string, [number, number]> = {};
  private canvas: unknown = null;
  private disposed = false;
  private current: PetActionState | null = null;
  /** 已触发、等待包络收敛的动作（motionId → 触发时刻） */
  private pendingMotion: { motionId: string; startedAtMs: number } | null = null;
  private quietFrames = 0;
  private lastFrameParams: Record<string, number> = {};
  private report: RealtimePerformanceReport | null = null;
  private lastPose: LivlivPose | null = null;
  /** 眼开度滚动样本（1.2s 窗）：眨眼低谷只有 ~110ms，页面轮询必然漏采 → 渲染器 60fps 侧替 E2E 记最小值 */
  private readonly eyeSamples: Array<{ t: number; v: number }> = [];
  private readonly reportHandlers: Array<(report: RealtimePerformanceReport) => void> = [];

  constructor(options: LivLiveRendererOptions) {
    this.host = options.host;
    this.playerFactory = options.playerFactory;
    this.onContextLost = options.onContextLost ?? null;
  }

  get devWatermark(): boolean {
    return this.manifestValue?.licenseScope === 'DEV_ONLY_NON_COMMERCIAL';
  }

  get manifest(): PetAvatarManifest | null {
    return this.manifestValue;
  }

  async load(manifest: PetAvatarManifest): Promise<void> {
    if (manifest.renderer !== 'livliv') throw new PetRendererError('NO_MANIFEST', `renderer 不是 livliv：${manifest.renderer}`);
    const mesh = manifest.meshModel;
    if (mesh === undefined) throw new PetRendererError('NO_MANIFEST', "renderer='livliv' 缺少 meshModel 配置");
    this.dispose();
    this.disposed = false;
    this.manifestValue = manifest;
    this.host.setDevBadge(manifest.licenseScope === 'DEV_ONLY_NON_COMMERCIAL'
      ? 'DEV-ASSET-ONLY · livliv（SDK 画布自带 LivLiv 角标，不可关闭）'
      : null);
    this.canvas = this.host.mountCanvas({ width: manifest.width, height: manifest.height });
    try {
      const built = this.playerFactory(this.canvas, { followPointer: true });
      this.player = built.player;
      this.parameterRanges = built.parameterRanges;
    } catch (error) {
      this.host.detachCanvas();
      this.canvas = null; // 画布已摘除：后续 dispose 不得再触发宿主 detach
      throw new PetRendererError('NO_FACTORY', `LivLiv Player 构造失败：${error instanceof Error ? error.message : String(error)}`);
    }
    this.player.onContextLost = () => {
      this.report = { ...this.reportOrBase(), renderReady: false, contextLost: true };
      this.emitReport();
      this.onContextLost?.();
    };
    this.player.onFrame = (pose) => this.observeFrame(pose);
    try {
      this.modelInfo = await this.player.load(mesh.packagePath);
      this.expressionIds = this.modelInfo.expressions.map((entry) => entry.id);
    } catch (error) {
      // 失败保旧（SDK 语义：旧模型原样保留）；本渲染器按加载失败上报，画面交给宿主回落（10D）
      this.player.dispose();
      this.player = null;
      this.host.detachCanvas();
      throw new PetRendererError('CLIP_LOAD_FAILED', `LivLiv 包加载失败（${mesh.packagePath}）：${error instanceof Error ? error.message : String(error)}`);
    }
    this.report = {
      target: this.targetOf(),
      renderReady: true,
      firstFrameAtMs: 0,
      capabilities: this.capabilitiesOf(this.modelInfo),
      parameterRange: rangesOf(this.parameterRanges),
    };
    this.emitReport();
    // 语义槽位 → 模型动作映射缺省：idle 不打盹
    if (manifest.defaultAction === 'idle' || this.motionsOf().some((m) => m.motionId === manifest.defaultAction)) {
      this.current = manifest.defaultAction;
    }
  }

  currentAction(): PetActionState | null {
    return this.current;
  }

  /** LivLiv 短动作无原生 ended：完成经 motionCompletion 上报（onEnded 永不触发，V2-P2-11D 口径的网格版） */
  onEnded(_handler: () => void): void {
    void _handler;
  }

  async play(action: PetActionState, opts?: PlayOptions): Promise<void> {
    const player = this.player;
    if (player === null) throw new PetRendererError('NO_MANIFEST', '未装载清单');
    if (this.current === action && opts?.force !== true) return;
    const motion = this.motionsOf().find((entry) => entry.motionId === action);
    if (motion === undefined && action !== 'idle') {
      throw new PetRendererError('ACTION_NOT_IN_MANIFEST', `livliv 清单未映射动作：${action}（meshModel.motions 无此 motionId）`);
    }
    // 被替换的动作如实上报 interrupted（替代 sprite 静默 return 的旧路径）
    if (this.pendingMotion !== null) {
      this.emitMotionCompletion(this.pendingMotion.motionId, this.pendingMotion.startedAtMs, 'interrupted');
      this.pendingMotion = null;
    }
    this.current = action;
    if (action === 'idle' || motion === undefined) {
      player.setAway(false);
      return;
    }
    if (motion.triggerKind === 'expression') {
      const accepted = player.setExpression(motion.triggerId, 1);
      if (!accepted) {
        // 模型表情词表没有该 id：如实不播（capabilities.expression_set 有、但该 id 不在）
        return;
      }
      this.pendingMotion = { motionId: motion.motionId, startedAtMs: Date.now() };
      this.quietFrames = 0;
      return;
    }
    // triggerKind='action'：'away' 不在 act() 词表（SDK ActionId 排除 away）→ 打盹语义
    if (motion.triggerId === 'away') {
      // 'away' 不在 act() 词表（SDK ActionId 排除 away）→ 打盹语义
      player.setAway(true);
      this.pendingMotion = { motionId: motion.motionId, startedAtMs: Date.now() };
      return;
    }
    player.act(motion.triggerId, 1);
    this.pendingMotion = { motionId: motion.motionId, startedAtMs: Date.now() };
    this.quietFrames = 0;
  }

  applyCommand(command: RealtimePerformanceCommand): void {
    const player = this.player;
    if (player === null || command.target.assetVersion !== (this.manifestValue?.assetVersion ?? '')) return;
    switch (command.motionChannel) {
      case 'lip_sync': {
        if (command.lipSync === undefined) return;
        player.params.mouthOpen = command.lipSync.amplitude;
        player.params.vowel = command.lipSync.viseme === 'wide' ? 1 : command.lipSync.viseme === 'round' ? -1 : 0;
        return;
      }
      case 'expression': {
        player.setExpression(command.expression ?? null, command.intensity ?? command.weight);
        return;
      }
      case 'gaze': {
        if (command.gaze === undefined) return;
        if (command.gaze.target === 'explicit') player.lookAt(command.gaze.x, command.gaze.y);
        else player.lookAt(null); // pointer / null → 交还 SDK 指针跟随
        return;
      }
      case 'body_pose': {
        if (command.motionId === undefined) return;
        const motion = this.motionsOf().find((entry) => entry.motionId === command.motionId);
        if (motion === undefined) return;
        if (motion.triggerKind === 'expression') player.setExpression(motion.triggerId, command.weight);
        else if (motion.triggerId !== 'away') player.act(motion.triggerId, command.weight);
        return;
      }
      default:
        // physics 由 SDK 链自演；prop/fx/locomotion 不在 10C capabilities
        return;
    }
  }

  getReport(): RealtimePerformanceReport | null {
    return this.report;
  }

  /** 模型自带表情词表（诊断面：确认 setExpression 的合法 id 集） */
  getExpressionIds(): string[] {
    return [...this.expressionIds];
  }

  /** 最近一帧姿态副本（E2E 断言面：blink/gaze/expression 的参数级验证）；未渲染时 null */
  getPose(): LivlivPose | null {
    return this.lastPose;
  }

  /** 近 1.2s 眼开度最小值（眨眼低谷的证据面；≥1 表示尚无样本） */
  getEyeLOpenMinRecent(): number {
    let min = 1;
    for (const sample of this.eyeSamples) min = Math.min(min, sample.v);
    return min;
  }

  /** 拖拽甩抛的 Q 弹手感接口（与 WebM/Sprite/pose-skin 同一 `squashAt`；宿主 applySquash 作用于 #stage，canvas 随之缩放） */
  squashPoseAt(t: number, impact: number): SquashPose {
    return squashAt(t, impact);
  }

  dispose(): void {
    this.disposed = true;
    if (this.player !== null) {
      this.player.onFrame = undefined;
      this.player.onContextLost = undefined;
      // 画布复用：不 release（RT2D-G §4.1；Safari 拿不回已释放上下文 + Chromium 上下文数上限）
      this.player.dispose();
      this.player = null;
    }
    if (this.canvas !== null) this.host.detachCanvas(); // ★ 仅在确实挂了画布时摘除（load 入口的防御性 dispose 不触发宿主空操作）
    this.modelInfo = null;
    this.manifestValue = null;
    this.canvas = null;
    this.current = null;
    this.pendingMotion = null;
    this.report = null;
  }

  // ───────────────────────── 内部 ─────────────────────────

  private motionsOf(): Array<{ motionId: string; triggerKind: 'action' | 'expression'; triggerId: string }> {
    return this.manifestValue?.meshModel?.motions ?? [];
  }

  private targetOf() {
    return {
      characterId: this.manifestValue?.petId ?? '',
      petInstanceId: 'pet-window',
      embodimentInstanceId: 'desktop',
      assetVersion: this.manifestValue?.assetVersion ?? '',
      generation: 0,
    };
  }

  private reportOrBase(): RealtimePerformanceReport {
    return this.report ?? {
      target: this.targetOf(),
      renderReady: false,
      capabilities: [],
      parameterRange: [],
    };
  }

  private emitReport(): void {
    if (this.report === null) return;
    for (const handler of this.reportHandlers) handler(this.report);
  }

  private emitMotionCompletion(motionId: string, startedAtMs: number, status: 'completed' | 'interrupted'): void {
    if (this.report === null) return;
    this.report = {
      ...this.report,
      motionCompletion: {
        motionId,
        status,
        elapsedMs: Math.max(0, Date.now() - startedAtMs),
      },
    };
    this.emitReport();
  }

  private capabilitiesOf(info: LivlivModelInfo): RealtimeCapability[] {
    const caps: RealtimeCapability[] = ['webgl2', 'mesh_deform', 'lip_sync_vowel', 'gaze', 'pose_snapshot', 'offline_render'];
    if (info.expressions.length > 0) caps.push('expression_set');
    if (info.fullBody) caps.push('fullbody_anchors');
    // 链物理是 SDK 内建（Verlet 绳链）；模型是否带链不可从 ModelInfo 判定 → 如实按 SDK 能力上报，模型无链则视觉无效果
    caps.push('chain_physics');
    return caps;
  }

  /** 动作包络：激活动作期间 |Δparams|（限定动作相关键）< ε 连续 N 帧 → completed */
  private observeFrame(pose: LivlivPose): void {
    if (this.disposed) return;
    this.lastPose = pose;
    const eye = pose.params.eyeLOpen ?? Number.NaN; // noUncheckedIndexedAccess：PlaybackPose.params 键访问是宽松记录
    if (Number.isFinite(eye)) {
      const now = Date.now();
      this.eyeSamples.push({ t: now, v: eye });
      while (this.eyeSamples.length > 0 && now - (this.eyeSamples[0]?.t ?? now) > 1200) this.eyeSamples.shift();
    }
    let delta = 0;
    for (const key of MOTION_DELTA_KEYS) {
      const prev = this.lastFrameParams[key];
      const next = pose.params[key];
      if (prev !== undefined && next !== undefined) delta = Math.max(delta, Math.abs(next - prev));
      if (next !== undefined) this.lastFrameParams[key] = next;
    }
    if (this.pendingMotion === null) return;
    this.quietFrames = delta < MOTION_QUIET_EPSILON ? this.quietFrames + 1 : 0;
    if (this.quietFrames >= MOTION_QUIET_FRAMES) {
      const motionId = this.pendingMotion.motionId;
      const startedAtMs = this.pendingMotion.startedAtMs;
      this.pendingMotion = null;
      this.quietFrames = 0;
      this.emitMotionCompletion(motionId, startedAtMs, 'completed');
    }
  }
}

