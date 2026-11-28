/**
 * V2-P2-11H 门禁测试：手动导入宿主的编排与**真实 ffmpeg 端到端**。
 *
 * ★ 分栏诚实口径：
 *   - 无 ffmpeg 的机器：本文件整体 skip（describe.skipIf），并在用例名里写明原因；
 *   - 有 ffmpeg 的机器：跑真实的「绿幕源 → 色键抠像 → 归一化 → VP9-Alpha WebM」，
 *     断言产出物的**实测**规格（ffprobe），而不是相信参数拼接。
 *   - 像素级 alpha 真值必须由 Chromium 给出（单测环境没有 Electron），
 *     故此处断言的是「报告如实降级标注」，alpha 真值由 Electron E2E 负责。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildManualImportProvenance,
  boundsFromStats,
  sampleTimes,
  unionBounds,
  ManualMediaHost,
} from './manual-media-host';
import { detectFfmpegTools, probeVideoFile } from './video-pipeline';
import type { MediaManualImportRequest } from '@workbench/shared-protocol';

const tools = detectFfmpegTools();
const HAS_FFMPEG = tools.ffmpeg && tools.ffprobe;

const workDir = join(tmpdir(), 'whale-manual-import-test');

function buildRequest(overrides: Partial<MediaManualImportRequest> = {}): MediaManualImportRequest {
  return {
    characterId: 'gemini-astral',
    actionId: '待机呼吸休闲',
    sourceFilePath: '',
    platform: {
      platformId: 'doubao',
      label: '豆包（示例）',
      modelId: 'doubao-seedance-demo',
      generationParams: '分辨率 1080p / 时长 5s / 种子 12345',
      generatedAt: '2026-11-28T00:00:00.000Z',
    },
    rights: {
      license: '平台默认用户协议（示例）',
      allowCommercial: false,
      allowLivestream: true,
      allowRedistribution: false,
      aiLabelRequired: true,
      termsNote: '示例条款摘要',
    },
    keying: { mode: 'none' },
    expected: { width: 640, height: 360, durationMs: 10_042, fps: 24 },
    ...overrides,
  };
}

describe('手动导入：权利与溯源记录', () => {
  it('免费生成权与商用权分开记录，平台/模型/参数原样落库', () => {
    const request = buildRequest();
    const provenance = buildManualImportProvenance(request, 'sha-123');
    expect(provenance.sourceType).toBe('ai-generated');
    expect(provenance.allowCommercial).toBe(false);
    expect(provenance.allowLivestream).toBe(true);
    expect(provenance.allowRedistribution).toBe(false);
    expect(provenance.modelProvider).toBe('豆包（示例）');
    expect(provenance.modelId).toBe('doubao-seedance-demo');
    expect(provenance.sha256).toBe('sha-123');
    const notes = provenance.reviewNotes.join('\n');
    expect(notes).toContain('doubao-seedance-demo');
    expect(notes).toContain('分辨率 1080p');
    expect(notes).toContain('商用=不允许');
    expect(notes).toContain('平台要求 AI 生成内容标识');
  });
});

describe('手动导入：采样与包围盒工具', () => {
  it('采样时刻落在视频时长内且去重', () => {
    const times = sampleTimes(10_042);
    expect(times.length).toBeGreaterThan(0);
    expect(Math.max(...times)).toBeLessThan(10.042);
    expect(new Set(times.map((t) => t.toFixed(2))).size).toBe(times.length);
  });

  it('包围盒求并集覆盖全部采样点', () => {
    const a = { x: 10, y: 10, width: 20, height: 20 };
    const b = { x: 30, y: 30, width: 20, height: 20 };
    expect(unionBounds(a, b)).toEqual({ x: 10, y: 10, width: 40, height: 40 });
    expect(unionBounds(null, b)).toEqual(b);
    expect(unionBounds(a, null)).toEqual(a);
    expect(unionBounds(null, null)).toBeNull();
  });

  it('抽帧统计转包围盒，全透明帧为 null', () => {
    expect(boundsFromStats({
      width: 4, height: 4, sourceWidth: 4, sourceHeight: 4,
      transparentRatio: 0, opaqueRatio: 1, partialRatio: 0,
      contentTop: 1, contentBottom: 2, contentLeft: 3, contentRight: 4,
      sha256: 'x',
    })).toEqual({ x: 3, y: 1, width: 2, height: 2 });
    expect(boundsFromStats({
      width: 4, height: 4, sourceWidth: 4, sourceHeight: 4,
      transparentRatio: 1, opaqueRatio: 0, partialRatio: 0,
      contentTop: null, contentBottom: null, contentLeft: null, contentRight: null,
      sha256: 'x',
    })).toBeNull();
  });
});

describe.skipIf(!HAS_FFMPEG)('手动导入：真实 ffmpeg 端到端（本机无 ffmpeg，已跳过）', () => {
  let sourcePath = '';
  let mattePath = '';

  beforeAll(() => {
    rmSync(workDir, { recursive: true, force: true });
    mkdirSync(workDir, { recursive: true });
    sourcePath = join(workDir, 'source.mp4');
    mattePath = join(workDir, 'matte.png');
    // 绿幕 + 中央红色方块（代替角色轮廓）
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x00FF00:s=512x512:d=1:r=24',
      '-vf', 'drawbox=x=120:y=120:w=200:h=200:color=red@1:t=fill',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
      sourcePath,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    // 人工抠像图：黑底 + 白色方块（与源同位置）
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=black:s=512x512:d=1:r=24',
      '-vf', 'drawbox=x=120:y=120:w=200:h=200:color=white@1:t=fill',
      '-frames:v', '1',
      mattePath,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
  });

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  // ★ 真实 ffmpeg 端到端要 spawn 子进程并编码 240 帧；满负载并行时单例可超过 vitest 默认 5s
  //   → 这里给显式超时，**不是放宽断言**，断言本身没动。
  it('色键抠像后转码出 640×360 / vp9 / yuva420p 的 WebM', { timeout: 60_000 }, async () => {
    const host = new ManualMediaHost();
    const outDir = join(workDir, 'out-chroma');
    const result = await host.importVideo({
      request: buildRequest({
        sourceFilePath: sourcePath,
        keying: { mode: 'chroma', keyColor: '0x00FF00', similarity: 0.3, blend: 0.1 },
      }),
      outputDir: outDir,
    });
    expect(existsSync(result.outputPath)).toBe(true);
    expect(result.report.keying).toBe('chroma');
    const probe = probeVideoFile(result.outputPath);
    expect(probe.codec).toBe('vp9');
    // ★ ffprobe 读不到 VP9 的 alpha 轨，pix_fmt 仍是 yuv420p；alpha 真值靠 ALPHA_MODE 标签 + 抽帧实测
    expect(probe.pixFmt).toBe('yuv420p');
    expect(probe.width).toBe(640);
    expect(probe.height).toBe(360);
    expect(probe.fps).toBe(24);
    expect(probe.hasAlphaTrack).toBe(true);
    expect(result.outputSha256).toHaveLength(64);
    // 源只有 1 秒 → 产出物按源时长截断（如实告警，不冻帧填充）
    expect(probe.durationMs).toBeLessThan(2_000);
    expect(result.report.warnings.some((w) => w.includes('短于期望规格'))).toBe(true);
  });

  it('没有 Chromium 时如实标注 alpha 证据等级，不假装已验证', { timeout: 60_000 }, async () => {
    const host = new ManualMediaHost();
    const outDir = join(workDir, 'out-nocr');
    const result = await host.importVideo({
      request: buildRequest({
        sourceFilePath: sourcePath,
        keying: { mode: 'chroma', keyColor: '0x00FF00' },
      }),
      outputDir: outDir,
    });
    expect(result.report.alphaSource).toBe('intermediate-frame');
    expect(result.report.warnings.some((w) => w.includes('Chromium'))).toBe(true);
    // 产出物像素级 alpha 未实测 → 报告里的透明占比不可信，必须带告警
    expect(result.report.output.warnings.some((w) => w.includes('alpha 比例不可信'))).toBe(true);
  });


  it('抽帧器失败时诚实降级（不整单失败），失败原因写进告警', { timeout: 60_000 }, async () => {
    const host = new ManualMediaHost({
      measurer: {
        measure: async (): Promise<never> => {
          throw new Error('Chromium 窗口创建失败');
        },
      },
    });
    const outDir = join(workDir, 'out-measurer-fail');
    const result = await host.importVideo({
      request: buildRequest({
        sourceFilePath: sourcePath,
        keying: { mode: 'chroma', keyColor: '0x00FF00' },
      }),
      outputDir: outDir,
    });
    // 产出物照样落地（处理段不因为抽帧器故障而全盘失败）
    expect(existsSync(result.outputPath)).toBe(true);
    // 但 alpha 证据等级必须**降级**，不许继续标 chromium-frame
    expect(result.report.alphaSource).not.toBe('chromium-frame');
    expect(result.report.warnings.some((w) => w.includes('产出物像素级 alpha 实测失败'))).toBe(true);
  });
  it('人工抠像（静态遮罩）也能产出带 alpha 的 WebM', { timeout: 60_000 }, async () => {
    const host = new ManualMediaHost();
    const outDir = join(workDir, 'out-matte');
    const result = await host.importVideo({
      request: buildRequest({
        sourceFilePath: sourcePath,
        keying: { mode: 'manual-matte', matteFilePath: mattePath },
      }),
      outputDir: outDir,
    });
    expect(result.report.keying).toBe('manual-matte');
    const probe = probeVideoFile(result.outputPath);
    expect(probe.codec).toBe('vp9');
    expect(probe.width).toBe(640);
    expect(probe.height).toBe(360);
    expect(probe.hasAlphaTrack).toBe(true);
  });

  it('源文件不存在时直接报错，不产出空报告', async () => {
    const host = new ManualMediaHost();
    await expect(host.importVideo({
      request: buildRequest({ sourceFilePath: join(workDir, 'nope.mp4') }),
      outputDir: join(workDir, 'out-missing'),
    })).rejects.toThrow(/源视频不存在/);
  });
});
