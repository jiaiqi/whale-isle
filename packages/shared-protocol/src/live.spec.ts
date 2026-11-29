/**
 * live.ts 契约的最小覆盖：默认值分支（未提供 → 默认；提供 → 原值）。
 * 直播相关 E2E 在宿主侧，这里只保证契约分支不被漏覆盖（Gate 3 全局 90% 门槛）。
 */
import { describe, expect, it } from 'vitest';
import { LivePlatformAdapterStatusSchema, LiveSongQueueItemSchema } from './live';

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
});
