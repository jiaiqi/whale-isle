/**
 * 动作提示词宿主（V2-P2-11N）——把 V2-P2-11I 的**提示词编译**搬进软件。
 *
 * ── 闭环位置 ──
 *   选动作 → **本文件**：编译主提示词 / 负面词 / 生成规格 / 参考图清单
 *        → 复制到外部平台生成 → 回软件处理段（11L）→ 审核 → 注册（11K）→ 桌宠播（11J）
 *
 * ── 纪律 ──
 *   1. **不重写提示词**：编译逻辑全部复用 11I 的既有纯函数
 *      （`buildPromptContext` / `compileActionPrompt` / `compileNegativePrompt` /
 *      `buildActionSpec` / `selectReferences`）——**同一份输出**，不另写一套近似实现；
 *   2. **参考图只收已批准的**：`buildReferenceRegistry` 已把被否决候选排除在登记表外，本宿主**不再放宽**；
 *   3. **清单状态如实透出**：清单仍是 `DRAFT_AWAITING_OWNER_RATINATION` 就写未冻结，不假装已是基线；
 *   4. **本宿主不发起任何生成调用**：只编译文本与列出参考图，零平台调用、零费用。
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ipcMain } from 'electron';
import {
  buildActionSpec,
  buildPromptContext,
  buildReferenceRegistry,
  compileActionPrompt,
  compileNegativePrompt,
  selectReferences,
  type XiaoxingActionItem,
  type XiaoxingActionList,
  type XiaoxingPromptContext,
} from './xiaoxing-prompt-export';

/** 仓内素材相对前缀 → 构建产物里的随包素材根（构建时整棵树拷过去） */
const REPO_ASSET_PREFIX = 'packages/pet-renderer/assets/';

/** 参考图视图（本机 file:// URL，渲染层可直接显示） */
export interface XiaoxingPromptReferenceView {
  id: string;
  usage: string;
  sha256: string;
  fileUrl: string;
}

/** 单个动作的提示词包 */
export interface XiaoxingActionPromptView {
  actionId: string;
  displayName: string;
  batch: string;
  kind: string;
  /** 清单状态（未冻结就如实透出） */
  listStatus: string;
  listStatusNote: string;
  /** 主提示词（贴进外部平台） */
  prompt: string;
  /** 独立负面提示词 */
  negative: string;
  /** 生成规格与验收基准 */
  spec: Record<string, unknown>;
  /** 适用参考图（**只含已批准的**） */
  references: XiaoxingPromptReferenceView[];
}

export interface XiaoxingActionPromptResponse {
  ok: boolean;
  view?: XiaoxingActionPromptView;
  error?: string;
}

export interface XiaoxingPromptHostOptions {
  /** 114 项动作清单（随包） */
  actionListPath: string;
  /** 资产溯源（参考图登记来源） */
  provenancePath: string;
  /** 随包素材根（构建产物里的 pet-stage/assets） */
  petAssetsRoot: string;
}

/** 仓内相对路径 → 构建产物里的绝对路径；不存在则如实返回 null */
export function resolveBundledAsset(petAssetsRoot: string, repoRelative: string): string | null {
  if (!repoRelative.startsWith(REPO_ASSET_PREFIX)) return null;
  const rel = repoRelative.slice(REPO_ASSET_PREFIX.length);
  if (rel === '' || rel.includes('..')) return null;
  const abs = join(petAssetsRoot, rel);
  return existsSync(abs) ? abs : null;
}

export class XiaoxingPromptHost {
  private cache: {
    list: XiaoxingActionList;
    ctx: XiaoxingPromptContext;
    byId: Map<string, XiaoxingActionItem>;
  } | null = null;

  constructor(private readonly options: XiaoxingPromptHostOptions) {}

  /** 读取并缓存清单 + 参考图登记（读不到就如实抛错，不返回空数据） */
  private load(): {
    list: XiaoxingActionList;
    ctx: XiaoxingPromptContext;
    byId: Map<string, XiaoxingActionItem>;
  } {
    if (this.cache !== null) return this.cache;
    if (!existsSync(this.options.actionListPath)) {
      throw new Error(`动作清单不存在：${this.options.actionListPath}`);
    }
    let list: XiaoxingActionList;
    try {
      list = JSON.parse(readFileSync(this.options.actionListPath, 'utf8')) as XiaoxingActionList;
    } catch (error) {
      throw new Error(`动作清单损坏：${(error as Error).message}`);
    }
    if (!Array.isArray(list.items) || list.items.length === 0) {
      throw new Error('动作清单没有条目');
    }
    let provenance: unknown = {};
    if (existsSync(this.options.provenancePath)) {
      try {
        provenance = JSON.parse(readFileSync(this.options.provenancePath, 'utf8'));
      } catch {
        provenance = {};
      }
    }
    const references = buildReferenceRegistry(provenance);
    const ctx = buildPromptContext(references, list.globalBaseline.identityLocks ?? []);
    const byId = new Map<string, XiaoxingActionItem>();
    for (const item of list.items) byId.set(item.actionId, item);
    this.cache = { list, ctx, byId };
    return this.cache;
  }

  /** 取某个动作的提示词包 */
  readActionPrompt(actionId: string): XiaoxingActionPromptResponse {
    const id = actionId.trim();
    if (id === '') return { ok: false, error: '缺少动作标识' };
    try {
      const { list, ctx, byId } = this.load();
      const item = byId.get(id);
      if (item === undefined) return { ok: false, error: `动作不在 114 项清单里：${id}` };
      const references = selectReferences(item, ctx).flatMap((ref) => {
        const abs = resolveBundledAsset(this.options.petAssetsRoot, ref.filePath);
        if (abs === null) return [];
        return [{
          id: ref.id,
          usage: ref.usage,
          sha256: ref.sha256,
          fileUrl: pathToFileURL(abs).href,
        }];
      });
      return {
        ok: true,
        view: {
          actionId: item.actionId,
          displayName: item.displayName,
          batch: item.batch,
          kind: item.kind,
          listStatus: list.status,
          listStatusNote: list.statusNote ?? '',
          prompt: compileActionPrompt(item, ctx),
          negative: compileNegativePrompt(ctx),
          spec: buildActionSpec(item, ctx, list),
          references,
        },
      };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }
}

/** 注册 IPC 通道（仓内既有范式：由 main/index.ts 调用） */
export function registerXiaoxingPromptIpc(options: XiaoxingPromptHostOptions): void {
  const host = new XiaoxingPromptHost(options);
  ipcMain.handle('pet:action-prompt', (_e, rawInput: unknown) => {
    const actionId = typeof rawInput === 'string'
      ? rawInput
      : String((rawInput as { actionId?: unknown } | null | undefined)?.actionId ?? '');
    return host.readActionPrompt(actionId);
  });
}