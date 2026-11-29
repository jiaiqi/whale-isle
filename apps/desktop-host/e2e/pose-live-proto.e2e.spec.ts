/**
 * [E2E-HOST] V2-P2-12A：pose-live 分层 2D 原型——真实 Electron 冷启动验证。
 *
 * 验证内容（第一刀 + owner 反馈修复）：
 *   ① 真实用户路径：中控台 characterSelect('gemini-astral-proto') → pet 窗自动换装；
 *   ② 分层真的上屏：root/base/head/lid×2/lash×2 存在；底图是真 <img>（alpha 探针可回读）、
 *      头层在根容器内（随呼吸）、眼区是头层子元素（相对坐标）；
 *   ③ 程序动画真的在动：呼吸 transform 双采样不同、眨眼调度真实发生（lid opacity 1 + 落满）、
 *      sleep_mute 常闭眼路径可用（精确断言 + 截图）；
 *   ③b 真实指针交互：悬停视差响应、拖动改窗口位置、右键触发 openContextMenu；
 *   ④ 性能对照（同窗顺序采样）：小鲸 WebM（webm-alpha）vs pose-live 的 rAF FPS /
 *      JS heap / Renderer 进程 CPU（ps 采样），数字写入 artifacts 留证。
 *
 * 口径（诚实边界）：这是 [E2E-HOST]——真实 Electron 渲染链路 + 本机单采样对照，
 * 不是 [REAL-DEVICE] 长跑统计；CPU 为瞬时采样（ps %cpu 衰减均值），只作路线对照参考。
 * 隔离 userData（WHALE_USER_DATA_DIR 临时目录），不污染真实偏好。
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron, type ElectronApplication, type Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = join(here, '..');
const repoRoot = join(appRoot, '..', '..');
const require = createRequire(import.meta.url);
const electronBinary = require('electron') as string;
const mainEntry = join(appRoot, 'dist', 'main', 'index.js');
const artifactsDir = join(repoRoot, 'artifacts');
const userDataDir = join(tmpdir(), 'whale-isle-e2e-pose-live-proto');

interface DirectorProbe {
  directorBridge?: { characterSelect?: (id: string) => Promise<unknown> };
}

async function waitForWindow(app: ElectronApplication, urlPart: string, timeoutMs = 20_000): Promise<Page> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = app.windows().find((candidate) => candidate.url().includes(urlPart));
    if (found !== undefined) return found;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`未找到包含 ${urlPart} 的窗口`);
}

async function samplePerf(page: Page): Promise<{ fps: number; heapMb: number | null }> {
  return page.evaluate(async () => {
    const start = performance.now();
    let frames = 0;
    await new Promise<void>((resolve) => {
      const count = () => {
        frames += 1;
        if (performance.now() - start < 1200) requestAnimationFrame(count);
        else resolve();
      };
      requestAnimationFrame(count);
    });
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return { fps: Math.round((frames / 1.2) * 10) / 10, heapMb: mem ? Math.round((mem.usedJSHeapSize / 1048576) * 10) / 10 : null };
  });
}

/** Electron 主进程的 Renderer 子进程 CPU%（ps 瞬时采样，取最大值） */
async function rendererCpuPercent(app: ElectronApplication): Promise<number | null> {
  try {
    const mainPid = await app.evaluate(() => process.pid);
    const children = execSync(`pgrep -P ${mainPid} .`, { encoding: 'utf8' }).split('\n').filter((line) => line.trim() !== '');
    let max = 0;
    for (const pid of children) {
      const out = execSync(`ps -o %cpu=,command= -p ${pid.trim()}`, { encoding: 'utf8' }).trim();
      if (!out.includes('Renderer')) continue;
      const cpu = Number.parseFloat(out.split(' ')[0] ?? '0');
      if (Number.isFinite(cpu) && cpu > max) max = cpu;
    }
    return max;
  } catch {
    return null;
  }
}

