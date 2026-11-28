import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';
import { describe, expect, it } from 'vitest';

/**
 * [REAL-DEVICE] V2-P2-11E：睡眠三段（start → loop → end）真实链路验收。
 *
 * 目的：在**真实 Electron + 真实资产 + 真实清单**下证明整条睡眠状态机成立：
 *   ① 入睡 → 舞台播「睡觉-开始」（start 段，一次性）
 *   ② start 段**真的播完**（DOM 原生 ended）→ 运行时**自动**接「睡觉-循环」（loop 段）
 *   ③ 醒来 → 舞台播「睡觉-起来」（end 段，一次性）
 *   ④ end 段真的播完 → 运行时**自动**回 idle
 *
 * ★ 走**应用自身的完整路径**：真实用户入口（__petStageTest.toggleSleep → toggleSleep/wakeUp）
 *   → 剧本通道（scriptPlayer.trigger）→ 段位选择（clipOf 按 segmentRole）→ 渲染器
 *   → 真实媒体结束信号（DOM ended）→ 续播决策（handleScriptEnded）→ 下一段。
 * ★ 清单是 `tools/scripts/gen-pet-manifest.mjs` 的**真实产物**（内置角色 blue-whale-maid），
 *   素材是真实 VP9-alpha WebM（各 10.042s，CC BY-NC-SA 4.0 → 仅本地开发测试，禁止商用）。
 * ★ 播放速度保持 1×：不为了缩短验收时间而失真，「播完」必须是真实媒体时长。
 * ★ 反向对照：故意破坏清单的段位标记 / 接力决策，断言必须**失败**——证明断言非空。
 */

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');
const mainEntry = join(here, '..', 'dist', 'main', 'index.js');
const charRoot = join(homedir(), 'Library', 'Application Support', 'Whale Isle', 'e2e-profile', 'pet-characters');

const BUILTIN_ID = 'blue-whale-maid';
/** 清单真源：生成器的产物（仓内），用于推导期望资产名并构造反向对照清单 */
const BUILTIN_MANIFEST_PATH = join(repoRoot, 'packages', 'pet-renderer', 'assets', 'blue-whale-maid', 'manifest.json');
/** 构建产物里的真实资产（Electron 运行时实际读取的那一份） */
const DIST_SLEEP_DIR = join(repoRoot, 'apps', 'desktop-host', 'dist', 'renderer', 'pet-stage', 'assets', 'blue-whale-maid');

const HAS_SLEEP_ASSETS = ['睡觉-开始.webm', '睡觉-循环.webm', '睡觉-起来.webm']
  .every((file) => existsSync(join(DIST_SLEEP_DIR, file)));

interface ManifestClip {
  clipId: string;
  webmPath: string;
  loop: boolean;
  segmentRole?: string;
}

interface ManifestScript {
  scriptId: string;
  characterId: string;
  actionState: string;
  kind: string;
  segmentRole?: string;
  trigger: { event: string };
}

interface ManifestShape {
  petId: string;
  defaultAction: string;
  actions: Array<{ actionState: string; clips: ManifestClip[] }>;
  scripts: ManifestScript[];
  ambientPool: unknown[];
  [key: string]: unknown;
}

/** 资产文件名（去扩展名）——舞台 <video src> 里就是它。 */
function assetName(webmPath: string): string {
  const file = webmPath.split('/').pop() ?? webmPath;
  return file.replace(/\.webm$/, '');
}

function readBuiltinManifest(): ManifestShape {
  return JSON.parse(readFileSync(BUILTIN_MANIFEST_PATH, 'utf8')) as ManifestShape;
}

/** 取语义槽位里指定段位的片段（缺段位则取首个）。 */
function clipOfSlot(manifest: ManifestShape, actionState: string, segmentRole?: string): ManifestClip {
  const slot = manifest.actions.find((a) => a.actionState === actionState);
  if (slot === undefined) throw new Error(`清单缺少槽位：${actionState}`);
  const clip = segmentRole === undefined
    ? slot.clips[0]
    : slot.clips.find((c) => c.segmentRole === segmentRole);
  if (clip === undefined) throw new Error(`槽位 ${actionState} 缺少片段（段位 ${segmentRole ?? '首个'}）`);
  return clip;
}

/** 写入一个一次性探针角色：反向对照用（清单被故意改坏，其余与内置角色一致）。 */
function writeProbeCharacter(id: string, manifest: ManifestShape): void {
  const dir = join(charRoot, id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  writeFileSync(join(charRoot, `${id}.json`), JSON.stringify({
    id,
    displayName: `E2E 睡眠链路探针 ${id}`,
    manifestPath: join(dir, 'manifest.json'),
    personaPrompt: '你是 E2E 睡眠链路探针。',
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
  rmSync(join(charRoot, `${id}.json`), { force: true });
  rmSync(join(charRoot, id), { recursive: true, force: true });
}

/** 启动真实 Electron，等桌宠窗口与测试钩子就绪，并确保窗口可见（媒体需要可见才推进）。 */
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
  await app.evaluate(({ BrowserWindow }) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isVisible()) win.showInactive();
    }
  });
  return { app, stage };
}

