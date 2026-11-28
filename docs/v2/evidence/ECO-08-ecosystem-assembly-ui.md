# ECO-08 决策声明与实施记录：生态中心只读装配与 UI

> 工单：`ECO-08`（`EXTERNAL-FUSION-I-atomic-tickets.md` §阶段 2）
> 基线：`feat/whale-isle-v2` @ `bc69e75`（分支已合并主区）
> worktree：`/Users/jiaqi/Documents/vibe/ai-vtuber-workbench-eco04`

## 决策声明（AGENTS §2.1）

**采用什么**：新建 `ecosystem-host.ts` 薄装配层——把 native（代码清单）/ skill（SkillHost）/ asset（AssetRegistryV2）/ mod（随包 Mod 清单）/ adapter（GameAdapterRegistry）五域喂给 `EcosystemCatalog`，`snapshot()` 输出「六域组件 + pack 解析 + 类型计数 + 失败域」。UI 侧新增 `ecosystem-panel.tsx` 只读页（能力包卡片 + 组件表 + 失败域警告），接入 Tidepaper「能力」组导航。IPC 单通道 `v2:ecosystem-snapshot`。

**不采用什么**：① 目录层不做探活——连接态/进程态的**实况**由各自面板（game-panel / plugins-panel）展示，目录给「存在性 + 许可 + 验证等级 + 依赖可用性」，两个视图互补不重复；② mod 域不探测 SMAPI `/settings`——v1 加载态如实标 `unknown`，为此给 `projectGameMod` 加了 `loaded: 'unknown'` 语义（**见下方语义发现**）；③ provider / mcp-server 域本单不接（供应商预设的投影需要额度探针路由表，MCP 端点表需要 SQLite 持久化，各自值得独立小单）；④ UI 不提供任何启用/安装动作——那些仍在各自面板，本页只回答「我有什么、从哪来、能不能用」。

**为什么**：ECO-04/05/06/17 把能力变成了可投影组件，但目录只接了 native 一个源，UI 不可见——三个 pack 的真机验收流程（发现→依赖→Mod→连接→Skill→真实工具→回执）第一步「发现」就不成立。

**验证路径**：用真实 SkillHost（随包 Skill）与真实 AssetRegistryV2（假素材树）装配，断言五域条目唯一、pack 解析吃同一份快照（Skill 装配前后 missing 10 → 0，缺失只剩未登记的资产包）、失败域隔离、UI 压平视图字段完整。

**预算边界**：本单业务文件 **10 个**，**超出 ≤8 上限 2 个**。超出原因：目录 UI 是一个完整页面（面板 + 样式 + 导航 + 桥类型四处接线），若拆成「装配单 + UI 单」会造成「装配完成但不可见」的半成品状态，违反「单工单内完成编码→自测→文档同步」。已在 CHANGELOG 如实标注，owner 可裁量是否拆分回退 UI 部分。

**失败回退方案**：`ecosystem-host.ts` / `ecosystem-panel.tsx` 是新增文件；页签是纯增量（删 sidebar/App 两行即回退）；`v2:ecosystem-snapshot` 无生产依赖方。`projectGameMod` 的 `loaded: 'unknown'` 向后兼容（boolean 行为逐字未变）。

## 一个语义发现：`loaded: 'unknown'`

装配测试第一次跑就抓到：mod 域传 `enabled: true, loaded: false`（想表达「未探测」）时，投影器按既有规则判成 `degraded` + 警告「已启用但游戏内未加载（检查 SMAPI 日志）」——这会把**「没探测」伪装成「探测过且没加载」**，误导用户去查日志。修法：`GameModInput.loaded` 扩为 `boolean | 'unknown'`，`unknown` → `not-running` + health 尊重调用方占位。这是「UI 不伪造状态」在投影层的落实：探测过与没探测必须是两种可见状态。

## 实现明细

| 文件 | 改动 |
| --- | --- |
| `apps/desktop-host/src/main/ecosystem-host.ts`（新） | 五域 source + `snapshot()`（含 pack 压平视图）+ 随包 Mod 清单（4 个，verification 按证据文档取值） |
| `apps/desktop-host/src/main/v2-kernel-host.ts` | 实例化 + IPC |
| `apps/desktop-host/src/preload/index.ts` | `v2EcosystemSnapshot` |
| `apps/desktop-host/src/renderer/director/ecosystem-panel.tsx`（新） | 只读页：统计卡 / pack 卡（缺口逐项）/ 组件表 / 失败域警告 |
| `shell/sidebar.tsx` / `App.tsx` | 「生态与能力中心」页签（能力组，Network 图标） |
| `bridge.ts` | 快照视图类型（renderer 侧轻量声明，不依赖 catalog 包） |
| `styles.css` | `eco-*` 样式（沿用 Tidepaper 语义变量） |
| `packages/ecosystem-catalog/src/project.ts` | `loaded: 'unknown'` 语义 + `GameModInput.health` 可选 |
| `apps/desktop-host/package.json` | 加 `@workbench/ecosystem-catalog` 依赖 |
| `ecosystem-host.spec.ts`（新） | 7 用例 |

## 验证

**`[SIMULATION]` 已通过（2026-11-28）**：

```
pnpm exec vitest run apps/desktop-host/src/main/ecosystem-host.spec.ts → 7/7
pnpm exec vitest run packages/ecosystem-catalog                        → 81/81（loaded:'unknown' 改动零破坏）
pnpm typecheck                                                         → 零错误
pnpm verify:gate                                                       → 8 过 / 0 跳过
```

装配实况（spec 实测）：native 21 + skill 10 + game-mod 4 + adapter 3 = 38 组件；PACK 01 在「Skill 已装配、素材未登记」时缺失恰好只剩 `asset-pack:whale:bundled-blue-whale-maid-webm`——mod/adapter 域的真实投影让清单里 18 项 requires 中 17 项 present。

**`[E2E-HOST]` 待人工验收**：真实 Electron 打开「生态与能力中心」页签，确认统计卡数字、PACK 01 卡片状态、组件表渲染、双主题切换无样式回归。

## 遗留与后续

- **provider / mcp-server 域未接**：供应商预设（model-gateway）与 MCP 端点表的投影各自需要独立小单；本单 counts 里不会有这两类，属如实缺失而非遗漏。
- **Mod 加载态探测**：SMAPI `/settings` 探测接线后，mod 域可从 `'unknown'` 升级为真实 loaded 态。
- **PACK 01 真机切片**：目录 UI 就位后，I 工单的最小真实验收流程（发现→依赖→…→暂停接管）可由 owner 在真机执行；生态页只覆盖前三步（发现/依赖/Mod），后六步在游戏共玩页。
- **本单 10 文件超限**：见「预算边界」说明，如实标注待 owner 裁量。
