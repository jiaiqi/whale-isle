/**
 * PoseLiveRenderer（V2-P2-12A 第一刀最小原型，Contract: PetRendererType='pose-live'）。
 *
 * 研究目标（生图-only 二维桌宠路线，V2-P2-12A）：**零新生成视频**——一张已批准的
 * 原创定妆图 + 程序动画四件事（呼吸 / 眨眼 / 指针视差 / 切换 Q 弹）+ 睡眠常闭眼，
 * 对照小鲸 WebM 路线实测性能与观感。本文件只做**几何计算与动画调度**，DOM 一律经
 * LiveLayerFactory 注入（生产 = div + background-image 裁切；测试 = 录制型 Fake），
 * 与 types.ts 的「引擎无头可测」纪律一致。
 *
 * 分层模型（自下而上）：
 *   root（100% 舞台盒，交给宿主 mountVideo/showVideo 交叉淡入管线）
 *     ├─ base：整图 contain-fit（居中，等于原图全部像素）
 *     └─ head：头部区域裁切（与 base 像素级对齐），底边羽化 → 指针视差 + 微倾
 *          ├─ lid×N：眼睑皮肤切片拉伸铺满眼盒（眨眼时 opacity 1 盖住睁眼）
 *          └─ lash×N：眼区裁切 scaleY 压缩（transform-origin 底边 → 睫线）
 *
 * 诚实边界：
 *   - 片段是静态图 → **没有「播完」语义**，onEnded 永不上报（同 PoseSkinRenderer
 *     V2-P2-11D 口径），不会触发剧本续播 / 氛围链；
 *   - 头层 / 眼区几何来自 manifest.livePuppet 的**单次目测标定**（calibrationNote
 *     如实记录），第二刀以分层 rig 数据取代；
 *   - 未注册动作抛 ACTION_NOT_IN_MANIFEST（与兄弟渲染器一致，宿主侧静默吞掉）。
 */
import type {
  LivePuppetConfig,
  LivePuppetState,
  LivePuppetRegion,
  PetActionState,
  PetAvatarManifest,
} from '@workbench/shared-protocol';
import { squashAt, type SquashPose } from './squash';
import { PetRendererError, type PetAvatarRenderer, type PlayOptions, type RendererHost } from './types';

/** 层句柄：渲染器只写样式；生产实现包装真实 DOM，测试实现记录写入序列。 */
export interface LiveLayerHandle {
  /** 覆盖式写入样式（每次全量写，幂等） */
  setStyle(style: Record<string, string>): void;
  /** 从舞台上移除（仅根层被宿主消费 detach 时用到） */
  detach?(): void;
  /** 底层元素（仅根层需要：宿主 mountVideo 挂上舞台） */
  el?: unknown;
}

/** 层规格：渲染器算好全部像素几何后交给工厂创建 */
export interface LiveLayerSpec {
  /** 稳定 id（同时用作 DOM data-live-layer 属性）：'root' | 'base' | 'head' | 'lid:0' | 'lash:0' … */
  id: string;
  kind: 'root' | 'base' | 'head' | 'lid' | 'lash';
  /** 挂载点：'stage' 仅根层（直接进舞台）；'root' = 根容器内（随呼吸缩放）；'head' = 头层内（随视差联动） */
  parent: 'stage' | 'root' | string;
  style: Record<string, string>;
  /** 底图专用：给出时工厂创建 <img src>（object-fit: contain）——宿主的 alpha 探针只认 video/canvas/img 像素，
   *  底图必须是真 <img> 才能有鼠标穿透/拖拽/右键 */
  imageSrc?: string;
}

export type LiveLayerFactory = (spec: LiveLayerSpec) => LiveLayerHandle;

