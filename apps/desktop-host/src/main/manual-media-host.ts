/**
 * 手动导入宿主（V2-P2-11H）——把「用户在外部平台生成回来的视频」处理成桌宠可直接播放的资产。
 *
 * ── 闭环位置 ──
 *   外部平台生成 → **本文件**：探测 → 抠像 → 归一化 → 转码 → 实测质检 → 处理报告
 *                → media-gateway 登记成候选 → 人工审核 → 注册动作 Manifest → 真实播放
 *
 * ── 诚实性铁律（本文件全程遵守）──
 * 1. **不采信声明**：源视频的容器/编码/帧率来自 ffprobe 实测；alpha 来自像素抽帧实测。
 * 2. **抠像方式不夸大**：`none` = 源自带 alpha 或人工抠像；`chroma` 只对纯色背景有效，
 *    本仓默认不启用（dsh-pet 生产上全部走人工 PR 路线，色键会误抠蓝/白道具）。
 * 3. **报告如实标注证据等级**：`alphaSource` 说明 alpha 真值到底从哪一级来。
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {
  AssetProvenanceSchema,
  MediaManualImportRequestSchema,
  MediaVideoProcessReportSchema,
  type AssetProvenance,
  type MediaManualImportRequest,
  type MediaVideoProcessReport,
} from '@workbench/shared-protocol';
import { sanitizePoseId } from './image-pipeline';
import {
  STAGE,
  analyzeRawAlpha,
  buildTranscodeArgs,
  buildWebmInspection,
  extractFrameRGBA,
  planKeying,
  planVideoNormalize,
  probeVideoFile,
  runFfmpeg,
  measureBlackFrameRatio,
  type VideoFrameMeasurer,
  type VideoFrameStats,
} from './video-pipeline';

export interface ManualMediaHostOptions {
  /**
   * 抽帧器（Chromium 优先）。
   *
   * 为 null/undefined 时降级到 L1（ffmpeg），此时**产出物**的像素级 alpha 无法实测
   * （ffmpeg 读不到 VP9 的 alpha 轨），报告里的 `alphaSource` 会如实降级标注。
   */
  measurer?: VideoFrameMeasurer | null;
}

export interface ManualVideoImportResult {
  /** 实测处理报告 */
  report: MediaVideoProcessReport;
  /** 产出物绝对路径 */
  outputPath: string;
  /** 产出物 sha256 */
  outputSha256: string;
}

interface Bounds { x: number; y: number; width: number; height: number }

/** 两个包围盒求并集（用于多采样点合并，避免裁掉角色）。 */
export function unionBounds(a: Bounds | null, b: Bounds | null): Bounds | null {
  if (a === null) return b;
  if (b === null) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const right = Math.max(a.x + a.width, b.x + b.width);
  const bottom = Math.max(a.y + a.height, b.y + b.height);
  return { x, y, width: right - x, height: bottom - y };
}

/** 抽帧统计 → 包围盒（全透明时为 null）。 */
export function boundsFromStats(stats: VideoFrameStats): Bounds | null {
  if (stats.contentLeft === null || stats.contentTop === null
    || stats.contentRight === null || stats.contentBottom === null) {
    return null;
  }
  return {
    x: stats.contentLeft,
    y: stats.contentTop,
    width: stats.contentRight - stats.contentLeft + 1,
    height: stats.contentBottom - stats.contentTop + 1,
  };
}

/** 采样时刻（秒）：首、中、尾各取一点，取并集包围盒以免裁掉角色。 */
export function sampleTimes(durationMs: number): number[] {
  const durationSec = Math.max(0.2, durationMs / 1000);
  const raw = [0.1, durationSec / 2, Math.max(0.1, durationSec - 0.1)];
  const out: number[] = [];
  for (const t of raw) {
    const clamped = Math.min(Math.max(t, 0), Math.max(0, durationSec - 0.02));
    if (!out.some((v) => Math.abs(v - clamped) < 0.02)) out.push(clamped);
  }
  return out;
}

