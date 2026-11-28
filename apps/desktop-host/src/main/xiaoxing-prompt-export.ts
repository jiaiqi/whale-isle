/**
 * 小星（双子星灵 Astral Gemini）提示词与参考图导出（V2-P2-11I）。
 *
 * 目的：把 114 项动作清单编译成**可直接贴进外部平台**（豆包 / Google Flow / 即梦 /
 * PixVerse…）的生成包，并给出回本仓后的**导入请求模板**——让「用户自带产物」这条路
 * 真的能走通，而不需要任何付费视频 API。
 *
 * ── 设计纪律 ──
 * 1. **身份锁单一事实源**：外观描述来自 `@workbench/shared-protocol` 的
 *    `GEMINI_ASTRAL_ANCHOR` / `GEMINI_ASTRAL_FORBIDDEN_CHANGES` / `GEMINI_ASTRAL_PALETTE`，
 *    本模块**不另写一份**角色设定。
 * 2. **动作语义来自 114 项清单 SSOT**（`action-list-v2.json`），本模块**不另编动作**。
 * 3. **参考图只取已批准的**：锚点（approved_as_anchor）+ 阶段 A 基准图（approved_baseline）；
 *    **被否决的候选一律排除**。
 * 4. **不造第二套资产管理**：导出包里的 import-request 模板**直接复用**既有
 *    `MediaManualImportRequestSchema` 形状，填完即可喂给 V2-P2-11H 的手动导入管线。
 * 5. **本模块是纯函数 + 一个落盘函数**：不读配置、不联网、不调平台。
 */
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  GEMINI_ASTRAL_ANCHOR,
  GEMINI_ASTRAL_FORBIDDEN_CHANGES,
  GEMINI_ASTRAL_PALETTE,
  MediaManualImportRequestSchema,
  type MediaManualImportRequest,
} from '@workbench/shared-protocol';
import { sanitizePoseId } from './image-pipeline';

/** 动作清单条目（与 action-list-v2.json 的 items 逐字段对齐）。 */
export interface XiaoxingActionItem {
  index: number;
  actionId: string;
  displayName: string;
  referenceAsset: string;
  placement: string;
  actionState: string;
  category: string | null;
  kind: string;
  trigger: { event: string; wiring: string };
  timeline: { durationMs: number; fps: number };
  expression: string;
  view: string;
  scene: string;
  props: string[];
  staging: string;
  weight: number;
  interruptible: boolean;
  cooldownMs: number;
  audioPolicy: string;
  mirrorAllowed: boolean;
  ownerConfirm: string | null;
  acceptance: string[];
  batch: string;
}

/** 动作清单（114 项 SSOT）。 */
export interface XiaoxingActionList {
  schemaVersion: string;
  characterId: string;
  title: string;
  status: string;
  statusNote: string;
  globalBaseline: {
    stage: { width: number; height: number; fps: number; durationMs: number };
    master: { width: number; height: number; safeAreaRatio: number };
    normalize: { heightRatio: number; footlineRatio: number; align: string };
    codec: { container: string; codec: string; alpha: string };
    identityAnchor: { filePath: string; revision: string; sha256: string };
    identityLocks: string[];
    acceptanceBaseline: string[];
    generationRedLines: string[];
  };
  batches: Record<string, number>;
  items: XiaoxingActionItem[];
}

/** 参考图条目（只含已批准的）。 */
export interface XiaoxingReference {
  id: string;
  /** 仓内相对路径 */
  filePath: string;
  sha256: string;
  /** 用途说明 */
  usage: string;
  /** 适用条件：always / front / side / back / sleep / expression */
  roles: string[];
}

/** 提示词编译上下文（身份锁 + 参考图登记）。 */
export interface XiaoxingPromptContext {
  characterId: string;
  displayName: string;
  anchorRevision: string;
  anchorSha256: string;
  design: typeof GEMINI_ASTRAL_ANCHOR.design;
  palette: typeof GEMINI_ASTRAL_PALETTE;
  forbiddenChanges: readonly string[];
  identityLocks: string[];
  references: XiaoxingReference[];
}

