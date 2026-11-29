# EXTERNAL-FUSION I · 分阶段原子工单（ECO 系列）

> 日期：2026-11-28 · 鲸屿基准：`ab2fa22`（审计执行时）；**开工前须重定基线**——入库时主干已到 `eee5ba5`，写作期间继续到 `566c7d2`。性质：**工单设计，`[DOC-ONLY]`**。不改 `docs/v2/ROADMAP.md` 的任何状态；本文供 owner 批准后登记。
> 铁律：**唯一 `NEXT` 仍是 `V2-P4-01`**。本组全部为 `PENDING` 候选，不抢跑。每单业务源码 ≤ 8 文件（AGENTS §2.1）。
> 输入：G 差距矩阵、H 契约设计。所有产出**自写**，不搬任何参考仓代码或素材。

---

## 0. 排期总览

```
阶段 0  P4-01 执行层收口（3 单）      ← 建议最先做，直接服务当前 NEXT
阶段 1  既有能力登记（3 单）          ← 不改任何运行时，只做发现与展示
阶段 2  生态中心只读 UI（3 单）
阶段 3  安装 / 更新 / 回滚（3 单）
阶段 4  能力包与首批生产（Stardew → Knowledge → Companion）
阶段 5  SDK 与持续扩张
```

依赖关系：

```
ECO-01 ─┐
ECO-02 ─┼─▶ ECO-04 ─▶ ECO-05 ─▶ ECO-06 ─▶ ECO-08 ─▶ ECO-09 ─▶ ECO-17
ECO-03 ─┘                         │                   │
                                  └─▶ ECO-07          ├─▶ ECO-18
ECO-10 ─▶ ECO-11 ─▶ ECO-12 ─▶ ECO-13（Stardew Pack 的缺口）  └─▶ ECO-19
ECO-14 ─▶ ECO-15（Skills 接线与首批）
ECO-16（隔离加强，可与阶段 2 并行）
```

| 单 | 主题 | 阶段 | 业务文件 | 依赖 |
| --- | --- | --- | --- | --- |
| ECO-01 | 效果语义回执 | 0 | 5 | — |
| ECO-02 | 游戏线程取消 + 急停推送 `playerInControl` | 0 | 5 | — |
| ECO-03 | 睡眠回执核验 + 事件卡死恢复 | 0 | 4 | ECO-01 |
| ECO-04 | 全量能力发现 + 组件身份契约 | 1 | 7 | — |
| ECO-05 | Skills 接线（目录 / IPC / 持久化） | 1 | 6 | ECO-04 |
| ECO-06 | 随包素材进登记 + 许可映射 | 1 | 6 | ECO-04 |
| ECO-07 | 存量验证等级回填 | 1 | 2 | ECO-04 |
| ECO-08 | 生态中心只读 UI（六页签） | 2 | 7 | ECO-04~06 |
| ECO-09 | 权限与审计页 + 治理组入口 | 2 | 5 | ECO-08 |
| ECO-10 | 安装 journal + 写引擎 | 3 | 6 | ECO-04 |
| ECO-11 | 版本锁定 + 更新差异 + 权限差审批 | 3 | 6 | ECO-10 |
| ECO-12 | 卸载 / 回滚 / 崩溃恢复 | 3 | 5 | ECO-10 |
| ECO-13 | Stardew Knowledge MCP | 4 | 7 | ECO-05 |
| ECO-14 | Skill 内容扫描 + 首批 13 个 Skill | 4 | 7 | ECO-05 |
| ECO-15 | 氛围动作放行 + 动作池契约 | 4 | 5 | ECO-06 |
| ECO-16 | 插件隔离加强（Node 权限模型） | 2∥ | 5 | D2/D3 决策 |
| ECO-17 | Whale Stardew Pack | 4 | 4 | ECO-01~03、11、13、14 |
| ECO-18 | Whale Knowledge Pack | 4 | 5 | ECO-09、13 |
| ECO-19 | Whale Companion Pack | 4 | 4 | ECO-15 |
| ECO-20 | Capability SDK（MCP / Plugin / Skill 模板） | 5 | 8 | ECO-14、17 |

---

## 阶段 0 · P4-01 执行层收口

> 这三单**不建任何新中心**，只修 G §1.9 列出的执行层根因。它们是 Stardew Pack 的前置，也是止住提示层补丁的唯一办法。建议 owner 先批这三单。

### ECO-01 · 效果语义回执

