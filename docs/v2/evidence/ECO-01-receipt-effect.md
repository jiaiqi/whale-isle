# ECO-01 决策声明与实施记录：效果语义回执

> 工单：`ECO-01`（对应 `EXTERNAL-FUSION-I-atomic-tickets.md` §阶段 0）
> 基线：`566c7d2`（主工作区 `feat/whale-isle-v2`，2026-11-28）
> worktree：`/Users/jiaqi/Documents/vibe/ai-vtuber-workbench-eco01`，分支 `feat/eco-01-receipt-effect`

## 决策声明（AGENTS §2.1）

**采用什么**：把「调用成功但真实状态零进展」这件事，从提示层的重复计数上移到回执层的一个并列维度 `effect`。判定只读回执文本本身——依据 BWF 真实措辞归纳出的三组特征（有效果带数量、空结果带「没有…」、界面开合无产出），不额外发 `get_state`（自治循环每步多一次大文本读取的代价不可接受）。核心语义复用鲸屿自家 `mods/terraria-bridge/ActionController.cs:297`「无世界变更可断言 → 如实 UNCERTAIN 而非假报 COMPLETED」的先例，以及 `KnowledgeHost.execute` 的 `stateChanged / suspicious` 思路，但落地形态更轻。

**不采用什么**：① 不把所有空结果改判为失败——「原本已满足」不是错误，误判会诱导模型重复尝试；② 不改 `COMPLETED | FAILED | UNCERTAIN` 三态本身，`effect` 是并列维度，避免破坏 90%+ 覆盖的既有回执单测与跨语言契约；③ 不在自治循环里加 `get_state` 前后比对（`KnowledgeHost` 那条路只放行 4 个工具、每步多一次大读取，不适合高频循环）；④ 不引入任何玩法规则树。

**为什么**：`ab2fa22` 之后 13 个提交里 10 个在提示层打补丁，`adapter.ts:119` 的空结果 `COMPLETED` 兜底始终未动。提示层只能「提醒模型注意重复」，无法让失败记忆不被误清空——根因在执行层。

**验证路径**：先用真机现场原文（夏 26 `clear_area` 空区域、夏 27 书商摊 `interact×11`、浇水 0 株待浇）写回归，确认单次动作不误报；再跑 `game-bridge-mcp` 全量单测、`pnpm typecheck`、`pnpm verify:gate`。

**预算边界**：业务源码 4 个文件 + 1 个新 spec，符合单工单 ≤8 文件。

**失败回退方案**：`effect` 为可选字段，revert 本单即回到现状；`llm-planner` 的清空条件用 `effect !== 'no-effect'` 包裹，字段缺失时行为与旧版完全一致。

## 效果判定规则

从回执文本（已 `humanizeBwfReceipt` 归一）判定，优先级从上到下：

| effect | 判定条件 | 依据 |
| --- | --- | --- |
| `no-effect` | 命中「界面开合」白名单：`已关闭界面` / `关闭了…界面` | 夏 27 书商摊：`close_menu` 10 次不推进游戏时间 |
| `already-satisfied` | 命中「没有…」类空结果：`没有需要浇水` / `没有可收获` / `没有可清理` / `没有更多可开垦` / `没有未读信件` / `没有符合` | 夏 26 `clear_area`「成功：区域内没有可以清理的东西」 |
| `verified-change` | 命中带数量的产出：`浇了 N` / `收获 N` / `种下了 N` / `开垦了 N` / `买了 … xN` / `放了 … xN` | 真机回执原文 |
| `not-applicable` | 只读工具（`get_state` / `list_chests` / `map_info` / `gift_info` / `bundle_info` / `read_guide` 等） | 读操作不产生状态变更，不该被判无效果 |
| `unknown` | 其余（含空文本、无法归纳的措辞） | 不猜；`unknown` 不清空失败记忆也不累积 |

**关键边界**：`no-effect` 与 `already-satisfied` 都是「状态没变」，但语义不同——前者是「做了但没用」（该被提醒），后者是「本来就不用做」（该标完成）。二者都**不清空**失败记忆。

