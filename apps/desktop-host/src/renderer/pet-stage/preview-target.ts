/**
 * 预览目标判定（V2-P2-11Z）—— 纯函数，零 DOM 零 IPC。
 *
 * ★ 背景（真实缺陷）：
 *   角色切换在渲染层是**异步重载**（`void loadCharacterManifest(character.id)`）：
 *   切完角色到清单就绪之间有一段窗口期，渲染层仍持**旧角色**的清单。
 *   此时若收到预览请求：
 *     · 新角色的 clipId 在旧清单里不存在 → 精确定位落空 → **回落播槽位** →
 *       **桌宠播了旧角色的动作**（Owner 看到的是「刚切过去的小鲸在动大肥鱼的待机」）。
 *
 * ★ 本模块只回答一个问题：**这条预览请求现在能播，还是要等角色就绪？**
 *   它**不决定播哪一条**（那是 `findManifestClip` 的职责）。
 *
 * ★ 归属说明（诚实性）：dsh-pet 没有这一层；「切角色期间预览要等就绪」是**鲸屿自研**。
 */

/** 一条预览请求（主进程广播的 payload 形状） */
export interface PreviewRequest {
  /** 动作槽位（既有语义） */
  action: string;
  /** 片段 id（`null` = 按槽位播） */
  clipId: string | null;
  /**
   * 请求方期望的**角色 id**（V2-P2-11Z 新增的可选字段）。
   *
   * ★ 为什么是可选：既有的 `pet:preview` 有两个发送方 ——
   *   ① `pets:preview`（全窗广播，主进程知道当前选中角色 → **带** characterId）；
   *   ② `pet-control-host` 的「让某个桌宠做某个动作」（发给指定 agent，**不带**）。
   *   不带 = 不做角色一致性校验（**向后兼容**，行为逐位不变）。
   */
  characterId?: string;
}

/** 判定结果 */
export interface PreviewTargetDecision {
  /** 现在就播（渲染层继续走既有的「定位 → 播那一条」逻辑） */
  play: boolean;
  /** 挂起，等该角色的清单就绪后再重放 */
  pending: boolean;
  /** 如实的原因（进日志 / 可观测） */
  reason: string;
}

/**
 * 判定一条预览请求现在能不能播。
 *
 * @param request                  预览请求
 * @param manifestReadyCharacterId 渲染层**当前已加载清单**归属的角色 id（`null` = 还没加载过任何清单）
 */
export function resolvePreviewTarget(
  request: PreviewRequest,
  manifestReadyCharacterId: string | null,
): PreviewTargetDecision {
  // 未带角色 id → 不校验（既有调用方的行为逐位不变）
  if (request.characterId === undefined) {
    return { play: true, pending: false, reason: '未指定角色，按既有语义直接播' };
  }
  // 渲染层还没加载过任何清单 → 一切都得等
  if (manifestReadyCharacterId === null) {
    return { play: false, pending: true, reason: '清单尚未就绪，等待角色加载完成' };
  }
  if (request.characterId === manifestReadyCharacterId) {
    return { play: true, pending: false, reason: '角色已就绪，直接播' };
  }
  // ★ 角色还没切过来 → **挂起**，绝不拿旧角色的清单去定位（那会播错角色）
  return {
    play: false,
    pending: true,
    reason: `角色尚未就绪（当前 ${manifestReadyCharacterId} → 期望 ${request.characterId}），等待切换完成`,
  };
}

/** 挂起队列上限（防止角色一直切不过来时无限堆积） */
export const MAX_PENDING_PREVIEWS = 4;

/**
 * 清理挂起队列：丢掉**已经不是**当前角色要的请求（角色又切走了）。
 *
 * @param pending          挂起队列
 * @param manifestReadyCharacterId 当前已就绪的角色 id
 */
export function prunePendingPreviews(
  pending: readonly PreviewRequest[],
  manifestReadyCharacterId: string | null,
): PreviewRequest[] {
  return pending.filter((request) =>
    request.characterId === undefined || request.characterId === manifestReadyCharacterId,
  );
}
