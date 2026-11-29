/**
 * WebmVideoRenderer（T-M1-01）—— renderer: 'webm-alpha' 的第一方实现。
 *
 * 零黑帧切换时序（dsh-pet 双 `<video>` 交叉淡入概念）：
 *   mount(standby, 隐藏) → standby.play() 可展示 → show(standby) → hide(active) → detach(active)
 * 任何时刻舞台上都至少有一个可视画面；新片加载失败时旧画面原样保留。
 */
import { PetAvatarManifestSchema, type PetActionState, type PetAvatarClip, type PetAvatarManifest } from '@workbench/shared-protocol';
import {
  PetRendererError,
  type PlayOptions,
  type PetAvatarRenderer,
  type RendererHost,
  type VideoFactory,
  type VideoHandle,
} from './types';
import { squashAt, type SquashOptions, type SquashPose } from './squash';
import { createEndedDispatcher } from './ended';

/**
 * 氛围池片段（契约形状）—— `PetAvatarManifest['ambientPool'][number]`。
 */
export type AmbientManifestClip = PetAvatarManifest['ambientPool'][number];

/**
 * 氛围池片段 → **可直接播放**的片段（V2-P2-11V）。
 *
 * ★ 为什么需要：契约上 `ambientPool[]` 的字段比 `actions[].clips[]` **少**
 *   （没有 `loop` / `playbackRate` / `fps` / `kind` / `mirrorAllowed`）→ 不能直接喂给 `playClip`。
 *   V2-P2-11U（手动预览）与 V2-P2-11V（空闲链）都要用这条补齐规则 → **抽成纯函数，两处共用一份**
 *   （不各写一遍，避免两处补齐规则漂移）。
 *
 * ★ 权重换算：氛围权重是 **0..100**，槽位片段权重是 **0..1** → 线性除 100。
 *   不换算会让同一槽位内的挑选概率被整体放大 100 倍。
 *
 * ★ `kind: 'ONE_SHOT'`：氛围动作是一次性小动作，不循环（与「空闲随机播」的现状语义一致）。
 *
 * ★ **不设片段级 `mirrorAllowed`**：镜像策略由**角色级一票否决**决定（AND 语义，V2-P2-11B）。
 *   随包小鲸顶层**没有** `mirrorAllowed`（大肥鱼不是异色瞳角色，镜像不违反它的身份锁）→ 不擅自改变这一事实。
 */
export function toPlayableAmbientClip(clip: AmbientManifestClip): PetAvatarClip {
  return {
    ...clip,
    loop: false,
    playbackRate: 1,
    fps: 24,
    weight: Math.min(1, Math.max(0, clip.weight / 100)),
    kind: 'ONE_SHOT',
  };
}

/** 脚底基准线布局：把清单里的 footlineRatio 对到舞台基线 */
export function computeFootlineLayout(
  stageHeight: number,
  frameHeight: number,
  footlineRatio: number,
  baselineOffsetFromBottom = 0,
): { offsetX: number; offsetY: number; width: number; height: number } {
  const baselineY = stageHeight - baselineOffsetFromBottom;
  // 视频顶边位置 = 基线 - 帧内脚底线绝对高度
  const offsetY = baselineY - frameHeight * footlineRatio;
  return { offsetX: 0, offsetY: Math.round(offsetY), width: 0, height: frameHeight };
}

/**
 * 禁镜像闸门判定（V2-P2-11B）。
 *
 * AND 语义：角色级（清单）与片段级（clip）任一显式为 `false` 即禁止水平镜像；
 * 缺省视为允许镜像 → 既有 114 条 clip 与全部既有清单行为完全不变。
 *
 * ★ 异色瞳角色的硬约束：小星 Gemini 娘的「观察者左紫右金」异色瞳与不对称服装
 * 被运行时巡逻的 CSS `scaleX(-1)` 镜像会直接违反身份锁禁改项；
 * 角色级一票否决保证漏标某条 clip 也不会破功。
 */