## 与既有实现的关系

- `receipt-effect.ts`（新增，独立模块）：`GameActionEffect` 类型 + `classifyActionEffect()` 纯函数。**不放 `adapter.ts`**——`planner.ts` 也要消费 `effect`，而 `adapter.ts` 依赖 `planner.ts`，类型放任一侧都会触发 dependency-cruiser 的 `no-circular`（首次实现即在 Gate 1 被拦下）。`adapter.ts` 只 re-export 以便外部沿用旧路径。
- `adapter.ts` 的 `classifyStardewReceipt` 增加 `effect` 输出，`status` 三态判定**一行不动**（含 `20edbc8` 刚加的节日无主活动特例）。判定前先 `humanizeBwfReceipt` 还原 `\uXXXX`——BWF 会把收到的参数原样回显，不还原则中文特征永远匹配不上。
- `llm-planner.ts` 的清空条件由 `status === 'COMPLETED'` 改为 `progressed = status === 'COMPLETED' && effect !== 'no-effect'`；同一变量也用于「经验是否被验证有效」，避免 no-effect 被记成成功经验。
- `planner.ts`（RulePlanner）三处：不记日程完成步骤、不清工具失败记忆、不清空救援阶梯（`interact`/`close_menu` 本身就在 `RESCUE_TOOLS` 里，夏 27 书商摊的循环正好卡在这条）。
- `autodrive.ts` 把 `receipt.effect` 传给规划器，且 `objectiveDone` 结算条件加 `effect !== 'no-effect'`——界面空开合不能算目标完成。
- `llm-prompt.ts` 的三处提示层补丁**本单不动**——按计划它们在 ECO-01 真机复验后再逐步撤除，不在同一单里同时改两层。

## 实现明细

| 文件 | 改动 |
| --- | --- |
| `receipt-effect.ts`（新） | `GameActionEffect` 5 值 + `classifyActionEffect()`；只读工具表、界面开合正则、空结果正则组、带数量产出正则组 |
| `adapter.ts` | re-export 效果语义；`classifyStardewReceipt` 的 COMPLETED 分支产出 `effect` |
| `planner.ts` | `observeReceipt` 加 `effect?` 参数；`no-effect` 不记日程/不清失败记忆/不清救援阶梯 |
| `llm-planner.ts` | 同上签名；`progressed` 统一用于失败记忆清空与经验验证结算 |
| `autodrive.ts` | 调用点传 `receipt.effect`；objectiveDone 结算加 `effect !== 'no-effect'` |
| `action-receipt.spec.ts`（新） | 16 用例 |

## 验证

**`[SIMULATION]` 已通过（2026-11-28）**：

```
pnpm exec vitest run packages/game-bridge-mcp   → 27 files / 368 tests 全绿
pnpm typecheck (tsc -b)                          → 零错误
pnpm verify:gate                                 → 8 过 / 0 跳过 / 0 待接线
```

`receipt-effect.ts` 覆盖率：语句/分支/函数/行 均 **100%**；`adapter.ts` 分支 100%，`planner.ts` 分支 91.69%，`llm-planner.ts` 分支 89.33%。

新 spec 覆盖的真机原文（均取自 `docs/v2/evidence/P4-01-*.md` 的原始 trace）：

- 夏 27 书商摊 `成功：已关闭。当前界面：无（可以自由行动）` → `no-effect`；
- `interact` 开界面 / `dialogue` 推进对话 → `unknown`（**故意不判 no-effect**：开箱子、进商店常是真实流程必经一步，误判会挡住目标完成）；
- 夏 26 `成功：区域内没有可以清理的东西` → `already-satisfied`（不是失败，但也不推进）；
- 浇水 0 株待浇 → `already-satisfied`；浇了 5 株 / 收获 3 个 / 取出木材x10 → `verified-change`；
- `\uXXXX` 转义回执 → 还原后人话 summary + 正确 effect；
- 失败/超时/错误分支 `effect === undefined`（没有「效果」可言）；
- 三个下游消费点各自断言：失败记忆保留 / 日程步骤与救援阶梯不清 / objectiveDone 不结算；
- `effect` 缺省时行为与旧版逐项一致（回退安全）。