- **当前真实问题**：`classifyStardewReceipt` 对无 `isError` 的结果一律 `COMPLETED`（`adapter.ts:119`），空文本、空区域清理、同坐标反复 `interact` 都算成功；任何 `COMPLETED` 清空失败记忆（`llm-planner.ts:167`）。截至 `566c7d2`，`ab2fa22` 之后 13 个提交里只有 3 个动到回执与计划层（`20edbc8` 节日无主活动、`52d20e8` 宿主回执截断、`cc6c80d` 今日安排事实），**`adapter.ts:119` 的空结果兜底始终未被触碰**。
- **参考**：鲸屿自家 `mods/terraria-bridge/ActionController.cs:297`（「无世界变更可断言 → 如实 UNCERTAIN」）；TerraBlind `nav_to` 完成后二次校验；Junimo-MCP `/use` 后回读地块终态；dsh-junimo「『没有需浇水作物』不是错误」。
- **采用**：把 `ReceiptClassification` 从 `{status, summary}` 扩为带 `effect` 的结构；复用 `KnowledgeHost.execute` 已有的前后 `get_state` 比对思路，搬进 `AutodriveRunner.loop`。
- **不采用**：把所有空结果改判失败（会把「原本已满足」误判为错误）；任何玩法规则树。
- **最终产出**：`GameActionEffect = 'verified-change' | 'already-satisfied' | 'no-effect' | 'partial' | 'unknown' | 'not-applicable'`；批量操作返回逐项 `{effect, count}`；`COMPLETED + no-effect` 不再清空失败记忆，而是累积并进提示。
- **现有复用**：`ActionLock`、`BwfStateSectionCache`、`KnowledgeHost` 的比对逻辑、`state-hints.ts` 的「0 株待浇水」解析。
- **契约变化**：`shared-protocol/src/index.ts` 的 `StardewMcpActionReceiptSchema` 加可选 `effect` 与 `items[]`（全部带默认值，旧数据可解析）。
- **文件（5）**：`packages/shared-protocol/src/index.ts`、`packages/game-bridge-mcp/src/adapter.ts`、`packages/game-bridge-mcp/src/autodrive.ts`、`packages/game-bridge-mcp/src/llm-planner.ts`、`packages/game-bridge-mcp/src/action-receipt.spec.ts`（新建）。
- **安全边界**：不改回执三态本身（`COMPLETED | FAILED | UNCERTAIN`），`effect` 是并列维度。
- **验收**：① 夏 26 `clear_area` 空区域 → `COMPLETED + no-effect`，失败记忆保留；② 夏 27 书商摊 `interact×11` → 第 3 次起 `no-effect` 累积可见；③ 浇水 0 株待浇 → `already-satisfied`；④ 浇水 5 株成功 → `verified-change` 且带计数；⑤ 旧回执 fixture 全部仍可解析。
- **测试命令**：`pnpm exec vitest run packages/game-bridge-mcp` → `pnpm verify:gate`。
- **证据级别**：`[SIMULATION]`；真机需过夜载入后观察 → `[REAL-DEVICE]`。
- **回滚**：`effect` 字段可选，revert 即回到现状。
- **对 NEXT 的影响**：直接服务 `V2-P4-01`；完成后提示层可逐步撤掉三个「重复无进展」补丁。
- **生态中心落点**：组件详情 › 「最近回执」区按 `effect` 着色（`no-effect` 用 sun 色，不弱化为绿）。

### ECO-02 · 游戏线程取消 + 急停推送 `playerInControl`

