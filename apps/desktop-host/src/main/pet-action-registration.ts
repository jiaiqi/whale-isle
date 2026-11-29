/**
 * 动作 Manifest 注册（V2-P2-11J）——把处理好的视频**注册成桌宠真的会播的动作**。
 *
 * 补的是 V2-P2-11 手动生产闭环的**最后一段**：
 *   导出提示词 → 外部平台生成 → 导回处理（11H/11I）→ **注册动作 Manifest** → **桌宠实际播放** → 版本回滚
 *
 * ── 为什么清单里的 webmPath 写绝对 file:// URL ──
 * 桌宠舞台页是 `file://` 页面；渲染层只把 `assets/...` 前缀改写成 `./assets/...`
 * （内置素材走这条），用户自产素材在 userData 下，必须能被渲染层直接加载。
 * 本仓既有先例：`custom-character.ts` 的姿态图就是 `pathToFileURL(...)` 绝对 URL。
 * 真机实测（V2-P2-11J E2E）：file:// 页面加载绝对 file:// 视频**成功**（Chromium 真实解码），
 * 故本模块沿用同一范式，**不改渲染层**、**不新建媒体服务器**。
 *
 * ── 身份锁默认 ──
 * 注册进来的片段**默认 `mirrorAllowed: false`**（角色级与片段级都是）：
 * 小星「观察者左紫右金」异色瞳 + 不对称服装一旦被运行时 `scaleX(-1)` 镜像即违反身份锁。
 * 需要允许镜像的调用方必须显式传 true。
 *
 * ── 氛围池片段没有片段级镜像开关（契约事实）──
 * `PetAvatarManifestSchema.ambientPool[]` 的字段比 `actions[].clips[]` 少：
 * **没有 mirrorAllowed / kind / segmentRole**。因此氛围片段的禁镜像只能靠
 * **角色级一票否决**（清单顶层 mirrorAllowed=false，AND 语义）兜底——
 * 这也是角色级闸门存在的意义，不是遗漏。
 *
 * ── 资产版本与回滚 ──
 * 片段注册时同步登记进 `AssetRegistryV2`（category=avatar_webm），
 * 并把该版本**激活**（approved → published）：
 *   · 清单是「桌宠播什么」的事实源，资产登记表是「这个片段有哪几版、当前哪版生效」的事实源；
 *   · 两者若指向不同版本，就是新旧双写状态并存（AGENTS.md §V2-4 明令禁止）；
 *   · `published` 会强制跑一次 `verifyIntegrity`（SHA-256 比对快照），是真校验不是标签。
 * ★ 诚实标注：这里的「审批」来自**手动生产闭环的人工环节**（用户在 11H 候选池里选定产物后
 *   才注册），不是自动 QA 判定；provenance.reviewNotes 里如实写明来源，不冒充机器审核。
 */
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  PetAvatarManifestSchema,
  PetCharacterSchema,
  type AssetProvenance,
  type PetActionKind,
  type PetActionState,
  type PetAvatarClip,
  type PetAvatarManifest,
  type PetCharacter,
} from '@workbench/shared-protocol';
import { sanitizePoseId } from './image-pipeline';
import type { AssetRegistryV2 } from './asset-registry-v2';

/** 角色 id 规则（与 custom-character.ts 的 CUSTOM_ID_RE 一致）。 */
const CHARACTER_ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/;

/** WebM（Matroska）文件头魔数：1A 45 DF A3。 */
const WEBM_MAGIC = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);

/** 槽位片段权重区间（契约：PetAvatarClip.weight 0..1）。 */
const SLOT_WEIGHT_RANGE = { min: 0, max: 1 } as const;
/** 氛围片段权重区间（契约：ambientPool[].weight 0..100）。 */
const AMBIENT_WEIGHT_RANGE = { min: 0, max: 100 } as const;

/** 注册结果。 */
export interface ActionClipRegistrationResult {
  ok: boolean;
  error?: string;
  characterId: string;
  clipId: string;
  /** 角色清单绝对路径 */
  manifestPath: string;
  /** 片段文件绝对路径 */
  webmPath: string;
  /** 片段文件的 sha256 */
  sha256: string;
  /** 是否覆盖了既有同名片段 */
  replaced: boolean;
  /** 资产登记 id（进入 AssetRegistryV2 时） */
  assetId: string;
  /** 资产登记版本 id（进入 AssetRegistryV2 时） */
  versionId?: string;
}