/** 导出包：文本文件（相对路径 → 内容）+ 需要拷贝的参考图。 */
export interface XiaoxingExportBundle {
  files: Record<string, string>;
  refCopies: Array<{ sourcePath: string; targetPath: string }>;
  index: XiaoxingExportIndex;
}

/** 导出索引（index.json）。 */
export interface XiaoxingExportIndex {
  schemaVersion: string;
  generatedBy: string;
  characterId: string;
  actionListTitle: string;
  actionListStatus: string;
  actionListStatusNote: string;
  generatedAt: string;
  batches: Record<string, number>;
  counts: { total: number; batches: number };
  items: Array<{
    index: number;
    actionId: string;
    displayName: string;
    batch: string;
    kind: string;
    actionState: string;
    triggerEvent: string;
    dir: string;
    status: string;
    referenceIds: string[];
  }>;
}

/** 导出选项。 */
export interface XiaoxingExportOptions {
  /** 只导出指定批次 */
  batches?: string[];
  /** 只导出指定动作 */
  actionIds?: string[];
  /** 上一轮的 index.json（用于保留人工标记的 status） */
  previousIndex?: { items?: Array<{ actionId?: string; status?: string }> } | undefined;
  /** 导出时间戳（可注入，便于测试确定性） */
  generatedAt?: string;
}

const CORE_FEATURE_TEXT = [
  '蓝紫色长发，三股盘绕辫丸子头（更高更饱满）+ 细金色星环发绳',
  '猫耳一对 + 蓬松猫尾一条（不得出现第二对耳或第二条尾）',
  '异色瞳：正面观察者左侧＝星辰紫，右侧＝星辉金，绝对不可互换',
  'AI 模型拟人角色，2.5 头身，精致日系萌系风格',
  '星空魔法少女服装',
];

const CAMERA_RULES = [
  '画幅 16:9；母版 2160×1215，四周留 10% 安全线',
  '成片 640×360 / 24fps / 10.042 秒',
  '全身入镜，脚底落在画面高度 0.97 处，水平居中',
  '固定机位、固定构图（禁止推拉摇移、禁止转场）',
  '纯色或极简背景，禁止复杂场景元素干扰主体',
];

const EXTRA_NEGATIVES = [
  'Google G 标志或官方 Gemini Logo',
  '任何品牌 logo',
  '水印、台标、平台 UI、字幕、边框、画中画',
  '多余肢体、多于两只手、面部畸变、断肢',
  '第三方既有 IP 角色形象',
  '镜像翻转（异色瞳左右方向不可互换）',
  '复杂背景、多余人物、文字',
];

/**
 * 从资产溯源 JSON 构建**只含已批准**的参考图登记。
 *
 * ★ 被否决的候选（revisionStatus 不在 approved_* 内）一律排除。
 */
