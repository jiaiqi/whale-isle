/**
 * 视频导入管线（V2-P2-11H）——手动生产闭环的**处理段**。
 *
 * 目标：把用户在外部平台（豆包 / Flow / 即梦 / PixVerse…）生成回来的视频，
 * 处理成与仓内存量资产**逐位对齐**的 640×360 / 24fps / VP9-Alpha WebM，
 * 并给出**实测**质检报告（不采信生成器或平台声明）。
 *
 * ── 口径纪律 ──
 * 1. **alpha 真值必须实测**：ffmpeg 的 matroska 解复用器**不暴露** VP9 的 alpha 轨，
 *    所以「产物带 ALPHA_MODE 标签」≠「像素真的透明」。像素级 alpha 只能由
 *    ① Chromium（应用真实解码器）抽帧，或 ② 抠像后的中间帧实测得到——两者在报告里如实标注。
 * 2. **归一化复用仓内既有口径**：身高 90%、脚底线 0.97、水平居中（与 image-pipeline 的
 *    `planNormalize` 同参同义），不另立标准。
 * 3. **一切以实测为准**：探测用 ffprobe，黑帧用 blackdetect，像素用抽帧统计。
 *
 * 纯函数（可单测）与执行段（shell out）严格分离：本文件顶部是纯函数，底部是执行段。
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import {
  MediaVideoProbeSchema,
  type MediaVideoKeyingMode,
  type MediaVideoProbe,
  type WebmClipInspection,
} from '@workbench/shared-protocol';

/** 舞台与归一化口径（与仓内 114 份存量资产一致）。 */
export const STAGE = { width: 640, height: 360, fps: 24, durationMs: 10_042 } as const;
export const NORMALIZE = { heightRatio: 0.9, footlineRatio: 0.97 } as const;
/** alpha 判定的阈值：与运行时鼠标穿透的 64 不同，这里取「几乎全透明」的 16。 */
export const ALPHA_TRANSPARENT_THRESHOLD = 16;
export const ALPHA_OPAQUE_THRESHOLD = 240;

/** 抽帧统计（像素级）。 */
export interface VideoFrameStats {
  /** 被分析帧的像素尺寸（可能是降采样后的尺寸） */
  width: number;
  height: number;
  /** 视频自然尺寸（降采样时大于 width/height） */
  sourceWidth: number;
  sourceHeight: number;
  /** 全透明像素占比（alpha < 16） */
  transparentRatio: number;
  /** 近乎不透明像素占比（alpha > 240） */
  opaqueRatio: number;
  /** 半透明像素占比（软边/光晕） */
  partialRatio: number;
  /** 内容包围盒（非透明像素），全透明时为 null；坐标基于 **视频自然尺寸** */
  contentTop: number | null;
  contentBottom: number | null;
  contentLeft: number | null;
  contentRight: number | null;
  sha256: string;
}

/** 抽帧器（产出物 alpha 真值的来源之一）。 */
export interface VideoFrameMeasurer {
  /** 在指定秒数处抽一帧并统计像素 */
  measure(videoPath: string, atSeconds: number): Promise<VideoFrameStats>;
}

// ═══════════════════════════════════════════════════════════════════════════
// 纯函数区
// ═══════════════════════════════════════════════════════════════════════════

/** 解析 ffprobe 的 `r_frame_rate`（形如 `24/1`）。 */
export function parseRationalRate(rate: string | undefined): number {
  if (rate === undefined || rate === '') return 0;
  const [num, den] = rate.split('/');
  const n = Number(num);
  const d = den === undefined ? 1 : Number(den);
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return 0;
  return n / d;
}

/**
 * 解析 ffprobe JSON → 探测结果（**实测**）。
 *
 * ★ `hasAlphaTrack` 只表示「文件带 ALPHA_MODE 轨标记」，
 *   不代表像素真的透明——像素级真值见 `analyzeRawAlpha` 与 Chromium 抽帧。
 */
