/**
 * 桌宠表演意图（V2-P2-11X）—— 把模型的「想做个小动作」表达**解析**成可执行的花活。
 *
 * ★ 背景：11V 让**空闲链**能播氛围片段（宿主侧定时器），11W 修好了预览「点 A 播 B」；
 *   但「桌宠自己（模型）想做某个特定花活」一直缺一条通路 ——
 *   persona-brain 是**纯规则机**（零网络零模型），不发动作；运行期也没有「模型输出动作」的维度。
 *
 * ★ 本模块提供**最小**的那一块：**模型用一段可读标记表达意图**，程序只负责
 *   ① 识别标记并**剥离**（用户可见文本必须干净）；② 按类别**挑一条**素材。
 *   「要不要做花活 / 做哪一类」由**模型自己决定**（D-103：AI 自主判断第一，
 *   程序只做观察、执行与真实回执验证）—— 本模块**不做**任何「该不该做」的判断。
 *
 * ★ 归属说明（诚实性）：dsh-pet 的「分类随机链」不精确到条、也没有「模型表达表演意图」这层；
 *   「按类别挑素材 + 模型自主表达」是**鲸屿自研**，不是移植 dsh-pet 的行为。
 */
import { z } from 'zod';
import type { PetAvatarManifest } from '@workbench/shared-protocol';

/**
 * 主进程本地契约（V2-P2-11X）——「让桌宠做个花活」的请求/响应。
 *
 * ★ 口径同 11K / 11T / 11U：**视图契约用主进程本地 Zod**，不出进程、不进 JSON Schema
 *   （本刀不引入新的跨语言数据结构，故**不动** shared-protocol）。
 */
export const PetAmbientPerformRequestSchema = z.object({
  /** 模型指定的类别（玩 / 小动作 / 吃 / 余额 / 时节） */
  category: z.string().min(1),
});
export type PetAmbientPerformRequest = z.infer<typeof PetAmbientPerformRequestSchema>;

export const PetAmbientPerformResponseSchema = z.object({
  ok: z.boolean(),
  error: z.string().default(''),
  /** 是否真的派发出去了（false = 如实没播：类别无素材 / 窗口没开 / 清单不可读） */
  dispatched: z.boolean().default(false),
  /** 实际播的那一条 clipId（dispatched=false 时为空串） */
  clipId: z.string().default(''),
});
export type PetAmbientPerformResponse = z.infer<typeof PetAmbientPerformResponseSchema>;

/**
 * 氛围片段的类别（与随包清单 `ambientPool[].category` 的取值对齐）。
 *
 * ★ 真值来自随包小鲸清单的实测分布：
 *   小动作 25 / 吃 19 / 玩 15 / 时节 10 / 余额 6（合计 75）。
 *   本表是**给模型看的可选清单**，不是「必须覆盖全部类别」的断言 ——
 *   某类别在该角色清单里没有素材时，如实不播（不猜、不替换成别的类别）。
 */
export const AMBIENT_CATEGORIES = ['小动作', '玩', '吃', '余额', '时节'] as const;
export type AmbientCategory = (typeof AMBIENT_CATEGORIES)[number];

/**
 * 模型在 `intent` 末尾写的花活标记，例如 `[花活:玩]`。
 *
 * ★ 两份正则：前者**取第一个**类别（判断模型想做什么），后者**全局剥离**所有标记
 *   （用户可见文本里一个标记都不能残留 —— 否则主人会看到 `[花活:玩]` 这种乱码）。
 */
const AMBIENT_INTENT_PATTERN = /\[花活:([^\]]{1,8})\]/u;
const AMBIENT_INTENT_STRIP = /\[花活:[^\]]{1,8}\]/gu;

/** 解析结果：类别 + **已剥离标记**的干净文本 */
export interface AmbientIntent {
  /** 模型指定的类别（原文，未做归一化） */
  category: string;
  /** 剥掉标记后的文本（用户可见的决策说明必须用它） */
  cleanIntent: string;
}

/**
 * 从模型输出里解析花活意图。
 *
 * @param intent 模型的 intent 文本（可能带 `[花活:类别]` 标记）
 * @returns 命中则返回类别与干净文本；没带标记则返回 `null`（**不猜、不误伤**）
 */
export function parseAmbientIntent(intent: string): AmbientIntent | null {
  const match = AMBIENT_INTENT_PATTERN.exec(intent);
  if (match === null) return null;
  const category = (match[1] ?? '').trim();
  if (category === '') return null;
  // ★ 剥离后压缩连续空白：标记前后各有一个空格，直接删标记会留下「做事␣␣再来」
  //   这种双空格 —— 用户可见的决策说明必须是干净的一行。
  const cleanIntent = intent.replace(AMBIENT_INTENT_STRIP, '').replace(/[ \t]{2,}/g, ' ').trim();
  return { category, cleanIntent };
}

/** 氛围池条目（契约形状的最小子集） */
export interface AmbientPoolEntry {
  clipId: string;
  webmPath: string;
  category: string;
  weight: number;
}

/**
 * 按类别从氛围池里挑一条（**按权重**）。
 *
 * ★ 只做「素材选择」，**不判断该不该做** —— 那是模型的自由度。
 * ★ 类别匹配不上 → 返回 `null`（如实不播），**绝不替换成别的类别**。
 *
 * @param pool       该角色的氛围池条目
 * @param category   模型指定的类别
 * @param rng        随机源（可注入，便于确定性单测）
 * @param excludeIds 要排除的 clipId（**V2-P2-11Y**：避免连续播同一条）。
 *   排除后若该类别被挑空 → **回落全类别**（宁可重复，也不要不播）。
 */
export function pickAmbientByCategory(
  pool: readonly AmbientPoolEntry[],
  category: string,
  rng: () => number = Math.random,
  excludeIds: readonly string[] = [],
): AmbientPoolEntry | null {
  const inCategory = pool.filter((entry) => entry.category === category && entry.weight > 0);
  if (inCategory.length === 0) return null;
  const excluded = new Set(excludeIds);
  const fresh = inCategory.filter((entry) => !excluded.has(entry.clipId));
  // ★ 该类别全被排除 → 回落全类别（该类别只有一条素材时不能因此不播）
  const candidates = fresh.length > 0 ? fresh : inCategory;
  const total = candidates.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = rng() * total;
  for (const entry of candidates) {
    roll -= entry.weight;
    if (roll <= 0) return entry;
  }
  // rng() < 1 数学保证 roll 在最后一项前必 ≤0，循环必返回
  return candidates[candidates.length - 1] ?? null;
}

/** 从角色清单里取氛围池条目（清单为空/无氛围池 → 空数组） */
export function ambientPoolEntries(manifest: PetAvatarManifest | null): AmbientPoolEntry[] {
  if (manifest === null) return [];
  return manifest.ambientPool.map((entry) => ({
    clipId: entry.clipId,
    webmPath: entry.webmPath,
    category: entry.category,
    weight: entry.weight,
  }));
}
