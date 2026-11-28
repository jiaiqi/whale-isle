/**
 * 桌宠舞台的视频工厂（V2-P2-11J 抽出）。
 *
 * ── 为什么抽出来 ──
 * 原来这段逻辑内联在 `pet-stage/main.ts` 里，只有整页舞台跑起来才会被执行。
 * V2-P2-11J 要证明「注册进清单的片段**真的会被桌宠播出来**」，而这条证据必须
 * 用**生产代码**而不是测试里抄一份近似实现——抄写会漂移，漂移的证据等于没有证据。
 * 因此把工厂抽成独立模块：舞台照旧 import 它，E2E 也 import **同一个**模块。
 *
 * ── 语义（与抽出前逐字一致）──
 * 1. `<video muted playsInline>`，绝对 `file://` URL 直接塞 `el.src`；
 * 2. `play()` 等 `loadeddata`（或 readyState≥2）才 resolve，超时 6s 拒绝；
 * 3. `onEnded` 用 DOM 原生 `ended` 事件（V2-P2-11D：不用定时器猜时长）。
 */
import type { VideoFactory, VideoHandle } from '@workbench/pet-renderer';

/** 舞台视频工厂：把 clip 的 webmPath 变成一个可播放的 `<video>` 句柄。 */
export const videoFactory: VideoFactory = (src): VideoHandle => {
  const el = document.createElement('video');
  el.muted = true;
  el.playsInline = true;
  el.style.position = 'absolute';
  let settle: ((ok: boolean, reason?: Error) => void) | null = null;
  const finish = (ok: boolean, reason?: Error): void => {
    const fn = settle;
    settle = null;
    fn?.(ok, reason);
  };
  el.addEventListener('error', () => finish(false, new Error('video load error')));
  el.src = src;
  return {
    src,
    el,
    play(loop, playbackRate) {
      return new Promise((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | null = null;
        const onReady = (): void => finish(true);
        const cleanup = (): void => {
          el.removeEventListener('loadeddata', onReady);
          if (timer !== null) {
            clearTimeout(timer);
            timer = null;
          }
          if (settle === handleSettle) settle = null;
        };
        const handleSettle = (ok: boolean, reason?: Error): void => {
          cleanup();
          if (!ok) {
            reject(reason ?? new Error('video aborted'));
            return;
          }
          el.loop = loop;
          el.playbackRate = playbackRate;
          el.play().then(() => resolve()).catch(reject);
        };
        settle = handleSettle;
        timer = setTimeout(() => finish(false, new Error(`video load timeout: ${src}`)), 6_000);
        if (el.readyState >= 2) handleSettle(true);
        else el.addEventListener('loadeddata', onReady);
      });
    },
    onEnded(handler: () => void) {
      // V2-P2-11D：严格用 DOM 原生 ended 事件，不定时器猜时长（dsh-pet 第 10 项）
      el.addEventListener('ended', handler, { once: true });
    },
    pause() {
      finish(false, new Error('video paused before ready'));
      el.pause();
    },
    detach() {
      finish(false, new Error('video detached'));
      el.remove();
    },
  };
};
