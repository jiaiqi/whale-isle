import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import manifestFixture from '../fixtures/blue-whale-maid.manifest.json';
import { describe, expect, it } from 'vitest';
import { PetAvatarManifestSchema, type PetAvatarManifest } from '@workbench/shared-protocol';
import { computeFootlineLayout, resolveMirrorAllowed, toPlayableAmbientClip, WebmVideoRenderer } from './webm-renderer';
import { squashAt } from './squash';
import { PetRendererError, type RendererHost, type VideoFactory, type VideoHandle } from './types';

/** [SIMULATION] T-M1-01 门禁：状态切换零黑帧时序 / DEV 水印挂载 / 脚底对齐 / Q 弹 */

const MANIFEST: PetAvatarManifest = PetAvatarManifestSchema.parse(manifestFixture);

// ---- 测试替身 ----
class FakeVideo implements VideoHandle {
  readonly playCalls: Array<{ loop: boolean; rate: number }> = [];
  paused = false;
  detached = false;
  /** V2-P2-11D：模拟播放器真实结束信号（DOM 原生 ended 事件） */
  private endedHandlers: Array<() => void> = [];
  constructor(
    readonly src: string,
    private readonly fail: boolean,
  ) {}
  play(loop: boolean, rate: number): Promise<void> {
    this.playCalls.push({ loop, rate });
    return this.fail ? Promise.reject(new Error('decode error')) : Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
  detach(): void {
    this.detached = true;
  }
  onEnded(handler: () => void): void {
    this.endedHandlers.push(handler);
  }
  /** 手动触发「这一段真的播完了」 */
  emitEnded(): void {
    const pending = this.endedHandlers;
    this.endedHandlers = [];
    for (const handler of pending) handler();
  }
  /** 已绑定的结束回调数量 */
  get endedBoundCount(): number {
    return this.endedHandlers.length;
  }
}

class RecordingHost implements RendererHost {
  ops: string[] = [];
  badge: string | null = null;
  layout: Record<string, number> | null = null;
  squashes: Array<{ scaleX: number; scaleY: number }> = [];

  mountVideo(handle: VideoHandle): void {
    this.ops.push(`mount(${handle.src})`);
  }
  showVideo(handle: VideoHandle): void {
    this.ops.push(`show(${handle.src})`);
  }
  hideVideo(handle: VideoHandle): void {
    this.ops.push(`hide(${handle.src})`);
  }
  detachVideo(handle: VideoHandle): void {
    this.ops.push(`detach(${handle.src})`);
  }
  setDevBadge(text: string | null): void {
    this.badge = text;
    this.ops.push(text ? `badge(${text})` : 'badge(null)');
  }
  applyLayout(layout: { offsetX: number; offsetY: number; width: number; height: number }): void {
    this.layout = { ...layout };
    this.ops.push(`layout(${layout.offsetY})`);
  }
  applySquash(pose: { scaleX: number; scaleY: number }): void {
    this.squashes.push({ ...pose });
  }
}

function makeRenderer(manifest: PetAvatarManifest, failSrcs: string[] = []) {
  const host = new RecordingHost();
  const videos = new Map<string, FakeVideo>();
  const factory: VideoFactory = (src) => {
    const video = new FakeVideo(src, failSrcs.includes(src));
    videos.set(src, video);
    return video;
  };
  const renderer = new WebmVideoRenderer({ host, videoFactory: factory, squash: { amplitude: 0.28 } });
  // 默认 rng=0：加权选片确定性命中首段（避免 Math.random 的测试抖动）
  const load = (m: PetAvatarManifest = manifest) => renderer.load(m, { rng: () => 0 });
  return { host, videos, renderer, load };
}

// ---- 零黑帧与切换状态机 ----
describe('WebmVideoRenderer 零黑帧切换', () => {
  it('时序：mount → play 可展示 → show(new) → hide(old) → detach(old)，全程不空屏', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST);
    await load();
    host.ops = [];
    await renderer.play('idle');
    expect(renderer.currentAction()).toBe('idle');
    const showIdx = host.ops.indexOf('show(webm/daiji-huxi-xiuxian.webm)');
    expect(showIdx).toBeGreaterThan(-1);
    // 首切无旧画面：show 之后不得再出现 hide/detach 旧片的黑洞期
    expect(host.ops.slice(0, showIdx).some((op) => op.startsWith('hide('))).toBe(false);
    // 第二次切换：严格 show(new) 先于 hide(old)（交叉淡入），且 detach 在 hide 之后
    await renderer.play('rage_spray');
    const showRage = host.ops.indexOf('show(webm/jingyu-tu-paopao-texiao.webm)');
    const hideIdle = host.ops.indexOf('hide(webm/daiji-huxi-xiuxian.webm)');
    const detachIdle = host.ops.indexOf('detach(webm/daiji-huxi-xiuxian.webm)');
    expect(showRage).toBeGreaterThan(-1);
    expect(hideIdle).toBeGreaterThan(showRage);
    expect(detachIdle).toBeGreaterThan(hideIdle);
  });

