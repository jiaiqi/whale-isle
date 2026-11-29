import { describe, expect, it } from 'vitest';
import {
  MAX_PENDING_PREVIEWS,
  prunePendingPreviews,
  resolvePreviewTarget,
  type PreviewRequest,
} from './preview-target';

describe('resolvePreviewTarget（预览目标判定 · V2-P2-11Z）', () => {
  it('未指定角色 → 直接播（既有调用方行为逐位不变）', () => {
    const decision = resolvePreviewTarget({ action: 'idle', clipId: null }, 'blue-whale-maid');
    expect(decision.play).toBe(true);
    expect(decision.pending).toBe(false);
  });

  it('★ 角色已就绪 → 直接播', () => {
    const decision = resolvePreviewTarget(
      { action: 'idle', clipId: 'x', characterId: 'blue-whale-maid' },
      'blue-whale-maid',
    );
    expect(decision.play).toBe(true);
    expect(decision.pending).toBe(false);
  });

  it('★★ 角色还没切过来 → **挂起**（绝不拿旧角色的清单去播新角色的片段）', () => {
    const decision = resolvePreviewTarget(
      { action: 'idle', clipId: 'x', characterId: 'e2e-xiaoxing' },
      'blue-whale-maid',
    );
    expect(decision.play).toBe(false);
    expect(decision.pending).toBe(true);
    expect(decision.reason).toContain('e2e-xiaoxing');
    expect(decision.reason).toContain('blue-whale-maid');
  });

  it('清单还没加载过任何角色 → 一律挂起', () => {
    const decision = resolvePreviewTarget(
      { action: 'idle', clipId: 'x', characterId: 'blue-whale-maid' },
      null,
    );
    expect(decision.play).toBe(false);
    expect(decision.pending).toBe(true);
  });

  it('★ 判定**不决定播哪一条**（那归 findManifestClip）', () => {
    // 同一条请求，无论 clipId 是什么，判定结果都一样 → 判定与「播哪条」正交
    const a = resolvePreviewTarget({ action: 'idle', clipId: 'x', characterId: 'r' }, 'other');
    const b = resolvePreviewTarget({ action: 'walk', clipId: 'y', characterId: 'r' }, 'other');
    expect(a.play).toBe(b.play);
    expect(a.pending).toBe(b.pending);
  });
});

describe('prunePendingPreviews（清理挂起队列）', () => {
  it('★ 丢掉「已经不是当前角色要的」请求（角色又切走了）', () => {
    const pending: PreviewRequest[] = [
      { action: 'idle', clipId: 'a', characterId: 'blue-whale-maid' },
      { action: 'idle', clipId: 'b', characterId: 'e2e-xiaoxing' },
    ];
    const kept = prunePendingPreviews(pending, 'blue-whale-maid');
    expect(kept).toHaveLength(1);
    expect(kept[0]!.clipId).toBe('a');
  });

  it('未指定角色的请求永远保留（无角色约束）', () => {
    const pending: PreviewRequest[] = [{ action: 'idle', clipId: 'a' }];
    expect(prunePendingPreviews(pending, 'blue-whale-maid')).toHaveLength(1);
    expect(prunePendingPreviews(pending, null)).toHaveLength(1);
  });

  it('队列上限存在（防止角色一直切不过来时无限堆积）', () => {
    expect(MAX_PENDING_PREVIEWS).toBeGreaterThan(0);
    expect(MAX_PENDING_PREVIEWS).toBeLessThanOrEqual(8);
  });
});