/** 由手动导入请求生成资产溯源（权利声明原样落库，不做任何美化）。 */
export function buildManualImportProvenance(
  request: MediaManualImportRequest,
  sha256: string,
): AssetProvenance {
  const notes = [
    `平台：${request.platform.label}（${request.platform.platformId}）`,
    `模型：${request.platform.modelId}`,
    `生成时间：${request.platform.generatedAt}`,
    request.platform.generationParams === ''
      ? '生成参数：未记录'
      : `生成参数：${request.platform.generationParams}`,
    `免费生成权限与商业使用权限分离记录：商用=${request.rights.allowCommercial ? '允许' : '不允许'}，直播=${request.rights.allowLivestream ? '允许' : '不允许'}，再分发=${request.rights.allowRedistribution ? '允许' : '不允许'}`,
    request.rights.aiLabelRequired ? '平台要求 AI 生成内容标识' : '平台未记录 AI 标识要求',
    request.rights.termsNote === '' ? '适用服务条款：未记录' : `适用服务条款：${request.rights.termsNote}`,
  ];
  return AssetProvenanceSchema.parse({
    sourceType: 'ai-generated',
    license: request.rights.license,
    allowCommercial: request.rights.allowCommercial,
    allowLivestream: request.rights.allowLivestream,
    allowRedistribution: request.rights.allowRedistribution,
    modelProvider: request.platform.label,
    modelId: request.platform.modelId,
    inputRefPaths: [],
    generatedAt: request.platform.generatedAt,
    sha256,
    reviewNotes: notes,
  });
}

export class ManualMediaHost {
  constructor(private readonly options: ManualMediaHostOptions = {}) {}

  /**
   * 处理一次手动导入：探测 → 抠像 → 归一化 → 转码 → 实测质检。
   *
   * @param params.request  手动导入请求（平台/模型/参数/权利/抠像/期望规格）
   * @param params.outputDir 产出物目录（一般由 media-gateway 提供候选区）
   */
  async importVideo(params: {
    request: unknown;
    outputDir: string;
  }): Promise<ManualVideoImportResult> {
    const request = MediaManualImportRequestSchema.parse(params.request);
    const warnings: string[] = [];

    if (!existsSync(request.sourceFilePath)) {
      throw new Error(`源视频不存在：${request.sourceFilePath}`);
    }
    mkdirSync(params.outputDir, { recursive: true });

    // ── ① 探测（ffprobe 实测）──
    const input = probeVideoFile(request.sourceFilePath);
    warnings.push(...input.warnings);
    if (input.errors.length > 0) {
      throw new Error(`源视频探测失败：${input.errors.join('；')}`);
    }

    // ── ② 抠像计划 ──
    const keying = planKeying(request.keying);
    if (keying.mode === 'chroma') {
      warnings.push('色键抠像仅对纯色背景有效；蓝/白道具可能被误抠，建议改用人工抠像（manual-matte）');
    }

    // ── ③ 定位角色轮廓（决定归一化）──
    const bounds = await this.measureContentBounds(request.sourceFilePath, input, keying, warnings);
    const normalizePlan = planVideoNormalize(
      bounds,
      input.width,
      input.height,
    );

    // ── ④ 转码 ──
    // ★ 时长取「期望规格」与「源实测时长」的较小者：短源若被硬拉到 10.042s，
    //   ffmpeg 会用冻帧填满，产出物与真实动作不符——宁可如实变短并告警。
    const targetDurationMs = Math.min(request.expected.durationMs, STAGE.durationMs);
    const transcodeDurationMs = Math.min(targetDurationMs, input.durationMs);
    if (input.durationMs < targetDurationMs) {
      warnings.push(`源视频时长（${input.durationMs}ms）短于期望规格（${targetDurationMs}ms），产出物按源时长截断`);
    }
    const outputPath = join(params.outputDir, `${sanitizePoseId(request.actionId)}.webm`);
    const args = buildTranscodeArgs({
      inputPath: request.sourceFilePath,
      outputPath,
      keying,
      normalize: normalizePlan,
      fps: STAGE.fps,
      durationMs: transcodeDurationMs,
    });
    runFfmpeg(args);
    if (!existsSync(outputPath)) {
      throw new Error(`转码未产出文件：${outputPath}`);
    }

    // ── ⑤ 产出物实测质检 ──
    const outputProbe = probeVideoFile(outputPath);
    const blackFrameRatio = measureBlackFrameRatio(outputPath, outputProbe.durationMs);
    const measurer = this.options.measurer ?? null;

    let firstFrame: VideoFrameStats | null = null;
    let lastFrame: VideoFrameStats | null = null;
    let alphaSource: MediaVideoProcessReport['alphaSource'] = 'none';
    if (measurer !== null) {
      // ★ 抽帧器**失败**时诚实降级到 L1，而不是让整单导入失败：
      //   报告里的 alphaSource 会如实降级标注，并附上失败原因告警。
      try {
        firstFrame = await measurer.measure(outputPath, 0.05);
        lastFrame = await measurer.measure(outputPath, Math.max(0.05, outputProbe.durationMs / 1000 - 0.05));
        alphaSource = 'chromium-frame';
      } catch (error) {
        firstFrame = null;
        lastFrame = null;
        warnings.push(`产出物像素级 alpha 实测失败（已降级为中间帧推断）：${(error as Error).message}`);
      }
    } else {
      warnings.push('产出物像素级 alpha 未由真实解码器（Chromium）实测，仅凭抠像中间帧推断；建议在 Electron 主进程内重新导入以获得 chromium-frame 级证据');
      if (keying.producesAlpha) alphaSource = 'intermediate-frame';
    }

    // L1 抽帧仍可用于判断首尾帧是否一致（RGB 通道是真实颜色）
    let loopFirst: VideoFrameStats | null = null;
    let loopLast: VideoFrameStats | null = null;
    if (firstFrame === null) {
      try {
        const times = sampleTimes(outputProbe.durationMs);
        loopFirst = await this.measureL1(outputPath, times[0] ?? 0.05);
        loopLast = await this.measureL1(outputPath, times[times.length - 1] ?? 0.05);
      } catch (error) {
        warnings.push(`首尾帧证据抽取失败：${(error as Error).message}`);
      }
    }

    // 脚底偏差：产出物里角色内容底边相对标称脚底线（stage.height × 0.97）的偏移（实测像素）
    const nominalFootlineY = STAGE.height * 0.97;
    const footlineDeviationPx = firstFrame !== null && firstFrame.contentBottom !== null
      ? nominalFootlineY - firstFrame.contentBottom
      : undefined;

    const inspection = buildWebmInspection({
      probe: outputProbe,
      firstFrame,
      lastFrame,
      blackFrameRatio,
      loopExpected: false,
      loopFirst,
      loopLast,
      footlineDeviationPx,
    });

    const outputSha256 = createHash('sha256').update(readFileSync(outputPath)).digest('hex');
    const report = MediaVideoProcessReportSchema.parse({
      input,
      output: inspection,
      keying: keying.mode,
      alphaSource,
      outputPath,
      outputSha256,
      warnings: [...warnings, ...inspection.warnings],
    });
    return { report, outputPath, outputSha256 };
  }

