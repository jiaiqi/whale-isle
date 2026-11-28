/**
 * ECO-22：本地语音转写最小工具面（whisper.cpp 本地推理，进程外调用，不静默上传）。
 *
 * - 输入任意 ffmpeg 能解的音频 → 转 16k mono wav → `whisper-cli -oj` 输出 JSON；
 * - `segments` 用引擎 offsets（ms）+ 原话，不改写；
 * - 二进制/权重缺失、转码失败、坏 JSON 全部 `ok:false` 带错误，不返回假转写。
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import {
  AsrRequestSchema,
  AsrTranscriptSchema,
  type AsrRequest,
  type AsrSegment,
  type AsrTranscript,
} from '@workbench/shared-protocol';

const execFileAsync = promisify(execFile);

export interface AsrHostOptions {
  /** ggml 模型绝对路径（不存在 → 所有转写如实失败） */
  modelPath: string;
  binary?: string;
  ffmpegPath?: string;
  exec?: (file: string, args: string[]) => Promise<{ stdout: string; stderr?: string }>;
  /** 测试注入：跳过真实转码/推理时的临时目录根 */
  tempRoot?: string;
}

interface WhisperJson {
  params?: { language?: string };
  transcription?: Array<{ offsets?: { from?: number; to?: number }; text?: string }>;
}

export function parseWhisperJson(raw: string): { language?: string; segments: AsrSegment[]; text: string } {
  const doc = JSON.parse(raw) as WhisperJson;
  const rows = Array.isArray(doc.transcription) ? doc.transcription : [];
  const segments: AsrSegment[] = [];
  for (const row of rows) {
    const text = String(row.text ?? '').trim();
    if (text === '') continue;
    segments.push({
      startMs: Math.max(0, Number(row.offsets?.from ?? 0)),
      endMs: Math.max(0, Number(row.offsets?.to ?? 0)),
      text,
    });
  }
  return {
    ...(typeof doc.params?.language === 'string' ? { language: doc.params.language } : {}),
    segments,
    text: segments.map((s) => s.text).join(' ').trim(),
  };
}

export function createAsrHost(options: AsrHostOptions) {
  const binary = options.binary ?? 'whisper-cli';
  const ffmpeg = options.ffmpegPath ?? 'ffmpeg';
  const exec = options.exec ?? (async (file: string, args: string[]) => {
    const result = await execFileAsync(file, args, { maxBuffer: 16 * 1024 * 1024 });
    return { stdout: String(result.stdout), stderr: String(result.stderr) };
  });
  let modelShaCache: string | null = null;

  const modelInfo = (): { ok: boolean; sha256?: string; error?: string } => {
    if (!existsSync(options.modelPath)) {
      return { ok: false, error: `whisper 模型不存在：${options.modelPath}` };
    }
    if (modelShaCache === null) {
      try {
        modelShaCache = createHash('sha256').update(readFileSync(options.modelPath)).digest('hex');
      } catch (error) {
        return { ok: false, error: `模型读取失败：${error instanceof Error ? error.message : String(error)}` };
      }
    }
    return { ok: true, sha256: modelShaCache };
  };

  /** 探活：权重 + 二进制都可用才 true（不跑推理） */
  const probe = async (): Promise<{ ok: boolean; modelPath: string; modelSha256?: string; error?: string }> => {
    const model = modelInfo();
    if (!model.ok) return { ok: false, modelPath: options.modelPath, error: model.error };
    try {
      await exec(binary, ['--help']);
    } catch (error) {
      return {
        ok: false, modelPath: options.modelPath, modelSha256: model.sha256,
        error: `whisper 可执行不可用（${binary}）：${error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200)}`,
      };
    }
    return { ok: true, modelPath: options.modelPath, modelSha256: model.sha256 };
  };

  const transcribe = async (rawRequest: unknown): Promise<AsrTranscript> => {
    const request: AsrRequest = AsrRequestSchema.parse(rawRequest);
    const model = modelInfo();
    const engine = 'whisper.cpp';
    if (!model.ok) {
      return AsrTranscriptSchema.parse({ ok: false, engine, modelPath: options.modelPath, text: '', error: model.error });
    }
    const work = mkdtempSync(join(options.tempRoot ?? tmpdir(), 'whale-asr-'));
    try {
      if (!existsSync(request.filePath)) {
        return AsrTranscriptSchema.parse({ ok: false, engine, modelPath: options.modelPath, modelSha256: model.sha256, text: '', error: `音频不存在：${request.filePath}` });
      }
      let wavPath = request.filePath;
      if (extname(request.filePath).toLowerCase() !== '.wav') {
        wavPath = join(work, 'input.wav');
        try {
          await exec(ffmpeg, ['-v', 'error', '-y', '-i', request.filePath, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wavPath]);
        } catch (error) {
          return AsrTranscriptSchema.parse({
            ok: false, engine, modelPath: options.modelPath, modelSha256: model.sha256, text: '',
            error: `音频转码失败：${error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200)}`,
          });
        }
      }
      const outBase = join(work, 'asr');
      try {
        await exec(binary, ['-m', options.modelPath, '-f', wavPath, '-l', request.language, '-oj', '-of', outBase, '-np']);
      } catch (error) {
        return AsrTranscriptSchema.parse({
          ok: false, engine, modelPath: options.modelPath, modelSha256: model.sha256, text: '',
          error: `whisper 推理失败：${error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200)}`,
        });
      }
      let parsed: { language?: string; segments: AsrSegment[]; text: string };
      try {
        parsed = parseWhisperJson(readFileSync(`${outBase}.json`, 'utf8'));
      } catch (error) {
        return AsrTranscriptSchema.parse({
          ok: false, engine, modelPath: options.modelPath, modelSha256: model.sha256, text: '',
          error: `whisper 输出不可解析：${error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200)}`,
        });
      }
      return AsrTranscriptSchema.parse({
        ok: true,
        engine,
        modelPath: options.modelPath,
        modelSha256: model.sha256,
        ...(parsed.language === undefined ? {} : { language: parsed.language }),
        text: parsed.text,
        segments: parsed.segments,
      });
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  };

  return { probe, transcribe };
}

export type AsrHost = ReturnType<typeof createAsrHost>;
