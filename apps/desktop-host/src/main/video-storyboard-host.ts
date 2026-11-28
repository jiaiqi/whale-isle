/**
 * ECO-21：视频分镜最小工具面（ffprobe 真实元数据 + ffmpeg 等间隔抽帧 + 视觉槽逐帧描述）。
 *
 * 诚实口径：
 * - 元数据只报 ffprobe 原话；读不到 → `ok:false`，不猜时长/分辨率。
 * - 帧描述是视觉模型原话（≤200 字）+ 真实 `modelId`；模型不可用整单失败，不写假描述。
 * - 只做等间隔抽帧，不做镜头切点/拼图（切点算法需真机校准，后续工单）。
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  VideoProbeSchema,
  VideoStoryboardRequestSchema,
  VideoStoryboardResultSchema,
  type VideoFrame,
  type VideoProbe,
  type VideoStoryboardRequest,
  type VideoStoryboardResult,
} from '@workbench/shared-protocol';

const execFileAsync = promisify(execFile);
const FRAME_MAX_WIDTH = 640;
const DESCRIPTION_MAX_CHARS = 200;

export const FRAME_DESCRIBE_PROMPT =
  '你是一名视频分镜描述器。用一句中文描述这一帧的画面（主体/场景/动作）。看不清就写「看不清」。不要猜剧情，不要输出 JSON。';

export interface FrameDescriber {
  (input: { imageBase64: string; mime: 'image/png'; prompt: string }): Promise<{ text: string; modelId: string }>;
}

export interface VideoStoryboardHostOptions {
  /** 抽帧落盘根目录（宿主传 userData/video-storyboards） */
  outputRoot: string;
  describeFrame: FrameDescriber;
  ffmpegPath?: string;
  ffprobePath?: string;
  /** 测试注入；默认 promisify(execFile) */
  exec?: (file: string, args: string[]) => Promise<{ stdout: string }>;
}

function parseFrameRate(raw: unknown): number {
  if (typeof raw !== 'string' || raw.trim() === '') return 0;
  const [num, den] = raw.split('/');
  const n = Number(num);
  const d = den === undefined ? 1 : Number(den);
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return 0;
  return Math.round((n / d) * 1000) / 1000;
}

export function createVideoStoryboardHost(options: VideoStoryboardHostOptions) {
  const exec = options.exec ?? (async (file: string, args: string[]) => {
    const { stdout } = await execFileAsync(file, args, { maxBuffer: 8 * 1024 * 1024 });
    return { stdout: String(stdout) };
  });
  const ffmpeg = options.ffmpegPath ?? 'ffmpeg';
  const ffprobe = options.ffprobePath ?? 'ffprobe';

  const probeVideo = async (filePath: string): Promise<VideoProbe> => {
    try {
      const { stdout } = await exec(ffprobe, [
        '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath,
      ]);
      const doc = JSON.parse(stdout) as {
        format?: { duration?: string };
        streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; avg_frame_rate?: string; r_frame_rate?: string; duration?: string }>;
      };
      const video = doc.streams?.find((s) => s.codec_type === 'video');
      if (video === undefined) {
        return VideoProbeSchema.parse({ filePath, ok: false, durationMs: 0, width: 0, height: 0, fps: 0, videoCodec: '', hasAudio: false, error: 'ffprobe 未找到视频流' });
      }
      const seconds = Number(doc.format?.duration ?? video.duration ?? 0);
      return VideoProbeSchema.parse({
        filePath,
        ok: true,
        durationMs: Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : 0,
        width: video.width ?? 0,
        height: video.height ?? 0,
        fps: parseFrameRate(video.avg_frame_rate ?? video.r_frame_rate),
        videoCodec: video.codec_name ?? '',
        hasAudio: doc.streams?.some((s) => s.codec_type === 'audio') === true,
      });
    } catch (error) {
      return VideoProbeSchema.parse({
        filePath, ok: false, durationMs: 0, width: 0, height: 0, fps: 0, videoCodec: '', hasAudio: false,
        error: error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300),
      });
    }
  };

  const extractFrames = async (probe: VideoProbe, maxShots: number, outDir: string): Promise<VideoFrame[]> => {
    mkdirSync(outDir, { recursive: true });
    const frames: VideoFrame[] = [];
    for (let i = 1; i <= maxShots; i += 1) {
      const atMs = probe.durationMs > 0 ? Math.round((probe.durationMs * i) / (maxShots + 1)) : 0;
      const outPath = join(outDir, `frame-${String(i).padStart(2, '0')}.png`);
      await exec(ffmpeg, [
        '-v', 'error', '-ss', (atMs / 1000).toFixed(3), '-i', probe.filePath,
        '-frames:v', '1', '-vf', `scale=${FRAME_MAX_WIDTH}:-2`, '-y', outPath,
      ]);
      const bytes = readFileSync(outPath);
      frames.push({
        index: i - 1,
        atMs,
        path: outPath,
        bytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      });
    }
    return frames;
  };

  const describeFrames = async (frames: VideoFrame[]): Promise<{ shots: VideoStoryboardResult['shots']; modelIds: string[] }> => {
    const shots: VideoStoryboardResult['shots'] = [];
    const modelIds: string[] = [];
    for (const frame of frames) {
      const imageBase64 = readFileSync(frame.path).toString('base64');
      const described = await options.describeFrame({ imageBase64, mime: 'image/png', prompt: FRAME_DESCRIBE_PROMPT });
      const description = String(described.text ?? '').trim().slice(0, DESCRIPTION_MAX_CHARS);
      if (description === '') throw new Error(`第 ${frame.index + 1} 帧视觉模型返回空描述`);
      shots.push({ index: frame.index, atMs: frame.atMs, framePath: frame.path, description, modelId: described.modelId });
      if (!modelIds.includes(described.modelId)) modelIds.push(described.modelId);
    }
    return { shots, modelIds };
  };

  /** 一次性分镜：probe → 抽帧 → 逐帧描述；任一步失败如实返回 stage/error，不留半成品结论 */
  const runStoryboard = async (rawRequest: unknown): Promise<VideoStoryboardResult> => {
    const request: VideoStoryboardRequest = VideoStoryboardRequestSchema.parse(rawRequest);
    const probe = await probeVideo(request.filePath);
    if (!probe.ok) return VideoStoryboardResultSchema.parse({ ok: false, stage: 'probe', probe, error: probe.error ?? '无法读取视频元数据' });
    let frames: VideoFrame[] = [];
    try {
      const outDir = join(options.outputRoot, `sb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      frames = await extractFrames(probe, request.maxShots, outDir);
    } catch (error) {
      return VideoStoryboardResultSchema.parse({ ok: false, stage: 'extract', probe, error: error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300) });
    }
    try {
      const { shots, modelIds } = await describeFrames(frames);
      return VideoStoryboardResultSchema.parse({ ok: true, stage: 'done', probe, frames, shots, modelIds });
    } catch (error) {
      return VideoStoryboardResultSchema.parse({ ok: false, stage: 'describe', probe, frames, error: error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300) });
    }
  };

  return { probeVideo, runStoryboard };
}

export type VideoStoryboardHost = ReturnType<typeof createVideoStoryboardHost>;