  it('新片加载失败：旧画面原样保留（不黑屏），报 CLIP_LOAD_FAILED', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST, ['webm/qingkuai-yaobaiwu.webm']);
    await load();
    await renderer.play('idle');
    host.ops = [];
    await expect(renderer.play('sing_stage')).rejects.toMatchObject({
      code: 'CLIP_LOAD_FAILED',
    } satisfies Partial<PetRendererError>);
    // 失败后：备用片被撤下，旧 idle 未被动过
    expect(host.ops.some((op) => op.startsWith('detach(webm/qingkuai-yaobaiwu.webm)'))).toBe(true);
    expect(host.ops.some((op) => op.startsWith('hide(webm/daiji-huxi-xiuxian.webm)'))).toBe(false);
    expect(renderer.currentAction()).toBe('idle');
  });

  it('同动作短路（循环片段不重切）；force 强制重切', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST);
    await load();
    await renderer.play('idle');
    const opsAfterFirst = host.ops.length;
    await renderer.play('idle');
    expect(host.ops.length).toBe(opsAfterFirst);
    await renderer.play('idle', { force: true });
    expect(host.ops.length).toBeGreaterThan(opsAfterFirst);
  });

  it('切换互斥：上一次切换未完成时并发 play 报 SWITCH_IN_PROGRESS', async () => {
    const host = new RecordingHost();
    let releaseSlow: () => void = () => undefined;
    const slowFactory: VideoFactory = (src): VideoHandle =>
      src === 'webm/pangxie-zoulu.webm'
        ? {
            src,
            play: () =>
              new Promise<void>((resolve) => {
                releaseSlow = resolve;
              }),
            pause: () => {},
            detach: () => {},
          }
        : new FakeVideo(src, false);
    const renderer = new WebmVideoRenderer({ host, videoFactory: slowFactory });
    await renderer.load(MANIFEST);
    await renderer.play('idle');
    const pending = renderer.play('walk');
    await expect(renderer.play('rage_spray')).rejects.toMatchObject({
      code: 'SWITCH_IN_PROGRESS',
    } satisfies Partial<PetRendererError>);
    releaseSlow();
    await pending;
    expect(renderer.currentAction()).toBe('walk');
  });

  it('未登记动作 / 未装载清单 / 缺工厂 → 专属错误码', async () => {
    const { renderer, host, load } = makeRenderer(MANIFEST);
    await expect(renderer.play('idle')).rejects.toMatchObject({ code: 'NO_MANIFEST' } satisfies Partial<PetRendererError>);
    await load();
    await expect(renderer.play('sleep_mute')).rejects.toMatchObject({
      code: 'ACTION_NOT_IN_MANIFEST',
    } satisfies Partial<PetRendererError>);
    const noFactory = new WebmVideoRenderer({ host });
    await expect(noFactory.load(MANIFEST).then(() => noFactory.play('idle'))).rejects.toMatchObject({
      code: 'NO_FACTORY',
    } satisfies Partial<PetRendererError>);
  });

  it('清单运行期二次校验：非法 renderer 拒绝装载', async () => {
    const { renderer } = makeRenderer(MANIFEST);
    await expect(
      renderer.load({ ...MANIFEST, renderer: 'gif' } as unknown as PetAvatarManifest),
    ).rejects.toBeTruthy();
  });

  it('加权选片：rng=0 命中首段，rng≈1 命中尾段（rage 0.7/0.3）', async () => {
    const { renderer, videos, load } = makeRenderer(MANIFEST);
    await load();
    await renderer.play('rage_spray');
    expect(videos.get('webm/jingyu-tu-paopao-texiao.webm')?.playCalls).toHaveLength(1);
    const host2 = new RecordingHost();
    const renderer2 = new WebmVideoRenderer({ host: host2, videoFactory: (src) => new FakeVideo(src, false) });
    await renderer2.load(MANIFEST, { rng: () => 0.99 });
    await renderer2.play('rage_spray');
    expect(host2.ops).toContain('show(webm/yong-jingyu-weiba-paidadi.webm)');
  });

  it('浮点兜底：roll 恰好漏过全部权重段时取末段（rng()=1, 0.1+0.2 浮点）', async () => {
    const floatManifest: PetAvatarManifest = PetAvatarManifestSchema.parse({
      ...MANIFEST,
      actions: [
        {
          actionState: 'rage_spray',
          clips: [
            { clipId: 'f-a', webmPath: 'webm/f-a.webm', weight: 0.1 },
            { clipId: 'f-b', webmPath: 'webm/f-b.webm', weight: 0.2 },
          ],
        },
      ],
    });
    const { host, load } = makeRenderer(floatManifest);
    await load(floatManifest);
    const renderer = new WebmVideoRenderer({ host, videoFactory: (src) => new FakeVideo(src, false) });
    await renderer.load(floatManifest, { rng: () => 1 }); // roll = 1×0.30000000000000004，扣减后仍 >0
    await renderer.play('rage_spray');
    expect(host.ops).toContain('show(webm/f-b.webm)'); // 命中末段兜底
  });

  it('加权退化为顺序：权重全 0 命中首段；load 可换装新工厂', async () => {
    const zeroWeight: PetAvatarManifest = PetAvatarManifestSchema.parse({
      ...MANIFEST,
      actions: [
        {
          actionState: 'rage_spray',
          clips: [
            { clipId: 'a', webmPath: 'webm/a.webm', weight: 0 },
            { clipId: 'b', webmPath: 'webm/b.webm', weight: 0 },
          ],
        },
      ],
    });
    const { host, renderer, load } = makeRenderer(zeroWeight);
    await load(zeroWeight);
    await renderer.play('rage_spray');
    expect(host.ops).toContain('show(webm/a.webm)');
    // load 时可注入新工厂（opts.videoFactory 分支）：工厂优先级 load > 构造器
    // 用 canary 证明新工厂已生效——新工厂对 a.webm 注入加载失败
    await renderer.load(zeroWeight, {
      videoFactory: (src) => new FakeVideo(src, src === 'webm/a.webm'),
      rng: () => 0,
    });
    await expect(renderer.play('rage_spray', { force: true })).rejects.toMatchObject({
      code: 'CLIP_LOAD_FAILED',
    } satisfies Partial<PetRendererError>);
    expect(renderer.currentAction()).toBe('rage_spray'); // 失败后旧画面保留
  });

  it('DEV 素材缺省署名：徽标仅含红线前缀', async () => {
    const noAttribution: PetAvatarManifest = PetAvatarManifestSchema.parse({
      ...MANIFEST,
      attribution: '',
    });
    const { host, load } = makeRenderer(noAttribution);
    await load(noAttribution);
    expect(host.badge).toBe('[DEV-ASSET-ONLY] 非商用素材');
  });

  it('dispose 在无在飞画面时安全（幂等）', async () => {
    const { renderer } = makeRenderer(MANIFEST);
    await renderer.load(MANIFEST);
    renderer.dispose();
    renderer.dispose(); // 二次 dispose 不抛
    expect(renderer.currentAction()).toBeNull();
  });

  it('dispose：暂停并撤离当前画面，状态清空', async () => {
    const { host, renderer } = makeRenderer(MANIFEST);
    await renderer.load(MANIFEST);
    await renderer.play('idle');
    renderer.dispose();
    expect(renderer.currentAction()).toBeNull();
    expect(renderer.manifest).toBeNull();
    expect(host.ops).toContain('detach(webm/daiji-huxi-xiuxian.webm)');
  });
});

