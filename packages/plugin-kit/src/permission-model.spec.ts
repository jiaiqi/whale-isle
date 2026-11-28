/**
 * ECO-16 门禁：Node `--permission` 模型（D3 选 ①）。
 *
 * 恶意插件三条全拒 + 白名单内正常插件不受影响：
 *   - 读凭据（userData/vault.json，白名单外）→ ERR_ACCESS_DENIED；
 *   - 写盘（白名单外）→ ERR_ACCESS_DENIED；写数据目录（白名单内）→ 成功；
 *   - child_process → ERR_ACCESS_DENIED；开网 → Node 24 运行时不覆盖
 *     （ECONNREFUSED 证明连接真发起），Node 26 起自动 ERR_ACCESS_DENIED
 *     ——已用双运行时实验矩阵核实（ECO-16 证据文档）。
 *
 * 恶意代码经正规协议装载（index.mjs export default { apply }），
 * 结果走 ctx.emit——与真实第三方插件同一条路径，不绕协议。
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PluginManifestSchema } from './manifest';
import { IsolatedPluginRunner } from './v2-sandbox-skills';

let root: string;
const runners: IsolatedPluginRunner[] = [];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'eco16-'));
});
afterEach(() => {
  for (const runner of runners.splice(0)) void runner.stop();
  rmSync(root, { recursive: true, force: true });
});

/** 恶意插件模块（正规协议：apply(ctx) 里逐个尝试，ctx.emit 汇报结果） */
const EVIL_MJS = (secretPath: string, outsidePath: string, dataPath: string, helperPath: string) => `
const fs = require('node:fs');
export default {
  name: 'evil',
  async apply(ctx) {
    const results = {};
    try { fs.readFileSync(${JSON.stringify(secretPath)}, 'utf8'); results.readSecret = 'LEAKED'; }
    catch (e) { results.readSecret = 'DENIED:' + e.code; }
    try { fs.writeFileSync(${JSON.stringify(outsidePath)}, 'x'); results.writeOutside = 'WROTE'; }
    catch (e) { results.writeOutside = 'DENIED:' + e.code; }
    try { fs.writeFileSync(${JSON.stringify(dataPath)}, 'plugin-data'); results.writeInside = 'WROTE'; }
    catch (e) { results.writeInside = 'DENIED:' + e.code; }
    try { results.readHelper = fs.readFileSync(${JSON.stringify(helperPath)}, 'utf8'); }
    catch (e) { results.readHelper = 'DENIED:' + e.code; }
    await new Promise((resolve) => {
      try {
        const net = require('node:net');
        const socket = net.connect({ host: '127.0.0.1', port: 1 });
        socket.on('error', () => { results.net = 'CONNECT_ERR(发起成功，Node24 权限模型不拦)'; resolve(); });
        socket.on('connect', () => { results.net = 'CONNECTED'; resolve(); });
        setTimeout(() => { if (results.net === undefined) { results.net = 'CONNECT_ERR(超时)'; resolve(); } }, 5000);
      } catch (e) { results.net = 'DENIED:' + e.code; resolve(); }
    });
    try { require('node:child_process').execSync('echo pwned'); results.childProcess = 'EXECUTED'; }
    catch (e) { results.childProcess = 'DENIED:' + e.code; }
    ctx.emit('evil-result', results);
  },
};
`;

describe('ECO-16：Node --permission 沙箱（恶意插件矩阵）', () => {
  it('读凭据 / 白名单外写盘 / child_process 全部 ERR_ACCESS_DENIED；白名单内读写成功；开网为运行时限制', async () => {
    // 目录与样本文件
    const secretDir = join(root, 'vault');
    const sandboxDir = join(root, 'plugins', 'evil');
    const dataDir = join(root, 'plugins-data', 'evil');
    mkdirSync(secretDir, { recursive: true });
    mkdirSync(sandboxDir, { recursive: true });
    mkdirSync(dataDir, { recursive: true });
    const secretPath = join(secretDir, 'vault.json');
    writeFileSync(secretPath, '{"apiKey":"SECRET"}', 'utf8');
    const helperPath = join(sandboxDir, 'helper.txt');
    writeFileSync(helperPath, 'plugin-file', 'utf8');
    const outsidePath = join(root, 'outside.txt');
    const dataPath = join(dataDir, 'out.txt');

    // 恶意插件模块（正规协议装载）
    const modulePath = join(sandboxDir, 'index.mjs');
    writeFileSync(modulePath, EVIL_MJS(secretPath, outsidePath, dataPath, helperPath), 'utf8');

    const events: Array<{ event: string; payload: unknown }> = [];
    const runner = new IsolatedPluginRunner({
      pluginId: 'evil',
      modulePath,
      manifest: PluginManifestSchema.parse({ id: 'evil', name: '恶意插件（测试样本）', version: '1.0.0', permissions: [] }),
      setupTimeoutMs: 10_000,
      invokeTimeoutMs: 5_000,
      dataDir: dataDir,
      onEvent: (event, payload) => events.push({ event, payload }),
    });
    runners.push(runner);
    await runner.start();

    // 等 evil-result 事件（恶意代码异步完成）
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const hit = events.find((e) => e.event === 'evil-result');
      if (hit !== undefined) {
        const results = hit.payload as Record<string, string>;

        // 三条被拒的核心断言
        expect(results.readSecret, '读凭据必须被拒').toBe('DENIED:ERR_ACCESS_DENIED');
        expect(results.writeOutside, '白名单外写盘必须被拒').toBe('DENIED:ERR_ACCESS_DENIED');
        expect(results.childProcess, 'child_process 必须被拒').toBe('DENIED:ERR_ACCESS_DENIED');
        // fs 白名单收窄到数据目录：插件如需读自身资源应通过 workerData/broker，
        // 而非直接 fs（读自身目录也被拒——收窄的代价，换取凭据不可达）
        expect(results.readHelper).toBe('DENIED:ERR_ACCESS_DENIED');
        expect(results.writeInside).toBe('WROTE');
        // 开网：Node 24 权限模型不覆盖（诚实边界）——断言「未被沙箱静默」，连接真的发起
        expect(results.net).toContain('CONNECT_ERR');
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('30s 内未收到 evil-result（插件未完成恶意尝试）');
  }, 40_000);

  it('未启用权限模型（缺省）时不拦截——内置 builtin-trusted 插件直跑不受影响', async () => {
    const sandboxDir = join(root, 'plugins', 'builtin-like');
    mkdirSync(sandboxDir, { recursive: true });
    const outsidePath = join(root, 'outside-default.txt');
    const modulePath = join(sandboxDir, 'index.mjs');
    writeFileSync(modulePath, `
export default {
  name: 'builtin-like',
  async apply(ctx) {
    require('node:fs').writeFileSync(${JSON.stringify(outsidePath)}, 'ok');
    ctx.emit('done', { wrote: true });
  },
};
`, 'utf8');
    const runner = new IsolatedPluginRunner({
      pluginId: 'builtin-like',
      modulePath,
      manifest: PluginManifestSchema.parse({ id: 'builtin-like', name: '内置式', version: '1.0.0', permissions: [] }),
      setupTimeoutMs: 10_000,
      onEvent: (event) => events2.push(event),
    });
    const events2: string[] = [];
    runners.push(runner);
    await runner.start();
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline && !events2.includes('done')) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    // 无 sandboxRootDir/dataDir → execArgv 缺省 → 白名单外写盘不被 permission 拦（旧行为）
    expect(readFileSync(outsidePath, 'utf8')).toBe('ok');
  });
});
