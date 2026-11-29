import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PetAvatarManifestSchema, type PetAvatarManifest } from '@workbench/shared-protocol';
import {
  AMBIENT_CATEGORIES,
  ambientPoolEntries,
  parseAmbientIntent,
  pickAmbientByCategory,
  type AmbientPoolEntry,
} from './ambient-intent';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..', '..');

/** 真实随包小鲸清单（不是编造的夹具）—— 模型要挑的正是这些素材 */
function loadBundledManifest(): PetAvatarManifest {
  return PetAvatarManifestSchema.parse(
    JSON.parse(
      readFileSync(
        join(repoRoot, 'packages/pet-renderer/assets/blue-whale-maid/manifest.json'),
        'utf8',
      ),
    ),
  );
}

const POOL: AmbientPoolEntry[] = [
  { clipId: '玩-1', webmPath: 'a.webm', category: '玩', weight: 10 },
  { clipId: '玩-2', webmPath: 'b.webm', category: '玩', weight: 30 },
  { clipId: '吃-1', webmPath: 'c.webm', category: '吃', weight: 20 },
  { clipId: '玩-零权重', webmPath: 'd.webm', category: '玩', weight: 0 },
];

describe('parseAmbientIntent（模型花活意图解析）', () => {
  it('命中标记：取出类别，并剥离标记得到干净文本', () => {
    const hit = parseAmbientIntent('去钓鱼 [花活:玩]');
    expect(hit).not.toBeNull();
    expect(hit!.category).toBe('玩');
    expect(hit!.cleanIntent).toBe('去钓鱼');
  });

  it('标记在开头也能命中（不假设它一定在末尾）', () => {
    const hit = parseAmbientIntent('[花活:吃] 去拿吃的');
    expect(hit!.category).toBe('吃');
    expect(hit!.cleanIntent).toBe('去拿吃的');
  });

  it('没有标记 → null（不猜、不误伤普通文本）', () => {
    expect(parseAmbientIntent('去钓鱼')).toBeNull();
    expect(parseAmbientIntent('看[说明]文档')).toBeNull();
    expect(parseAmbientIntent('')).toBeNull();
  });

  it('空类别 → null（不把空类别当花活）', () => {
    expect(parseAmbientIntent('干活 [花活:]')).toBeNull();
  });

  it('★ 多个标记：取第一个类别，文本里所有标记都被剥离', () => {
    const hit = parseAmbientIntent('做事 [花活:玩] 再来 [花活:吃]');
    expect(hit!.category).toBe('玩');
    expect(hit!.cleanIntent).toBe('做事 再来');
  });

  it('剥离后不留空壳（只有标记的 intent → 干净文本为空串）', () => {
    const hit = parseAmbientIntent('[花活:玩]');
    expect(hit!.cleanIntent).toBe('');
  });
});

describe('pickAmbientByCategory（按类别挑素材）', () => {
  it('只在该类别里挑，且跳过 weight=0 的条目', () => {
    const picked = pickAmbientByCategory(POOL, '玩', () => 0);
    expect(picked).not.toBeNull();
    expect(picked!.category).toBe('玩');
    expect(picked!.clipId).not.toBe('吃-1');
    expect(picked!.clipId).not.toBe('玩-零权重');
  });

  it('按权重挑：rng=0 → 权重最低的那条；rng 接近 1 → 权重最高的那条', () => {
    expect(pickAmbientByCategory(POOL, '玩', () => 0)!.clipId).toBe('玩-1');
    expect(pickAmbientByCategory(POOL, '玩', () => 0.999)!.clipId).toBe('玩-2');
  });

  it('★ 类别在池里不存在 → null（如实不播，绝不替换成别的类别）', () => {
    expect(pickAmbientByCategory(POOL, '时节', () => 0)).toBeNull();
    expect(pickAmbientByCategory([], '玩', () => 0)).toBeNull();
  });

  it('★ V2-P2-11Y：排除最近播过的 clipId → 挑到别的（不连着播同一条）', () => {
    const picked = pickAmbientByCategory(POOL, '玩', () => 0, ['玩-1']);
    expect(picked).not.toBeNull();
    expect(picked!.clipId).not.toBe('玩-1');
    expect(picked!.category).toBe('玩');
  });

  it('★ V2-P2-11Y：该类别被排空 → 回落全类别（宁可重复也不因此不播）', () => {
    const single: AmbientPoolEntry[] = [{ clipId: '玩-唯一', webmPath: 'x.webm', category: '玩', weight: 10 }];
    const picked = pickAmbientByCategory(single, '玩', () => 0, ['玩-唯一']);
    expect(picked).not.toBeNull();
    expect(picked!.clipId).toBe('玩-唯一');
  });

  it('★ V2-P2-11Y：排除项不影响别的类别（排除是按 clipId，不是按类别）', () => {
    const picked = pickAmbientByCategory(POOL, '吃', () => 0, ['玩-1', '玩-2']);
    expect(picked).not.toBeNull();
    expect(picked!.category).toBe('吃');
    expect(picked!.clipId).toBe('吃-1');
  });

  it('★ 真实随包小鲸清单：75 条、五个类别都在、每个类别都能挑到素材', () => {
    const entries = ambientPoolEntries(loadBundledManifest());
    expect(entries.length).toBe(75);
    const seen = new Set(entries.map((entry) => entry.category));
    for (const category of AMBIENT_CATEGORIES) {
      expect(seen.has(category), category).toBe(true);
      const picked = pickAmbientByCategory(entries, category, () => 0);
      expect(picked, category).not.toBeNull();
      expect(picked!.category).toBe(category);
    }
  });

  it('★ 真实清单里挑出的素材**确实属于该类别**（逐条核对 75 条）', () => {
    const entries = ambientPoolEntries(loadBundledManifest());
    for (const category of AMBIENT_CATEGORIES) {
      const inCategory = entries.filter((entry) => entry.category === category);
      for (const entry of inCategory) {
        const picked = pickAmbientByCategory(entries, category, () => 0.999);
        expect(inCategory.map((item) => item.clipId)).toContain(picked!.clipId);
      }
    }
  });

  it('清单为 null → 空数组（不崩）', () => {
    expect(ambientPoolEntries(null)).toEqual([]);
  });
});
