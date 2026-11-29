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
/** V2-P2-11T：fork 出来的可写副本角色 id（真实随包小鲸 → userData 副本） */
const FORK_CHARACTER_ID = 'e2e-whale-fork';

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

/**
 * ★ V2-P2-11Y：等桌宠窗把清单**换成目标角色**再继续。
 *
 * ★ 为什么必须等（11Y 查出的既有时序缺陷）：
 *   角色切换在渲染层是 `void loadCharacterManifest(character.id)` —— **异步、不阻塞调用方**。
 *   切换完成后有一段窗口期，`renderer.manifest` 仍是**旧角色**的清单 →
 *   「预览精确到条」的 `findManifestClip` 在旧清单里找不到目标 clipId → **回落播槽位**
 *   → 桌宠播的是**旧角色**的片段 → 「点了 A 却没播 A」。
 *   （11U 证据已记过同一现象：「`patch(agentId,{characterId})` 不重载窗口，
 *     窗口 URL 的 characterId 保持旧值，偏好与实际清单短暂不同步」。）
 *
 * ★ 本刀**不修产品侧**（修它要改角色切换的同步语义，超出本刀范围），
 *   只让测试**不再依赖这段脆弱时序**——先等窗口就绪，再断言。
 *   等的判据是渲染层新挂的 `dataset.petCharacterId`（清单加载完成才写）。
 */
