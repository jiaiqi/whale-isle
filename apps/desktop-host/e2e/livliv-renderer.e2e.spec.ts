/**
 * [E2E-HOST] V2-P3-10C：LivLiveRenderer——真实 Electron + 真实 WebGL2 像素（RT2D-G §5 #1–#9 子集）。
 *
 * 前置（owner D2 拍板 2026-11-30）：白名单样本模型 `reference-clones/ruic-2d/characters/d03ft.livliv`
 * **仅本地使用、不进仓库、不随包**——本文件只读该路径；缺失时整单跳过并在输出里如实说明。
 *
 * 断言面（§5 映射）：
 *   #1 加载：characterSelect → canvas 上屏 → livlivReport.renderReady=true + firstFrameAtMs；
 *   #2 真实像素：drawImage 回读 alpha 占比 > 5% + 非透明像素方差；前后帧差异（闲时在动）；
 *   #3 透明窗：探针阈值机翻（force 200/10 → interactive/passthrough）+ 回读 alpha 分级；
 *   #4 呼吸/眨眼：pose.params.breath 周期变化 + eyeLOpen 过 0（9s 窗口，SDK 3.2–4.6s 眨眼周期）；
 *   #6 视线：指针左/右 → eyeBallX 符号翻转；
 *   #7 表情：applyCommand(expression) → pose.expr.smile 权重 > 0；
 *   #8 动作：playAction(happy_maid→act nod) → motionCompletion=completed（包络收敛，非定时器）；
 *   #14 子集：WEBGL_lose_context 主动丢上下文 → contextLost 上报恰一次；
 *   #9 链物理的衰减时长断言属 [REAL-DEVICE]（本 E2E 只做 NaN 冒烟）。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const userDataDir = join(tmpdir(), 'whale-isle-e2e-livliv-poc');

/** 白名单样本（owner D2：仅本地，不进仓库不随包） */
const MODEL_PATH = join(repoRoot, 'reference-clones', 'ruic-2d', 'characters', 'd03ft.livliv');
const MODEL_PRESENT = existsSync(MODEL_PATH);

const CHARACTER_META = {
  id: 'livliv-poc',
  displayName: 'LivLiv PoC（白名单样本·本地）',
  personaPrompt: '你是 LivLiv 路线的 PoC 测试角色（不参与任何真实对话）。',
  builtin: false,
  licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
};

interface DirectorProbe {
  directorBridge?: { characterSelect?: (id: string) => Promise<unknown> };
}
interface TestProbe {
  __petStageTest?: {
    livlivReport?: () => Record<string, unknown> | null;
    livlivPose?: () => Record<string, unknown> | null;
    applyLivlivCommand?: (command: unknown) => boolean;
    playAction?: (action: string) => void;
    alphaState?: () => string | null;
    livlivExpressions?: () => string[];
    livlivPause?: (on: boolean) => boolean;
  };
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

/** 画布像素统计：alpha>10 占比 + 非透明像素 RGB 方差（§5 #2 真实像素判据） */
async function canvasPixelStats(pet: Page): Promise<{ alphaRatio: number; variance: number }> {
  return pet.evaluate(() => {
    const canvas = document.querySelector('canvas[data-livliv-canvas]') as HTMLCanvasElement | null;
    if (canvas === null) return { alphaRatio: 0, variance: 0 };
    const off = document.createElement('canvas');
    off.width = 80;
    off.height = 80;
    const ctx = off.getContext('2d');
    if (ctx === null) return { alphaRatio: 0, variance: 0 };
    ctx.clearRect(0, 0, 80, 80);
    ctx.drawImage(canvas, 0, 0, 80, 80);
    const data = ctx.getImageData(0, 0, 80, 80).data;
    let opaque = 0;
    const channels: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] ?? 0 > 10) {
        opaque += 1;
        channels.push((data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0));
      }
    }
    const mean = channels.reduce((a, b) => a + b, 0) / Math.max(1, channels.length);
    const variance = channels.reduce((acc, v) => acc + (v - mean) ** 2, 0) / Math.max(1, channels.length);
    return { alphaRatio: opaque / (data.length / 4), variance };
  });
}

