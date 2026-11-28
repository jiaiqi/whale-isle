# V2-P2-11P · 批量生成预算闸门 + 生产计划

> 工单：V2-P2-11P（V2-P2-11 子切片）· 分支 feat/whale-isle-v2
> 事实源：packages/pet-renderer/assets/gemini-astral/action-list-v2.json（114 项 SSOT）
> 产物：packages/shared-protocol/src/media.ts（5 条新契约）、apps/desktop-host/src/main/media-budget-host.ts（闸门 + IPC）、apps/desktop-host/src/renderer/director/pet-studio/platform-ledger-panel.tsx（预检区块）

## 0. 为什么要补这一刀

V2-P2-11（2026-11-28 19:45）落下了 MediaBudget 契约（maxCostUsd / spentUsd / maxJobs / maxConcurrent），
并在当时的差距审计里写下一句结论：**「全仓无预算闸门」**。

此后 11H~11O 把处理段、导出 CLI、注册回滚、工坊页签、平台台账、提示词面板、确认稿一路补齐，
**MediaBudget 却始终零消费**——它是一份写在纸上、没有任何代码会读的契约。
11F 的清单红线第 4 条同样写着「批量提交前须有预算闸门（MediaBudget）与 Provider 授权凭据」，
而这个闸门**当时并不存在**。

Provider 仍未指定（账号仅 Owner 有），所以这层闸门**接不上真实提交**。
但它可以先落成**可执行判定 + 有强制点的计划产出**：

- 闸门判定是一段纯函数，任何调用方都能调；
- **强制点是「产不出生产计划」**：闸门不过，生产计划就不存在（plan 为 null，界面不显示、复制按钮不出现）；
- 生产计划 = 「拿去平台生成什么」的那份清单，正是需求书里 B0~B4 批次一直缺的那一层。

## 1. 契约（契约先行）

packages/shared-protocol/src/media.ts 新增 5 条：

| 契约 | 作用 | 关键设计 |
| --- | --- | --- |
| MediaBudgetBlocker | 十类阻断原因码 | 固定枚举，**不允许自由文本**（否则「阻断」可以被写成任何形状） |
| MediaBudgetDecision | 闸门判定结论 | blockers 与 reasons **一一对应、顺序稳定**；remainingCostUsd / remainingJobs 为 null 时表示「未设闸门，无从得知」 |
| MediaBatchPlanItem | 计划里的单件规格 | 带 mirrorAllowed —— 小星异色瞳 + 不对称服装 → 一律 false |
| MediaBatchPlan | 生产计划 | **refine 强制 gate.allowed === true**：计划只可能在闸门通过时存在 |
| MediaBatchPlanRequest | 预检请求 | 缺 budget 是**合法请求**（由闸门拦，不是契约非法） |

packages/shared-protocol/src/animation.ts：MediaBudget 向后兼容地补 spentJobs（默认 0）。
原契约只有已花成本、没有已用件数 → 算不出「还能再提交几件」。

pnpm gen:contracts：**136 → 141 契约 / 141 $defs**（含 protocol_models.py 同步重生成）。

## 2. 闸门判定（apps/desktop-host/src/main/media-budget-host.ts）

十类阻断，**任一成立即不放行**（不存在「先放行再补」）：

| 阻断码 | 触发条件 |
| --- | --- |
| batch_empty | 没有选中任何动作 |
| budget_not_configured | 未设预算闸门（**不默认无限额度**） |
| authorization_not_reviewed | 台账授权状态仍是 pending（**条款未核对不得批量提交**） |
| quota_not_observed | 额度快照为 null（额度只能人工录入） |
| quota_not_confirmed | 额度快照 confirmed=false（未确认不可作决策依据） |
| auth_state_not_ready | 账号认证状态为 unknown / missing_key / auth_failed（提交必然失败） |
| quota_exhausted | **已录入**的额度窗口 remaining 全部 ≤ 0（一个都没录 = 未知，不判用尽） |
| cost_estimate_missing | 单件成本未填（**null 表示未填；填 0 表示这批免费**） |
| cost_exceeds_remaining | 预估总成本 > maxCostUsd - spentUsd |
| job_count_exceeds_remaining | 任务数 > maxJobs - spentJobs |

判定顺序固定，blockers 与 reasons 长度恒等。

**强制点**：planBatch 在 decision.allowed === false 时返回 plan: null；
契约层再兜一道（gate.allowed !== true 的计划直接被 MediaBatchPlanSchema 拒绝）。

**不硬编码任何额度或价格数字**：额度与授权结论只从台账里人工录入的值读；
单件成本预估是 Owner 填的假设，不是平台报价。

## 3. 接进软件

- 主进程：registerMediaBudgetIpc（apps/desktop-host/src/main/index.ts），一条 IPC pet:batch-plan；
- preload：petBatchPlan 通道；渲染层 bridge 类型同步；
- 台账页签下方新增「批量生成预检」区块：选平台 / 勾批次 / 填单件成本与预算 → 跑预检
  → 阻断时**逐条列出原因**、不显示计划；放行时给出件数 / 总成本 / 剩余预算 / 剩余件数 / 建议批大小 + 复制生产计划 JSON；
