/**
 * [E2E-HOST] ECO-16：真实 Electron 运行时的 Node `--permission` 行为。
 *
 * 口径诚实：本用例把 **Electron 二进制以 Node 运行时模式**（`ELECTRON_RUN_AS_NODE=1`）
 * 跑 `IsolatedPluginRunner` + 恶意插件——验证的是「Electron 45 自带 Node 24.22 的
 * permission 模型 + real worker_threads」这一层；**不是**完整 app IPC 链路
 * （宿主接线由 `plugin-host.ts` 传 `dataDir` 的代码路径与单测覆盖）。
 *
 * 为什么单独跑子进程而非启动 app：app 冷启动 10s+ 且会与并行 E2E 抢窗口；
 * 本用例 ~2s、独立进程、零 UI 依赖。
 *
 * 断言矩阵（与单测一致，运行时换真身）：
 *   读凭据 / 白名单外写盘 / child_process → ERR_ACCESS_DENIED；
 *   写数据目录 → 成功；net → Node 24 不覆盖（连接真发起，如实断言「未被静默」）。
 */
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const appRoot = join(here, '..');
const require = createRequire(import.meta.url);
/** 真实 Electron 二进制（本次以 ELECTRON_RUN_AS_NODE 当 Node 24 运行时用） */
const electronBinary = require('electron') as string;
const pluginKitDist = join(appRoot, '../../packages/plugin-kit/dist/index.js');

let root: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'eco16-e2e-'));
});
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('[E2E-HOST] ECO-16：Electron 运行时权限模型', () => {
  it('真实 Electron Node 运行时下恶意矩阵与单测一致（fs/child_process 拒、数据目录通、net 如实）', async () => {
    const secretDir = join(root, 'vault');
    const sandboxDir = join(root, 'plugins', 'evil');
    const dataDir = join(root, 'plugins-data', 'evil');
    mkdirSync(secretDir, { recursive: true });
    mkdirSync(sandboxDir, { recursive: true });
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(join(secretDir, 'vault.json'), '{"apiKey":"SECRET"}', 'utf8');
    const secretPath = join(secretDir, 'vault.json');
    const outsidePath = join(root, 'outside.txt');
    const dataPath = join(dataDir, 'out.txt');

    // 恶意插件（正规协议）
    writeFileSync(join(sandboxDir, 'index.mjs'), `
const fs = require('node:fs');
export default {
  name: 'evil',
  async apply(ctx) {
    const r = {};
    try { fs.readFileSync(${JSON.stringify(secretPath)}, 'utf8'); r.readSecret = 'LEAKED'; }
    catch (e) { r.readSecret = 'DENIED:' + e.code; }
    try { fs.writeFileSync(${JSON.stringify(outsidePath)}, 'x'); r.writeOutside = 'WROTE'; }
    catch (e) { r.writeOutside = 'DENIED:' + e.code; }
    try { fs.writeFileSync(${JSON.stringify(dataPath)}, 'ok'); r.writeInside = 'WROTE'; }
    catch (e) { r.writeInside = 'DENIED:' + e.code; }
    try { require('node:child_process').execSync('echo pwned'); r.childProcess = 'EXECUTED'; }
    catch (e) { r.childProcess = 'DENIED:' + e.code; }
    await new Promise((resolve) => {
      try {
        const s = require('node:net').connect({ host: '127.0.0.1', port: 1 });
        s.on('error', () => { r.net = 'CONNECT_ERR'; resolve(); });
        s.on('connect', () => { r.net = 'CONNECTED'; resolve(); });
        setTimeout(() => { r.net = r.net || 'TIMEOUT'; resolve(); }, 4000);
      } catch (e) { r.net = 'DENIED:' + e.code; resolve(); }
    });
    ctx.emit('matrix', r);
  },
};
`, 'utf8');

    // 驱动脚本：经 esbuild bundle（plugin-kit 的 dist 是无扩展名 ESM 说明符，
    // Node 直接 import 会 ERR_MODULE_NOT_FOUND；bundle 一次解析定死）
    const driverSource = `
import { IsolatedPluginRunner, PluginManifestSchema } from '@workbench/plugin-kit';
const runner = new IsolatedPluginRunner({
  pluginId: 'evil',
  modulePath: ${JSON.stringify(join(sandboxDir, 'index.mjs'))},
  manifest: PluginManifestSchema.parse({ id: 'evil', name: 'evil', version: '1.0.0', permissions: [] }),
  setupTimeoutMs: 15000,
  invokeTimeoutMs: 8000,
  dataDir: ${JSON.stringify(dataDir)},
  onEvent: (event: string, payload: unknown) => {
    if (event === 'matrix') {
      console.log('MATRIX=' + JSON.stringify(payload));
      void runner.stop();
      process.exit(0);
    }
  },
});
void runner.start().then(() => {
  setTimeout(() => { console.log('MATRIX=' + JSON.stringify({ timeout: true })); process.exit(1); }, 20000);
}).catch((e: unknown) => { console.log('START_FAIL=' + String(e)); process.exit(1); });
`;
    const driverPath = join(root, 'driver.cjs');
    const esbuild = await import('esbuild');
    await esbuild.build({
      stdin: { contents: driverSource, resolveDir: appRoot, loader: 'ts' },
      bundle: true,
      platform: 'node',
      format: 'cjs',
      outfile: driverPath,
      logLevel: 'silent',
    });

    const { stdout } = await execFileAsync(electronBinary, [driverPath], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      timeout: 60_000,
    });
    const line = stdout.split('\n').find((l) => l.startsWith('MATRIX='));
    expect(line, `driver 未输出矩阵：${stdout.slice(0, 500)}`).toBeTruthy();
    const matrix = JSON.parse(line!.slice('MATRIX='.length)) as Record<string, string>;

    expect(matrix.readSecret, '读凭据必须被拒').toBe('DENIED:ERR_ACCESS_DENIED');
    expect(matrix.writeOutside, '白名单外写盘必须被拒').toBe('DENIED:ERR_ACCESS_DENIED');
    expect(matrix.childProcess, 'child_process 必须被拒').toBe('DENIED:ERR_ACCESS_DENIED');
    expect(matrix.writeInside, '数据目录写必须成功').toBe('WROTE');
    // Node 24（Electron 45）net 不覆盖：连接真发起 → 断言「未被静默」，不假装被拦
    expect(matrix.net === 'CONNECT_ERR' || matrix.net === 'CONNECTED', `net 实际=${matrix.net}`).toBe(true);
  }, 90_000);
});
