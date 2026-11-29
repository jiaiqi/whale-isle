/**
 * [E2E-HOST] V2-P2-12A：pose-live 分层 2D 原型——真实 Electron 冷启动验证。
 *
 * 验证内容（第一刀）：
 *   ① 真实用户路径：中控台 characterSelect('gemini-astral-proto') → pet 窗自动换装；
 *   ② 分层真的上屏：root/base/head/lid×2/lash×2 存在，background 命中去底锚点图；
 *   ③ 程序动画真的在动：呼吸 transform 双采样不同、眨眼调度真实发生（lid opacity 1→0）、
 *      sleep_mute 常闭眼路径可用；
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
      // 分层真的用了去底锚点图（background-image 命中资产）
      const bgImage = await pet.evaluate(() => {
        const el = document.querySelector('[data-live-layer="base"]') as HTMLElement | null;
        return el?.style.backgroundImage ?? '';
      });
      expect(bgImage).toContain('gemini-astral-anchor-live');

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
      // 睡眠常闭眼路径（真实语义槽位）
      await pet.evaluate(() =>
        (window as unknown as { __petStageTest?: { playAction: (a: string) => void } }).__petStageTest!.playAction('sleep_mute'));
      await pet.waitForFunction(() => {
        const el = document.querySelector('[data-live-layer="lash:0"]') as HTMLElement | null;
        return el !== null && el.style.transform.includes('0.1');
      }, { timeout: 5_000 });
      evidence.sleepClosedEyes = true;
      await pet.evaluate(() =>
        (window as unknown as { __petStageTest?: { playAction: (a: string) => void } }).__petStageTest!.playAction('idle'));

      // ── ④ 性能对照：pose-live ─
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