// ---- DEV 水印（素材红线） ----
describe('DEV_ONLY_NON_COMMERCIAL 水印', () => {
  it('DEV 素材自动挂 [DEV-ASSET-ONLY] 徽标并带署名', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST);
    await load();
    expect(renderer.devWatermark).toBe(true);
    expect(host.badge).toContain('[DEV-ASSET-ONLY]');
    expect(host.badge).toContain('@ZipZipPipe');
  });

  it('COMMERCIAL_READY 素材不挂徽标', async () => {
    const commercial: PetAvatarManifest = PetAvatarManifestSchema.parse({
      ...MANIFEST,
      licenseScope: 'COMMERCIAL_READY',
    });
    const { host, renderer } = makeRenderer(commercial);
    await renderer.load(commercial, { rng: () => 0 });
    expect(renderer.devWatermark).toBe(false);
    expect(host.badge).toBeNull();
  });
});

// ---- 脚底基准线对齐 ----
describe('脚底基准线对齐', () => {
  it('纯函数：脚底线落点 = 基线 - 帧高×ratio', () => {
    expect(computeFootlineLayout(800, 360, 0.5)).toMatchObject({ offsetY: 620 });
    expect(computeFootlineLayout(800, 360, 1)).toMatchObject({ offsetY: 440 }); // 完全贴底
    expect(computeFootlineLayout(800, 360, 0.92, 20)).toMatchObject({ offsetY: Math.round(780 - 331.2) });
  });

  it('load 时按清单自动应用布局', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST);
    await load();
    expect(host.layout).toMatchObject({ offsetY: Math.round(360 - 331.2), height: 360 });
  });
});

