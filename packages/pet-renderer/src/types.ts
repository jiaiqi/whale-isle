/**
 * 渲染抽象层契约（T-M1-01）。
 *
 * 设计：真实 DOM/WebM 解码细节通过 VideoFactory / RendererHost 注入隔离——
 * 引擎状态机（双 video 交叉淡入、脚底对齐、水印、切换互斥）无头可测；
 * 真实 HTMLVideoElement 工厂由 apps/desktop-host（T-M1-02）提供。
 */
import type {
  PetAvatarManifest,
  PetActionState,
  RealtimePerformanceCommand,
  RealtimePerformanceReport,
} from '@workbench/shared-protocol';

/** 单段视频句柄：引擎只依赖此接口，不直接触碰 HTMLVideoElement */
export interface VideoHandle {
  readonly src: string;
  /** 底层元素（宿主 mount/show 需要；引擎自身不触碰。真实实现为 HTMLVideoElement） */
  readonly el?: unknown;
  /** 播放；resolve 时机 = 画面可安全展示（真实实现监听 loadeddata），reject = 加载失败 */
  play(loop: boolean, playbackRate: number): Promise<void>;
  pause(): void;
  /** T-M6-64：当前播放帧号（精灵图表面实现；巡逻用它判断 moving 区间） */
  frameIndex?(): number;
  /**
   * 订阅「这一段真的播完了」回调（V2-P2-11D）。
   *
   * ★ dsh-pet 第 10 项「真实 ended 事件」：**严格用播放器的真实结束信号，
   * 不用定时器猜时长**。webm 走 DOM 原生 `ended` 事件；
   * sprite-sheet 走「末帧到达」这一真实信号。
   *
   * 可选：宿主未提供该能力时，渲染器据此降级（不触发任何续播）。
   */
  onEnded?(handler: () => void): void;
  /** 从舞台上移除（宿主实现：removeChild） */
  detach(): void;
}

/** 视频工厂：src → 句柄。测试注入 Fake；宿主注入真实 webm 句柄 */
export type VideoFactory = (src: string) => VideoHandle;

/** 舞台宿主：引擎对 DOM 的全部副作用都经由此接口 */
export interface RendererHost {
  /** 把句柄挂上舞台（初始隐藏） */
  mountVideo(handle: VideoHandle): void;
  /** 交叉淡入：新画面顶到可视层 */
  showVideo(handle: VideoHandle): void;
  /** 交叉淡入：旧画面退场（在 showVideo(new) 之后调用） */
  hideVideo(handle: VideoHandle): void;
  /** 彻底移除 */
  detachVideo(handle: VideoHandle): void;
  /** DEV 水印徽标（licenseScope=DEV_ONLY_NON_COMMERCIAL 时由引擎自动挂载） */
  setDevBadge(text: string | null): void;
  /** 脚底基准线布局（见 computeFootlineLayout） */
  applyLayout(layout: { offsetX: number; offsetY: number; width: number; height: number }): void;
  /** Q 弹挤压形变（Squash & Stretch） */
  applySquash(pose: { scaleX: number; scaleY: number }): void;
}

export interface PlayOptions {
  /** 忽略"同动作不重切"的短路（用于点击回应等强制重播） */
  force?: boolean;
}

/** 渲染器统一接口（Live2D/SpriteSheet 实现以同一接口接入，renderer 类型见契约） */
export interface PetAvatarRenderer {
  /** 校验并装载清单（重复装载以最后一次为准） */
  load(manifest: PetAvatarManifest, opts?: { videoFactory?: VideoFactory; rng?: () => number }): Promise<void>;
  /** 切换动作；resolve = 新画面已上屏（零黑帧承诺） */
  play(action: PetActionState, opts?: PlayOptions): Promise<void>;
  currentAction(): PetActionState | null;
  /**
   * 订阅「当前片段播完」事件（V2-P2-11D）。
   *
   * 触发纪律（移植 dsh-pet `animation/animation.ts:232-260` 的三条次序纪律）：
   *   ① **只认前台元素**的结束信号（退场元素的残留事件必须丢弃，否则会掐断当前动画）；
   *   ② **回执先于任何 return**（先上报，再走后续分支）；
   *   ③ **世代号**丢弃迟到事件（角色切换 / 清单重载后，旧元素的回调一律无效）。
   *
   * 可选：实现未提供该能力时，调用方不得依赖它推进任何状态机。
   */
  onEnded?(handler: () => void): void;
  /** licenseScope=DEV_ONLY_NON_COMMERCIAL 时为 true（水印已挂载） */
  readonly devWatermark: boolean;
  readonly manifest: PetAvatarManifest | null;
  dispose(): void;
}

/** 渲染器错误码（宿主据此做 UI 兜底） */
export type RendererErrorCode =
  | 'NO_FACTORY'
  | 'NO_MANIFEST'
  | 'ACTION_NOT_IN_MANIFEST'
  | 'SWITCH_IN_PROGRESS'
  | 'CLIP_LOAD_FAILED'
  | 'CLIP_PLAY_FAILED';

export class PetRendererError extends Error {
  constructor(
    readonly code: RendererErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PetRendererError';
  }
}

// ───────────────────────── V2-P3-10C：实时网格渲染（LivLiv，RT2D-G §4） ─────────────────────────

/**
 * 每实例画布句柄（V2-P3-10D）：`mountCanvas` 每次调用返回**独立句柄**——
 * livliv→livliv 快速切换时新旧两块画布在舞台上短暂共存（旧模型在新 renderReady 前不拆），
 * 各渲染器实例只 dispose 自己的画布；宿主不再持有单槽（10C 的 fa38009 变体坑根源）。
 */
