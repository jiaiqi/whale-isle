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
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PetAvatarManifestSchema } from '@workbench/shared-protocol';
import { AssetRegistryV2 } from './asset-registry-v2';
import {
  actionAssetId,
  characterManifestPath,
  characterMetaPath,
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
