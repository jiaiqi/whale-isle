# ECO-17 决策声明与实施记录：Whale Stardew Pack（首个能力包）

> 工单：`ECO-17`（`EXTERNAL-FUSION-I-atomic-tickets.md` §阶段 4）
> 基线：`feat/whale-isle-v2` @ `bc69e75`（2026-11-28；**本分支已合并主区 13 个提交**，解掉 `docs/v2/CURRENT.md` 头部冲突，源码零冲突自动合）
> worktree：`/Users/jiaqi/Documents/vibe/ai-vtuber-workbench-eco04`，分支 `feat/eco-04-ecosystem-catalog`

## 决策声明（AGENTS §2.1）

**采用什么**：契约侧新增 `CapabilityPackManifestSchema`（requires/optional/conflicts/entrypoints，H §6.2）；目录侧新增 `packs.ts`——`WHALE_STARDEW_PACK` 清单常量 + `resolveCapabilityPack` 纯函数解析器 + `packComponent` 投影 + `resolveBuiltInPacks` 一步式入口。解析三规则：**ready 只看在册事实**（缺什么报什么）、**等级不足 ≠ 缺失**（分开两类 gap）、**整体验证等级 = 在册 requires 的最小值**（缺一件就是 `none`）。

**不采用什么**：① 不用 I 工单设想的 JSON 清单文件——内置包与 native 能力清单同一性质，TS 常量能拿到**编译期**检查，而「清单里写错一个 componentId」正是空壳包的根源；JSON 加载路径随 ECO-08（宿主装配）与 ECO-20（SDK）再开；② 不在本单接宿主与 UI——I 工单原列的 `ecosystem-host.ts` 与 `overview-tab.tsx` 属 ECO-08 装配范围，本单保持纯函数、`[SIMULATION]` 级；③ 不把 `stardew-knowledge` MCP 冒充存在——它列在 `optional` 并在 `hint` 写明「尚未开工（ECO-13）」，UI 能显示「等工单」而不是「损坏」；④ pack 安装不授予权限——清单无任何执行语义，组件权限仍走各域自己的授予流程。

**为什么**：三个能力包的公共地基（ECO-04/05/06）已就位，PACK 01 声明的每一类组件现在都有真实来源。但「清单里有」与「装上了」是两回事——需要一个对着目录快照逐项核对的解析器，让 UI 显示真实可用性。

**验证路径**：① 清单里每个 requires 的 componentId 能从真实投影的目录解析到（防空壳包核心验收）；② 只装 native 清单时 14 项缺失如实列出；③ 等级不足产生 verification gap 而非 missing；④ 冲突组件在册才报冲突；⑤ pack 投影过 Zod。

**预算边界**：业务源码 5 个文件（契约 2 + packs.ts 新建 + project.ts 加投影 + index.ts 导出）+ 1 个 spec，符合 ≤8。

**失败回退方案**：packs.ts 是新增文件；契约纯增量；`resolveBuiltInPacks` 尚无生产调用方（装配在 ECO-08），revert 即回到 ECO-06 状态。

## 实现明细

| 文件 | 改动 |
| --- | --- |
| `packages/shared-protocol/src/ecosystem.ts` | `PackRequirementSchema` / `PackEntrypointsSchema` / `CapabilityPackManifestSchema`（契约 109 号） |
| `packages/shared-protocol/src/registry.ts` | 登记 `CapabilityPackManifest` |
| `packages/ecosystem-catalog/src/packs.ts`（新） | `WHALE_STARDEW_PACK` 清单、`resolveCapabilityPack`、`meetsVerification` / `minVerification`、`packComponent`、`resolveBuiltInPacks` |
| `packages/ecosystem-catalog/src/project.ts` | `projectCapabilityPack`（ready → installed/ok，incomplete → not-installed/warn） |
| `packages/ecosystem-catalog/src/index.ts` | 导出 |
| `packs.spec.ts`（新） | 15 用例 |

## PACK 01 清单构成

**requires（22 项，全部有真实来源）**：

