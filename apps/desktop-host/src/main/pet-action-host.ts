/**
 * 动作片段注册宿主（V2-P2-11K）：把 V2-P2-11J 的注册模块接进软件。
 *
 * ── 职责边界（不重复建设）──
 * 本模块只做**接线**：IPC 通道 + 视图装配 + 系统文件选择器。
 * 真正的注册 / 注销 / 回滚逻辑在 `pet-action-registration.ts`（已单测 + `[REAL-DEVICE]` E2E 验证），
 * 这里**不重写一遍**。
 *
 * ── 视图契约为什么放本模块而不是 shared-protocol ──
 * 本轮**不新增跨语言契约面**：这些 IPC 载荷只在「本仓 Electron 主进程 ↔ 中控台渲染层」之间流动，
 * 不出进程、不进 JSON Schema、也不给 Python/C# 侧校验。仓内既有先例即如此
 * （`plugin-host.ts` / `cdp-browser-engine.ts` 的本地 Zod 视图契约）。
 * 若日后这些载荷要跨语言，再上提到 `packages/shared-protocol` 并登记 `registry.ts`。
 *
 * ── 权利口径 ──
 * 注册进来的素材一律按**非商用**处理：`licenseScope` 默认 `DEV_ONLY_NON_COMMERCIAL`，
 * 权利三开关（商用 / 直播 / 再分发）默认 **false**。本模块**不提供**放开开关的入口 ——
 * 放开需要权利人授权 + 商标审查，属于人工决策，不能由 UI 一点就放。
 */
import { existsSync, readFileSync } from 'node:fs';
import { dialog, ipcMain } from 'electron';
import { z } from 'zod';
import { PetActionKindSchema, PetActionStateSchema, type PetActionState } from '@workbench/shared-protocol';
import { AssetRegistryV2 } from './asset-registry-v2';
import { BUILTIN_CHARACTERS } from './character-registry';
import { forkBuiltinCharacter } from './pet-action-registration';
import type { PetWindowManager } from './pet-window-manager';
import {
  actionAssetId,
  listRegisteredActionClips,
  registerActionClip,
  rollbackActionClip,
  unregisterActionClip,
} from './pet-action-registration';

/** 片段视图（渲染层直接消费）。 */
export const PetActionClipViewSchema = z.object({
  clipId: z.string(),
  placement: z.enum(['slot', 'ambient']),
  actionState: z.string().optional(),
  webmPath: z.string(),
  kind: z.string().optional(),
  weight: z.number(),
  category: z.string().optional(),
  segmentRole: z.string().optional(),
  /** 已登记的资产版本数（无资产登记时为 0） */
  versionCount: z.number().int().nonnegative(),
  /** 当前激活的资产版本 id（无则 undefined） */
  activeVersionId: z.string().optional(),
});
export type PetActionClipView = z.infer<typeof PetActionClipViewSchema>;

/* ── V2-P2-11T：内置角色 fork 为可写副本（本地 Zod 视图契约）── */
/**
 * fork 请求（渲染层 → 主进程）。
 *
 * ★ 为什么用**主进程本地 Zod**而不是上提 shared-protocol：
 *   本载荷只在「本仓 Electron 主进程 ↔ 中控台渲染层」之间流动，不出进程、不进 JSON Schema、
 *   也不给 Python/C# 侧校验 —— 与 `pet-action-host.ts` 既有视图契约同一口径（11K 已论证）。
 *   真正跨语言的事实源是**角色清单本身**（`PetAvatarManifestSchema`，写在 shared-protocol），
 *   fork 产物会用它校验后再落盘。
 */
export const PetCharacterForkRequestSchema = z.object({
  /** 被 fork 的内置角色 id */
  builtinId: z.string().min(1),
  /** 新角色 id（落 userData/pet-characters/<newId>） */
  newId: z.string().min(1),
  /** 显示名（缺省用内置角色显示名 + 「·副本」） */
  displayName: z.string().min(1).optional(),
  /** 是否把氛围池提升为正式动作槽位（默认 true） */
  promoteAmbientToAction: z.boolean().default(true),
});
export type PetCharacterForkRequest = z.infer<typeof PetCharacterForkRequestSchema>;

/** fork 响应（主进程 → 渲染层）。 */
export const PetCharacterForkResponseSchema = z.object({
  ok: z.boolean(),
  error: z.string().default(''),
  characterId: z.string().default(''),
  /** 副本角色清单绝对路径 */
  manifestPath: z.string().default(''),
  /** 副本里的动作槽位数 */
  actionCount: z.number().int().nonnegative().default(0),
  /** 副本里的片段总数（正式槽位 + 氛围池） */
  clipCount: z.number().int().nonnegative().default(0),
  /** 被提升为正式动作的氛围片段数 */
  promotedAmbientCount: z.number().int().nonnegative().default(0),
  /** 素材是否零复制（webmPath 仍指向随包 assets） */
  assetsShared: z.boolean().default(true),
});
export type PetCharacterForkResponse = z.infer<typeof PetCharacterForkResponseSchema>;