/** 注册入参。 */
export interface RegisterActionClipInput {
  userDataDir: string;
  characterId: string;
  /** 片段 id（= 动作清单里的 actionId） */
  actionId: string;
  /** slot = 语义槽位；ambient = 氛围池 */
  placement: 'slot' | 'ambient';
  /** placement=slot 时的语义槽位 */
  actionState?: PetActionState;
  /** 处理好的 WebM（V2-P2-11H/11I 的产出） */
  sourceWebmPath: string;
  kind?: PetActionKind;
  /** 睡眠三段：start / loop / end */
  segmentRole?: 'start' | 'loop' | 'end';
  loop?: boolean;
  /** 权重：槽位 0..1（循环段 1 / 进出段 0），氛围 0..100 */
  weight?: number;
  fps?: number;
  category?: string;
  /** 默认 false（身份锁安全侧） */
  mirrorAllowed?: boolean;
  /** 角色显示名（首次创建角色元数据时用） */
  displayName?: string;
  personaPrompt?: string;
  voiceId?: string;
  licenseScope?: 'DEV_ONLY_NON_COMMERCIAL' | 'COMMERCIAL_READY';
  attribution?: string;
  /** 权利/来源（登记进 AssetRegistryV2 时必填） */
  provenance?: Omit<AssetProvenance, 'sha256' | 'generatedAt' | 'inputRefPaths' | 'reviewNotes'>;
}

/** 角色目录（与仓内既有 pet-characters 布局一致）。 */
export function characterDir(userDataDir: string, characterId: string): string {
  return join(userDataDir, 'pet-characters', characterId);
}

/** 角色清单路径。 */
export function characterManifestPath(userDataDir: string, characterId: string): string {
  return join(characterDir(userDataDir, characterId), 'manifest.json');
}

/** 角色元数据路径（character-registry 读的是 pet-characters 下的平铺 json）。 */
export function characterMetaPath(userDataDir: string, characterId: string): string {
  return join(userDataDir, 'pet-characters', `${characterId}.json`);
}

/** 资产登记 id（确定性，回滚时按同一规则反查）。 */
export function actionAssetId(characterId: string, clipId: string): string {
  const digest = createHash('sha256').update(clipId).digest('hex').slice(0, 10);
  return `pet-action-${characterId}-${digest}`;
}

function assertInside(root: string, candidate: string): string {
  const target = resolve(candidate);
  const base = resolve(root);
  if (target !== base && !target.startsWith(`${base}${sep}`)) {
    throw new Error(`路径越界：${target}`);
  }
  return target;
}

function atomicWriteJson(filePath: string, data: unknown): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  renameSync(tmp, filePath);
}

/** 读取角色清单（不存在返回 null；校验失败如实抛错）。 */
export function readCharacterManifest(
  userDataDir: string,
  characterId: string,
): PetAvatarManifest | null {
  const path = characterManifestPath(userDataDir, characterId);
  if (!existsSync(path)) return null;
  const parsed = PetAvatarManifestSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')) as unknown);
  if (!parsed.success) {
    throw new Error(`角色清单校验失败：${characterId}（${parsed.error.issues[0]?.message ?? '未知'}）`);
  }
  return parsed.data;
}

/** 列出该角色已注册的动作片段（从清单读，真实反映桌宠会播什么）。 */
export function listRegisteredActionClips(
  userDataDir: string,
  characterId: string,
): Array<{
  clipId: string;
  placement: 'slot' | 'ambient';
  actionState?: string;
  webmPath: string;
  kind?: string;
  weight: number;
  category?: string;
  segmentRole?: string;
  mirrorAllowed?: boolean;
}> {
  const manifest = readCharacterManifest(userDataDir, characterId);
  if (manifest === null) return [];
  const out: Array<{
    clipId: string;
    placement: 'slot' | 'ambient';
    actionState?: string;
    webmPath: string;
    kind?: string;
    weight: number;
    category?: string;
    segmentRole?: string;
    mirrorAllowed?: boolean;
  }> = [];
  for (const action of manifest.actions) {
    for (const clip of action.clips) {
      out.push({
        clipId: clip.clipId,
        placement: 'slot',
        actionState: action.actionState,
        webmPath: clip.webmPath,
        ...(clip.kind === undefined ? {} : { kind: clip.kind }),
        weight: clip.weight,
        ...(clip.category === undefined ? {} : { category: clip.category }),
        ...(clip.segmentRole === undefined ? {} : { segmentRole: clip.segmentRole }),
        ...(clip.mirrorAllowed === undefined ? {} : { mirrorAllowed: clip.mirrorAllowed }),
      });
    }
  }
  // 同一 clipId 若同时出现在正式槽位与氛围池（V2-P2-11T 的提升产物），只列一次（placement 以 slot 为准）
  const seen = new Set(out.map((item) => item.clipId));
  for (const clip of manifest.ambientPool) {
    if (seen.has(clip.clipId)) continue;
    seen.add(clip.clipId);
    out.push({
      clipId: clip.clipId,
      placement: 'ambient',
      webmPath: clip.webmPath,
      weight: clip.weight,
      ...(clip.category === undefined ? {} : { category: clip.category }),
    });
  }
  return out;
}

