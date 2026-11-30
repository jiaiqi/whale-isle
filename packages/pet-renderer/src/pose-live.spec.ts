/**
 * PoseLiveRenderer（V2-P2-12A）：分层几何、呼吸、眨眼调度、指针视差、状态切换与 Q 弹、
 * 诚实边界（无 ended / 未注册动作报错）。
 *
 * 测试策略：渲染器只做几何计算与调度，DOM 经 LiveLayerFactory 注入——
 * 这里用录制型 Fake（记录 spec 顺序 + 每次样式写入）与注入时钟/帧调度驱动，
 * 不碰真实 DOM，全部断言可确定性复算。
 */
import { describe, expect, it, vi } from 'vitest';
import { PetAvatarManifestSchema, type LivePuppetConfig } from '@workbench/shared-protocol';
import { PoseLiveRenderer, type LiveLayerFactory, type LiveLayerHandle, type LiveLayerSpec } from './pose-live';
import { PetRendererError, type RendererHost, type VideoHandle } from './types';

const HREF = './assets/gemini-astral/gemini-astral-anchor-live.png';

const MANIFEST = PetAvatarManifestSchema.parse({
  petId: 'gemini-astral-proto',
  renderer: 'pose-live',
  licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
  attribution: 'Owner 委托生成原创角色（研究原型）',
  width: 400,
  height: 260,
  footlineRatio: 0.971,
  mirrorAllowed: false,
  defaultAction: 'idle',
  actions: [
    { actionState: 'idle', clips: [{ clipId: 'idle', webmPath: 'assets/x/anchor.png' }] },
    { actionState: 'happy_maid', clips: [{ clipId: 'happy_maid', webmPath: 'assets/x/anchor.png' }] },
    { actionState: 'sleep_mute', clips: [{ clipId: 'sleep_mute', webmPath: 'assets/x/anchor.png' }] },
  ],
  livePuppet: {
    imagePath: 'assets/gemini-astral/gemini-astral-anchor-live.png',
    imageWidth: 1024,
    imageHeight: 1536,
    layers: [
      { id: 'head', region: { x: 170, y: 25, width: 680, height: 560 }, parallax: true, parallaxMaxPx: 3, tiltMaxDeg: 1.2, featherBottomPx: 24 },
    ],
    blinkZones: [
      { region: { x: 344, y: 376, width: 114, height: 98 }, lidRegion: { x: 344, y: 296, width: 114, height: 80 }, closedScale: 0.1 },
      { region: { x: 530, y: 368, width: 114, height: 98 }, lidRegion: { x: 530, y: 288, width: 114, height: 80 }, closedScale: 0.1 },
    ],
    states: {
      idle: { breath: { periodMs: 4200, amplitude: 0.008 }, blink: true, blinkIntervalMs: 4200, blinkDurationMs: 200 },
      happy_maid: { breath: { periodMs: 3400, amplitude: 0.012 }, blink: true, blinkIntervalMs: 3200, blinkDurationMs: 130, bounce: 0.3 },
      sleep_mute: { breath: { periodMs: 6000, amplitude: 0.005 }, blink: false, eyesClosed: true },
    },
    calibrationNote: '单次目测标定（测试夹具）',
  },
});

/** 测试夹具已保证 livePuppet 存在（Schema 上是 optional，这里收窄一次） */
const LIVE = MANIFEST.livePuppet as LivePuppetConfig;

interface LayerRecord {
  spec: LiveLayerSpec;
  style: Record<string, string>;
  writes: number;
  detached: boolean;
}

/** noUncheckedIndexedAccess：样式索引访问统一走守卫 */
function st(layer: LayerRecord | undefined, key: string): string {
  return layer?.style[key] ?? '';
}

function makeFactory() {
  const layers = new Map<string, LayerRecord>();
  const order: string[] = [];
  const factory: LiveLayerFactory = (spec: LiveLayerSpec): LiveLayerHandle => {
    const record: LayerRecord = { spec, style: { ...spec.style }, writes: 1, detached: false };
    layers.set(spec.id, record);
    order.push(spec.id);
    return {
      el: { tag: spec.id },
      setStyle(style) {
        Object.assign(record.style, style);
        record.writes += 1;
      },
      detach() { record.detached = true; },
    };
  };
  return { factory, layers, order };
}