export function resolveMirrorAllowed(
  manifest: { mirrorAllowed?: boolean } | null | undefined,
  clip: { mirrorAllowed?: boolean } | null | undefined,
): boolean {
  if (manifest?.mirrorAllowed === false) return false;
  if (clip?.mirrorAllowed === false) return false;
  return true;
}

export interface WebmRendererOptions {
  host: RendererHost;
  /** 缺省时 load() 报 NO_FACTORY（真实 DOM 工厂由 desktop-host 提供） */
  videoFactory?: VideoFactory;
  /** Q 弹参数（透传 squashAt） */
  squash?: SquashOptions;
}

export class WebmVideoRenderer implements PetAvatarRenderer {
  private manifestState: PetAvatarManifest | null = null;
  private factory: VideoFactory | null = null;
  private rng: () => number = Math.random;
  private active: VideoHandle | null = null;
  private activeAction: PetActionState | null = null;
  private switching = false;
  /**
   * 单条播放的**串行队列**（V2-P2-11Y）。
   *
   * ★ 为什么需要：旧实现里 `playClip` 开头是 `if (this.switching) return;` ——
   *   「上一条还没切完就再来一条」会被**静默丢弃**（主人点了没反应，程序不报错）。
   *   11W 的「连点两条，第二条必须替换第一条」因此**偶发失败**：
   *   第一条的 video 加载慢时，第二条正好撞进切换窗口 → 被吞 → 桌宠停在第一条。
   *   （11X 当时把偶发失败归因给「空闲链插播」，只对了一半 —— 真凶是这个静默丢弃。）
   *
   * ★ 改法：排队**串行**执行（后一条排到前一条之后），一个请求都不丢。
   */
  private clipQueue: Promise<unknown> = Promise.resolve();
  private loadEpoch = 0;
  private devWatermarkState = false;
  /** V2-P2-11D：「这一段真的播完了」事件分发（dsh-pet 第 10 项三条次序纪律）。 */
  private readonly ended = createEndedDispatcher();

  constructor(private readonly options: WebmRendererOptions) {}

  /** 订阅片段播完事件（V2-P2-11D）：一次性片段播完时上报，循环片段不触发。 */
  onEnded(handler: () => void): void {
    this.ended.subscribe(handler);
  }

  get manifest(): PetAvatarManifest | null {
    return this.manifestState;
  }

  get devWatermark(): boolean {
    return this.devWatermarkState;
  }

  currentAction(): PetActionState | null {
    return this.activeAction;
  }

  async load(
    manifest: PetAvatarManifest,
    opts?: { videoFactory?: VideoFactory; rng?: () => number },
  ): Promise<void> {
    // 契约二次校验：宿主/文件读入的清单不可信（运行期安全锁：只消费 Schema 校验过的配置）
    const validated: PetAvatarManifest = PetAvatarManifestSchema.parse(manifest);
    this.manifestState = validated;
    // 工厂优先级：load 注入 > 构造器注入
    if (opts?.videoFactory) {
      this.factory = opts.videoFactory;
    } else if (this.options.videoFactory) {
      this.factory = this.options.videoFactory;
    }
    if (opts?.rng) this.rng = opts.rng;

    // 素材红线：DEV 素材自动挂水印徽标并要求署名（dsh-pet 二创约定）
    this.devWatermarkState = validated.licenseScope === 'DEV_ONLY_NON_COMMERCIAL';
    if (this.devWatermarkState) {
      const attribution = validated.attribution.trim();
      this.options.host.setDevBadge(
        `[DEV-ASSET-ONLY] 非商用素材${attribution ? ` · ${attribution}` : ''}`,
      );
    } else {
      this.options.host.setDevBadge(null);
    }

    const layout = computeFootlineLayout(
      validated.height,
      validated.height,
      validated.footlineRatio,
    );
    this.options.host.applyLayout(layout);
  }