/**
 * 新建角色的基础清单（webm-alpha 渲染器 + 透明舞台口径）。
 *
 * ★ 这里**不做契约校验**：契约要求 `actions` 至少 1 条，而基础清单此刻还是空的
 *   （片段在调用方追加后才成形）。真正的校验发生在片段写入之前的合并结果上。
 */
function createBaseManifest(characterId: string, input: RegisterActionClipInput): PetAvatarManifest {
  return {
    petId: characterId,
    renderer: 'webm-alpha',
    licenseScope: input.licenseScope ?? 'DEV_ONLY_NON_COMMERCIAL',
    attribution: input.attribution ?? '本机自产角色素材（鲸屿创作工坊手动生产闭环）',
    width: 640,
    height: 360,
    // 归一化口径与处理段一致：脚底落在 0.97
    footlineRatio: 0.97,
    mirrorAllowed: input.mirrorAllowed ?? false,
    defaultAction: 'idle',
    actions: [],
    ambientPool: [],
    // 动作剧本（触发条件/时间轴…）本轮不写：剧本通道的编排规则另有工单，
    // 这里给空数组保证契约成立（缺省即「没有剧本」，既有行为逐位不变）。
    scripts: [],
  };
}

/** 确保角色元数据存在（character-registry 靠它把角色列出来）。 */
function ensureCharacterMeta(
  userDataDir: string,
  characterId: string,
  input: RegisterActionClipInput,
): PetCharacter {
  const path = characterMetaPath(userDataDir, characterId);
  if (existsSync(path)) {
    const parsed = PetCharacterSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')) as unknown);
    if (parsed.success) return parsed.data;
    // 坏文件按「生成物可修复」处理：重写一份合法元数据（不保留损坏内容）
  }
  const character = PetCharacterSchema.parse({
    id: characterId,
    displayName: input.displayName ?? characterId,
    // 自定义角色的 manifestPath 用**绝对路径**（契约注释：内置相对 HTML，自定义用绝对路径）
    manifestPath: characterManifestPath(userDataDir, characterId),
    personaPrompt: input.personaPrompt ?? `你是「${input.displayName ?? characterId}」。`,
    voiceId: input.voiceId ?? 'qiaopi_mengmei',
    anchorRatio: 0.5,
    licenseScope: input.licenseScope ?? 'DEV_ONLY_NON_COMMERCIAL',
    builtin: false,
  });
  atomicWriteJson(path, character);
  return character;
}

/**
 * 把登记的版本**激活**（approved → published）。
 *
 * `published` 会强制跑 `verifyIntegrity`（快照 SHA-256 比对）→ 是真校验不是打标签。
 * 激活后 `entry.activeVersionId` 指向本版本，`previousActiveVersionId` 留作回滚目标。
 */
function activateRegisteredVersion(
  registry: AssetRegistryV2,
  assetId: string,
  versionId: string,
  note: string,
): { ok: boolean; error?: string } {
  const approved = registry.transitionStatus({ assetId, versionId, nextStatus: 'approved', note });
  if (!approved.ok) return { ok: false, error: approved.error ?? '版本审批失败' };
  const published = registry.transitionStatus({ assetId, versionId, nextStatus: 'published', note });
  if (!published.ok) return { ok: false, error: published.error ?? '版本发布失败' };
  return { ok: true };
}

/**
 * 注册一个动作片段：复制文件 → 合并清单 → 写角色元数据 →（可选）登记并激活资产版本。
 *
 * @param options.registry 传入 `AssetRegistryV2` 时同时做**版本登记 + 激活**（可回滚）
 */
