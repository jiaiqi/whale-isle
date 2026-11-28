# ECO-10 决策声明与实施记录：安装 journal + 写引擎 + 安装编排器

> 工单：`ECO-10`（`EXTERNAL-FUSION-I-atomic-tickets.md` §阶段 3）
> 基线：`feat/whale-isle-v2` @ `bc69e75`（分支 `feat/eco-04-ecosystem-catalog`，含 ECO-04~08/17/18+19）
> worktree：`/Users/jiaqi/Documents/vibe/ai-vtuber-workbench-eco04`

## 决策声明（AGENTS §2.1）

**采用什么**：H §7 的三件套——① `ecosystem_install_journal` / `ecosystem_component_state` 两表进 `SqliteStore`（沿用既有 SCHEMA_SQL 幂等建表 + 事务迁移机制），journal 每步记录含**逆操作 JSON**；② `install-planner.ts` 三块：`planPackInstall`（把 pack 解析展开成步骤序列）、`stagedWrite`（R4 写引擎：`校验 → 首写字节备份 → stage(wx 独占) → 重读比对 → rename`）、`probeHealth`（四态：absent/stale/loading/armed）；③ `EcosystemHost.installPack` 执行：journal 每步落库，失败按逆序回滚，逆操作失败标 `needs-manual-recovery`（R7）。UI pack 卡加「安装 / 补齐依赖」按钮——先预览计划再执行，blocked 一步不动。

**不采用什么**：① 目录层不直接写域状态——安装的可执行动作只有 Skill 启用（走 `SkillHost.enable`），资产登记在启动时幂等完成，其余缺失一律 `manual` 步骤 + blocker；② **blocked 计划永不半装**——存在 manual 缺失就整体拒绝，宁可明确失败不留半成品状态；③ journal 缺失（`openStore` 未配置）一律拒绝执行——它是回滚与崩溃恢复的唯一依据，与计划是否 blocked 无关（此检查先于 blocked 判定）；④ 版本锁定与更新差异（ECO-11）、卸载与崩溃恢复执行（ECO-12）不在本单——本单交付 journal 表与恢复**查询**（`pendingInstallOperationIds`），逆序回滚的完整执行属 ECO-12。

**为什么**：提示词要求「统一的发现、安装、配置、管理、授权、诊断、更新、回滚和来源追溯入口」，而此前生态中心是纯只读目录——安装链路缺失。ECO-10 把「装一个包」从口头流程变成有 journal、有回滚、可崩溃恢复的真实编排。

**验证路径**：① journal append→finish→list 闭环 + 持久化跨进程可查；② 写引擎 conflict/备份/回读/EEXIST/EBUSY 五路；③ 探针四态各自可复现；④ 宿主执行：blocked 拒绝、无 journal 拒绝、崩溃恢复可发现 pending 操作。再跑完整 `pnpm verify:gate`。

**预算边界**：业务源码 **8 个文件**（sqlite.ts、install-planner.ts、index.ts、ecosystem-host.ts、v2-kernel-host.ts、preload、bridge.ts、ecosystem-panel.tsx）+ 2 个 spec（catalog 纯函数层 25 用例 + 宿主执行层 9 用例）+ sqlite.spec 追加 3 用例，符合 ≤8。

**失败回退方案**：两表是 `IF NOT EXISTS` 纯增量，旧库打开自动补建；`install-planner.ts` 新文件；UI 按钮只在 `incomplete` 包上出现；`openStore` 可选参数缺省时安装入口直接拒绝（不落 journal 就不动手）。

## 安装语义的三个关键判定

1. **「在册且达标 ≠ 已生效」**：规划器第一版把 present+达标一律判 `already-satisfied`，测试抓到「在册但未启用的 Skill 被跳过」。修正：Skill 先查启用态，未启用 → `activate-skill`（可执行，带逆操作 disable）。

