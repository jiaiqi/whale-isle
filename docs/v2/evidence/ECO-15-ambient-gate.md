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

## 遗留与后续

- **三条随包 manifest 未声明安静窗**：aboutme/crosspet/webm 资产包的动作条目缺省全时段——哪些动作适合深夜属于素材策划，不归代码层硬编码（AI-first）。
- **安静时段的「全局静音」**（23:00 后整链停）当前由睡眠模式覆盖；独立全局静音开关属 UI 设置项，不归本单。
