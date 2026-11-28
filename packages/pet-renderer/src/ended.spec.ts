import { describe, expect, it } from 'vitest';
import { createEndedDispatcher } from './ended';
import type { VideoHandle } from './types';

/**
 * [SIMULATION] V2-P2-11D 「真实 ended 事件」分发器。
 *
 * 移植 dsh-pet `client/pet/animation/animation.ts:232-260` 的三条次序纪律：
 *   ① 只认前台元素   ② 回执先于任何 return   ③ 世代号丢弃迟到事件
 *
 * ★ 本文件只测「分发器」这一层；渲染器层（webm / sprite）与宿主层（main.ts）
 *   的接线另有对应用例。
 */

// ---- 测试替身：可手动触发「真实结束信号」的句柄 ----
class FakeHandle implements VideoHandle {
  readonly src: string;
  private handlers: Array<() => void> = [];
  constructor(src = 'webm/fake.webm') {
    this.src = src;
  }
  play(): Promise<void> {
    return Promise.resolve();
  }
  pause(): void {
    /* noop */
  }
  detach(): void {
    /* noop */
  }
  onEnded(handler: () => void): void {
    this.handlers.push(handler);
  }
  /** 模拟播放器真实结束信号（DOM 原生 ended / 末帧到达） */
  emitEnded(): void {
    const pending = this.handlers;
    this.handlers = [];
    for (const handler of pending) handler();
  }
  /** 已注册的结束回调数量 */
  get boundCount(): number {
    return this.handlers.length;
  }
}

/** 不提供 onEnded 能力的句柄（宿主未接入该能力时的降级路径） */
const handleWithoutEnded = (): VideoHandle => ({
  src: 'webm/no-ended.webm',
  play: () => Promise.resolve(),
  pause: () => undefined,
  detach: () => undefined,
});

describe('createEndedDispatcher：三条次序纪律', () => {
  it('一次性片段播完 → 订阅者收到回执', () => {
    const dispatcher = createEndedDispatcher();
    const seen: string[] = [];
    dispatcher.subscribe(() => seen.push('ended'));
    const handle = new FakeHandle();
    dispatcher.bind(handle, { loop: false, isCurrentEpoch: () => true, isFront: () => true });
    expect(handle.boundCount).toBe(1);
    handle.emitEnded();
    expect(seen).toEqual(['ended']);
  });

  it('循环片段不绑定结束信号（loop 没有「播完」语义）', () => {
    const dispatcher = createEndedDispatcher();
    const seen: string[] = [];
    dispatcher.subscribe(() => seen.push('ended'));
    const handle = new FakeHandle();
    dispatcher.bind(handle, { loop: true, isCurrentEpoch: () => true, isFront: () => true });
    expect(handle.boundCount).toBe(0);
    handle.emitEnded();
    expect(seen).toEqual([]);
  });

  it('句柄没有 onEnded 能力 → 安全降级，不抛错、不上报', () => {
    const dispatcher = createEndedDispatcher();
    const seen: string[] = [];
    dispatcher.subscribe(() => seen.push('ended'));
    expect(() =>
      dispatcher.bind(handleWithoutEnded(), { loop: false, isCurrentEpoch: () => true, isFront: () => true }),
    ).not.toThrow();
    expect(seen).toEqual([]);
  });

  it('纪律① 只认前台：退场元素的残留结束信号被丢弃', () => {
    const dispatcher = createEndedDispatcher();
    const seen: string[] = [];
    dispatcher.subscribe(() => seen.push('ended'));
    const front = new FakeHandle('webm/front.webm');
    const retired = new FakeHandle('webm/retired.webm');
    dispatcher.bind(retired, { loop: false, isCurrentEpoch: () => true, isFront: (h) => h === front });
    retired.emitEnded();
    expect(seen).toEqual([]);
  });

  it('纪律② 回执先于任何 return：过滤通过后一定上报（不因后续分支提前返回）', () => {
    const dispatcher = createEndedDispatcher();
    const seen: string[] = [];
    dispatcher.subscribe(() => seen.push('ended'));
    const handle = new FakeHandle();
    dispatcher.bind(handle, { loop: false, isCurrentEpoch: () => true, isFront: () => true });
    handle.emitEnded();
    expect(seen).toEqual(['ended']);
  });

  it('纪律③ 世代号：角色切换后的迟到事件被丢弃', () => {
    const dispatcher = createEndedDispatcher();
    const seen: string[] = [];
    dispatcher.subscribe(() => seen.push('ended'));
    let epoch = 1;
    const handle = new FakeHandle();
    dispatcher.bind(handle, { loop: false, isCurrentEpoch: () => epoch === 1, isFront: () => true });
    epoch = 2; // 角色切换 / 清单重载 → 世代号变更
    handle.emitEnded();
    expect(seen).toEqual([]);
  });

  it('单个订阅者抛错不影响其他订阅者，也不打断播放链路', () => {
    const dispatcher = createEndedDispatcher();
    const seen: string[] = [];
    dispatcher.subscribe(() => {
      throw new Error('subscriber boom');
    });
    dispatcher.subscribe(() => seen.push('second'));
    const handle = new FakeHandle();
    dispatcher.bind(handle, { loop: false, isCurrentEpoch: () => true, isFront: () => true });
    expect(() => handle.emitEnded()).not.toThrow();
    expect(seen).toEqual(['second']);
  });

  it('clear 后不再上报（渲染器 dispose 时调用）', () => {
    const dispatcher = createEndedDispatcher();
    const seen: string[] = [];
    dispatcher.subscribe(() => seen.push('ended'));
    const handle = new FakeHandle();
    dispatcher.bind(handle, { loop: false, isCurrentEpoch: () => true, isFront: () => true });
    dispatcher.clear();
    expect(dispatcher.size).toBe(0);
    handle.emitEnded();
    expect(seen).toEqual([]);
  });

  it('size 反映当前订阅数', () => {
    const dispatcher = createEndedDispatcher();
    expect(dispatcher.size).toBe(0);
    dispatcher.subscribe(() => undefined);
    dispatcher.subscribe(() => undefined);
    expect(dispatcher.size).toBe(2);
    dispatcher.clear();
    expect(dispatcher.size).toBe(0);
  });

  it('多个句柄可各自绑定；前台判据各自独立', () => {
    const dispatcher = createEndedDispatcher();
    const seen: string[] = [];
    dispatcher.subscribe(() => seen.push('ended'));
    const a = new FakeHandle('webm/a.webm');
    const b = new FakeHandle('webm/b.webm');
    dispatcher.bind(a, { loop: false, isCurrentEpoch: () => true, isFront: (h) => h === a });
    dispatcher.bind(b, { loop: false, isCurrentEpoch: () => true, isFront: (h) => h === a });
    a.emitEnded();
    expect(seen).toEqual(['ended']);
    b.emitEnded();
    expect(seen).toEqual(['ended']); // b 已退场 → 不再追加
  });
});