export function parseFfprobeJson(
  raw: unknown,
  meta: { sizeBytes: number; sha256: string },
): MediaVideoProbe {
  const warnings: string[] = [];
  const errors: string[] = [];
  const doc = (raw ?? {}) as {
    streams?: Array<Record<string, unknown>>;
    format?: Record<string, unknown>;
  };
  const streams = Array.isArray(doc.streams) ? doc.streams : [];
  const video = streams.find((s) => s.codec_type === 'video');
  if (video === undefined) {
    errors.push('ffprobe 未找到视频流');
    return MediaVideoProbeSchema.parse({
      container: 'unknown',
      codec: 'unknown',
      pixFmt: 'unknown',
      width: 1,
      height: 1,
      fps: 0,
      durationMs: 0,
      sizeBytes: meta.sizeBytes,
      hasAlphaTrack: false,
      sha256: meta.sha256,
      warnings,
      errors,
    });
  }
  const tags = (video.tags ?? {}) as Record<string, string>;
  const formatTags = (doc.format?.tags ?? {}) as Record<string, string>;
  const alphaTag = tags.ALPHA_MODE ?? tags.alpha_mode ?? formatTags.ALPHA_MODE ?? formatTags.alpha_mode;
  const width = Number(video.width ?? 0);
  const height = Number(video.height ?? 0);
  if (width <= 0 || height <= 0) errors.push(`视频流尺寸非法：${width}x${height}`);
  const durationRaw = Number(video.duration ?? doc.format?.duration ?? 0);
  const durationMs = Number.isFinite(durationRaw) && durationRaw > 0 ? Math.round(durationRaw * 1000) : 0;
  if (durationMs === 0) warnings.push('未能读到时长（可能为流式或缺 duration 元数据）');
  const fps = parseRationalRate(typeof video.r_frame_rate === 'string' ? video.r_frame_rate : undefined)
    || parseRationalRate(typeof video.avg_frame_rate === 'string' ? video.avg_frame_rate : undefined);
  if (fps > 0 && Math.abs(fps - STAGE.fps) > 0.01) {
    warnings.push(`帧率 ${fps.toFixed(3)} 与目标 ${STAGE.fps}fps 不一致，转码时会重采样`);
  }
  return MediaVideoProbeSchema.parse({
    container: String(doc.format?.format_name ?? 'unknown'),
    codec: String(video.codec_name ?? 'unknown'),
    pixFmt: String(video.pix_fmt ?? 'unknown'),
    width: Math.max(1, width),
    height: Math.max(1, height),
    fps,
    durationMs,
    sizeBytes: meta.sizeBytes,
    hasAlphaTrack: alphaTag === '1',
    sha256: meta.sha256,
    warnings,
    errors,
  });
}

/** 静帧图片扩展名（人工抠像常见形态：一张带 alpha 的 PNG）。 */
const STILL_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif']);

/** 判断输入是否为静帧图片（图片输入需要 `-loop 1` 才能覆盖整段视频）。 */
export function isStillImage(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const dot = lower.lastIndexOf('.');
  return dot >= 0 && STILL_IMAGE_EXTENSIONS.has(lower.slice(dot));
}

/** 抠像计划（纯函数）。 */
export interface KeyingPlan {
  /** 实际采用的抠像方式 */
  mode: MediaVideoKeyingMode;
  /** `-vf` 简单滤镜链（none / chroma 用） */
  filters: string[];
  /** `filter_complex` 链（manual-matte 用；null 表示不需要） */
  filterComplex: string | null;
  /** 附加输入文件（人工抠像源），按输入顺序 */
  extraInputs: string[];
  /** 抠像后是否产生 alpha（决定能否定位角色轮廓） */
  producesAlpha: boolean;
}

