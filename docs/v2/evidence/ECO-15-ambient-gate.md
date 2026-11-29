# ECO-15 决策声明与实施记录：氛围动作放行 + 动作池契约

> 工单：`ECO-15`（owner 2026-11-28 拍板立项）
> 基线：`feat/whale-isle-v2` @ ECO-14 之后（主工作区，与并行会话 V2-P2-11D 共存）
> 工作区：主工作区（owner 已授权主线推进）

## 决策声明（AGENTS §2.1）

**采用什么**：把 pet-stage `ambientLoop` 里**散装的前置校验**集中成一个放行门纯函数 `gateAmbientAction`（pet-renderer/ambient-gate.ts，零 DOM 零时钟依赖，now/状态全部显式传入）——决策与执行分离（同 `ended.ts` 先例）。契约先行：池条目扩展 `quietStartMinute/quietEndMinute`（每条动作自带安静窗，左闭右开支持跨午夜），`AmbientGateDecision` 契约（`allowed + reason`）。`filterAmbientClips` 加条目级安静窗过滤（窗内整条剔除，不只降权）。目录条目 `native:whale:ambient-action` 转 present（PACK 03 最后一个缺口）。

**不采用什么**：① **门绝不回答「播哪条」**——选择仍归 pickAmbient / pickWeightedDistinct / pickBalanceClipId / pickIdleMix 既有职责，返回值只有 `allowed + reason` 两个字段（AI-first 红线的显式化：spec 断言返回键集合）；② 不重写既有氛围链——pickAmbient/冷却表/三餐/节日/季节过滤全部保留，门只做「现在能不能播」的前置校验；③ 条目安静窗**不做降权只做剔除**——安静时段「偶发降权后仍可能播」等于没守；④ per-action 冷却不进门（条目级冷却在选择层判定，门只拦「本轮整体是否放行」——门级传 `coolingDown: false` 并注释说明）。

**为什么**：PACK 03 的 `native:whale:ambient-action` 是最后一个 optional 缺口；且 ambientLoop 里七条散装 if 与执行逻辑纠缠，语义测试不可能——集中成纯函数后每条规则可独立断言。

**验证路径**：① 门 14 用例（每条拒绝原因 + 跨午夜安静窗 + 左闭右开端点 + AI-first 两断言）；② filter 安静窗 3 用例（含跨午夜与右端点）；③ 目录 PACK 03 optional 转 present；④ 完整 `pnpm verify:gate`。

**预算边界**：业务源码 7 个文件（契约 index.ts、ambient-gate.ts 新、ambient-gate.spec 新、ambient-filter.ts、pet-stage/main.ts、catalog native-registry.ts/packs.spec.ts），符合 ≤8。

**失败回退方案**：池条目新字段全可选（旧 manifest 零影响）；门是新增文件；main.ts 的 gate 调用可整体 revert 回散装 if；`ambient-action` 目录条目删除即回 missing。

## 实现明细

| 文件 | 改动 |
| --- | --- |
| `packages/shared-protocol/src/index.ts` | 池条目 + `quietStartMinute/quietEndMinute`（可选）；`AmbientGateDecisionSchema`（allowed + reason） |
| `packages/pet-renderer/src/ambient-gate.ts`（新） | `gateAmbientAction`：渲染器就绪 → 睡眠 → 省电 → 剧本独占 → 预览 → 空闲窗 → 冷却 → 池空 → 条目安静窗（跨午夜支持），首拒即返 |
| `apps/desktop-host/src/renderer/pet-stage/main.ts` | ambientLoop 开头散装 if 换一次 gate 调用 |
| `apps/desktop-host/src/renderer/pet-stage/ambient-filter.ts` | `AmbientClipLike` 加安静窗字段；候选过滤整条剔除 |
| `packages/ecosystem-catalog/src/native-registry.ts` | `ambient-action` 条目（PACK 03 optional → present） |
| 2 个 spec（新/扩） | gate 14 + filter 3 用例 |

## 安装语义与 AI-first 红线的落点

- **门是判定不是策略**：spec 断言返回键集合恰为 `['allowed','reason']`，且同输入三次调用结果逐字相同——门没有任何「偏好」可表达。
- **剧本独占是输入不是决策**：`scriptActive` 由宿主传入（V2-P2-11E 的既有纪律），门不改优先级关系。
- **`resume` 式安静窗支持跨午夜**：`start <= end` 普通窗 / `start > end` 跨午夜，左闭右开端点各有断言。

## 验证

**`[SIMULATION]` 已通过（2026-11-28）**：

```
ambient-gate.spec        → 14/14（每条拒绝原因 + 跨午夜 + 端点 + AI-first 两断言）
ambient-filter.spec      → 17/17（含安静窗 3 用例）
catalog 全量             → 126/126（PACK 03 optional ambient-action 转 present）
pnpm typecheck           → 零错误
pnpm verify:gate         → 8 过 / 0 跳过
ambient-gate.ts 分支     → 100/100/100/100
```

**本次完整门禁同时关闭 ECO-14 的 `--no-verify` 待办**：本树含 ECO-14 全部改动且 `verify:gate` 8/8 全绿——并行会话 vitest 竞争已消退（全仓跑通无假失败）。

**`[REAL-DEVICE]` 待人工验收**（并入 ECO-ACCEPTANCE-CHECKLIST.md A 节）：真实客户端桌宠空闲 30s 触发氛围动作、深夜安静窗不弹、剧本播放中氛围不抢台、主人交互后冷却期不播。

