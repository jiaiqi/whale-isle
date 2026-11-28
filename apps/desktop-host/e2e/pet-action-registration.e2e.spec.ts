import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * [REAL-DEVICE] V2-P2-11J：动作 Manifest 注册 → **桌宠真的会播** → 版本回滚。
 *
 * 目的：证明「注册进角色清单的片段，桌宠舞台**真的能播出来**」——
 *   这不是清单 JSON 长得对，而是**真实 Chromium 在 file:// 页面里真实解码了绝对 file:// 的 WebM**。
 *
 * ★ 为什么必须上真 Electron：
 *   · 舞台页是 `file://` 页面，用户自产素材在 userData 下（不在 `./assets` 里），
 *     渲染层只改写 `assets/` 前缀 → 绝对 `file://` URL 能不能被 Chromium 解码，
 *     只能由真实渲染进程回答；
 *   · `<video>` 的 loadeddata / currentTime 推进是**真实播放信号**，不是参数拼接出来的声明。
 *
 * ★ 用的是生产代码，不抄一份近似实现：
 *   · 注册：`pet-action-registration.ts`（真实模块，真实落盘）；
 *   · 角色发现：`character-registry.ts`（真实模块，真实 ipcMain 注册）；
 *   · 播放：`packages/pet-renderer` 的 `WebmVideoRenderer` + 舞台的 `videoFactory`
 *     （与生产舞台**同一个模块**，见 video-factory.ts 的抽取说明）。
 *
 * ★ 真源素材：用 ffmpeg 合成一段真实 640×360@24fps 的 WebM 当「外部平台产物」。
 */

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');
const workDir = join(tmpdir(), 'whale-action-reg-e2e');
const tmpMain = join(workDir, 'action-reg-main.mjs');