export interface PoseLiveRendererOptions {
  host: RendererHost;
  layerFactory: LiveLayerFactory;
  /** 显示盒（舞台实际像素，contain-fit 基准）；petScale 变化时经 applyDisplayBox 更新 */
  displayBox: { width: number; height: number };
  /** 归一化指针 [-1,1]；缺省无指针（无视差，持续静止） */
  pointer?: () => { x: number; y: number } | null;
  /** 注入时钟与帧调度（必填：本包无 DOM lib，rAF 由宿主注入；测试注入确定性调度） */
  now?: () => number;
  scheduleFrame: (cb: (t: number) => void) => number;
  cancelFrame: (id: number) => void;
  rng?: () => number;
}

interface Geometry {
  /** 源图 → 显示 px 的统一缩放系数（contain-fit） */
  scale: number;
  /** 整图在舞台盒内的居中偏移（显示 px） */
  offsetX: number;
  offsetY: number;
  /** 整图显示尺寸（显示 px） */
  imgW: number;
  imgH: number;
}

/** 呼吸/眨眼参数（契约缺省值在 Schema 上，此处兜底 states 未配置的情形） */
const DEFAULT_STATE: Required<Omit<LivePuppetState, 'breath'>> & { breath: { periodMs: number; amplitude: number } } = {
  breath: { periodMs: 4200, amplitude: 0.008 },
  blink: true,
  blinkIntervalMs: 4200,
  blinkDurationMs: 150,
  eyesClosed: false,
  bounce: 0,
};

/** 常闭眼/眨眼以外的通用兜底 */
function stateOf(config: LivePuppetConfig, action: PetActionState | null): LivePuppetState | null {
  const states = config.states;
  if (action !== null) {
    const direct = states[action];
    if (direct !== undefined) return direct;
  }
  return states.idle ?? null;
}

function geometryOf(config: LivePuppetConfig, box: { width: number; height: number }): Geometry {
  const scale = Math.min(box.width / config.imageWidth, box.height / config.imageHeight);
  const imgW = config.imageWidth * scale;
  const imgH = config.imageHeight * scale;
  return { scale, offsetX: (box.width - imgW) / 2, offsetY: (box.height - imgH) / 2, imgW, imgH };
}

/** 渲染层相对路径归一化：'assets/…' → './assets/…'（与 loadCharacterManifest 的 clip 重写同一约定） */
function normalizeHref(imagePath: string): string {
  if (/^(https?:|data:|blob:)/.test(imagePath)) return imagePath;
  return `./${imagePath.replace(/^\.\//, '')}`;
}

/** 层坐标系：stage=true 为舞台顶层（含 contain 居中偏移）；false 为头层子元素（相对头层左上角） */
interface Frame {
  origin: LivePuppetRegion;
  stage: boolean;
}

const STAGE_FRAME: Frame = { origin: { x: 0, y: 0, width: 0, height: 0 }, stage: true };

/** 眼睑贴片：元素 = 皮肤切片（lidRegion）与整图 1:1 对齐（复用 cropStyle 这条已验证的对齐路径），
 *  再用 transform 纵向拉伸 ky 倍并上移到眼盒——不用 background-size 放大（★ 实测：background-size 纵向放大
 *  后 Chromium 的 background-position 偏移与手算不符，贴片内容跑到鼻梁；transform 走合成路径，精确）。
 *  落下动画 = 同一 transform 里的 scaleY 系数（drop 0→1，origin 顶边）。 */
function lidTransform(eye: LivePuppetRegion, lid: LivePuppetRegion, scale: number, drop: number): string {
  const kx = eye.width / lid.width;
  const ky = eye.height / lid.height;
  // 切片以顶边中心为原点放大：横向对齐眼盒中心（dx），纵向顶边对齐眼盒顶（dy）
  const dx = ((eye.x + eye.width / 2) - (lid.x + lid.width / 2)) * scale;
  const dy = (eye.y - lid.y) * scale; // 皮肤切片在眼盒下方 → 负值上移（★ 首版符号写反，贴片被推到脸颊上）
  const d = Math.max(0, Math.min(1, drop));
  return `translate(${dx.toFixed(3)}px, ${dy.toFixed(3)}px) scale(${kx.toFixed(4)}, ${(ky * d).toFixed(4)})`;
}
/** 闭眼过渡：帧循环按 200ms 包络驱动，这里只做帧间平滑（40ms） */
const LASH_TRANSITION = 'transform 40ms linear, opacity 40ms linear';