- **当前真实问题**：`ActionLock.cancel` 发一次 `cancel_action` 后清本地锁（`action-lock.ts:65-81`），返回值只表示调用本身成功；三份 BWF 补丁均不涉及 cancel/token/generation；`emergencyStop`/`pauseAi` 不推送 `playerInControl`（`autodrive.ts:210-224`），只 `setHumanControl` 路径推；世代校验只拦入站指令，在飞动作不中止。
- **参考**：ValleyWhale `MainThread.CancelCurrent` 按 TCS 身份不误杀新动作；鲸屿自家 `terraria-bridge` 的 `Cancel() → UNCERTAIN/CANCELLED_BY_HOST`。
- **采用**：① `emergencyStop` / `pauseAi` 也推送 `playerInControl`；② 第 4 份 BWF 增量补丁：动作用单调递增 `actionId`，`cancel_action{actionId}` 只取消匹配的在飞动作，取消后回执 `UNCERTAIN + CANCELLED_IN_GAME`；③ 宿主侧 `ActionLock` 记录 `actionId`，世代变化时主动取消。
- **不采用**：直接改上游 BWF 源码（走补丁栈，上游升级可重放）；新建平行执行器。
- **最终产出**：宿主释放锁后，游戏内动作**确实停止**并给出回执；13 项控制语义中的 `stop / pause_ai / take_over` 三项先接通 `parseControlCommand`。
- **文件（5）**：`mods/bwf-patches/2026-11-28-action-id-cancel.patch`（新建）、`mods/bwf-patches/README.md`、`packages/game-bridge-mcp/src/action-lock.ts`、`packages/game-bridge-mcp/src/autodrive.ts`、`packages/game-bridge-mcp/src/action-lock.spec.ts`。
- **安全边界**：补丁只增不改上游语义；`cancel_action` 无 `actionId` 时保持旧行为（兼容未打补丁的 DLL）。
- **验收**：① 急停后 1s 内游戏内停止移动；② 取消一个 10 分钟长动作，回执 `UNCERTAIN + CANCELLED_IN_GAME` 且动作确实停；③ 旧 DLL（`.bak-1.1.27-stock`）下 `cancel_action` 仍工作（降级路径）；④ 补丁在未打补丁 DLL 上 `BWF_PATCH_MISSING` 快败。
- **证据级别**：`[SIMULATION]` → `[REAL-DEVICE]`（必须真机，星露谷 + SMAPI）。
- **回滚**：撤补丁、还原 `.bak`；宿主侧 `actionId` 可选。
- **对 NEXT 的影响**：补齐 `V2-P1-06` 遗留的「真机 F7 / 急停」验收项。

### ECO-03 · 睡眠回执核验 + 事件卡死恢复

- **当前真实问题**：源码零 `SaveGameInfo`/`DaysPlayed`；睡眠成功只靠下一轮 `get_state` 的文本日键变化（`llm-planner.ts:232-237`）；`DayPlanStore` 不持久化；运行时卡死哨兵仅按时钟，剧情/事件卡死（`eventUp` 但 `CurrentEvent == null`）无法发现。
- **参考**：ValleyWhale `Sleep` 等 `DaysPlayed` 变化且 `!newDay && !fadeToBlack && IsWorldReady`（`GameActions.cs:1926,1945`）；`RecoverStuckEvent` 持续 300 帧判定；`EstimateMinutesToBed`。
- **采用**：① 第 4 份补丁同时加 `sleep` 的三段回执：`day-advanced`（`DaysPlayed` 变化）/ `saved`（写盘事件）/ `not-slept`（超时）；② `get_state` 增 `saveId`、`daysPlayed`、`inEvent` 三个结构化字段；③ 宿主侧 `DayPlanStore` 按 `saveId` 落盘，重启恢复；④ 回家时间估算。
- **不采用**：用所有 `SaveGameInfo` 的最大 mtime 判存档（会误判多存档）；直接编辑存档。
- **最终产出**：睡眠回执区分「翻日 / 已存盘 / 没睡」；重启后当日计划恢复；事件卡死 5 分钟自动恢复并记一次 `watchdog`。
- **文件（4）**：`packages/game-bridge-mcp/src/day-plan.ts`、`packages/game-bridge-mcp/src/autodrive.ts`、`packages/game-bridge-mcp/src/state-hints.ts`、`packages/game-bridge-mcp/src/day-plan.spec.ts`。
- **依赖**：ECO-02 的补丁文件（`sleep` 三段回执并入同一份补丁，避免两份补丁互相踩）。
- **验收**：① 睡觉后回执 `saved` 且 `saveId` 与存档目录一致；② 未上床超时 → `not-slept`；③ 宿主重启后 `dayPlan` 恢复；④ 用户真实存档 mtime 零写入（沿用现有守卫）。
- **证据级别**：`[REAL-DEVICE]` 必须。

---

## 阶段 1 · 既有能力登记

### ECO-04 · 全量能力发现 + 组件身份契约