- **批次目录来自真实清单**：主进程读随包 SSOT 聚合出 5 个批次与件数（不硬编码）；
  空选择时只回目录、不判定闸门、不产计划。

### 补齐的 11M 配套缺口

额度快照的 authState（账号认证状态）此前**在界面上无处可填** → 闸门会永远卡在 auth_state_not_ready。
新增「账号认证状态」下拉（未确认 / 已登录可用 / 无需登录 / 缺 Key / 认证失败），
**这是闸门能真正放行的前提**，不是可选优化。

## 4. 验证（用例数与终端输出一致）

| 项 | 等级 | 证据 |
| --- | --- | --- |
| 契约单测 | `[SIMULATION]` | packages/shared-protocol/src/media.spec.ts **12/12**（11M 的 7 例 + 11P 新增 5 例：阻断码固定十类 / 决策形状 / gate.allowed=false 的计划被拒 / 计划至少一件且请求缺台账即非法 / 缺预算是合法请求只是被闸门拦） |
| 闸门单测 | `[SIMULATION]` | apps/desktop-host/src/main/media-budget-host.spec.ts **22/22**（十类阻断各自独立触发 + 放行时剩余量与建议批大小如实 + blockers 与 reasons 一一对应且顺序稳定 + 计划不过闸门不产 + 计划里小星条目全部禁镜像 + 批次目录 5 批合计 114 件 + IPC 四例：通道注册 / 请求不合法如实报错 / 空选择只回目录 / 清单缺失或损坏如实报错） |
| 真实 app E2E | `[E2E-HOST]` | apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts **6/6**（11K/L/M/N 的 5 例 + 11P 新增 1 例，见下） |
| 类型与边界 | `[SIMULATION]` | pnpm typecheck 零错误；pnpm lint:deps 零违规（1294 modules, 3155 dependencies）；pnpm --filter @workbench/desktop-host build 四入口打包通过 |
| 全量门禁 | — | pnpm verify:gate **8 过 / 0 跳过 / 0 待接线** |

### E2E 用例逐条断言

选 flow 平台（种子状态：条款未核对、额度未观察）+ 勾 B0 + 填单件成本 0.5 + **不填预算** → 跑预检：

1. 批次目录出现且**恰 5 个批次**（来自真实清单，不是硬编码）；
2. 结果区含「闸门阻断」，并逐条含「未设预算闸门」「平台条款尚未核对」「免费额度从未观察过」；
3. **复制生产计划按钮不存在**——闸门不过就没产计划。

人工把 flow 台账补齐（核对条款 + 认证已登录 + 额度每日剩余 100 + 勾「已在平台页面核对过」+ 留档快照）
→ 补预算 10 USD / 20 件 → 再预检：

4. 结果区含「闸门通过」「本批 5 件」「预估总成本 2.5 USD」「剩余预算 10 USD」「剩余件数 20」；
5. 复制生产计划按钮出现。

## 5. 本轮踩到的真问题

1. **JSX 顶层出现两个兄弟节点**（台账 section + 新增的预检 section）→ TS1005「')' expected」；
   改为把预检区块嵌进原 section（不是加 fragment）。
2. **E2E 找不到刚加的认证状态下拉**——dist 还是旧的：改完渲染层**必须重新 build** 再跑 E2E。
   与 11O 提交信息里「构建挂 = gate 不过」是同一条纪律的真实复现。
3. **契约生成了但 dist 没重建** → MediaBatchPlanRequestSchema 在运行时是 undefined；
   pnpm gen:contracts 之后要跟一次 pnpm typecheck（tsc -b）才会重建 dist。
4. **run_code 里写大文件时 JS 字符串转义失控**（unexpected end of string / expecting ]）：
   最终改用 bash 引号 heredoc（内容完全字面、零转义）+ 让 .mjs 自身零反斜杠。

## 6. 诚实边界

- **闸门管的是本仓这一条提交路径**——Owner 若自己开浏览器去平台批量生成，本仓管不了；
- **零 Provider 适配器**：契约里的 online-video-api / local-video-local 仍是零实现，
  本轮只落「提交前的判定与计划」，不含任何真实调用；
- 单件成本预估是 **Owner 填的假设**，不是平台报价；
- 额度与授权结论**全靠人工录入**，本仓**从未查过任何平台的额度**，也不推算、不硬编码；
- 生产计划是**清单而非请求体**（不含提示词正文与参考图——那部分仍走 11N 提示词面板与 11I 导出 CLI）；
- **页面人眼观感未验收**（只验功能与状态）；
- **19 项动作清单仍待 Owner 逐项确认**（11O 审阅稿已备好，拍板本身只能 Owner 做）。
