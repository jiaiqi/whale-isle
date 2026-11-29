import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import manifestFixture from '../fixtures/blue-whale-maid.manifest.json';
import { PetAvatarManifestSchema, type PetAvatarManifest } from '@workbench/shared-protocol';
import { findManifestClip } from './manifest-clip-lookup';

const MANIFEST: PetAvatarManifest = PetAvatarManifestSchema.parse(manifestFixture);

/** 真实随包小鲸清单（不是精简 fixture）——那是空闲链与预览真正要播的那些片段 */
function loadBundledManifest(): PetAvatarManifest {
  return PetAvatarManifestSchema.parse(
    JSON.parse(
      readFileSync(
        join(dirname(fileURLToPath(import.meta.url)), '../assets/blue-whale-maid/manifest.json'),
        'utf8',
      ),
    ),
  );
}

describe('findManifestClip（清单片段精确定位）', () => {
  it('槽位命中：返回那一条片段，并带上它归属的语义槽位', () => {
    const slot = MANIFEST.actions.find((a) => a.actionState === 'rage_spray');
    const clip = slot?.clips[0];
    expect(clip).toBeDefined();
    const hit = findManifestClip(MANIFEST, clip!.clipId);
    expect(hit).not.toBeNull();
    expect(hit!.clip.clipId).toBe(clip!.clipId);
    expect(hit!.action).toBe('rage_spray');
  });

  it('★ 槽位内有多条 clip：精确返回被点的那一条（不是另一条）', () => {
    // 这正是「点 A 播 B」的纯函数层反证：旧实现只拿到「属于哪个槽位」→
    // 渲染器在槽位内按权重随机挑 → 实际播的可能是另一条。
    const slot = MANIFEST.actions.find((a) => a.actionState === 'rage_spray');
    const first = slot!.clips[0]!;
    const second = slot!.clips[1]!;
    expect(second.clipId).not.toBe(first.clipId);
    const hit = findManifestClip(MANIFEST, second.clipId);
    expect(hit!.clip.clipId).toBe(second.clipId);
    expect(hit!.clip.clipId).not.toBe(first.clipId);
    expect(hit!.action).toBe('rage_spray');
  });

  it('氛围池命中：返回补齐后的可播放片段，且不带语义槽位', () => {
    const manifest: PetAvatarManifest = PetAvatarManifestSchema.parse({
      ...manifestFixture,
      ambientPool: [
        { clipId: '氛围-1', webmPath: 'assets/blue-whale-maid/氛围-1.webm', category: '玩', weight: 30 },
      ],
    });
    const hit = findManifestClip(manifest, '氛围-1');
    expect(hit).not.toBeNull();
    expect(hit!.clip.clipId).toBe('氛围-1');
    // 氛围片段无归属槽位 → 不带 action（播完不触发剧本续播）
    expect(hit!.action).toBeUndefined();
    // 契约缺省字段已补齐（loop/fps/playbackRate/kind），权重 0..100 → 0..1
    expect(hit!.clip.loop).toBe(false);
    expect(hit!.clip.fps).toBe(24);
    expect(hit!.clip.playbackRate).toBe(1);
    expect(hit!.clip.kind).toBe('ONE_SHOT');
    expect(hit!.clip.weight).toBeCloseTo(0.3, 10);
  });

  it('清单里没有这一条 → 返回 null（不猜、不假装）', () => {
    expect(findManifestClip(MANIFEST, '不存在的片段')).toBeNull();
    expect(findManifestClip(MANIFEST, '')).toBeNull();
  });

  it('槽位优先于氛围池：同一 clipId 两处都在时返回槽位那条（带 action）', () => {
    const manifest: PetAvatarManifest = PetAvatarManifestSchema.parse({
      ...manifestFixture,
      ambientPool: [
        { clipId: 'rage_spray-1', webmPath: 'assets/blue-whale-maid/氛围.webm', category: '玩', weight: 10 },
      ],
    });
    const slotClipId = MANIFEST.actions.find((a) => a.actionState === 'rage_spray')!.clips[0]!.clipId;
    const manifest2: PetAvatarManifest = PetAvatarManifestSchema.parse({
      ...manifest,
      ambientPool: [{ clipId: slotClipId, webmPath: 'assets/blue-whale-maid/氛围.webm', category: '玩', weight: 10 }],
    });
    const hit = findManifestClip(manifest2, slotClipId);
    expect(hit!.action).toBe('rage_spray');
  });

  it('氛围池为空时：氛围查找返回 null，槽位查找不受影响', () => {
    // ★ 契约不允许空 `actions`（schema 要求 ≥1 项）→ 不能拿「空清单」当夹具；
    //   改用「氛围池为空」这个**真实可能**的边界（清单只登记语义槽位）。
    const noAmbient: PetAvatarManifest = PetAvatarManifestSchema.parse({
      ...manifestFixture,
      ambientPool: [],
    });
    expect(findManifestClip(noAmbient, '任何氛围片段')).toBeNull();
    const slotClipId = MANIFEST.actions[0]!.clips[0]!.clipId;
    expect(findManifestClip(noAmbient, slotClipId)).not.toBeNull();
  });

  it('★ 真实随包小鲸清单：39 条槽位片段逐条命中且槽位正确、75 条氛围片段逐条命中且无槽位', () => {
    const bundled = loadBundledManifest();
    const slotClips = bundled.actions.flatMap((action) =>
      action.clips.map((clip) => ({ clip, actionState: action.actionState })),
    );
    expect(slotClips.length).toBe(39);
    for (const { clip, actionState } of slotClips) {
      const hit = findManifestClip(bundled, clip.clipId);
      expect(hit, clip.clipId).not.toBeNull();
      expect(hit!.clip.clipId).toBe(clip.clipId);
      expect(hit!.action).toBe(actionState);
    }
    expect(bundled.ambientPool.length).toBe(75);
    for (const ambient of bundled.ambientPool) {
      const hit = findManifestClip(bundled, ambient.clipId);
      expect(hit, ambient.clipId).not.toBeNull();
      expect(hit!.clip.clipId).toBe(ambient.clipId);
      expect(hit!.action).toBeUndefined();
      // 氛围片段已按共享规则补齐（权重 0..100 → 0..1）
      expect(hit!.clip.weight).toBeCloseTo(Math.min(1, Math.max(0, ambient.weight / 100)), 10);
      expect(hit!.clip.kind).toBe('ONE_SHOT');
    }
  });
});