- **当前真实问题**：42 个参考项目与鲸屿自身的十类能力，没有任何一处能回答「我有什么」；各域 manifest 字段互不相同，五套 `licenseScope`；`AgentSkillManifest` 等未进 `CONTRACT_SCHEMAS`。
- **采用**：H §3 的 `EcosystemComponent` 契约；新建 `packages/ecosystem-catalog/`（纯函数：`deriveComponentId`、`projectNative/Plugin/Mod/Provider/Adapter/Asset`、`mapLicenseScope`）；`ecosystem-host.ts` 装配九个 `Source`。
- **不采用**：新建数据库存全量副本（只读投影）；替换任何现有 manifest。
- **文件（7）**：`packages/shared-protocol/src/ecosystem.ts`（扩展）、`packages/shared-protocol/src/registry.ts`、`packages/shared-protocol/src/ecosystem.spec.ts`、`packages/ecosystem-catalog/src/{index,identity,sources,license-map}.ts`（新建 4 个）。
- **验收**：① `list()` 返回的组件数 = 各域权威当前数量之和；② 任意组件 `componentId` 稳定（重启不变）；③ 五套许可枚举各取一个值映射到 §3.3 且幂等；④ 旧契约单测全过；⑤ `pnpm gen:contracts` 与 `pnpm py:check` 通过。
- **证据级别**：`[SIMULATION]`。

### ECO-05 · Skills 接线

- **当前真实问题**：`SkillRegistry` 零调用方；无 `skills/` 目录；scope 只在内存。
- **采用**：两处发现根（`<userData>/skills/` 与随包 `Resources/skills/`）；`v2:skill-list/toggle/scope/uninstall` 四路 IPC；scope 落 SQLite；`LlmPlanner` 每轮注入已启用 Skill 的 `description` 索引（≤ 600 字），模型用伪工具 `read_skill{id}` 按需读正文。
- **不采用**：全量注入 Skill 正文；Skill 授予任何权限。
- **文件（6）**：`packages/plugin-kit/src/v2-sandbox-skills.ts`、`apps/desktop-host/src/main/skill-host.ts`（新建）、`apps/desktop-host/src/main/v2-kernel-host.ts`（仅加装配）、`apps/desktop-host/src/preload/index.ts`（仅加 4 个通道）、`packages/game-bridge-mcp/src/llm-prompt.ts`、`packages/game-bridge-mcp/src/llm-prompt.spec.ts`。
- **验收**：① 放一个 `SKILL.md` 到 `<userData>/skills/` → `list()` 出现；② `setScope('character')` 重启后保留；③ 扫描 `blocked` 的 Skill 不可启用；④ 规划器提示中出现 Skill 索引；⑤ `read_skill` 每轮 ≤ 2 次。
- **证据级别**：`[SIMULATION]` + `[E2E-HOST]`。

### ECO-06 · 随包素材进登记 + 许可映射

- **当前真实问题**：`AssetRegistryV2` 登记 0 条；2GB 随包素材在管辖外；`SYNC-MANIFEST.json` 只有 `branch` 没有 `commit` 与哈希；NOTICES 四处数字与实盘不符；Gate 2 扫描器整树跳过 `assets/pet-packs`。
- **采用**：`sync-pet-packs.mjs` 输出每包 `{repo, commit, fileCount, bytes, contentHash}`；启动时把五个随包包（小鲸 webm / aboutme / crosspet / fonts / voice）注册为 `asset-pack` 组件（不复制文件，只登记元数据与哈希）；`exportCleanBundle` 覆盖随包素材；修正 NOTICES 四处数字与三处不存在的路径。
- **不采用**：把 2GB 二进制复制进 `snapshots/`；撤出素材（owner 已定清源推后）。
- **文件（6）**：`tools/scripts/sync-pet-packs.mjs`、`assets/pet-packs/SYNC-MANIFEST.json`、`apps/desktop-host/src/main/pet-packs.ts`、`apps/desktop-host/src/main/asset-registry-v2.ts`、`docs/THIRD_PARTY_NOTICES.md`、`tools/mock-harness/src/license-scanner.mjs`。
- **验收**：① 生态中心资产页出现 5 个随包包，各带哈希与 `dev-only-non-commercial`；② 篡改任一 webm → `verifyIntegrity()` 报错；③ `exportCleanBundle('commercial_distribution')` 拒绝含 NC 包；④ NOTICES 数字与 `find` 实盘一致；⑤ Gate 2 不再跳过 `assets/pet-packs` 且通过。
- **证据级别**：`[E2E-HOST]`。

### ECO-07 · 存量验证等级回填

- **当前真实问题**：证据分级只在文档里，代码零命中；生态中心要「UI 不伪造状态」就必须有这个字段。
- **采用**：按 `docs/v2/evidence/*.md` 逐个组件回填 `verification = {level, at, note}`；无证据的填 `none`。
- **文件（2）**：`packages/ecosystem-catalog/src/sources.ts`（内置能力清单常量）、`docs/v2/evidence/ECO-07-verification-backfill.md`（新建，逐项列证据出处）。
- **验收**：每个 `native` 组件的 `level` 都能在 evidence 文档里找到对应行；`P4-01` 相关的 `llm-planner` 等不得高于 `e2e-host`（真机两季未完成）。
- **证据级别**：`[DOC-ONLY]`。