  /**
   * 定位角色轮廓包围盒（源像素坐标）。
   *
   * - 抠像模式（chroma / manual-matte）：L1（ffmpeg）即可读到抠像后的 alpha → 精确；
   * - 不抠像（none）：源若自带 alpha 必须靠 Chromium 才能读到，否则只能按整帧处理并告警。
   */
  private async measureContentBounds(
    sourcePath: string,
    probe: { width: number; height: number; durationMs: number },
    keying: ReturnType<typeof planKeying>,
    warnings: string[],
  ): Promise<Bounds> {
    const fullFrame: Bounds = { x: 0, y: 0, width: probe.width, height: probe.height };
    const times = sampleTimes(probe.durationMs);
    if (keying.producesAlpha) {
      let acc: Bounds | null = null;
      for (const t of times) {
        const stats = await this.measureL1(sourcePath, t, keying);
        acc = unionBounds(acc, boundsFromStats(stats));
      }
      if (acc !== null) return acc;
      warnings.push('抠像后未能定位到任何非透明像素，归一化退回整帧');
      return fullFrame;
    }

    const measurer = this.options.measurer ?? null;
    if (measurer !== null) {
      let acc: Bounds | null = null;
      try {
        for (const t of times) {
          const stats = await measurer.measure(sourcePath, t);
          acc = unionBounds(acc, boundsFromStats(stats));
        }
        if (acc !== null) return acc;
      } catch (error) {
        // ★ 抽帧器失败 → 退回整帧口径并如实告警，**不让整单导入失败**
        warnings.push(`源视频轮廓定位的抽帧失败（已退回整帧口径）：${(error as Error).message}`);
      }
    }
    warnings.push('源视频未抠像且未能读取其 alpha 通道，归一化按整帧计算，角色实际尺寸可能偏小');
    return fullFrame;
  }

  /** L1 抽帧（ffmpeg）；带抠像计划时抽到的是**抠像后**的像素。 */
  private async measureL1(
    videoPath: string,
    atSeconds: number,
    keying?: ReturnType<typeof planKeying>,
  ): Promise<VideoFrameStats> {
    const { raw, width, height } = extractFrameRGBA(videoPath, atSeconds, keying);
    return analyzeRawAlpha(raw, width, height);
  }
}