  /** 播放任意单条 clip（T-M5-16 动作库预览：ambient 池条目不在槽位内，走此 API）。
   *  与 play 同一条零黑帧链路；不传 action 时不写 activeAction（预览回落 idle 不受同动作短路影响）；
   *  剧本通道传 action → 片段归属该语义槽位（V2-P2-11E）。 */
  async playClip(clip: PetAvatarClip, action?: PetActionState): Promise<void> {
    // ★ V2-P2-11Y：排队串行，**不再静默丢弃**并发请求（见 clipQueue 注释）。
    //   前一个失败也不能卡住队列 → catch 后再挂链。
    const task = this.clipQueue.then(() => this.playClipNow(clip, action));
    this.clipQueue = task.then(() => undefined, () => undefined);
    return task;
  }

  /** 单条播放的实际执行（由 `clipQueue` 串行调用） */
  private async playClipNow(clip: PetAvatarClip, action?: PetActionState): Promise<void> {
    if (!this.factory) throw new PetRendererError('NO_FACTORY', '缺少 videoFactory（真实工厂由 desktop-host 注入）');
    // ★ 队列已保证串行 → 此刻 `switching` 为 true 只可能是**残留**
    //   （清单在切换途中被重载 → epoch 失效 → finally 没复位 switching，只有 dispose 会复位）。
    //   残留会让后续每一次播放都被当成「并发切换」而卡住 → 这里接管并复位。
    if (this.switching) this.switching = false;
    this.switching = true;
    const epoch = this.loadEpoch;
    const standby = this.factory(clip.webmPath);
    try {
      this.options.host.mountVideo(standby);
      await standby.play(clip.loop, clip.playbackRate);
      if (epoch !== this.loadEpoch) {
        this.options.host.detachVideo(standby);
        return;
      }
      this.options.host.showVideo(standby);
      if (this.active) {
        this.options.host.hideVideo(this.active);
        this.options.host.detachVideo(this.active);
      }
      this.active = standby;
      // V2-P2-11E：剧本片段要**归属到语义槽位**。否则 activeAction 停留在旧值，
      // 醒来后 safePlayAction('idle') 会被「同动作短路」吃掉 → 舞台卡在末帧回不到 idle。
      // 不传 action 时行为与既有单条预览**逐位不变**（不更新 activeAction/entry 缓存）。
      if (action !== undefined) this.activeAction = action;
      this.ended.bind(standby, {
        loop: clip.loop,
        isCurrentEpoch: () => epoch === this.loadEpoch,
        isFront: (h) => this.active === h,
      });
      // 单条预览不更新 activeAction/entry 缓存——后续 play(action) 正常接管
    } catch (error) {
      this.options.host.detachVideo(standby);
      if (epoch !== this.loadEpoch) return;
      // 加载失败保留旧画面（不黑屏）
      if (error instanceof Error) {
        throw new PetRendererError('CLIP_PLAY_FAILED', `片段播放失败：${clip.webmPath}（${error.message}）`);
      }
      throw new PetRendererError('CLIP_PLAY_FAILED', `片段播放失败：${clip.webmPath}`);
    } finally {
      if (epoch === this.loadEpoch) this.switching = false;
    }
  }