describe('[E2E-HOST] V2-P2-12A pose-live 分层 2D 原型', () => {
  it('切到小星原型 → 分层上屏 + 程序动画在动 + FPS/heap/CPU 对照小鲸 WebM', { timeout: 240_000 }, async () => {
    rmSync(userDataDir, { recursive: true, force: true }); // 每次全新 userData：偏好残留会让基线角色变成小星
    mkdirSync(userDataDir, { recursive: true });
    mkdirSync(artifactsDir, { recursive: true });
    // 单实例护栏：owner 正在跑的 Whale Isle（真实 userData）持有单例锁，第二个 Electron 会在 launch 处卡到超时
    //   → 快速失败并给出明确指引，而不是沉默 240s
    const running = execSync('pgrep -f "Electron.app/Contents/MacOS/Electron dist/main/index.js" || true', { encoding: 'utf8' }).trim();
    if (running !== '') {
      throw new Error(`已有 Whale Isle 实例在运行（pid ${running.replaceAll('\n', ',')}）——请先退出桌宠再跑 E2E`);
    }
    const app = await electron.launch({
      args: ['--use-mock-keychain', mainEntry],
      executablePath: electronBinary,
      env: { ...process.env, PET_STAGE_E2E: '1', WHALE_DISABLE_INPUT_MONITOR: '1', WHALE_USER_DATA_DIR: userDataDir },
    });
    const evidence: Record<string, unknown> = {};
    try {
      const director = await waitForWindow(app, 'director');
      await director.waitForFunction(
        () => Boolean((window as unknown as DirectorProbe).directorBridge?.characterSelect),
        { timeout: 20_000 },
      );
      const pet = await waitForWindow(app, 'pet-stage');
      await pet.waitForFunction(() => (window as unknown as { __petStageReady?: boolean }).__petStageReady === true, { timeout: 30_000 });

      // ── ① 基线：默认小鲸（webm-alpha，<video> 渲染）─
      await pet.waitForSelector('video', { timeout: 20_000 });
      const whalePerf = await samplePerf(pet);
      const whaleCpu = await rendererCpuPercent(app);
      evidence.whale = { fps: whalePerf.fps, heapMb: whalePerf.heapMb, cpuPercent: whaleCpu };
      console.log(`[V2-P2-12A] 小鲸 WebM 基线：FPS=${whalePerf.fps} heap=${whalePerf.heapMb}MB cpu=${whaleCpu}%`);

      // ── ② 真实用户路径切到 gemini-astral-proto ─
      await director.evaluate(() =>
        (window as unknown as DirectorProbe).directorBridge!.characterSelect!('gemini-astral-proto'));
      await pet.waitForSelector('[data-live-layer="root"]', { timeout: 20_000 });
      const layerIds = await pet.evaluate(() =>
        [...document.querySelectorAll('[data-live-layer]')].map((el) => el.getAttribute('data-live-layer') ?? ''));
      expect(layerIds).toContain('base');
      expect(layerIds).toContain('head');
      expect(layerIds.filter((id) => id.startsWith('lid:')).length).toBe(2);
      expect(layerIds.filter((id) => id.startsWith('lash:')).length).toBe(2);
      // 分层真的用了去底锚点图：底图必须是真 <img>（★ 宿主 alpha 探针只认 video/canvas/img 像素；
      //   首版底图是 div+background → sampleAlphaAtStage 恒 0 → 窗口永久穿透，拖动/右键全失灵）
      await pet.waitForFunction(() => {
        const el = document.querySelector('[data-live-layer="base"]');
        return el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0;
      }, undefined, { timeout: 10_000 });
      const baseInfo = await pet.evaluate(() => {
        const el = document.querySelector('[data-live-layer="base"]') as HTMLImageElement;
        return { tag: el.tagName, src: el.getAttribute('src') ?? '', natural: [el.naturalWidth, el.naturalHeight], objectFit: el.style.objectFit, parent: el.parentElement?.getAttribute('data-live-layer') };
      });
      expect(baseInfo.tag).toBe('IMG');
      expect(baseInfo.src).toContain('gemini-astral-anchor-live');
      expect(baseInfo.natural).toEqual([1024, 1536]);
      expect(baseInfo.objectFit).toBe('contain');
      expect(baseInfo.parent).toBe('root'); // 底图在根容器内 → 随呼吸缩放
      // 头层同样在根容器内（★ 首版头层直接挂舞台 → 呼吸只缩身体、头不动）
      const headParent = await pet.evaluate(() => document.querySelector('[data-live-layer="head"]')?.parentElement?.getAttribute('data-live-layer'));
      expect(headParent).toBe('root');
      // 眼睑/睫线是头层子元素，且用相对头层坐标（★ 首版用舞台绝对坐标 → 被遮罩吃掉，眨眼不可见）
      const eyeDom = await pet.evaluate(() => {
        const q = (id: string) => document.querySelector(`[data-live-layer="${id}"]`) as HTMLElement;
        return {
          lidParent: q('lid:0').parentElement?.getAttribute('data-live-layer'),
          lashParent: q('lash:0').parentElement?.getAttribute('data-live-layer'),
          lidLeft: Number.parseFloat(q('lid:0').style.left),
          headLeft: Number.parseFloat(q('head').style.left),
        };
      });
      expect(eyeDom.lidParent).toBe('head');
      expect(eyeDom.lashParent).toBe('head');
      expect(eyeDom.lidLeft).toBeLessThan(eyeDom.headLeft); // 子元素坐标 < 头层舞台坐标 → 不是绝对坐标

      // ── ③ 程序动画在动 ─
      // 呼吸：wrapper transform 双采样不同
      const t1 = await pet.evaluate(() => (document.querySelector('[data-live-layer="root"]') as HTMLElement).style.transform);
      await pet.waitForTimeout(400);
      const t2 = await pet.evaluate(() => (document.querySelector('[data-live-layer="root"]') as HTMLElement).style.transform);
      expect(t1).not.toBe(t2);
      evidence.breath = { sampleA: t1, sampleB: t2 };
      // 眨眼：真实调度发生（lid opacity 1，间隔均值 4.2s、抖动 0.65–1.35 → 9s 内必有一次）
      await pet.waitForFunction(() => {
        const el = document.querySelector('[data-live-layer="lid:0"]') as HTMLElement | null;
        return el !== null && el.style.opacity === '1';
      }, { timeout: 9_000 });
      evidence.blink = 'observed';
      // 截图留证（omitBackground 保留透明通道）
      const shotPath = join(artifactsDir, 'v2-p2-12a-pose-live-proto.png');
      await pet.screenshot({ path: shotPath, omitBackground: true });
      evidence.screenshot = shotPath;
      // 睡眠常闭眼路径（真实语义槽位）——精确断言（★ 首版 includes('0.1') 被普通眨眼帧蒙混）
      await pet.evaluate(() =>
        (window as unknown as { __petStageTest?: { playAction: (a: string) => void } }).__petStageTest!.playAction('sleep_mute'));
      await pet.waitForFunction(() => {
        const lid = document.querySelector('[data-live-layer="lid:0"]') as HTMLElement | null;
        const lash = document.querySelector('[data-live-layer="lash:0"]') as HTMLElement | null;
        return lid !== null && lash !== null && lid.style.opacity === '1' && lash.style.transform === 'scaleY(0.1)';
      }, undefined, { timeout: 5_000 });
      // 稳定 300ms 后再采样：排除普通眨眼过渡帧恰好满足条件的瞬时态（常闭眼会一直保持）
      await pet.waitForTimeout(300);
      const closed = await pet.evaluate(() => {
        const q = (id: string) => document.querySelector(`[data-live-layer="${id}"]`) as HTMLElement;
        const r = (el: HTMLElement) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
        // lash 压扁前的布局盒（offset* 不受 transform 影响）= 眼盒真实几何
        const lash = q('lash:0');
        const lashBox = { w: lash.offsetWidth, h: lash.offsetHeight };
        return { lid0: q('lid:0').style.transform, lidOpacity: q('lid:0').style.opacity, lash0: lash.style.transform, lashOpacity: lash.style.opacity, lidRect: r(q('lid:0')), lashRect: r(lash), lashBox };
      });
      expect(closed.lidOpacity).toBe('1');
      expect(closed.lash0).toBe('scaleY(0.1)');
      expect(closed.lashOpacity).toBe('1');
      // 闭眼时眼睑贴片必须覆盖整个眼盒：顶边对齐眼盒顶、宽高 = 眼盒布局宽高（lash offset* 不受 transform 影响）
      expect(Math.abs(closed.lidRect.w - closed.lashBox.w)).toBeLessThan(1.5);
      expect(Math.abs(closed.lidRect.h - closed.lashBox.h)).toBeLessThan(1.5);
      expect(Math.abs(closed.lidRect.y - (closed.lashRect.y + closed.lashRect.h - closed.lashBox.h))).toBeLessThan(1.5);
      evidence.sleepClosedEyes = closed;
      // 闭眼截图留证（透明通道）
      const closedShot = join(artifactsDir, 'v2-p2-12a-pose-live-sleep.png');
      await pet.screenshot({ path: closedShot, omitBackground: true });
      evidence.screenshotSleep = closedShot;
      // ★ owner 二次验收：「右眼没盖住」——两眼贴片都必须完整覆盖各自眼盒（lash 压扁前的 offset* 布局盒）
      const bothEyes = await pet.evaluate(() => ['0', '1'].map((i) => {
        const lid = document.querySelector(`[data-live-layer="lid:${i}"]`) as HTMLElement;
        const lash = document.querySelector(`[data-live-layer="lash:${i}"]`) as HTMLElement;
        const lb = lid.getBoundingClientRect();
        const lashTop = lash.getBoundingClientRect().y + lash.getBoundingClientRect().height - lash.offsetHeight; // 压扁前的眼盒顶
        return { i, lid: { x: lb.x, y: lb.y, w: lb.width, h: lb.height }, box: { x: lash.getBoundingClientRect().x, y: lashTop, w: lash.offsetWidth, h: lash.offsetHeight }, op: lid.style.opacity, radius: lid.style.borderRadius };
      }));
      evidence.closedEyes = bothEyes;
      for (const eye of bothEyes) {
        expect(eye.op).toBe('1');
        expect(eye.radius).toBe(''); // 无圆角（椭圆经 3× 拉伸会让眼盒上下沿露出）
        expect(Math.abs(eye.lid.x - eye.box.x)).toBeLessThan(1.5);
        expect(Math.abs(eye.lid.y - eye.box.y)).toBeLessThan(1.5);
        expect(Math.abs(eye.lid.w - eye.box.w)).toBeLessThan(1.5);
        expect(Math.abs(eye.lid.h - eye.box.h)).toBeLessThan(1.5);
      }
      await pet.evaluate(() =>
        (window as unknown as { __petStageTest?: { playAction: (a: string) => void } }).__petStageTest!.playAction('idle'));
      await pet.waitForFunction(() => {
        const lid = document.querySelector('[data-live-layer="lid:0"]') as HTMLElement | null;
        return lid !== null && lid.style.opacity === '0';
      }, undefined, { timeout: 5_000 });

      // ── ③b 真实指针交互（owner 反馈：右键与拖动都没反应）──
      //   Playwright mouse 走 CDP 直达渲染层 → 与真机同一条 mousedown/contextmenu 路径（依赖 alpha 探针回读底图像素）
      //   右键：经 __petStageTest.contextMenuCalls() 探针（alpha 判定通过 → openContextMenu 调用；线上无读者）
      await pet.evaluate(() => (window as unknown as { __petStageTest?: { resetContextMenuCalls: () => void } }).__petStageTest!.resetContextMenuCalls());
      // 底图实际矩形（胸口 = 图像中心偏下，alpha 必为 255）
      const baseRect = await pet.evaluate(() => {
        const el = document.querySelector('[data-live-layer="base"]') as HTMLImageElement;
        return el.getBoundingClientRect().toJSON();
      });
      const chest = { x: baseRect.x + baseRect.width / 2, y: baseRect.y + baseRect.height * 0.55 };
      const win0 = await pet.evaluate(() => (window as unknown as { petStage: { winPosition: () => Promise<[number, number] | null> } }).petStage.winPosition());
      expect(win0).not.toBeNull();
      // 指针悬停 → 头层视差真的响应（pointermove 在非穿透态才触发）；移到胸口上方偏左，归一化 ≈ (-0.3, -0.56)
      const hover = { x: chest.x - 60, y: chest.y - 80 };
      await pet.evaluate(() => {
        const w = window as unknown as { __pmCount: number };
        w.__pmCount = 0;
        window.addEventListener('pointermove', () => { w.__pmCount += 1; }, { passive: true });
      });
      await pet.mouse.move(hover.x, hover.y, { steps: 3 });
      await pet.waitForTimeout(900);
      const headTf = await pet.evaluate(() => document.querySelector('[data-live-layer="head"]')?.style.transform ?? '');
      evidence.pointermoveEvents = await pet.evaluate(() => (window as unknown as { __pmCount: number }).__pmCount);
      evidence.parallaxOnHover = headTf;
      expect(headTf).toMatch(/translate\(/);
      const hoverTf = /translate\(([-0-9.]+)px, ([-0-9.]+)px\) rotate\(([-0-9.]+)deg\)/.exec(headTf);
      expect(hoverTf).not.toBeNull();
      // 视差上限 2px → 期望 x≈-0.6px：非零即证明 pointermove 在非穿透态触发并驱动头层
      expect(Math.abs(Number(hoverTf?.[1] ?? '0'))).toBeGreaterThan(0.3);
      expect(Math.abs(Number(hoverTf?.[3] ?? '0'))).toBeGreaterThan(0.05);
      // 拖动：从胸口按下 → 移动 → 松开，窗口位置必须变化
      await pet.mouse.move(chest.x, chest.y);
      await pet.mouse.down();
      await pet.mouse.move(chest.x + 60, chest.y + 50, { steps: 8 });
      await pet.waitForTimeout(200);
      await pet.mouse.up();
      await pet.waitForTimeout(600);
      const win1 = await pet.evaluate(() => (window as unknown as { petStage: { winPosition: () => Promise<[number, number] | null> } }).petStage.winPosition());
      expect(win1).not.toBeNull();
      const moved = win1 === null || win0 === null ? null : [win1[0] - win0[0], win1[1] - win0[1]];
      evidence.drag = { before: win0, after: win1, moved };
      expect(moved).not.toBeNull();
      expect(Math.hypot(moved?.[0] ?? 0, moved?.[1] ?? 0)).toBeGreaterThan(20);
      // 右键 → openContextMenu 必被调用（首版因 alpha 探针恒 0 而永远不触发）
      const baseRect2 = await pet.evaluate(() => (document.querySelector('[data-live-layer="base"]') as HTMLImageElement).getBoundingClientRect().toJSON());
      await pet.mouse.click(baseRect2.x + baseRect2.width / 2, baseRect2.y + baseRect2.height * 0.55, { button: 'right' });
      await pet.waitForTimeout(800);
      const ctxCalls = await pet.evaluate(() => (window as unknown as { __petStageTest?: { contextMenuCalls: () => Array<{ agentId: string; alpha: number }> } }).__petStageTest!.contextMenuCalls());
      evidence.contextMenuCalls = ctxCalls;
      expect(ctxCalls.length).toBeGreaterThanOrEqual(1);
      expect(ctxCalls[0]?.alpha ?? 0).toBeGreaterThan(0); // 实心像素判定（首版探针恒 0 → 永远穿透）

      // ── ③c 气泡锚点随角色（owner 二次验收：「气泡位置不对」——全身立绘沿用 webm 的 0.34 会浮到头顶上一个头高）──
      await pet.evaluate(() =>
        (window as unknown as { __petStageTest?: { showBubble: (k: string, t: string, o?: unknown) => void } }).__petStageTest!.showBubble('dialog', '嘿嘿，被摸头啦～', { mood: 'happy' }));
      await pet.waitForTimeout(500);
      const bubbleGeo = await pet.evaluate(() => {
        const bubble = document.querySelector('.pet-bubble--dialog')?.getBoundingClientRect();
        const head = document.querySelector('[data-live-layer="head"]')?.getBoundingClientRect();
        const base = document.querySelector('[data-live-layer="base"]')?.getBoundingClientRect();
        return bubble && head && base ? { bubble: { top: bubble.top, bottom: bubble.bottom, h: bubble.height }, headTop: head.top, baseTop: base.top, baseH: base.height } : null;
      });
      expect(bubbleGeo).not.toBeNull();
      evidence.bubbleAnchor = bubbleGeo;
      // 头顶（头层顶 = 猫耳尖）在 base.top + ~2%；气泡底边应在头顶上方一个气泡高之内（顶部候选贴画布顶 + margin）
      const headTop = bubbleGeo?.headTop ?? 0;
      const bubbleBottom = bubbleGeo?.bubble.bottom ?? 0;
      const bubbleH = bubbleGeo?.bubble.h ?? 0;
      expect(bubbleBottom).toBeLessThanOrEqual(headTop + bubbleH + 10);
      // 对照：webm 默认锚点 0.34 → 底边应在 base.top + 0.34×baseH ≈ 头顶下方一个头高（脸的位置）——小星不走这条
      const webmAnchorY = (bubbleGeo?.baseTop ?? 0) + 0.34 * (bubbleGeo?.baseH ?? 0);
      expect(Math.abs(bubbleBottom - webmAnchorY)).toBeGreaterThan(20);
      const bubbleShot = join(artifactsDir, 'v2-p2-12a-pose-live-bubble.png');
      await pet.screenshot({ path: bubbleShot, omitBackground: true });
      evidence.screenshotBubble = bubbleShot;
      await pet.evaluate(() =>
        (window as unknown as { __petStageTest?: { hideBubbles: () => void } }).__petStageTest!.hideBubbles());
      await pet.waitForTimeout(300);

      // ── ④ 性能对照：pose-live ─
      //   交互/截图后静息 2.5s 再采样（与小鲸基线同为稳态；ps %cpu 为衰减均值，刚拖完窗口会把 Renderer CPU 拉高）
      await pet.mouse.move(5, 5); // 指针移出角色 → 视差回中；呼吸/眨眼照常
      await pet.waitForTimeout(2500);
      const protoPerf = await samplePerf(pet);
      const protoCpu = await rendererCpuPercent(app);
      evidence.proto = { fps: protoPerf.fps, heapMb: protoPerf.heapMb, cpuPercent: protoCpu };
      console.log(`[V2-P2-12A] pose-live 原型：FPS=${protoPerf.fps} heap=${protoPerf.heapMb}MB cpu=${protoCpu}%`);
      // 合理下限（透明桌宠窗口，60Hz 下正常应远高于此；低于此说明渲染循环异常）
      expect(protoPerf.fps).toBeGreaterThanOrEqual(25);
      expect(whalePerf.fps).toBeGreaterThanOrEqual(25);

      writeFileSync(join(artifactsDir, 'v2-p2-12a-perf-sample.json'), JSON.stringify(evidence, null, 2));
    } finally {
      await app.close();
    }
  });
});