// ---- Q 弹挤压形变 ----
describe('Q 弹挤压形变（Squash & Stretch）', () => {
  it('落地瞬间压扁、体积近似守恒', () => {
    const pose = squashAt(0, 1);
    expect(pose.scaleY).toBeCloseTo(1 - 0.28, 5);
    expect(pose.scaleX * pose.scaleY).toBeCloseTo(1, 5);
  });

  it('阻尼回弹收敛到 (1,1)；impact=0 恒等；强度截断至 3', () => {
    const rest = squashAt(1500, 1);
    expect(Math.abs(rest.scaleY - 1)).toBeLessThan(0.01);
    expect(squashAt(0, 0)).toEqual({ scaleX: 1, scaleY: 1 });
    // 负 t 视作 0
    expect(squashAt(-5, 1)).toEqual(squashAt(0, 1));
    // 强度上限 3（超重落地也只压到 1-3×amplitude）
    expect(squashAt(0, 5).scaleY).toBeCloseTo(1 - 0.28 * 3, 5);
  });

  it('渲染器透传 Q 弹参数与宿主', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST);
    await load();
    const pose = renderer.squashPoseAt(0, 2);
    expect(pose.scaleY).toBeCloseTo(1 - 0.56, 5);
    host.applySquash(pose);
    expect(host.squashes).toHaveLength(1);
  });
});