export class PoseLiveRenderer implements PetAvatarRenderer {
  private readonly options: PoseLiveRendererOptions;
  private host: RendererHost;
  private manifestValue: PetAvatarManifest | null = null;
  private config: LivePuppetConfig | null = null;
  private current: PetActionState | null = null;
  private displayBox: { width: number; height: number };
  private rootHandle: LiveLayerHandle | null = null;
  private baseHandle: LiveLayerHandle | null = null;
  private headHandle: LiveLayerHandle | null = null;
  private readonly blinkHandles: Array<{ lid: LiveLayerHandle; lash: LiveLayerHandle; zone: { region: LivePuppetRegion; lidRegion?: LivePuppetRegion; closedScale: number } }> = [];
  private videoHandle: { src: string; el: unknown; play(): Promise<void>; pause(): void; detach(): void } | null = null;
  private frameId: number | null = null;
  private lastFrameT: number | null = null;
  /** 指针视差平滑值（缓动收敛，防跳变） */
  private parallax = { x: 0, y: 0 };
  private blinkNextAt = 0;
  private blinkStart: number | null = null;
  private bounceStart: number | null = null;
  private bounceImpact = 0;
  private activeState: LivePuppetState | null = null;
  devWatermark = false;

  constructor(options: PoseLiveRendererOptions) {
    this.options = options;
    this.host = options.host;
    this.displayBox = { ...options.displayBox };
  }

  get manifest(): PetAvatarManifest | null {
    return this.manifestValue;
  }

  async load(manifest: PetAvatarManifest): Promise<void> {
    if (manifest.renderer !== 'pose-live') throw new PetRendererError('NO_MANIFEST', `renderer 不是 pose-live：${manifest.renderer}`);
    if (manifest.livePuppet === undefined) throw new PetRendererError('NO_MANIFEST', "renderer='pose-live' 缺少 livePuppet 配置");
    this.dispose();
    this.manifestValue = manifest;
    this.config = manifest.livePuppet;
    this.current = null;
    this.activeState = null;
    this.blinkStart = null;
    this.bounceStart = null;
    this.parallax = { x: 0, y: 0 };
    this.lastFrameT = null;
    if (manifest.licenseScope === 'DEV_ONLY_NON_COMMERCIAL') {
      this.host.setDevBadge('DEV-ASSET-ONLY · gemini-astral 原型（原创角色，仅研究）');
      this.devWatermark = true;
    } else {
      this.host.setDevBadge(null);
      this.devWatermark = false;
    }
    this.buildLayers(normalizeHref(this.config.imagePath));
    this.host.applyLayout({ offsetX: 0, offsetY: 0, width: manifest.width, height: manifest.height });
    const initial = stateOf(this.config, manifest.defaultAction) ?? DEFAULT_STATE as unknown as LivePuppetState;
    this.activeState = initial;
    this.scheduleNextBlink(this.time(), initial);
    this.startFrame();
  }

  /** 显示盒变化（petScale 变更）：重算 contain-fit 几何并对既有层全量重写样式。 */
  applyDisplayBox(box: { width: number; height: number }): void {
    if (this.config === null) {
      this.displayBox = { ...box };
      return;
    }
    if (Math.abs(box.width - this.displayBox.width) < 0.5 && Math.abs(box.height - this.displayBox.height) < 0.5) return;
    this.displayBox = { ...box };
    this.buildLayerStyles(normalizeHref(this.config.imagePath));
  }

