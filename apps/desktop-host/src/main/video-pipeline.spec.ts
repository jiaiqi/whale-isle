/**
 * V2-P2-11H 门禁测试：视频导入管线的**纯函数**部分。
 *
 * 覆盖不变量（每条都是本轮实测踩出来的坑）：
 *   - ffprobe 解析：ALPHA_MODE 标签只代表「带轨标记」，不代表像素透明；
 *   - 抠像计划：manual-matte 必须给 matte 源，chroma 默认色键参数；
 *   - 归一化几何：内容高 90%、底边 0.97、水平居中、超界裁剪 + 补透明边；
 *   - 转码参数：VP9 / yuva420p / 24fps / 10.042s 逐项对齐存量资产；
 *   - alpha 像素统计：透明/不透明/半透明占比与包围盒；
 *   - 降采样包围盒换算回源像素坐标。
 */
import { describe, expect, it } from 'vitest';
import {
  ALPHA_OPAQUE_THRESHOLD,
  ALPHA_TRANSPARENT_THRESHOLD,
  STAGE,
  analyzeRawAlpha,
  buildTranscodeArgs,
  buildWebmInspection,
  isSeamlessLoop,
  parseBlackDetect,
  parseFfprobeJson,
  parseRationalRate,
  planKeying,
  planNormalizeFilters,
  planVideoNormalize,
  rescaleFrameStatsToSource,
  type VideoFrameStats,
} from './video-pipeline';

describe('parseRationalRate / parseFfprobeJson', () => {
  it('解析分数帧率并拒绝非法输入', () => {
    expect(parseRationalRate('24/1')).toBe(24);
    expect(parseRationalRate('30000/1001')).toBeCloseTo(29.97, 2);
    expect(parseRationalRate('25')).toBe(25);
    expect(parseRationalRate(undefined)).toBe(0);
    expect(parseRationalRate('')).toBe(0);
    expect(parseRationalRate('0/0')).toBe(0);
    expect(parseRationalRate('abc/def')).toBe(0);
  });

  it('探测结果带 ALPHA_MODE 标签时只标记 hasAlphaTrack，不宣称像素透明', () => {
    const probe = parseFfprobeJson({
      streams: [{
        codec_type: 'video',
        codec_name: 'vp9',
        pix_fmt: 'yuva420p',
        width: 640,
        height: 360,
        duration: '10.042000',
        r_frame_rate: '24/1',
        tags: { ALPHA_MODE: '1' },
      }],
      format: { format_name: 'matroska,webm', duration: '10.042000' },
    }, { sizeBytes: 1234, sha256: 'abc' });
    expect(probe.hasAlphaTrack).toBe(true);
    expect(probe.codec).toBe('vp9');
    expect(probe.pixFmt).toBe('yuva420p');
    expect(probe.width).toBe(640);
    expect(probe.height).toBe(360);
    expect(probe.fps).toBe(24);
    expect(probe.durationMs).toBe(10_042);
    expect(probe.sizeBytes).toBe(1234);
    expect(probe.errors).toEqual([]);
  });

  it('缺视频流时报错而不是假装成功', () => {
    const probe = parseFfprobeJson({ streams: [{ codec_type: 'audio' }] }, { sizeBytes: 0, sha256: 'x' });
    expect(probe.errors.length).toBeGreaterThan(0);
    expect(probe.codec).toBe('unknown');
  });

  it('帧率与目标不一致时给出告警', () => {
    const probe = parseFfprobeJson({
      streams: [{
        codec_type: 'video',
        codec_name: 'h264',
        pix_fmt: 'yuv420p',
        width: 1280,
        height: 720,
        duration: '5',
        r_frame_rate: '30/1',
      }],
      format: { format_name: 'mov,mp4', duration: '5' },
    }, { sizeBytes: 1, sha256: 'x' });
    expect(probe.fps).toBe(30);
    expect(probe.warnings.some((w) => w.includes('30.000'))).toBe(true);
  });
});

describe('planKeying', () => {
  it('none 模式不做任何抠像', () => {
    const plan = planKeying({ mode: 'none' });
    expect(plan.filters).toEqual([]);
    expect(plan.producesAlpha).toBe(false);
    expect(plan.extraInputs).toEqual([]);
  });

  it('chroma 模式生成色键滤镜并带默认容差', () => {
    const plan = planKeying({ mode: 'chroma', keyColor: '0x00FF00' });
    expect(plan.filters).toEqual(['colorkey=0x00FF00:0.3:0.1']);
    expect(plan.producesAlpha).toBe(true);
  });

  it('chroma 未指定颜色时回落到默认绿幕', () => {
    expect(planKeying({ mode: 'chroma' }).filters[0]).toBe('colorkey=0x00FF00:0.3:0.1');
  });

  it('manual-matte 必须提供人工抠像源，否则直接报错', () => {
    expect(() => planKeying({ mode: 'manual-matte' })).toThrow(/matteFilePath/);
    const plan = planKeying({ mode: 'manual-matte', matteFilePath: '/tmp/matte.mp4' });
    expect(plan.extraInputs).toEqual(['/tmp/matte.mp4']);
    expect(plan.filterComplex).toContain('alphamerge');
    expect(plan.producesAlpha).toBe(true);
  });
});

