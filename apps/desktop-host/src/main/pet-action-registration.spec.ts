/**
 * V2-P2-11J 门禁测试：动作 Manifest 注册 + 资产版本激活与回滚。
 *
 * 覆盖的不变量：
 *   - 注册后清单必须**过真实契约**（PetAvatarManifestSchema），且片段的 webmPath 是
 *     **绝对 file:// URL**（渲染层直连，用户自产素材在 userData 下不在 ./assets 里）；
 *   - 角色元数据必须生成（否则 character-registry 列不出这个角色）；
 *   - 重复注册同一动作 = **新版本并激活**（可回滚），不是静默覆盖；
 *   - 身份锁安全侧：注册进来的片段默认 **禁镜像**；
 *   - 非法输入必须**报错**，且**不得留下半成品**（孤儿文件 / 半写清单）；
 *   - 回滚后磁盘文件与清单指向**都**回到旧版本。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PetAvatarManifestSchema, PetCharacterSchema } from '@workbench/shared-protocol';
import { AssetRegistryV2 } from './asset-registry-v2';
import {
  actionAssetId,
  characterManifestPath,
  characterMetaPath,
  FORKED_AMBIENT_ACTION_STATE,
  forkBuiltinCharacter,
  listRegisteredActionClips,
  readCharacterManifest,
  registerActionClip,
  rollbackActionClip,
  unregisterActionClip,
} from './pet-action-registration';

let userDataDir = '';

/**
 * 造一个「像 WebM 的」文件：EBML 魔数 + 载荷标记。
 *
 * ★ 必须带真实魔数：注册模块有 WebM 魔数门禁（清单 renderer=webm-alpha，
 *   塞 mp4 会让桌宠播不出来），用纯文本假文件会绕过这道门禁 → 测不到真行为。
 */
function makeWebm(name: string, marker: string): string {
  const path = join(userDataDir, name);
  writeFileSync(path, Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from(marker, 'utf8')]));
  return path;
}

/** 角色资产目录（孤儿文件检查用）。 */
function assetsDir(characterId = 'gemini-astral'): string {
  return join(userDataDir, 'pet-characters', characterId, 'assets');
}

beforeEach(() => {
  userDataDir = mkdtempSync(join(tmpdir(), 'whale-action-reg-'));
});

afterEach(() => {
  rmSync(userDataDir, { recursive: true, force: true });
});

