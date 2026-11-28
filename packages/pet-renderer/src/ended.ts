/**
 * 「这一段真的播完了」的事件分发（V2-P2-11D）。
 *
 * 移植 dsh-pet `client/pet/animation/animation.ts:232-260` 的三条次序纪律：
 *   ① **只认前台元素**——退场元素的残留结束信号必须丢弃，否则会掐断当前动画；
 *   ② **回执先于任何 return**——先上报，再走后续分支；
 *   ③ **世代号丢弃迟到事件**——角色切换 / 清单重载后，旧元素的回调一律无效。
 *
 * 与 dsh-pet 的差异：dsh-pet 的 ended 直接来自 DOM 原生 `ended` 事件；
 * 本仓把它下沉到 `VideoHandle.onEnded` 抽象层——webm 走 DOM 原生事件，
 * sprite-sheet 走「末帧到达」这一真实信号，两个渲染器共用同一套纪律。
 *
 * ★ 纪律的落点是**真实结束信号**，不是定时器猜时长（dsh-pet 第 10 项的核心）。
 */
import type { VideoHandle } from './types';

export interface EndedBindOptions {
  /** 循环片段没有「播完」语义，不绑定结束信号。 */
  loop: boolean;
  /** 世代号判据：返回 false 表示当前世代已变（迟到事件，丢弃）。 */
  isCurrentEpoch: () => boolean;
  /** 前台判据：返回 false 表示该句柄已退场（残留事件，丢弃）。 */
  isFront: (handle: VideoHandle) => boolean;
}

export interface EndedDispatcher {
  /** 订阅片段播完事件。 */
  subscribe(handler: () => void): void;
  /** 绑定一次播放的结束信号。 */
  bind(handle: VideoHandle, options: EndedBindOptions): void;
  /** 清空订阅（渲染器 dispose 时调用）。 */
  clear(): void;
  /** 当前订阅数（便于断言与观测）。 */
  readonly size: number;
}

export function createEndedDispatcher(): EndedDispatcher {
  const subscribers = new Set<() => void>();
  return {
    subscribe(handler: () => void): void {
      subscribers.add(handler);
    },
    bind(handle: VideoHandle, options: EndedBindOptions): void {
      if (options.loop || handle.onEnded === undefined) return;
      handle.onEnded(() => {
        // ③ 世代号：角色切换 / 清单重载后的迟到回调无效
        if (!options.isCurrentEpoch()) return;
        // ① 只认前台：退场元素的残留结束信号会掐断当前动画，必须丢弃
        if (!options.isFront(handle)) return;
        // ② 回执：此处已无其他分支，先上报再结束
        for (const handler of [...subscribers]) {
          try {
            handler();
          } catch {
            /* 单个订阅者抛错不得影响其他订阅者，也不得打断播放链路 */
          }
        }
      });
    },
    clear(): void {
      subscribers.clear();
    },
    get size(): number {
      return subscribers.size;
    },
  };
}
