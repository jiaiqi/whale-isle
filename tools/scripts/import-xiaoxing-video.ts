#!/usr/bin/env node
/**
 * V2-P2-11I：小星视频 · 导回本仓处理 CLI（Manual Provider 闭环的**回收段**）。
 *
 * 输入：导出包里的 import-request 模板填好后存成的 JSON（MediaManualImportRequest 形状）。
 * 处理：探测 → 抠像 → 归一化 → 转 640×360 / 24fps / VP9-Alpha WebM → **像素级 alpha 实测质检**。
 *
 * ★ 为什么必须起 Electron：
 *   ffmpeg 的 matroska 解复用器**不暴露** VP9 的 alpha 轨——用 ffmpeg 抽帧验证产出物
 *   是否透明会得到**假阴性**。产出物的像素级 alpha 真值只能由**应用真实解码器**抽帧，
 *   故本 CLI 用 Electron（Chromium）跑一遍真实解码（与 V2-P2-11H 的 E2E 同一路径）。
 *
 * 用法：
 *   pnpm import:xiaoxing -- <request.json> [--out <dir>]
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');
const requireFromHost = createRequire(join(repoRoot, 'apps', 'desktop-host', 'package.json'));

interface CliOptions {
  requestFile: string;
  outDir: string | null;
}

function parseArgs(argv: string[]): CliOptions {
  let requestFile = '';
  let outDir: string | null = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    // pnpm 传参时会把分隔符 '--' 一并带进来——直接跳过
    if (arg === '--') continue;
    if (arg === '--out') {
      const value = argv[i + 1];
      if (value === undefined) throw new Error('--out 需要一个目录参数');
      outDir = resolve(value);
      i += 1;
    } else if (arg.startsWith('--')) {
      throw new Error('未知参数：' + arg);
    } else if (requestFile === '') {
      requestFile = arg;
    } else {
      throw new Error('只接受一个 request json');
    }
  }
  if (requestFile === '') {
    throw new Error('用法：pnpm import:xiaoxing -- <request.json> [--out <dir>]');
  }
  return { requestFile: resolve(requestFile), outDir };
}

/** 校验导入请求（必须过真实契约，模板填错立刻报出来）。 */
function loadRequest(requestFile: string): Record<string, unknown> {
  if (!existsSync(requestFile)) throw new Error('请求文件不存在：' + requestFile);
  const raw = JSON.parse(readFileSync(requestFile, 'utf8')) as Record<string, unknown>;
  const sharedProtocol = requireFromHost('@workbench/shared-protocol') as {
    MediaManualImportRequestSchema: { parse: (v: unknown) => Record<string, unknown> };
  };
  const parsed = sharedProtocol.MediaManualImportRequestSchema.parse(raw);
  const sourcePath = String(parsed.sourceFilePath ?? '');
  if (sourcePath === '' || sourcePath.startsWith('__FILL_')) {
    throw new Error('sourceFilePath 还没填（模板占位符未替换）');
  }
  if (!isAbsolute(sourcePath)) {
    parsed.sourceFilePath = resolve(dirname(requestFile), sourcePath);
  }
  return parsed;
}