  async play(action: PetActionState, opts?: PlayOptions): Promise<void> {
    const manifest = this.manifestState;
    if (!manifest) throw new PetRendererError('NO_MANIFEST', '清单尚未装载（先调用 load）');
    if (!this.factory) throw new PetRendererError('NO_FACTORY', '缺少 videoFactory（真实工厂由 desktop-host 注入）');
    if (this.switching) {
      throw new PetRendererError('SWITCH_IN_PROGRESS', '上一次切换尚未完成，禁止并发切换');
    }
    // 同动作短路：循环片段无需重切（避免无谓的加载与闪动）
    if (action === this.activeAction && !opts?.force) return;

    const entry = manifest.actions.find((a) => a.actionState === action);
    if (!entry) throw new PetRendererError('ACTION_NOT_IN_MANIFEST', `清单未登记动作：${action}`);

    const clip = this.pickClip(entry.clips);
    this.switching = true;
    const epoch = this.loadEpoch;
    const standby = this.factory(clip.webmPath);
    try {
      this.options.host.mountVideo(standby);
      await standby.play(clip.loop, clip.playbackRate);
      if (epoch !== this.loadEpoch) {
        this.options.host.detachVideo(standby);
        return;
      }
      // —— 交叉淡入分界线：新画面可展示后才动旧画面（零黑帧承诺） ——
      this.options.host.showVideo(standby);
      if (this.active) {
        this.options.host.hideVideo(this.active);
        this.options.host.detachVideo(this.active);
      }
      this.active = standby;
      this.activeAction = action;
      this.ended.bind(standby, {
        loop: clip.loop,
        isCurrentEpoch: () => epoch === this.loadEpoch,
        isFront: (h) => this.active === h,
      });
    } catch (error) {
      // 加载失败：撤下备用画面，旧画面原样保留（不黑屏）
      this.options.host.detachVideo(standby);
      if (epoch !== this.loadEpoch) return;
      throw new PetRendererError(
        'CLIP_LOAD_FAILED',
        `片段加载失败：${clip.webmPath}（${error instanceof Error ? error.message : String(error)}）`,
      );
    } finally {
      if (epoch === this.loadEpoch) this.switching = false;
    }
  }

  /** 落地/被弹起时的 Q 弹姿态（由宿主在物理事件里驱动 t） */
  squashPoseAt(tMs: number, impact = 1): SquashPose {
    return squashAt(tMs, impact, this.options.squash);
  }

  dispose(): void {
    this.loadEpoch += 1;
    this.switching = false;
    this.ended.clear();
    if (this.active) {
      this.active.pause();
      this.options.host.detachVideo(this.active);
    }
    this.active = null;
    this.activeAction = null;
    this.manifestState = null;
  }

  private pickClip(clips: PetAvatarClip[]): PetAvatarClip {
    const first = clips[0];
    // 契约已保证 min(1) 片段；此处为直接调用方的防御兜底
    if (first === undefined) throw new PetRendererError('ACTION_NOT_IN_MANIFEST', '动作未配置任何片段');
    if (clips.length === 1) return first;
    const total = clips.reduce((sum, clip) => sum + clip.weight, 0);
    if (total <= 0) return first;
    let roll = this.rng() * total;
    for (const clip of clips) {
      roll -= clip.weight;
      if (roll <= 0) return clip;
    }
    // roll 初始 < total，逐段扣减后数学上必在末段前命中
    return clips[clips.length - 1]!;
  }
}

export function pickAmbient(
  manifest: PetAvatarManifest,
  rng: () => number = Math.random,
): { clipId: string; webmPath: string; category: string } {
  const pool = manifest.ambientPool.filter((c) => c.weight > 0);
  if (pool.length === 0) {
    const idle = manifest.actions.find((a) => a.actionState === manifest.defaultAction) ?? manifest.actions[0];
    const clip = idle?.clips[0];
    return { clipId: clip?.clipId ?? 'idle', webmPath: clip?.webmPath ?? '', category: 'idle' };
  }
  const total = pool.reduce((s, c) => s + c.weight, 0);
  let roll = rng() * total;
  for (const c of pool) {
    roll -= c.weight;
    if (roll <= 0) return { clipId: c.clipId, webmPath: c.webmPath, category: c.category };
  }
  // rng() < 1 数学保证 roll 在最后一项前必 ≤0，循环必返回
  const last = pool[pool.length - 1]!;
  return { clipId: last.clipId, webmPath: last.webmPath, category: last.category };
}