export function registerActionClip(
  input: RegisterActionClipInput,
  options: { registry?: AssetRegistryV2 | null } = {},
): ActionClipRegistrationResult {
  const characterId = input.characterId;
  const clipId = input.actionId;
  const assetId = actionAssetId(characterId, clipId);
  const fail = (error: string): ActionClipRegistrationResult => ({
    ok: false,
    error,
    characterId,
    clipId,
    manifestPath: characterManifestPath(input.userDataDir, characterId),
    webmPath: '',
    sha256: '',
    replaced: false,
    assetId,
  });

  // ── 1. 入参校验（全部在落盘之前）──
  if (!CHARACTER_ID_RE.test(characterId)) {
    return fail(`角色 id 非法（只允许小写字母/数字/连字符，2~41 位）：${characterId}`);
  }
  if (input.placement === 'slot' && input.actionState === undefined) {
    return fail('槽位注册必须给 actionState');
  }
  if (!existsSync(input.sourceWebmPath)) {
    return fail(`源视频不存在：${input.sourceWebmPath}`);
  }
  const sourceBytes = readFileSync(input.sourceWebmPath);
  if (sourceBytes.length === 0) {
    return fail(`源视频为空文件：${input.sourceWebmPath}`);
  }
  // 魔数门禁：清单 renderer 是 webm-alpha，塞 mp4/mov 会让桌宠播不出来
  if (!sourceBytes.subarray(0, 4).equals(WEBM_MAGIC)) {
    return fail(
      `源文件不是 WebM（缺 EBML 魔数）：${input.sourceWebmPath}——请先走 V2-P2-11H/11I 的处理段拿到 640×360 VP9 WebM`,
    );
  }
  const weightRange = input.placement === 'slot' ? SLOT_WEIGHT_RANGE : AMBIENT_WEIGHT_RANGE;
  const weight = input.weight ?? (input.placement === 'slot' ? 1 : 10);
  if (weight < weightRange.min || weight > weightRange.max) {
    return fail(
      `权重越界：placement=${input.placement} 的 weight 必须在 ${weightRange.min}~${weightRange.max} 之间（契约分尺度），收到 ${weight}`,
    );
  }

  const assetsDir = assertInside(
    input.userDataDir,
    join(characterDir(input.userDataDir, characterId), 'assets'),
  );
  const fileName = `${sanitizePoseId(clipId)}.webm`;
  const targetWebm = join(assetsDir, fileName);

  const manifest = readCharacterManifest(input.userDataDir, characterId)
    ?? createBaseManifest(characterId, input);
  // 新角色的首个注册必须是槽位动作：清单契约要求 actions ≥ 1，
  // 只有氛围片段的清单**无法通过契约校验**，与其写出去再炸，不如当场拒绝。
  if (manifest.actions.length === 0 && manifest.ambientPool.length === 0 && input.placement === 'ambient') {
    return fail('新角色的首个注册必须是槽位动作（清单契约要求至少一个 action slot）');
  }

  // ── 2. 合并片段（先在内存里过契约，再落盘）──
  const kind = input.kind ?? 'ONE_SHOT';
  const loop = input.loop ?? kind === 'LOOP';
  const clip: PetAvatarClip = {
    clipId,
    // 绝对 file:// URL（与 custom-character.ts 的姿态图同一范式；渲染层直连）
    webmPath: pathToFileURL(targetWebm).href,
    loop,
    playbackRate: 1,
    fps: input.fps ?? 24,
    weight,
    kind,
    // 身份锁安全侧：默认禁镜像
    mirrorAllowed: input.mirrorAllowed ?? false,
    ...(input.segmentRole === undefined ? {} : { segmentRole: input.segmentRole }),
    ...(input.category === undefined ? {} : { category: input.category }),
  };

  let replaced = false;
  if (input.placement === 'slot') {
    const actionState = input.actionState as PetActionState;
    const slot = manifest.actions.find((a) => a.actionState === actionState);
    if (slot === undefined) {
      manifest.actions.push({ actionState, clips: [clip] });
    } else {
      const index = slot.clips.findIndex((c) => c.clipId === clipId);
      if (index >= 0) {
        replaced = true;
        slot.clips[index] = clip;
      } else {
        slot.clips.push(clip);
      }
    }
  } else {
    const index = manifest.ambientPool.findIndex((c) => c.clipId === clipId);
    // 氛围条目字段比槽位片段少（契约如此）：没有 mirrorAllowed / kind / segmentRole，
    // 禁镜像由**角色级一票否决**兜底。
    const ambientClip = {
      clipId,
      webmPath: clip.webmPath,
      weight,
      // 契约：ambientPool[].category 必填（缺省 '小动作'，与既有清单口径一致）
      category: input.category ?? '小动作',
    };
    if (index >= 0) {
      replaced = true;
      manifest.ambientPool[index] = ambientClip;
    } else {
      manifest.ambientPool.push(ambientClip);
    }
  }
  const parsedManifest = PetAvatarManifestSchema.parse(manifest);

  // ── 3. 落盘（带补偿：任何一步失败都把角色资产文件恢复原样）──
  mkdirSync(assetsDir, { recursive: true });
  const previousBytes = existsSync(targetWebm) ? readFileSync(targetWebm) : null;
  try {
    copyFileSync(input.sourceWebmPath, targetWebm);
  } catch (error) {
    return fail(`复制片段文件失败：${error instanceof Error ? error.message : String(error)}`);
  }
  const sha256 = createHash('sha256').update(readFileSync(targetWebm)).digest('hex');
  const restore = (): void => {
    if (previousBytes === null) rmSync(targetWebm, { force: true });
    else writeFileSync(targetWebm, previousBytes);
  };

  let versionId: string | undefined;
  const registry = options.registry ?? null;
  if (registry !== null) {
    const provenance = input.provenance ?? {
      sourceType: 'ai-generated',
      license: 'UNREVIEWED',
      allowCommercial: false,
      allowLivestream: false,
      allowRedistribution: false,
    };
    let registered: { version: { versionId: string } };
    try {
      registered = registry.registerVersion({
        assetId,
        characterId,
        displayName: clipId,
        category: 'avatar_webm',
        sourceFilePath: targetWebm,
        initialStatus: 'candidate',
        provenance,
        note: `动作片段注册：${clipId}`,
      });
    } catch (error) {
      restore();
      return fail(`资产版本登记失败：${error instanceof Error ? error.message : String(error)}`);
    }
    versionId = registered.version.versionId;
    const activated = activateRegisteredVersion(
      registry,
      assetId,
      versionId,
      '手动生产闭环：产物经人工导入并选定后注册，注册即激活（清单与资产登记表同步指向本版本）',
    );
    if (!activated.ok) {
      restore();
      return fail(`资产版本激活失败：${activated.error ?? '未知'}`);
    }
  }

  try {
    atomicWriteJson(characterManifestPath(input.userDataDir, characterId), parsedManifest);
    ensureCharacterMeta(input.userDataDir, characterId, input);
  } catch (error) {
    restore();
    return fail(`写入角色清单失败：${error instanceof Error ? error.message : String(error)}`);
  }

  return {
    ok: true,
    characterId,
    clipId,
    manifestPath: characterManifestPath(input.userDataDir, characterId),
    webmPath: targetWebm,
    sha256,
    replaced,
    assetId,
    ...(versionId === undefined ? {} : { versionId }),
  };
}