describe('playClip 单条预览（T-M5-16）', () => {
  it('零黑帧链路直播指定 clip；预览不污染槽位（后续 play 正常接管）', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST);
    await load();
    await renderer.play('idle');
    host.ops = [];
    await renderer.playClip({ clipId: 'ambient-x', webmPath: 'webm/ambient-x.webm', loop: false, playbackRate: 1, fps: 24, weight: 5 });
    expect(host.ops[0]).toBe('mount(webm/ambient-x.webm)');
    expect(host.ops).toContain('show(webm/ambient-x.webm)');
    expect(host.ops.some((op) => op.startsWith('hide('))).toBe(true); // 旧画面交叉淡出
    expect(renderer.currentAction()).toBe('idle'); // 槽位未被污染
    host.ops = [];
    await renderer.play('walk', { force: true });
    const walkShow = host.ops.find((op) => op.startsWith('show('));
    expect(walkShow).toBeDefined(); // 接管正常（walk 片上屏）
  });

  it('剧本通道传入 action → 片段归属该语义槽位（V2-P2-11E）', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST);
    await load();
    await renderer.play('idle');
    await renderer.playClip(
      { clipId: 'sleep-start', webmPath: 'webm/sleep-start.webm', loop: false, playbackRate: 1, fps: 24, weight: 1 },
      'sleep_mute',
    );
    // 归属生效：activeAction 变成 sleep_mute（否则醒来后 idle 会被「同动作短路」吃掉）
    expect(renderer.currentAction()).toBe('sleep_mute');
    expect(host.ops).toContain('show(webm/sleep-start.webm)');
  });

  it('加载失败：CLIP_PLAY_FAILED + 旧画面保留（detach 失败备片，绝不空屏）', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST, ['webm/ambient-bad.webm']);
    await load();
    await renderer.play('idle');
    host.ops = [];
    await expect(
      renderer.playClip({ clipId: 'bad', webmPath: 'webm/ambient-bad.webm', loop: false, playbackRate: 1, fps: 24, weight: 1 }),
    ).rejects.toMatchObject({ code: 'CLIP_PLAY_FAILED' });
    expect(host.ops).toContain('detach(webm/ambient-bad.webm)');
    expect(host.ops.some((op) => op.startsWith('hide('))).toBe(false); // 旧画面未被隐藏
  });

  /**
   * ★ V2-P2-11Y **改既有语义**（原用例名「switching 中静默让位（不抛错）」）：
   *   旧行为 = 上一条还没切完就到的请求被**静默丢弃** → 主人点了没反应，程序还不报错。
   *   新行为 = **接管并播**（队列串行；残留的 switching 视为「上一轮已失效」而复位接管）。
   *   回退成本 = 还原 `playClipNow` 里的 `if (this.switching) this.switching = false;`。
   */
  it('★ switching 残留时接管并播（不再静默丢弃请求）', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST);
    await load();
    await renderer.play('idle');
    host.ops = [];
    // 借内部状态直接置 switching=true（测试同包白盒）——模拟「上一轮因清单重载而没复位」
    (renderer as unknown as { switching: boolean }).switching = true;
    await expect(
      renderer.playClip({ clipId: 'x', webmPath: 'webm/x.webm', loop: true, playbackRate: 1, fps: 24, weight: 1 }),
    ).resolves.toBeUndefined();
    // ★ 必须真的播了（旧行为会静默吞掉这条 → 桌宠毫无反应）
    expect(host.ops).toContain('show(webm/x.webm)');
  });

  it('★ 连着两次 playClip（不等前一个）→ 两条都播，一个请求都不丢', async () => {
    const { host, renderer, load } = makeRenderer(MANIFEST);
    await load();
    await renderer.play('idle');
    host.ops = [];
    const first = renderer.playClip({ clipId: 'a', webmPath: 'webm/a.webm', loop: false, playbackRate: 1, fps: 24, weight: 1 });
    const second = renderer.playClip({ clipId: 'b', webmPath: 'webm/b.webm', loop: false, playbackRate: 1, fps: 24, weight: 1 });
    await Promise.all([first, second]);
    // ★ 旧行为（静默丢弃）下第二条根本不会播 → 这条断言本身就是**反向对照**
    expect(host.ops).toContain('show(webm/a.webm)');
    expect(host.ops).toContain('show(webm/b.webm)');
  });

  it('dispose 会使在途加载退出并 detach 备片，且复位 switching 允许新角色继续播放', async () => {
    const host = new RecordingHost();
    let finishSlow!: () => void;
    const renderer = new WebmVideoRenderer({
      host,
      videoFactory: (src) => ({
        src,
        play: () => src.includes('daiji')
          ? new Promise<void>((resolve) => { finishSlow = resolve; })
          : Promise.resolve(),
        pause: () => undefined,
        detach: () => undefined,
      }),
    });
    await renderer.load(MANIFEST);
    const first = renderer.play('idle');
    renderer.dispose();
    await renderer.load(MANIFEST);
    await expect(renderer.play('rage_spray')).resolves.toBeUndefined();
    finishSlow();
    await first;
    expect(host.ops).toContain('detach(webm/daiji-huxi-xiuxian.webm)');
    expect(renderer.currentAction()).toBe('rage_spray');
  });
});

/**
 * [SIMULATION] V2-P2-11D 真实 ended 事件（dsh-pet 第 10 项）：
 * 一次性片段播完时上报；循环片段不绑定；退场元素与迟到事件一律丢弃。
 */