interface EndedEvent {
  at: number;
  kind: string;
  action: string | null;
}

const readEnded = (stage: import('playwright-core').Page): Promise<EndedEvent[]> =>
  stage.evaluate(
    () => (window as unknown as { __petStageTest: { endedEvents(): EndedEvent[] } }).__petStageTest.endedEvents(),
  );

/** 等到渲染器真实上报结束信号；只认 `fromIndex` 之后的新事件（排除前置片段的残留信号）。 */
async function waitForEnded(
  stage: import('playwright-core').Page,
  kind: string,
  fromIndex: number,
  timeoutMs = 60_000,
): Promise<EndedEvent> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const events = await readEnded(stage);
    const hit = events.slice(fromIndex).find((event) => event.kind === kind);
    if (hit !== undefined) return hit;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`未观察到 ${kind} 的真实结束信号（from=${fromIndex}）；已观察到：${JSON.stringify(await readEnded(stage))}`);
}

/** 舞台当前真实在播的媒体（读 <video> 的真实 src，不用内部状态冒充）。 */
const readStageMedia = (stage: import('playwright-core').Page): Promise<Array<{ src: string; ended: boolean; loop: boolean; currentTime: number; duration: number }>> =>
  stage.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLVideoElement>('#stage video')).map((el) => ({
      src: el.getAttribute('src') ?? '',
      ended: el.ended,
      loop: el.loop,
      currentTime: el.currentTime,
      duration: el.duration,
    })),
  );

/** 等到舞台真的切到某个资产（文件名出现在某个 <video src> 里）。 */
async function waitForStageAsset(stage: import('playwright-core').Page, name: string, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const media = await readStageMedia(stage);
    if (media.some((m) => m.src.includes(name))) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`舞台未切到资产 ${name}；当前：${JSON.stringify(await readStageMedia(stage))}`);
}

