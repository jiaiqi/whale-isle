import { createRequire } from 'node:module';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { _electron as electron } from 'playwright-core';
import { describe, expect, it } from 'vitest';

/**
 * [REAL-DEVICE] V2-P2-11D：真实结束信号验收。
 *
 * 目的：在**真实 Electron + 真实资产**下证明两条结束信号真实可达——
 *   ① WebM：DOM 原生 `ended` 事件在真实 VP9-alpha 资产播完后触发；
 *   ② sprite-sheet：精灵图播到**末帧**时触发（无 DOM 事件，用真实末帧到达）。
 *
 * ★ 两条都走**应用自身的渲染器路径**（`renderer.play` → `ended.bind` → 三条次序纪律
 *   → 宿主订阅 → `__petStageTest.endedEvents()`），**不是**在页面里手工造事件。
 * ★ 素材是真实资产：WebM 取自 dsh-pet 的 VP9-alpha 库存（CC BY-NC-SA 4.0，仅本地开发测试），
 *   精灵图取自 aboutme-pets 的 5120×5400 图集（8×15=120 帧 @12fps，同上许可）。
 * ★ 探针只读不改：`endedEvents()` 返回渲染器真实上报的结束信号流水。
 */

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');
const mainEntry = join(here, '..', 'dist', 'main', 'index.js');
const charRoot = join(homedir(), 'Library', 'Application Support', 'Whale Isle', 'e2e-profile', 'pet-characters');

const WEBM_ID = 'e2e-ended-webm';
const SPRITE_ID = 'e2e-ended-sprite';

/** 真实 WebM（构建产物里随 pet-stage 一起拷贝，路径与内置角色一致） */
const REAL_WEBM_REL = 'assets/blue-whale-maid/待机呼吸休闲.webm';
/** 真实精灵图（aboutme-pets 随包素材，5120×5400 = 8 列 × 15 行 = 120 帧 @12fps） */
const REAL_SPRITE_REL = 'assets/pet-packs/aboutme-pets/pets/gemini/spritesheet/优雅猫耳娘舞.webp';

/**
 * 真实资产是否在位。
 *
 * - WebM：`packages/pet-renderer/assets/blue-whale-maid` **已入库**（115 个文件），CI 可跑；
 * - 精灵图：`assets/pet-packs/*` 是 **gitignored** 的本地随包素材（2GB），
 *   CI 干净 checkout 没有 → 该用例**诚实跳过**并说明原因，不假装通过。
 */
const HAS_REAL_WEBM = existsSync(join(repoRoot, 'apps', 'desktop-host', 'dist', 'renderer', 'pet-stage', 'assets', 'blue-whale-maid', '待机呼吸休闲.webm'));
const HAS_REAL_SPRITE = existsSync(join(repoRoot, REAL_SPRITE_REL));

interface EndedEvent {
  at: number;
  kind: string;
  action: string | null;
}

function joinPath(...parts: string[]): string {
  return join(...parts);
}