async function waitForStageCharacter(stage: import('playwright-core').Page, characterId: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const current = await stage.evaluate(() => document.documentElement.dataset.petCharacterId ?? '');
    if (current === characterId) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`桌宠窗清单未在 ${timeoutMs}ms 内切换到角色 ${characterId}`);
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

  // ─────────────────────── V2-P2-11T：内置角色 → 可写副本（真实随包资产走通） ───────────────────────
  //
  // ★ 为什么这一条重要：11J 的诚实边界第一条写着「未用小星真实资产（E2E 用 ffmpeg 合成素材）」。
  //   小鲸随包**有 114 份真实 WebM**（CC BY-NC-SA 4.0）→ 正好用它把「真实资产 → 桌宠真的在播」
  //   这条链补上，不用生成、不烧任何平台额度、不需要权利授权。
  // ★ 内置角色的清单**随包只读** → 注册动作不会被播；必须先 fork 出**清单可写**的副本。

  it('内置角色 fork 为可写副本：114 份真实随包 WebM 零复制，氛围 75 份提升为正式动作位', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');
    await page.click('[data-tab="pet"]');
    await page.waitForSelector('[data-pet-studio]', { timeout: 15_000 });
    await page.click('[data-pet-studio-tab="video"]');
    await page.waitForSelector('[data-character-chip="blue-whale-maid"]', { timeout: 20_000 });
    await page.click('[data-character-chip="blue-whale-maid"]');

    // fork 区块只在内置角色下出现
    await page.waitForSelector('[data-action-clip-fork]', { timeout: 15_000 });
    await page.fill('[data-action-clip-fork-id]', FORK_CHARACTER_ID);
    await page.click('[data-action-clip-fork-submit]');
    await page.waitForSelector('[data-action-clip-fork-result]', { timeout: 30_000 });
    const resultText = (await page.textContent('[data-action-clip-fork-result]')) ?? '';
    expect(resultText).toContain(FORK_CHARACTER_ID);
    expect(resultText).toContain('12 个动作槽位');
    expect(resultText).toContain('114 个片段');
    expect(resultText).toContain('75 个氛围片段');

    // 副本角色出现在角色注册表，且是自定义角色（builtin=false）
    const characters = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: { characterList(): Promise<Array<{ id: string; builtin: boolean }>> };
      }).directorBridge;
      return await bridge.characterList();
    });
    const forked = characters.find((item) => item.id === FORK_CHARACTER_ID);
    expect(forked).toBeTruthy();
    expect(forked?.builtin).toBe(false);

    // 副本清单的事实：12 槽位 / 114 份唯一素材 / webmPath 全部仍指向随包 assets（零复制）
    const manifest = await page.evaluate(async (id: string) => {
      const bridge = (window as unknown as {
        directorBridge: { characterManifest(i: string): Promise<{ ok: boolean; manifest?: unknown }> };
      }).directorBridge;
      const res = await bridge.characterManifest(id);
      return res.ok ? res.manifest : null;
    }, FORK_CHARACTER_ID);
    expect(manifest).not.toBeNull();
    const shape = manifest as {
      petId: string;
      actions: Array<{ actionState: string; clips: Array<{ clipId: string; webmPath: string }> }>;
      ambientPool: Array<{ clipId: string; webmPath: string }>;
    };
    expect(shape.petId).toBe(FORK_CHARACTER_ID);
    expect(shape.actions.length).toBe(12);
    const ambientSlot = shape.actions.find((action) => action.actionState === 'ambient_pool');
    expect(ambientSlot?.clips.length).toBe(75);
    const allClips = [...shape.actions.flatMap((action) => action.clips), ...shape.ambientPool];
    expect(new Set(allClips.map((clip) => clip.clipId)).size).toBe(114);
    for (const clip of allClips) {
      expect(clip.webmPath.startsWith('assets/blue-whale-maid/')).toBe(true);
    }

    // 切到副本角色，桌宠**真的在播随包的真实 WebM**（读真实 video 元素，不是内部状态）
    const selected = await page.evaluate(async (id: string) => {
      const bridge = (window as unknown as {
        directorBridge: { characterSelect(i: string): Promise<{ ok: boolean; error?: string }> };
      }).directorBridge;
      return await bridge.characterSelect(id);
    }, FORK_CHARACTER_ID);
    expect(selected.ok).toBe(true);

    let stage = electronApp.windows().find((candidate) => candidate.url().includes('pet-stage'));
    if (stage === undefined) {
      await page.evaluate(async (id: string) => {
        const bridge = (window as unknown as {
          directorBridge: { petWindowOpen(agentId: string, characterId?: string): Promise<{ ok: boolean }> };
        }).directorBridge;
        await bridge.petWindowOpen('agent-e2e', id);
      }, FORK_CHARACTER_ID);
      stage = await waitForWindow(electronApp, 'pet-stage', 60_000);
    }
    await stage.waitForFunction(
      () => {
        const video = document.querySelector('video');
        return video !== null && video.readyState >= 2 && (video.getAttribute('src') ?? '') !== '';
      },
      { timeout: 60_000 },
    );
    const src = await stage.evaluate(() => document.querySelector('video')?.getAttribute('src') ?? '');
    expect(src).toContain('assets/blue-whale-maid/');
  });

  it('副本清单可写：在副本上注册新动作 → 主进程清单真的多了一条（绝对 file:// URL）', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');
    await page.click('[data-tab="pet"]');
    await page.waitForSelector('[data-pet-studio]', { timeout: 15_000 });
    await page.click('[data-pet-studio-tab="video"]');
    await page.waitForSelector(`[data-character-chip="${FORK_CHARACTER_ID}"]`, { timeout: 20_000 });
    await page.click(`[data-character-chip="${FORK_CHARACTER_ID}"]`);
    await page.waitForSelector('[data-action-clip-select]', { timeout: 20_000 });

    // 注册一条新动作（复用 11K 既有注册链）
    await page.selectOption('[data-action-clip-select]', '待机呼吸休闲');
    await page.fill('[data-action-clip-path]', webmPath);
    await page.click('[data-action-clip-submit]');
    await page.waitForSelector('[data-action-clip-item="待机呼吸休闲"]', { timeout: 20_000 });

    // 主进程清单里这条真的在，且 webmPath 是**绝对 file:// URL**（与随包相对路径不同 → 证明写的是副本）
    const clips = await page.evaluate(async (characterId: string) => {
      const bridge = (window as unknown as {
        directorBridge: {
          petActionClips(id: string): Promise<{ ok: boolean; clips: Array<{ clipId: string; placement: string; webmPath: string }> }>;
        };
      }).directorBridge;
      return await bridge.petActionClips(characterId);
    }, FORK_CHARACTER_ID);
    expect(clips.ok).toBe(true);
    const registered = clips.clips.find((clip) => clip.clipId === '待机呼吸休闲');
    expect(registered).toBeTruthy();
    expect(registered?.placement).toBe('slot');
    expect(registered?.webmPath.startsWith('file://')).toBe(true);
    // 副本里其余 114 份随包素材仍保持相对路径（未被这次注册改动）
    const bundled = clips.clips.filter((clip) => clip.webmPath.startsWith('assets/blue-whale-maid/'));
    expect(bundled.length).toBeGreaterThanOrEqual(113);
  });

  // ─────────────────────── V2-P2-11U：手动播放某一条片段 ───────────────────────
  //
  // ★ 为什么必须验「指定的那一条」：既有 `pets:preview` 是**全窗广播**，且槽位命中时走
  //   `renderer.play(slot)` → 槽位内多片段按权重**随机挑** → 「Owner 点 A、桌宠播 B」。
  //   预览必须精确：只发给那个角色的窗口，且播 Owner 点的那一条。
  //   本例连续预览**两条不同片段**，断言第二次的 src 变成第二条 → 反证不是随机挑。

  it('手动预览：点哪条播哪条（连续两条，第二条必须替换第一条）', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');

    // 从副本角色的真实清单里取两条氛围片段（不硬编码中文名）
    const picked = await page.evaluate(async (id: string) => {
      const bridge = (window as unknown as {
        directorBridge: {
          characterManifest(i: string): Promise<{
            ok: boolean;
            manifest?: { ambientPool: Array<{ clipId: string; webmPath: string }> };
          }>;
        };
      }).directorBridge;
      const res = await bridge.characterManifest(id);
      const pool = res.ok ? res.manifest?.ambientPool ?? [] : [];
      return pool.slice(0, 2).map((clip) => ({ clipId: clip.clipId, webmPath: clip.webmPath }));
    }, FORK_CHARACTER_ID);
    expect(picked.length).toBe(2);
    const [first, second] = picked;

    // 选中副本角色（工坊角色条）
    await page.click('[data-tab="pet"]');
    await page.waitForSelector('[data-pet-studio]', { timeout: 15_000 });
    await page.click('[data-pet-studio-tab="video"]');
    await page.waitForSelector(`[data-character-chip="${FORK_CHARACTER_ID}"]`, { timeout: 20_000 });
    await page.click(`[data-character-chip="${FORK_CHARACTER_ID}"]`);
    await page.waitForSelector('[data-action-clip-preview]', { timeout: 20_000 });

    const stage = await waitForWindow(electronApp, 'pet-stage', 60_000);
    // ★ V2-P2-11Y：等桌宠窗的清单确实换成**这个副本角色**（切角色是异步重载）
    await waitForStageCharacter(stage, FORK_CHARACTER_ID);
    /** 桌宠舞台上**所有** video 的 src（预览与待机可能同时存在，取集合更稳） */
    /**
     * 桌宠舞台上**所有** video 的 src + currentSrc（预览与待机可能同时存在）。
     *
     * ★ 两种编码都要查：`src` 属性是**未编码**的中文路径（相对路径拼接），
     *   `currentSrc` 才是浏览器解析后的**百分号编码**绝对 URL —— 只查一种会误判。
     */
    const stageSources = async (): Promise<string[]> =>
      await stage.evaluate(() =>
        Array.from(document.querySelectorAll('video')).flatMap((v) => [v.getAttribute('src') ?? '', v.currentSrc ?? '']),
      );
    /** 目标片段是否真的出现在舞台上 */
    const playing = (srcs: string[], clipId: string): boolean =>
      srcs.some((src) => src.includes(clipId) || src.includes(encodeURIComponent(clipId)));

    // ① 预览第一条 → 先确认 IPC 真派发（失败会直接暴露原因），再断言舞台上出现这一条
    const dispatched = await page.evaluate(async (input: { characterId: string; clipId: string }) => {
      const bridge = (window as unknown as {
        directorBridge: {
          petPreviewClip(i: { characterId: string; clipId: string }): Promise<{ ok: boolean; error?: string; dispatched?: boolean }>;
        };
      }).directorBridge;
      return await bridge.petPreviewClip(input);
    }, { characterId: FORK_CHARACTER_ID, clipId: first.clipId });
    expect(dispatched.ok).toBe(true);
    expect(dispatched.dispatched).toBe(true);
    await page.click(`[data-action-clip-preview="${first.clipId}"]`);
    await expect
      .poll(async () => playing(await stageSources(), first.clipId), { timeout: 30_000 })
      .toBe(true);
    const afterFirst = await stageSources();
    expect(playing(afterFirst, first.clipId)).toBe(true);
    // 反证：此刻**不应**出现第二条（还没点它）
    expect(playing(afterFirst, second.clipId)).toBe(false);

    // ② 预览第二条 → **第二条**出现（反证：不是槽位内随机挑，也不是永远播第一条）
    await page.click(`[data-action-clip-preview="${second.clipId}"]`);
    await expect
      .poll(async () => playing(await stageSources(), second.clipId), { timeout: 30_000 })
      .toBe(true);
    const afterSecond = await stageSources();
    expect(playing(afterSecond, second.clipId)).toBe(true);
    // 预览走的是**精确通道**：只发给该角色的窗口，不该把别的桌宠也拽进来
    expect(afterSecond.length).toBe(afterFirst.length);
  });

  it('预览找不到该角色的窗口时如实报错，不静默', { timeout: 180_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');
    const res = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: {
          petPreviewClip(input: { characterId: string; clipId: string }): Promise<{ ok: boolean; error?: string; dispatched?: boolean }>;
        };
      }).directorBridge;
      // 故意用一个没有桌宠窗口的角色
      return await bridge.petPreviewClip({ characterId: 'never-opened-role', clipId: '待机呼吸休闲' });
    });
    expect(res.ok).toBe(false);
    expect(res.dispatched).toBe(false);
    expect(res.error ?? '').toContain('未打开');
  });

  // ─────────────────────── V2-P2-11V：空闲链真的播氛围片段 ───────────────────────
  //
  // ★ 用**内置小鲸**验（不是副本）：它的 75 条氛围片段**只在 ambientPool 里、没有 ambient_pool 槽位**
  //   → 旧行为 `renderer.play(previewActionFor(clipId) ?? 'idle')` 会**回落播 idle**
  //   → 也就是这 75 条**从来没被真正播过**。修复后必须能抓到「落在 ambientPool 且不在 idle」的 src。
  //
  // ★ 时序：空闲链 `setInterval(5s)` + 空闲阈值 30s（AMBIENT_IDLE_MS）→ 最长等 ~90s。

  it('空闲链真的播氛围片段：不再回落成播 idle', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');

    // 切回内置小鲸
    const selected = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: { characterSelect(id: string): Promise<{ ok: boolean }> };
      }).directorBridge;
      return await bridge.characterSelect('blue-whale-maid');
    });
    expect(selected.ok).toBe(true);

    // 读内置小鲸清单：氛围池的素材路径 + idle 槽位的素材路径
    const shape = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: { characterManifest(id: string): Promise<{ ok: boolean; manifest?: unknown }> };
      }).directorBridge;
      const res = await bridge.characterManifest('blue-whale-maid');
      if (!res.ok || res.manifest === undefined) return null;
      const m = res.manifest as {
        ambientPool: Array<{ clipId: string; webmPath: string }>;
        actions: Array<{ actionState: string; clips: Array<{ webmPath: string }> }>;
      };
      const idle = m.actions.find((action) => action.actionState === 'idle');
      return {
        ambient: m.ambientPool.map((clip) => clip.webmPath),
        idle: (idle?.clips ?? []).map((clip) => clip.webmPath),
      };
    });
    expect(shape).not.toBeNull();
    expect(shape!.ambient.length).toBe(75);
    expect(shape!.idle.length).toBeGreaterThan(0);

    const stage = await waitForWindow(electronApp, 'pet-stage', 60_000);
    // ★ V2-P2-11Y：等桌宠窗的清单确实换成小鲸（切角色是异步重载，不等会读到旧清单）
    await waitForStageCharacter(stage, 'blue-whale-maid');

    // ── 门必须先放行 ──
    // ★ 诊断可观测：空闲链把门的判定挂到 `dataset.ambientGate`（allowed / 拒绝原因）。
    //   这不是调试残留，而是 11V 的修复前提 —— 本例要**先证明门放行**，再证明播对了内容。
    await expect
      .poll(
        async () => await stage.evaluate(() => document.documentElement.dataset.ambientGate ?? '(unset)'),
        { timeout: 120_000, intervals: [500] },
      )
      .toBe('allowed');

    // ── 门放行后，播的必须是「氛围池里挑中的那一条」 ──
    // 反证：旧行为 `renderer.play(previewActionFor(clipId) ?? 'idle')` 会回落播 idle
    //   → src 落在 idle 槽位里 → 本断言必失败。
    await expect
      .poll(
        async () => {
          const srcs = await stage.evaluate(() =>
            Array.from(document.querySelectorAll('video')).map((v) => v.getAttribute('src') ?? ''),
          );
          return srcs.some((src) => {
            const rel = src.replace(/^\.\//, '');
            return shape!.ambient.includes(rel) && !shape!.idle.includes(rel);
          });
        },
        { timeout: 150_000, intervals: [400] },
      )
      .toBe(true);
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
  // ─────────────────────── V2-P2-11W：修「点 A 播 B」 ───────────────────────
  //
  // ★ 既有 `pet:preview`（中控台「推到桌面桌宠试播」走的就是它）拿到 clipId 后走的是
  //   `renderer.play(槽位)` → 渲染器**在槽位内按权重随机挑** → Owner 点 A、桌宠播 B。
  //   本例用**内置小鲸**验「点哪条播哪条」（真实 webm 素材、随包入库）。
  //
  // ★ 为什么这个反证是**确定性**的（不是概率）：
  //   `play(action)` 有「同动作短路」（`action === activeAction` → 直接 return，什么都不播）。
  //   旧行为连续预览**同一槽位**的两条时，第二步会因短路**根本不播** →
  //   「第二条必须出现、第一条必须消失」的断言**必失败**（无论第一步随机挑中哪一条）。
  //   修复后走 `playClip(clip, action)`，**不受同动作短路影响** → 第二步照播。

  it('动作试播：点哪条播哪条（同槽位连续两条，第二条必须替换第一条）', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');

    // 切回内置小鲸（真实 webm 素材）
    const selected = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: { characterSelect(id: string): Promise<{ ok: boolean }> };
      }).directorBridge;
      return await bridge.characterSelect('blue-whale-maid');
    });
    expect(selected.ok).toBe(true);

    // 从真实清单里挑一个「槽位内有多条 clip」的槽位，取前两条（不硬编码中文名）
    const shape = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: { characterManifest(i: string): Promise<{ ok: boolean; manifest?: unknown }> };
      }).directorBridge;
      const res = await bridge.characterManifest('blue-whale-maid');
      if (!res.ok || res.manifest === undefined) return null;
      const m = res.manifest as {
        actions: Array<{ actionState: string; clips: Array<{ clipId: string; webmPath: string }> }>;
      };
      const multi = m.actions
        .filter((action) => action.clips.length >= 2)
        .sort((a, b) => b.clips.length - a.clips.length);
      const slot = multi[0];
      if (slot === undefined) return null;
      return {
        slot: slot.actionState,
        clips: slot.clips.slice(0, 2).map((clip) => ({
          clipId: clip.clipId,
          fileName: clip.webmPath.split('/').pop() ?? clip.webmPath,
        })),
      };
    });
    expect(shape).not.toBeNull();
    expect(shape!.clips.length).toBe(2);
    expect(shape!.clips[0]!.fileName).not.toBe(shape!.clips[1]!.fileName);

    const stage = await waitForWindow(electronApp, 'pet-stage', 60_000);
    // ★ V2-P2-11Y：等桌宠窗的清单确实换成小鲸（切角色是异步重载，不等会读到旧清单）
    await waitForStageCharacter(stage, 'blue-whale-maid');
    /** 桌宠舞台上所有 video 的 src + currentSrc（未编码 / 百分号编码两种都要查） */
    const stageSources = async (): Promise<string[]> =>
      await stage.evaluate(() =>
        Array.from(document.querySelectorAll('video')).flatMap((v) => [v.getAttribute('src') ?? '', v.currentSrc ?? '']),
      );
    const has = (srcs: string[], fileName: string): boolean =>
      srcs.some((src) => src.includes(fileName) || src.includes(encodeURIComponent(fileName)));

    /** 走既有 `pet:preview` 通道（与中控台「推到桌面桌宠试播」同一条路） */
    const preview = async (slot: string, clipId: string): Promise<boolean> =>
      await page.evaluate(async (input: { slot: string; clipId: string }) => {
        const bridge = (window as unknown as {
          directorBridge: { petsPreview(a: string, c: string | null): Promise<{ ok: boolean }> };
        }).directorBridge;
        const res = await bridge.petsPreview(input.slot, input.clipId);
        return res.ok;
      }, { slot, clipId });

    // ① 预览第一条 → 断言舞台出现的是**这一条**
    const first = shape!.clips[0]!;
    expect(await preview(shape!.slot, first.clipId)).toBe(true);
    await expect
      .poll(async () => has(await stageSources(), first.fileName), { timeout: 30_000, intervals: [300] })
      .toBe(true);

    // ② 同一槽位的第二条 → 必须**替换**第一条
    //    ★ 反证：旧行为走 `renderer.play(槽位)` → 「同动作短路」→ 第二步根本不播 → 断言必失败
    const second = shape!.clips[1]!;
    expect(await preview(shape!.slot, second.clipId)).toBe(true);
    await expect
      .poll(
        async () => {
          const srcs = await stageSources();
          return has(srcs, second.fileName) && !has(srcs, first.fileName);
        },
        { timeout: 30_000, intervals: [300] },
      )
      .toBe(true);
  });

  // ─────────────────────── V2-P2-11X：模型主动表达花活意图 ───────────────────────
  //
  // ★ 链路：模型在决策 intent 里写 `[花活:类别]` → 主进程解析 → 按类别挑一条氛围片段
  //   → 用 11U 的精确通道 `pet:preview-clip` 派发给该角色的桌宠窗 → 桌宠播**那一条**。
  // ★ 本例走同一条执行路径的**手动入口**（IPC）：「模型是否真的写标记」需要真实 LLM 才能验，
  //   而「意图 → 挑片段 → 精确派发 → 桌宠真的在播」这一段是**确定性的**，必须真机验。
  //
  // ★ 反证：先调一个**不存在**的类别 → 必须 ok=false / dispatched=false，且桌宠**没有**在播任何氛围片段。

  it('花活意图：按类别挑一条氛围片段并真的播出来', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');

    // 切回内置小鲸（真实 webm 素材 + 75 条氛围池）
    const selected = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: { characterSelect(id: string): Promise<{ ok: boolean }> };
      }).directorBridge;
      return await bridge.characterSelect('blue-whale-maid');

    expect(selected.ok).toBe(true);

    // 从真实清单里取「玩」类的全部片段（不硬编码中文名）
    const shape = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: { characterManifest(i: string): Promise<{ ok: boolean; manifest?: unknown }> };
      }).directorBridge;
      const res = await bridge.characterManifest('blue-whale-maid');
      if (!res.ok || res.manifest === undefined) return null;
      const m = res.manifest as {
        ambientPool: Array<{ clipId: string; webmPath: string; category: string }>;
      };
      const inCategory = m.ambientPool.filter((clip) => clip.category === '玩');
      return {
        category: '玩',
        clips: inCategory.map((clip) => ({
          clipId: clip.clipId,
          fileName: clip.webmPath.split('/').pop() ?? clip.webmPath,
        })),
        allPaths: m.ambientPool.map((clip) => clip.webmPath),
      };
    });
    expect(shape).not.toBeNull();
    expect(shape!.clips.length).toBeGreaterThan(0);

    const stage = await waitForWindow(electronApp, 'pet-stage', 60_000);
    // ★ V2-P2-11Y：等桌宠窗的清单确实换成小鲸（切角色是异步重载，不等会读到旧清单）
    await waitForStageCharacter(stage, 'blue-whale-maid');
    /** 桌宠舞台上所有 video 的 src + currentSrc（未编码 / 百分号编码两种都要查） */
    const stageSources = async (): Promise<string[]> =>
      await stage.evaluate(() =>
        Array.from(document.querySelectorAll('video')).flatMap((v) => [v.getAttribute('src') ?? '', v.currentSrc ?? '']),
      );
    const has = (srcs: string[], fileName: string): boolean =>
      srcs.some((src) => src.includes(fileName) || src.includes(encodeURIComponent(fileName)));

    // ① 反证：类别不存在 → 如实不播（ok=false），桌宠也没在播任何氛围池片段
    const missing = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: {
          petAmbientPerform(i: { category: string }): Promise<{ ok: boolean; dispatched: boolean; clipId: string }>;
        };
      }).directorBridge;
      return await bridge.petAmbientPerform({ category: '这个类别不存在' });
    });
    expect(missing.ok).toBe(false);
    expect(missing.dispatched).toBe(false);
    expect(missing.clipId).toBe('');
    // ★ 只断言 **API 层**的如实失败：**不再断言桌宠此刻没在播氛围片段** ——
    //   11V 的空闲链会在「空闲 30s」后自己播一条氛围片段，与本用例无关却会打破该断言
    //   （首次跑偶发失败的根因）。「不存在的类别」在清单里本就不存在，
    //   程序**没有**替换成别的类别 —— 那正是 `pickAmbientByCategory` 单测锁住的行为。

    // ② 正向：按「玩」类挑一条 → 必须真的派发，且桌宠播的正是那一条
    const performed = await page.evaluate(async (input: { category: string }) => {
      const bridge = (window as unknown as {
        directorBridge: {
          petAmbientPerform(i: { category: string }): Promise<{ ok: boolean; dispatched: boolean; clipId: string; error?: string }>;
        };
      }).directorBridge;
      return await bridge.petAmbientPerform(input);
    }, { category: shape!.category });
    expect(performed.ok).toBe(true);
    expect(performed.dispatched).toBe(true);
    // 返回的 clipId 必须**属于该类别**（不能挑到别的类别去）
    expect(shape!.clips.map((c) => c.clipId)).toContain(performed.clipId);

    const target = shape!.clips.find((c) => c.clipId === performed.clipId)!;
    await expect
      .poll(async () => has(await stageSources(), target.fileName), { timeout: 30_000, intervals: [300] })
      .toBe(true);
  });

});

  // ─────────────────────── V2-P2-11Y：花活频率节流 + 引导真正接进模型 ───────────────────────
  //
  // ★ 本刀修的是 11X 的两个真实缺口：
  //   ① **11X 的提示词引导接在死字段上** —— `blue-whale-maid.json` 的 `systemPromptTemplate`
  //      没有生产消费方，LLM 实际读的是 `autodrive-host` 那个惰性 personaPrompt 取值函数
  //      → 模型从来没收到过花活引导，也就从来没理由去写 `[花活:类别]`。
  //   ② **频率不可控** —— 提示词只说「偶尔」，模型可能每次决策都写。
  //
  // ★ 本例组证明两件事：
  //   A. 节流**真的拦得住**（连续两次 → 第二次被拒且如实报出原因）；
  //   B. 花活引导**真的进了生效的 persona prompt**（且带动态的「刚做过」状态）——
  //      这是 11X 缺的那一半，用**只读诊断通道**直接读到「传给 llm-planner 的那一份」。

  it('花活频率节流：连续两次 → 第二次被拦下并如实报出原因', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');

    const selected = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: { characterSelect(id: string): Promise<{ ok: boolean }> };
      }).directorBridge;
      return await bridge.characterSelect('blue-whale-maid');
    });
    expect(selected.ok).toBe(true);

    // ★ V2-P2-11Y：等桌宠窗的清单确实换成小鲸（切角色是异步重载，不等会读到旧清单）
    const stage = await waitForWindow(electronApp, 'pet-stage', 60_000);
    await waitForStageCharacter(stage, 'blue-whale-maid');

    // 第一次：应当成功派发
    const first = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: {
          petAmbientPerform(i: { category: string }): Promise<{
            ok: boolean; dispatched: boolean; clipId: string; error?: string;
          }>;
        };
      }).directorBridge;
      return await bridge.petAmbientPerform({ category: '玩' });
    });
    expect(first.ok).toBe(true);
    expect(first.dispatched).toBe(true);
    expect(first.clipId).not.toBe('');

    // 第二次（**立刻**）→ 必须被节流拦下
    const second = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: {
          petAmbientPerform(i: { category: string }): Promise<{
            ok: boolean; dispatched: boolean; clipId: string; error?: string;
          }>;
        };
      }).directorBridge;
      return await bridge.petAmbientPerform({ category: '吃' });
    });
    expect(second.ok).toBe(false);
    expect(second.dispatched).toBe(false);
    expect(second.clipId).toBe('');
    // 如实报出「为什么没播」——不许静默
    expect(second.error ?? '').toContain('最小间隔');
  });

  it('花活引导真的进了生效的 persona prompt（且带动态状态）', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');

    // ① 引导必须在**真正生效**的 persona prompt 里
    const before = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: {
          petAmbientRuntimeStatus(): Promise<{
            personaPrompt: string; lastPerformAt: number; lastCategory: string; recentClipIds: string[];
          }>;
        };
      }).directorBridge;
      return await bridge.petAmbientRuntimeStatus();
    });
    // 模型必须知道**怎么写**、**有哪些类别**、**什么时候不要写**
    expect(before.personaPrompt).toContain('[花活:类别]');
    expect(before.personaPrompt).toContain('intent');
    expect(before.personaPrompt).toContain('不要加');
    for (const category of ['玩', '小动作', '吃', '余额', '时节']) {
      expect(before.personaPrompt, category).toContain(category);
    }
    // ★ 角色自己的 persona **不能被引导吃掉**（拼接必须两段都在）
    expect(before.personaPrompt).toContain('你是');

    // ② 触发一次花活 → 运行时状态必须留下记录，且引导里出现**动态的「刚做过」**
    //    （成功与否都无所谓：只要发生过，状态就该有记录；
    //      若被上一用例的节流拦下，lastPerformAt 早已 > 0，断言同样成立）
    await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: {
          petAmbientPerform(i: { category: string }): Promise<{ ok: boolean }>;
        };
      }).directorBridge;
      await bridge.petAmbientPerform({ category: '玩' });
    });

    const after = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: {
          petAmbientRuntimeStatus(): Promise<{
            personaPrompt: string; lastPerformAt: number; lastCategory: string; recentClipIds: string[];
          }>;
        };
      }).directorBridge;
      return await bridge.petAmbientRuntimeStatus();
    });
    expect(after.lastPerformAt).toBeGreaterThan(0);
    expect(after.lastCategory).not.toBe('');
    expect(after.recentClipIds.length).toBeGreaterThan(0);
    // ★ 引导必须**动态**带上「你刚做过什么」——这才是从源头抑制刷屏的那一半
    expect(after.personaPrompt).toMatch(/上一次|刚刚/);
    expect(after.personaPrompt).toContain(after.lastCategory);
  });

  // ─────────────────────── V2-P2-11Z：切角色后立刻预览，不能播旧角色 ───────────────────────
  //
  // ★ 缺陷：`pets:preview` 是**全窗广播**，渲染层用**自己当前持有的清单**去定位 clipId。
  //   角色切换在渲染层是**异步重载**（`void loadCharacterManifest(character.id)`），
  //   切完到清单就绪之间有一段窗口期 → 这时预览「新角色」的片段：
  //     · 新角色的 clipId 在旧清单里不存在 → 精确定位落空 → **回落播槽位** → **播了旧角色的动作**。
  //   ★ 必须用 **clipId 与旧角色完全不同**的自定义角色来复现：
  //     fork 副本与小鲸**共享 clipId**（11T 素材零复制）→ 落空不了 → 测不出这个缺陷。
  //   ★ 本用例**故意不等**清单就绪 —— 等不到的那段窗口期，正是要验的东西。

  it('★ 切角色后立刻预览：桌宠必须播「新角色」的片段，不能播旧角色的', { timeout: 240_000 }, async () => {
    const electronApp = app;
    if (electronApp === null) throw new Error('Electron 未启动');
    const page = await waitForWindow(electronApp, 'director');
    const stage = await waitForWindow(electronApp, 'pet-stage', 60_000);

    /** 桌宠舞台上所有 video 的 src + currentSrc（未编码 / 百分号编码两种都要查） */
    const stageSources = async (): Promise<string[]> =>
      await stage.evaluate(() =>
        Array.from(document.querySelectorAll('video')).flatMap((v) => [v.getAttribute('src') ?? '', v.currentSrc ?? '']),
      );

    // ① 切到**自定义角色**并等就绪（起点：渲染层持自定义角色清单，只有 1 个 clip）
    await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: { characterSelect(id: string): Promise<{ ok: boolean }> };
      }).directorBridge;
      await bridge.characterSelect('e2e-xiaoxing');
    });
    await waitForStageCharacter(stage, 'e2e-xiaoxing');

    // ② 从**真实清单**取小鲸的一条片段（不硬编码 clipId）
    const whale = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        directorBridge: { characterManifest(i: string): Promise<{ ok: boolean; manifest?: unknown }> };
      }).directorBridge;
      const res = await bridge.characterManifest('blue-whale-maid');
      if (!res.ok || res.manifest === undefined) return null;
      const m = res.manifest as {
        actions: Array<{ actionState: string; clips: Array<{ clipId: string; webmPath: string }> }>;
      };
      const slot = m.actions.find((a) => a.clips.length > 0);
      const clip = slot?.clips[0];
      if (slot === undefined || clip === undefined) return null;
      return {
        slot: slot.actionState,
        clipId: clip.clipId,
        fileName: clip.webmPath.split('/').pop() ?? clip.webmPath,
      };
    });
    expect(whale).not.toBeNull();

    // ③ ★ **同一个 evaluate 内**连发「切角色 → 立刻预览」：
    //   角色切换在渲染层是异步重载（清单还要过一次 IPC 才能拿到），
    //   两条请求连着发 → 预览必然落在「清单还没换」的窗口期里。
    const previewed = await page.evaluate(async (input: { slot: string; clipId: string }) => {
      const bridge = (window as unknown as {
        directorBridge: {
          characterSelect(id: string): Promise<{ ok: boolean }>;
          petsPreview(action: string, clipId: string | null): Promise<{ ok: boolean }>;
        };
      }).directorBridge;
      await bridge.characterSelect('blue-whale-maid');
      // ★ 不等清单就绪，立刻预览新角色（小鲸）的那一条
      return await bridge.petsPreview(input.slot, input.clipId);
    }, { slot: whale!.slot, clipId: whale!.clipId });
    expect(previewed.ok).toBe(true);

    // ④ ★★ **核心断言**：桌宠播的是**小鲸**的那一条（随包 assets 路径），
    //   **旧角色（自定义角色）的素材不得出现**。
    //   ★ 只断言「小鲸 fileName 出现」是**弱断言** —— 桌宠窗里可能残留着之前预览过的
    //     小鲸 video（11U 的老教训：断言在骗人）。
    //   ★ 真正能抓住这个缺陷的是「旧角色素材不得出现」：
    //     旧行为 = 精确定位落空 → 回落播**旧角色**的槽位 → 旧角色素材出现 → 断言失败。
    await expect
      .poll(async () => {
        const srcs = await stageSources();
        return srcs.some((src) => src.includes(whale!.fileName) || src.includes(encodeURIComponent(whale!.fileName)));
      }, { timeout: 30_000, intervals: [300] })
      .toBe(true);
    const after = await stageSources();
    expect(
      after.some((src) => src.includes('idle-clip.webm')),
      '切角色后立刻预览却播了旧角色的素材（idle-clip.webm）——精确定位落空后回落播了旧角色槽位',
    ).toBe(false);
  });

});