**`[REAL-DEVICE]` 待人工验收**：需在真实星露谷 + BWF 环境跑一整游戏日，确认「界面开合不再被当成完成」在真机日志里成立。本单所有结论均为单测与门禁证据，**未做真机验证**。

## 遗留与后续

- `llm-prompt.ts` 的三处提示层补丁（`buildRepeatedNoProgressSection` / `buildFailureMemorySection` / 空区域清理规则）保留未撤。计划：ECO-01 真机复验通过后再逐步撤除，避免同时改两层导致归因困难。
- 泰拉瑞亚/DST 适配器的 `classifyReceipt` 目前不产出 `effect`（结构化回执自带 `status` 语义，暂不需要文本启发式）。若后续真机出现同类「COMPLETED 但零进展」，按同一函数接入。


## 2026-11-28 夜补：effect 进事件流（C8 可观察性缺口）

**怎么发现的**：CHECKLIST C 节真机取证时，直接读自驾事件流（IPC `autodriveStatus().events`）看到的回执只有
`{type,tool,status,summary}`——`effect` 只在内部消费（planner / failed-ledger / objectiveDone），
**没有任何外部观察面**。也就是说 C8「事件流回执含效果语义」在修复前**不可能通过**，D1–D4 也无从观察。
这是「验收点写了但没接线」的典型缺口，不是分类逻辑错。

**改了什么（4 个业务文件）**：

1. `packages/game-bridge-mcp/src/autodrive.ts`：`AutodriveEvent` 的 receipt 分支增 `effect?: GameActionEffect`；
   三处真实回执发射点透出 effect——主循环（`classifyReceipt` 后）、keepalive 心跳、卡死恢复。
   合成回执（`chat_order`/`chat_reply`/`autodrive` 等）不带 effect，下游按 `unknown` 处理。
2. `apps/desktop-host/src/renderer/director/bridge.ts`：`AutodriveEventView.effect` 五值可选。
3. `apps/desktop-host/src/renderer/director/game-panel.tsx`：回执时间线只给两种「状态没变」加徽标——
   `no-effect`→「无实际进展」（amber）、`already-satisfied`→「世界已满足」（弱化色）；行上带
   `data-receipt-effect` 供 E2E/脚本断言。其余值不占视觉噪音。
4. `packages/game-bridge-mcp/src/autodrive.spec.ts`：新用例用注入 adapter 的三个 effect
   （`already-satisfied` / `no-effect` / `verified-change`）断言「classifyReceipt 判出的 effect 原样出现在
   receipt 事件上」。断言的是**透出链路**，不是再测一遍分类正则（那有 16 例）。

**验证**：`autodrive.spec` **82/82**（新增 1 例）；**`[E2E-HOST]` `single-pet-chain.e2e.spec.ts` 1/1（12.0s）**——在仿真 BWF 上经 P0 指令固定两次动作：`close_menu`→「已关闭界面」判 `no-effect`、`clear_area`→「没有可清理的东西」判 `already-satisfied`，断言事件流原值正确、且回执时间线真的渲染出「无实际进展」徽标（`[data-receipt-effect="no-effect"]`），证明 `effect` 走完「适配器→Runner 事件→宿主广播→IPC→渲染层」全链；`pnpm typecheck` 零错误；`pnpm verify:gate` **8 过 / 0 跳过 / 0 待接线**（2026-11-28 23:15 实测）。

**诚实边界**：当前真实运行实例是**旧 dist**（渲染包搜不到「生态与能力中心」，说明构建早于 ECO-08 合并），
所以真机 effect 观察需重打 dist 并重启一轮自驾（会打断正在跑的双季 soak，未擅自执行）。