export interface MeshCanvasHandle {
  /** 画布本体（真实 HTMLCanvasElement；原样交给 playerFactory 构造 Player） */
  canvas: unknown;
  /** 上屏/隐藏：新画布在 renderReady 前保持隐藏（旧画面继续可见且可被 alpha 探针采样） */
  setVisible(visible: boolean): void;
  /** 从舞台摘除本画布。**不释放 WebGL 上下文**：快速切角色复用画布（LivLiv release.ts：Safari 拿不回已释放上下文）；上下文已死时由渲染器经 player.dispose({release:true}) 放弃槽位 */
  detach(): void;
}

/**
 * 网格渲染宿主面：与 `RendererHost`（video 句柄导向）并列——canvas 后端由宿主创建/挂载/摘除。
 * 本包**无 DOM lib**（V2-P2-12A 决策）：canvas 以结构化最小面（宽高）传递，元素创建与挂载在 pet-stage。
 */
export interface MeshRendererHost {
  /** 创建一块画布并挂进舞台（pet-stage 设 width/height/样式；返回句柄由本渲染器实例独占持有） */
  mountCanvas(size: { width: number; height: number }): MeshCanvasHandle;
  applyLayout(layout: { offsetX: number; offsetY: number; width: number; height: number }): void;
  /** Q 弹挤压（与既有 applySquash 同一落点：作用于 #stage，canvas 随舞台一起缩放） */
  applySquash(pose: { scaleX: number; scaleY: number }): void;
  setDevBadge(text: string | null): void;
}

/**
 * LivLiv Player 的最小结构面（真实实现 = `@livliv-dev/player` 的 `Player`）。
 * ★ pet-renderer 不 import SDK：包内无 DOM lib（SDK 的 d.ts 引用 HTMLCanvasElement），
 *   真实 Player 由 pet-stage 经 `LivlivPlayerFactory` 注入；单测注入 Fake。
 */
export interface LivlivPlayerLike {
  /** 宿主专属可写参数（mouthOpen/vowel/smile 等；写值会被 SDK 夹在量程内） */
  readonly params: { mouthOpen?: number; vowel?: number; smile?: number };
  idle: boolean;
  /** WebGL 上下文丢失（一次性）；宿主应挂回落画面并在 restored 后重建 Player（10D） */
  onContextLost?: () => void;
  /** 每帧绘制后回调，带该帧最终姿态的独立副本 */
  onFrame?: (pose: LivlivPose) => void;
  /** 加载模型包；被新 load 替换的旧 load 以 AbortError 拒绝；失败保旧画面 */
  load(source: string, options?: { signal?: AbortSignal }): Promise<LivlivModelInfo>;
  /** 表情：id 为跨模型标准词（smile/shy/angry…）或模型自有 x_* id；null = 清除 */
  setExpression(id: string | null, weight?: number): boolean;
  /** 固定短动作（nod/shake/tilt/hop/shy） */
  act(action: string, strength?: number): void;
  /** 打盹（闭眼低头慢呼吸）直至 false */
  setAway(on: boolean): void;
  /** 视线：null = 交还 followPointer / 模型默认 */
  lookAt(x: number | null, y?: number): void;
  /** 帧驱动扩展（口型 driver 等）；返回移除函数 */
  use(driver: LivlivDriver): () => void;
  /** 释放 GPU 资源；`release:true` 彻底放弃上下文（画布作废，本渲染器不用） */
  dispose(options?: { release?: boolean }): void;
}

/** LivLiv 姿态的所需子面（真实 PlaybackPose 结构化超集；params 是最终参数快照） */
export interface LivlivPose {
  params: Record<string, number>;
  move?: { x: number; y: number; s: number };
  expr?: Record<string, number>;
}

/** LivLiv 模型信息子面（真实 ModelInfo 的子集；capabilities/parameterRange 上报依据） */
export interface LivlivModelInfo {
  format: string;
  version: number;
  size: [number, number];
  fullBody: boolean;
  expressions: { id: string }[];
}

/** LivLiv 帧驱动（口型等；frame.params add() 进参数并夹在量程内） */
export interface LivlivDriver {
  order?: number;
  update(frame: { params: { add(id: string, delta: number): void }; dt: number }): void;
}

/**
 * Player 构造注入（pet-stage）：创建真实 `@livliv-dev/player` Player 并返回；
 * `parameterRanges` = SDK `PARAM_RANGES`（渲染器据此上报 parameterRange，不预写死数值）。
 */
export type LivlivPlayerFactory = (
  canvas: unknown,
  options: { followPointer: boolean },
) => { player: LivlivPlayerLike; parameterRanges: Record<string, [number, number]> };

/** 渲染器可选扩展面：实时参数命令与上报（LivLiveRenderer 实现；PoseSkin/WebM 不实现） */
export interface ParametricRenderer {
  /** 单条实时表演命令（八通道路由见实现；不在 capabilities 内的通道忽略并如实上报） */
  applyCommand(command: RealtimePerformanceCommand): void;
  /**
   * 暂停表演（V2-P3-10D）：停闲时自主动作（呼吸/眨眼/漫游）并关闭命令闸；play() 不闸
   * （任何交互先退出省电 → resume，闸 play 反而制造「点了没反应」）。
   * 诚实边界：SDK 0.6.1 无帧循环暂停 API——画面定格**持续渲染**，CPU 只省下参数评估与动作驱动。
   */
  pause(): void;
  /** 恢复表演（pause 的逆；contextLost 重建后按 paused 状态恢复 idle） */
  resume(): void;
  /** 最近一次上报（null = 尚未 renderReady）；E2E 断言面 */
  getReport(): RealtimePerformanceReport | null;
  onReport?(handler: (report: RealtimePerformanceReport) => void): void;
}