/** 断言舞台在窗口期内**没有**切到某个资产（反向对照用）。 */
async function expectStageAssetAbsent(stage: import('playwright-core').Page, name: string, windowMs = 3_000): Promise<void> {
  const deadline = Date.now() + windowMs;
  while (Date.now() < deadline) {
    const media = await readStageMedia(stage);
    expect(media.some((m) => m.src.includes(name))).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

describe('[REAL-DEVICE] V2-P2-11E 睡眠三段真实链路（入睡 → 播完 → 续播 → 醒来 → 回 idle）', () => {
  it.skipIf(!HAS_SLEEP_ASSETS)('内置清单三段：入睡播开始段 → 真实 ended → 自动接循环段 → 醒来播起来段 → 真实 ended → 回 idle', { timeout: 240_000 }, async () => {
    const manifest = readBuiltinManifest();
    const startAsset = assetName(clipOfSlot(manifest, 'sleep_mute', 'start').webmPath);
    const loopAsset = assetName(clipOfSlot(manifest, 'sleep_mute', 'loop').webmPath);
    const endAsset = assetName(clipOfSlot(manifest, 'sleep_mute', 'end').webmPath);
    const idleAsset = assetName(clipOfSlot(manifest, manifest.defaultAction).webmPath);

    const { app, stage } = await launchStage();
    try {
      // ① 装载内置角色（清单 = 生成器真实产物，含三段剧本）
      await stage.evaluate(
        (id) => (window as unknown as { __petStageTest: { reloadCharacter(id: string): Promise<void> } }).__petStageTest.reloadCharacter(id),
        BUILTIN_ID,
      );
      await waitForStageAsset(stage, idleAsset, 20_000);
      await stage.evaluate(() => (window as unknown as { __petStageTest: { resetEndedEvents(): void } }).__petStageTest.resetEndedEvents());

      // ② 入睡（真实用户入口）→ 舞台切到「睡觉-开始」
      const sleepAt = Date.now();
      await stage.evaluate(() => (window as unknown as { __petStageTest: { toggleSleep(): void } }).__petStageTest.toggleSleep());
      expect(await stage.evaluate(() => (window as unknown as { __petStageTest: { sleepState(): boolean } }).__petStageTest.sleepState())).toBe(true);
      await waitForStageAsset(stage, startAsset, 20_000);

      // ③ 开始段真的播完（DOM 原生 ended），耗时贴近真实媒体时长 10.042s
      const first = await waitForEnded(stage, 'webm', 0, 60_000);
      expect(first.at - sleepAt).toBeGreaterThan(8_500);

      // ④ 播完自动接循环段（没有任何外部调用，纯运行时接力）
      await waitForStageAsset(stage, loopAsset, 20_000);
      expect(await stage.evaluate(() => (window as unknown as { __petStageTest: { sleepState(): boolean } }).__petStageTest.sleepState())).toBe(true);

      // ⑤ 醒来（真实用户入口）→ 舞台切到「睡觉-起来」
      const endedBeforeWake = (await readEnded(stage)).length;
      const wakeAt = Date.now();
      await stage.evaluate(() => (window as unknown as { __petStageTest: { toggleSleep(): void } }).__petStageTest.toggleSleep());
      expect(await stage.evaluate(() => (window as unknown as { __petStageTest: { sleepState(): boolean } }).__petStageTest.sleepState())).toBe(false);
      await waitForStageAsset(stage, endAsset, 20_000);

      // ⑥ 起来段播完 → 自动回 idle
      const second = await waitForEnded(stage, 'webm', endedBeforeWake, 60_000);
      expect(second.at - wakeAt).toBeGreaterThan(8_500);
      await waitForStageAsset(stage, idleAsset, 20_000);
    } finally {
      await app.close();
    }
  });

  it.skipIf(!HAS_SLEEP_ASSETS)('反向对照：剧本去掉 segmentRole → 起手段选不中（链路第一环断）', { timeout: 120_000 }, async () => {
    const probeId = 'e2e-sleep-nosegment';
    const manifest = readBuiltinManifest();
    // 只破坏一件事：剧本不再声明自己是哪一段 → 运行时只能取槽位首个片段
    for (const script of manifest.scripts) delete script.segmentRole;
    manifest.petId = probeId;
    for (const script of manifest.scripts) script.characterId = probeId;
    const startAsset = assetName(clipOfSlot(readBuiltinManifest(), 'sleep_mute', 'start').webmPath);
    const loopAsset = assetName(clipOfSlot(readBuiltinManifest(), 'sleep_mute', 'loop').webmPath);

    writeProbeCharacter(probeId, manifest);
    const { app, stage } = await launchStage();
    try {
      await stage.evaluate(
        (id) => (window as unknown as { __petStageTest: { reloadCharacter(id: string): Promise<void> } }).__petStageTest.reloadCharacter(id),
        probeId,
      );
      await stage.evaluate(() => (window as unknown as { __petStageTest: { toggleSleep(): void } }).__petStageTest.toggleSleep());
      // 起手段不可达：舞台落到槽位首个片段（循环段），而不是「睡觉-开始」
      await expectStageAssetAbsent(stage, startAsset, 4_000);
      await waitForStageAsset(stage, loopAsset, 10_000);
    } finally {
      await app.close();
      removeProbeCharacter(probeId);
    }
  });

  it.skipIf(!HAS_SLEEP_ASSETS)('反向对照：ENTER 剧本改成 ONE_SHOT → 播完不接力（链路第二环断）', { timeout: 180_000 }, async () => {
    const probeId = 'e2e-sleep-nocue';
    const builtin = readBuiltinManifest();
    const manifest = readBuiltinManifest();
    // 只破坏一件事：入睡剧本不再是 ENTER → 播完没有「接循环段」的接力决策
    const startScript = manifest.scripts.find((s) => s.trigger.event === 'sleep_enter');
    if (startScript === undefined) throw new Error('清单缺少 sleep_enter 剧本');
    startScript.kind = 'ONE_SHOT';
    manifest.petId = probeId;
    for (const script of manifest.scripts) script.characterId = probeId;
    const startAsset = assetName(clipOfSlot(builtin, 'sleep_mute', 'start').webmPath);
    const loopAsset = assetName(clipOfSlot(builtin, 'sleep_mute', 'loop').webmPath);
    const idleAsset = assetName(clipOfSlot(builtin, builtin.defaultAction).webmPath);

    writeProbeCharacter(probeId, manifest);
    const { app, stage } = await launchStage();
    try {
      await stage.evaluate(
        (id) => (window as unknown as { __petStageTest: { reloadCharacter(id: string): Promise<void> } }).__petStageTest.reloadCharacter(id),
        probeId,
      );
      await stage.evaluate(() => (window as unknown as { __petStageTest: { resetEndedEvents(): void } }).__petStageTest.resetEndedEvents());
      await stage.evaluate(() => (window as unknown as { __petStageTest: { toggleSleep(): void } }).__petStageTest.toggleSleep());
      await waitForStageAsset(stage, startAsset, 20_000);
      // 开始段真的播完了
      await waitForEnded(stage, 'webm', 0, 60_000);
      // 但没有接力：舞台不会切到循环段，而是回 idle
      await expectStageAssetAbsent(stage, loopAsset, 4_000);
      await waitForStageAsset(stage, idleAsset, 20_000);
    } finally {
      await app.close();
      removeProbeCharacter(probeId);
    }
  });
});