describe('注册动作片段', () => {
  it('注册槽位动作：清单生成、文件复制、角色元数据落盘', () => {
    const source = makeWebm('source.webm', 'A');
    const result = registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '待机呼吸休闲',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source,
      kind: 'LOOP',
    });
    expect(result.ok).toBe(true);
    expect(result.replaced).toBe(false);
    expect(existsSync(result.webmPath)).toBe(true);
    expect(result.sha256).toBe(createHash('sha256').update(readFileSync(result.webmPath)).digest('hex'));

    const manifest = readCharacterManifest(userDataDir, 'gemini-astral');
    expect(manifest).not.toBeNull();
    // 清单必须过真实契约
    expect(() => PetAvatarManifestSchema.parse(manifest)).not.toThrow();
    expect(manifest?.actions[0]?.actionState).toBe('idle');
    expect(manifest?.actions[0]?.clips[0]?.clipId).toBe('待机呼吸休闲');
    // 绝对 file:// URL（渲染层直连）
    expect(manifest?.actions[0]?.clips[0]?.webmPath.startsWith('file://')).toBe(true);
    // ★ 中文片段名会被 pathToFileURL 百分号编码：URL 必须能**还原成真实路径**，
    //   否则任何按 URL 反查文件的代码都会踩空（测试里字符串剥 'file://' 就是反面教材）。
    expect(fileURLToPath(manifest!.actions[0]!.clips[0]!.webmPath)).toBe(result.webmPath);
    // 角色元数据必须存在，否则 character-registry 列不出该角色
    expect(existsSync(characterMetaPath(userDataDir, 'gemini-astral'))).toBe(true);
    expect(existsSync(characterManifestPath(userDataDir, 'gemini-astral'))).toBe(true);
  });

  it('身份锁安全侧：注册进来的片段默认禁镜像', () => {
    const source = makeWebm('source.webm', 'A');
    registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '待机呼吸休闲',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source,
    });
    const manifest = readCharacterManifest(userDataDir, 'gemini-astral');
    expect(manifest?.mirrorAllowed).toBe(false);
    expect(manifest?.actions[0]?.clips[0]?.mirrorAllowed).toBe(false);
  });

  it('氛围动作进 ambientPool，不占语义槽位', () => {
    const source = makeWebm('source.webm', 'A');
    // 先注册一个槽位动作：新角色的首个注册必须是槽位（清单契约 actions ≥ 1）
    const slot = registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '待机呼吸休闲',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source,
    });
    expect(slot.ok).toBe(true);

    const ambient = registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '三球抛接',
      placement: 'ambient',
      sourceWebmPath: makeWebm('ambient.webm', 'B'),
      category: '玩',
      weight: 18,
    });
    expect(ambient.ok).toBe(true);

    const manifest = readCharacterManifest(userDataDir, 'gemini-astral');
    expect(manifest?.ambientPool[0]?.clipId).toBe('三球抛接');
    expect(manifest?.ambientPool[0]?.category).toBe('玩');
    expect(manifest?.ambientPool[0]?.weight).toBe(18);
    // 语义槽位不受氛围动作影响
    expect(manifest?.actions.length).toBe(1);
    expect(manifest?.actions[0]?.actionState).toBe('idle');
  });

  it('新角色的首个注册必须是槽位动作（契约要求至少一个 action slot），且不留孤儿文件', () => {
    const source = makeWebm('source.webm', 'A');
    const result = registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '三球抛接',
      placement: 'ambient',
      sourceWebmPath: source,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('首个注册必须是槽位动作');
    // 失败必须干净：既没有清单，也没有落地的资产文件
    expect(existsSync(characterManifestPath(userDataDir, 'gemini-astral'))).toBe(false);
    expect(existsSync(assetsDir())).toBe(false);
  });

  it('非法角色 id / 缺 actionState / 源文件缺失 / 非 WebM / 权重越界都如实报错', () => {
    const source = makeWebm('source.webm', 'A');
    const notWebm = join(userDataDir, 'fake.webm');
    writeFileSync(notWebm, 'this-is-not-a-webm', 'utf8');

    expect(registerActionClip({
      userDataDir,
      characterId: 'Bad_ID',
      actionId: 'x',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source,
    }).error).toContain('角色 id 非法');
    expect(registerActionClip({
      userDataDir,
      characterId: 'ok-id',
      actionId: 'x',
      placement: 'slot',
      sourceWebmPath: source,
    }).error).toContain('必须给 actionState');
    expect(registerActionClip({
      userDataDir,
      characterId: 'ok-id',
      actionId: 'x',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: join(userDataDir, 'nope.webm'),
    }).error).toContain('源视频不存在');
    expect(registerActionClip({
      userDataDir,
      characterId: 'ok-id',
      actionId: 'x',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: notWebm,
    }).error).toContain('不是 WebM');
    // 氛围权重区间 0~100、槽位 0~1 —— 契约分尺度，跨尺度必须拒绝
    expect(registerActionClip({
      userDataDir,
      characterId: 'ok-id',
      actionId: 'x',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source,
      weight: 18,
    }).error).toContain('权重越界');
  });

  it('重复注册同一动作 = 覆盖 + 新版本并激活（可回滚），不是静默丢弃', () => {
    const source = makeWebm('source.webm', 'A');
    const registry = new AssetRegistryV2({ userDataDir });
    const first = registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '待机呼吸休闲',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source,
    }, { registry });
    expect(first.versionId).toBe('v1');

    const source2 = makeWebm('source2.webm', 'B');
    const second = registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '待机呼吸休闲',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source2,
    }, { registry });
    expect(second.replaced).toBe(true);
    expect(second.versionId).toBe('v2');

    const manifest = readCharacterManifest(userDataDir, 'gemini-astral');
    expect(manifest?.actions[0]?.clips.length).toBe(1);
    const entry = registry.getAsset(actionAssetId('gemini-astral', '待机呼吸休闲'));
    expect(entry?.versions.length).toBe(2);
    // ★ 激活版本必须指向最新一版：清单（播放事实源）与资产登记表（版本事实源）不能各说各话
    expect(entry?.activeVersionId).toBe('v2');
    expect(entry?.previousActiveVersionId).toBe('v1');
    // 发布的版本必须过 SHA-256 完整性校验（真校验，不是打标签）
    expect(registry.verifyIntegrity(actionAssetId('gemini-astral', '待机呼吸休闲')).ok).toBe(true);
  });

  it('列出的注册片段反映桌宠会播什么', () => {
    const source = makeWebm('source.webm', 'A');
    registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '待机呼吸休闲',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source,
    });
    const clips = listRegisteredActionClips(userDataDir, 'gemini-astral');
    expect(clips.length).toBe(1);
    expect(clips[0]?.placement).toBe('slot');
    expect(clips[0]?.actionState).toBe('idle');
  });
});