/**
 * 抠像滤镜计划（纯函数）。
 *
 * ★ 诚实边界：色键抠像（chroma）**只对纯色背景有效**——dsh-pet 生产上全部走人工 PR 路线，
 *   因为 chromakey 对蓝/白道具会误抠。故本仓默认 `none`（源自带 alpha 或人工抠像），
 *   `chroma` 仅为「用户确实用绿幕拍摄」时的可选加速路径，且质检会如实报告误抠风险。
 */
export function planKeying(keying: {
  mode: MediaVideoKeyingMode;
  keyColor?: string | undefined;
  similarity?: number | undefined;
  blend?: number | undefined;
  matteFilePath?: string | undefined;
}): KeyingPlan {
  if (keying.mode === 'chroma') {
    const color = keying.keyColor ?? '0x00FF00';
    const similarity = keying.similarity ?? 0.3;
    const blend = keying.blend ?? 0.1;
    return {
      mode: 'chroma',
      filters: [`colorkey=${color}:${similarity}:${blend}`],
      filterComplex: null,
      extraInputs: [],
      producesAlpha: true,
    };
  }
  if (keying.mode === 'manual-matte') {
    const matte = keying.matteFilePath;
    if (matte === undefined || matte.trim() === '') {
      throw new Error('manual-matte 抠像必须提供 matteFilePath（人工抠像结果）');
    }
    return {
      mode: 'manual-matte',
      filters: [],
      // matte 走灰度 → 与源合成出 alpha 轨；源先转 rgba 以便 alphamerge 生效
      filterComplex: '[1:v]format=gray[a];[0:v]format=rgba[fg];[fg][a]alphamerge[k]',
      extraInputs: [matte],
      producesAlpha: true,
    };
  }
  return { mode: 'none', filters: [], filterComplex: null, extraInputs: [], producesAlpha: false };
}

/** 归一化计划（纯函数）。 */
export interface VideoNormalizePlan {
  /** 整帧缩放倍率 */
  scale: number;
  /** 内容高度（= 舞台高 × heightRatio） */
  contentHeight: number;
  /** 缩放后整帧在舞台上的左上角（舞台坐标，可为负 = 内容超出舞台） */
  offsetX: number;
  offsetY: number;
  /** 缩放后的整帧尺寸 */
  scaledFrameWidth: number;
  scaledFrameHeight: number;
  /** 裁切原点在**缩放后整帧**坐标系中的位置 */
  cropX: number;
  cropY: number;
  cropWidth: number;
  cropHeight: number;
  /** 补边原点在**舞台**坐标系中的位置 */
  padX: number;
  padY: number;
}

/**
 * 归一化计划（纯函数）——与 image-pipeline 的 `planNormalize` + `planBlit` 同参同义：
 * 内容高度 = 舞台高 × 0.9，底边落在 0.97，水平居中；超出舞台的部分裁掉，缺失的部分补透明边。
 *
 * @param bounds 角色内容包围盒（**源视频像素坐标**）
 * @param srcWidth 源视频宽
 * @param srcHeight 源视频高
 */
export function planVideoNormalize(
  bounds: { x: number; y: number; width: number; height: number },
  srcWidth: number,
  srcHeight: number,
  stageWidth = STAGE.width,
  stageHeight = STAGE.height,
  heightRatio = NORMALIZE.heightRatio,
  footlineRatio = NORMALIZE.footlineRatio,
): VideoNormalizePlan {
  if (bounds.width <= 0 || bounds.height <= 0) throw new Error('内容包围盒为空');
  if (srcWidth <= 0 || srcHeight <= 0) throw new Error('源视频尺寸非法');
  const contentHeight = stageHeight * heightRatio;
  const scale = contentHeight / bounds.height;
  const scaledFrameWidth = Math.max(1, Math.round(srcWidth * scale));
  const scaledFrameHeight = Math.max(1, Math.round(srcHeight * scale));
  const centerX = bounds.x + bounds.width / 2;
  const bottom = bounds.y + bounds.height;
  const offsetX = Math.round(stageWidth / 2 - centerX * scale);
  const offsetY = Math.round(stageHeight * footlineRatio - bottom * scale);

  // 裁切：取「缩放后整帧」与「舞台可见区」的交集（缩放后坐标系）
  const cropX = Math.max(0, -offsetX);
  const cropY = Math.max(0, -offsetY);
  const right = Math.min(scaledFrameWidth, stageWidth - offsetX);
  const bottomEdge = Math.min(scaledFrameHeight, stageHeight - offsetY);
  const cropWidth = Math.max(1, Math.min(right - cropX, scaledFrameWidth - cropX));
  const cropHeight = Math.max(1, Math.min(bottomEdge - cropY, scaledFrameHeight - cropY));

  return {
    scale,
    contentHeight: Math.round(contentHeight),
    offsetX,
    offsetY,
    scaledFrameWidth,
    scaledFrameHeight,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    // 裁切块在舞台中的落点 = 裁切起点 + 整帧偏移
    padX: cropX + offsetX,
    padY: cropY + offsetY,
  };
}