  /** 组装分层（load 与 applyDisplayBox 共用几何计算；工厂按 spec 幂等创建/更新）。 */
  private buildLayers(href: string): void {
    const config = this.config;
    if (config === null) return;
    const factory = this.options.layerFactory;
    const head = config.layers.find((layer) => layer.parallax) ?? null;
    if (this.rootHandle === null) {
      this.rootHandle = factory({ id: 'root', kind: 'root', parent: 'stage', style: this.rootStyle() });
      this.videoHandle = {
        src: href,
        el: this.rootHandle.el,
        play: async () => undefined,
        pause: () => undefined,
        detach: () => this.rootHandle?.detach?.(),
      };
      this.host.mountVideo(this.videoHandle);
      this.host.showVideo(this.videoHandle);
    }
    if (this.baseHandle === null) {
      this.baseHandle = factory({ id: 'base', kind: 'base', parent: 'root', imageSrc: href, style: this.baseStyle() });
    }
    if (this.headHandle === null && head !== null) {
      this.headHandle = factory({ id: 'head', kind: 'head', parent: 'root', style: {} });
    }
    if (this.blinkHandles.length === 0) {
      for (const [index, zone] of (head !== null ? config.blinkZones : []).entries()) {
        const lid = factory({ id: `lid:${index}`, kind: 'lid', parent: 'head', style: {} });
        const lash = factory({ id: `lash:${index}`, kind: 'lash', parent: 'head', style: {} });
        this.blinkHandles.push({ lid, lash, zone: { region: zone.region, lidRegion: zone.lidRegion, closedScale: zone.closedScale } });
      }
    }
    this.buildLayerStyles(href);
  }

  /** 按当前 displayBox 重写全部层样式（几何单点：geometryOf） */
  private buildLayerStyles(href: string): void {
    const config = this.config;
    if (config === null) return;
    const g = geometryOf(config, this.displayBox);
    const url = `url("${href}")`;
    const head = config.layers.find((layer) => layer.parallax) ?? null;
    const childFrame: Frame = head === null
      ? STAGE_FRAME
      : { origin: head.region, stage: false };
    const headStyle = head === null ? null : this.cropStyle(g, url, head.region, STAGE_FRAME, {
      transformOrigin: '50% 100%',
      maskRepeat: 'no-repeat',
      ...(head.featherBottomPx > 0
        ? {
            maskImage: `linear-gradient(to bottom, #000 calc(100% - ${head.featherBottomPx}px), transparent 100%)`,
            webkitMaskImage: `linear-gradient(to bottom, #000 calc(100% - ${head.featherBottomPx}px), transparent 100%)`,
          }
        : {}),
    });
    this.baseHandle?.setStyle(this.baseStyle());
    this.headHandle?.setStyle(headStyle ?? { display: 'none' });
    // 眼睑/睫线是头层的子元素：位置必须用**相对头层**的坐标（★ 首版误用舞台绝对坐标 → 被摆到头层框外
    // 并被遮罩吃掉，眨眼/闭眼全不可见），background 仍按整图绝对像素对齐（元素左上角 = 源图 (x,y) 像素）。
    for (const { lid, lash, zone } of this.blinkHandles) {
      lid.setStyle(this.lidStyle(g, url, zone.region, zone.lidRegion, childFrame));
      lash.setStyle(this.cropStyle(g, url, zone.region, childFrame, { transformOrigin: '50% 100%', opacity: '0', transition: LASH_TRANSITION }));
    }
  }