---

## 阶段 2 · 生态中心只读 UI

### ECO-08 · 生态中心只读 UI（六页签）

- **当前真实问题**：无统一入口；`trustLevel / sandboxStatus / restarts / verifiedStatus` 不显示；「治理」组为空；回滚无 UI。
- **采用**：`design/tidepaper/ecosystem.html` 的信息架构；`sidebar.tsx` 能力组首位加 `ecosystem` Tab；六页签组件；组件详情抽屉。
- **不采用**：新增一级导航；任何占位数字。
- **文件（7）**：`apps/desktop-host/src/renderer/director/shell/sidebar.tsx`、`apps/desktop-host/src/renderer/director/ecosystem/{ecosystem-view,overview-tab,catalog-tab,installed-tab,assets-tab,component-drawer}.tsx`（新建 6 个）。
- **验收**：① 总览六个数字与 `list()` 一致；② 无数据时显示空态原因；③ `verification.level === 'none'` 的组件不显示「已验证」；④ 抽屉逐项对应 H §3.2；⑤ 第三方插件显示「仅发现，不可启用」；⑥ `ui.e2e` 新增 1 条遍历用例；⑦ WCAG 对比度回归通过。
- **证据级别**：`[E2E-HOST]`。

### ECO-09 · 权限与审计页 + 治理组入口

- **当前真实问题**：`policyBroker.auditLog()` 零调用方，审计只在内存；MCP 无工具级授权；治理组空。
- **采用**：审计落 SQLite（`ecosystem_audit_log`）；治理组放「权限与审计」「更新与恢复」「设备与租约」；MCP 工具级授权表（发现 ≠ 授权）。
- **文件（5）**：`apps/desktop-host/src/main/ecosystem-host.ts`（加审计读取）、`packages/local-store/src/sqlite.ts`（加 1 表）、`apps/desktop-host/src/renderer/director/ecosystem/{audit-tab,updates-tab}.tsx`（新建 2 个）、`packages/agent-harness/src/mcp-bridge.ts`（加授权检查）。
- **验收**：① 每次插件工具调用、MCP `callTool` 有一条审计；② 拒绝原因可见；③ 撤销授权后下次调用被拒；④ 未授权的 MCP 工具 `callTool` → `denied`。
- **证据级别**：`[SIMULATION]` + `[E2E-HOST]`。

### ECO-16 · 插件隔离加强（Node 权限模型）

- **当前真实问题**：`REQ-SEC-01` 标 DONE，但 Worker 内可 `import 'node:fs'` / `'node:child_process'` / `'node:net'`。
- **采用**（D3 选 ① 时）：Worker `execArgv` 加 `--experimental-permission`（或对应 Node 22.5+ 稳定后的 `--permission`）+ `--allow-fs-read=<pluginDir>`；bootstrap 内置模块白名单；单测从「env 不泄漏」扩到「`child_process.spawn` 被拒」「读 `~/.config` 被拒」「连非回环被拒」。
- **不采用**：把进程内 Capability Injection 当沙箱；声称达到 OS 级。
- **文件（5）**：`packages/plugin-kit/src/v2-sandbox-skills.ts`、`packages/plugin-kit/src/v2-sandbox-skills.spec.ts`、`apps/desktop-host/src/main/plugin-host.ts`、`docs/v2/TRACEABILITY.md`（`REQ-SEC-01` 口径）、`docs/v2/evidence/ECO-16-isolation-hardening.md`（新建）。
- **验收**：① 三条新单测通过；② Electron 45 下 `--permission` 可用（需实测，不可用则转 ② 子进程方案）；③ `REQ-SEC-01` 验收条与实现一致。
- **证据级别**：`[E2E-HOST]`；**需 owner 先决 D2/D3**。

---

## 阶段 3 · 安装 / 更新 / 回滚

### ECO-10 · 安装 journal + 写引擎

