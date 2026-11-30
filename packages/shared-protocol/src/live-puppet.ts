/**
 * Whale Isle V2 — LivePuppet：单图分层程序动画契约（V2-P2-12A 第一刀最小原型）。
 *
 * 目标：不依赖 AI 视频生成、不批量制作 114 个预制视频，用「一张已批准的原创定妆图 +
 * 程序动画（呼吸 / 眨眼 / 指针视差 / 一次性 Q 弹 / 睡眠常闭眼）」验证生图-only
 * 桌宠路线的可行性（研究提案 §三 首批行为的子集）。
 *
 * 与既有体系的关系：
 *   - 数据形状沿用 pose-skin 的「一个动作 = 一个 1 帧 clip」（clip.webmPath 指向同一张
 *     静态图），既有动作语义层 / 预览通道 / ended 订阅零改动即可消费；
 *   - 几何（头 / 眼区域）是**单次目测标定**（calibrationNote 如实标注），第二刀由
 *     分层 rig 数据取代——本契约的 layers/blinkZones 字段形状即为 rig 数据的上游容器；
 *   - 禁镜像：异色瞳角色必须在 manifest 顶层 mirrorAllowed=false（V2-P2-11B 角色级
 *     一票否决），本契约不提供绕过镜像闸门的任何字段。
 *
 * 许可口径：小星（双子星灵 Astral Gemini）为 Owner 委托生成的原创角色设计
 * （V2-P2-10 定妆锚点 rev3）；本原型使用的图是其**派生处理产物**（边缘泛洪去底，
 * 处理步骤见工单证据），权利三开关维持默认关闭，研究用途。
 */
import { z } from 'zod';

/** 源图像内矩形区域（像素，左上原点，观察者视角） */
export const LivePuppetRegionSchema = z.object({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
});
export type LivePuppetRegion = z.infer<typeof LivePuppetRegionSchema>;

/**
 * 分层：以背景图裁切方式显示源图的一个区域。
 * 层按数组顺序叠放（后创建者在 DOM 顺序上更靠上）；parallax 层（头部）叠在
 * 基底层之上；blinkZones 挂在**第一个 parallax 层**内随其视差联动。
 */
export const LivePuppetLayerSchema = z.object({
  id: z.string().min(1),
  region: LivePuppetRegionSchema,
  /** 是否跟随指针做视差（头部层 true；基底层必须 false） */
  parallax: z.boolean().default(false),
  /** 视差幅度上限（px，显示坐标） */
  parallaxMaxPx: z.number().min(0).max(24).default(3),
  /** 轻微倾斜上限（deg，跟随指针 x 分量） */
  tiltMaxDeg: z.number().min(0).max(6).default(1.2),
  /** 层底边羽化高度（px）：与基底层拼接处柔化，避免平移时出现硬缝 */
  featherBottomPx: z.number().min(0).default(24),
  /** 随呼吸上下浮动的幅度（px，显示坐标）：头层随吸气微升，让呼吸不只是整体缩放 */
  breathLiftPx: z.number().min(0).max(6).default(0),
});
export type LivePuppetLayer = z.infer<typeof LivePuppetLayerSchema>;

/** 眨眼区：眼区上方皮肤切片盖住睁眼 + 眼区纵向压缩成睫线，模拟闭眼 */
export const LivePuppetBlinkZoneSchema = z.object({
  region: LivePuppetRegionSchema,
  /**
   * 眼睑皮肤切片（源图内，位于眼睛上方的额头/刘海区域）：眨眼瞬间盖住睁眼，
   * 避免露出底图的原睁眼像素。缺省时渲染器退化为「仅睫线压缩」（会露出睁眼，
   * 观感降级）——正式清单必须提供。
   */
  lidRegion: LivePuppetRegionSchema.optional(),
  /** 闭眼剩余高度比例（0.1 ≈ 眯成一条线） */
  closedScale: z.number().min(0.02).max(0.5).default(0.1),
});
export type LivePuppetBlinkZone = z.infer<typeof LivePuppetBlinkZoneSchema>;

/** 呼吸：整体 scaleY 微缩（渲染器按体积近似守恒换算 scaleX） */
export const LivePuppetBreathSchema = z.object({
  periodMs: z.number().min(800).max(12000).default(4200),
  /** scaleY 峰值幅度（0.008 ≈ ±0.8%） */
  amplitude: z.number().min(0).max(0.05).default(0.008),
});
export type LivePuppetBreath = z.infer<typeof LivePuppetBreathSchema>;

/**
 * 逐状态参数；states 的键 = PetActionState。
 * 缺省策略：某状态未配置时回退 `states.idle`，连 idle 也没配置则用 Schema 默认值。
 */
export const LivePuppetStateSchema = z.object({
  breath: LivePuppetBreathSchema.optional(),
  /** 是否按节奏眨眼（sleep_mute 关闭） */
  blink: z.boolean().default(true),
  /** 两次眨眼的平均间隔（渲染器按 [65%, 135%] 抖动） */
  blinkIntervalMs: z.number().min(600).max(20000).default(4200),
  /** 单次眨眼时长（闭→开） */
  blinkDurationMs: z.number().min(60).max(600).default(150),
  /** 常闭眼（睡眠）：眨眼调度停用，眼区保持 closedScale */
  eyesClosed: z.boolean().default(false),
  /** 切到该状态瞬间的一次性 Q 弹幅度（0 = 不弹；复用 squashAt 阻尼振荡） */
  bounce: z.number().min(0).max(0.8).default(0),
});
export type LivePuppetState = z.infer<typeof LivePuppetStateSchema>;

/** 单图分层程序动画配置（PetAvatarManifest.livePuppet；renderer='pose-live' 时必填） */
export const LivePuppetConfigSchema = z.object({
  /** 源图路径（渲染层相对路径，与各 clip.webmPath 指向同一文件） */
  imagePath: z.string().min(1),
  imageWidth: z.number().int().positive(),
  imageHeight: z.number().int().positive(),
  layers: z.array(LivePuppetLayerSchema).min(1),
  blinkZones: z.array(LivePuppetBlinkZoneSchema).max(4).default([]),
  states: z.record(z.string(), LivePuppetStateSchema).default({}),
  /** 标定说明（如实标注：eyeball-once / rig 等级与日期） */
  calibrationNote: z.string().default(''),
});
export type LivePuppetConfig = z.infer<typeof LivePuppetConfigSchema>;