describe('注销与回滚', () => {
  it('注销后清单里不再有该片段，但磁盘文件保留（用户产出的素材不因注销被销毁）', () => {
    const source = makeWebm('source.webm', 'A');
    const first = registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '待机呼吸休闲',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source,
    });
    registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '三球抛接',
      placement: 'ambient',
      sourceWebmPath: makeWebm('ambient.webm', 'B'),
    });

    const removed = unregisterActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      clipId: '三球抛接',
    });
    expect(removed.ok).toBe(true);
    expect(removed.webmPath).toBeTruthy();
    const clips = listRegisteredActionClips(userDataDir, 'gemini-astral');
    expect(clips.length).toBe(1);
    expect(clips[0]?.clipId).toBe('待机呼吸休闲');
    // 文件仍在盘上（删除是调用方的显式决定）
    expect(existsSync(first.webmPath)).toBe(true);
    expect(existsSync(fileURLToPath(removed.webmPath as string))).toBe(true);
  });

  it('注销最后一个槽位动作时拒绝（契约要求至少一个 action slot）', () => {
    const source = makeWebm('source.webm', 'A');
    registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '待机呼吸休闲',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source,
    });
    const result = unregisterActionClip({ userDataDir, characterId: 'gemini-astral', clipId: '待机呼吸休闲' });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('至少一个 action slot');
  });

  it('回滚后磁盘文件与清单指向都回到旧版本', () => {
    const sourceA = makeWebm('a.webm', 'A');
    const sourceB = makeWebm('b.webm', 'B');
    const registry = new AssetRegistryV2({ userDataDir });
    const base = {
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '待机呼吸休闲',
      placement: 'slot' as const,
      actionState: 'idle' as const,
    };
    registerActionClip({ ...base, sourceWebmPath: sourceA }, { registry });
    registerActionClip({ ...base, sourceWebmPath: sourceB }, { registry });

    const afterSecond = readFileSync(
      fileURLToPath(listRegisteredActionClips(userDataDir, 'gemini-astral')[0]!.webmPath),
      'utf8',
    );
    expect(afterSecond).toContain('B');

    const rolled = rollbackActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      clipId: '待机呼吸休闲',
      registry,
    });
    expect(rolled.ok).toBe(true);
    expect(rolled.versionId).toBe('v1');

    const clip = listRegisteredActionClips(userDataDir, 'gemini-astral')[0]!;
    expect(readFileSync(fileURLToPath(clip.webmPath), 'utf8')).toContain('A');
    const entry = registry.getAsset(actionAssetId('gemini-astral', '待机呼吸休闲'));
    expect(entry?.activeVersionId).toBe('v1');
  });

  it('没有历史版本时如实报错，不假装回滚成功', () => {
    const source = makeWebm('a.webm', 'A');
    const registry = new AssetRegistryV2({ userDataDir });
    registerActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      actionId: '待机呼吸休闲',
      placement: 'slot',
      actionState: 'idle',
      sourceWebmPath: source,
    }, { registry });
    const rolled = rollbackActionClip({
      userDataDir,
      characterId: 'gemini-astral',
      clipId: '待机呼吸休闲',
      registry,
    });
    expect(rolled.ok).toBe(false);
    expect(rolled.error).toBeTruthy();
  });
});

// ───────────────────────── V2-P2-11T：内置角色 → 可写副本 ─────────────────────────