/* ── V2-P2-11U：精确预览某角色的某一条片段（本地 Zod 视图契约）── */
/**
 * 预览请求（渲染层 → 主进程）。
 *
 * ★ 与既有 `pets:preview` 的区别：那条是**全窗广播**（让所有桌宠做同一个动作），
 *   本条**精确指向某个角色**：只有那个角色的桌宠窗口会播，且播的是**指定的那一条**片段。
 */
export const PetPreviewClipRequestSchema = z.object({
  /** 要预览的角色 id（副本角色用它自己的 id） */
  characterId: z.string().min(1),
  /** 要预览的片段 id（清单里的 clipId） */
  clipId: z.string().min(1),
});
export type PetPreviewClipRequest = z.infer<typeof PetPreviewClipRequestSchema>;

/** 预览响应（主进程 → 渲染层）。 */
export const PetPreviewClipResponseSchema = z.object({
  ok: z.boolean(),
  error: z.string().default(''),
  /** 是否精确命中了该角色的窗口（false = 该角色的桌宠窗口没开，如实告知，不静默） */
  dispatched: z.boolean().default(false),
});
export type PetPreviewClipResponse = z.infer<typeof PetPreviewClipResponseSchema>;

/** 注册入参（渲染层 → 主进程）。 */
export const PetActionClipImportRequestSchema = z.object({
  characterId: z.string().min(1),
  actionId: z.string().min(1),
  placement: z.enum(['slot', 'ambient']),
  actionState: PetActionStateSchema.optional(),
  sourceFilePath: z.string().min(1),
  kind: PetActionKindSchema.optional(),
  category: z.string().optional(),
  weight: z.number().optional(),
  segmentRole: z.enum(['start', 'loop', 'end']).optional(),
  fps: z.number().optional(),
});
export type PetActionClipImportRequest = z.infer<typeof PetActionClipImportRequestSchema>;

/** 动作清单条目（114 项 SSOT 的精简视图，只带注册需要的字段）。 */
export interface PetActionCatalogItem {
  actionId: string;
  displayName: string;
  placement: 'slot' | 'ambient';
  /** 语义槽位（**已过真实契约** PetActionStateSchema，非法值在读取时即被丢弃） */
  actionState?: PetActionState;
  kind?: string;
  category?: string;
  weight?: number;
}

/** 清单目录响应。 */
export interface PetActionCatalogResponse {
  ok: boolean;
  items: PetActionCatalogItem[];
  /** 语义槽位全集（**取自契约** `PetActionStateSchema`，不在渲染层另写一份） */
  slots: string[];
  /** 清单状态（如实透传：当前是 DRAFT_AWAITING_OWNER_RATIFICATION） */
  status: string;
  statusNote: string;
  error?: string;
}

/** 操作响应（注册 / 注销 / 回滚）。 */
export interface PetActionMutationResponse {
  ok: boolean;
  error?: string;
  versionId?: string;
  sha256?: string;
  webmPath?: string;
}

/** 片段列表响应。 */
export interface PetActionClipListResponse {
  ok: boolean;
  characterId: string;
  clips: PetActionClipView[];
  error?: string;
}

interface ActionListFile {
  status?: string;
  statusNote?: string;
  items?: Array<{
    actionId?: string;
    displayName?: string;
    placement?: string;
    actionState?: string | null;
    kind?: string;
    category?: string | null;
    weight?: number;
  }>;
}

/**
 * 读取动作清单目录（114 项 SSOT 的精简视图）。
 *
 * 清单文件缺失时**如实返回错误**，不静默给空数组 —— 空数组会被误读成「没有动作」。
 */
