/**
 * 清单片段查找（V2-P2-11W）—— 在角色清单里**精确定位「那一条片段」**。
 *
 * ★ 为什么需要（修「点 A 播 B」）：
 *   既有 `pet:preview` 收到 `clipId` 后走的是「`renderer.play(slotAction)`」
 *   → 渲染器内部 `pickClip(entry.clips)` 在**槽位内按权重随机挑**
 *   → Owner 点 A、桌宠播 B（**预览等于无效**）。
 *   本模块把「找」与「播」分开：先精确找到这一条（含它归属的语义槽位），再播这一条。
 *
 * ★ 查找顺序（与 11U 的 `pet:preview-clip` 逐位一致）：
 *   ① 动作槽位 `actions[].clips[]` → 命中返回该片段 + 它的 `actionState`；
 *   ② 氛围池 `ambientPool[]`（不在任何槽位的片段）→ 命中返回 `toPlayableAmbientClip` 补齐后的片段；
 *   ③ 两处都没有 → 返回 `null`（**不猜、不假装**）。
 *
 * ★ 为什么命中时要带 `action`：
 *   `playClip(clip, action)` 会把片段**归属到语义槽位**（V2-P2-11E）——
 *   否则 `activeAction` 停留在旧值，醒来后 `safePlayAction('idle')` 会被「同动作短路」吃掉
 *   → 舞台卡在末帧回不到 idle。
 *
 * ★ 归属说明（诚实性，AGENTS.md §2.2）：
 *   dsh-pet 的「分类随机链」**不精确到条**（带文字的分类不参与随机链，见 REFERENCE-dsh-pet.md），
 *   「预览要精确到条」是**鲸屿自研增强**，**不是**移植 dsh-pet 的行为。
 */
import type { PetActionState, PetAvatarClip, PetAvatarManifest } from '@workbench/shared-protocol';
import { toPlayableAmbientClip } from './webm-renderer';

/** 命中结果：可播放片段 + 它归属的语义槽位（氛围片段无归属 → 省略） */
export interface ManifestClipHit {
  /** 可直接交给 `playClip` 的片段（槽位片段原样；氛围片段已补齐缺省字段） */
  clip: PetAvatarClip;
  /** 归属的语义槽位（用于把片段归属到槽位，保证醒来能回 idle） */
  action?: PetActionState;
}

/**
 * 在清单里精确定位一个片段。
 *
 * @param manifest 角色清单（`renderer.manifest`）
 * @param clipId 要找的片段 id
 * @returns 命中则返回片段（+ 归属槽位），未命中返回 `null`
 */
export function findManifestClip(manifest: PetAvatarManifest, clipId: string): ManifestClipHit | null {
  for (const action of manifest.actions) {
    const clip = action.clips.find((candidate) => candidate.clipId === clipId);
    if (clip !== undefined) return { clip, action: action.actionState };
  }
  const ambient = manifest.ambientPool.find((candidate) => candidate.clipId === clipId);
  if (ambient !== undefined) return { clip: toPlayableAmbientClip(ambient) };
  return null;
}