- **参考**：cc-switch `plan → stage → 备份 → hash 比对 → rename` + `Guarded` 冲突拒绝；tmodloader-mcp 心跳四态。
- **采用**：H §7.1 的 13 步流程；`ecosystem_install_journal` / `ecosystem_component_state` 两表；`stagedWrite()` 纯函数；健康探针四态。
- **文件（6）**：`packages/local-store/src/sqlite.ts`、`packages/ecosystem-catalog/src/{install-planner,staged-write,health}.ts`（新建 3 个）、`apps/desktop-host/src/main/ecosystem-host.ts`、`packages/ecosystem-catalog/src/install-planner.spec.ts`。
- **验收**：① 每步落 journal；② 外部改过目标文件 → `conflict` 拒绝；③ 首写前有字节备份；④ 探针四态各自可复现。
- **证据级别**：`[SIMULATION]`。

### ECO-11 · 版本锁定 + 更新差异 + 权限差审批

- **采用**：Git 来源钉 commit/tag（H §7.1 R2）；更新前展示版本、文件、权限三项差；权限差非空走完整审批（R5）；`requiredPermissions` 差异计算纯函数。
- **文件（6）**：`packages/ecosystem-catalog/src/{update-diff,version-lock}.ts`（新建 2 个）、`apps/desktop-host/src/main/ecosystem-host.ts`、`packages/shared-protocol/src/ecosystem.ts`、`apps/desktop-host/src/renderer/director/ecosystem/updates-tab.tsx`、`packages/ecosystem-catalog/src/update-diff.spec.ts`。
- **验收**：① 权限扩大时必须重新审批；② 权限缩小直接通过；③ `main` 分支来源被拒；④ 版本范围不相交报 `version-conflict`。

### ECO-12 · 卸载 / 回滚 / 崩溃恢复

- **采用**：journal 逆操作回滚（R7）；卸载时「保留 / 清理用户数据」两选项默认保留（R8）；启动时发现未完成 `operationId` → 提示恢复或回滚；Mod 类组件提示需重启并探测实际加载（R6）。
- **文件（5）**：`packages/ecosystem-catalog/src/{uninstall,recovery}.ts`（新建 2 个）、`apps/desktop-host/src/main/ecosystem-host.ts`、`apps/desktop-host/src/main/mods-host.ts`、`packages/ecosystem-catalog/src/recovery.spec.ts`。
- **验收**：① 安装中途 kill 进程 → 重启后提示且可回滚到干净态；② 卸载 pack 不破坏 `refCount > 0` 的共享组件；③ Mod 卸载后重启游戏，`loaded` 探测为 `false`。

---

## 阶段 4 · 能力包与首批生产

### ECO-13 · Stardew Knowledge MCP

- **当前真实问题**：游戏知识是 12 篇散文；营业时间硬编码在 `state-hints.ts:40-41`；无可查询的结构化数据。
- **参考**：`stardew-valley-assistant` 的 schema 与来源策略（游戏原始 Data XNB + 本地化字符串表，装了 Mod 时优先导出）。
- **采用**：① 契约 `packages/shared-protocol/src/game-knowledge.ts`：`Crop / Fish / Npc / Festival / Bundle / Animal / Artisan / Shop` 八个 schema；② 数据源走**已有 BWF 通道**——第 5 份补丁加 `export_game_data` 工具，在游戏线程读 `Game1.content` 导出 JSON（含 Mod 新增项）；③ 无游戏时回落到随包的原版数据快照（`Resources/game-data/stardew-1.6/*.json`，由同一导出工具离线生成）；④ MCP 工具 `stardew_query{kind, filter}`；⑤ `state-hints.ts` 的硬编码营业时间改读数据。
- **不采用**：引入 Tauri 第二宿主；XNB 离线解包（游戏线程导出更准且天然含 Mod）；直接编辑存档。
- **文件（7）**：`packages/shared-protocol/src/game-knowledge.ts`（新建）、`packages/shared-protocol/src/registry.ts`、`packages/game-bridge-mcp/src/knowledge-query.ts`（新建）、`packages/game-bridge-mcp/src/state-hints.ts`、`packages/game-bridge-mcp/src/llm-prompt.ts`、`mods/bwf-patches/2026-11-28-export-game-data.patch`（新建）、`packages/game-bridge-mcp/src/knowledge-query.spec.ts`（新建）。
- **验收**：① `stardew_query{kind:'crop', season:'spring'}` 返回结构化数组；② 装了 Mod 时返回含 Mod 作物；③ 无游戏时回落快照且响应标 `source: 'snapshot'`；④ 营业时间提示来自数据而非常量；⑤ 「当前存档事实优先」：`get_state` 的季节/日期/地点覆盖查询结果的适用性标注。
- **证据级别**：`[SIMULATION]` → `[REAL-DEVICE]`。