describe('WebmVideoRenderer 真实 ended 事件（V2-P2-11D）', () => {
  const endedManifest: PetAvatarManifest = PetAvatarManifestSchema.parse({
    ...manifestFixture,
    actions: [
      { actionState: 'idle', clips: [{ clipId: 'idle-01', webmPath: 'webm/idle-one.webm', loop: false }] },
      { actionState: 'walk', clips: [{ clipId: 'walk-01', webmPath: 'webm/walk-one.webm', loop: false }] },
      { actionState: 'rage_spray', clips: [{ clipId: 'rage-01', webmPath: 'webm/rage-one.webm', loop: true }] },
    ],
  });

  it('一次性片段播完 → 上报 onEnded（真实结束信号，不是定时器猜时长）', async () => {
    const { renderer, videos, load } = makeRenderer(endedManifest);
    await load(endedManifest);
    const seen: string[] = [];
    renderer.onEnded?.(() => seen.push('ended'));
    await renderer.play('idle');
    videos.get('webm/idle-one.webm')?.emitEnded();
    expect(seen).toEqual(['ended']);
  });

  it('循环片段不绑定结束信号（loop 没有「播完」语义）', async () => {
    const { renderer, videos, load } = makeRenderer(endedManifest);
    await load(endedManifest);
    const seen: string[] = [];
    renderer.onEnded?.(() => seen.push('ended'));
    await renderer.play('rage_spray');
    expect(videos.get('webm/rage-one.webm')?.endedBoundCount).toBe(0);
    videos.get('webm/rage-one.webm')?.emitEnded();
    expect(seen).toEqual([]);
  });

  it('纪律① 只认前台：退场元素的残留结束信号被丢弃', async () => {
    const { renderer, videos, load } = makeRenderer(endedManifest);
    await load(endedManifest);
    const seen: string[] = [];
    renderer.onEnded?.(() => seen.push('ended'));
    await renderer.play('idle');
    await renderer.play('walk'); // idle 退场
    videos.get('webm/idle-one.webm')?.emitEnded(); // 迟到的残留信号
    expect(seen).toEqual([]);
    videos.get('webm/walk-one.webm')?.emitEnded();
    expect(seen).toEqual(['ended']);
  });

  it('纪律③ 世代号：dispose（角色切换/清单重载）后的迟到事件被丢弃', async () => {
    const { renderer, videos, load } = makeRenderer(endedManifest);
    await load(endedManifest);
    const seen: string[] = [];
    renderer.onEnded?.(() => seen.push('ended'));
    await renderer.play('idle');
    renderer.dispose();
    videos.get('webm/idle-one.webm')?.emitEnded();
    expect(seen).toEqual([]);
  });

  it('playClip 单条预览路径同样绑定真实结束信号', async () => {
    const { renderer, videos, load } = makeRenderer(endedManifest);
    await load(endedManifest);
    const seen: string[] = [];
    renderer.onEnded?.(() => seen.push('ended'));
    await renderer.playClip({
      clipId: 'preview-1',
      webmPath: 'webm/preview-one.webm',
      loop: false,
      playbackRate: 1,
      fps: 24,
      weight: 1,
    });
    videos.get('webm/preview-one.webm')?.emitEnded();
    expect(seen).toEqual(['ended']);
  });

  it('未订阅时播完不抛错（能力可选）', async () => {
    const { renderer, videos, load } = makeRenderer(endedManifest);
    await load(endedManifest);
    await renderer.play('idle');
    expect(() => videos.get('webm/idle-one.webm')?.emitEnded()).not.toThrow();
  });
});