export function buildReferenceRegistry(provenance: unknown): XiaoxingReference[] {
  const doc = (provenance ?? {}) as {
    anchor?: { filePath?: string; sha256?: string; revisionStatus?: string };
    animationBaselines?: Array<{
      baselineId?: string;
      filePath?: string;
      sha256?: string;
      /** 基准图用的是 status；锚点用的是 revisionStatus——两者都认 */
      status?: string;
      revisionStatus?: string;
      note?: string;
    }>;
  };
  const out: XiaoxingReference[] = [];
  const anchor = doc.anchor;
  if (
    anchor !== undefined
    && anchor.filePath !== undefined
    && anchor.revisionStatus === 'approved_as_anchor'
  ) {
    out.push({
      id: 'anchor-rev3',
      filePath: anchor.filePath,
      sha256: anchor.sha256 ?? GEMINI_ASTRAL_ANCHOR.sha256,
      usage: 'rev3 唯一身份锚点：只锁身份（发色/丸子头/猫耳猫尾/异色瞳/服装/徽记/配色），不锁动作',
      roles: ['always'],
    });
  }
  const baselines = doc.animationBaselines ?? [];
  for (const b of baselines) {
    const status = b.status ?? b.revisionStatus;
    if (b.filePath === undefined || status !== 'approved_baseline') continue;
    const file = b.filePath;
    const isFront = file.includes('neutral-front');
    const isBack = file.includes('back-view');
    const isSide = file.includes('right-profile');
    const isExpression = file.includes('expression-sheet');
    const isSleep = file.includes('sleep-pose');
    const roles = isFront
      ? ['always', 'front']
      : isBack
        ? ['back']
        : isSide
          ? ['side']
          : isExpression
            ? ['expression']
            : isSleep
              ? ['sleep']
              : ['always'];
    const usage = isFront
      ? '正面定妆基准（中性表情）：作为正面镜头的一致性对照'
      : isBack
        ? '背面定妆基准：背面镜头用，披肩与尾巴朝向须一致'
        : isSide
          ? '右侧定妆基准：侧视图必须实拍，禁止由正面镜像得出'
          : isExpression
            ? '表情设定表 8 格：对齐本镜头的表情（左紫右金方向恒定）'
            : isSleep
              ? '睡姿基准：闭眼、猫尾环身、无金瞳外露'
              : '阶段 A 基准图';
    out.push({
      id: b.baselineId ?? file.split('/').pop() ?? file,
      filePath: file,
      sha256: b.sha256 ?? '',
      usage,
      roles,
    });
  }
  return out;
}

/** 构建提示词编译上下文（身份锁来自契约，参考图来自已批准登记）。 */
export function buildPromptContext(
  references: XiaoxingReference[],
  identityLocks: string[],
): XiaoxingPromptContext {
  return {
    characterId: 'char_gemini_astral',
    displayName: '小星（双子星灵 Astral Gemini）',
    anchorRevision: GEMINI_ASTRAL_ANCHOR.revision,
    anchorSha256: GEMINI_ASTRAL_ANCHOR.sha256,
    design: GEMINI_ASTRAL_ANCHOR.design,
    palette: GEMINI_ASTRAL_PALETTE,
    forbiddenChanges: GEMINI_ASTRAL_FORBIDDEN_CHANGES,
    identityLocks,
    references,
  };
}

/** 判断某张参考图是否适用于该动作。 */
export function referenceApplies(ref: XiaoxingReference, item: XiaoxingActionItem): boolean {
  const roles = ref.roles;
  if (roles.includes('always')) return true;
  const view = item.view;
  if (roles.includes('front')) return view.includes('正');
  if (roles.includes('side')) return view.includes('侧');
  if (roles.includes('back')) return view.includes('背');
  if (roles.includes('sleep')) {
    return item.actionId.includes('睡') || item.trigger.event.startsWith('sleep');
  }
  if (roles.includes('expression')) return item.expression !== '中性微笑';
  return false;
}

/** 选出该动作适用的参考图（按登记顺序，保证输出稳定）。 */
export function selectReferences(
  item: XiaoxingActionItem,
  ctx: XiaoxingPromptContext,
): XiaoxingReference[] {
  return ctx.references.filter((ref) => referenceApplies(ref, item));
}