export function readActionCatalog(actionListPath: string): PetActionCatalogResponse {
  if (!existsSync(actionListPath)) {
    return { ok: false, items: [], slots: [...PetActionStateSchema.options], status: '', statusNote: '', error: `动作清单不存在：${actionListPath}` };
  }
  let parsed: ActionListFile;
  try {
    parsed = JSON.parse(readFileSync(actionListPath, 'utf8')) as ActionListFile;
  } catch (error) {
    return {
      ok: false,
      items: [],
      slots: [...PetActionStateSchema.options],
      status: '',
      statusNote: '',
      error: `动作清单解析失败：${error instanceof Error ? error.message : String(error)}`,
    };
  }
  const items: PetActionCatalogItem[] = [];
  for (const item of parsed.items ?? []) {
    if (item.actionId === undefined) continue;
    const placement = item.placement === 'ambient' ? 'ambient' : 'slot';
    // 语义槽位必须过**真实契约**：清单里的槽位名不是随便什么字符串都能进清单
    const slot = item.actionState === null || item.actionState === undefined
      ? undefined
      : PetActionStateSchema.safeParse(item.actionState);
    items.push({
      actionId: item.actionId,
      displayName: item.displayName ?? item.actionId,
      placement,
      ...(slot?.success === true ? { actionState: slot.data } : {}),
      ...(item.kind === undefined ? {} : { kind: item.kind }),
      ...(item.category === null || item.category === undefined ? {} : { category: item.category }),
      ...(item.weight === undefined ? {} : { weight: item.weight }),
    });
  }
  return {
    ok: true,
    items,
    slots: [...PetActionStateSchema.options],
    status: parsed.status ?? '',
    statusNote: parsed.statusNote ?? '',
  };
}

/**
 * 注册动作片段的宿主接线。
 *
 * @param options.userDataDir   角色目录根（`userData/pet-characters`）
 * @param options.actionListPath 动作清单 SSOT 路径（114 项）
 */
