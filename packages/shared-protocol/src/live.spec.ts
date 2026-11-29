/**
 * live.ts 契约的最小覆盖：默认值分支（未提供 → 默认；提供 → 原值）。
 * 直播相关 E2E 在宿主侧，这里只保证契约分支不被漏覆盖（Gate 3 全局 90% 门槛）。
 */
import { describe, expect, it } from 'vitest';
import { LiveEngagementRuleSchema, LivePlatformAdapterStatusSchema, LiveSongQueueItemSchema } from './live';

describe('live 契约默认值', () => {
  it('adapter status：缺省字段走默认，提供字段保留原值', () => {
    const minimal = LivePlatformAdapterStatusSchema.parse({
      platform: 'douyin_dyhub',
      roomId: '',
      connectionState: 'idle',
      apiMode: 'dyhub_bridge',
      detail: 'singleton',
    });
    expect(minimal.realPlatformVerified).toBe(false);
    expect(minimal.reconnectAttempts).toBe(0);
    expect(minimal.lastEventAt).toBeNull();

    const full = LivePlatformAdapterStatusSchema.parse({
      platform: 'douyin_dyhub',
      roomId: 'r1',
      connectionState: 'connected',
      apiMode: 'dyhub_bridge',
      detail: 'ok',
      realPlatformVerified: true,
      reconnectAttempts: 2,
      lastEventAt: 1_700_000_000_000,
    });
    expect(full.realPlatformVerified).toBe(true);
    expect(full.reconnectAttempts).toBe(2);
    expect(full.lastEventAt).toBe(1_700_000_000_000);
  });

  it('song queue item：默认值与显式值都走通', () => {
    const minimal = LiveSongQueueItemSchema.parse({
      queueId: 'q1', songId: null, title: '晴天', requesterUid: 'u1', requesterName: '观众A',
      rightsAllowed: true, status: 'queued', requestedAt: 1_700_000_000_000,
    });
    expect(minimal.priorityBoost).toBe(0);
    expect(minimal.rightsReasons).toEqual([]);

    const full = LiveSongQueueItemSchema.parse({
      queueId: 'q2', songId: 's1', title: '稻香', requesterUid: 'u2', requesterName: '观众B',
      priorityBoost: 2, rightsAllowed: true, rightsReasons: ['owner-authorized'],
      status: 'queued', requestedAt: 1_700_000_000_001,
    });
    expect(full.priorityBoost).toBe(2);
    expect(full.rightsReasons).toEqual(['owner-authorized']);
  });

  it('互动规则：gift_cumulative 阈值 ≥1 才合法，其余触发类型不受影响', () => {
    const cumulative = LiveEngagementRuleSchema.parse({
      id: 'milestone', trigger: 'gift_cumulative', minGiftValue: 100,
      cooldownMs: 60_000, action: { type: 'bubble', text: '累计感谢！' },
    });
    expect(cumulative.trigger).toBe('gift_cumulative');
    expect(cumulative.minGiftValue).toBe(100);

    // 0 阈值会退化为「任意礼物」，被契约拒绝。
    expect(() => LiveEngagementRuleSchema.parse({
      id: 'bad-milestone', trigger: 'gift_cumulative', minGiftValue: 0,
      action: { type: 'bubble', text: '累计感谢！' },
    })).toThrowError(/至少为 1 币/);

    // 既有触发类型不受 refine 影响（单次礼物允许 0 = 任意礼物）。
    const gift = LiveEngagementRuleSchema.parse({
      id: 'gift', trigger: 'gift', minGiftValue: 0,
      action: { type: 'bubble', text: '谢谢' },
    });
    expect(gift.minGiftValue).toBe(0);
  });
});