function makeHost() {
  const calls: string[] = [];
  const poses: Array<{ scaleX: number; scaleY: number }> = [];
  let mountedHandle: VideoHandle | null = null;
  const host: RendererHost = {
    mountVideo: (handle) => { calls.push(`mount:${handle.src}`); mountedHandle = handle; },
    showVideo: (handle) => calls.push(`show:${handle.src}`),
    hideVideo: (handle) => calls.push(`hide:${handle.src}`),
    detachVideo: (handle) => calls.push(`detach:${handle.src}`),
    setDevBadge: (text) => calls.push(`badge:${text ?? ''}`),
    applyLayout: () => calls.push('layout'),
    applySquash: (pose) => { calls.push('squash'); poses.push({ ...pose }); },
  };
  return { host, calls, poses, mountedHandle: () => mountedHandle };
}

function makeClock() {
  let t = 0;
  let nextId = 1;
  const frameCbs = new Map<number, (t: number) => void>();
  return {
    now: () => t,
    scheduleFrame(cb: (t: number) => void): number {
      const id = nextId;
      nextId += 1;
      frameCbs.set(id, cb);
      return id;
    },
    cancelFrame(id: number): void { frameCbs.delete(id); },
    /** 以固定步长推进时钟并逐帧回调（帧与帧之间清空重挂，模拟 rAF） */
    advance(ms: number, step = 33): void {
      const steps = Math.ceil(ms / step);
      for (let i = 0; i < steps; i += 1) {
        t += step;
        const cbs = [...frameCbs.values()];
        frameCbs.clear();
        for (const cb of cbs) cb(t);
      }
    },
    pendingCount: () => frameCbs.size,
  };
}

function makeRenderer(overrides?: { pointer?: () => { x: number; y: number } | null; rng?: () => number }) {
  const factoryBundle = makeFactory();
  const hostBundle = makeHost();
  const clock = makeClock();
  const renderer = new PoseLiveRenderer({
    host: hostBundle.host,
    layerFactory: factoryBundle.factory,
    displayBox: { width: 400, height: 260 },
    pointer: overrides?.pointer,
    now: clock.now,
    scheduleFrame: clock.scheduleFrame,
    cancelFrame: clock.cancelFrame,
    rng: overrides?.rng ?? (() => 0),
  });
  return { renderer, clock, layers: factoryBundle.layers, order: factoryBundle.order, ...hostBundle };
}

/** contain-fit 几何期望值（400×260 舞台盒，1024×1536 源图） */
const SCALE = 260 / 1536;
const IMG_W = 1024 * SCALE;
const OFFSET_X = (400 - IMG_W) / 2;

function num(px: string): number {
  return Number.parseFloat(px);
}