/** 归一化滤镜链（纯函数）：缩放 → 裁掉出界部分 → 透明补边到舞台尺寸。 */
export function planNormalizeFilters(plan: VideoNormalizePlan): string[] {
  return [
    `scale=${plan.scaledFrameWidth}:${plan.scaledFrameHeight}`,
    `crop=${plan.cropWidth}:${plan.cropHeight}:${plan.cropX}:${plan.cropY}`,
    `pad=${STAGE.width}:${STAGE.height}:${plan.padX}:${plan.padY}:color=0x00000000`,
    'format=yuva420p',
  ];
}

/** 转码计划输入。 */
export interface TranscodePlan {
  inputPath: string;
  outputPath: string;
  keying: KeyingPlan;
  normalize: VideoNormalizePlan;
  fps?: number;
  durationMs?: number;
  crf?: number;
}

/**
 * 转码参数（纯函数）——目标编码逐位对齐存量资产：VP9 + yuva420p + 24fps + 10.042s。
 */
export function buildTranscodeArgs(plan: TranscodePlan): string[] {
  const fps = plan.fps ?? STAGE.fps;
  const duration = (plan.durationMs ?? STAGE.durationMs) / 1000;
  const normalizeFilters = planNormalizeFilters(plan.normalize);
  const args: string[] = ['-y', '-loglevel', 'error'];
  args.push('-i', plan.inputPath);
  for (const extra of plan.keying.extraInputs) {
    // 静帧图片输入必须循环，否则 filter_complex 只输出一帧
    if (isStillImage(extra)) args.push('-loop', '1');
    args.push('-i', extra);
  }
  if (plan.keying.filterComplex !== null) {
    const chain = [`[k]${normalizeFilters.join(',')}[out]`];
    args.push('-filter_complex', [plan.keying.filterComplex, ...chain].join(';'));
    args.push('-map', '[out]');
  } else {
    args.push('-vf', [...plan.keying.filters, ...normalizeFilters].join(','));
  }
  args.push(
    '-c:v', 'libvpx-vp9',
    '-pix_fmt', 'yuva420p',
    '-b:v', '0',
    '-crf', String(plan.crf ?? 30),
    '-r', String(fps),
    '-t', duration.toFixed(3),
    '-an',
    plan.outputPath,
  );
  return args;
}

/**
 * 解析 ffmpeg `blackdetect` 输出 → 黑帧占比（纯函数）。
 *
 * 输出形如：`[blackdetect @ 0x..] black_start:0 black_end:1.5 black_duration:1.5`
 */
export function parseBlackDetect(text: string, durationMs: number): number {
  const re = /black_duration:([0-9.]+)/g;
  let total = 0;
  let match: RegExpExecArray | null = re.exec(text);
  while (match !== null) {
    total += Number(match[1] ?? 0);
    match = re.exec(text);
  }
  if (durationMs <= 0) return 0;
  return Math.min(1, (total * 1000) / durationMs);
}

