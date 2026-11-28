import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * [REAL-DEVICE] V2-P2-11H：手动导入视频管线的**真实链路验收**。
 *
 * 目的：证明「用户在外部平台生成 → 带回本仓 → 处理成桌宠资产」这段闭环**真的成立**，
 *   并且 **alpha 真值是由应用真实解码器（Chromium）实测出来的**，不是参数拼接出来的声明。
 *
 * ★ 为什么必须上真 Electron：
 *   ffmpeg 的 matroska 解复用器**不暴露** VP9 的 alpha 轨——用 ffmpeg 抽帧验证
 *   「产出物是否透明」会得到**假阴性**（全不透明）。所以产出物的 alpha 真值
 *   只能由 Chromium 抽帧得到。本用例因此启动真实 Electron，用真实 BrowserWindow 解码。
 *
 * ★ 真源素材：本用例用 ffmpeg lavfi 合成「绿幕 + 中央红方块」当外部平台产物，
 *   走**真实**的色键抠像 → 归一化 → VP9-Alpha WebM 转码链路。
 *
 * ★ 反向对照：同一素材走「不抠像」路径，产出物**必须**实测为不透明——
 *   证明 alpha 断言不是恒真的空断言。
 */

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');
const workDir = join(tmpdir(), 'whale-manual-import-e2e');
const tmpMain = join(workDir, 'manual-import-main.mjs');