describe('PoseLiveRenderer（V2-P2-12A 分层 2D 原型）', () => {
  it('load：按 root→base→head→lid/lash 顺序建层，几何为 contain-fit 且眼区随头层对齐', async () => {
    const r = makeRenderer();
    await r.renderer.load(MANIFEST);
    expect(r.order).toEqual(['root', 'base', 'head', 'lid:0', 'lash:0', 'lid:1', 'lash:1']);
    expect(r.renderer.manifest).toBe(MANIFEST);
    expect(r.renderer.devWatermark).toBe(true);
    const base = r.layers.get('base');
    // 底图必须是真 <img>（宿主 alpha 探针只认 video/canvas/img 像素 → 穿透/拖拽/右键全靠它）
    expect(base?.spec.imageSrc).toBe(HREF);
    expect(st(base, 'objectFit')).toBe('contain');
    expect(st(base, 'width')).toBe('100%');
    const head = r.layers.get('head');
    expect(num(st(head, 'left'))).toBeCloseTo(OFFSET_X + 170 * SCALE, 1);
    expect(num(st(head, 'top'))).toBeCloseTo(25 * SCALE, 1);
    expect(st(head, 'maskImage')).toContain('calc(100% - 24px)');
    expect(st(head, 'maskRepeat')).toBe('no-repeat');
    // 眼区：与整图同一坐标系对齐（同一 backgroundSize，位移 = -region*scale）
    const lash = r.layers.get('lash:0');
    expect(st(lash, 'backgroundSize')).toBe(`${IMG_W}px 260px`);
    expect(num(st(lash, 'backgroundPosition').split(' ')[0] ?? '0')).toBeCloseTo(-344 * SCALE, 1);
    // ★ 子元素相对头层定位（首版误用舞台绝对坐标 → 被摆到头层框外、被遮罩吃掉，眨眼/闭眼全不可见）
    expect(num(st(lash, 'left'))).toBeCloseTo((344 - 170) * SCALE, 3);
    expect(num(st(lash, 'top'))).toBeCloseTo((376 - 25) * SCALE, 3);
    // 眼睑贴片：元素 = 皮肤切片（lidRegion (344,296,114,80)）与整图 1:1 对齐，再用 transform 拉伸 ky=98/80 并上移到眼盒
    //（★ 不用 background-size 放大：实测纵向放大后 Chromium 的 background-position 偏移与手算不符，贴片跑到鼻梁）
    const lid = r.layers.get('lid:0');
    expect(st(lid, 'opacity')).toBe('0');
    expect(st(lid, 'backgroundSize')).toBe(`${IMG_W}px 260px`); // 与 lash 同一条 1:1 对齐路径
    expect(num(st(lid, 'left'))).toBeCloseTo((344 - 170) * SCALE, 3);
    expect(num(st(lid, 'top'))).toBeCloseTo((296 - 25) * SCALE, 3); // 元素本身落在皮肤切片处
    expect(num(st(lid, 'width'))).toBeCloseTo(114 * SCALE, 2);
    expect(num(st(lid, 'height'))).toBeCloseTo(80 * SCALE, 2);
    expect(st(lid, 'transformOrigin')).toBe('50% 0%'); // 从上往下落下
    expect(st(lid, 'borderRadius')).toBe(''); // ★ 无圆角：几 px 高的切片加椭圆再拉伸 3× 会让眼盒上下沿露出
    // 睁眼：translateY(-(376-296)*SCALE) scaleY(0) → 贴片收在眼盒顶边
    const lidTf = /translate\(([-0-9.]+)px, ([-0-9.]+)px\) scale\(([0-9.]+), ([0-9.]+)\)/.exec(st(lid, 'transform'));
    expect(lidTf).not.toBeNull();
    expect(num(lidTf?.[1] ?? '99')).toBeCloseTo(0, 3); // 切片与眼盒同心（测试清单 lid 与 eye 同宽）
    expect(num(lidTf?.[2] ?? '0')).toBeCloseTo((376 - 296) * SCALE, 3); // 眼盒在切片上方 → 负值上移
    expect(num(lidTf?.[3] ?? '0')).toBe(1); // kx = 114/114
    expect(num(lidTf?.[4] ?? '1')).toBe(0); // 睁眼：scaleY 0
    // 宿主管线：根层经 mount/show 挂上舞台
    expect(r.calls).toContain(`mount:${HREF}`);
    expect(r.calls).toContain(`show:${HREF}`);
    expect(r.calls).toContain('layout');
    expect(r.clock.pendingCount()).toBe(1);
  });

  it('呼吸：scaleY 随周期正弦微缩，锚点脚底且体积近似守恒', async () => {
    const r = makeRenderer();
    await r.renderer.load(MANIFEST);
    r.clock.advance(1050, 35); // 1050/4200 = 相位 0.25 → sin=1 → scaleY=1.008
    const root = r.layers.get('root');
    expect(st(root, 'transform')).toBe(`scale(${(1 / 1.008).toFixed(5)}, ${(1.008).toFixed(5)})`);
    expect(st(root, 'transformOrigin')).toBe('50% 100%');
    r.clock.advance(1050, 35); // 相位 0.5 → sin≈0 → 回到 1
    expect(st(r.layers.get('root'), 'transform')).toBe('scale(1.00000, 1.00000)');
  });

  it('眨眼：按调度点触发（rng=0 → interval×0.65），lid 盖眼 + lash 压睫线，随后复原', async () => {
    const r = makeRenderer();
    await r.renderer.load(MANIFEST);
    r.clock.advance(2765); // 越过首次调度点 2730（blinkStart 落在首个 ≥2730 的帧）
    let minScaleY = 1;
    let lidOpacityAtMin = '';
    let lidDropAtMin = 0;
    for (let i = 0; i < 16; i += 1) {
      r.clock.advance(33);
      const m = /scaleY\(([-0-9.]+)\)/.exec(st(r.layers.get('lash:0'), 'transform'));
      const v = m?.[1] === undefined ? 1 : Number(m[1]);
      if (v < minScaleY) {
        minScaleY = v;
        lidOpacityAtMin = st(r.layers.get('lid:0'), 'opacity');
        lidDropAtMin = Number(/scale\([0-9.]+, ([0-9.]+)\)/.exec(st(r.layers.get('lid:0'), 'transform'))?.[1] ?? '0');
      }
    }
    expect(minScaleY).toBeCloseTo(0.1, 2);
    expect(lidOpacityAtMin).toBe('1');
    expect(lidDropAtMin).toBeCloseTo(98 / 80, 2); // 闭合最低点：眼睑落满（scaleY = ky = 98/80）
    // 两眼同步
    expect(st(r.layers.get('lash:1'), 'transform')).toBe(st(r.layers.get('lash:0'), 'transform'));
    r.clock.advance(300);
    expect(st(r.layers.get('lash:0'), 'transform')).toBe('scaleY(1)');
    expect(st(r.layers.get('lid:0'), 'opacity')).toBe('0');
    expect(/scale\([0-9.]+, 0(\.0+)?\)/.test(st(r.layers.get('lid:0'), 'transform'))).toBe(true); // 睁眼：眼睑收回顶部
  });

  it('指针视差：指数缓动收敛到目标（translate/rotate），无指针时回中', async () => {
    const r = makeRenderer({ pointer: () => ({ x: 0.5, y: -1 }) });
    await r.renderer.load(MANIFEST);
    r.clock.advance(1000, 50);
    const m = /translate\(([-0-9.]+)px, ([-0-9.]+)px\) rotate\(([-0-9.]+)deg\)/.exec(st(r.layers.get('head'), 'transform'));
    expect(m).not.toBeNull();
    expect(num(m?.[1] ?? '0')).toBeCloseTo(0.5 * 3, 1); // parallaxMaxPx=3
    expect(num(m?.[2] ?? '0')).toBeCloseTo(-1 * 3 * 0.6, 1); // y 幅度 0.6 倍
    expect(num(m?.[3] ?? '0')).toBeCloseTo(0.5 * 1.2, 1); // tiltMaxDeg=1.2
    // 撤掉指针 → 回中
    const r2 = makeRenderer({ pointer: () => null });
    await r2.renderer.load(MANIFEST);
    r2.clock.advance(1000, 50);
    expect(st(r2.layers.get('head'), 'transform')).toBe('translate(0.00px, 0.00px) rotate(0.000deg)');
  });

  it('呼吸浮动：head.breathLiftPx > 0 时头层 y 随呼吸相位正弦起伏（与 root 缩放同相位，吸气微升）', async () => {
    const lifted = PetAvatarManifestSchema.parse({
      ...structuredClone(MANIFEST),
      livePuppet: { ...structuredClone(LIVE), layers: LIVE.layers.map((layer, i) => (i === 0 ? { ...layer, breathLiftPx: 2 } : layer)) },
    });
    const r = makeRenderer({ pointer: () => null });
    await r.renderer.load(lifted);
    // 相位 0.25（sin=1）：root scaleY=1.008（吸气），头层上移 2px；相位 0.75（sin=-1）：头层下移 2px
    r.clock.advance(1050 + 16, 33);
    const up = /translate\(0\.00px, ([-0-9.]+)px\)/.exec(st(r.layers.get('head'), 'transform'));
    expect(num(up?.[1] ?? '0')).toBeCloseTo(-2, 1);
    const rootTf = /scale\(([0-9.]+), ([0-9.]+)\)/.exec(st(r.layers.get('root'), 'transform'));
    expect(num(rootTf?.[2] ?? '1')).toBeCloseTo(1.008, 2); // 同相位：头层上移时 root 正在吸气放大
    r.clock.advance(2100, 33);
    const down = /translate\(0\.00px, ([-0-9.]+)px\)/.exec(st(r.layers.get('head'), 'transform'));
    expect(num(down?.[1] ?? '0')).toBeCloseTo(2, 1);
  });

  it('状态切换：happy_maid 触发一次性 Q 弹（squashAt）并复位；sleep_mute 常闭眼且停眨眼', async () => {
    const r = makeRenderer();
    await r.renderer.load(MANIFEST);
    expect(r.renderer.currentAction()).toBeNull();
    await r.renderer.play('happy_maid');
    expect(r.renderer.currentAction()).toBe('happy_maid');
    r.clock.advance(33);
    expect(r.poses.length).toBeGreaterThan(0);
    expect(r.poses[0]?.scaleY).toBeLessThan(1); // 压扁起点
    r.clock.advance(1200);
    const last = r.poses[r.poses.length - 1];
    expect(last).toEqual({ scaleX: 1, scaleY: 1 }); // 阻尼收敛复位

    await r.renderer.play('sleep_mute');
    r.clock.advance(66);
    expect(st(r.layers.get('lid:0'), 'opacity')).toBe('1');
    expect(/scale\(1\.0000, 1\.2250\)/.test(st(r.layers.get('lid:0'), 'transform'))).toBe(true); // 常闭眼：眼睑落满（kx=1, ky=98/80）
    expect(st(r.layers.get('lash:0'), 'transform')).toBe('scaleY(0.1)');
    r.clock.advance(1000); // 睡眠中不再眨眼调度
    expect(st(r.layers.get('lid:0'), 'opacity')).toBe('1');
    expect(st(r.layers.get('lash:0'), 'transform')).toBe('scaleY(0.1)');
    // 呼吸切到 6000ms 慢周期（此刻相位非零点，幅度非 0）
    expect(st(r.layers.get('root'), 'transform')).not.toBe('scale(1.00000, 1.00000)');
  });

  it('诚实边界：未注册动作抛 ACTION_NOT_IN_MANIFEST；onEnded 永不上报', async () => {
    const r = makeRenderer();
    await r.renderer.load(MANIFEST);
    const ended = vi.fn();
    r.renderer.onEnded(ended);
    await expect(r.renderer.play('rage_spray')).rejects.toMatchObject({ code: 'ACTION_NOT_IN_MANIFEST' } satisfies Partial<PetRendererError>);
    await r.renderer.play('happy_maid');
    r.clock.advance(2000);
    expect(ended).not.toHaveBeenCalled();
  });

  it('applyDisplayBox：舞台盒变化后按新几何全量重写样式（petScale 联动）', async () => {
    const r = makeRenderer();
    await r.renderer.load(MANIFEST);
    const baseWritesBefore = r.layers.get('base')?.writes ?? 0;
    r.renderer.applyDisplayBox({ width: 400, height: 260 }); // 同尺寸 → 幂等跳过
    expect(r.layers.get('base')?.writes ?? 0).toBe(baseWritesBefore);
    r.renderer.applyDisplayBox({ width: 800, height: 520 });
    const scale2 = 520 / 1536;
    const imgW2 = 1024 * scale2;
    expect(num(st(r.layers.get('head'), 'left'))).toBeCloseTo((800 - imgW2) / 2 + 170 * scale2, 1);
    expect(num(st(r.layers.get('lash:0'), 'left'))).toBeCloseTo((344 - 170) * scale2, 2);
    expect(st(r.layers.get('base'), 'objectFit')).toBe('contain'); // 底图 <img> 永远铺满舞台盒
  });

  it('dispose：停帧 + 根层交还宿主 detach；重复 load 各自独立挂载', async () => {
    const r = makeRenderer();
    await r.renderer.load(MANIFEST);
    expect(r.clock.pendingCount()).toBe(1);
    r.renderer.dispose();
    expect(r.clock.pendingCount()).toBe(0);
    expect(r.calls.some((call) => call.startsWith('detach:'))).toBe(true);
    expect(r.renderer.manifest).toBeNull();
    // 重复 load：先 dispose 旧层再重建 → mount 两次、旧层 detach 一次
    const r2 = makeRenderer();
    await r2.renderer.load(MANIFEST);
    await r2.renderer.load(MANIFEST);
    expect(r2.calls.filter((call) => call.startsWith('mount:')).length).toBe(2);
    expect(r2.calls.filter((call) => call.startsWith('detach:')).length).toBe(1);
  });

  it('契约：renderer=pose-live 缺 livePuppet 时 Manifest Schema 拒绝（superRefine）', () => {
    const raw: Record<string, unknown> = { ...MANIFEST };
    delete raw.livePuppet;
    expect(PetAvatarManifestSchema.safeParse(raw).success).toBe(false);
  });

  it('契约：bubbleAnchor.headYRatio 可选，范围 [0.05, 0.65]（全身立绘头顶贴近画布顶，webm 不填默认 0.34）', () => {
    const withAnchor = PetAvatarManifestSchema.parse({ ...structuredClone(MANIFEST), bubbleAnchor: { headYRatio: 0.12 } });
    expect(withAnchor.bubbleAnchor?.headYRatio).toBe(0.12);
    expect(PetAvatarManifestSchema.parse(structuredClone(MANIFEST)).bubbleAnchor).toBeUndefined();
    expect(PetAvatarManifestSchema.safeParse({ ...structuredClone(MANIFEST), bubbleAnchor: { headYRatio: 0.01 } }).success).toBe(false);
    expect(PetAvatarManifestSchema.safeParse({ ...structuredClone(MANIFEST), bubbleAnchor: { headYRatio: 0.9 } }).success).toBe(false);
  });
});