/**
 * 像素级 alpha 统计（纯函数）——输入为 RGBA 原始字节。
 *
 * ★ 这是「alpha 真值」的实测路径之一（中间帧）。对最终 WebM 需用 Chromium 抽帧，
 *   因为 ffmpeg 读不到 VP9 的 alpha 轨。
 */
export function analyzeRawAlpha(
  raw: Uint8Array,
  width: number,
  height: number,
  alphaThreshold = ALPHA_TRANSPARENT_THRESHOLD,
): VideoFrameStats {
  const sha256 = createHash('sha256').update(raw).digest('hex');
  const total = width * height;
  if (total <= 0 || raw.length < total * 4) {
    return {
      width,
      height,
      sourceWidth: width,
      sourceHeight: height,
      transparentRatio: 0,
      opaqueRatio: 0,
      partialRatio: 0,
      contentTop: null,
      contentBottom: null,
      contentLeft: null,
      contentRight: null,
      sha256,
    };
  }
  let transparent = 0;
  let opaque = 0;
  let partial = 0;
  let top = height;
  let bottom = -1;
  let left = width;
  let right = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = raw[(y * width + x) * 4 + 3] ?? 0;
      if (alpha < alphaThreshold) {
        transparent += 1;
        continue;
      }
      if (alpha > ALPHA_OPAQUE_THRESHOLD) opaque += 1;
      else partial += 1;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  return {
    width,
    height,
    sourceWidth: width,
    sourceHeight: height,
    transparentRatio: transparent / total,
    opaqueRatio: opaque / total,
    partialRatio: partial / total,
    contentTop: bottom >= 0 ? top : null,
    contentBottom: bottom >= 0 ? bottom : null,
    contentLeft: bottom >= 0 ? left : null,
    contentRight: bottom >= 0 ? right : null,
    sha256,
  };
}

/**
 * 把降采样抽帧的包围盒换算回**视频自然尺寸**（纯函数）。
 *
 * Chromium 抽帧为了控制传输体积会把大图降采样，像素比例不变但坐标会缩小；
 * 归一化需要的是源像素坐标，故统一在这里换算回去。
 */
export function rescaleFrameStatsToSource(
  stats: VideoFrameStats,
  sourceWidth: number,
  sourceHeight: number,
): VideoFrameStats {
  if (stats.width === sourceWidth && stats.height === sourceHeight) {
    return { ...stats, sourceWidth, sourceHeight };
  }
  const sx = sourceWidth / Math.max(1, stats.width);
  const sy = sourceHeight / Math.max(1, stats.height);
  return {
    ...stats,
    sourceWidth,
    sourceHeight,
    contentTop: stats.contentTop === null ? null : Math.round(stats.contentTop * sy),
    contentBottom: stats.contentBottom === null ? null : Math.round(stats.contentBottom * sy),
    contentLeft: stats.contentLeft === null ? null : Math.round(stats.contentLeft * sx),
    contentRight: stats.contentRight === null ? null : Math.round(stats.contentRight * sx),
  };
}

/** 首尾帧比较（纯函数）——循环段「首尾像素级一致」的判据。 */
export function isSeamlessLoop(first: VideoFrameStats, last: VideoFrameStats): boolean {
  if (first.width !== last.width || first.height !== last.height) return false;
  return first.sha256 === last.sha256;
}

/**
 * 由抽帧统计 + 探测结果组装质检报告（纯函数）。
 *
 * ★ alphaOpaqueRatio / alphaTransparentRatio 一律来自**实测**抽帧，不采信容器标签。
 */