## 复评记录（2026-11-29 · V2-P2-11V）

> **本节记录对 ECO-15 既有决策的一次推翻**，按 AGENTS.md §2.4 文档同步铁律留档。

### 推翻的是什么

ECO-15 把 pet-stage `ambientLoop` 的散装前置校验集中成纯函数 `gateAmbientAction`，其判定顺序为：
**渲染器未就绪 → 睡眠 → 省电 → 剧本独占 → 预览 → 空闲窗 → 冷却 → 池空 → 条目安静窗**（首拒即返）。
其中「**省电模式 → 拒绝**」这一条，本节把它**去掉了**。

### 为什么必须推翻（不是优化，是修结构性互斥）

「省电」与「空闲窗」是**两道用不同基准时钟的门**，却用了**同一个 30s 阈值**：

| 门 | 判据 | 基准时钟 | 宿主侧数据源 |
| --- | --- | --- | --- |
| 省电 | `powerSaver` | `lastActivityAt` | 鼠标 / 窗口活动（mouseenter、点击、拖拽、自驾事件） |
| 空闲窗 | `msSinceLastEvent` | `lastEventAt` | 外部事件（弹幕、游戏回执、语音、状态、气泡） |

两者**不是同一个时钟**。在「主人离开工位、鼠标不动、也没新弹幕」这一最典型的空闲场景里：

1. `lastActivityAt` 比 `lastEventAt` 更早陈旧 → **省电先到期**；
2. 省电排在空闲窗**之前**（首拒即返）→ 门**根本走不到空闲窗判定**；
3. 结果：**氛围链永远不触发**。

实测证据（V2-P2-11V 的 E2E 诊断，`dataset.ambientGate`）：

```
DIAG-GATE 省电模式：暂停氛围链 | srcs: ["./assets/blue-whale-maid/待机呼吸休闲.webm"]
```

门停在「省电模式」，空闲窗判定从未被执行。

### 为什么这条否决本身就不合理

1. **省电的真实语义是「降帧省电」，不是「不许有动作」**：它在宿主侧的唯一渲染效果是
   `CanvasSpriteSurface` 的帧率节流（`pet-stage/main.ts` 的 `powerSaver && now - lastDrawAt < 1000/30`）——
   而**随包小鲸是 `webm-alpha` 渲染器**，根本不走这条 canvas 降帧路径。
   → 对 webm 角色而言，这道否决**一点省电收益都没有**，纯粹掐死内容。
2. **该否决并非 ECO-15 引入**：ECO-15 之前的散装写法就是
   `if (shouldBlockWhileAsleep(interaction, 'ambient') || powerSaver) return;`——同样先判省电、同样互斥。
   ECO-15 只是**忠实重构**（决策声明里写明「不重写既有氛围链」）。
   → 它是一条**从 T-M5-16 时代就存在、且从未被验证过**的规则（webm 角色的氛围链历史上从未通过）。
3. **它挡住的正是本仓要交付的功能**：11T 把 75 个氛围片段提升为正式槽位 `ambient_pool`、
   11U 加了手动预览入口，都是为了让这些片段**真的能被播**；
   而 11V 的实测证明：只要这道否决在，**空闲链在真实使用中永不触发**。

### 推翻后的语义

- **省电不再一票否决氛围链**（`powerSaver` 字段与入参形状**保留**，向后兼容，既有调用方零改动）。
- 省电的**降帧效果一字未动**（`CanvasSpriteSurface` 节流、`showGlyphs` 的省电关闭均保留）。
- **其余每一条判定逐位不变**：睡眠 / 剧本独占 / 预览占用 / 空闲窗 / 冷却 / 池空 / 条目安静窗。
  单测补了反向断言（省电为 true 时，空闲窗/冷却/池空/睡眠/剧本/预览**仍各自拒**）——
  证明这是「去掉一条否决」，不是「放行一切」。

### Owner 追认（2026-11-29）

**Owner 已明确追认本次推翻，保持现状**（原话：「认可推翻，保持现状」）。

- → 「省电**不再一票否决**氛围链」的语义**正式生效**，不再是「实施在先、待追认」的悬置状态；
- → 回退通道**继续保留**（恢复 `packages/pet-renderer/src/ambient-gate.ts` 里那 **1 处 `if`** 即可），
  但**当前无回退计划**；
- → 本次追认**只针对「省电不再否决内容」这一条**，**不改 ECO-15 的其余任何一条判定**
  （睡眠 / 剧本独占 / 预览占用 / 空闲窗 / 冷却 / 池空 / 条目安静窗**逐位不变**）；
- → 省电的**降帧效果仍一字未动**（`CanvasSpriteSurface` 节流、`showGlyphs` 的省电关闭均保留）。

### 本次复评未做（留给后续）

- **省电与氛围链的「降频」关系**：更理想的做法是省电期间**降低**氛围链频率而非完全放行。
  本次只做「不再否决」，**未做频率联动**（属另一刀，未立项）。
- **既有 `pet:preview` 的同源缺陷**（「挑中一条却播槽位」）**未修**——
  与 V2-P2-11U 的决策一致（sprite-sheet 体系与验收台有既有调用方），留待后续单独一刀。

## 遗留与后续

- **三条随包 manifest 未声明安静窗**：aboutme/crosspet/webm 资产包的动作条目缺省全时段——哪些动作适合深夜属于素材策划，不归代码层硬编码（AI-first）。
- **安静时段的「全局静音」**（23:00 后整链停）当前由睡眠模式覆盖；独立全局静音开关属 UI 设置项，不归本单。