/** 写入一个「一次性（loop:false）」的自定义角色：让真实结束信号有触发条件。 */
function writeProbeCharacter(id: string, manifest: Record<string, unknown>): void {
  const dir = joinPath(charRoot, id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(joinPath(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  writeFileSync(joinPath(charRoot, `${id}.json`), JSON.stringify({
    id,
    displayName: `E2E 结束信号探针 ${id}`,
    manifestPath: joinPath(dir, 'manifest.json'),
    personaPrompt: '你是 E2E 结束信号探针。',
    voiceId: 'qiaopi_mengmei',
    voiceRatePercent: 100,
    voicePitchMul: 1.2,
    packId: 'e2e',
    actionCount: 1,
    audioClipCount: 0,
    anchorRatio: 0.5,
    licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
    builtin: false,
  }));
}

function removeProbeCharacter(id: string): void {
  rmSync(joinPath(charRoot, `${id}.json`), { force: true });
  rmSync(joinPath(charRoot, id), { recursive: true, force: true });
}

/** 启动真实 Electron，等桌宠窗口与测试钩子就绪，并确保窗口可见（rAF 需要可见才推进）。 */
async function launchStage(): Promise<{ app: import('playwright-core').ElectronApplication; stage: import('playwright-core').Page }> {
  const app = await electron.launch({
    executablePath: require('electron') as string,
    args: ['--use-mock-keychain', mainEntry],
    env: { ...process.env, PET_STAGE_E2E: '1' },
  });
  let stage = app.windows().find((page) => page.url().includes('pet-stage'));
  const deadline = Date.now() + 20_000;
  while (stage === undefined && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    stage = app.windows().find((page) => page.url().includes('pet-stage'));
  }
  if (stage === undefined) throw new Error('桌宠窗口未就绪');
  await stage.waitForFunction(
    () => Boolean((window as unknown as { __petStageTest?: object }).__petStageTest),
    { timeout: 20_000 },
  );
  // 精灵图靠 requestAnimationFrame 推进帧；窗口不可见时 rAF 被浏览器节流 → 末帧永不到达。
  // 桌宠实机本来就常驻桌面可见，这里显式保证可见（只影响测试环境，不改业务行为）。
  await app.evaluate(({ BrowserWindow }) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isVisible()) win.showInactive();
    }
  });
  return { app, stage };
}

const readEnded = (stage: import('playwright-core').Page): Promise<EndedEvent[]> =>
  stage.evaluate(
    () => (window as unknown as { __petStageTest: { endedEvents(): EndedEvent[] } }).__petStageTest.endedEvents(),
  );

/** 等到渲染器真实上报指定类型的结束信号；超时则把已观察到的流水带进错误信息。 */
async function waitForEnded(stage: import('playwright-core').Page, kind: string, timeoutMs = 45_000): Promise<EndedEvent> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const hit = (await readEnded(stage)).find((event) => event.kind === kind);
    if (hit !== undefined) return hit;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const seen = await readEnded(stage);
  throw new Error(`未观察到 ${kind} 的真实结束信号；已观察到：${JSON.stringify(seen)}`);
}

