# V2-P2-11S · 台账累计消耗回填

> 工单：V2-P2-11S（V2-P2-11 子切片）· 分支 feat/whale-isle-v2
> 前两刀：V2-P2-11P（预算闸门 + 生产计划）、V2-P2-11Q（完整生成作业单）
> 产物：packages/shared-protocol/src/media.ts（usage 字段）、apps/desktop-host/src/renderer/director/pet-studio/platform-ledger-model.ts（回填纯函数）、platform-ledger-panel.tsx（回填 UI）

## 0. 为什么要补这一刀

11P 的闸门会算「还剩多少预算」，但当时的 spentUsd / spentJobs 只能由 Owner **手填**。

那个数字迟早会忘。忘了的后果不是「算错一点」，而是**每次预检都以为还有全额预算**——
闸门还在，闸门的判据却是空的，等于形同虚设。

11Q 之后情况变了：作业单里「这次提交了几件、预估花了多少」已经是**已知事实**，
理应直接回填成台账的累计消耗，让后续每次预检的剩余量都是真的。

## 1. 采用

### 1.1 契约扩展：不预填任何历史消耗

MediaPlatformLedgerEntrySchema 增加 usage 字段：

| 字段 | 说明 |
| --- | --- |
| spentUsd | 累计已花成本（美元），默认 0 |
| spentJobs | 累计已提交件数，默认 0 |
| lastPlanId | 最近一次回填的作业单 id（防重复回填），默认 null |
| updatedAt | 最近一次回填时刻，默认 null |

全部带 default → **旧数据仍可解析**（向后兼容），且**不预填任何历史消耗数字**。

### 1.2 回填是纯函数

applyUsageFromPlan(entry, plan, now) 落在 11M 的 platform-ledger-model.ts
（决策与 UI 分离，同 11M 范式）。

### 1.3 同一份作业单不重复累加

按 planId 判定。**点两次就双倍消耗**是绝不能出现的——这正是这一层最需要防的事。

### 1.4 剩余预算的真值来源改为台账累计

预检时「已花 USD / 已用件数」**留空即取 entry.usage**（手填仍可临时覆盖）。
于是：回填一次 → 后续每次预检的剩余量都真实。

### 1.5 UI

- 作业单列表旁加「回填本次消耗到台账」按钮；
- 台账每条卡片显示「累计消耗：X USD / Y 件（最近回填 日期）」，未回填过则如实显示「尚未回填任何作业单」。

### 1.6 回填落渲染层 Dexie

与 11M 台账同一份配置库，**不新开 SQLite 表、不加 IPC**。

## 2. 不采用

- 让闸门自己猜消耗——无从得知；
- 把回填做成自动——Owner 才知道平台实际扣了多少，自动回填等于编造；
- 允许重复回填——双倍消耗；
- 为消耗另开一张表——与台账同源才对。

## 3. 验证（用例数与终端输出一致）

| 项 | 等级 | 证据 |
| --- | --- | --- |
| 契约单测 | `[SIMULATION]` | packages/shared-protocol/src/media.spec.ts **14/14**（11M 的 7 + 11P 的 5 + 11Q 的 1 + 11S 新增 1：**条目累计消耗默认全零**） |
| 台账模型单测 | `[SIMULATION]` | apps/desktop-host/src/renderer/director/pet-studio/platform-ledger-model.spec.ts **13/13**（11M 的 9 + 11S 新增 4：新条目全零 / 回填累加 / **同一份作业单不重复累加** / 换一份继续累加） |
| 闸门单测 | `[SIMULATION]` | apps/desktop-host/src/main/media-budget-host.spec.ts **24/24** 未回归 |
| 真实 app E2E | `[E2E-HOST]` | apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts **6/6 全绿**（11S 在 11Q 用例上追加断言，见下） |
| 类型与边界 | `[SIMULATION]` | pnpm typecheck 零错误；pnpm lint:deps 零违规；pnpm --filter @workbench/desktop-host build 四入口打包通过 |
| 全量门禁 | — | pnpm verify:gate **8 过 / 0 跳过 / 0 待接线** |

### E2E 追加断言

在 11Q 的作业单断言之后继续：

1. 点「回填本次消耗到台账」→ 台账 flow 条目出现「累计消耗 2.5 USD / 5 件」；
2. 再点预检（「已花 / 已用」留空 = 取台账累计）→
   **剩余预算从 10 USD 真实降到 7.5 USD、剩余件数从 20 降到 15**；
3. 以上均读真实 DOM。

## 4. 本轮踩到的真问题

**契约加字段 → 三处构造点必须同步**，一次暴露为三个 TS 报错：
① media-budget-host.spec.ts 的 entry 构造器缺 usage；
② 11M 的 seedPlatformEntry 缺 usage；
③ 台账面板的 BatchPlanGate 子组件缺 onChange 传参（回填要改台账，必须能把新台账传上去）。

MediaPlatformUsage 的 default 让旧数据仍可解析（向后兼容）。

## 5. 诚实边界

- **回填的是作业单里记的预估成本，不是平台账单真值**——真值以平台页面为准，Owner 可手工修正；
- **闸门仍只管本仓这一条提交路径**（Owner 自己开浏览器去平台批量生成，本仓管不了）；
- **零 Provider 适配器**；
- **未回填过作业单的平台，累计消耗仍是 0**，界面如实显示「尚未回填任何作业单」；
- **页面人眼观感未验收**；
- **19 项动作清单仍待 Owner 逐项确认**（11O 审阅稿已备好，拍板只能 Owner 做）。