/** 编译完整提示词（贴进外部平台的主提示词）。 */
export function compileActionPrompt(
  item: XiaoxingActionItem,
  ctx: XiaoxingPromptContext,
): string {
  const d = ctx.design;
  const p = ctx.palette;
  const paletteText = [
    `深空蓝 ${p.deepSpaceBlue}`,
    `星辰紫 ${p.starViolet}`,
    `星云紫 ${p.nebulaViolet}`,
    `月光白 ${p.moonlightWhite}`,
    `星辉金 ${p.starlightGold}`,
    `极光青 ${p.auroraCyan}`,
  ].join(' / ');
  const kindText = item.kind === 'LOOP'
    ? 'LOOP（循环段：首尾帧需一致，可无缝循环）'
    : item.kind === 'ONE_SHOT'
      ? 'ONE_SHOT（一次性段：播完即止）'
      : item.kind;
  const propsText = item.props.length === 0 ? '无' : item.props.join('、');
  const lines: string[] = [
    `【角色】${ctx.displayName}`,
    `身份锚点：${ctx.anchorRevision}（sha256 ${ctx.anchorSha256.slice(0, 8)}…）`,
    '类型：AI 模型拟人角色 / 2.5 头身 / 精致日系萌系风格 / 星空魔法少女服装',
    '',
    '【外观锁定 · 不得漂移】',
    ...CORE_FEATURE_TEXT.map((t) => `· ${t}`),
    `· 脸型：${d.faceShape}`,
    `· 服装：${d.outfitSilhouette}`,
    `· 徽记：${d.emblemStructure}`,
    `· 发饰：${d.accessoryStructure}`,
    `· 配色：${paletteText}`,
    ...ctx.identityLocks.map((t) => `· ${t}`),
    '',
    '【本镜头】',
    `动作：${item.displayName}（${item.actionId}）`,
    `类型：${kindText}｜触发事件：${item.trigger.event}｜归位：${item.actionState} ${item.placement === 'slot' ? '槽位' : '氛围池'}`,
    `表情：${item.expression}`,
    `视角：${item.view}`,
    `场景：${item.scene}`,
    `道具：${propsText}`,
    `分镜：${item.staging}`,
    '',
    '【镜头与规格】',
    ...CAMERA_RULES.map((t) => `· ${t}`),
    '',
    '【禁止（负面约束）】',
    ...ctx.forbiddenChanges.map((t) => `· ${t}`),
    ...EXTRA_NEGATIVES.map((t) => `· 不得出现${t}`),
    '',
    '【输入纪律】',
    '· 只允许使用随附参考图（rev3 身份锚 + 阶段 A 基准图）作**身份锚**',
    '· **禁止**使用任何第三方角色图（含既有素材库的 114 份资产帧）作输入或参考',
    '· 参考图只锁身份，不锁动作；动作一律以上面的【本镜头】为准',
  ];
  return `${lines.join('\n')}\n`;
}

/** 编译独立负面提示词（部分平台有单独的 negative 字段）。 */
export function compileNegativePrompt(ctx: XiaoxingPromptContext): string {
  const parts = [
    ...ctx.forbiddenChanges.map((t) => t.replace(/^不得/, '')),
    ...EXTRA_NEGATIVES,
    '非蓝紫色头发',
    '缺失丸子头',
    '紫瞳与金瞳左右互换',
    '缺失猫耳',
    '缺失猫尾',
    '写实人体比例',
    '缺少双星交轨徽记',
    '画出乳房轮廓线',
    '镜面翻转',
  ];
  return `${parts.join(', ')}\n`;
}

/** 编译该动作的期望规格（写进 spec.json，与验收基准一致）。 */
export function buildActionSpec(
  item: XiaoxingActionItem,
  ctx: XiaoxingPromptContext,
  list: XiaoxingActionList,
): Record<string, unknown> {
  const refs = selectReferences(item, ctx);
  return {
    actionId: item.actionId,
    displayName: item.displayName,
    kind: item.kind,
    placement: item.placement,
    actionState: item.actionState,
    category: item.category,
    trigger: item.trigger,
    timeline: item.timeline,
    expression: item.expression,
    view: item.view,
    scene: item.scene,
    props: item.props,
    staging: item.staging,
    weight: item.weight,
    interruptible: item.interruptible,
    cooldownMs: item.cooldownMs,
    audioPolicy: item.audioPolicy,
    mirrorAllowed: item.mirrorAllowed,
    ownerConfirm: item.ownerConfirm,
    acceptance: item.acceptance,
    stage: list.globalBaseline.stage,
    master: list.globalBaseline.master,
    normalize: list.globalBaseline.normalize,
    codec: list.globalBaseline.codec,
    acceptanceBaseline: list.globalBaseline.acceptanceBaseline,
    generationRedLines: list.globalBaseline.generationRedLines,
    references: refs.map((r) => ({
      id: r.id,
      filePath: r.filePath,
      sha256: r.sha256,
      usage: r.usage,
    })),
  };
}