describe('[REAL-DEVICE] V2-P2-11D 真实结束信号（WebM DOM ended / sprite 末帧到达）', () => {
  it.skipIf(!HAS_REAL_WEBM)('WebM：真实 VP9-alpha 资产播完后 DOM 原生 ended 触发并被渲染器上报', { timeout: 120_000 }, async () => {
    writeProbeCharacter(WEBM_ID, {
      petId: 'e2e-ended-webm',
      renderer: 'webm-alpha',
      licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
      attribution: 'e2e：素材来自 dsh-pet（CC BY-NC-SA 4.0，仅本地开发测试，禁止商用）',
      width: 640,
      height: 360,
      footlineRatio: 0.92,
      defaultAction: 'idle',
      actions: [
        {
          actionState: 'idle',
          clips: [
            {
              clipId: 'e2e-webm-once',
              // 一次性片段（loop:false）→ DOM 播完会触发原生 ended
              webmPath: REAL_WEBM_REL,
              loop: false,
              // 真实时长 10.04s，4 倍速把验收等待压到 ~2.5s（仍是真实播放，不是定时器）
              playbackRate: 4,
              fps: 24,
              weight: 1,
            },
          ],
        },
      ],
      ambientPool: [],
    });
    const { app, stage } = await launchStage();
    try {
      await stage.evaluate(() => (window as unknown as { __petStageTest: { resetEndedEvents(): void } }).__petStageTest.resetEndedEvents());
      const startedAt = Date.now();
      await stage.evaluate(
        (id) => (window as unknown as { __petStageTest: { reloadCharacter(id: string): Promise<void> } }).__petStageTest.reloadCharacter(id),
        WEBM_ID,
      );
      const event = await waitForEnded(stage, 'webm');
      const elapsedMs = event.at - startedAt;

      // ① 真实结束信号到达，且是 WebM 渲染器上报的
      expect(event.kind).toBe('webm');
      expect(event.action).toBe('idle');
      // ② 不是「刚上屏就报完」：真实媒体 10.04s / 4 倍速 ≈ 2.5s
      expect(elapsedMs).toBeGreaterThan(1_800);
      // ③ DOM 侧的真实状态：video 元素确实播到了结尾
      const media = await stage.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLVideoElement>('#stage video')).map((el) => ({
          readyState: el.readyState,
          videoWidth: el.videoWidth,
          duration: el.duration,
          ended: el.ended,
          loop: el.loop,
        })),
      );
      expect(media.length).toBeGreaterThan(0);
      expect(media.every((m) => m.videoWidth > 0)).toBe(true);
      expect(media.every((m) => m.readyState >= 2)).toBe(true);
      expect(media.some((m) => m.ended)).toBe(true);
      expect(media.every((m) => m.loop === false)).toBe(true);
    } finally {
      await app.close();
      removeProbeCharacter(WEBM_ID);
    }
  });

  it.skipIf(!HAS_REAL_SPRITE)('sprite-sheet：真实精灵图播到末帧时触发结束信号（无 DOM 事件，用真实末帧到达）', { timeout: 120_000 }, async () => {
    const spriteUrl = pathToFileURL(join(repoRoot, REAL_SPRITE_REL)).href;
    writeProbeCharacter(SPRITE_ID, {
      petId: 'e2e-ended-sprite',
      renderer: 'sprite-sheet',
      licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
      attribution: 'e2e：素材来自 aboutme-pets（CC BY-NC-SA 4.0，仅本地开发测试，禁止商用）',
      width: 640,
      height: 360,
      footlineRatio: 0.92,
      defaultAction: 'idle',
      actions: [
        {
          actionState: 'idle',
          clips: [
            {
              clipId: 'e2e-sprite-once',
              webmPath: spriteUrl,
              spriteSheetPath: spriteUrl,
              // 内嵌真实帧元数据：sprite-sheet 走 file:// 协议，fetch 侧车 JSON 会被 CORS 拦
              sprite: { frameWidth: 640, frameHeight: 360, columns: 8, frameCount: 120, sampleFps: 12 },
              // 一次性片段（loop:false）→ 播到末帧即上报
              loop: false,
              // 120 帧 @12fps = 10s 媒体时长，4 倍速把验收等待压到 ~2.5s
              playbackRate: 4,
              fps: 12,
              weight: 1,
            },
          ],
        },
      ],
      ambientPool: [],
    });
    const { app, stage } = await launchStage();
    try {
      await stage.evaluate(() => (window as unknown as { __petStageTest: { resetEndedEvents(): void } }).__petStageTest.resetEndedEvents());
      const startedAt = Date.now();
      await stage.evaluate(
        (id) => (window as unknown as { __petStageTest: { reloadCharacter(id: string): Promise<void> } }).__petStageTest.reloadCharacter(id),
        SPRITE_ID,
      );
      const event = await waitForEnded(stage, 'sprite');
      const elapsedMs = event.at - startedAt;

      // ① 真实结束信号到达，且是 sprite 渲染器上报的
      expect(event.kind).toBe('sprite');
      expect(event.action).toBe('idle');
      // ② 「末帧到达」意味着确实播完了 120 帧（约 2.5s），不是刚上屏就报完
      expect(elapsedMs).toBeGreaterThan(1_800);
      // ③ 舞台上是真实的精灵画布（不是 webm / img）
      const canvases = await stage.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLCanvasElement>('#stage canvas')).map((el) => ({
          width: el.width,
          height: el.height,
        })),
      );
      expect(canvases.length).toBeGreaterThan(0);
      expect(canvases.every((c) => c.width === 640 && c.height === 360)).toBe(true);
    } finally {
      await app.close();
      removeProbeCharacter(SPRITE_ID);
    }
  });
});