describe('planVideoNormalize / planNormalizeFilters', () => {
  it('内容高度固定为舞台高的 90%，底边落在 0.97，水平居中', () => {
    const plan = planVideoNormalize({ x: 120, y: 120, width: 200, height: 200 }, 512, 512);
    expect(plan.contentHeight).toBe(324);
    expect(plan.scale).toBeCloseTo(324 / 200, 6);
    // 缩放后内容中心落在舞台水平中点
    const centerInStage = (120 + 100) * plan.scale + plan.offsetX;
    expect(centerInStage).toBeCloseTo(STAGE.width / 2, 0);
    // 底边落在脚底线
    const bottomInStage = (120 + 200) * plan.scale + plan.offsetY;
    expect(bottomInStage).toBeCloseTo(STAGE.height * 0.97, 0);
  });

  it('内容超出舞台时裁掉出界部分并补透明边', () => {
    const plan = planVideoNormalize({ x: 0, y: 0, width: 512, height: 512 }, 512, 512);
    expect(plan.cropWidth).toBeLessThanOrEqual(STAGE.width);
    expect(plan.cropHeight).toBeLessThanOrEqual(STAGE.height);
    expect(plan.padX).toBeGreaterThanOrEqual(0);
    expect(plan.padY).toBeGreaterThanOrEqual(0);
    expect(plan.padX + plan.cropWidth).toBeLessThanOrEqual(STAGE.width);
    expect(plan.padY + plan.cropHeight).toBeLessThanOrEqual(STAGE.height);
  });

  it('内容小于舞台时左右补透明边且内容不被裁', () => {
    const plan = planVideoNormalize({ x: 0, y: 0, width: 100, height: 100 }, 200, 200);
    // 裁切块 + 左侧补边 恰好铺满舞台宽度
    expect(plan.padX + plan.cropWidth).toBe(STAGE.width);
    expect(plan.padY + plan.cropHeight).toBe(STAGE.height);
    expect(plan.padX).toBeGreaterThan(0);
    expect(plan.padY).toBeGreaterThan(0);
  });

  it('包围盒为空或源尺寸非法时抛错', () => {
    expect(() => planVideoNormalize({ x: 0, y: 0, width: 0, height: 10 }, 100, 100)).toThrow(/包围盒/);
    expect(() => planVideoNormalize({ x: 0, y: 0, width: 10, height: 10 }, 0, 100)).toThrow(/源视频尺寸/);
  });

  it('滤镜链固定为 缩放 → 裁剪 → 透明补边 → yuva420p', () => {
    const plan = planVideoNormalize({ x: 10, y: 10, width: 100, height: 100 }, 200, 200);
    const filters = planNormalizeFilters(plan);
    expect(filters[0]).toBe(`scale=${plan.scaledFrameWidth}:${plan.scaledFrameHeight}`);
    expect(filters[1]).toBe(`crop=${plan.cropWidth}:${plan.cropHeight}:${plan.cropX}:${plan.cropY}`);
    expect(filters[2]).toBe(`pad=${STAGE.width}:${STAGE.height}:${plan.padX}:${plan.padY}:color=0x00000000`);
    expect(filters[3]).toBe('format=yuva420p');
  });
});