/**
 * 编译导入请求模板（**直接是 MediaManualImportRequest 形状**）。
 *
 * 占位符一律用 __FILL_*__ 形式，填完即可喂给 V2-P2-11H 的手动导入管线。
 * 权利三开关**默认全 false**（未取得授权前不得默认放开商用）。
 */
export function buildImportTemplate(
  item: XiaoxingActionItem,
  ctx: XiaoxingPromptContext,
  list: XiaoxingActionList,
): MediaManualImportRequest {
  const stage = list.globalBaseline.stage;
  const template = {
    characterId: ctx.characterId,
    actionId: item.actionId,
    sourceFilePath: '__FILL_ABSOLUTE_PATH_TO_DOWNLOADED_VIDEO__',
    platform: {
      platformId: '__FILL_PLATFORM_ID__',
      label: '__FILL_PLATFORM_LABEL__',
      modelId: '__FILL_PLATFORM_MODEL_ID__',
      generationParams: '__FILL_GENERATION_PARAMS__',
      generatedAt: '__FILL_ISO8601_TIMESTAMP__',
    },
    rights: {
      license: '__FILL_PLATFORM_TERMS__',
      allowCommercial: false,
      allowLivestream: false,
      allowRedistribution: false,
      aiLabelRequired: false,
      termsNote: '',
    },
    keying: {
      mode: 'none' as const,
    },
    expected: {
      width: stage.width,
      height: stage.height,
      durationMs: stage.durationMs,
      fps: stage.fps,
    },
  };
  // 模板必须**先通过真实契约校验**——保证 Owner 填完就能直接用
  return MediaManualImportRequestSchema.parse(template);
}

/** 生成包内的说明文档（README.md）。 */
export function compileBundleReadme(
  list: XiaoxingActionList,
  ctx: XiaoxingPromptContext,
  counts: { total: number; batches: number },
): string {
  return [
    '# 小星 114 项动作 · 生成包',
    '',
    `- 动作清单：${list.title}（schemaVersion ${list.schemaVersion}）`,
    `- 清单状态：**${list.status}**`,
    `  - ${list.statusNote}`,
    `- 导出条数：${counts.total} 条 / ${counts.batches} 个批次`,
    `- 身份锚点：${ctx.anchorRevision}（sha256 ${ctx.anchorSha256}）`,
    '',
    '## 怎么用（Manual Provider 全流程）',
    '',
    '1. **选动作**：在 index.md 里按批次挑一条（或用 index.json 过滤）。',
    '2. **贴提示词**：打开 <批次>/<动作>/prompt.txt，**整段**贴进外部平台的主提示词；',
    '   若平台有独立负面字段，同时贴 negative.txt。',
    '3. **传参考图**：把 refs/ 里该动作 refs.json 列出的图上传作**身份锚**。',
    '   ⚠️ 只能用包内这些图——**禁止**用任何第三方角色图作输入或参考。',
    '4. **平台生成**：建议出 640×360（或更大）/ 24fps / 10 秒。',
    '5. **下载并登记**：编辑同目录 import-request.template.json，填平台 / 模型 / 参数 /',
    '   权利声明 / 视频绝对路径 → 存成 <动作>.import.json。',
    '   （免费生成权限 ≠ 商业使用权限，三个 rights 开关按账号实际页面勾选，别默认放开。）',
    '6. **导回本仓处理**：',
    '',
    '   pnpm import:xiaoxing -- <动作>.import.json',
    '',
    '   本仓会做：探测 → 抠像（按你填的 keying）→ 归一化（身高 90% / 脚底线 0.97 / 水平居中）',
    '   → 转 640×360 / 24fps / VP9-Alpha WebM → **像素级 alpha 实测质检** → 打印报告。',
    '7. **人工审核**：按 spec.json 的 acceptanceBaseline 逐条核对，再走工坊审核链路入库。',
    '',
    '## 目录结构',
    '',
    '    index.md / index.json     总索引（人读 / 机器读）',
    '    refs/                     参考图 + refs.json（只含已批准的）',
    '    <批次>/<动作>/prompt.txt              主提示词',
    '    <批次>/<动作>/negative.txt            负面提示词',
    '    <批次>/<动作>/spec.json               期望规格 + 验收基准 + 参考图清单',
    '    <批次>/<动作>/refs.json               本动作适用的参考图',
    '    <批次>/<动作>/import-request.template.json  导入请求模板（填完即可导回）',
    '',
    '## 诚实边界',
    '',
    '- 本包**只编译提示词与参考图**，不调用任何平台、不产生任何费用、不消耗任何额度。',
    '- 参考图**只锁身份**（发色 / 丸子头 / 猫耳猫尾 / 异色瞳方向 / 服装 / 徽记 / 配色），',
    '  **不锁动作**——动作一律以 prompt 的【本镜头】段为准。',
    '- 各平台的免费额度、模型名与分辨率限制**以账号实际页面为准**，本包不含任何额度假设。',
    '- 动作清单仍是 DRAFT_AWAITING_OWNER_RATIFICATION（待逐项确认），确认后重新导出即可。',
  ].join('\n');
}