  /** 底图：真 <img>（object-fit: contain 铺满舞台盒，与 pose-skin 同一命中几何），供 alpha 探针采样 */
  private baseStyle(): Record<string, string> {
    return { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' };
  }

  /** 根层：铺满舞台盒（宿主 mount/show 管线控制 opacity） */
  private rootStyle(): Record<string, string> {
    return { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', transformOrigin: '50% 100%' };
  }

  /** 区域裁切层：与整图对齐的 background 裁切（像素级复用同一张源图）；位置按 frame（舞台顶层 / 头层子元素） */
  private cropStyle(g: Geometry, url: string, region: LivePuppetRegion, frame: Frame, extra: Record<string, string>): Record<string, string> {
    const ox = frame.stage ? g.offsetX : 0;
    const oy = frame.stage ? g.offsetY : 0;
    return {
      position: 'absolute',
      left: `${ox + (region.x - frame.origin.x) * g.scale}px`,
      top: `${oy + (region.y - frame.origin.y) * g.scale}px`,
      width: `${region.width * g.scale}px`,
      height: `${region.height * g.scale}px`,
      backgroundImage: url,
      backgroundSize: `${g.imgW}px ${g.imgH}px`,
      backgroundPosition: `${-region.x * g.scale}px ${-region.y * g.scale}px`,
      backgroundRepeat: 'no-repeat',
      pointerEvents: 'none',
      ...extra,
    };
  }

  /** 眼睑贴片层：见 lidTransform；无皮肤切片时退化为透明占位 */
  private lidStyle(g: Geometry, url: string, eye: LivePuppetRegion, lidRegion: LivePuppetRegion | undefined, frame: Frame): Record<string, string> {
    if (lidRegion === undefined) {
      // 无皮肤切片：退化为透明占位（睫毛压缩仍可见，观感降级；正式清单必须提供 lidRegion）
      return this.cropStyle(g, url, eye, frame, { opacity: '0' });
    }
    return {
      ...this.cropStyle(g, url, lidRegion, frame, {}),
      // 眼周处在刘海投影下（参考色偏暗紫），纯肤色贴片会显得「一块亮」：叠一层自上而下渐隐的紫阴影（多背景，渐变在上）
      backgroundImage: `linear-gradient(rgba(96, 64, 128, 0.52), rgba(96, 64, 128, 0.16) 55%, rgba(96, 64, 128, 0.04)), ${url}`,
      // ★ 不加圆角/遮罩：切片元素本身只有几 px 高，46%/52% 椭圆再经 scale 拉伸 3× 后上下边缘变成大弧
      //   → 眼盒上下沿露出（owner 二次验收截图：眉毛带 + 虹膜下半可见）。纯皮肤矩形与眼周同色，直边不可见。
      transformOrigin: '50% 0%', // 顶边中心：scale 不改变顶边落点
      transition: LASH_TRANSITION,
      transform: lidTransform(eye, lidRegion, g.scale, 0),
      opacity: '0',
    };
  }

  async play(action: PetActionState, opts?: PlayOptions): Promise<void> {
    if (this.manifestValue === null || this.config === null) throw new PetRendererError('NO_MANIFEST', '未装载 manifest');
    if (this.current === action && opts?.force !== true) return;
    const entry = this.manifestValue.actions.find((item) => item.actionState === action);
    if (entry === undefined) throw new PetRendererError('ACTION_NOT_IN_MANIFEST', `pose-live 缺少动作：${action}`);
    this.current = action;
    const state = stateOf(this.config, action) ?? DEFAULT_STATE as unknown as LivePuppetState;
    const previous = this.activeState;
    this.activeState = state;
    const t = this.time();
    if (state.bounce > 0 && previous !== state) {
      this.bounceStart = t;
      this.bounceImpact = state.bounce;
    }
    if (!state.eyesClosed) this.scheduleNextBlink(t, state);
  }

  currentAction(): PetActionState | null {
    return this.current;
  }

  /**
   * V2-P2-11D：静态分层图没有播放过程，也没有「播完」语义——诚实的空实现，
   * 永不上报结束信号（同 PoseSkinRenderer 口径），绝不触发剧本续播。
   */
  onEnded(_handler: () => void): void {
    /* 静态分层无播放过程，无结束信号 */
  }

  /** 一次性 Q 弹姿态曲线（拖拽/落定手感复用；与 WebM/精灵同一接口）。 */
  squashPoseAt(tMs: number, impact = 1): SquashPose {
    return squashAt(tMs, impact);
  }

  dispose(): void {
    this.stopFrame();
    if (this.videoHandle !== null) this.host.detachVideo(this.videoHandle);
    this.videoHandle = null;
    this.rootHandle = null;
    this.baseHandle = null;
    this.headHandle = null;
    this.blinkHandles.length = 0;
    this.manifestValue = null;
    this.config = null;
    this.current = null;
    this.activeState = null;
  }

  // ───────────────────────── 帧循环（呼吸/视差/眨眼/Q 弹） ─────────────────────────

  private time(): number {
    return this.options.now?.() ?? performance.now();
  }

  private schedule(cb: (t: number) => void): number {
    return this.options.scheduleFrame(cb);
  }

  private cancel(id: number): void {
    this.options.cancelFrame(id);
  }

  private startFrame(): void {
    if (this.frameId !== null) return;
    this.frameId = this.schedule(this.tick);
  }

  private stopFrame(): void {
    if (this.frameId !== null) {
      this.cancel(this.frameId);
      this.frameId = null;
    }
  }

  private tick = (): void => {
    this.frameId = null;
    const t = this.time();
    const dt = this.lastFrameT === null ? 16 : Math.min(Math.max(t - this.lastFrameT, 1), 100);
    this.lastFrameT = t;
    if (this.config !== null && this.rootHandle !== null) {
      this.stepBreath(t);
      this.stepParallax(dt);
      this.stepBlink(t);
      this.stepBounce(t);
    }
    this.frameId = this.schedule(this.tick);
  };

  /** 呼吸：整体 scaleY 微缩（锚点脚底，scaleX 体积近似守恒） */
  private stepBreath(t: number): void {
    if (this.rootHandle === null) return;
    const breath = this.activeState?.breath ?? DEFAULT_STATE.breath;
    const phase = (t % breath.periodMs) / breath.periodMs;
    const scaleY = 1 + breath.amplitude * Math.sin(2 * Math.PI * phase);
    const scaleX = 1 / scaleY;
    this.rootHandle.setStyle({ transform: `scale(${scaleX.toFixed(5)}, ${scaleY.toFixed(5)})` });
  }

  /** 指针视差：头层平移 + 微倾，指数缓动收敛（无指针时回到居中） */
  private stepParallax(dt: number): void {
    if (this.headHandle === null) return;
    const head = this.config?.layers.find((layer) => layer.parallax) ?? null;
    if (head === null) return;
    const raw = this.options.pointer?.() ?? null;
    const targetX = raw === null ? 0 : Math.min(Math.max(raw.x, -1), 1);
    const targetY = raw === null ? 0 : Math.min(Math.max(raw.y, -1), 1);
    const ease = 1 - Math.exp(-dt / 140);
    this.parallax.x += (targetX - this.parallax.x) * ease;
    this.parallax.y += (targetY - this.parallax.y) * ease;
    const dx = this.parallax.x * head.parallaxMaxPx;
    // 呼吸浮动：与 root 缩放同相位（吸气 scaleY>1 时头微升），让呼吸有「头身联动」而非整体缩放
    const breath = this.activeState?.breath ?? DEFAULT_STATE.breath;
    const lift = Math.sin(2 * Math.PI * ((this.time() % breath.periodMs) / breath.periodMs)) * head.breathLiftPx;
    const dy = this.parallax.y * head.parallaxMaxPx * 0.6 - lift;
    const deg = this.parallax.x * head.tiltMaxDeg;
    this.headHandle.setStyle({ transform: `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) rotate(${deg.toFixed(3)}deg)` });
  }

  private scheduleNextBlink(t: number, state: LivePuppetState): void {
    const jitter = 0.65 + (this.options.rng ?? Math.random)() * 0.7;
    this.blinkNextAt = t + state.blinkIntervalMs * jitter;
    this.blinkStart = null;
  }

  /** 眨眼：所有眼区同步（同一调度），lid 盖眼 + lash 压睫线；常闭眼时保持闭合。 */
  private stepBlink(t: number): void {
    const config = this.config;
    const state = this.activeState;
    if (config === null || state === null) return; // load 前不会进帧循环（tick 已保证），这里只做类型收窄
    const closed = state.eyesClosed === true;
    const zones = this.blinkHandles;
    if (zones.length === 0) return;
    const g0 = geometryOf(config, this.displayBox);
    if (closed || !state.blink) {
      for (const { lid, lash, zone } of zones) {
        lid.setStyle(this.lidFrameStyle(zone, g0, closed ? 1 : 0));
        lash.setStyle({ transform: `scaleY(${closed ? zone.closedScale : 1})`, opacity: closed ? '1' : '0' });
      }
      if (closed) this.blinkStart = null;
      return;
    }
    if (this.blinkStart === null && t >= this.blinkNextAt) this.blinkStart = t;
    if (this.blinkStart === null) {
      for (const { lid, lash, zone } of zones) {
        lid.setStyle(this.lidFrameStyle(zone, g0, 0));
        lash.setStyle({ transform: 'scaleY(1)', opacity: '0' });
      }
      return;
    }
    const p = (t - this.blinkStart) / state.blinkDurationMs;
    if (p >= 1) {
      this.scheduleNextBlink(t, state);
      for (const { lid, lash, zone } of zones) {
        lid.setStyle(this.lidFrameStyle(zone, g0, 0));
        lash.setStyle({ transform: 'scaleY(1)', opacity: '0' });
      }
      return;
    }
    const firstZone = zones[0];
    if (firstZone === undefined) return; // 上面已保证非空；noUncheckedIndexedAccess 收窄
    const closedScale = firstZone.zone.closedScale;
    // 眨眼包络：闭合 35% / 停留 30% / 睁开 35%（★ 首版 45/15/40 在 150ms 下闭合只停 1 帧，视觉是「闪一下」）
    const scaleY = p < 0.35
      ? 1 - (1 - closedScale) * (p / 0.35)
      : p < 0.65
        ? closedScale
        : closedScale + (1 - closedScale) * ((p - 0.65) / 0.35);
    // 眼睑落下进度 = 睫线压缩进度（闭合度 0→1）；闭合时 scaleY(1) 盖满眼盒，睁眼时 scaleY(0)
    const lidDrop = 1 - (scaleY - closedScale) / (1 - closedScale);
    for (const { lid, lash, zone } of zones) {
      lid.setStyle(this.lidFrameStyle(zone, g0, lidDrop));
      lash.setStyle({ transform: `scaleY(${scaleY.toFixed(4)})`, opacity: '1' });
      void zone;
    }
  }

  /** 眼睑帧样式：drop=0 完全睁眼（透明 + scaleY 0），drop=1 闭合（不透明 + 落满眼盒） */
  private lidFrameStyle(zone: { region: LivePuppetRegion; lidRegion?: LivePuppetRegion }, g: Geometry, drop: number): Record<string, string> {
    const opacity = drop > 0 ? '1' : '0';
    if (zone.lidRegion === undefined) return { opacity }; // 无皮肤切片：只控透明度（退化路径）
    const d = Math.max(0, Math.min(1, drop));
    return { opacity, transform: lidTransform(zone.region, zone.lidRegion, g.scale, d) };
  }

  /** 一次性 Q 弹：复用 squashAt 阻尼振荡经宿主 applySquash（与 WebM/精灵同一手感接口） */
  private stepBounce(t: number): void {
    if (this.bounceStart === null) return;
    const tb = t - this.bounceStart;
    if (tb > 900) {
      this.bounceStart = null;
      this.host.applySquash({ scaleX: 1, scaleY: 1 });
      return;
    }
    const pose: SquashPose = squashAt(tb, this.bounceImpact);
    this.host.applySquash(pose);
  }
}