describe('buildTranscodeArgs', () => {
  const normalize = planVideoNormalize({ x: 0, y: 0, width: 100, height: 100 }, 200, 200);

  it('目标编码逐位对齐存量资产：VP9 / yuva420p / 24fps / 10.042s / 无音轨', () => {
    const args = buildTranscodeArgs({
      inputPath: '/tmp/in.mp4',
      outputPath: '/tmp/out.webm',
      keying: planKeying({ mode: 'none' }),
      normalize,
    });
    expect(args).toContain('libvpx-vp9');
    expect(args).toContain('yuva420p');
    expect(args).toContain('24');
    expect(args).toContain('10.042');
    expect(args).toContain('-an');
    expect(args[args.length - 1]).toBe('/tmp/out.webm');
    // 固定码率（CRF）而非目标码率
    expect(args).toContain('-b:v');
  });

  it('色键滤镜与归一化滤镜串在同一条 -vf 上', () => {
    const args = buildTranscodeArgs({
      inputPath: '/tmp/in.mp4',
      outputPath: '/tmp/out.webm',
      keying: planKeying({ mode: 'chroma', keyColor: '0x00FF00' }),
      normalize,
    });
    const vf = args[args.indexOf('-vf') + 1] ?? '';
    expect(vf.startsWith('colorkey=0x00FF00')).toBe(true);
    expect(vf).toContain('pad=640:360');
  });

  it('人工抠像走 filter_complex 并映射输出流', () => {
    const args = buildTranscodeArgs({
      inputPath: '/tmp/in.mp4',
      outputPath: '/tmp/out.webm',
      keying: planKeying({ mode: 'manual-matte', matteFilePath: '/tmp/matte.mp4' }),
      normalize,
    });
    expect(args).toContain('-filter_complex');
    expect(args).toContain('[out]');
    expect(args).not.toContain('-vf');
    expect(args).toContain('/tmp/matte.mp4');
  });
});

describe('parseBlackDetect', () => {
  it('累计黑帧时长并按总时长归一', () => {
    expect(parseBlackDetect('[blackdetect] black_start:0 black_end:1.5 black_duration:1.5', 10_000)).toBeCloseTo(0.15, 5);
    expect(parseBlackDetect('', 10_000)).toBe(0);
    expect(parseBlackDetect('x', 0)).toBe(0);
    expect(parseBlackDetect('black_duration:20', 10_000)).toBe(1);
  });
});

describe('analyzeRawAlpha / isSeamlessLoop / rescaleFrameStatsToSource', () => {
  const build = (): Uint8Array => {
    const width = 4;
    const height = 4;
    const raw = new Uint8Array(width * height * 4);
    for (let i = 0; i < raw.length; i += 4) {
      raw[i] = 10;
      raw[i + 1] = 20;
      raw[i + 2] = 30;
      raw[i + 3] = 0; // 全透明
    }
    // 左上角 2×2 不透明
    for (let y = 0; y < 2; y += 1) {
      for (let x = 0; x < 2; x += 1) {
        raw[((y * width + x) * 4) + 3] = 255;
      }
    }
    // 右下角一个半透明像素
    raw[((3 * width + 3) * 4) + 3] = 128;
    return raw;
  };

  it('统计透明/不透明/半透明占比与内容包围盒', () => {
    const stats = analyzeRawAlpha(build(), 4, 4);
    expect(stats.width).toBe(4);
    expect(stats.height).toBe(4);
    expect(stats.sourceWidth).toBe(4);
    expect(stats.sourceHeight).toBe(4);
    expect(stats.opaqueRatio).toBeCloseTo(4 / 16, 5);
    expect(stats.partialRatio).toBeCloseTo(1 / 16, 5);
    expect(stats.transparentRatio).toBeCloseTo(11 / 16, 5);
    expect(stats.contentLeft).toBe(0);
    expect(stats.contentTop).toBe(0);
    expect(stats.contentRight).toBe(3);
    expect(stats.contentBottom).toBe(3);
    expect(stats.sha256).toHaveLength(64);
  });

  it('字节不足时返回空统计而不是崩', () => {
    const stats = analyzeRawAlpha(new Uint8Array(3), 4, 4);
    expect(stats.transparentRatio).toBe(0);
    expect(stats.contentTop).toBeNull();
  });

  it('全透明帧没有内容包围盒', () => {
    const raw = new Uint8Array(4 * 4 * 4);
    const stats = analyzeRawAlpha(raw, 4, 4);
    expect(stats.contentTop).toBeNull();
    expect(stats.contentBottom).toBeNull();
  });

  it('首尾帧 sha256 相同才算无缝循环', () => {
    const a = analyzeRawAlpha(build(), 4, 4);
    const b = analyzeRawAlpha(build(), 4, 4);
    expect(isSeamlessLoop(a, b)).toBe(true);
    const other = analyzeRawAlpha(new Uint8Array(4 * 4 * 4).fill(7), 4, 4);
    expect(isSeamlessLoop(a, other)).toBe(false);
    expect(isSeamlessLoop(a, { ...b, width: 8 })).toBe(false);
  });

  it('降采样抽帧的包围盒换算回源像素坐标', () => {
    const stats = analyzeRawAlpha(build(), 4, 4);
    const scaled = rescaleFrameStatsToSource(stats, 8, 8);
    expect(scaled.sourceWidth).toBe(8);
    expect(scaled.sourceHeight).toBe(8);
    expect(scaled.contentRight).toBe(6);
    expect(scaled.contentBottom).toBe(6);
    expect(scaled.width).toBe(4);
    // 同尺寸时原样返回
    const same = rescaleFrameStatsToSource(stats, 4, 4);
    expect(same.contentRight).toBe(3);
  });
});