/** Electron 主进程入口源码（用数组拼，避免嵌套模板字面量）。 */
function buildElectronEntry(hostModule: string, measurerModule: string): string {
  return [
    "import { app } from 'electron';",
    'import { ManualMediaHost } from ' + JSON.stringify(hostModule) + ';',
    'import { ChromiumFrameMeasurer } from ' + JSON.stringify(measurerModule) + ';',
    '',
    'app.whenReady().then(() => {',
    '  const measurer = new ChromiumFrameMeasurer();',
    '  globalThis.__importVideo = async (request, outputDir) => {',
    '    const mediaHost = new ManualMediaHost({ measurer });',
    '    try {',
    '      const result = await mediaHost.importVideo({ request, outputDir });',
    '      return { ok: true, report: result.report, outputPath: result.outputPath, outputSha256: result.outputSha256 };',
    '    } catch (error) {',
    '      return { ok: false, message: String(error && error.message ? error.message : error) };',
    '    }',
    '  };',
    '});',
    '',
  ].join('\n');
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const request = loadRequest(options.requestFile);
  const actionId = String(request.actionId ?? 'unknown');
  const outDir = options.outDir ?? join(repoRoot, 'artifacts', 'xiaoxing-import', actionId);
  mkdirSync(outDir, { recursive: true });

  const esbuild = requireFromHost('esbuild') as {
    build: (opts: Record<string, unknown>) => Promise<unknown>;
  };
  const { _electron: electron } = requireFromHost('playwright-core') as {
    _electron: {
      launch: (opts: Record<string, unknown>) => Promise<{
        evaluate: (fn: (electronModule: unknown, arg: unknown) => unknown, arg: unknown) => Promise<unknown>;
        close: () => Promise<void>;
      }>;
    };
  };

  const workDir = mkdtempSync(join(tmpdir(), 'whale-import-'));
  const tmpMain = join(workDir, 'import-main.mjs');
  const hostModule = join(repoRoot, 'apps', 'desktop-host', 'src', 'main', 'manual-media-host.ts');
  const measurerModule = join(repoRoot, 'apps', 'desktop-host', 'src', 'main', 'video-frame-measurer.ts');

  await esbuild.build({
    stdin: {
      contents: buildElectronEntry(hostModule, measurerModule),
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

  const electronApp = await electron.launch({
    executablePath: requireFromHost('electron') as string,
    args: [tmpMain],
  });

  try {
    const deadline = Date.now() + 30_000;
    for (;;) {
      const ready = await electronApp.evaluate(
        () => typeof (globalThis as unknown as { __importVideo?: unknown }).__importVideo === 'function',
      );
      if (ready === true) break;
      if (Date.now() > deadline) throw new Error('Electron 主进程处理入口未就绪');
      await new Promise((r) => setTimeout(r, 200));
    }

    const result = await electronApp.evaluate(
      async (_electronModule: unknown, payload: unknown) => {
        const api = (globalThis as unknown as {
          __importVideo: (request: unknown, outputDir: unknown) => Promise<unknown>;
        }).__importVideo;
        return await api(payload.request, payload.outputDir);
      },
      { request, outputDir: outDir },
    ) as {
      ok?: boolean;
      message?: string;
      report?: {
        alphaSource?: string;
        keying?: string;
        input?: { codec?: string; width?: number; height?: number; fps?: number; durationMs?: number };
        output?: {
          valid?: boolean;
          codec?: string;
          width?: number;
          height?: number;
          fps?: number;
          durationMs?: number;
          hasAlpha?: boolean;
          alphaOpaqueRatio?: number;
          alphaTransparentRatio?: number;
          blackFrameRatio?: number;
          loopSeamless?: boolean;
          footlineDeviationPx?: number;
          warnings?: string[];
          errors?: string[];
        };
        warnings?: string[];
      };
      outputPath?: string;
      outputSha256?: string;
    };

    if (result.ok !== true) {
      throw new Error(result.message ?? '导入处理失败（原因未回填）');
    }

    const report = result.report;
    const output = report?.output;
    const reportPath = join(outDir, 'process-report.json');
    writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

    console.log('✓ 处理完成');
    console.log('  产出物：' + result.outputPath);
    console.log('  sha256：' + result.outputSha256);
    console.log('  源：' + (report?.input?.codec ?? '?') + ' ' + (report?.input?.width ?? '?') + 'x' + (report?.input?.height ?? '?') + ' @' + (report?.input?.fps ?? '?') + 'fps');
    console.log('  产出：' + (output?.codec ?? '?') + ' ' + (output?.width ?? '?') + 'x' + (output?.height ?? '?') + ' @' + (output?.fps ?? '?') + 'fps / ' + (output?.durationMs ?? '?') + 'ms');
    console.log('  抠像：' + (report?.keying ?? '?') + '｜alpha 证据等级：' + (report?.alphaSource ?? '?'));
    console.log('  alpha 实测：不透明 ' + (output?.alphaOpaqueRatio ?? 0).toFixed(3) + ' / 透明 ' + (output?.alphaTransparentRatio ?? 0).toFixed(3));
    console.log('  黑帧占比：' + (output?.blackFrameRatio ?? 0).toFixed(4) + '｜首尾一致：' + (output?.loopSeamless === true ? '是' : '否'));
    if (output?.footlineDeviationPx !== undefined) {
      console.log('  脚底偏差：' + output.footlineDeviationPx.toFixed(1) + 'px（标称 0.97 脚底线）');
    }
    console.log('  报告：' + reportPath);
    const warnings = [...(report?.warnings ?? []), ...(output?.warnings ?? [])];
    if (warnings.length > 0) {
      console.log('  告警：');
      for (const w of warnings) console.log('    · ' + w);
    }
    const errors = output?.errors ?? [];
    if (errors.length > 0) {
      console.log('  错误：');
      for (const e of errors) console.log('    · ' + e);
      process.exitCode = 1;
    }
  } finally {
    await electronApp.close();
    rmSync(workDir, { recursive: true, force: true });
  }
}

// 顶层 await 在 CJS 输出格式下不被支持——用 promise 链收口
main().catch((error: unknown) => {
  console.error('✗ 导入失败：' + (error instanceof Error ? error.message : String(error)));
  process.exit(1);
});
