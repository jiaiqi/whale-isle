/**
 * 视频抽帧实测器（V2-P2-11H）——alpha 真值的**两个**来源。
 *
 * ── 为什么必须分两级 ──
 * ffmpeg 的 matroska 解复用器**不暴露** VP9 的 alpha 轨：
 *   - 对最终的 640×360 VP9-Alpha WebM，用 `ffmpeg -pix_fmt rgba` 抽帧**得到的是全不透明**，
 *     拿它验证 alpha 会得到「假阴性」（本轮实测已确认：存量真资产同样被判全不透明）。
 *   - 所以最终产物的 alpha 真值**只能**由应用真实解码器（Chromium）抽帧得到。
 * 而抠像**中间帧**（colorkey / alphamerge 之后、重新编码之前）走 ffmpeg 的 `-pix_fmt rgba`
 *   是能读出 alpha 的——这是 L1，也是任何环境都能跑的路径。
 *
 * 报告里的 `alphaSource` 如实标注本次用的是哪一级（L2 优先），绝不混为一谈。
 */
import { randomUUID } from 'node:crypto';
import { unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  analyzeRawAlpha,
  extractFrameRGBA,
  rescaleFrameStatsToSource,
  type VideoFrameMeasurer,
  type VideoFrameStats,
} from './video-pipeline';

/** L1：ffmpeg 抽帧（抠像后中间帧有效；对 VP9-Alpha WebM **无效**）。 */
export function createFfmpegFrameMeasurer(): VideoFrameMeasurer {
  return {
    async measure(videoPath: string, atSeconds: number): Promise<VideoFrameStats> {
      const { raw, width, height } = extractFrameRGBA(videoPath, atSeconds);
      return analyzeRawAlpha(raw, width, height);
    },
  };
}

/** 测量页（Chromium 内执行）：解码视频 → seek → drawImage → 取回 RGBA 像素。 */
const MEASURE_PAGE_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>whale-frame-measure</title></head>
<body>
<script>
window.__measureFrame = async (url, atSeconds, maxEdge) => {
  const v = document.createElement('video');
  v.src = url;
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.style.position = 'fixed';
  v.style.left = '-99999px';
  v.style.top = '0';
  document.body.appendChild(v);
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('视频加载超时')), 30000);
      v.addEventListener('loadeddata', () => { clearTimeout(timer); resolve(); }, { once: true });
      v.addEventListener('error', () => { clearTimeout(timer); reject(new Error('视频解码失败（浏览器不支持该编码）')); }, { once: true });
    });
    const natW = v.videoWidth;
    const natH = v.videoHeight;
    if (!natW || !natH) throw new Error('视频尺寸为 0');
    const ratio = Math.min(1, maxEdge / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * ratio));
    const h = Math.max(1, Math.round(natH * ratio));
    v.currentTime = atSeconds;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('seek 超时')), 30000);
      v.addEventListener('seeked', () => { clearTimeout(timer); resolve(); }, { once: true });
    });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(v, 0, 0, w, h);
    const image = ctx.getImageData(0, 0, w, h);
    const bytes = new Uint8Array(image.data.buffer);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return { width: w, height: h, sourceWidth: natW, sourceHeight: natH, data: btoa(binary) };
  } finally {
    v.remove();
  }
};
</script>
</body></html>`;

export interface ChromiumMeasurerOptions {
  /** 分析帧的最大边（像素）；超出则等比降采样，像素比例不变 */
  maxEdge?: number;
  /** Electron 不可用时是否抛错（false 则返回 null，由调用方降级到 L1） */
  required?: boolean;
}

/**
 * L2：Chromium 抽帧（应用真实解码器）——最终产物的 alpha 真值来源。
 *
 * 窗口**隐藏**、不加载任何远程资源，只解码本地文件；页面与视频同目录以保证 file:// 同源。
 */
export class ChromiumFrameMeasurer implements VideoFrameMeasurer {
  private win: import('electron').BrowserWindow | null = null;
  private readonly maxEdge: number;
  private readonly required: boolean;

  constructor(options: ChromiumMeasurerOptions = {}) {
    this.maxEdge = options.maxEdge ?? 640;
    this.required = options.required ?? false;
  }

  /** 惰性创建隐藏测量窗口（复用同一窗口，避免每次测量都新建 Electron 窗口）。 */
  async ensureWindow(): Promise<import('electron').BrowserWindow> {
    if (this.win !== null && !this.win.isDestroyed()) return this.win;
    let electron: typeof import('electron');
    try {
      electron = await import('electron');
    } catch (error) {
      throw new Error(`Chromium 抽帧不可用（Electron 运行时缺失）：${(error as Error).message}`);
    }
    if (typeof electron.BrowserWindow === 'undefined') {
      throw new Error('Chromium 抽帧不可用（当前进程不是 Electron 主进程）');
    }
    this.win = new electron.BrowserWindow({
      show: false,
      width: 320,
      height: 240,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        // 允许测量页读取本地视频文件（只读本地 file://，不访问网络）。
        // ★ 页面 HTML 始终写在**被测视频同目录**，同源访问不依赖任何越权开关；
        //   webSecurity=false 只是跨目录场景的兜底。
        webSecurity: false,
        backgroundThrottling: false,
      },
    });
    return this.win;
  }

  async measure(videoPath: string, atSeconds: number): Promise<VideoFrameStats> {
    const win = await this.ensureWindow();
    const htmlPath = join(dirname(videoPath), `.whale-frame-measure-${process.pid}-${randomUUID().slice(0, 8)}.html`);
    writeFileSync(htmlPath, MEASURE_PAGE_HTML, 'utf8');
    try {
      await win.loadFile(htmlPath);
      const url = pathToFileURL(videoPath).href;
      const raw = await win.webContents.executeJavaScript(
        `window.__measureFrame(${JSON.stringify(url)}, ${Number(atSeconds)}, ${Number(this.maxEdge)})`,
        true,
      ) as { width: number; height: number; sourceWidth: number; sourceHeight: number; data: string };
      const buf = Buffer.from(raw.data, 'base64');
      const pixels = new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
      const stats = analyzeRawAlpha(pixels, raw.width, raw.height);
      return rescaleFrameStatsToSource(stats, raw.sourceWidth, raw.sourceHeight);
    } finally {
      try { unlinkSync(htmlPath); } catch { /* 临时文件清理失败不阻断流程 */ }
    }
  }

  /** 释放隐藏窗口（宿主退出时调用）。 */
  dispose(): void {
    if (this.win !== null && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }
}

/**
 * 创建 Chromium 抽帧器；Electron 不可用时按 `required` 决定抛错还是返回 null。
 *
 * 返回 null 时调用方必须降级到 L1 并在报告里如实标注 alphaSource。
 */
export async function createChromiumFrameMeasurer(
  options: ChromiumMeasurerOptions = {},
): Promise<ChromiumFrameMeasurer | null> {
  try {
    const measurer = new ChromiumFrameMeasurer(options);
    await measurer.ensureWindow();
    return measurer;
  } catch (error) {
    if (options.required === true) throw error;
    return null;
  }
}