describe('buildWebmInspection', () => {
  const probe = parseFfprobeJson({
    streams: [{
      codec_type: 'video',
      codec_name: 'vp9',
      pix_fmt: 'yuva420p',
      width: 640,
      height: 360,
      duration: '10.042',
      r_frame_rate: '24/1',
      tags: { ALPHA_MODE: '1' },
    }],
    format: { format_name: 'matroska,webm' },
  }, { sizeBytes: 10, sha256: 'x' });

  const frame = (alpha: number): VideoFrameStats => ({
    width: 640,
    height: 360,
    sourceWidth: 640,
    sourceHeight: 360,
    transparentRatio: 0.8,
    opaqueRatio: 0.2,
    partialRatio: 0,
    contentTop: 10,
    contentBottom: 300,
    contentLeft: 100,
    contentRight: 500,
    sha256: alpha === 0 ? 'a' : 'b',
  });

  it('规格齐全时判定有效，循环段首尾一致才算无缝', () => {
    const inspection = buildWebmInspection({
      probe,
      firstFrame: frame(0),
      lastFrame: frame(0),
      blackFrameRatio: 0,
      loopExpected: true,
    });
    expect(inspection.valid).toBe(true);
    expect(inspection.hasAlpha).toBe(true);
    expect(inspection.loopSeamless).toBe(true);
    expect(inspection.alphaTransparentRatio).toBeCloseTo(0.8, 5);
  });

  it('首尾帧不一致时给出告警', () => {
    const inspection = buildWebmInspection({
      probe,
      firstFrame: frame(0),
      lastFrame: frame(1),
      blackFrameRatio: 0,
      loopExpected: true,
    });
    expect(inspection.loopSeamless).toBe(false);
    expect(inspection.warnings.some((w) => w.includes('首尾帧像素不一致'))).toBe(true);
  });

  it('没有抽帧证据时 alpha 比例不可信并告警', () => {
    const inspection = buildWebmInspection({
      probe,
      firstFrame: null,
      lastFrame: null,
      blackFrameRatio: 0,
      loopExpected: false,
    });
    expect(inspection.alphaOpaqueRatio).toBe(1);
    expect(inspection.alphaTransparentRatio).toBe(0);
    expect(inspection.hasAlpha).toBe(false);
    expect(inspection.warnings.some((w) => w.includes('alpha 比例不可信'))).toBe(true);
  });

  it('规格偏离目标时逐项告警', () => {
    const bad = parseFfprobeJson({
      streams: [{
        codec_type: 'video',
        codec_name: 'h264',
        pix_fmt: 'yuv444p',
        width: 1280,
        height: 720,
        duration: '5',
        r_frame_rate: '30/1',
      }],
      format: { format_name: 'mov,mp4' },
    }, { sizeBytes: 1, sha256: 'x' });
    const inspection = buildWebmInspection({
      probe: bad,
      firstFrame: frame(0),
      lastFrame: frame(0),
      blackFrameRatio: 0,
      loopExpected: false,
    });
    expect(inspection.warnings.some((w) => w.includes('产出尺寸'))).toBe(true);
    expect(inspection.warnings.some((w) => w.includes('产出编码'))).toBe(true);
    expect(inspection.warnings.some((w) => w.includes('产出像素格式'))).toBe(true);
    expect(inspection.warnings.some((w) => w.includes('ALPHA_MODE'))).toBe(true);
  });

  it('ffprobe 对 VP9-Alpha WebM 报 yuv420p，不因此误报像素格式', () => {
    // 真值陷阱：ffprobe 读不到 VP9 的 alpha 轨，pix_fmt 永远是 yuv420p
    const inspection = buildWebmInspection({
      probe,
      firstFrame: frame(0),
      lastFrame: frame(0),
      blackFrameRatio: 0,
      loopExpected: false,
    });
    expect(inspection.warnings.some((w) => w.includes('产出像素格式'))).toBe(false);
  });

  it('首尾帧证据可与 alpha 证据异源', () => {
    const inspection = buildWebmInspection({
      probe,
      firstFrame: null,
      lastFrame: null,
      blackFrameRatio: 0,
      loopExpected: true,
      loopFirst: frame(0),
      loopLast: frame(0),
    });
    expect(inspection.loopSeamless).toBe(true);
    expect(inspection.alphaOpaqueRatio).toBe(1);
  });

  it('alpha 阈值常量与运行时约定一致', () => {
    expect(ALPHA_TRANSPARENT_THRESHOLD).toBe(16);
    expect(ALPHA_OPAQUE_THRESHOLD).toBe(240);
  });
});
