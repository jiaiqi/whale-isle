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
import { PetRendererError, type RendererHost } from './types';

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
}

/** noUncheckedIndexedAccess：样式索引访问统一走守卫 */
function st(layer: LayerRecord | undefined, key: string): string {
  return layer?.style[key] ?? '';
}

function makeFactory() {
  const layers = new Map<string, LayerRecord>();
  const order: string[] = [];
  const factory: LiveLayerFactory = (spec: LiveLayerSpec): LiveLayerHandle => {
    const record: LayerRecord = { spec, style: { ...spec.style }, writes: 1 };
    layers.set(spec.id, record);
    order.push(spec.id);
    return {
      el: { tag: spec.id },
      setStyle(style) {
        Object.assign(record.style, style);
        record.writes += 1;
      },
      detach() { /* 宿主 dispose 走 detachVideo，这里无需动作 */ },
    };
  };
  return { factory, layers, order };
}

function makeHost() {
  const calls: string[] = [];
  const poses: Array<{ scaleX: number; scaleY: number }> = [];
  const host: RendererHost = {
    mountVideo: (handle) => calls.push(`mount:${handle.src}`),
    showVideo: (handle) => calls.push(`show:${handle.src}`),
    hideVideo: (handle) => calls.push(`hide:${handle.src}`),
    detachVideo: (handle) => calls.push(`detach:${handle.src}`),
    setDevBadge: (text) => calls.push(`badge:${text ?? ''}`),
    applyLayout: () => calls.push('layout'),
    applySquash: (pose) => { calls.push('squash'); poses.push({ ...pose }); },
  };
  return { host, calls, poses };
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
    expect(num(st(base, 'left'))).toBeCloseTo(OFFSET_X, 1);
    expect(num(st(base, 'top'))).toBeCloseTo(0, 1);
    expect(num(st(base, 'width'))).toBeCloseTo(IMG_W, 1);
    expect(st(base, 'backgroundSize')).toBe(`${IMG_W}px 260px`);
    const head = r.layers.get('head');
    expect(num(st(head, 'left'))).toBeCloseTo(OFFSET_X + 170 * SCALE, 1);
    expect(num(st(head, 'top'))).toBeCloseTo(25 * SCALE, 1);
    expect(st(head, 'maskImage')).toContain('calc(100% - 24px)');
    // 眼区：与整图同一坐标系对齐（同一 backgroundSize，位移 = -region*scale）
    const lash = r.layers.get('lash:0');
    expect(st(lash, 'backgroundSize')).toBe(`${IMG_W}px 260px`);
    expect(num(st(lash, 'backgroundPosition').split(' ')[0] ?? '0')).toBeCloseTo(-344 * SCALE, 1);
    // 眼睑切片：拉伸铺满眼盒（backgroundSize 纵向 = 整图高 × ky）
    const lid = r.layers.get('lid:0');
    expect(st(lid, 'opacity')).toBe('0');
    expect(num(st(lid, 'backgroundSize').split(' ')[1] ?? '0')).toBeCloseTo(260 * (98 / 80), 1);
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
    for (let i = 0; i < 16; i += 1) {
      r.clock.advance(33);
      const m = /scaleY\(([-0-9.]+)\)/.exec(st(r.layers.get('lash:0'), 'transform'));
      const v = m?.[1] === undefined ? 1 : Number(m[1]);
      if (v < minScaleY) {
        minScaleY = v;
        lidOpacityAtMin = st(r.layers.get('lid:0'), 'opacity');
      }
    }
    expect(minScaleY).toBeCloseTo(0.1, 2);
    expect(lidOpacityAtMin).toBe('1');
    // 两眼同步
    expect(st(r.layers.get('lash:1'), 'transform')).toBe(st(r.layers.get('lash:0'), 'transform'));
    r.clock.advance(300);
    expect(st(r.layers.get('lash:0'), 'transform')).toBe('scaleY(1)');
    expect(st(r.layers.get('lid:0'), 'opacity')).toBe('0');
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
    expect(num(st(r.layers.get('base'), 'left'))).toBeCloseTo((800 - imgW2) / 2, 1);
    expect(num(st(r.layers.get('head'), 'left'))).toBeCloseTo((800 - imgW2) / 2 + 170 * scale2, 1);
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