2. **「激活不改变验证等级」**：等级不足的 Skill 走 activate 却不记 blocker 会让包带着未达标组件变 ready。修正：activate 是补救动作，**blocker 照记**——等级只升不降由证据工单驱动，编排器不替它升级。

3. **journal 检查先于 blocked 判定**：没有 journal 一律拒绝，与「计划是否可执行」无关——否则无 journal 时一个 blocked 包报「计划被阻塞」、一个 ready 包才能触发真正的拒绝，语义颠倒。

## 实现明细

| 文件 | 改动 |
| --- | --- |
| `packages/local-store/src/sqlite.ts` | 两表 + 6 个 journal/component_state 仓储方法（`pendingInstallOperationIds` 供启动崩溃恢复查询） |
| `packages/ecosystem-catalog/src/install-planner.ts`（新） | 规划器 + 写引擎 + 探针四态（fs 注入式，测试不碰真盘） |
| `apps/desktop-host/src/main/ecosystem-host.ts` | `planInstall`（预览）/ `installPack`（执行 + journal + 回滚 + component_state 落盘） |
| `v2-kernel-host.ts` | 3 条 IPC：`v2:ecosystem-install-plan` / `install-pack` / `pending-ops`；journal 落 `workbench.db`（按需开库用完即关） |
| `preload/index.ts` / `bridge.ts` | 通道 + 视图类型 |
| `ecosystem-panel.tsx` | pack 卡安装按钮（预览 → 确认执行 → 结果如实展示：成功 / 回滚 / needs-manual-recovery） |
| 3 处 spec | catalog 25 + 宿主 9 + sqlite 3 |

## 验证

**`[SIMULATION]` 已通过（2026-11-28）**：

```
packages/ecosystem-catalog        → 5 files / 99 tests（含 install-planner 25）
apps/desktop-host …install.spec   → 9/9（journal 闭环 / 持久化跨进程 / blocked 拒绝 / 无 journal 拒绝）
packages/local-store              → 32 tests（含 journal/component_state 3）
pnpm typecheck                    → 零错误
pnpm verify:gate                  → 8 过 / 0 跳过 / 0 待接线
install-planner.ts 分支覆盖       → 92.59%（54 分支 50 覆盖）
```

**验收条对照**（I 文档 §ECO-10）：

| 验收条 | 结果 |
| --- | --- |
| ① 每步落 journal | `appendInstallJournalEntry`（pending）→ `finishInstallJournalEntry`（done/failed/skipped/rolled-back），spec 断言闭环 |
| ② 外部改过目标文件 → conflict 拒绝 | `stagedWrite` 验收条② 用例：目标不被触碰 |
| ③ 首写前有字节备份 | 验收条③ 用例：备份内容 = 旧内容 |
| ④ 探针四态各自可复现 | 四态各一用例（含「无心跳但就绪 → armed」边界） |
| （超出）崩溃恢复查询 | `pendingInstallOperationIds` + 跨进程持久化用例 |

**`[E2E-HOST]` 待人工验收**：真实 Electron 中点 PACK 01「安装」按钮：预览 blocked 原因（素材未登记）、登记素材后执行启用 10 个 Skill、重启后生态页状态保留。

## 遗留与后续

- **ECO-11 版本锁定 + 更新差异 + 权限差审批**未做：`versionRange` 字段仍空置（本仓组件无独立版本号）；更新差异（版本/文件/权限三项 diff）纯函数待建。
- **ECO-12 卸载 / 回滚执行 / 崩溃恢复交互**未做：journal 表与逆操作 JSON 已就位，`uninstall.ts` / `recovery.ts` 按 R7/R8 展开。
- **`stagedWrite` 尚无生产调用方**：当前安装动作只有 Skill 启用（不写文件）；写引擎面向 ECO-13+ 的 MCP 配置落盘与社区包安装，接口已按 R4 备好。
- **探针四态未接各域**：`probeHealth` 是纯判定，各 Source 的心跳采集（MCP 30s / Harness 60s / 游戏桥 15s 阈值）属后续接线。
