/**
 * ECO-22 门禁：本地 ASR 最小工具面（whisper.cpp）。
 * 用注入 exec 模拟 ffmpeg/whisper（不依赖本机模型也能跑单测），覆盖：
 * 正常转写（segments/文本/语言/模型哈希）、缺权重、转码失败、推理失败、坏 JSON、空转写、
 * 以及“输入不存在”等失败都必须 ok:false，不返回假转写。
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAsrHost, parseWhisperJson } from './asr-host';

let root: string;
let audio: string;
let model: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'eco22-'));
  audio = join(root, 'voice.wav');
  model = join(root, 'ggml-base.bin');
  writeFileSync(audio, 'RIFFfake');
  writeFileSync(model, 'model-bytes');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const WHISPER_JSON = JSON.stringify({
  params: { language: 'zh' },
  transcription: [
    { offsets: { from: 0, to: 1200 }, text: ' 白色背景中央有一个红色圆形。' },
    { offsets: { from: 1200, to: 2400 }, text: '画面静止不动。' },
  ],
});

function hostWith(handler: (file: string, args: string[]) => { stdout: string } | Promise<{ stdout: string }>) {
  return createAsrHost({
    modelPath: model,
    tempRoot: root,
    exec: async (file, args) => handler(file, args),
  });
}

describe('ECO-22 ASR 最小工具面', () => {
  it('parseWhisperJson：offsets 转 segments、空文本过滤、text 合并、语言透出', () => {
    const parsed = parseWhisperJson(JSON.stringify({
      params: { language: 'zh' },
      transcription: [
        { offsets: { from: 0, to: 10 }, text: ' 你好 ' },
        { offsets: { from: 10, to: 20 }, text: '   ' },
        { offsets: { from: 20, to: 30 }, text: '世界' },
      ],
    }));
    expect(parsed.language).toBe('zh');
    expect(parsed.segments).toEqual([
      { startMs: 0, endMs: 10, text: '你好' },
      { startMs: 20, endMs: 30, text: '世界' },
    ]);
    expect(parsed.text).toBe('你好 世界');
  });

  it('transcribe：真实结构（segments + 模型哈希 + 语言）', async () => {
    const host = hostWith((file, args) => {
      if (file === 'whisper-cli') {
        const base = args[args.indexOf('-of') + 1]!;
        writeFileSync(`${base}.json`, WHISPER_JSON);
        return { stdout: '' };
      }
      return { stdout: '' };
    });
    const result = await host.transcribe({ filePath: audio, language: 'auto' });
    expect(result.ok).toBe(true);
    expect(result.engine).toBe('whisper.cpp');
    expect(result.language).toBe('zh');
    expect(result.text).toContain('红色圆形');
    expect(result.segments).toHaveLength(2);
    expect(result.modelSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('probe：权重 + 可执行都在 → ok；缺权重/可执行不可用 → ok:false 带原因', async () => {
    const okHost = hostWith(() => ({ stdout: '' }));
    expect((await okHost.probe()).ok).toBe(true);

    const noModel = createAsrHost({ modelPath: join(root, 'missing.bin'), tempRoot: root, exec: async () => ({ stdout: '' }) });
    const noModelProbe = await noModel.probe();
    expect(noModelProbe.ok).toBe(false);
    expect(noModelProbe.error).toContain('模型不存在');

    const badBinary = createAsrHost({
      modelPath: model, tempRoot: root,
      exec: async () => { throw new Error('spawn whisper-cli ENOENT'); },
    });
    const badProbe = await badBinary.probe();
    expect(badProbe.ok).toBe(false);
    expect(badProbe.error).toContain('whisper 可执行不可用');
  });

  it('transcribe：输入不存在/转码失败/推理失败/坏 JSON → ok:false（不造假）', async () => {
    const host = hostWith((file, args) => {
      if (file === 'ffmpeg') throw new Error('ffmpeg boom');
      if (file === 'whisper-cli') {
        const base = args[args.indexOf('-of') + 1]!;
        writeFileSync(`${base}.json`, 'not-json');
        return { stdout: '' };
      }
      return { stdout: '' };
    });
    const missing = await host.transcribe({ filePath: join(root, 'nope.wav') });
    expect(missing.ok).toBe(false);
    expect(missing.error).toContain('音频不存在');

    // 非 wav 才转码：用 .mp3 触发 ffmpeg 失败
    const mp3 = join(root, 'voice.mp3');
    writeFileSync(mp3, 'fake-mp3');
    const transcodeFail = await host.transcribe({ filePath: mp3 });
    expect(transcodeFail.ok).toBe(false);
    expect(transcodeFail.error).toContain('音频转码失败');

    const badJson = await host.transcribe({ filePath: audio });
    expect(badJson.ok).toBe(false);
    expect(badJson.error).toContain('输出不可解析');

    const inferFail = hostWith((file) => {
      if (file === 'whisper-cli') throw new Error('inference crash');
      return { stdout: '' };
    });
    const failed = await inferFail.transcribe({ filePath: audio });
    expect(failed.ok).toBe(false);
    expect(failed.error).toContain('whisper 推理失败');
  });

  it('transcribe：空转写（静音）返回 ok:true + 空文本（真实结果，不编造句子）', async () => {
    const host = hostWith((file, args) => {
      if (file === 'whisper-cli') {
        const base = args[args.indexOf('-of') + 1]!;
        writeFileSync(`${base}.json`, JSON.stringify({ params: { language: 'en' }, transcription: [] }));
        return { stdout: '' };
      }
      return { stdout: '' };
    });
    const result = await host.transcribe({ filePath: audio, language: 'auto' });
    expect(result.ok).toBe(true);
    expect(result.text).toBe('');
    expect(result.segments).toEqual([]);
  });
});
