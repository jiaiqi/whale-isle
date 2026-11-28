import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { _electron as electron } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * [E2E-HOST] V2-P2-11K / V2-P2-11L：工坊「视频动作注册」页签 —— 软件内走通
 *   「外部产物 → 处理段 → 人工审核 → 注册 → 桌宠清单里真的多了一条」。
 *
 * ★ 为什么必须上真 Electron：
 *   这条链路跨**进程边界**（渲染层表单 → preload 桥 → 主进程处理段 → 候选区 → 审核 → 注册 → userData 清单），
 *   任何一环没接上，面板都只会「看起来能用」。只有真实 app 跑起来才算数。
 *
 * ★ 隔离 userData：用应用自带的 `WHALE_USER_DATA_DIR` 覆盖指到临时目录 → 测试角色**不会污染**
 *   Owner 的真实角色库（Chromium 的 `--user-data-dir` 在 Electron 里不生效，不能用）。
 *
 * ★ 素材：
 *   · `idle-clip.webm` = 已处理好的 WebM（直接注册通道）；
 *   · `external-clip.mp4` = 绿幕 + 中央红方块的 **mp4**（处理段通道：必须能吃非 WebM 输入，
 *     且抠像后的 alpha 真值必须由**应用真实解码器**实测，而不是标签推断）。
 */

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = join(here, '..');
const repoRoot = join(appRoot, '..', '..');
const require = createRequire(import.meta.url);
const electronBinary = require('electron') as string;
const mainEntry = join(appRoot, 'dist', 'main', 'index.js');