export function buildWebmInspection(params: {
  probe: MediaVideoProbe;
  firstFrame: VideoFrameStats | null;
  lastFrame: VideoFrameStats | null;
  blackFrameRatio: number;
  loopExpected: boolean;
  /**
   * 首尾帧证据（可与 alpha 证据异源）。
   *
   * 当产出物的像素级 alpha 不可信（例如本机没有 Chromium，只能用 ffmpeg 抽帧——
   * 而 ffmpeg 读不到 VP9 的 alpha 轨）时，仍可用 L1 抽帧判断「首尾像素是否一致」，
   * 因为 RGB 通道是真实颜色；此时 alpha 比例另行如实标注，不受此影响。
   */
  loopFirst?: VideoFrameStats | null;
  loopLast?: VideoFrameStats | null;
  /** 角色脚底相对标称脚底线（stage.height × footlineRatio）的偏差（像素，正数表示偏高） */
  footlineDeviationPx?: number | undefined;
}): WebmClipInspection {
  const warnings: string[] = [...params.probe.warnings];
  const errors: string[] = [...params.probe.errors];
  const first = params.firstFrame;
  const last = params.lastFrame;
  const loopFirst = params.loopFirst ?? first;
  const loopLast = params.loopLast ?? last;
  const loopSeamless = loopFirst !== null && loopLast !== null && isSeamlessLoop(loopFirst, loopLast);
  if (params.loopExpected && !loopSeamless) {
    warnings.push('循环段首尾帧像素不一致（loopSeamless=false）');
  }
  if (first === null) {
    warnings.push('未取得抽帧统计，alpha 比例不可信（视为不透明）');
  }
  if (params.probe.width !== STAGE.width || params.probe.height !== STAGE.height) {
    warnings.push(`产出尺寸 ${params.probe.width}x${params.probe.height} 与目标 ${STAGE.width}x${STAGE.height} 不一致`);
  }
  if (params.probe.codec !== 'vp9') {
    warnings.push(`产出编码为 ${params.probe.codec}，目标为 vp9`);
  }
  // ★ ffprobe 对 VP9-Alpha WebM 报的 pix_fmt 依然是 yuv420p（matroska 不暴露 alpha 轨），
  //   所以这里只校验「是否 4:2:0 家族」，alpha 的真值一律以抽帧实测为准。
  if (!params.probe.pixFmt.endsWith('420p')) {
    warnings.push(`产出像素格式为 ${params.probe.pixFmt}，非 4:2:0 家族，与目标 yuva420p 不符`);
  }
  if (Math.abs(params.probe.fps - STAGE.fps) > 0.01) {
    warnings.push(`产出帧率 ${params.probe.fps} 与目标 ${STAGE.fps} 不一致`);
  }
  if (params.probe.durationMs !== STAGE.durationMs) {
    warnings.push(`产出时长 ${params.probe.durationMs}ms 与目标 ${STAGE.durationMs}ms 不一致`);
  }
  if (params.probe.hasAlphaTrack !== true) {
    warnings.push('产出未携带 ALPHA_MODE 轨标记');
  }
  return {
    valid: errors.length === 0,
    codec: params.probe.codec,
    width: params.probe.width,
    height: params.probe.height,
    hasAlpha: first !== null && first.transparentRatio > 0.001,
    durationMs: params.probe.durationMs,
    fps: params.probe.fps,
    ...(first === null ? {} : { firstFrameSha256: first.sha256 }),
    ...(last === null ? {} : { lastFrameSha256: last.sha256 }),
    loopSeamless,
    blackFrameRatio: params.blackFrameRatio,
    ...(params.footlineDeviationPx === undefined ? {} : { footlineDeviationPx: params.footlineDeviationPx }),
    alphaOpaqueRatio: first?.opaqueRatio ?? 1,
    alphaTransparentRatio: first?.transparentRatio ?? 0,
    warnings,
    errors,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 执行段（shell out 到 ffmpeg / ffprobe）
// ═══════════════════════════════════════════════════════════════════════════

/** 工具可用性探测（与 voice-host 的 `which` 探测同款）。 */
export function detectFfmpegTools(which: (cmd: string) => boolean = defaultWhich): {
  ffmpeg: boolean;
  ffprobe: boolean;
} {
  return { ffmpeg: which('ffmpeg'), ffprobe: which('ffprobe') };
}

function defaultWhich(cmd: string): boolean {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore', timeout: 3_000 });
    return true;
  } catch {
    return false;
  }
}

/** 执行 ffmpeg；失败时抛出**带 stderr 原文**的错误（不吞原因）。 */
export function runFfmpeg(args: string[]): void {
  try {
    execFileSync('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: 600_000 });
  } catch (error) {
    const err = error as { stderr?: Buffer | string; message?: string };
    const stderr = typeof err.stderr === 'string' ? err.stderr : err.stderr?.toString('utf8') ?? '';
    throw new Error(`ffmpeg 执行失败：${stderr.trim() || err.message || '未知原因'}`);
  }
}

/** 执行 ffmpeg 并返回 stderr 文本（blackdetect 之类的诊断走这里）。 */
export function runFfmpegCapture(args: string[]): string {
  try {
    execFileSync('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: 600_000 });
    return '';
  } catch (error) {
    const err = error as { stderr?: Buffer | string; message?: string };
    const stderr = typeof err.stderr === 'string' ? err.stderr : err.stderr?.toString('utf8') ?? '';
    if (stderr.trim() === '') {
      throw new Error(`ffmpeg 执行失败：${err.message || '未知原因'}`);
    }
    return stderr;
  }
}

/** 执行 ffprobe 并解析 JSON。 */
export function runFfprobeJson(filePath: string): unknown {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', filePath],
    { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000 },
  );
  return JSON.parse(out.toString('utf8')) as unknown;
}

/** 探测视频文件（**实测**）。 */
export function probeVideoFile(filePath: string): MediaVideoProbe {
  const stat = statSync(filePath);
  const sha256 = createHash('sha256').update(readFileSync(filePath)).digest('hex');
  return parseFfprobeJson(runFfprobeJson(filePath), { sizeBytes: stat.size, sha256 });
}

/**
 * 抽取一帧的原始 RGBA（执行段）。
 *
 * @param atSeconds 抽帧位置（秒）；0.5s 避开首帧可能为空的坑
 * @param keying 抠像计划（提供时会把抠像一起做掉，抽到的就是**抠像后**的像素）
 */
export function extractFrameRGBA(
  filePath: string,
  atSeconds: number,
  keying?: KeyingPlan,
): { raw: Uint8Array; width: number; height: number } {
  const probe = probeVideoFile(filePath);
  const args: string[] = ['-v', 'error', '-i', filePath];
  for (const extra of keying?.extraInputs ?? []) {
    if (isStillImage(extra)) args.push('-loop', '1');
    args.push('-i', extra);
  }
  args.push('-ss', atSeconds.toFixed(3));
  if (keying !== undefined && keying.filterComplex !== null) {
    args.push('-filter_complex', `${keying.filterComplex};[k]format=rgba[out]`, '-map', '[out]');
  } else {
    const filters = keying?.filters ?? [];
    args.push('-vf', [...filters, 'format=rgba'].join(','));
  }
  args.push('-frames:v', '1', '-pix_fmt', 'rgba', '-f', 'rawvideo', '-');
  const out = execFileSync('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: 300_000 });
  const expected = probe.width * probe.height * 4;
  if (out.length < expected) {
    throw new Error(`抽帧字节不足：期望 ${expected}，实得 ${out.length}`);
  }
  return {
    raw: new Uint8Array(out.buffer, out.byteOffset, expected),
    width: probe.width,
    height: probe.height,
  };
}

/** 黑帧占比实测（ffmpeg blackdetect）。 */
export function measureBlackFrameRatio(filePath: string, durationMs: number): number {
  const stderr = runFfmpegCapture([
    '-v', 'info',
    '-i', filePath,
    '-vf', 'blackdetect=d=0.1:pix_th=0.10',
    '-f', 'null', '-',
  ]);
  return parseBlackDetect(stderr, durationMs);
}