const HAS_FFMPEG = (() => {
  try {
    execFileSync('which', ['ffmpeg'], { stdio: 'ignore' });
    execFileSync('which', ['ffprobe'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

interface ProbeReport {
  ok?: boolean;
  message?: string;
  issues?: Array<{ path?: Array<string | number>; message?: string }>;
  report: {
    alphaSource: string;
    keying: string;
    output: {
      valid: boolean;
      codec: string;
      width: number;
      height: number;
      hasAlpha: boolean;
      alphaOpaqueRatio: number;
      alphaTransparentRatio: number;
      footlineDeviationPx?: number;
      fps: number;
      durationMs: number;
      warnings: string[];
      errors: string[];
    };
    warnings: string[];
  };
  outputPath: string;
  outputSha256: string;
}

/** 用 esbuild 把真实源码打成 Electron 主进程脚本（不另造一份逻辑）。 */
async function buildElectronMain(): Promise<void> {
  const req = createRequire(join(repoRoot, 'apps', 'desktop-host', 'package.json'));
  const esbuild = req('esbuild') as {
    build: (opts: Record<string, unknown>) => Promise<unknown>;
  };
  const host = join(repoRoot, 'apps', 'desktop-host', 'src', 'main', 'manual-media-host.ts');
  const measurer = join(repoRoot, 'apps', 'desktop-host', 'src', 'main', 'video-frame-measurer.ts');
  await esbuild.build({
    stdin: {
      contents: `
import { app } from 'electron';
import { ManualMediaHost } from ${JSON.stringify(host)};
import { ChromiumFrameMeasurer } from ${JSON.stringify(measurer)};

app.whenReady().then(() => {
  const measurer = new ChromiumFrameMeasurer();
  globalThis.__importVideo = async (request) => {
    const mediaHost = new ManualMediaHost({ measurer });
    try {
      const result = await mediaHost.importVideo({ request, outputDir: request.outputDir });
      return { ok: true, report: result.report, outputPath: result.outputPath, outputSha256: result.outputSha256 };
    } catch (error) {
      const issues = error && typeof error === 'object' && Array.isArray(error.issues) ? error.issues : null;
      return { ok: false, message: String(error && error.message ? error.message : error), issues };
    }
  };
});
`,
      resolveDir: repoRoot,
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    external: ['electron'],
    outfile: tmpMain,
    logLevel: 'silent',
  });
}

/**
 * 合成「外部平台产物」：640×360 绿幕 + 中央 200×200 红方块（代替角色）。
 *
 * ★ 刻意用**非方形**画布：方形源会让「抠像后按内容归一化」与「不抠像按整帧归一化」
 *   得到同样的覆盖面积，反向对照就失效了。非方形下两者可区分：
 *   · 抠像 → 包围盒 = 红方块 → 内容高 324px（舞台 90%），不透明占比 ≈ 0.456；
 *   · 不抠像 → 包围盒 = 整帧 → 内容 576×324，不透明占比 ≈ 0.81。
 */
function makeSourceVideo(path: string): void {
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'color=c=0x00FF00:s=640x360:d=1:r=24',
    '-vf', 'drawbox=x=220:y=80:w=200:h=200:color=red@1:t=fill',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    path,
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
}

function baseRequest(sourceFilePath: string, outputDir: string, keying: unknown): Record<string, unknown> {
  return {
    characterId: 'gemini-astral',
    actionId: '待机呼吸休闲',
    sourceFilePath,
    platform: {
      platformId: 'doubao',
      label: '豆包（E2E 示例）',
      modelId: 'doubao-seedance-e2e',
      generationParams: '1080p / 5s / seed=42',
      generatedAt: '2026-11-28T00:00:00.000Z',
    },
    rights: {
      license: 'E2E 示例条款',
      allowCommercial: false,
      allowLivestream: true,
      allowRedistribution: false,
      aiLabelRequired: true,
      termsNote: 'E2E',
    },
    keying,
    expected: { width: 640, height: 360, durationMs: 10_042, fps: 24 },
    outputDir,
  };
}

describe.skipIf(!HAS_FFMPEG)('[REAL-DEVICE] V2-P2-11H 手动导入视频管线（无 ffmpeg 时跳过）', () => {
  let electronApp: import('playwright-core').ElectronApplication | null = null;
  let sourcePath = '';

  beforeAll(async () => {
    rmSync(workDir, { recursive: true, force: true });
    mkdirSync(workDir, { recursive: true });
    sourcePath = join(workDir, 'source.mp4');
    makeSourceVideo(sourcePath);
    await buildElectronMain();
    electronApp = await electron.launch({
      executablePath: require('electron') as string,
      args: [tmpMain],
    });
    // 等主进程 ready 且测量入口就绪
    const deadline = Date.now() + 30_000;
    for (;;) {
      const ready = await electronApp.evaluate(() => typeof (globalThis as unknown as { __importVideo?: unknown }).__importVideo === 'function');
      if (ready) break;
      if (Date.now() > deadline) throw new Error('Electron 主进程测量入口未就绪');
      await new Promise((r) => setTimeout(r, 200));
    }
  }, 120_000);

  afterAll(async () => {
    await electronApp?.close();
    electronApp = null;
    rmSync(workDir, { recursive: true, force: true });
  });

  const importVideo = async (request: Record<string, unknown>): Promise<ProbeReport> => {
    const app = electronApp;
    if (app === null) throw new Error('Electron 未启动');
    // ★ Playwright 的 ElectronApplication.evaluate 第一个参数是 electron 模块，第二个才是我们传的载荷
    const raw = await app.evaluate(async (_electron, payload: unknown) => {
      const api = (globalThis as unknown as { __importVideo: (r: unknown) => Promise<unknown> }).__importVideo;
      return await api(payload) as unknown;
    }, request) as unknown as ProbeReport;
    if (raw.ok === false) {
      throw new Error(`导入失败：${raw.message ?? '未知错误'}` + (raw.issues ? ` 契约问题：${JSON.stringify(raw.issues)}` : ''));
    }
    return raw;
  };

  it('色键抠像产出真实透明的 VP9-Alpha WebM（Chromium 实测）', async () => {
    const outDir = join(workDir, 'out-chroma');
    const result = await importVideo(baseRequest(sourcePath, outDir, {
      mode: 'chroma',
      keyColor: '0x00FF00',
      similarity: 0.3,
      blend: 0.1,
    }));

    expect(result.report.alphaSource).toBe('chromium-frame');
    expect(result.report.keying).toBe('chroma');
    expect(result.report.output.valid).toBe(true);
    expect(result.report.output.codec).toBe('vp9');
    expect(result.report.output.width).toBe(640);
    expect(result.report.output.height).toBe(360);
    expect(result.report.output.fps).toBe(24);
    expect(result.report.output.hasAlpha).toBe(true);
    // ★ 核心断言：像素级透明占比**实测** > 0（不是靠 ALPHA_MODE 标签推断）
    expect(result.report.output.alphaTransparentRatio).toBeGreaterThan(0.3);
    // 不透明占比 ≈ 324×324 / (640×360) = 0.456 —— 证明归一化是**按角色内容**（红方块）
    // 而不是按整帧缩放的
    expect(result.report.output.alphaOpaqueRatio).toBeGreaterThan(0.40);
    expect(result.report.output.alphaOpaqueRatio).toBeLessThan(0.55);
    expect(existsSync(result.outputPath)).toBe(true);
    expect(result.outputSha256).toHaveLength(64);
  }, 180_000);

  it('归一化把角色脚底落在 0.97 脚底线上', async () => {
    const outDir = join(workDir, 'out-normalize');
    const result = await importVideo(baseRequest(sourcePath, outDir, {
      mode: 'chroma',
      keyColor: '0x00FF00',
    }));
    // 源里 200×200 的方块被缩放到舞台高的 90% = 324px，底边应落在 0.97×360 ≈ 349.2
    expect(result.report.output.footlineDeviationPx).toBeDefined();
    expect(Math.abs(result.report.output.footlineDeviationPx ?? 99)).toBeLessThan(5);
    // 报告里不得出现「未实测」类告警（说明 Chromium 抽帧真的跑过了）
    expect(result.report.output.warnings.some((w) => w.includes('alpha 比例不可信'))).toBe(false);
  }, 180_000);

  it('反向对照：不抠像时绿幕仍是实心（不透明占比显著更高）', async () => {
    const outDir = join(workDir, 'out-none');
    const result = await importVideo(baseRequest(sourcePath, outDir, { mode: 'none' }));
    expect(result.report.keying).toBe('none');
    // 不抠像 → 包围盒 = 整帧 → 整帧不透明（576×324 / (640×360) ≈ 0.81）
    expect(result.report.output.alphaOpaqueRatio).toBeGreaterThan(0.70);
    // 与抠像路径的 0.456 形成对照：证明抠像确实抠掉了绿幕
    expect(result.report.output.alphaOpaqueRatio).toBeGreaterThan(0.65);
  }, 180_000);
});