/**
 * 注销一个动作片段（只清清单登记）。
 *
 * ★ 磁盘文件**保留**：片段是用户（Owner）在外部平台产出的素材，注销只是「不再播它」，
 *   删文件属于破坏性动作，交由调用方显式决定（本函数返回被移除片段的路径供其自行清理）。
 */
export function unregisterActionClip(input: {
  userDataDir: string;
  characterId: string;
  clipId: string;
}): { ok: boolean; error?: string; webmPath?: string } {
  const manifest = readCharacterManifest(input.userDataDir, input.characterId);
  if (manifest === null) return { ok: false, error: `角色清单不存在：${input.characterId}` };
  let removed = false;
  let webmPath = '';
  for (const action of manifest.actions) {
    const index = action.clips.findIndex((c) => c.clipId === input.clipId);
    if (index >= 0) {
      webmPath = action.clips[index]!.webmPath;
      action.clips.splice(index, 1);
      removed = true;
    }
  }
  const ambientIndex = manifest.ambientPool.findIndex((c) => c.clipId === input.clipId);
  if (ambientIndex >= 0) {
    webmPath = manifest.ambientPool[ambientIndex]!.webmPath;
    manifest.ambientPool.splice(ambientIndex, 1);
    removed = true;
  }
  if (!removed) return { ok: false, error: `片段不存在：${input.clipId}` };
  // 槽位不允许空 clips（契约 min(1)）→ 清空的槽位整段移除
  manifest.actions = manifest.actions.filter((a) => a.clips.length > 0);
  if (manifest.actions.length === 0) {
    return { ok: false, error: '注销后该角色将没有任何语义槽位，契约要求至少一个 action slot' };
  }
  atomicWriteJson(characterManifestPath(input.userDataDir, input.characterId), PetAvatarManifestSchema.parse(manifest));
  return { ok: true, webmPath };
}

