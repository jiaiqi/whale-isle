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
  type MeshCanvasHandle,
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
  /** 上下文丢失/重建结果通知（宿主可另挂回落画面；10D 渲染器自带一次性重建） */
  onContextLost?: () => void;
  /** contextLost 自动重建前的等待（默认 1200ms；单测/E2E 传 0 立即重建） */
  recoveryDelayMs?: number;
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
  private canvasHandle: MeshCanvasHandle | null = null;
  private disposed = false;
  /** 省电暂停（V2-P3-10D）：idle=false + 命令闸；play() 不闸（交互先退出省电） */
  private paused = false;
  /** contextLost 自动重建已尝试（每实例上限 1 次；再丢 → 徽标显式告知，严禁静默黑屏） */
  private recoveryAttempted = false;
  private readonly recoveryDelayMs: number;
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
    this.recoveryDelayMs = options.recoveryDelayMs ?? 1200;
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
    this.canvasHandle = this.host.mountCanvas({ width: manifest.width, height: manifest.height });
    this.canvasHandle.setVisible(false); // V2-P3-10D：renderReady 前隐藏——旧画面继续可见且可被 alpha 探针采样
    try {
      const built = this.playerFactory(this.canvasHandle.canvas, { followPointer: true });
      this.player = built.player;
      this.parameterRanges = built.parameterRanges;
    } catch (error) {
      this.canvasHandle.detach();
      this.canvasHandle = null; // 画布已摘除：后续 dispose 不得再触发宿主 detach
      throw new PetRendererError('NO_FACTORY', `LivLiv Player 构造失败：${error instanceof Error ? error.message : String(error)}`);
    }
    this.player.onContextLost = () => {
      this.report = { ...this.reportOrBase(), renderReady: false, contextLost: true };
      this.emitReport();
      this.onContextLost?.();
      void this.recoverFromContextLost();
    };
    this.player.onFrame = (pose) => this.observeFrame(pose);
    try {
      this.modelInfo = await this.player.load(mesh.packagePath);
      this.expressionIds = this.modelInfo.expressions.map((entry) => entry.id);
    } catch (error) {
      // 失败保旧（SDK 语义：旧模型原样保留）；本渲染器按加载失败上报，画面交给宿主回落（10D）
      this.player.dispose();
      this.player = null;
      this.canvasHandle.detach();
      this.canvasHandle = null;
      throw new PetRendererError('CLIP_LOAD_FAILED', `LivLiv 包加载失败（${mesh.packagePath}）：${error instanceof Error ? error.message : String(error)}`);
    }
    this.report = {
      target: this.targetOf(),
      renderReady: true,
      firstFrameAtMs: 0,
      capabilities: this.capabilitiesOf(this.modelInfo),
      parameterRange: rangesOf(this.parameterRanges),
    };
    this.canvasHandle.setVisible(true); // renderReady → 上屏（切换窗口期旧画面已让位）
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
    if (this.paused || player === null || command.target.assetVersion !== (this.manifestValue?.assetVersion ?? '')) return;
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

  /** 暂停表演：停闲时自主动作 + 关命令闸（SDK 无帧循环暂停——画面定格持续渲染，见 types.ts 注） */
  pause(): void {
    this.paused = true;
    if (this.player !== null) this.player.idle = false;
  }

  /** 恢复表演（pause 的逆；重建后的 Player 按当前 paused 状态取 idle） */
  resume(): void {
    this.paused = false;
    if (this.player !== null) this.player.idle = true;
  }

  /**
   * V2-P3-10D：WebGL 上下文丢失后的一次性自动重建（SDK 语义「put a new canvas in its place and make
   * a new player」）。死画布 `dispose({release:true})` 放弃上下文槽位（Chromium 上限「40 进 1 留」），
   * 新画布由宿主挂载。每实例上限 1 次：再丢或重建失败 → setDevBadge 显式告知 + renderReady=false，
   * 严禁静默黑屏（宪章 §5.3：模型不可用时告知用户，不静默退化）。
   */
  private async recoverFromContextLost(): Promise<void> {
    if (this.disposed || this.manifestValue === null) return;
    const mesh = this.manifestValue.meshModel;
    if (mesh === undefined || this.recoveryAttempted) {
      this.host.setDevBadge('WebGL 上下文丢失且无法自动重建——请重启桌宠或切换角色');
      return;
    }
    this.recoveryAttempted = true;
    const deadPlayer = this.player;
    if (deadPlayer !== null) {
      deadPlayer.onFrame = undefined;
      deadPlayer.onContextLost = undefined;
      deadPlayer.dispose({ release: true }); // 上下文已死：放弃槽位（复用语义不适用于死画布）
      this.player = null;
    }
    this.canvasHandle?.detach();
    this.canvasHandle = null;
    if (this.recoveryDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.recoveryDelayMs));
    if (this.disposed || this.manifestValue === null) return;
    this.host.setDevBadge('WebGL 上下文丢失——正在重建…');
    this.canvasHandle = this.host.mountCanvas({ width: this.manifestValue.width, height: this.manifestValue.height });
    this.canvasHandle.setVisible(false);
    try {
      const built = this.playerFactory(this.canvasHandle.canvas, { followPointer: true });
      this.player = built.player;
      this.parameterRanges = built.parameterRanges;
      this.player.idle = !this.paused;
      this.player.onContextLost = () => {
        this.report = { ...this.reportOrBase(), renderReady: false, contextLost: true };
        this.emitReport();
        this.onContextLost?.();
        void this.recoverFromContextLost();
      };
      this.player.onFrame = (pose) => this.observeFrame(pose);
      this.modelInfo = await this.player.load(mesh.packagePath);
      this.expressionIds = this.modelInfo.expressions.map((entry) => entry.id);
    } catch (error) {
      this.player?.dispose();
      this.player = null;
      this.canvasHandle.detach();
      this.canvasHandle = null;
      this.host.setDevBadge(`WebGL 上下文重建失败：${error instanceof Error ? error.message : String(error)}——请重启桌宠或切换角色`);
      return;
    }
    this.host.setDevBadge(this.manifestValue.licenseScope === 'DEV_ONLY_NON_COMMERCIAL'
      ? 'DEV-ASSET-ONLY · livliv（SDK 画布自带 LivLiv 角标，不可关闭）'
      : null);
    this.report = {
      target: this.targetOf(),
      renderReady: true,
      firstFrameAtMs: 0,
      capabilities: this.capabilitiesOf(this.modelInfo as LivlivModelInfo),
      parameterRange: rangesOf(this.parameterRanges),
      contextLost: true, // 历史标记：本实例发生过上下文丢失（恢复成功也保留，供 E2E/运维判读）
    };
    this.canvasHandle.setVisible(true);
    this.emitReport();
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
    this.canvasHandle?.detach(); // ★ 句柄为 null（未挂载/构造失败已摘）时不触发宿主操作
    this.canvasHandle = null;
    this.modelInfo = null;
    this.manifestValue = null;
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

