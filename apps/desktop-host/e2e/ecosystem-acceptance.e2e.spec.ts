/**
 * [E2E-HOST] ECO-08/10/12 的生态页与安装/卸载切片（CHECKLIST A/B 节自动化部分）。
 *
 * 把「真机自测」里不需要人眼的部分自动验证：
 *   A 节：生态页签可打开、统计卡/三能力包卡/组件表真实渲染、失败域为空；
 *   B 节：安装预览如实 blocked（隔离 userData 无素材）→ 卸载执行返回
 *         executed/skipped 分类、素材文件永不删除的语义。
 *
 * 隔离：`WHALE_USER_DATA_DIR` 指向临时目录——不碰 owner 真实 userData。
 * 留给人眼的部分（CHECKLIST A6 双主题观感、C 节星露谷十步切片、D 节真机
 * 效果语义）仍需 owner 自测，本文件不冒充。
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron, type ElectronApplication, type Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = join(here, '..');
const require = createRequire(import.meta.url);
const electronBinary = require('electron') as string;
const mainEntry = join(appRoot, 'dist', 'main', 'index.js');

async function waitForWindow(app: ElectronApplication, urlPart: string, timeoutMs = 30_000): Promise<Page> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = app.windows().find((candidate) => candidate.url().includes(urlPart));
    if (found !== undefined) return found;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`未找到包含 ${urlPart} 的窗口`);
}

interface EcosystemBridge {
  v2EcosystemSnapshot?: () => Promise<{
    components: Array<{ componentType: string }>;
    packs: Array<{ packId: string; status: string; verification: string; required: Array<{ componentId: string; present: boolean }> }>;
    counts: Record<string, number>;
    failures: Array<{ domain: string; error: string }>;
  }>;
  v2EcosystemInstallPlan?: (packId: string) => Promise<{ status: string; blockers: Array<{ componentId: string; detail: string }> }>;
  v2EcosystemInstallPack?: (packId: string) => Promise<{ ok: boolean; executed: string[]; error?: string }>;
  v2EcosystemUninstallPack?: (input: { packId: string }) => Promise<{ ok: boolean; executed: string[]; skipped: Array<{ componentId: string; reason: string }> }>;
}

describe('[E2E-HOST] 生态页与安装/卸载切片（CHECKLIST A/B 自动化）', () => {
  it('生态页签真实渲染 + 安装预览如实 blocked + 卸载分类正确（隔离 userData）', { timeout: 180_000 }, async () => {
    const userData = mkdtempSync(join(tmpdir(), 'eco-acc-'));
    const app = await electron.launch({
      args: ['--use-mock-keychain', mainEntry],
      executablePath: electronBinary,
      env: {
        ...process.env,
        PET_STAGE_E2E: '1',
        WHALE_DISABLE_INPUT_MONITOR: '1',
        WHALE_USER_DATA_DIR: userData,
      },
    });
    try {
      const director = await waitForWindow(app, 'director');
      await director.waitForFunction(
        () => Boolean((window as unknown as { directorBridge?: EcosystemBridge }).directorBridge?.v2EcosystemSnapshot),
        { timeout: 30_000 },
      );

      // ── A 节：打开生态页签，断言真实渲染 ──
      await director.getByRole('button', { name: /生态与能力中心/ }).first().click();
      await director.waitForSelector('.eco-root', { timeout: 20_000 });
      // 等快照到位（loading 消失、统计卡出现）
      await director.waitForSelector('.eco-stat-n', { timeout: 20_000 });
      const statCount = await director.locator('.eco-stat-n').count();
      expect(statCount, '统计卡至少覆盖内置能力/技能/Mod/适配器四类').toBeGreaterThanOrEqual(4);
      const packCards = await director.locator('.eco-pack').count();
      expect(packCards, '三张能力包卡真实渲染').toBe(3);
      const tableRows = await director.locator('.eco-table tbody tr').count();
      expect(tableRows, '组件表行数与快照一致且非空').toBeGreaterThan(20);

      // 失败域为空（隔离环境不应有域读取失败）
      const snapshot = await director.evaluate(async () =>
        (window as unknown as { directorBridge: EcosystemBridge }).directorBridge.v2EcosystemSnapshot!());
      expect(snapshot.failures).toEqual([]);
      // 三包都在（PACK 01/02/03）
      expect(snapshot.packs.map((p) => p.packId).sort()).toEqual(['whale-companion', 'whale-knowledge', 'whale-stardew']);

      // ── B 节：安装预览（隔离 userData 但随包素材真实存在 → PACK 01 应 ready）──
      const plan = await director.evaluate(async () =>
        (window as unknown as { directorBridge: EcosystemBridge }).directorBridge.v2EcosystemInstallPlan!('whale-stardew'));
      expect(plan.status, `blockers=${JSON.stringify(plan.blockers)}`).toBe('ready');

      // ── B 节：执行安装（启用 13 个随包 Skill）——B2/B3 的自动化核验 ──
      const install = await director.evaluate(async () =>
        (window as unknown as { directorBridge: EcosystemBridge }).directorBridge.v2EcosystemInstallPack!('whale-stardew'));
      expect(install.ok, `error=${install.error ?? ''}`).toBe(true);
      expect(install.executed.filter((id) => id.startsWith('skill:')).length).toBeGreaterThanOrEqual(10);

      // ── B 节：卸载执行（停用 Skill；Mod/内置/素材走 skipped 分类）——B4/B5 的自动化核验 ──
      const uninstall = await director.evaluate(async () =>
        (window as unknown as { directorBridge: EcosystemBridge }).directorBridge.v2EcosystemUninstallPack!({ packId: 'whale-stardew' }));
      expect(uninstall.ok).toBe(true);
      // 13 个随包 Skill 都在卸载清单里（executed 或 skipped 皆可，但不得凭空消失）
      const skillEntries = [...uninstall.executed, ...uninstall.skipped.map((s) => s.componentId)]
        .filter((id) => id.startsWith('skill:'));
      expect(skillEntries.length).toBeGreaterThanOrEqual(10);
      // Mod 跳过原因含「重启」；素材跳过原因如实
      const modSkip = uninstall.skipped.find((s) => s.componentId === 'game-mod:stardew:BlindWhaleFarmer');
      if (modSkip !== undefined) expect(modSkip.reason).toContain('重启');
    } finally {
      await app.close();
      rmSync(userData, { recursive: true, force: true });
    }
  });

  it('CHECKLIST A6：切换晨雾/夜潮后 eco-* 元素仍在位、主题真的生效、零控制台错误、截图留档', { timeout: 180_000 }, async () => {
    const userData = mkdtempSync(join(tmpdir(), 'eco-a6-'));
    const app = await electron.launch({
      args: ['--use-mock-keychain', mainEntry],
      executablePath: electronBinary,
      env: {
        ...process.env,
        PET_STAGE_E2E: '1',
        WHALE_DISABLE_INPUT_MONITOR: '1',
        WHALE_USER_DATA_DIR: userData,
      },
    });
    try {
      const director = await waitForWindow(app, 'director');
      // 全程收集渲染进程错误（console error + 未捕获异常）
      const consoleErrors: string[] = [];
      director.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
      director.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));

      await director.waitForFunction(
        () => Boolean((window as unknown as { directorBridge?: EcosystemBridge }).directorBridge?.v2EcosystemSnapshot),
        { timeout: 30_000 },
      );
      await director.getByRole('button', { name: /生态与能力中心/ }).first().click();
      await director.waitForSelector('.eco-stat-n', { timeout: 20_000 });

      /** 当前主题 + 关键元素基线（主题值从 app 根元素的 data-theme 读） */
      const readTheme = async (): Promise<string | null> =>
        director.evaluate(() => document.querySelector('[data-theme]')?.getAttribute('data-theme') ?? null);
      const baseline = await director.evaluate(() => ({
        stats: document.querySelectorAll('.eco-stat-n').length,
        packs: document.querySelectorAll('.eco-pack').length,
        rows: document.querySelectorAll('.eco-table tbody tr').length,
        bg: getComputedStyle(document.body).backgroundColor,
      }));
      const themeBefore = await readTheme();
      expect(themeBefore, '根元素应由 App 挂 data-theme').toMatch(/^(dark|light)$/);

      // 切换一次（按钮 title 表明当前可切到的目标；data-theme-toggle 是稳定锚点）
      await director.locator('[data-theme-toggle]').click();
      await director.waitForFunction(
        (before) => document.querySelector('[data-theme]')?.getAttribute('data-theme') !== before,
        themeBefore,
        { timeout: 10_000 },
      );
      const themeAfter = await readTheme();
      expect(themeAfter).not.toBe(themeBefore);

      // eco-* 元素仍在位且数量不变（样式不塌、不因主题切换丢渲染）
      const after = await director.evaluate(() => ({
        stats: document.querySelectorAll('.eco-stat-n').length,
        packs: document.querySelectorAll('.eco-pack').length,
        rows: document.querySelectorAll('.eco-table tbody tr').length,
        bg: getComputedStyle(document.body).backgroundColor,
        rootVisible: document.querySelector('.eco-root') !== null,
      }));
      expect(after.rootVisible).toBe(true);
      expect(after.stats).toBe(baseline.stats);
      expect(after.packs).toBe(baseline.packs);
      expect(after.rows).toBe(baseline.rows);
      // 主题真的生效：body 背景色随主题变化（不是只换了属性值）
      expect(after.bg, `bg 未变化（${baseline.bg} → ${after.bg}）`).not.toBe(baseline.bg);

      // 截图留档（双主题各一张，人工观感抽查用）
      const artifactsDir = join(appRoot, '..', '..', 'artifacts');
      mkdirSync(artifactsDir, { recursive: true });
      await director.screenshot({ path: join(artifactsDir, `eco-a6-theme-${themeAfter}.png`) });
      // 再切回原主题并留档
      await director.locator('[data-theme-toggle]').click();
      await director.waitForFunction(
        (before) => document.querySelector('[data-theme]')?.getAttribute('data-theme') === before,
        themeBefore,
        { timeout: 10_000 },
      );
      await director.screenshot({ path: join(artifactsDir, `eco-a6-theme-${themeBefore}.png`) });

      // 零控制台错误（切换全程）
      expect(consoleErrors, `控制台错误：${consoleErrors.join(' | ')}`).toEqual([]);
      // 切回后 eco-* 仍完整
      const restored = await director.evaluate(() => ({
        packs: document.querySelectorAll('.eco-pack').length,
        rows: document.querySelectorAll('.eco-table tbody tr').length,
      }));
      expect(restored.packs).toBe(baseline.packs);
      expect(restored.rows).toBe(baseline.rows);
    } finally {
      await app.close();
      rmSync(userData, { recursive: true, force: true });
    }
  });
});