/** [SIMULATION] V2-P2-11B 禁镜像闸门：异色瞳角色不得被运行时 scaleX(-1) 镜像 */
describe('resolveMirrorAllowed（禁镜像闸门，AND 语义）', () => {
  it('缺省一律允许镜像 → 既有 114 条 clip 与既有清单行为完全不变', () => {
    expect(resolveMirrorAllowed(null, null)).toBe(true);
    expect(resolveMirrorAllowed(undefined, undefined)).toBe(true);
    expect(resolveMirrorAllowed({}, {})).toBe(true);
    expect(resolveMirrorAllowed({ mirrorAllowed: true }, { mirrorAllowed: true })).toBe(true);
  });

  it('角色级 false 一票否决：片段级无法解禁', () => {
    expect(resolveMirrorAllowed({ mirrorAllowed: false }, null)).toBe(false);
    expect(resolveMirrorAllowed({ mirrorAllowed: false }, { mirrorAllowed: true })).toBe(false);
    expect(resolveMirrorAllowed({ mirrorAllowed: false }, {})).toBe(false);
  });

  it('片段级 false 可单独收紧某条 clip', () => {
    expect(resolveMirrorAllowed({}, { mirrorAllowed: false })).toBe(false);
    expect(resolveMirrorAllowed({ mirrorAllowed: true }, { mirrorAllowed: false })).toBe(false);
  });

  it('清单顶层挂 false 即禁全包镜像（不必逐条 clip 标注）', () => {
    const manifest = PetAvatarManifestSchema.parse({ ...manifestFixture, mirrorAllowed: false });
    expect(manifest.mirrorAllowed).toBe(false);
    expect(resolveMirrorAllowed(manifest, manifest.actions[0]?.clips[0])).toBe(false);
  });
});

// ───────────────────────── V2-P2-11V：氛围片段 → 可播放片段 ─────────────────────────

describe('toPlayableAmbientClip（氛围池片段补齐）', () => {
  it('补齐契约缺的播放字段：loop=false / playbackRate=1 / fps=24 / kind=ONE_SHOT', () => {
    const clip = { clipId: 'x', webmPath: 'assets/a/x.webm', category: '玩', weight: 18 };
    const playable = toPlayableAmbientClip(clip);
    expect(playable.clipId).toBe('x');
    expect(playable.webmPath).toBe('assets/a/x.webm');
    expect(playable.category).toBe('玩');
    expect(playable.loop).toBe(false);
    expect(playable.playbackRate).toBe(1);
    expect(playable.fps).toBe(24);
    expect(playable.kind).toBe('ONE_SHOT');
  });

  it('权重线性换算 0..100 → 0..1（含边界裁剪）', () => {
    expect(toPlayableAmbientClip({ clipId: 'a', webmPath: 'a', category: '玩', weight: 0 }).weight).toBe(0);
    expect(toPlayableAmbientClip({ clipId: 'a', webmPath: 'a', category: '玩', weight: 18 }).weight).toBeCloseTo(0.18, 10);
    expect(toPlayableAmbientClip({ clipId: 'a', webmPath: 'a', category: '玩', weight: 100 }).weight).toBe(1);
    // 越界值裁剪进区间，不外溢
    expect(toPlayableAmbientClip({ clipId: 'a', webmPath: 'a', category: '玩', weight: 140 }).weight).toBe(1);
    expect(toPlayableAmbientClip({ clipId: 'a', webmPath: 'a', category: '玩', weight: -5 }).weight).toBe(0);
  });

  it('不擅自设片段级 mirrorAllowed：镜像策略归角色级一票否决（AND 语义）', () => {
    const playable = toPlayableAmbientClip({ clipId: 'a', webmPath: 'a', category: '玩', weight: 10 });
    expect(playable.mirrorAllowed).toBeUndefined();
  });

  it('真实随包小鲸清单：75 条氛围片段逐条换算，且不与正式槽位重名', () => {
    // ★ 用**真实随包清单**（不是精简 fixture）——这正是空闲链要播的那 75 条
    const bundled = PetAvatarManifestSchema.parse(
      JSON.parse(
        readFileSync(
          join(dirname(fileURLToPath(import.meta.url)), '../assets/blue-whale-maid/manifest.json'),
          'utf8',
        ),
      ),
    );
    const ambient = bundled.ambientPool;
    expect(ambient.length).toBe(75);
    const slotClipIds = new Set(bundled.actions.flatMap((action) => action.clips.map((clip) => clip.clipId)));
    for (const clip of ambient) {
      const playable = toPlayableAmbientClip(clip);
      expect(playable.clipId).toBe(clip.clipId);
      expect(playable.webmPath).toBe(clip.webmPath);
      expect(playable.weight).toBeCloseTo(Math.min(1, Math.max(0, clip.weight / 100)), 10);
      expect(playable.kind).toBe('ONE_SHOT');
      // 氛围片段与正式槽位的片段不重名（否则提升成槽位时会撞 clipId）
      expect(slotClipIds.has(clip.clipId)).toBe(false);
    }
  });
});