export function registerPetActionIpc(options: {
  userDataDir: string;
  actionListPath: string;
  /** 随包 assets 根目录（.../pet-stage/assets）；fork 内置角色时读它的清单 */
  builtinAssetsDir: string;
  /**
   * 桌宠窗口管理器（V2-P2-11U：精确预览要用它找到「那个角色」的窗口）。
   *
   * ★ 传**取值函数**而不是实例：注册本宿主时窗口管理器还没建好（`new PetWindowManager` 在其后），
   *   取值函数让 IPC 在**调用时**才求值，避开初始化顺序。
   */
  petWindows?: () => PetWindowManager | null;
}): void {
  const registry = (): AssetRegistryV2 => new AssetRegistryV2({ userDataDir: options.userDataDir });

  ipcMain.handle('pet:action-catalog', (): PetActionCatalogResponse => readActionCatalog(options.actionListPath));

  ipcMain.handle('pet:action-clips', (_event, characterId: string): PetActionClipListResponse => {
    const id = String(characterId ?? '');
    if (id === '') return { ok: false, characterId: id, clips: [], error: '缺少角色 id' };
    try {
      const assetRegistry = registry();
      const clips = listRegisteredActionClips(options.userDataDir, id).map((clip): PetActionClipView => {
        const entry = assetRegistry.getAsset(actionAssetId(id, clip.clipId));
        return {
          clipId: clip.clipId,
          placement: clip.placement,
          ...(clip.actionState === undefined ? {} : { actionState: clip.actionState }),
          webmPath: clip.webmPath,
          ...(clip.kind === undefined ? {} : { kind: clip.kind }),
          weight: clip.weight,
          ...(clip.category === undefined ? {} : { category: clip.category }),
          ...(clip.segmentRole === undefined ? {} : { segmentRole: clip.segmentRole }),
          versionCount: entry?.versions.length ?? 0,
          ...(entry === null || entry.activeVersionId === null ? {} : { activeVersionId: entry.activeVersionId }),
        };
      });
      return { ok: true, characterId: id, clips };
    } catch (error) {
      return {
        ok: false,
        characterId: id,
        clips: [],
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  ipcMain.handle('pet:action-clip-import', (_event, raw: unknown): PetActionMutationResponse => {
    const parsed = PetActionClipImportRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: `注册入参不合法：${parsed.error.issues[0]?.message ?? '未知'}` };
    }
    const input = parsed.data;
    try {
      const result = registerActionClip({
        userDataDir: options.userDataDir,
        characterId: input.characterId,
        actionId: input.actionId,
        placement: input.placement,
        ...(input.actionState === undefined ? {} : { actionState: input.actionState }),
        sourceWebmPath: input.sourceFilePath,
        ...(input.kind === undefined ? {} : { kind: input.kind }),
        ...(input.category === undefined ? {} : { category: input.category }),
        ...(input.weight === undefined ? {} : { weight: input.weight }),
        ...(input.segmentRole === undefined ? {} : { segmentRole: input.segmentRole }),
        ...(input.fps === undefined ? {} : { fps: input.fps }),
      }, { registry: registry() });
      if (!result.ok) return { ok: false, error: result.error ?? '注册失败' };
      return {
        ok: true,
        versionId: result.versionId ?? '',
        sha256: result.sha256,
        webmPath: result.webmPath,
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });

  ipcMain.handle(
    'pet:action-clip-unregister',
    (_event, raw: unknown): PetActionMutationResponse => {
      const parsed = z.object({ characterId: z.string().min(1), clipId: z.string().min(1) }).safeParse(raw);
      if (!parsed.success) return { ok: false, error: '注销入参不合法' };
      try {
        const result = unregisterActionClip({
          userDataDir: options.userDataDir,
          characterId: parsed.data.characterId,
          clipId: parsed.data.clipId,
        });
        return result.ok ? { ok: true, webmPath: result.webmPath ?? '' } : { ok: false, error: result.error };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
  );

  ipcMain.handle(
    'pet:action-clip-rollback',
    (_event, raw: unknown): PetActionMutationResponse => {
      const parsed = z.object({ characterId: z.string().min(1), clipId: z.string().min(1) }).safeParse(raw);
      if (!parsed.success) return { ok: false, error: '回滚入参不合法' };
      try {
        const result = rollbackActionClip({
          userDataDir: options.userDataDir,
          characterId: parsed.data.characterId,
          clipId: parsed.data.clipId,
          registry: registry(),
        });
        return result.ok
          ? { ok: true, versionId: result.versionId ?? '', webmPath: result.webmPath ?? '' }
          : { ok: false, error: result.error };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
  );

  // 系统文件选择器（渲染层拿不到本地路径，必须由主进程弹窗）
  ipcMain.handle('pet:action-pick-video', async (): Promise<{ ok: boolean; path?: string }> => {
    const result = await dialog.showOpenDialog({
      title: '选择处理好的 WebM 片段',
      properties: ['openFile'],
      filters: [
        { name: 'WebM 视频', extensions: ['webm'] },
        { name: '全部文件', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return { ok: false };
    return { ok: true, path: result.filePaths[0] };
  });

  // ── V2-P2-11T：把内置角色 fork 成 userData 下的可写副本 ──
  // 内置角色的清单随包只读 → 往内置角色注册动作不会被播。fork 出一份清单可写的副本，
  // 「注册动作 → 桌宠真的会播 → 版本回滚」这条链才有容器可用。
  ipcMain.handle('pet:character-fork', (_event, raw: unknown): PetCharacterForkResponse => {
    const parsed = PetCharacterForkRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: `参数不合法：${parsed.error.issues[0]?.message ?? '未知'}`, characterId: '', manifestPath: '', actionCount: 0, clipCount: 0, promotedAmbientCount: 0, assetsShared: true };
    }
    const request = parsed.data;
    const builtin = BUILTIN_CHARACTERS.find((item) => item.id === request.builtinId);
    if (builtin === undefined) {
      return { ok: false, error: `内置角色不存在：${request.builtinId}`, characterId: '', manifestPath: '', actionCount: 0, clipCount: 0, promotedAmbientCount: 0, assetsShared: true };
    }
    try {
      return forkBuiltinCharacter({
        userDataDir: options.userDataDir,
        builtinAssetsDir: options.builtinAssetsDir,
        builtin,
        newId: request.newId,
        ...(request.displayName === undefined ? {} : { displayName: request.displayName }),
        promoteAmbientToAction: request.promoteAmbientToAction,
      });
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error), characterId: '', manifestPath: '', actionCount: 0, clipCount: 0, promotedAmbientCount: 0, assetsShared: true };
    }
  });

  // ── V2-P2-11U：精确预览「某个角色的某一条片段」 ──
  // 既有 `pets:preview` 是全窗广播（所有桌宠做同一个动作）；预览某条片段必须精确：
  // 只发给那个角色的窗口，且由窗口侧**播指定的那一条**（不是槽位内随机挑）。
  ipcMain.handle('pet:preview-clip', (_event, raw: unknown): PetPreviewClipResponse => {
    const parsed = PetPreviewClipRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: `参数不合法：${parsed.error.issues[0]?.message ?? '未知'}`, dispatched: false };
    }
    const manager = options.petWindows?.() ?? null;
    if (manager === null) {
      return { ok: false, error: '桌宠窗口管理器未就绪', dispatched: false };
    }
    const window = manager.findByCharacterId(parsed.data.characterId);
    if (window === null) {
      return {
        ok: false,
        error: `角色「${parsed.data.characterId}」的桌宠窗口未打开——请先在角色列表选中它再预览`,
        dispatched: false,
      };
    }
    window.send('pet:preview-clip', {
      characterId: parsed.data.characterId,
      clipId: parsed.data.clipId,
    });
    return { ok: true, error: '', dispatched: true };
  });
}