describe('PoseLiveRenderer 分支补强（Gate 3 覆盖率）', () => {
  it('COMMERCIAL_READY：不挂 DEV 水印、徽标置空；imagePath 为 https 直链时原样透传', async () => {
    const comm = PetAvatarManifestSchema.parse({
      ...structuredClone(MANIFEST),
      licenseScope: 'COMMERCIAL_READY',
      livePuppet: { ...structuredClone(LIVE), imagePath: 'https://cdn.example/anchor.png' },
    });
    const r = makeRenderer();
    await r.renderer.load(comm);
    expect(r.renderer.devWatermark).toBe(false);
    expect(r.calls).toContain('badge:');
    expect(r.calls).toContain('mount:https://cdn.example/anchor.png'); // normalizeHref 透传远端直链
  });

  it('无视差层：只建 root/base，不建 head/眨眼层；帧循环正常运转', async () => {
    const flat = PetAvatarManifestSchema.parse({
      ...structuredClone(MANIFEST),
      livePuppet: {
        ...structuredClone(LIVE),
        layers: [{ id: 'torso', region: { x: 0, y: 0, width: 1024, height: 1536 }, parallax: false }],
        blinkZones: [],
      },
    });
    const r = makeRenderer();
    await r.renderer.load(flat);
    expect(r.order).toEqual(['root', 'base']);
    r.clock.advance(200);
    expect(st(r.layers.get('root'), 'transform')).not.toBe('');
    expect(r.renderer.currentAction()).toBeNull();
  });

  it('眨眼区缺 lidRegion：退化为眼区裁切占位（不拉伸）；blink=false 且非睡时保持睟眼', async () => {
    const nolid = PetAvatarManifestSchema.parse({
      ...structuredClone(MANIFEST),
      actions: [
        ...MANIFEST.actions,
        { actionState: 'thinking_tail_wag', clips: [{ clipId: 'thinking_tail_wag', webmPath: 'assets/x/anchor.png' }] },
      ],
      livePuppet: {
        ...structuredClone(LIVE),
        blinkZones: [{ region: { x: 344, y: 376, width: 114, height: 98 }, closedScale: 0.1 }],
        states: {
          ...LIVE.states,
          thinking_tail_wag: { breath: { periodMs: 4200, amplitude: 0.008 }, blink: false, eyesClosed: false },
        },
      },
    });
    const r = makeRenderer();
    await r.renderer.load(nolid);
    const lid = r.layers.get('lid:0');
    expect(st(lid, 'backgroundSize')).toBe(`${IMG_W}px 260px`); // 未拉伸（无切片可用）
    expect(st(lid, 'opacity')).toBe('0');
    await r.renderer.play('thinking_tail_wag');
    r.clock.advance(300);
    expect(st(r.layers.get('lid:0'), 'opacity')).toBe('0'); // 不眨眼也不闭眼
    expect(st(r.layers.get('lash:0'), 'transform')).toBe('scaleY(1)');
  });

  it('squashPoseAt 与宿主同一手感接口；load 前 applyDisplayBox 仅记录不崩溃', () => {
    const r = makeRenderer();
    expect(r.renderer.squashPoseAt(0, 1).scaleY).toBeLessThan(1);
    expect(r.renderer.squashPoseAt(10_000, 1)).toEqual({ scaleX: 1, scaleY: 1 });
    expect(() => r.renderer.applyDisplayBox({ width: 200, height: 130 })).not.toThrow();
    expect(r.calls.some((call) => call.startsWith('mount:'))).toBe(false);
  });

  it('交给宿主的 video handle：play/pause 为空操作，detach 转到根层句柄；缺 idle 状态时回落 DEFAULT_STATE', async () => {
    const r = makeRenderer();
    await r.renderer.load(MANIFEST);
    const handle = r.mountedHandle();
    expect(handle).not.toBeNull();
    await expect(handle?.play(true, 1)).resolves.toBeUndefined(); // 静态分层无「播放」语义：空操作
    expect(() => handle?.pause()).not.toThrow();
    const rootRecord = r.layers.get('root');
    expect(rootRecord?.detached).toBe(false);
    handle?.detach();
    expect(rootRecord?.detached).toBe(true); // detach 冒泡到根层句柄

    // states 无 idle 且 defaultAction 未在 states 登记 → stateOf 走 `states.idle ?? null` 的 null 分支
    //   → 呼吸/眨眼用 DEFAULT_STATE 不崩（契约注释承诺的缺省策略）
    const noIdle = PetAvatarManifestSchema.parse({
      ...structuredClone(MANIFEST),
      livePuppet: {
        ...structuredClone(LIVE),
        states: {
          happy_maid: { breath: { periodMs: 3000, amplitude: 0.02 }, blink: false, bounce: 0.3 },
        },
      },
      defaultAction: 'rage_spray',
    });
    const r2 = makeRenderer();
    await r2.renderer.load(noIdle);
    r2.clock.advance(33);
    const tfA = st(r2.layers.get('root'), 'transform');
    r2.clock.advance(1050);
    const tfB = st(r2.layers.get('root'), 'transform');
    expect(tfA).toMatch(/^scale\(/);
    expect(tfA).not.toBe(tfB); // DEFAULT_STATE 呼吸仍在跑，且不崩
    expect(st(r2.layers.get('lid:0'), 'opacity')).toBe('0');
  });

  it('play：idle 无 bounce 不触发 Q 弹；force 重播同动作不重复触发已收敛的弹', async () => {
    const r = makeRenderer();
    await r.renderer.load(MANIFEST);
    await r.renderer.play('idle');
    r.clock.advance(300);
    expect(r.poses.length).toBe(0); // bounce=0 → applySquash 不被调用
    await r.renderer.play('happy_maid');
    r.clock.advance(1000); // 弹已收敛复位（bounceStart 置空）
    const settled = r.poses.length;
    await r.renderer.play('happy_maid', { force: true });
    r.clock.advance(300);
    expect(r.poses.length).toBe(settled); // 同状态 force 重播不重复弹
  });

  it('归一化：相对路径去 ./ 前缀后统一加 ./（与 loadCharacterManifest 同约定）', async () => {
    const dotted = PetAvatarManifestSchema.parse({
      ...structuredClone(MANIFEST),
      livePuppet: { ...structuredClone(LIVE), imagePath: './assets/x/anchor.png' },
    });
    const r = makeRenderer();
    await r.renderer.load(dotted);
    expect(r.calls).toContain('mount:./assets/x/anchor.png');
  });
});
