import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { XiaoxingPromptHost, resolveBundledAsset } from './xiaoxing-prompt-host';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..', '..');
const realAssets = join(repoRoot, 'packages/pet-renderer/assets/gemini-astral');

let workDir = '';
let assetsRoot = '';
let actionListPath = '';
let provenancePath = '';

/** 建夹具：真实清单 + 真实溯源 + 一个只放占位文件的素材根（宿主只校验文件存在） */
function seedFixture(options: { list: 'real' | 'missing' | 'broken' }): void {
  actionListPath = join(workDir, 'action-list-v2.json');
  provenancePath = join(workDir, 'asset-provenance.json');
  assetsRoot = join(workDir, 'assets');
  if (options.list === 'missing') {
    actionListPath = join(workDir, 'nope.json');
    return;
  }
  if (options.list === 'broken') {
    writeFileSync(actionListPath, '{ not json', 'utf8');
    return;
  }
  writeFileSync(actionListPath, readFileSync(join(realAssets, 'action-list-v2.json'), 'utf8'), 'utf8');
  writeFileSync(provenancePath, readFileSync(join(realAssets, 'asset-provenance.json'), 'utf8'), 'utf8');
  // 占位素材：按溯源里出现的文件名铺一层空文件
  const provenance = JSON.parse(readFileSync(join(realAssets, 'asset-provenance.json'), 'utf8')) as {
    anchor?: { filePath?: string };
    animationBaselines?: Array<{ filePath?: string }>;
  };
  const files = [
    provenance.anchor?.filePath,
    ...(provenance.animationBaselines ?? []).map((b) => b.filePath),
  ].filter((f): f is string => typeof f === 'string');
  for (const repoRelative of files) {
    const rel = repoRelative.replace('packages/pet-renderer/assets/', '');
    const abs = join(assetsRoot, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, 'placeholder', 'utf8');
  }
}

describe('V2-P2-11N 动作提示词宿主', () => {
  beforeAll(() => {
    workDir = mkdtempSync(join(tmpdir(), 'whale-prompt-host-'));
  });

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  it('清单缺失时如实报错，不返回空数据', () => {
    seedFixture({ list: 'missing' });
    const host = new XiaoxingPromptHost({ actionListPath, provenancePath, petAssetsRoot: assetsRoot });
    const res = host.readActionPrompt('待机呼吸休闲');
    expect(res.ok).toBe(false);
    expect(res.error).toContain('动作清单不存在');
  });

  it('清单损坏时如实报错', () => {
    seedFixture({ list: 'broken' });
    const host = new XiaoxingPromptHost({ actionListPath, provenancePath, petAssetsRoot: assetsRoot });
    const res = host.readActionPrompt('待机呼吸休闲');
    expect(res.ok).toBe(false);
    expect(res.error).toContain('动作清单损坏');
  });

  it('编译出主提示词 / 负面词 / 规格，并如实透出清单未冻结状态', () => {
    seedFixture({ list: 'real' });
    const host = new XiaoxingPromptHost({ actionListPath, provenancePath, petAssetsRoot: assetsRoot });
    const res = host.readActionPrompt('待机呼吸休闲');
    expect(res.ok).toBe(true);
    const view = res.view;
    expect(view?.displayName).toBeTruthy();
    expect(view?.listStatus).toBe('DRAFT_AWAITING_OWNER_RATIFICATION');
    // 主提示词四段齐全
    expect(view?.prompt).toContain('【外观锁定 · 不得漂移】');
    expect(view?.prompt).toContain('【本镜头】');
    expect(view?.prompt).toContain('【镜头与规格】');
    expect(view?.prompt).toContain('【输入纪律】');
    // 异色瞳禁互换必须出现在负面词里
    expect(view?.negative).toContain('紫瞳与金瞳左右互换');
    // 规格带母版与归一化口径
    expect(JSON.stringify(view?.spec)).toContain('footlineRatio');
  });

  it('参考图只收已批准的，被否决候选不得出现，且给的是可显示的本机 URL', () => {
    seedFixture({ list: 'real' });
    const host = new XiaoxingPromptHost({ actionListPath, provenancePath, petAssetsRoot: assetsRoot });
    const res = host.readActionPrompt('待机呼吸休闲');
    const refs = res.view?.references ?? [];
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(ref.fileUrl.startsWith('file://')).toBe(true);
      expect(ref.usage.length).toBeGreaterThan(0);
      // 被否决的第一版正面基准图绝不能进来
      expect(ref.id).not.toContain('v1-textonly');
    }
  });

  it('未知动作如实报错，不返回空提示词', () => {
    seedFixture({ list: 'real' });
    const host = new XiaoxingPromptHost({ actionListPath, provenancePath, petAssetsRoot: assetsRoot });
    const res = host.readActionPrompt('不存在的动作');
    expect(res.ok).toBe(false);
    expect(res.error).toContain('不在 114 项清单里');
  });

  it('素材路径解析：非仓内前缀 / 越界路径一律拒绝', () => {
    expect(resolveBundledAsset('/tmp/assets', '/etc/passwd')).toBeNull();
    expect(resolveBundledAsset('/tmp/assets', 'packages/pet-renderer/assets/../../evil.png')).toBeNull();
    expect(resolveBundledAsset(assetsRoot, 'packages/pet-renderer/assets/nope.png')).toBeNull();
  });
});