/**
 * 回滚一个动作片段到上一版本（资产登记表为准）。
 *
 * 回滚会：① 调 `AssetRegistryV2.rollbackAsset` 切换激活版本；
 *   ② 把目标版本的快照文件复制回角色资产目录（路径不变、内容回退）；
 *   ③ 重写清单里该片段的 webmPath（指向同一个绝对 file:// URL）。
 */
export function rollbackActionClip(input: {
  userDataDir: string;
  characterId: string;
  clipId: string;
  registry: AssetRegistryV2;
  targetVersionId?: string;
}): { ok: boolean; error?: string; versionId?: string; webmPath?: string } {
  const assetId = actionAssetId(input.characterId, input.clipId);
  const rolled = input.registry.rollbackAsset({
    assetId,
    ...(input.targetVersionId === undefined ? {} : { targetVersionId: input.targetVersionId }),
    note: `动作片段回滚：${input.clipId}`,
  });
  if (!rolled.ok || rolled.entry === undefined) {
    return { ok: false, error: rolled.error ?? '回滚失败' };
  }
  const entry = rolled.entry;
  const activeVersionId = entry.activeVersionId;
  if (activeVersionId === null) return { ok: false, error: '回滚后没有激活版本' };
  const version = entry.versions.find((v) => v.versionId === activeVersionId);
  if (version === undefined) return { ok: false, error: `版本不存在：${activeVersionId}` };

  const manifest = readCharacterManifest(input.userDataDir, input.characterId);
  if (manifest === null) return { ok: false, error: `角色清单不存在：${input.characterId}` };

  const assetsDir = assertInside(
    input.userDataDir,
    join(characterDir(input.userDataDir, input.characterId), 'assets'),
  );
  mkdirSync(assetsDir, { recursive: true });
  const targetWebm = join(assetsDir, `${sanitizePoseId(input.clipId)}.webm`);
  if (!existsSync(version.snapshotPath)) {
    return { ok: false, error: `版本快照缺失：${version.snapshotPath}` };
  }
  copyFileSync(version.snapshotPath, targetWebm);
  const webmUrl = pathToFileURL(targetWebm).href;

  let touched = false;
  for (const action of manifest.actions) {
    const index = action.clips.findIndex((c) => c.clipId === input.clipId);
    if (index >= 0) {
      action.clips[index] = { ...action.clips[index]!, webmPath: webmUrl };
      touched = true;
    }
  }
  const ambientIndex = manifest.ambientPool.findIndex((c) => c.clipId === input.clipId);
  if (ambientIndex >= 0) {
    manifest.ambientPool[ambientIndex] = { ...manifest.ambientPool[ambientIndex]!, webmPath: webmUrl };
    touched = true;
  }
  if (!touched) return { ok: false, error: `片段不在清单里：${input.clipId}` };
  atomicWriteJson(
    characterManifestPath(input.userDataDir, input.characterId),
    PetAvatarManifestSchema.parse(manifest),
  );
  return { ok: true, versionId: activeVersionId, webmPath: targetWebm };
}

// ───────────────────────── V2-P2-11T：内置角色 → 可写副本 ─────────────────────────

/** 提升后的氛围动作槽位名（刻意用 ASCII，也刻意不与既有槽位重名）。 */
export const FORKED_AMBIENT_ACTION_STATE = 'ambient_pool';