const HAS_FFMPEG = (() => {
  try {
    execFileSync('which', ['ffmpeg'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

const TEST_CHARACTER_ID = 'e2e-xiaoxing';

/**
 * 在隔离 userData 里预置一个**自定义角色**（真实磁盘格式，不是假对象）。
 *
 * 为什么不用 `custom:clone`：它只允许克隆随包 CrossPet 姿态角色（`crosspet-*`），
 * 克隆不出「带 WebM 清单」的角色形态 —— 而这正是动作片段要注册进去的容器。
 * 这里直接按角色注册表认得的格式落盘：`pet-characters/<id>.json` + `pet-characters/<id>/manifest.json`。
 */
function seedCustomCharacter(userDataDir: string, characterId: string, webmPath: string): void {
  const dir = join(userDataDir, 'pet-characters', characterId);
  mkdirSync(join(dir, 'assets'), { recursive: true });
  const manifestPath = join(dir, 'manifest.json');
  const manifest = {
    petId: characterId,
    renderer: 'webm-alpha',
    licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
    attribution: 'E2E 预置自定义角色',
    width: 640,
    height: 360,
    footlineRatio: 0.97,
    mirrorAllowed: false,
    defaultAction: 'idle',
    actions: [
      {
        actionState: 'idle',
        clips: [
          {
            clipId: '占位待机',
            webmPath: pathToFileURL(webmPath).href,
            loop: true,
            playbackRate: 1,
            fps: 24,
            weight: 1,
            kind: 'LOOP',
            mirrorAllowed: false,
          },
        ],
      },
    ],
    ambientPool: [],
    scripts: [],
  };
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  writeFileSync(
    join(userDataDir, 'pet-characters', `${characterId}.json`),
    `${JSON.stringify({
      id: characterId,
      displayName: '小星（E2E）',
      manifestPath,
      personaPrompt: '你是小星（E2E 预置的自定义角色）。',
      voiceId: 'qiaopi_mengmei',
      anchorRatio: 0.5,
      licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
      builtin: false,
    }, null, 2)}\n`,
    'utf8',
  );
}

async function waitForWindow(app: import('playwright-core').ElectronApplication, urlPart: string, timeoutMs = 40_000): Promise<import('playwright-core').Page> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = app.windows().find((candidate) => candidate.url().includes(urlPart));
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`未找到包含 ${urlPart} 的窗口`);
}

/** 打开工坊 → 视频动作注册页签 → 选中测试用的自定义角色。 */
async function openVideoTab(page: import('playwright-core').Page): Promise<void> {
  await page.click('[data-tab="pet"]');
  await page.waitForSelector('[data-pet-studio]', { timeout: 15_000 });
  await page.click('[data-pet-studio-tab="video"]');
  await page.waitForSelector('[data-media-candidate-panel]', { timeout: 15_000 });
  await page.waitForSelector(`[data-character-chip="${TEST_CHARACTER_ID}"]`, { timeout: 20_000 });
  await page.click(`[data-character-chip="${TEST_CHARACTER_ID}"]`);
  await page.waitForFunction(
    () => !(document.querySelector('[data-action-clip-submit]') as HTMLButtonElement | null)?.disabled,
    { timeout: 20_000 },
  );
}

describe.skipIf(!HAS_FFMPEG)('[E2E-HOST] V2-P2-11K/L 工坊视频动作注册（无 ffmpeg 时跳过）', () => {
  let app: import('playwright-core').ElectronApplication | null = null;
  let workDir = '';
  let webmPath = '';
  let mp4Path = '';

  beforeAll(async () => {
    workDir = mkdtempSync(join(tmpdir(), 'whale-action-studio-e2e-'));
    webmPath = join(workDir, 'idle-clip.webm');
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x414C99:s=640x360:d=2:r=24',
      '-c:v', 'libvpx-vp9', '-b:v', '300k', '-pix_fmt', 'yuv420p',
      webmPath,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    // 外部平台产物：**mp4 + 绿幕**（处理段通道要吃非 WebM 输入）
    mp4Path = join(workDir, 'external-clip.mp4');
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x00FF00:s=640x360:d=2:r=24',
      '-vf', 'drawbox=x=220:y=80:w=200:h=200:color=red@1:t=fill',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
      mp4Path,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });

    const userDataDir = join(workDir, 'userData');
    mkdirSync(userDataDir, { recursive: true });
    seedCustomCharacter(userDataDir, TEST_CHARACTER_ID, webmPath);
    app = await electron.launch({
      args: ['--use-mock-keychain', mainEntry],
      executablePath: electronBinary,
      // ★ 隔离靠应用自带的 WHALE_USER_DATA_DIR 覆盖（Chromium 的 --user-data-dir
      //   在 Electron 里**不生效**，app.getPath('userData') 仍会指到真实目录）。
      env: { ...process.env, PET_STAGE_E2E: '1', WHALE_USER_DATA_DIR: userDataDir },
    });
    const page = await waitForWindow(app, 'director');
    await page.waitForFunction(
      () => Boolean((window as unknown as { directorBridge?: { petActionCatalog?: unknown } }).directorBridge?.petActionCatalog),
      { timeout: 30_000 },
    );
  }, 180_000);

  afterAll(async () => {
    await app?.close();
    app = null;
    if (workDir !== '') rmSync(workDir, { recursive: true, force: true });
  });

  it('动作清单目录（114 项 SSOT）+ 内置角色挡住注册', { timeout: 180_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');

    // ① 动作清单目录：114 项 SSOT + 清单状态（如实透传未冻结状态）
    const catalog = await page.evaluate(() => (window as unknown as {
      directorBridge: {
        petActionCatalog(): Promise<{ ok: boolean; items: Array<{ actionId: string; placement: string }>; slots: string[]; status: string; error?: string }>;
      };
    }).directorBridge.petActionCatalog());
    expect(catalog.ok).toBe(true);
    expect(catalog.items.length).toBe(114);
    expect(catalog.slots.length).toBeGreaterThanOrEqual(11);
    expect(catalog.status).toBe('DRAFT_AWAITING_OWNER_RATIFICATION');

    // ② 桌宠工坊 → 视频动作注册页签
    await page.click('[data-tab="pet"]');
    await page.waitForSelector('[data-pet-studio]', { timeout: 15_000 });
    await page.click('[data-pet-studio-tab="video"]');
    await page.waitForSelector('[data-media-candidate-panel]', { timeout: 15_000 });

    // ③ 内置角色必须**明确挡住注册**（清单随包只读，注册了也不会被播）
    await page.waitForSelector('[data-action-clip-builtin-hint]', { timeout: 10_000 });
    const submitDisabled = await page.locator('[data-action-clip-submit]').isDisabled();
    expect(submitDisabled).toBe(true);
  });

  it('直接注册已处理好的 WebM → 面板与主进程清单都真的有这一条', { timeout: 180_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');
    await openVideoTab(page);

    // 注册：选动作 + 填素材路径 + 提交
    await page.selectOption('[data-action-clip-select]', '待机呼吸休闲');
    await page.fill('[data-action-clip-path]', webmPath);
    await page.click('[data-action-clip-submit]');

    // 面板列出这一条（真实 DOM，不是内部状态）
    await page.waitForSelector('[data-action-clip-item="待机呼吸休闲"]', { timeout: 20_000 });
    const versions = await page.locator('[data-action-clip-item="待机呼吸休闲"] [data-action-clip-versions]').innerText();
    expect(versions).toContain('1 版');

    // 主进程清单与资产登记都真的有它（面板不是假数据）
    const clips = await page.evaluate(async (characterId: string) => {
      const bridge = (window as unknown as {
        directorBridge: {
          petActionClips(id: string): Promise<{ ok: boolean; clips: Array<{ clipId: string; placement: string; versionCount: number; activeVersionId?: string }> }>;
        };
      }).directorBridge;
      return await bridge.petActionClips(characterId);
    }, TEST_CHARACTER_ID);
    expect(clips.ok).toBe(true);
    const registered = clips.clips.find((clip) => clip.clipId === '待机呼吸休闲');
    expect(registered).toBeTruthy();
    expect(registered?.placement).toBe('slot');
    expect(registered?.versionCount).toBe(1);
    expect(registered?.activeVersionId).toBe('v1');
  });

  it('外部产物 → 处理段（真实 ffmpeg + Chromium 抽帧）→ 人工审核 → 一键注册为动作', { timeout: 300_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');
    await openVideoTab(page);

    // 外部平台产物：**mp4**（处理段必须能吃非 WebM 输入，而不是只能透传）
    await page.fill('[data-media-source-path]', mp4Path);
    await page.selectOption('[data-media-action]', '螃蟹走路');
    await page.fill('[data-media-model-id]', 'doubao-seedance-e2e');
    await page.fill('[data-media-generation-params]', '1080p / 2s / seed=42');
    await page.fill('[data-media-duration]', '2000');
    await page.selectOption('[data-media-keying]', 'chroma');
    await page.click('[data-media-submit]');

    // 候选入库：alpha 真值必须由**应用真实解码器**实测（chromium-frame）
    await page.waitForSelector('[data-media-candidate-item]', { timeout: 180_000 });
    const alphaEvidence = await page.locator('[data-media-candidate-alpha]').first().innerText();
    expect(alphaEvidence).toContain('真实解码器实测');
    const ratio = await page.locator('[data-media-candidate-ratio]').first().innerText();
    const transparent = Number(/透明 ([0-9.]+)/.exec(ratio)?.[1] ?? '0');
    // 绿幕抠像后**实测**透明像素确实存在（不是标签推断）
    expect(transparent).toBeGreaterThan(0.3);

    // 人工审核：通过 → 才能注册
    const candidateId = await page.locator('[data-media-candidate-item]').first().getAttribute('data-media-candidate-item');
    expect(candidateId).toBeTruthy();
    const registerDisabled = await page.locator(`[data-media-register="${candidateId}"]`).isDisabled();
    expect(registerDisabled).toBe(true);
    await page.click(`[data-media-review-approve="${candidateId}"]`);
    await page.waitForFunction(
      (id: string) => {
        const el = document.querySelector(`[data-media-candidate-item="${id}"]`);
        return el?.textContent?.includes('approved') === true;
      },
      candidateId as string,
      { timeout: 30_000 },
    );

    // 一键注册为动作 → 桌宠清单里真的多了一条
    await page.click(`[data-media-register="${candidateId}"]`);
    await page.waitForSelector('[data-action-clip-item="螃蟹走路"]', { timeout: 30_000 });
    const clips = await page.evaluate(async (characterId: string) => {
      const bridge = (window as unknown as {
        directorBridge: {
          petActionClips(id: string): Promise<{ ok: boolean; clips: Array<{ clipId: string; placement: string; versionCount: number; activeVersionId?: string }> }>;
        };
      }).directorBridge;
      return await bridge.petActionClips(characterId);
    }, TEST_CHARACTER_ID);
    const registered = clips.clips.find((clip) => clip.clipId === '螃蟹走路');
    expect(registered).toBeTruthy();
    expect(registered?.placement).toBe('slot');
    expect(registered?.versionCount).toBe(1);
    expect(registered?.activeVersionId).toBe('v1');
  });

  it('平台台账：种子平台如实标「未核对」且不预填额度数字，人工核对结论可留档并在候选面板作旁证', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');

    // ① 工坊 → 平台台账
    await page.click('[data-tab="pet"]');
    await page.waitForSelector('[data-pet-studio]', { timeout: 15_000 });
    await page.click('[data-pet-studio-tab="platform"]');
    await page.waitForSelector('[data-platform-ledger-panel]', { timeout: 15_000 });

    // ② 种子平台如实标「未核对」，且**不预填任何额度数字**（不得硬编码历史额度）
    await page.waitForSelector('[data-platform-ledger-item="doubao"]', { timeout: 15_000 });
    const authStatus = await page.locator('[data-platform-ledger-auth-status="doubao"]').innerText();
    expect(authStatus).toContain('未核对');
    for (const kind of ['daily', 'weekly', 'monthly', 'total']) {
      const used = await page.locator(`[data-platform-ledger-item="doubao"] [data-platform-ledger-window-used="${kind}"]`).inputValue();
      const remaining = await page.locator(`[data-platform-ledger-item="doubao"] [data-platform-ledger-window-remaining="${kind}"]`).inputValue();
      expect(used).toBe('');
      expect(remaining).toBe('');
    }

    // ③ 人工核对：勾选「允许直播」+ 状态改为「已核对条款」→ 摘要如实反映三开关
    await page.locator('[data-platform-ledger-item="doubao"] [data-platform-ledger-auth="allowLivestream"]').check();
    await page.locator('[data-platform-ledger-item="doubao"] [data-platform-ledger-auth-state]').selectOption('reviewed');
    const summary = await page.locator('[data-platform-ledger-summary="doubao"]').innerText();
    expect(summary).toContain('直播=允许');
    expect(summary).toContain('商用=不允许');

    // ④ **留档真的落盘**：重载中控台 → 台账仍在、结论仍在（渲染层 IndexedDB，不是内存假象）
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => Boolean((window as unknown as { directorBridge?: { petActionCatalog?: unknown } }).directorBridge?.petActionCatalog),
      { timeout: 30_000 },
    );
    await page.click('[data-tab="pet"]');
    await page.waitForSelector('[data-pet-studio]', { timeout: 15_000 });
    await page.click('[data-pet-studio-tab="platform"]');
    await page.waitForSelector('[data-platform-ledger-summary="doubao"]', { timeout: 15_000 });
    const summaryAfterReload = await page.locator('[data-platform-ledger-summary="doubao"]').innerText();
    expect(summaryAfterReload).toContain('直播=允许');
    const checkedAfterReload = await page.locator('[data-platform-ledger-item="doubao"] [data-platform-ledger-auth="allowLivestream"]').isChecked();
    expect(checkedAfterReload).toBe(true);

    // ⑤ 台账在候选面板作**旁证**（只读参考，不自动改写权利三开关）
    await page.click('[data-pet-studio-tab="video"]');
    await page.waitForSelector('[data-media-candidate-panel]', { timeout: 15_000 });
    await page.fill('[data-media-platform-id]', 'doubao');
    await page.waitForFunction(
      () => document.querySelector('[data-media-ledger-auth]')?.textContent?.includes('直播=允许') === true,
      { timeout: 15_000 },
    );
    const evidence = await page.locator('[data-media-ledger-evidence]').innerText();
    expect(evidence).toContain('台账旁证');
    expect(evidence).toContain('权利三开关仍以人工填写的');
  });

  it('按动作出提示词：选中动作即给出主提示词 / 负面词 / 规格 / 参考图，并如实标未冻结', { timeout: 180_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');
    await openVideoTab(page);

    // ① 选中动作 → 提示词面板出现（同一份 11I 纯函数编译出来的）
    await page.selectOption('[data-media-action]', '螃蟹走路');
    await page.waitForSelector('[data-action-prompt-item="螃蟹走路"]', { timeout: 30_000 });

    // ② 主提示词四段齐全，且异色瞳禁互换在负面词里
    const promptText = await page.locator('[data-action-prompt-text]').innerText();
    expect(promptText).toContain('【外观锁定 · 不得漂移】');
    expect(promptText).toContain('【本镜头】');
    expect(promptText).toContain('【镜头与规格】');
    expect(promptText).toContain('【输入纪律】');
    // 负面词在折叠的 details 里 → 读 textContent（仍读真实 DOM，不读内部状态）
    const negative = (await page.locator('[data-action-prompt-negative]').textContent()) ?? '';
    expect(negative).toContain('紫瞳与金瞳左右互换');

    // ③ 清单状态如实上屏（未冻结就写未冻结）
    const status = await page.locator('[data-action-prompt-status]').innerText();
    expect(status).toContain('未冻结');

    // ④ 参考图只收已批准的，且给的是可显示的本机 file:// URL
    const refCount = await page.locator('[data-action-prompt-ref]').count();
    expect(refCount).toBeGreaterThan(0);
    const refSrc = await page.locator('[data-action-prompt-ref]').first().getAttribute('src');
    expect(refSrc?.startsWith('file://')).toBe(true);

    // ⑤ 复制按钮在（正文可读，复制动作在渲染层）
    expect(await page.locator('[data-action-prompt-copy]').count()).toBe(1);
  });

  it('批量生成预检：预算闸门在真实 app 里拦住未设预算 / 未核对条款 / 额度未确认，补齐后才放行并产出生产计划', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');

    await page.click('[data-tab="pet"]');
    await page.waitForSelector('[data-pet-studio]', { timeout: 15_000 });
    await page.click('[data-pet-studio-tab="platform"]');
    await page.waitForSelector('[data-platform-ledger-panel]', { timeout: 15_000 });

    // ① 批次目录来自 114 项清单（真实清单，不是硬编码）
    await page.waitForSelector('[data-batch-plan-batch="B0-管线验证"]', { timeout: 15_000 });
    expect(await page.locator('[data-batch-plan-batch]').count()).toBe(5);

    // ② 选 flow 平台（种子状态：条款未核对、额度未观察）+ 勾批次 + 填单件成本，但**不填预算**
    await page.selectOption('[data-batch-plan-platform]', 'flow');
    await page.locator('[data-batch-plan-batch="B0-管线验证"]').check();
    await page.fill('[data-batch-plan-cost]', '0.5');
    await page.click('[data-batch-plan-run]');
    await page.waitForSelector('[data-batch-plan-result]', { timeout: 15_000 });

    // ③ **闸门如实阻断**：未设预算 + 条款未核对 + 额度未观察，逐条说明
    const blocked = await page.locator('[data-batch-plan-result]').innerText();
    expect(blocked).toContain('闸门阻断');
    expect(blocked).toContain('未设预算闸门');
    expect(blocked).toContain('平台条款尚未核对');
    expect(blocked).toContain('免费额度从未观察过');
    // 闸门不过 → **不产出生产计划**
    expect(await page.locator('[data-batch-plan-copy]').count()).toBe(0);

    // ④ 人工把 flow 的台账补齐：核对条款 + 认证已登录 + 额度已观察并确认
    await page.locator('[data-platform-ledger-item="flow"] [data-platform-ledger-auth-state]').selectOption('reviewed');
    await page.locator('[data-platform-ledger-item="flow"] [data-platform-ledger-quota-auth-state]').selectOption('authenticated');
    await page.locator('[data-platform-ledger-item="flow"] [data-platform-ledger-window-remaining="daily"]').fill('100');
    await page.locator('[data-platform-ledger-item="flow"] [data-platform-ledger-quota-confirmed]').check();
    await page.locator('[data-platform-ledger-quota-save="flow"]').click();

    // ⑤ 再预检：预算补齐 → 闸门通过，产出生产计划
    await page.fill('[data-batch-plan-max-cost]', '10');
    await page.fill('[data-batch-plan-max-jobs]', '20');
    await page.click('[data-batch-plan-run]');
    await page.waitForFunction(
      () => document.querySelector('[data-batch-plan-result]')?.textContent?.includes('闸门通过') === true,
      { timeout: 15_000 },
    );
    const passed = await page.locator('[data-batch-plan-result]').innerText();
    expect(passed).toContain('本批 5 件');
    expect(passed).toContain('预估总成本 2.5 USD');
    expect(passed).toContain('剩余预算 10 USD');
    expect(passed).toContain('剩余件数 20');

    // ⑥ 过闸门才产出生产计划（复制按钮在位）
    expect(await page.locator('[data-batch-plan-copy]').count()).toBe(1);

    // ⑦ 作业单：每条自带主提示词 / 负面词 / 参考图 / 规格（**与 11N 提示词面板同一份输出**）
    await page.waitForSelector('[data-batch-plan-jobs]', { timeout: 15_000 });
    expect(await page.locator('[data-batch-plan-job]').count()).toBe(5);
    expect(await page.locator('[data-batch-plan-job-copy]').count()).toBe(5);
    // 折叠的 details 里读 textContent（读真实 DOM，不读内部状态）
    const jobPrompt = (await page.locator('[data-batch-plan-job-prompt]').first().textContent()) ?? '';
    expect(jobPrompt).toContain('【外观锁定 · 不得漂移】');
    const jobNegative = (await page.locator('[data-batch-plan-job-negative]').first().textContent()) ?? '';
    expect(jobNegative).toContain('紫瞳与金瞳左右互换');

    // ⑧ 回填本次消耗 → 台账累计更新 → 再预检时剩余预算**真实变小**（剩余预算的真值来源）
    await page.click('[data-batch-plan-apply-usage]');
    await page.waitForFunction(
      () => document.querySelector('[data-platform-ledger-usage="flow"]')?.textContent?.includes('2.5 USD') === true,
      { timeout: 15_000 },
    );
    const usageText = await page.locator('[data-platform-ledger-usage="flow"]').innerText();
    expect(usageText).toContain('2.5 USD');
    expect(usageText).toContain('5 件');

    // 再预检：「已花 / 已用」留空 = 取台账累计 → 剩余预算与剩余件数真实变小
    await page.click('[data-batch-plan-run]');
    await page.waitForFunction(
      () => document.querySelector('[data-batch-plan-result]')?.textContent?.includes('剩余预算 7.5 USD') === true,
      { timeout: 15_000 },
    );
    const afterUsage = await page.locator('[data-batch-plan-result]').innerText();
    expect(afterUsage).toContain('剩余预算 7.5 USD');
    expect(afterUsage).toContain('剩余件数 15');
  });

  it('按文件名反查动作：约定文件名自动匹配动作，匹配不上就如实说不猜', { timeout: 180_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');

    await page.click('[data-tab="pet"]');
    await page.waitForSelector('[data-pet-studio]', { timeout: 15_000 });
    await page.click('[data-pet-studio-tab="video"]');
    await page.waitForSelector('[data-media-candidate-panel]', { timeout: 15_000 });

    // ① 填入作业单的约定文件名 → 失焦 → 自动匹配动作（不用从 114 项下拉里手工挑）
    await page.fill('[data-media-source-path]', '/tmp/xiaoxing-out/002-螃蟹式横挪.mp4');
    await page.locator('[data-media-source-path]').blur();
    await page.waitForFunction(
      () => document.querySelector('[data-media-action]')?.value === '螃蟹走路',
      { timeout: 15_000 },
    );
    expect(await page.locator('[data-media-action]').inputValue()).toBe('螃蟹走路');
    const note = await page.locator('[data-media-action-match-note]').innerText();
    expect(note).toContain('自动匹配');
    expect(note).toContain('螃蟹式横挪');

    // ② **匹配不上就如实说不猜**（平台默认文件名 → 不预填、不覆盖已有选择）
    await page.fill('[data-media-source-path]', '/tmp/xiaoxing-out/doubao_20240101.mp4');
    await page.locator('[data-media-source-path]').blur();
    await page.waitForFunction(
      () => document.querySelector('[data-media-action-match-note]')?.textContent?.includes('未匹配到清单') === true,
      { timeout: 15_000 },
    );
    const missNote = await page.locator('[data-media-action-match-note]').innerText();
    expect(missNote).toContain('不猜');
    expect(await page.locator('[data-media-action]').inputValue()).toBe('螃蟹走路');
  });
});