| 来源 | 组件 |
| --- | --- |
| adapter | `adapter:whale:stardew` |
| game-mod | `game-mod:stardew:BlindWhaleFarmer`、`game-mod:stardew:WhaleIsleAvatar` |
| native（ECO-04） | `llm-planner` / `action-lock` / `guide-library` / `receipt-effect` |
| asset-pack（ECO-06） | `asset-pack:whale:bundled-blue-whale-maid-webm` |
| skill（ECO-05） | `skill:whale:stardew-*` × 10 |

**optional（2 项，如实标注缺口）**：`native:whale:knowledge-host`（已实现真机未验）、`mcp-server:whale:stardew-knowledge`（**尚未开工，ECO-13**）。

## 整体验证等级的诚实结论

理想态目录下各件等级：adapter/Mod/webm = `real-device`（两季真机、四朝向验证）、`llm-planner` = `e2e-host`（物理 F7/Windows 未验，按 VERIFY 口径留级）、`receipt-effect` 与 10 个 Skill = `simulation`。取最小值 → **pack 整体 `simulation`**。

这正是 I 工单验收标准的倒写：「任何一环为仿真则整包 `IMPLEMENTED_UNVERIFIED`」。ECO-01 真机复验未做、且 pack 组合本身从未端到端跑过，所以整包 `simulation` 是唯一诚实的值——等 ECO-01 真机复验 + 真机垂直切片通过后只升不降。

## 与主工作区的合并（本次前置动作）

合并前核对双侧改动交集：主区分叉后 13 个提交集中在 `game-planner`（llm-prompt / state-hints / day-plan），与本分支的 `llm-prompt.ts` 改动位置不重叠（主区 150–620 行，我的 869+ 行），自动合并成功；唯一冲突是 `docs/v2/CURRENT.md` 头部插入位置（保留双方段落）。合并后 `verify:gate` 8/8 确认共存无恙。**遗留注意**：主区后续若再动 `llm-planner.ts` 本体（500 行门禁）或 `skill-host.ts`，需重新核对。

## 验证

**`[SIMULATION]` 已通过（2026-11-28）**：

```
pnpm exec vitest run packages/ecosystem-catalog   → 4 files / 81 tests 全绿（含 packs 15）
  packs.ts    100 语句 / 90 分支 / 100 函数 / 100 行
pnpm typecheck                                    → 零错误
pnpm gen:contracts                                → 109 契约（CapabilityPackManifest 新增）
pnpm verify:gate                                  → 8 过 / 0 跳过 / 0 待接线
```

**`[REAL-DEVICE]` 待人工验收**（I 工单 §ECO-17 最小真实验收流程）：生态中心发现能力包 → 检查依赖 → 识别游戏 Mod → 显示真实连接 → 使用游戏 Skill → 调用真实游戏知识与操作工具 → 完成实际游戏任务 → 生成带 `effect` 的真实回执 → 记忆与心得更新 → UI 展示 → 可暂停和接管。**该流程依赖 ECO-08 的目录装配与 UI，真机验收在本单只能标记待办**——本单交付的是清单与解析器，UI/宿主装配是下一步。

## 遗留与后续

- **宿主装配未做**：`resolveBuiltInPacks` 需要目录快照，而目录目前只有 `nativeSource()` 一个源；plugin/skill/mod/provider/asset 六域投影进 `EcosystemCatalog` 是 ECO-08 的装配工作。
- **PACK 02/03 未定义**：ECO-18（Knowledge，需 video-understanding MCP 与 ASR 缺口先立单）、ECO-19（Companion，需 ECO-15 氛围动作放行）。
- **版本范围未启用**：`PackRequirement` 有 `versionRange` 字段但清单未用——本仓组件无独立版本号体系（全部随主仓），版本锁定属 ECO-10/11（安装与更新）。
- **`packs.ts` 分支 90%**：未覆盖三处是 optional 全缺时的可选分支与 `parseComponentId` 相邻防御分支，已达门槛不为此写凑数用例。