/**
 * 把内置角色 fork 成 userData 下的**可写副本**（V2-P2-11T）。
 *
 * ── 为什么需要这一步 ──
 * 内置角色的清单**随包只读**（同名随包清单优先于 userData 版本）→ 往内置角色注册新动作
 * **不会被播**（11K 的设计约束，注册页签里如实提示过）。
 * 要让「注册动作 → 桌宠真的会播 → 资产版本与回滚」这条链能真跑起来，
 * 必须先有一个**清单可写**的角色副本 —— 这也是 11J 诚实边界②「未做整应用人工验收」的根因之一。
 *
 * ── 素材零复制（关键设计）──
 * 副本清单里的 webmPath **保持 `assets/...` 前缀**：渲染层 `pet-stage/main.ts:610` 会把
 * `assets/` 前缀改写成 `./assets/...`（相对 pet-stage.html），指向的仍是**随包素材**。
 * → 114 份 WebM **一个字节都不复制**：不占磁盘、不复制一份许可面、不产生两份素材真值。
 *   ★ 代价（如实标注）：副本**不是素材快照** —— 随包素材升级后副本会跟着变。
 *     这与 11J「注册进来的片段是快照语义」是两条不同语义，各自成立，不要混为一谈。
 *
 * ── 氛围池提升为正式动作位 ──
 * 随包清单的 `ambientPool` 是「空闲随机播」的氛围动作：**磁盘上有真素材，但没有正式动作位**。
 * fork 时可把它们提升为一个正式动作槽位（默认 `ambient_pool`）→ 可被**明确寻址**
 * （`listRegisteredActionClips` 可见、按 clipId 可反查 actionState、脚本可引用）。
 * ★ **不改既有槽位**：提升只**新增**一个槽位，内置角色原有的槽位语义与挑选概率**不变**。
 * ★ 契约事实：ambientPool 片段**没有** mirrorAllowed / loop / fps / playbackRate 字段，
 *   提升时必须补默认值；禁镜像靠**角色级一票否决**兜底（AND 语义，11B）。
 * ★ 权重换算：氛围权重 0..100 → 槽位权重 0..1（线性 /100），
 *   否则同槽位内的挑选概率会被整体放大 100 倍。
 */
export interface ForkBuiltinCharacterInput {
  userDataDir: string;
  /** 随包 assets 根目录（.../pet-stage/assets），与 character-registry 的 builtinAssetsDir 同源 */
  builtinAssetsDir: string;
  /** 被 fork 的内置角色（character-registry 的 BUILTIN_CHARACTERS 条目） */
  builtin: PetCharacter;
  /** 新角色 id（落 userData/pet-characters/<newId>） */
  newId: string;
  displayName?: string;
  /** 是否把氛围池提升为正式动作槽位（默认 true） */
  promoteAmbientToAction?: boolean;
}

export interface ForkBuiltinCharacterResult {
  ok: boolean;
  /** 失败原因（成功时为空串——始终有值，调用方不用判 undefined） */
  error: string;
  characterId: string;
  /** 副本角色清单绝对路径 */
  manifestPath: string;
  /** 副本里的动作槽位数 */
  actionCount: number;
  /** 副本里的片段总数（正式槽位 + 氛围池） */
  clipCount: number;
  /** 被提升为正式动作的氛围片段数 */
  promotedAmbientCount: number;
  /** 素材是否零复制（webmPath 仍指向随包 assets） */
  assetsShared: boolean;
}