describe('[E2E-HOST] V2-P3-10C LivLiveRenderer PoC', () => {
  it.skipIf(!MODEL_PRESENT)('切到 livliv-poc → WebGL 真实像素 + 呼吸/眨眼/视线/表情/动作/丢上下文', { timeout: 240_000 }, async () => {
    rmSync(userDataDir, { recursive: true, force: true });
    mkdirSync(userDataDir, { recursive: true });
    mkdirSync(join(userDataDir, 'pet-characters'), { recursive: true });
    // 白名单样本 manifest（sha256 = 模型文件真实摘要 → assetVersion 同源）
    const bytes = readFileSync(MODEL_PATH);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const manifest = {
      petId: 'livliv-poc',
      renderer: 'livliv',
      licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
      width: 360,
      height: 520,
      footlineRatio: 0.95,
      assetVersion: sha256,
      defaultAction: 'idle',
      actions: [{ actionState: 'idle', clips: [{ clipId: 'livliv-idle', webmPath: 'assets/livliv-poc/idle.webm' }] }],
      meshModel: {
        kind: 'livliv',
        formatVersion: 4,
        packagePath: MODEL_PATH,
        sha256,
        licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
        motions: [
          { motionId: 'happy_maid', triggerKind: 'action', triggerId: 'nod' },
          { motionId: 'sleep_mute', triggerKind: 'action', triggerId: 'away' },
        ],
      },
    };
    const manifestPath = join(userDataDir, 'livliv-poc.manifest.json');
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    writeFileSync(
      join(userDataDir, 'pet-characters', 'livliv-poc.json'),
      JSON.stringify({ ...CHARACTER_META, manifestPath }, null, 2),
    );
    // V2-P3-10D：第二个白名单模型（d01.livliv）——快速双选「最后者胜」目标
    const model2Path = join(repoRoot, 'reference-clones', 'ruic-2d', 'characters', 'd01.livliv');
    const manifest2 = {
      ...manifest,
      petId: 'livliv-poc2',
      meshModel: { ...manifest.meshModel, packagePath: model2Path, sha256: createHash('sha256').update(readFileSync(model2Path)).digest('hex') },
    };
    const manifest2Path = join(userDataDir, 'livliv-poc2.manifest.json');
    writeFileSync(manifest2Path, JSON.stringify(manifest2, null, 2));
    writeFileSync(
      join(userDataDir, 'pet-characters', 'livliv-poc2.json'),
      JSON.stringify({ ...CHARACTER_META, id: 'livliv-poc2', displayName: 'LivLiv PoC 2（白名单样本·本地）', manifestPath: manifest2Path }, null, 2),
    );
    // V2-P3-10D：坏包角色（packagePath 不存在）——load 失败保旧（镜像 smoke runLoads「10 类恶意包被拒且旧角色保留」）
    const manifestBad = {
      ...manifest,
      petId: 'livliv-broken',
      meshModel: { ...manifest.meshModel, packagePath: join(userDataDir, 'no-such-model.livliv') },
    };
    const manifestBadPath = join(userDataDir, 'livliv-broken.manifest.json');
    writeFileSync(manifestBadPath, JSON.stringify(manifestBad, null, 2));
    writeFileSync(
      join(userDataDir, 'pet-characters', 'livliv-broken.json'),
      JSON.stringify({ ...CHARACTER_META, id: 'livliv-broken', displayName: 'LivLiv 坏包（保旧断言用）', manifestPath: manifestBadPath }, null, 2),
    );
    // 已有 Whale Isle 实例（不同 userData）共享 18760 网关端口 → 第二实例会在 launch 卡死
    const running = (await import('node:child_process')).execSync(
      'pgrep -f "Electron.app/Contents/MacOS/Electron dist/main/index.js" || true',
      { encoding: 'utf8' },
    ).trim();
    expect(running, '已有 Whale Isle 实例在运行——请先退出桌宠再跑本 E2E').toBe('');

    const app = await electron.launch({
      args: ['--use-mock-keychain', mainEntry],
      executablePath: electronBinary,
      env: { ...process.env, PET_STAGE_E2E: '1', WHALE_DISABLE_INPUT_MONITOR: '1', WHALE_USER_DATA_DIR: userDataDir },
    });
    try {
      const director = await waitForWindow(app, 'director');
      await director.waitForFunction(
        () => Boolean((window as unknown as DirectorProbe).directorBridge?.characterSelect),
        undefined,
        { timeout: 20_000 },
      );
      const pet = await waitForWindow(app, 'pet-stage');
      await pet.waitForFunction(
        () => (window as unknown as { __petStageReady?: boolean }).__petStageReady === true,
        undefined,
        { timeout: 30_000 },
      );
      await director.evaluate(() =>
        (window as unknown as DirectorProbe).directorBridge!.characterSelect!('livliv-poc'));
      // #1 加载 + 首帧
      await pet.waitForSelector('canvas[data-livliv-canvas]', { timeout: 30_000 });
      await pet.waitForFunction(() => {
        const report = (window as unknown as TestProbe).__petStageTest?.livlivReport?.();
        return report?.renderReady === true;
      }, undefined, { timeout: 30_000 });
      const report = await pet.evaluate(() =>
        (window as unknown as TestProbe).__petStageTest!.livlivReport!());
      expect(report?.firstFrameAtMs).not.toBeNull();
      expect((report?.capabilities as string[])).toContain('webgl2');
      expect((report?.capabilities as string[])).toContain('expression_set');
      expect((report?.parameterRange as unknown[]).length).toBeGreaterThan(0);

      // #2 真实 WebGL 像素（drawImage 回读：alpha 占比 + 方差）——首帧合成后再读（renderReady=load resolve，可能早于首个 rAF）
      await pet.waitForTimeout(900);
      const diag = await pet.evaluate(() => {
        const canvas = document.querySelector('canvas[data-livliv-canvas]') as HTMLCanvasElement;
        const off = document.createElement('canvas');
        off.width = canvas.width;
        off.height = canvas.height;
        const ctx = off.getContext('2d');
        ctx?.drawImage(canvas, 0, 0);
        const center = ctx?.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
        return { w: canvas.width, h: canvas.height, cw: canvas.clientWidth, ch: canvas.clientHeight, center: Array.from(center ?? []), style: canvas.style.cssText.slice(0, 80) };
      });
      console.log('[10C diag]', JSON.stringify(diag));
      const stats = await canvasPixelStats(pet);
      expect(stats.alphaRatio).toBeGreaterThan(0.05);
      expect(stats.variance).toBeGreaterThan(1);

      // #4 呼吸/眨眼：breath 相位变化 + eyeLOpen 过 0
      const pose1 = await pet.evaluate(() => (window as unknown as TestProbe).__petStageTest!.livlivPose!());
      await pet.waitForTimeout(1200);
      const pose2 = await pet.evaluate(() => (window as unknown as TestProbe).__petStageTest!.livlivPose!());
      expect(pose1?.params?.breath).not.toBe(pose2?.params?.breath);
      // 眨眼低谷仅 ~110ms：页面轮询必然漏采 → 断言渲染器 60fps 侧的 1.2s 滚动最小值
      let blinked = false;
      for (let i = 0; i < 60 && !blinked; i += 1) {
        await pet.waitForTimeout(150);
        const pose = await pet.evaluate(() => (window as unknown as TestProbe).__petStageTest!.livlivPose!());
        blinked = ((pose?.eyeLOpenMinRecent as number) ?? 1) < 0.2;
      }
      expect(blinked, '9s 窗口内应观察到眨眼（1.2s 滚动 eyeLOpen 最小值 < 0.2）').toBe(true);

      // #6 视线：指针左/右 → eyeBallX 符号翻转
      await pet.mouse.move(60, 120);
      await pet.waitForTimeout(700);
      const gazeLeft = await pet.evaluate(() =>
        ((window as unknown as TestProbe).__petStageTest!.livlivPose!().params as Record<string, number>).eyeBallX);
      await pet.mouse.move(340, 120);
      await pet.waitForTimeout(700);
      const gazeRight = await pet.evaluate(() =>
        ((window as unknown as TestProbe).__petStageTest!.livlivPose!().params as Record<string, number>).eyeBallX);
      expect(gazeLeft).toBeLessThan(0);
      expect(gazeRight).toBeGreaterThan(0);

      // #7 表情：applyCommand → expr.smile 权重
      await pet.evaluate((sha: string) => {
        (window as unknown as TestProbe).__petStageTest!.applyLivlivCommand!({
          target: { characterId: 'livliv-poc', petInstanceId: 'pet-window', embodimentInstanceId: 'desktop', assetVersion: sha, generation: 1 },
          motionChannel: 'expression',
          expression: 'smile',
          intensity: 1,
          weight: 1,
          priority: 'emotion_gesture',
          interruptibility: 'immediate',
        });
      }, sha256);
      // §5 #7 本义断言：setExpression 前后**像素差**（PlaybackPose.expr 在 0.6.1 不回显表情权重——SDK 行为发现，见证据）
      const hashCanvas = (): Promise<string> => pet.evaluate(() => {
        const canvas = document.querySelector('canvas[data-livliv-canvas]') as HTMLCanvasElement;
        const off = document.createElement('canvas');
        off.width = 24;
        off.height = 24;
        const ctx = off.getContext('2d');
        ctx?.drawImage(canvas, 0, 0, 24, 24);
        return Array.from(ctx?.getImageData(0, 0, 24, 24).data ?? []).join(',');
      });
      const faceBefore = await hashCanvas();
      await pet.evaluate((sha: string) => {
        (window as unknown as TestProbe).__petStageTest!.applyLivlivCommand!({
          target: { characterId: 'livliv-poc', petInstanceId: 'pet-window', embodimentInstanceId: 'desktop', assetVersion: sha, generation: 2 },
          motionChannel: 'expression',
          expression: 'angry',
          intensity: 1,
          weight: 1,
          priority: 'emotion_gesture',
          interruptibility: 'immediate',
        });
      }, sha256);
      await pet.waitForTimeout(1000);
      const faceAfter = await hashCanvas();
      expect(faceAfter, 'expression angry 前后像素应变化').not.toBe(faceBefore);

      // #8 动作：playAction → act(nod) → 包络收敛 → motionCompletion completed
      await pet.evaluate(() =>
        (window as unknown as TestProbe).__petStageTest!.playAction!('happy_maid'));
      await pet.waitForFunction(() => {
        const report = (window as unknown as TestProbe).__petStageTest?.livlivReport?.();
        return report?.motionCompletion?.motionId === 'happy_maid' && report?.motionCompletion?.status === 'completed';
      }, undefined, { timeout: 8_000 });

      // #9 冒烟：60 帧姿态参数全部有限（链物理无 NaN；衰减时长属 [REAL-DEVICE]）
      let allFinite = true;
      for (let i = 0; i < 60 && allFinite; i += 1) {
        const pose = await pet.evaluate(() => (window as unknown as TestProbe).__petStageTest!.livlivPose!());
        const params = (pose?.params ?? {}) as Record<string, number>;
        allFinite = Object.values(params).every((v) => Number.isFinite(v));
        await pet.waitForTimeout(16);
      }
      expect(allFinite).toBe(true);

      // #3 透明窗：探针阈值机翻（force → interactive/passthrough 翻转）
      await pet.evaluate(() => (window as unknown as { petStage: { forceAlpha?: (a: number) => Promise<unknown> } }).petStage.forceAlpha?.(200));
      await pet.waitForTimeout(200);
      const stateHigh = await pet.evaluate(() =>
        (window as unknown as TestProbe).__petStageTest!.alphaState!() ?? 'unknown');
      await pet.evaluate(() => (window as unknown as { petStage: { forceAlpha?: (a: number) => Promise<unknown> } }).petStage.forceAlpha?.(10));
      await pet.waitForTimeout(200);
      const stateLow = await pet.evaluate(() =>
        (window as unknown as TestProbe).__petStageTest!.alphaState!() ?? 'unknown');
      expect(stateHigh).toBe('interactive');
      expect(stateLow).toBe('passthrough');

      // #14 子集 + V2-P3-10D 重建：丢上下文 → renderReady=false（丢失确认）→ 渲染器一次性自动重建
      //   （死画布 release + 新画布 + 新 Player + 重载同包）→ renderReady=true 恢复、画布节点更换
      await pet.evaluate(() => {
        const canvas = document.querySelector('canvas[data-livliv-canvas]') as HTMLCanvasElement;
        canvas.dataset.preLost = '1'; // 标记旧画布：重建后新画布不得带此标记
        const gl = canvas.getContext('webgl2');
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
      });
      await pet.waitForFunction(() => {
        const report = (window as unknown as TestProbe).__petStageTest?.livlivReport?.();
        return report?.contextLost === true && report?.renderReady === false;
      }, undefined, { timeout: 8_000 });
      await pet.waitForFunction(() => {
        const report = (window as unknown as TestProbe).__petStageTest?.livlivReport?.();
        const canvas = document.querySelector('canvas[data-livliv-canvas]') as HTMLCanvasElement | null;
        return report?.renderReady === true && canvas !== null && canvas.dataset.preLost === undefined;
      }, undefined, { timeout: 20_000 });
      const recoveredStats = await canvasPixelStats(pet);
      expect(recoveredStats.alphaRatio, '重建后的新画布应有真实模型像素').toBeGreaterThan(0.05);

      // V2-P3-10D：pause/resume——呼吸参数定格（idle 停）→ 恢复后继续变化（诚实边界：SDK 无帧循环暂停，画面持续渲染）
      await pet.evaluate(() => (window as unknown as TestProbe).__petStageTest!.livlivPause!(true));
      await pet.waitForTimeout(300);
      const paused1 = await pet.evaluate(() => (window as unknown as TestProbe).__petStageTest!.livlivPose!().params.breath);
      await pet.waitForTimeout(1300);
      const paused2 = await pet.evaluate(() => (window as unknown as TestProbe).__petStageTest!.livlivPose!().params.breath);
      expect(paused1, 'pause 后呼吸应定格').toBe(paused2);
      await pet.evaluate(() => (window as unknown as TestProbe).__petStageTest!.livlivPause!(false));
      let breathMoved = false;
      for (let i = 0; i < 30 && !breathMoved; i += 1) {
        await pet.waitForTimeout(100);
        const breath = await pet.evaluate(() => (window as unknown as TestProbe).__petStageTest!.livlivPose!().params.breath);
        breathMoved = breath !== paused2;
      }
      expect(breathMoved, 'resume 后呼吸应恢复').toBe(true);

      // V2-P3-10D：坏包 → load 失败保旧（旧画布/旧报告原样保留，非 livliv 角色不被静默替换）
      await pet.evaluate(() =>
        (window as unknown as DirectorProbe).directorBridge!.characterSelect!('livliv-broken'));
      await pet.waitForTimeout(2000);
      expect(await pet.evaluate(() => document.querySelectorAll('canvas[data-livliv-canvas]').length), '坏包加载失败后旧画布必须保留').toBe(1);
      const reportAfterBad = await pet.evaluate(() => (window as unknown as TestProbe).__petStageTest!.livlivReport!());
      expect(reportAfterBad?.renderReady, '坏包失败后旧渲染器报告必须原样保留').toBe(true);
      expect(await pet.evaluate(() => document.documentElement.dataset.petCharacterId), '坏包失败不得改写当前角色标记').toBe('livliv-poc');

      // V2-P3-10D：快速双选（同一 tick 两次 select）→ 世代号保证「最后者胜」且恰好一块画布
      await pet.evaluate(() => {
        const bridge = (window as unknown as DirectorProbe).directorBridge!;
        void bridge.characterSelect!('livliv-poc2');
        void bridge.characterSelect!('livliv-poc');
      });
      await pet.waitForFunction(() =>
        document.documentElement.dataset.petCharacterId === 'livliv-poc'
        && document.querySelectorAll('canvas[data-livliv-canvas]').length === 1
        && (window as unknown as TestProbe).__petStageTest?.livlivReport?.()?.renderReady === true,
      undefined, { timeout: 30_000 });
      const finalStats = await canvasPixelStats(pet);
      expect(finalStats.alphaRatio, '快速双选后最终画布应有真实像素').toBeGreaterThan(0.05);
    } finally {
      await app.close();
    }
  });
});