const HAS_FFMPEG = (() => {
  try {
    execFileSync('which', ['ffmpeg'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

interface PlayReport {
  src: string | null;
  readyState: number;
  videoWidth: number;
  videoHeight: number;
  currentTime: number;
  paused: boolean;
  devBadge: string | null;
}

interface InspectReport {
  src: string | null;
  currentTime: number;
  paused: boolean;
  readyState: number;
}

/** 合成一段真实可解码的 640×360@24fps WebM（代替外部平台产物）。 */
function makeSourceVideo(path: string): void {
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'color=c=0x414C99:s=640x360:d=2:r=24',
    '-c:v', 'libvpx-vp9', '-b:v', '300k', '-pix_fmt', 'yuv420p',
    path,
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
}

/** 用 esbuild 把真实源码打成 Electron 主进程脚本（不另造一份逻辑）。 */
async function buildElectronMain(): Promise<void> {
  const req = createRequire(join(repoRoot, 'apps', 'desktop-host', 'package.json'));
  const esbuild = req('esbuild') as { build: (opts: Record<string, unknown>) => Promise<unknown> };
  const host = join(repoRoot, 'apps', 'desktop-host', 'src', 'main', 'pet-action-registration.ts');
  const registry = join(repoRoot, 'apps', 'desktop-host', 'src', 'main', 'character-registry.ts');
  await esbuild.build({
    stdin: {
      contents: `
import { app, BrowserWindow } from 'electron';
import { registerActionClip } from ${JSON.stringify(host)};
import { createCharacterRegistry } from ${JSON.stringify(registry)};

const userDataDir = process.env.WHALE_E2E_USER_DATA;
const sourceWebm = process.env.WHALE_E2E_SOURCE;
const pagePath = process.env.WHALE_E2E_PAGE;
const builtinAssetsDir = process.env.WHALE_E2E_BUILTIN;

app.whenReady().then(async () => {
  // ① 真实注册：落盘角色清单 + 角色元数据 + 资产文件
  const registered = registerActionClip({
    userDataDir,
    characterId: 'gemini-astral',
    actionId: '待机呼吸休闲',
    placement: 'slot',
    actionState: 'idle',
    sourceWebmPath: sourceWebm,
    kind: 'LOOP',
  });
  // ② 真实角色注册表：自定义角色必须能被列出来、清单必须能读回
  const registry = createCharacterRegistry({
    userDataDir,
    getPrefs: () => ({ characterId: 'gemini-astral' }),
    setCharacter: () => {},
    builtinAssetsDir,
  });
  const characters = registry.list();
  const target = characters.find((c) => c.id === 'gemini-astral') ?? null;
  const manifestOf = target === null ? null : registry.manifestOf(target);

  // ③ 真实渲染进程：file:// 页面加载生产渲染器 + 生产视频工厂
  const win = new BrowserWindow({
    show: false,
    width: 800,
    height: 600,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  win.webContents.on('console-message', (...args) => {
    try {
      console.log('[page]', JSON.stringify(args.slice(1, 3)));
    } catch {
      /* 忽略日志序列化失败 */
    }
  });
  await win.loadFile(pagePath);

  globalThis.__e2e = {
    registered,
    characters: characters.map((c) => ({
      id: c.id,
      displayName: c.displayName,
      manifestPath: c.manifestPath,
      builtin: c.builtin,
    })),
    manifestOf,
    play: (manifest) => win.webContents.executeJavaScript('window.__play(' + JSON.stringify(manifest) + ')'),
    inspect: () => win.webContents.executeJavaScript('window.__inspect()'),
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
 * 渲染页 bundle：**生产渲染器** + **生产视频工厂** + 一个最小舞台宿主。
 *
 * 宿主只实现 RendererHost 的 DOM 副作用（挂载/显隐/移除/水印/布局），
 * 播放链路（选片段 → 造 video → 等 loadeddata → 播）全部由生产代码承担。
 */
async function buildRendererPage(): Promise<string> {
  const req = createRequire(join(repoRoot, 'apps', 'desktop-host', 'package.json'));
  const esbuild = req('esbuild') as { build: (opts: Record<string, unknown>) => Promise<unknown> };
  const rendererSrc = join(repoRoot, 'packages', 'pet-renderer', 'src', 'webm-renderer.ts');
  const factorySrc = join(repoRoot, 'apps', 'desktop-host', 'src', 'renderer', 'pet-stage', 'video-factory.ts');
  const outfile = join(workDir, 'renderer-bundle.js');
  await esbuild.build({
    stdin: {
      contents: `
import { WebmVideoRenderer } from ${JSON.stringify(rendererSrc)};
import { videoFactory } from ${JSON.stringify(factorySrc)};

const stage = document.getElementById('stage');
const host = {
  mountVideo(handle) { stage.appendChild(handle.el); },
  showVideo(handle) { handle.el.style.opacity = '1'; },
  hideVideo(handle) { handle.el.style.opacity = '0'; },
  detachVideo(handle) { handle.el.remove(); },
  setDevBadge(text) { window.__devBadge = text; },
  applyLayout(layout) { window.__layout = layout; },
  applySquash(pose) { window.__squash = pose; },
};

window.__play = async (manifest) => {
  const renderer = new WebmVideoRenderer({ host, videoFactory });
  await renderer.load(manifest);
  await renderer.play('idle');
  const el = stage.querySelector('video');
  return {
    src: el ? el.src : null,
    readyState: el ? el.readyState : -1,
    videoWidth: el ? el.videoWidth : 0,
    videoHeight: el ? el.videoHeight : 0,
    currentTime: el ? el.currentTime : 0,
    paused: el ? el.paused : true,
    devBadge: window.__devBadge ?? null,
  };
};

window.__inspect = () => {
  const el = stage.querySelector('video');
  return {
    src: el ? el.src : null,
    currentTime: el ? el.currentTime : 0,
    paused: el ? el.paused : true,
    readyState: el ? el.readyState : -1,
  };
};
`,
      resolveDir: repoRoot,
      loader: 'ts',
    },
    bundle: true,
    platform: 'browser',
    format: 'iife',
    outfile,
    logLevel: 'silent',
  });
  const pagePath = join(workDir, 'stage.html');
  writeFileSync(
    pagePath,
    `<!doctype html><html><head><meta charset="utf-8"><title>stage</title></head><body>
<div id="stage" style="position:relative;width:640px;height:360px"></div>
<script src="./renderer-bundle.js"></script></body></html>`,
    'utf8',
  );
  return pagePath;
}

describe.skipIf(!HAS_FFMPEG)('[REAL-DEVICE] V2-P2-11J 动作注册 → 桌宠实际播放（无 ffmpeg 时跳过）', () => {
  let electronApp: import('playwright-core').ElectronApplication | null = null;
  let sourcePath = '';
  let userDataDir = '';

  beforeAll(async () => {
    rmSync(workDir, { recursive: true, force: true });
    mkdirSync(workDir, { recursive: true });
    sourcePath = join(workDir, 'source.webm');
    makeSourceVideo(sourcePath);
    const pagePath = await buildRendererPage();
    await buildElectronMain();
    userDataDir = join(workDir, 'userData');
    electronApp = await electron.launch({
      executablePath: require('electron') as string,
      args: [tmpMain],
      env: {
        ...process.env,
        WHALE_E2E_USER_DATA: userDataDir,
        WHALE_E2E_SOURCE: sourcePath,
        WHALE_E2E_PAGE: pagePath,
        WHALE_E2E_BUILTIN: join(repoRoot, 'apps', 'desktop-host', 'dist', 'renderer', 'pet-stage', 'assets'),
      },
    });
    const deadline = Date.now() + 30_000;
    for (;;) {
      const ready = await electronApp.evaluate(
        () => typeof (globalThis as unknown as { __e2e?: unknown }).__e2e === 'object',
      );
      if (ready) break;
      if (Date.now() > deadline) throw new Error('Electron 主进程 E2E 入口未就绪');
      await new Promise((r) => setTimeout(r, 200));
    }
  }, 180_000);

  afterAll(async () => {
    await electronApp?.close();
    electronApp = null;
    rmSync(workDir, { recursive: true, force: true });
  });

  const call = async <T,>(method: 'play' | 'inspect', payload?: unknown): Promise<T> => {
    const app = electronApp;
    if (app === null) throw new Error('Electron 未启动');
    return await app.evaluate(async (_electron, args: { method: string; payload: unknown }) => {
      const api = (globalThis as unknown as {
        __e2e: { play: (m: unknown) => Promise<unknown>; inspect: () => Promise<unknown> };
      }).__e2e;
      return await (args.method === 'play' ? api.play(args.payload) : api.inspect()) as unknown;
    }, { method, payload }) as T;
  };

  it('注册后角色能被真实角色注册表发现，清单可读回', async () => {
    const app = electronApp;
    if (app === null) throw new Error('Electron 未启动');
    const report = await app.evaluate(() => {
      const api = (globalThis as unknown as {
        __e2e: {
          registered: { ok: boolean; error?: string; webmPath: string; manifestPath: string };
          characters: Array<{ id: string; manifestPath: string; builtin: boolean }>;
          manifestOf: { ok: boolean; error?: string; manifest?: { actions: Array<{ clips: Array<{ webmPath: string }> }> } } | null;
        };
      }).__e2e;
      return api;
    });

    expect(report.registered.ok).toBe(true);
    // 真实角色注册表必须列出这个自定义角色（否则中控台根本选不到它）
    const found = report.characters.find((c) => c.id === 'gemini-astral');
    expect(found).toBeTruthy();
    expect(found?.builtin).toBe(false);
    // 自定义角色的 manifestPath 必须是绝对路径（契约注释要求）
    expect(found?.manifestPath.startsWith('/')).toBe(true);
    // 清单必须能读回且带我们注册的片段
    expect(report.manifestOf?.ok).toBe(true);
    const clips = report.manifestOf?.manifest?.actions?.[0]?.clips ?? [];
    expect(clips.length).toBe(1);
    expect(clips[0]?.webmPath.startsWith('file://')).toBe(true);
  }, 120_000);

  it('桌宠舞台真的播得出：Chromium 真实解码绝对 file:// 的 WebM 并推进播放', async () => {
    const app = electronApp;
    if (app === null) throw new Error('Electron 未启动');
    const manifest = await app.evaluate(() => {
      const api = (globalThis as unknown as {
        __e2e: { manifestOf: { ok: boolean; manifest?: unknown } | null };
      }).__e2e;
      return api.manifestOf?.manifest ?? null;
    });
    expect(manifest).not.toBeNull();

    const play = await call<PlayReport>('play', manifest);
    // 视频元素拿到的就是清单里那条绝对 file:// URL
    expect(play.src).not.toBeNull();
    expect(play.src?.startsWith('file://')).toBe(true);
    // ★ 真实解码：宽高必须是素材真实尺寸（不是 0 —— 0 表示根本没解出来）
    expect(play.videoWidth).toBe(640);
    expect(play.videoHeight).toBe(360);
    expect(play.readyState).toBeGreaterThanOrEqual(2);
    expect(play.paused).toBe(false);
    // DEV 素材水印徽标由生产渲染器挂上（licenseScope=DEV_ONLY_NON_COMMERCIAL）
    expect(play.devBadge).toContain('DEV-ASSET-ONLY');

    // ★ 播放真的在推进（currentTime 增长 = 时间轴在走，不是定格首帧）
    await new Promise((r) => setTimeout(r, 1_200));
    const later = await call<InspectReport>('inspect');
    expect(later.currentTime).toBeGreaterThan(play.currentTime);
    expect(later.paused).toBe(false);
  }, 120_000);

  it('反向对照：指向不存在的文件时必须播放失败，不许静默当成功', async () => {
    const app = electronApp;
    if (app === null) throw new Error('Electron 未启动');
    const manifest = await app.evaluate(() => {
      const api = (globalThis as unknown as {
        __e2e: { manifestOf: { ok: boolean; manifest?: unknown } | null };
      }).__e2e;
      return api.manifestOf?.manifest ?? null;
    });
    expect(manifest).not.toBeNull();

    // 故意把片段路径指向不存在的文件：加载必须失败并抛错
    const broken = JSON.parse(JSON.stringify(manifest)) as {
      actions: Array<{ clips: Array<{ webmPath: string }> }>;
    };
    broken.actions[0]!.clips[0]!.webmPath = 'file:///definitely-missing/xiaoxing.webm';

    await expect(call<PlayReport>('play', broken)).rejects.toBeTruthy();
  }, 120_000);
});