export function forkBuiltinCharacter(input: ForkBuiltinCharacterInput): ForkBuiltinCharacterResult {
  const fail = (error: string): ForkBuiltinCharacterResult => ({
    ok: false,
    error,
    characterId: '',
    manifestPath: '',
    actionCount: 0,
    clipCount: 0,
    promotedAmbientCount: 0,
    assetsShared: true,
  });
  const newId = input.newId.trim();
  if (!CHARACTER_ID_RE.test(newId)) {
    return fail(`角色 id 不合法（只允许小写字母/数字/连字符，2–41 位）：${newId}`);
  }
  if (input.builtin.builtin !== true) return fail('只能 fork 内置角色');
  if (newId === input.builtin.id) return fail('副本 id 不能与内置角色 id 相同');

  // 读随包清单（内置角色的 manifestPath 是相对 pet-stage 的仓库视角路径）
  const rel = input.builtin.manifestPath.replace(/^\.\//, '').replace(/^assets\//, '');
  const sourcePath = join(input.builtinAssetsDir, rel);
  if (!existsSync(sourcePath)) return fail(`内置角色清单不存在：${sourcePath}`);
  const parsed = PetAvatarManifestSchema.safeParse(JSON.parse(readFileSync(sourcePath, 'utf8')) as unknown);
  if (!parsed.success) return fail(`内置角色清单校验失败：${input.builtin.id}`);
  const source = parsed.data;
  if (source.renderer !== 'webm-alpha') {
    return fail(`仅支持 webm-alpha 渲染器的角色（当前：${source.renderer}）`);
  }

  const metaPath = characterMetaPath(input.userDataDir, newId);
  const destManifestPath = characterManifestPath(input.userDataDir, newId);
  if (existsSync(metaPath) || existsSync(destManifestPath)) {
    return fail(`角色已存在：${newId}（fork 不覆盖已有角色）`);
  }

  // 构造副本清单：动作槽位原样继承，氛围池按需提升
  const actions: PetAvatarManifest['actions'] = source.actions.map((action) => ({
    actionState: action.actionState,
    clips: action.clips.map((clip) => ({ ...clip })),
  }));
  const existingClipIds = new Set(actions.flatMap((action) => action.clips.map((clip) => clip.clipId)));
  let promotedAmbientCount = 0;
  if (input.promoteAmbientToAction !== false) {
    const promoted = source.ambientPool
      .filter((clip) => !existingClipIds.has(clip.clipId))
      .map((clip): PetAvatarClip => ({
        clipId: clip.clipId,
        webmPath: clip.webmPath,
        // 氛围动作是一次性小动作，不循环（与「空闲随机播」的现状语义一致）
        loop: false,
        playbackRate: 1,
        fps: 24,
        // 氛围权重 0..100 → 槽位权重 0..1（线性换算，否则挑选概率被放大 100 倍）
        weight: Math.min(1, Math.max(0, clip.weight / 100)),
        kind: 'ONE_SHOT',
        // ★ **不擅自加片段级禁镜像**：镜像策略由角色级一票否决决定（AND 语义，11B）。
        //   随包小鲸顶层没有 mirrorAllowed（大肥鱼不是异色瞳角色，镜像不违反它的身份锁）→
        //   fork 不改变这一事实；若将来 fork 角色级为 false 的角色，AND 语义自动兜住所有片段。
        ...(clip.category === undefined ? {} : { category: clip.category }),
      }));
    if (promoted.length > 0) {
      actions.push({ actionState: FORKED_AMBIENT_ACTION_STATE, clips: promoted });
      promotedAmbientCount = promoted.length;
    }
  }

  const forked = PetAvatarManifestSchema.safeParse({
    ...source,
    petId: newId,
    actions,
    // 氛围池原样保留 → 空闲随机播的行为不变
    ambientPool: source.ambientPool.map((clip) => ({ ...clip })),
    scripts: source.scripts.map((script) => ({ ...script })),
  });
  if (!forked.success) {
    return fail(`副本清单校验失败：${forked.error.issues[0]?.message ?? '未知'}`);
  }
  atomicWriteJson(destManifestPath, forked.data);

  // 去重计数：提升的片段在「正式槽位」与「氛围池」各有一份引用（**同一素材的两个用途**，不是双写状态）
  const uniqueClipIds = new Set<string>();
  for (const action of forked.data.actions) {
    for (const clip of action.clips) uniqueClipIds.add(clip.clipId);
  }
  for (const clip of forked.data.ambientPool) uniqueClipIds.add(clip.clipId);
  const clipCount = uniqueClipIds.size;
  const character = PetCharacterSchema.parse({
    id: newId,
    displayName: input.displayName ?? `${input.builtin.displayName}·副本`,
    manifestPath: destManifestPath,
    personaPrompt: input.builtin.personaPrompt,
    voiceId: input.builtin.voiceId,
    voiceRatePercent: input.builtin.voiceRatePercent,
    voicePitchMul: input.builtin.voicePitchMul,
    packId: input.builtin.packId,
    actionCount: forked.data.actions.length,
    // 内置角色没有原声音轨；沿用其计数口径，不臆造音轨数
    audioClipCount: input.builtin.audioClipCount,
    anchorRatio: input.builtin.anchorRatio,
    // 权利口径随素材走：内置是 NC 素材 → 副本继续 NC，UI 仍不提供放开入口
    licenseScope: input.builtin.licenseScope,
    builtin: false,
    skins: [],
  });
  atomicWriteJson(metaPath, character);

  return {
    ok: true,
    error: '',
    characterId: newId,
    manifestPath: destManifestPath,
    actionCount: forked.data.actions.length,
    clipCount,
    promotedAmbientCount,
    assetsShared: true,
  };
}