/** 生成人读总索引（index.md）。 */
export function compileBundleIndexMd(index: XiaoxingExportIndex): string {
  const lines: string[] = [
    '# 小星 114 项动作 · 生成索引',
    '',
    `- 清单：${index.actionListTitle}`,
    `- 清单状态：**${index.actionListStatus}**（${index.actionListStatusNote}）`,
    `- 导出：${index.generatedAt}｜共 ${index.counts.total} 条 / ${index.counts.batches} 个批次`,
    '',
  ];
  const byBatch = new Map<string, XiaoxingExportIndex['items']>();
  for (const it of index.items) {
    const list = byBatch.get(it.batch) ?? [];
    list.push(it);
    byBatch.set(it.batch, list);
  }
  for (const [batch, items] of byBatch) {
    lines.push(`## ${batch}（${items.length} 条）`, '');
    lines.push('| 状态 | 动作 | 显示名 | 类型 | 归位 | 触发 | 参考图 | 目录 |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const it of items) {
      const mark = it.status === 'pending' ? '☐' : it.status;
      lines.push(`| ${mark} | ${it.actionId} | ${it.displayName} | ${it.kind} | ${it.actionState} | ${it.triggerEvent} | ${it.referenceIds.join('、')} | ${it.dir} |`);
    }
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
}

/**
 * 构建整个导出包（**纯函数**：只产出内容与待拷贝清单，不落盘）。
 */
export function buildExportBundle(
  list: XiaoxingActionList,
  ctx: XiaoxingPromptContext,
  options: XiaoxingExportOptions = {},
): XiaoxingExportBundle {
  const batches = options.batches ?? [];
  const actionIds = options.actionIds ?? [];
  const previousStatus = new Map<string, string>();
  for (const it of options.previousIndex?.items ?? []) {
    if (it.actionId !== undefined && it.status !== undefined) previousStatus.set(it.actionId, it.status);
  }
  const selected = list.items.filter((item) => {
    if (batches.length > 0 && !batches.includes(item.batch)) return false;
    if (actionIds.length > 0 && !actionIds.includes(item.actionId)) return false;
    return true;
  });

  const files: Record<string, string> = {};
  const refCopies: Array<{ sourcePath: string; targetPath: string }> = [];
  const usedRefIds = new Set<string>();
  const indexItems: XiaoxingExportIndex['items'] = [];

  for (const item of selected) {
    const dir = `${item.batch}/${sanitizePoseId(item.actionId)}`;
    const refs = selectReferences(item, ctx);
    for (const ref of refs) {
      usedRefIds.add(ref.id);
      const target = `refs/${ref.filePath.split('/').pop() ?? ref.id}`;
      if (!refCopies.some((c) => c.targetPath === target)) {
        refCopies.push({ sourcePath: ref.filePath, targetPath: target });
      }
    }
    files[`${dir}/prompt.txt`] = compileActionPrompt(item, ctx);
    files[`${dir}/negative.txt`] = compileNegativePrompt(ctx);
    files[`${dir}/spec.json`] = `${JSON.stringify(buildActionSpec(item, ctx, list), null, 2)}\n`;
    files[`${dir}/refs.json`] = `${JSON.stringify(refs.map((r) => ({
      id: r.id,
      file: r.filePath,
      sha256: r.sha256,
      usage: r.usage,
    })), null, 2)}\n`;
    files[`${dir}/import-request.template.json`] = `${JSON.stringify(buildImportTemplate(item, ctx, list), null, 2)}\n`;
    indexItems.push({
      index: item.index,
      actionId: item.actionId,
      displayName: item.displayName,
      batch: item.batch,
      kind: item.kind,
      actionState: item.actionState,
      triggerEvent: item.trigger.event,
      dir,
      status: previousStatus.get(item.actionId) ?? 'pending',
      referenceIds: refs.map((r) => r.id),
    });
  }

  const index: XiaoxingExportIndex = {
    schemaVersion: '1.0',
    generatedBy: 'tools/scripts/export-xiaoxing-prompts.ts',
    characterId: ctx.characterId,
    actionListTitle: list.title,
    actionListStatus: list.status,
    actionListStatusNote: list.statusNote,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    batches: Object.fromEntries(
      Object.entries(list.batches).filter(([batch]) =>
        selected.some((item) => item.batch === batch),
      ),
    ),
    counts: { total: selected.length, batches: new Set(selected.map((i) => i.batch)).size },
    items: indexItems,
  };

  files['index.json'] = `${JSON.stringify(index, null, 2)}\n`;
  files['index.md'] = compileBundleIndexMd(index);
  files['README.md'] = compileBundleReadme(list, ctx, index.counts);
  files['refs/refs.json'] = `${JSON.stringify(
    ctx.references
      .filter((r) => usedRefIds.has(r.id))
      .map((r) => ({
        id: r.id,
        file: `refs/${r.filePath.split('/').pop() ?? r.id}`,
        source: r.filePath,
        sha256: r.sha256,
        usage: r.usage,
      })),
    null,
    2,
  )}\n`;

  return { files, refCopies, index };
}

/**
 * 把导出包落盘（写文本 + 拷贝参考图）。
 *
 * @param options.repoRoot 仓根（用于把参考图的仓内相对路径解析成绝对路径）
 */
export function writeExportBundle(
  bundle: XiaoxingExportBundle,
  outDir: string,
  options: { repoRoot: string; copyRefs?: boolean } = { repoRoot: process.cwd() },
): { files: string[]; copiedRefs: string[] } {
  const written: string[] = [];
  for (const [rel, content] of Object.entries(bundle.files)) {
    const target = join(outDir, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, 'utf8');
    written.push(rel);
  }
  const copiedRefs: string[] = [];
  if (options.copyRefs !== false) {
    for (const copy of bundle.refCopies) {
      const source = join(options.repoRoot, copy.sourcePath);
      const target = join(outDir, copy.targetPath);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(source, target);
      copiedRefs.push(copy.targetPath);
    }
  }
  return { files: written, copiedRefs };
}

/** 计算文件 sha256（导出包自检用）。 */
export function sha256OfFile(filePath: string): string {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}
