/**
 * V2-P2-11F 门禁：小星 114 项动作清单 V2.0 的不变量锁。
 *
 * 目的：清单是「下一批动画的生成范围与验收基准」，一旦漂移就等于验收基准失效。
 * 故把**硬不变量**写进单测，让漂移在 CI 就红，而不是等资产产出后才发现对不上。
 *
 * ★ 本单测**不**验证生成质量（资产尚不存在）——只验证清单自身的完整性、
 *   与仓内 114 份真实资产的一一对照、以及身份锁级约束（禁镜像等）。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PetActionKindSchema, PetActionStateSchema, PetAvatarManifestSchema, type PetAvatarManifest } from '@workbench/shared-protocol';

const ASSET_DIR = join(__dirname, '..', 'assets');
const LIST_PATH = join(ASSET_DIR, 'gemini-astral', 'action-list-v2.json');

interface ListItem {
  index: number;
  actionId: string;
  displayName: string;
  referenceAsset: string;
  placement: 'slot' | 'ambient';
  actionState: string | null;
  category: string | null;
  kind: string;
  trigger: { event: string; wiring: string };
  timeline: { durationMs: number; fps: number };
  expression: string;
  view: string;
  scene: string;
  props: string[];
  staging: string;
  weight: number;
  interruptible: boolean;
  cooldownMs: number;
  audioPolicy: string;
  mirrorAllowed: boolean;
  ownerConfirm: string | null;
  acceptance: string[];
  batch: string;
}

interface ListDoc {
  schemaVersion: string;
  characterId: string;
  status: string;
  globalBaseline: {
    stage: { width: number; height: number; fps: number; durationMs: number };
    normalize: { heightRatio: number; footlineRatio: number };
    identityLocks: string[];
    acceptanceBaseline: string[];
    generationRedLines: string[];
    eventVocabulary: Record<string, string>;
  };
  batches: Record<string, number>;
  items: ListItem[];
}

function loadList(): ListDoc {
  return JSON.parse(readFileSync(LIST_PATH, 'utf8')) as ListDoc;
}

function loadInventory(): Map<string, { placement: 'slot' | 'ambient'; actionState: string | null; kind: string | null }> {
  const manifest = PetAvatarManifestSchema.parse(
    JSON.parse(readFileSync(join(ASSET_DIR, 'blue-whale-maid', 'manifest.json'), 'utf8')) as unknown,
  ) as PetAvatarManifest;
  const inv = new Map<string, { placement: 'slot' | 'ambient'; actionState: string | null; kind: string | null }>();
  for (const action of manifest.actions) {
    for (const clip of action.clips) {
      inv.set(clip.clipId, { placement: 'slot', actionState: action.actionState, kind: clip.kind ?? null });
    }
  }
  for (const entry of manifest.ambientPool) {
    inv.set(entry.clipId, { placement: 'ambient', actionState: null, kind: null });
  }
  return inv;
}

describe('V2-P2-11F 小星 114 项动作清单 V2.0', () => {
  it('清单存在且为 114 条（槽位 39 + 氛围 75），actionId 唯一', () => {
    const list = loadList();
    expect(list.items).toHaveLength(114);
    expect(new Set(list.items.map((i) => i.actionId)).size).toBe(114);
    expect(list.items.filter((i) => i.placement === 'slot')).toHaveLength(39);
    expect(list.items.filter((i) => i.placement === 'ambient')).toHaveLength(75);
    expect(list.characterId).toBe('char_gemini_astral');
  });

  it('与仓内 114 份真实资产严格一一对应（不多、不少、不重、归属一致）', () => {
    const list = loadList();
    const inventory = loadInventory();
    expect(inventory.size).toBe(114);
    const ids = new Set(list.items.map((i) => i.actionId));
    for (const ref of inventory.keys()) expect(ids.has(ref)).toBe(true);
    for (const item of list.items) {
      const found = inventory.get(item.actionId);
      expect(found).toBeDefined();
      expect(found?.placement).toBe(item.placement);
      if (item.placement === 'slot') expect(found?.actionState).toBe(item.actionState);
    }
  });

  it('身份锁：全部条目禁镜像（异色瞳 + 不对称服装）', () => {
    const list = loadList();
    expect(list.items.every((i) => i.mirrorAllowed === false)).toBe(true);
    expect(list.globalBaseline.identityLocks.length).toBeGreaterThanOrEqual(6);
  });

  it('kind / 语义槽位合法，触发事件在词表内，时长与帧率对齐存量资产', () => {
    const list = loadList();
    const events = new Set(Object.keys(list.globalBaseline.eventVocabulary));
    for (const item of list.items) {
      expect(PetActionKindSchema.safeParse(item.kind).success).toBe(true);
      if (item.placement === 'slot') expect(PetActionStateSchema.safeParse(item.actionState).success).toBe(true);
      expect(events.has(item.trigger.event)).toBe(true);
      expect(item.timeline.durationMs).toBe(10042);
      expect(item.timeline.fps).toBe(24);
      expect(item.props.length).toBeLessThanOrEqual(2);
      expect(item.staging.length).toBeGreaterThan(0);
    }
  });

  it('生成红线与验收基准齐备（纯文本生成 / 不复用大肥鱼提示词 / alpha 真值 / 首尾帧）', () => {
    const list = loadList();
    const redLines = list.globalBaseline.generationRedLines.join('\n');
    expect(redLines).toContain('纯文本生成');
    expect(redLines).toContain('不得复用');
    const acceptance = list.globalBaseline.acceptanceBaseline.join('\n');
    expect(acceptance).toContain('Alpha 真值');
    expect(acceptance).toContain('首尾帧');
    expect(acceptance).toContain('禁镜像');
    expect(list.globalBaseline.stage).toMatchObject({ width: 640, height: 360 });
    expect(list.globalBaseline.normalize.heightRatio).toBe(0.9);
    expect(list.globalBaseline.normalize.footlineRatio).toBe(0.97);
  });

  it('批次划分覆盖全部 114 条（B0 管线验证 → B4 节庆）', () => {
    const list = loadList();
    const total = Object.values(list.batches).reduce((a, b) => a + b, 0);
    expect(total).toBe(114);
    expect(list.batches['B0-管线验证']).toBeGreaterThan(0);
    for (const item of list.items) expect(list.batches[item.batch]).toBeGreaterThan(0);
  });

  it('睡眠三段在清单内仍是同槽位三段（与 V2-P2-11E 真机跑通的机制一致）', () => {
    const list = loadList();
    const sleep = list.items.filter((i) => i.actionState === 'sleep_mute');
    expect(sleep).toHaveLength(3);
    expect(sleep.map((i) => i.kind).sort()).toEqual(['ENTER', 'EXIT', 'LOOP']);
    expect(sleep.map((i) => i.trigger.event).sort()).toEqual(['sleep_enter', 'sleep_exit', 'sleep_loop']);
  });

  it('清单状态标注为待 Owner 确认（不得冒充已冻结基线）', () => {
    const list = loadList();
    expect(list.status).toBe('DRAFT_AWAITING_OWNER_RATIFICATION');
  });
});
