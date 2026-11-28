#!/usr/bin/env node
/**
 * T-M5-01：dsh-pet 官方素材 → PetAvatarManifest 生成器（D14：产物入库、独立运行）。
 *
 * 输入：packages/pet-renderer/assets/blue-whale-maid/*.webm（114 个 VP9-alpha，640×360，
 *       文件名 = dsh-pet 原动作名）
 * 输出：同目录 manifest.json（shared-protocol PetAvatarManifestSchema 校验产物）
 *
 * 语义槽位映射（手写表——中文动作名 → 我们的 11 个 PetActionState）；
 * 未映射动作进入 ambientPool（随机氛围池，category 取自映射表的扩展分类）。
 * 素材许可：CC BY-NC-SA 4.0 → licenseScope 必须为 DEV_ONLY_NON_COMMERCIAL。
 */
import { readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');
import { PetAvatarManifestSchema } from '../../packages/shared-protocol/dist/index.js';

const ASSET_DIR = join(repoRoot, 'packages/pet-renderer/assets/blue-whale-maid');
const OUT = join(ASSET_DIR, 'manifest.json');

/** 中文动作名 → 语义槽位（PetActionState）。一个名字只映射到一个槽位。 */
const SLOT_MAP = {
  idle: ['待机呼吸休闲'],
  walk: ['螃蟹走路', '原地漂浮踏步', '原地左转奔跑'],
  eat_rice: ['吃白饭', '吃Token', '吃早餐', '吃午餐', '吃晚餐', '大口吃零食'],
  happy_maid: ['女仆屈膝礼仪', '优雅女仆舞'],
  thinking_tail_wag: ['深度思考碎碎念', '原地专心玩魔方', '写代码', '轻快记录', '下五子棋'],
  rage_spray: ['玩水枪', '用鲸鱼尾巴拍打地面'],
  clumsy_panic: ['被吓一跳', '原地重力下蹲压缩', '打瞌睡被惊醒', '偷吃零食被抓住'],
  game_focus: ['玩游戏气急败坏', '原地敲击桌面互动', '原地蹲下玩玩具汽车', '拆礼物'],
  sing_stage: ['小提琴演奏', '吹笛子', '悠闲哼歌', '轻快摇摆舞', '可爱宅舞', '原地跳跃抓碎头顶物品'],
  hungry_lazy: ['原地小憩沉眠', '哈欠连天', '晨间刷牙'],
};

/** sleep_mute：dsh-pet 三段接力（start/loop/end）。首段与末段一次性播放，loop 段循环。 */
const SLEEP = {
  start: '睡觉-开始',
  loop: '睡觉-循环',
  end: '睡觉-起来',
};

/** 未映射动作的氛围分类（供 ambientPool.category 与随机权重） */
const CATEGORY_RULES = [
  { category: '吃', weight: 16, test: (n) => /吃|零食|面|饭|糖|蟹|瓜|粥|糕|粽|团|饺子|汤圆|火锅|冰淇淋/.test(n) },
  { category: '玩', weight: 18, test: (n) => /玩|舞|歌|笛|琴|魔术|陀螺|毽子|秋千|猫|花|马|球|风筝|鸽子|泡泡|蜜蜂|蝴蝶/.test(n) },
  { category: '时节', weight: 12, test: (n) => /中秋|雪|烟花|红包|福|乞巧|舞狮|南瓜|茱萸|河灯|幽灵|圣诞|孔明灯|年糕|青团|腊八|重阳|落叶/.test(n) },
  { category: '余额', weight: 8, test: (n) => /余额/.test(n) },
  { category: '小动作', weight: 10, test: () => true },
];

const files = readdirSync(ASSET_DIR).filter((f) => f.endsWith('.webm')).sort();
if (files.length < 100) throw new Error(`素材数量异常：${files.length}（应为 114）`);

const nameToPath = new Map(files.map((f) => [f.replace(/\.webm$/, ''), join('assets/blue-whale-maid', f)]));
const used = new Set();
const clipOf = (name, over = {}) => {
  const p = nameToPath.get(name);
  if (!p) throw new Error(`映射表里的动作找不到素材文件：${name}`);
  used.add(name);
  return { clipId: name, webmPath: p, fps: 24, ...over };
};

const actions = [];
for (const [state, names] of Object.entries(SLOT_MAP)) {
  actions.push({
    actionState: state,
    clips: names.filter((n) => nameToPath.has(n)).map((n) => clipOf(n)),
  });
}
// sleep_mute：三段接力（dsh-pet 睡眠三段）。
//
// V2-P2-11E 起三段**都登记进同一个语义槽位**，用 segmentRole 区分：
//   · loop 段排首位且 weight=1 → 槽位加权随机恒命中它（rng()=1 边界也命中），
//     旧路径 `renderer.play('sleep_mute')` 行为**逐位不变**；
//   · start/end 段 weight=0 → 不参与槽位随机，只由剧本通道按 segmentRole 精确选中。
// ★ 此前 start/end 被丢进 ambientPool 且 weight=0 → 永不播放（契约未闭环的根因）。
const sleepClips = [
  { clipId: SLEEP.loop, webmPath: nameToPath.get(SLEEP.loop), fps: 24, loop: true, kind: 'LOOP', segmentRole: 'loop' },
  { clipId: SLEEP.start, webmPath: nameToPath.get(SLEEP.start), fps: 24, loop: false, weight: 0, kind: 'ENTER', segmentRole: 'start' },
  { clipId: SLEEP.end, webmPath: nameToPath.get(SLEEP.end), fps: 24, loop: false, weight: 0, kind: 'EXIT', segmentRole: 'end' },
];
used.add(SLEEP.loop);
used.add(SLEEP.start);
used.add(SLEEP.end);
actions.push({ actionState: 'sleep_mute', clips: sleepClips });

/**
 * 睡眠三段剧本（V2-P2-11E）：把「触发 → 播完 → 续播 → 播完 → 回 idle」写成契约。
 *
 * ★ 移植 dsh-pet `client/pet/card/sleep-machine.ts` 的**方法结构**：
 *   start 一次性播完 → 自动接 loop（循环段）→ 醒来播 end 一次性 → 播完交回随机链。
 * ★ 触发事件名用**真实软件事件**（sleep_enter / sleep_exit），不是剧情描述。
 * ★ durationMs 为实测值（ffprobe：10.042s）。
 */
const sleepScripts = [
  {
    scriptId: 'sleep-start',
    characterId: 'blue-whale-maid',
    actionState: 'sleep_mute',
    kind: 'ENTER',
    segmentRole: 'start',
    semantic: '入睡过渡：合眼躺下（一次性；播完自动接循环段）',
    trigger: { event: 'sleep_enter', conditions: [] },
    timeline: { durationMs: 10042, fps: 24, keyframes: [] },
    interruptible: true,
    weight: 10,
    cooldownMs: 0,
    audioPolicy: 'none',
    props: [],
  },
  {
    scriptId: 'sleep-loop',
    characterId: 'blue-whale-maid',
    actionState: 'sleep_mute',
    kind: 'LOOP',
    segmentRole: 'loop',
    semantic: '睡眠循环（循环段；若被外来动画顶掉，ended 到达时重新点名本段）',
    trigger: { event: 'sleep_loop', conditions: [] },
    timeline: { durationMs: 10042, fps: 24, keyframes: [] },
    interruptible: true,
    weight: 10,
    cooldownMs: 0,
    audioPolicy: 'none',
    props: [],
  },
  {
    scriptId: 'sleep-end',
    characterId: 'blue-whale-maid',
    actionState: 'sleep_mute',
    kind: 'EXIT',
    segmentRole: 'end',
    semantic: '醒来过渡（一次性；播完回到 idle）',
    trigger: { event: 'sleep_exit', conditions: [] },
    timeline: { durationMs: 10042, fps: 24, keyframes: [] },
    interruptible: true,
    weight: 10,
    cooldownMs: 0,
    audioPolicy: 'none',
    props: [],
  },
];

const ambientPool = [];
for (const name of nameToPath.keys()) {
  if (used.has(name)) continue;
  const rule = CATEGORY_RULES.find((r) => r.test(name));
  ambientPool.push({ clipId: name, webmPath: nameToPath.get(name), category: rule.category, weight: rule.weight });
}

const manifest = {
  petId: 'blue-whale-maid',
  renderer: 'webm-alpha',
  licenseScope: 'DEV_ONLY_NON_COMMERCIAL',
  attribution: '形象与动画素材来自 PC2005-cloud/dsh-pet（CC BY-NC-SA 4.0，本地开发测试用途，禁止商用）',
  width: 640,
  height: 360,
  footlineRatio: 0.92,
  defaultAction: 'idle',
  actions,
  ambientPool,
  scripts: sleepScripts,
};

const parsed = PetAvatarManifestSchema.parse(manifest); // 产物必须过契约
writeFileSync(OUT, JSON.stringify(parsed, null, 2) + '\n');

const slotCount = actions.reduce((s, a) => s + a.clips.length, 0);
console.log(`✓ manifest.json 生成：${files.length} 素材 → ${actions.length} 个语义槽位（${slotCount} clips）+ ambientPool ${ambientPool.length} 条`);
console.log(`  未覆盖槽位检查: ${actions.filter((a) => a.clips.length === 0).map((a) => a.actionState).join(',') || '无'}`);
console.log(`  睡眠三段剧本: ${sleepScripts.map((s) => `${s.scriptId}(${s.segmentRole})`).join(' → ')}`);