### ECO-14 · Skill 内容扫描 + 首批 13 个 Skill

- **当前真实问题**：`scanSkillSafety` 只扫 `SKILL.md` 正文，不扫 `scripts/`；无任何 Skill 内容。
- **采用**：扫描扩到 `scripts/*.{js,mjs,py,sh}`（同为正则，命中即 `blocked`，疑似即 `warning`）；首批 Skill 全部自写，**只引用真实存在的工具**：stardew 9 个（navigation / farming / fishing / mining / economy / storage / social / save / recovery）+ evidence-research / video-understanding / task-recovery / memory-consolidation。每个 Skill frontmatter 含 `name / description / version / source / license / scope / permissions / dependencies`，正文含「适用任务 / 前置条件 / 使用的工具 / 预期结果 / 风险 / 停止条件 / 失败恢复」。
- **不采用**：用 Skill 描述不存在的工具；全量注入。
- **文件（7）**：`packages/plugin-kit/src/v2-sandbox-skills.ts`、`packages/plugin-kit/src/v2-sandbox-skills.spec.ts`、`apps/desktop-host/skills/stardew-navigation/SKILL.md`（新建，其余 12 个 Skill 为资源文件不计业务源码）、`docs/v2/evidence/ECO-14-skills-verification.md`（新建）。
- **验收**：① `scripts/` 含 `child_process` 的 Skill 被判 `blocked`；② 每个 Skill 引用的工具名都在 `LLM_TOOL_WHITELIST` 或 MCP `tools/list` 里；③ 每个 Skill 的参数与实际 Schema 一致（用 Schema 校验脚本批量验）；④ 至少 3 个 Skill 完成代表性任务（`[SIMULATION]`）。
- **证据级别**：`[SIMULATION]`。

### ECO-15 · 氛围动作放行 + 动作池契约

- **当前真实问题**：114 个动作只有约 37 个会播；75 条氛围动作在 webm 下恒回落 idle（`main.ts:1993-1995`）；`睡觉-开始/起来` 权重 0；`walk` 无触发器；两套不一致的 `EMOTION_ACTION_MAP`。
- **参考**：dsh-pet `config.jsonc` 的「池 + 权重」模型（16 类）；aboutme 的 `facing/moving` 数据。
- **采用**：① `PetAvatarManifestSchema` 加可选 `pools: Record<poolId, {clipIds[], weight, triggers?}>` 与 clip 级 `durationMs`；② `ambientLoop` 的 webm 分支改为直查氛围池走 `playClip`（与 `:755-757` 手动预览分支一致）；③ 睡眠三段接力（start → loop → end）；④ 删除无调用方的 `emotion-map.ts` 那套，统一到 `tts-router.ts`；⑤ `walk` 由拖拽结束落地时的水平速度触发。
- **不采用**：改 114 个素材文件；把氛围池硬映射进 11 槽。
- **文件（5）**：`packages/shared-protocol/src/index.ts`（`PetAvatarManifestSchema`）、`tools/scripts/gen-pet-manifest.mjs`、`apps/desktop-host/src/renderer/pet-stage/main.ts`、`apps/desktop-host/src/renderer/pet-stage/interaction.ts`、`packages/pet-renderer/src/emotion-map.ts`。
- **验收**：① 空闲 5 分钟内至少出现 3 条不同氛围动作；② `睡觉-开始 → 循环 → 起来` 连续播放；③ 拖拽后松手触发 `walk`；④ Electron E2E 采样可见帧非恒 idle。
- **证据级别**：`[E2E-HOST]` → `[REAL-DEVICE]`。

### ECO-17 · Whale Stardew Pack（首个垂直切片）

- **组成**：`adapter:whale:stardew`、`game-mod:stardew:BlindWhaleFarmer`（五份补丁）、`game-mod:stardew:WhaleIsleAvatar`、`native:whale:{llm-planner, action-lock, guide-library, knowledge-host, knowledge-query}`、`mcp-server:whale:stardew-knowledge`、9 个 Skill、`asset-pack:whale:pixel-avatar`。
- **采用**：`capability_packs` 两表；`whale-stardew.pack.json`；总览页能力包卡。
- **文件（4）**：`packages/ecosystem-catalog/src/packs.ts`（新建）、`apps/desktop-host/src/main/ecosystem-host.ts`、`apps/desktop-host/resources/capability-packs/whale-stardew.pack.json`（新建）、`apps/desktop-host/src/renderer/director/ecosystem/overview-tab.tsx`。
- **最小真实验收**（提示词 §59 原文流程）：生态中心发现能力包 → 检查依赖 → 识别游戏 Mod → 显示真实连接 → 使用游戏 Skill → 调用真实游戏知识与操作工具 → 完成实际游戏任务 → 生成真实回执（带 `effect`）→ 记忆与心得更新 → UI 展示 → 可暂停和接管。
- **证据级别**：`[REAL-DEVICE]` 必须；任何一环为仿真则整包 `IMPLEMENTED_UNVERIFIED`。

