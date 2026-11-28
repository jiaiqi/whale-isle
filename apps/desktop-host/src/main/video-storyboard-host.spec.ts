/**
 * ECO-21 门禁：视频分镜最小工具面。
 *
 * 用注入的 exec 模拟 ffprobe/ffmpeg（不依赖本机 ffmpeg 才能跑单测），
 * 覆盖：元数据解析（含 fps 分数/缺失/坏 JSON/无视频流）、抽帧时间点与哈希、
 * 逐帧描述的成功与失败（模型不可用必须整单 ok:false，不写假描述）。
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createVideoStoryboardHost } from './video-storyboard-host';

let root: string;
let frameSeq = 0;

const FFPROBE_OK = JSON.stringify({
  format: { duration: '3.000000' },
  streams: [
    { codec_type: 'video', codec_name: 'h264', width: 1280, height: 720, avg_frame_rate: '30000/1001' },
    { codec_type: 'audio', codec_name: 'aac' },
  ],
});

function fakeExec(overrides?: { probeJson?: string; ffmpeg?: (args: string[]) => void; probeThrows?: boolean }) {
  return async (file: string, args: string[]): Promise<{ stdout: string }> => {
    if (file === 'ffprobe') {
      if (overrides?.probeThrows === true) throw new Error('ffprobe not found');
      return { stdout: overrides?.probeJson ?? FFPROBE_OK };
    }
    if (file === 'ffmpeg') {
      overrides?.ffmpeg?.(args);
      const out = args[args.length - 1]!;
      writeFileSync(out, Buffer.from(`frame-${frameSeq++}`));
      return { stdout: '' };
    }
    throw new Error(`unexpected binary: ${file}`);
  };
}

const describer = async ({ prompt }: { imageBase64: string; mime: 'image/png'; prompt: string }) => {
  expect(prompt.length).toBeGreaterThan(10);
  return { text: '白底红色圆形自测图', modelId: 'typesafe/jev-router' };
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'eco21-'));
  frameSeq = 0;
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('ECO-21 视频分镜最小工具面', () => {
  it('probe：解析真实 ffprobe 字段（分数 fps/duration/音频流）', async () => {
    const host = createVideoStoryboardHost({ outputRoot: join(root, 'out'), describeFrame: describer, exec: fakeExec() });
    const probe = await host.probeVideo('/tmp/x.mp4');
    expect(probe).toMatchObject({
      ok: true, durationMs: 3000, width: 1280, height: 720, fps: 29.97, videoCodec: 'h264', hasAudio: true,
    });
  });

  it('probe：无视频流 / 坏 JSON / ffprobe 缺失 → ok:false 带错误，不编造字段', async () => {
    const noVideo = createVideoStoryboardHost({
      outputRoot: join(root, 'out'), describeFrame: describer,
      exec: fakeExec({ probeJson: JSON.stringify({ format: { duration: '1' }, streams: [{ codec_type: 'audio' }] }) }),
    });
    expect((await noVideo.probeVideo('/tmp/a.mp4')).ok).toBe(false);

    const badJson = createVideoStoryboardHost({
      outputRoot: join(root, 'out'), describeFrame: describer, exec: fakeExec({ probeJson: 'not-json' }),
    });
    expect((await badJson.probeVideo('/tmp/a.mp4')).ok).toBe(false);

    const missing = createVideoStoryboardHost({
      outputRoot: join(root, 'out'), describeFrame: describer, exec: fakeExec({ probeThrows: true }),
    });
    const p = await missing.probeVideo('/tmp/a.mp4');
    expect(p.ok).toBe(false);
    expect(p.error).toContain('ffprobe not found');
  });

  it('probe：fps 非法分数与缺失 → 0（不猜）', async () => {
    const host = createVideoStoryboardHost({
      outputRoot: join(root, 'out'), describeFrame: describer,
      exec: fakeExec({ probeJson: JSON.stringify({ format: { duration: '2' }, streams: [{ codec_type: 'video', avg_frame_rate: '0/0' }] }) }),
    });
    const probe = await host.probeVideo('/tmp/x.mp4');
    expect(probe.ok).toBe(true);
    expect(probe.fps).toBe(0);
    const noRate = createVideoStoryboardHost({
      outputRoot: join(root, 'out'), describeFrame: describer,
      exec: fakeExec({ probeJson: JSON.stringify({ format: { duration: '2' }, streams: [{ codec_type: 'video' }] }) }),
    });
    expect((await noRate.probeVideo('/tmp/x.mp4')).fps).toBe(0);
  });

  it('storyboard：等间隔抽帧 + 逐帧描述 + 真实 modelId（3 帧）', async () => {
    const host = createVideoStoryboardHost({ outputRoot: join(root, 'out'), describeFrame: describer, exec: fakeExec() });
    const result = await host.runStoryboard({ filePath: '/tmp/clip.mp4', maxShots: 3 });
    expect(result.ok).toBe(true);
    expect(result.stage).toBe('done');
    expect(result.frames.map((f) => f.atMs)).toEqual([750, 1500, 2250]);
    expect(result.frames.every((f) => f.bytes > 0 && /^[0-9a-f]{64}$/.test(f.sha256))).toBe(true);
    expect(result.shots).toHaveLength(3);
    expect(result.shots[0]).toMatchObject({ description: '白底红色圆形自测图', modelId: 'typesafe/jev-router' });
    expect(result.modelIds).toEqual(['typesafe/jev-router']);
    // 真的把帧落盘了（不是只回路径）
    expect(readFileSync(result.frames[0]!.path).length).toBeGreaterThan(0);
  });

  it('storyboard：时长为 0 时从 0ms 抽帧（不除零、不猜）', async () => {
    const host = createVideoStoryboardHost({
      outputRoot: join(root, 'out'), describeFrame: describer,
      exec: fakeExec({ probeJson: JSON.stringify({ streams: [{ codec_type: 'video', width: 10, height: 10 }] }) }),
    });
    const result = await host.runStoryboard({ filePath: '/tmp/zero.mp4', maxShots: 2 });
    expect(result.ok).toBe(true);
    expect(result.frames.map((f) => f.atMs)).toEqual([0, 0]);
  });

  it('storyboard：模型失败/空描述 → 整单 ok:false（stage=describe），不写假描述', async () => {
    const failing = createVideoStoryboardHost({
      outputRoot: join(root, 'out'), describeFrame: async () => { throw new Error('视觉槽未就绪'); }, exec: fakeExec(),
    });
    const failed = await failing.runStoryboard({ filePath: '/tmp/clip.mp4', maxShots: 2 });
    expect(failed.ok).toBe(false);
    expect(failed.stage).toBe('describe');
    expect(failed.error).toContain('视觉槽未就绪');
    expect(failed.frames).toHaveLength(2);
    expect(failed.shots).toEqual([]);

    const empty = createVideoStoryboardHost({
      outputRoot: join(root, 'out2'), describeFrame: async () => ({ text: '   ', modelId: 'm' }), exec: fakeExec(),
    });
    const emptyResult = await empty.runStoryboard({ filePath: '/tmp/clip.mp4', maxShots: 1 });
    expect(emptyResult.ok).toBe(false);
    expect(emptyResult.error).toContain('空描述');
  });

  it('storyboard：抽帧失败 → ok:false（stage=extract），保留 probe', async () => {
    const host = createVideoStoryboardHost({
      outputRoot: join(root, 'out'), describeFrame: describer,
      exec: fakeExec({ ffmpeg: () => { throw new Error('ffmpeg boom'); } }),
    });
    const result = await host.runStoryboard({ filePath: '/tmp/clip.mp4', maxShots: 2 });
    expect(result.ok).toBe(false);
    expect(result.stage).toBe('extract');
    expect(result.probe?.ok).toBe(true);
    expect(result.error).toContain('ffmpeg boom');
  });
});
