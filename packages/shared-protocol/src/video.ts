/**
 * ECO-21：视频分镜最小工具面契约（自写切帧 + 视觉槽描述；不编造时间码/剧情）。
 *
 * 诚实口径：
 * - `probe` 只报 ffprobe 真实字段；读不到就是 ok:false，不猜。
 * - `shots` 的 description 是视觉模型原话（截断），`modelId` 是真实路由回执；模型不可用整单 ok:false。
 * - 本期只做「等间隔抽帧」，不做镜头切点检测（切点算法需真机校准，后续工单）。
 */
import { z } from 'zod';

export const VideoProbeSchema = z.object({
  filePath: z.string().min(1),
  ok: z.boolean(),
  durationMs: z.number().nonnegative(),
  width: z.number().int().nonnegative(),
  height: z.number().int().nonnegative(),
  fps: z.number().nonnegative(),
  videoCodec: z.string(),
  hasAudio: z.boolean(),
  error: z.string().optional(),
});

export const VideoFrameSchema = z.object({
  index: z.number().int().nonnegative(),
  atMs: z.number().nonnegative(),
  path: z.string().min(1),
  bytes: z.number().int().nonnegative(),
  sha256: z.string().min(1),
});

export const VideoStoryboardShotSchema = z.object({
  index: z.number().int().nonnegative(),
  atMs: z.number().nonnegative(),
  framePath: z.string().min(1),
  /** 视觉模型原话（≤200 字）；看不清时模型应如实说看不清 */
  description: z.string().min(1),
  modelId: z.string().min(1),
});

export const VideoStoryboardRequestSchema = z.object({
  filePath: z.string().min(1),
  maxShots: z.number().int().min(1).max(12).default(6),
});

export const VideoStoryboardResultSchema = z.object({
  ok: z.boolean(),
  stage: z.enum(['probe', 'extract', 'describe', 'done']),
  probe: VideoProbeSchema.optional(),
  frames: z.array(VideoFrameSchema).default([]),
  shots: z.array(VideoStoryboardShotSchema).default([]),
  modelIds: z.array(z.string()).default([]),
  error: z.string().optional(),
});

export type VideoProbe = z.infer<typeof VideoProbeSchema>;
export type VideoFrame = z.infer<typeof VideoFrameSchema>;
export type VideoStoryboardShot = z.infer<typeof VideoStoryboardShotSchema>;
export type VideoStoryboardRequest = z.infer<typeof VideoStoryboardRequestSchema>;
export type VideoStoryboardResult = z.infer<typeof VideoStoryboardResultSchema>;
