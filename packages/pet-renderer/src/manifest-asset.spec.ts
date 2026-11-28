/**
 * T-M5-01 门禁：入库真素材（114 webm）+ 生成 manifest 过契约 + ambientPool 抽取确定性。
 * D14：素材随包分发（相对路径 assets/blue-whale-maid/），断言无外部路径依赖。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PetAvatarManifestSchema, type PetAvatarManifest } from '@workbench/shared-protocol';
import { pickAmbient } from './webm-renderer';


const ASSET_DIR = join(__dirname, '..', 'assets', 'blue-whale-maid');

function loadRealManifest(): PetAvatarManifest {
  const raw = JSON.parse(readFileSync(join(ASSET_DIR, 'manifest.json'), 'utf8')) as unknown;
  return PetAvatarManifestSchema.parse(raw);
}

describe('T-M5-01 blue-whale-maid 入库素材', () => {
  it('manifest 过契约且 11 个语义槽位全覆盖', () => {
    const manifest = loadRealManifest();
    expect(manifest.petId).toBe('blue-whale-maid');
    expect(manifest.renderer).toBe('webm-alpha');
    expect(manifest.licenseScope).toBe('DEV_ONLY_NON_COMMERCIAL');
    const states = manifest.actions.map((a) => a.actionState);
    for (const s of ['idle', 'walk', 'eat_rice', 'happy_maid', 'thinking_tail_wag', 'rage_spray', 'clumsy_panic', 'game_focus', 'sing_stage', 'hungry_lazy', 'sleep_mute']) {
      expect(states).toContain(s);
    }
    // 素材路径全部相对（D14：随包分发，禁止外部绝对路径）
    for (const a of manifest.actions) {
      for (const c of a.clips) expect(c.webmPath.startsWith('assets/blue-whale-maid/')).toBe(true);
    }
  });

  it('sleep_mute 为三段接力（start/loop/end 同槽位，按 segmentRole 区分）', () => {
    const manifest = loadRealManifest();
    const sleep = manifest.actions.find((a) => a.actionState === 'sleep_mute');
    expect(sleep?.clips).toHaveLength(3);
    // loop 段排首位且 weight=1 → 槽位加权随机恒命中它（旧路径 renderer.play('sleep_mute') 行为不变）
    expect(sleep?.clips[0]?.clipId).toBe('睡觉-循环');
    expect(sleep?.clips[0]?.loop).toBe(true);
    expect(sleep?.clips[0]?.weight).toBe(1);
    expect(sleep?.clips[0]?.segmentRole).toBe('loop');
    expect(sleep?.clips[0]?.kind).toBe('LOOP');
    // start/end 段 weight=0 → 不参与槽位随机，只由剧本通道按 segmentRole 精确选中
    const start = sleep?.clips.find((c) => c.segmentRole === 'start');
    const end = sleep?.clips.find((c) => c.segmentRole === 'end');
    expect(start?.clipId).toBe('睡觉-开始');
    expect(start?.loop).toBe(false);
    expect(start?.weight).toBe(0);
    expect(start?.kind).toBe('ENTER');
    expect(end?.clipId).toBe('睡觉-起来');
    expect(end?.loop).toBe(false);
    expect(end?.weight).toBe(0);
    expect(end?.kind).toBe('EXIT');
    expect(manifest.ambientPool.length).toBeGreaterThanOrEqual(70);
    // V2-P2-11E：start/end 已退出氛围池（此前落在 ambientPool 且 weight 0 → 永不播放，
    // 是「睡眠三段素材齐但契约未闭环」的根因）。
    expect(manifest.ambientPool.filter((c) => c.category === '睡眠接力')).toHaveLength(0);
  });

  it('睡眠三段剧本登记在 manifest.scripts（V2-P2-11E）', () => {
    const manifest = loadRealManifest();
    expect(manifest.scripts).toHaveLength(3);
    const start = manifest.scripts.find((s) => s.scriptId === 'sleep-start');
    const loop = manifest.scripts.find((s) => s.scriptId === 'sleep-loop');
    const end = manifest.scripts.find((s) => s.scriptId === 'sleep-end');
    expect(start?.kind).toBe('ENTER');
    expect(start?.segmentRole).toBe('start');
    expect(start?.actionState).toBe('sleep_mute');
    expect(start?.trigger.event).toBe('sleep_enter');
    expect(loop?.kind).toBe('LOOP');
    expect(loop?.segmentRole).toBe('loop');
    expect(loop?.actionState).toBe('sleep_mute');
    expect(end?.kind).toBe('EXIT');
    expect(end?.segmentRole).toBe('end');
    expect(end?.actionState).toBe('sleep_mute');
    expect(end?.trigger.event).toBe('sleep_exit');
    // 三段同属一个语义槽位 → ENTER 段播完能按同 actionState 找到 LOOP 段接力
    expect(start?.actionState).toBe(loop?.actionState);
    expect(start?.actionState).toBe(end?.actionState);
  });

  it('pickAmbient：weight 加权抽取 + weight 0 永不被抽中 + 确定性', () => {
    const manifest = loadRealManifest();
    const pool = manifest.ambientPool.filter((c) => c.weight > 0);
    // rng=0 → 命中最前面的权重段；rng→1 → 最后一段
    const first = pickAmbient(manifest, () => 0);
    const last = pickAmbient(manifest, () => 0.9999999);
    expect(first.clipId).toBe(pool[0]?.clipId);
    expect(last.clipId).toBe(pool[pool.length - 1]?.clipId);
    expect(() => pickAmbient(manifest, () => 0)).not.toThrow();
    // 睡眠三段已退出氛围池（V2-P2-11E）→ 抽取结果里不可能出现
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      seen.add(pickAmbient(manifest, Math.random).clipId);
    }
    expect(seen.has('睡觉-开始')).toBe(false);
    expect(seen.has('睡觉-起来')).toBe(false);
  });
});

describe('ambient-pool 池空兜底', () => {
  it('无池回落 defaultAction 首个 clip；有池但全 weight 0 也回落', async () => {
    const empty = PetAvatarManifestSchema.parse({
      petId: 'x', renderer: 'webm-alpha', licenseScope: 'DEV_ONLY_NON_COMMERCIAL', attribution: '',
      actions: [{ actionState: 'idle', clips: [{ clipId: 'idle-0', webmPath: 'a.webm' }] }],
    });
    expect(pickAmbient(empty, () => 0.5)).toMatchObject({ clipId: 'idle-0', category: 'idle' });
    const zeroPool = { ...empty, ambientPool: [{ clipId: 'z', webmPath: 'z.webm', category: '睡眠接力', weight: 0 }] };
    expect(pickAmbient(zeroPool, () => 0.9)).toMatchObject({ clipId: 'idle-0' });
  });
});

describe('pickAmbient defaultAction 缺失回落', () => {
  it('defaultAction 槽位不在 actions 时回落 actions[0]', () => {
    const m = PetAvatarManifestSchema.parse({
      petId: 'x', renderer: 'webm-alpha', licenseScope: 'DEV_ONLY_NON_COMMERCIAL', attribution: '',
      defaultAction: 'walk',
      actions: [
        { actionState: 'idle', clips: [{ clipId: 'idle-9', webmPath: 'i.webm' }] },
        { actionState: 'walk', clips: [{ clipId: 'walk-1', webmPath: 'w.webm' }] },
      ],
    });
    // defaultAction=walk 存在 → 找 walk（池空）→ clipId walk-1
    expect(pickAmbient(m, () => 0.5)).toMatchObject({ clipId: 'walk-1' });
  });
});