### ECO-18 · Whale Knowledge Pack

- **组成**：`native:whale:{knowledge-host, knowledge-evidence}`、`mcp-server:envoy`（外部进程）、`mcp-server:whale:video-understanding`（缺口，需先立单）、3 个 Skill。
- **前置缺口**：知识页 UI（`V2-P4-04E`，已设计未做）；Video Understanding MCP（F #32，需立单，切点/拼图算法自写）。
- **证据级别**：`[REAL-DEVICE]`（真实 Envoy + owner 材料）。

### ECO-19 · Whale Companion Pack

- **组成**：`asset-pack:whale:blue-whale-maid`、`native:whale:{webm-renderer, pose-resolver}`、`provider:whale:mimo-*`（3）、`asset-pack:aboutme:*`、`asset-pack:crosspet:*`。
- **前置缺口**：ECO-15；Agent 活动监控（F #3/#5，需立单）；Sprite/WebM 转换工具（需立单）。
- **证据级别**：`[E2E-HOST]` → `[REAL-DEVICE]`。

---

## 阶段 5 · SDK

### ECO-20 · Capability SDK

- **采用**：模板包 `tools/capability-sdk/templates/{mcp-server, plugin, skill, game-mod, provider, asset-pack, capability-pack}/`；`manifest` 校验 CLI；权限示例；版本迁移指南。全部复用现有 `PluginManifestSchema` / `AgentSkillManifestSchema` / `McpServerConfigSchema`，不新建 SDK。
- **文件（8）**：`tools/capability-sdk/src/{validate,init,new-component}.ts`（新建 3 个）、`docs/v2/CAPABILITY-SDK.md`（新建）、`docs/examples/plugins/hello-whale/manifest.json`（扩字段示例）、`docs/examples/skills/hello-skill/SKILL.md`（新建）、`packages/ecosystem-catalog/src/validate.ts`、`packages/ecosystem-catalog/src/validate.spec.ts`。
- **前置**：ECO-14、ECO-17 至少一个 Pack 真机通过后再做（不在核心能力稳定前建公开市场）。

---

## 需先修正的文档事实（随 ECO-04 一并提交，docs-only）

| 文件 | 修正 |
| --- | --- |
| `docs/REFERENCES.md` | dyhub / CC Switch / Magpie / awesome-codex-pet 四行从「待补充」改为已定位仓库与 HEAD；`stardew-ai-coop` 许可改为「MIT + 附加限制段」；移除或补 `MutantPilot` 出处 |
| `docs/REFERENCE-valleyserver.md` | 「24 符号」→ 38 符号，窗口 29×19 |
| `docs/REFERENCE-stardew-valley-assistant.md` | 补记「XNB 解包 + 运行时导出双源的结构化数据 schema」为核心价值 |
| `docs/THIRD_PARTY_NOTICES.md` | crosspet 9+8+17；yushe 鱼相关 255 / 房间 13；修正 4 处不存在的路径；补登 `dexie` / `electron-builder` / `fake-indexeddb`；版本号更新为 zod 4.6.7 / electron 45.4.1 |
| `assets/pet-packs/README.md:18` | aboutme「MIT」→ CC BY-NC-SA 4.0 |
| `docs/ROADMAP.md:89` | Harness「线程 / checkpoint 回放」标注「设计，未实现」 |
| `docs/v2/TRACEABILITY.md:42` | `REQ-SEC-01` 按 D2 决策修正 |

---

## 诚实声明

- 全部工单为设计，**未开工、未改 ROADMAP**。
- 文件数为估算，开工时按实际调整；超过 8 个则继续拆。
- ECO-01~03 的验收依赖真机，而本机 SMAPI 与客户端正在 `V2-P4-01` 两季验收中运行——**不得为跑这三单的验收而中断当前验收**，需 owner 安排窗口。
- ECO-13 的「游戏线程导出」方案需先验证 BWF 补丁能读到 `Game1.content` 的全部 Data 表；若不可行，回落到离线 XNB 解包（自写读取器）。
