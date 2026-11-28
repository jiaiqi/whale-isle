/**
 * ECO-22：本地语音转写最小工具面契约（whisper.cpp，本地推理，不静默上传）。
 *
 * 诚实口径：
 * - 只有真的跑完本地引擎才返回 `ok:true`；二进制/权重缺失、转码失败、输出坏 JSON 一律 `ok:false` 带错误。
 * - `segments` 是引擎 JSON 的 offsets（ms）+ 原话；不改写、不润色、不猜说话人。
 */
import { z } from 'zod';

export const AsrSegmentSchema = z.object({
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
  text: z.string(),
});

export const AsrTranscriptSchema = z.object({
  ok: z.boolean(),
  engine: z.string().min(1),
  modelPath: z.string().min(1),
  modelSha256: z.string().optional(),
  language: z.string().optional(),
  text: z.string(),
  segments: z.array(AsrSegmentSchema).default([]),
  error: z.string().optional(),
});

export const AsrRequestSchema = z.object({
  filePath: z.string().min(1),
  /** whisper.cpp 语言码；auto 为自动检测 */
  language: z.string().min(2).max(8).default('auto'),
});

export type AsrSegment = z.infer<typeof AsrSegmentSchema>;
export type AsrTranscript = z.infer<typeof AsrTranscriptSchema>;
export type AsrRequest = z.infer<typeof AsrRequestSchema>;