describe('forkBuiltinCharacter（内置角色 → 可写副本）', () => {
  /** 仓库根（spec 在 apps/desktop-host/src/main/ 下） */
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
  /** 随包 assets 根（真实小鲸素材所在处） */
  const bundledAssetsRoot = join(repoRoot, 'packages/pet-renderer/assets');

  const builtinCharacter = {
    id: 'blue-whale-maid',
    displayName: '小鲸（蓝鲸女仆）',
    manifestPath: './assets/blue-whale-maid/manifest.json',
    personaPrompt: '你是「小鲸」。',
    voiceId: 'qiaopi_mengmei',
    voiceRatePercent: 100,
    voicePitchMul: 1,
    packId: '',
    actionCount: 11,
    audioClipCount: 0,
    anchorRatio: 0.687,
    licenseScope: 'DEV_ONLY_NON_COMMERCIAL' as const,
    builtin: true,
    skins: [],
  };

  it('用真实随包小鲸清单 fork 出副本：114 份片段全在，氛围池 75 个提升为正式动作位', () => {
    const res = forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: bundledAssetsRoot,
      builtin: builtinCharacter,
      newId: 'whale-copy',
    });
    expect(res.ok).toBe(true);
    expect(res.characterId).toBe('whale-copy');
    // 随包清单：11 个动作槽位 / 39 个片段 + ambientPool 75 个 → 副本多一个 ambient_pool 槽位
    expect(res.actionCount).toBe(12);
    expect(res.promotedAmbientCount).toBe(75);
    expect(res.clipCount).toBe(114);

    const manifest = readCharacterManifest(userDataDir, 'whale-copy');
    expect(manifest).not.toBeNull();
    const slot = manifest!.actions.find((a) => a.actionState === FORKED_AMBIENT_ACTION_STATE);
    expect(slot?.clips.length).toBe(75);
    // 既有 11 个槽位原样继承 → 副本角色的既有语义与挑选概率不变
    expect(manifest!.actions.filter((a) => a.actionState !== FORKED_AMBIENT_ACTION_STATE).length).toBe(11);
    // 氛围池仍保留 → 空闲随机播的行为不变
    expect(manifest!.ambientPool.length).toBe(75);
  });

  it('读取列表去重：同一 clipId 在槽位与氛围池各有一份引用时只列一次', () => {
    forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: bundledAssetsRoot,
      builtin: builtinCharacter,
      newId: 'whale-copy',
    });
    const clips = listRegisteredActionClips(userDataDir, 'whale-copy');
    expect(clips.length).toBe(114);
    expect(new Set(clips.map((c) => c.clipId)).size).toBe(114);
    // 提升的片段以 slot 身份列出（可寻址的正式动作位）
    const promoted = clips.filter((c) => c.actionState === FORKED_AMBIENT_ACTION_STATE);
    expect(promoted.length).toBe(75);
    expect(promoted.every((c) => c.placement === 'slot')).toBe(true);
  });

  it('素材零复制：副本清单的 webmPath 仍指向随包 assets（不是绝对 URL）', () => {
    const res = forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: bundledAssetsRoot,
      builtin: builtinCharacter,
      newId: 'whale-copy',
    });
    expect(res.assetsShared).toBe(true);
    const manifest = readCharacterManifest(userDataDir, 'whale-copy')!;
    const all = [...manifest.actions.flatMap((a) => a.clips), ...manifest.ambientPool];
    // 唯一素材 114 份；清单里 189 条引用 = 39（槽位）+ 75（提升进槽位）+ 75（原氛围池）
    // → 提升的 75 份在「正式槽位」与「氛围池」各有一份引用（同一素材两个用途，空闲随机播行为不变）
    expect(new Set(all.map((c) => c.clipId)).size).toBe(114);
    for (const clip of all) {
      expect(clip.webmPath.startsWith('assets/blue-whale-maid/')).toBe(true);
    }
    // 随包素材一个字节都不复制到 userData
    expect(existsSync(join(userDataDir, 'pet-characters', 'whale-copy', 'assets'))).toBe(false);
  });

  it('氛围片段提升时补齐契约缺省字段：禁镜像 + 权重 0..100 线性换算成 0..1', () => {
    forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: bundledAssetsRoot,
      builtin: builtinCharacter,
      newId: 'whale-copy',
    });
    const manifest = readCharacterManifest(userDataDir, 'whale-copy')!;
    const promoted = manifest.actions.find((a) => a.actionState === FORKED_AMBIENT_ACTION_STATE)!.clips;
    for (const clip of promoted) {
      // 镜像策略由角色级一票否决决定（AND 语义，11B）；随包小鲸**没有**角色级禁镜像
      //（大肥鱼不是异色瞳角色，镜像不违反它的身份锁）→ fork 不擅自改变这一事实
      expect(clip.mirrorAllowed).toBeUndefined();
      expect(clip.loop).toBe(false);
      expect(clip.kind).toBe('ONE_SHOT');
      expect(clip.weight).toBeGreaterThanOrEqual(0);
      expect(clip.weight).toBeLessThanOrEqual(1);
    }
    // 角色级镜像策略**原样继承**（不擅自加禁镜像）
    expect(manifest.mirrorAllowed).toBeUndefined();
    // 权重换算：氛围权重 0..100 → 槽位权重 0..1
    const source = JSON.parse(
      readFileSync(join(bundledAssetsRoot, 'blue-whale-maid/manifest.json'), 'utf8'),
    ) as { ambientPool: Array<{ clipId: string; weight: number }> };
    const byId = new Map(source.ambientPool.map((c) => [c.clipId, c.weight]));
    for (const clip of promoted) {
      const raw = byId.get(clip.clipId);
      expect(raw).toBeDefined();
      expect(clip.weight).toBeCloseTo((raw as number) / 100, 6);
    }
  });

  it('角色元数据：builtin=false + 清单绝对路径 + 权利口径随素材走（非商用）', () => {
    forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: bundledAssetsRoot,
      builtin: builtinCharacter,
      newId: 'whale-copy',
    });
    const metaPath = characterMetaPath(userDataDir, 'whale-copy');
    expect(existsSync(metaPath)).toBe(true);
    const meta = PetCharacterSchema.parse(JSON.parse(readFileSync(metaPath, 'utf8')));
    expect(meta.builtin).toBe(false);
    expect(meta.manifestPath).toBe(characterManifestPath(userDataDir, 'whale-copy'));
    expect(meta.licenseScope).toBe('DEV_ONLY_NON_COMMERCIAL');
    expect(meta.displayName).toContain('副本');
    // 副本清单本身必须过真实契约
    expect(PetAvatarManifestSchema.safeParse(readCharacterManifest(userDataDir, 'whale-copy')).success).toBe(true);
  });

  it('不覆盖已有角色：同 id 再 fork 必须报错且不改动已有清单', () => {
    const first = forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: bundledAssetsRoot,
      builtin: builtinCharacter,
      newId: 'whale-copy',
    });
    expect(first.ok).toBe(true);
    const before = readFileSync(characterManifestPath(userDataDir, 'whale-copy'), 'utf8');
    const second = forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: bundledAssetsRoot,
      builtin: builtinCharacter,
      newId: 'whale-copy',
    });
    expect(second.ok).toBe(false);
    expect(second.error).toContain('已存在');
    expect(readFileSync(characterManifestPath(userDataDir, 'whale-copy'), 'utf8')).toBe(before);
  });

  it('非法输入如实报错：非法 id / 与内置同名 / 非内置角色 / 素材根不存在', () => {
    const bad = forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: bundledAssetsRoot,
      builtin: builtinCharacter,
      newId: 'Bad_Id!',
    });
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain('不合法');

    const same = forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: bundledAssetsRoot,
      builtin: builtinCharacter,
      newId: 'blue-whale-maid',
    });
    expect(same.ok).toBe(false);

    const notBuiltin = forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: bundledAssetsRoot,
      builtin: { ...builtinCharacter, builtin: false },
      newId: 'whale-copy',
    });
    expect(notBuiltin.ok).toBe(false);
    expect(notBuiltin.error).toContain('内置角色');

    const noAssets = forkBuiltinCharacter({
      userDataDir,
      builtinAssetsDir: join(userDataDir, 'nowhere'),
      builtin: builtinCharacter,
      newId: 'whale-copy',
    });
    expect(noAssets.ok).toBe(false);
    // 失败不得留下半成品
    expect(existsSync(characterManifestPath(userDataDir, 'whale-copy'))).toBe(false);
    expect(existsSync(characterMetaPath(userDataDir, 'whale-copy'))).toBe(false);
  });
});
