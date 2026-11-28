# ECO-05 决策声明与实施记录：Skills 接线

> 工单：`ECO-05`（`EXTERNAL-FUSION-I-atomic-tickets.md` §阶段 1）
> 基线：`feat/whale-isle-v2` @ `37ccb9b`（2026-11-28）
> worktree：`/Users/jiaqi/Documents/vibe/ai-vtuber-workbench-eco04`，分支 `feat/eco-04-ecosystem-catalog`

## 决策声明（AGENTS §2.1）

**采用什么**：`SkillRegistry` 在 `@workbench/plugin-kit` 里实现完整（发现 / 安全扫描 / 启停 / scope），但零调用方、scope 只在内存。本单补三件事：① 新建 `apps/desktop-host/src/main/skill-host.ts` 包一层，接两处发现根（`<userData>/skills/` 与随包 `Resources/skills/`）并把 `enabled/scope` 落盘到 `<userData>/skill-state.json`；② 新增 `packages/game-bridge-mcp/src/skill-tool.ts` 实现 `read_skill` 伪工具（与 `read_guide` 同构：宿主直读、不发往游戏、每轮 ≤2 次）；③ 规划器索引注入（只给已启用且非 blocked 的 `description`，≤900 字）。

**不采用什么**：① 不重写 `SkillRegistry`——它已有单测与安全扫描规则，重写等于同一套逻辑出现两个版本；② 不全量注入 Skill 正文（会挤掉状态上下文），正文靠伪工具按需读；③ **Skill 不授予任何权限**——`declaredPermissions` 只是声明，实际调用仍过 `PolicyBroker` 二次审批；④ Skill 不执行代码——它是说明文档，`scripts/` 目录的存在只作为风险信号进 `safetyStatus`。

**为什么**：G 差距矩阵的第一条结论是「能力→产品」断裂，`SkillRegistry` 零调用方是其中一项。PACK 01（Whale Stardew）声明要 9 个经营 Skill，没有接线就只能引用不存在的组件。

**验证路径**：① 放一个 `SKILL.md` 到 `<userData>/skills/` → `list()` 出现；② `setScope('character')` 重建 host 后保留；③ `blocked` 的 Skill 不可启用（含历史状态写着 enabled 也不恢复）；④ 规划器 prompt 出现 Skill 索引；⑤ `read_skill` 每轮 ≤2 次。再跑 `pnpm typecheck` + `pnpm verify:gate`。

**预算边界**：业务源码 5 个文件（skill-host 新建、skill-tool 新建、llm-planner 改、llm-prompt 改、宿主装配 3 处）+ 3 个 spec + 10 个 Skill 内容文件。

**失败回退方案**：`skillAccess` 是可选依赖，不注入时规划器行为与旧版逐项一致（spec 断言）；`SkillHost` 是新增文件，revert 不影响既有能力；Skill 内容文件独立，删掉只是回到「没有 Skill」。

## 实现明细

| 文件 | 改动 |
| --- | --- |
| `apps/desktop-host/src/main/skill-host.ts`（新） | `SkillHost`：两处发现根、`skill-state.json` 持久化（只存 enabled/scope）、索引生成、`readBody`、`buildIndex` 适配 |
| `packages/game-bridge-mcp/src/skill-tool.ts`（新） | `SkillAccess` 接口、`handleReadSkillTurn`、`handleReadGuideTurn`（两边同构抽出）、`formatReadSkillReply`、`skillIndexParam` |
| `packages/game-bridge-mcp/src/llm-planner.ts` | `skillAccess` 可选依赖、`read_skill` 分支、索引注入；**500 行硬门禁保持不变**（把 read_guide 也抽出去换空间） |
| `packages/game-bridge-mcp/src/llm-prompt.ts` | `DecisionPromptParams.skillsIndexText?`，排在攻略索引之后 |
| `apps/desktop-host/src/main/v2-kernel-host.ts` | `SkillHost` 实例化 + 8 条 IPC 通道 + `bundledSkillsDir` 选项 |
| `apps/desktop-host/src/main/autodrive-host.ts` | `skillAccess` 可选参数透传 |
| `apps/desktop-host/src/main/index.ts` | 装配：`bundledSkillsDir` 解析 + 传给 autodrive |
| `apps/desktop-host/src/preload/index.ts` | 8 条通道暴露 |
| `apps/desktop-host/package.json` | `extraResources` 加 `resources/skills` → `skills` |
| `apps/desktop-host/resources/skills/*/SKILL.md`（新，10 个） | 星露谷经营 Skill 内容 |
| 3 个 spec（新） | 28 用例 |

## 10 个星露谷经营 Skill

攻略（`guide-forager/` 12 专题）是**游戏知识**（「金矿在 80 层以下」），Skill 是**可复用工作流**（「下矿前检查这五件事」）。两者互补不重复。

| Skill | 覆盖什么 |
| --- | --- |
| `stardew-daily-rhythm` | 一天的时间窗排序：先做会关门的事 |
| `stardew-energy-budget` | 体力按顺序用：零耗体先做，见底前主动补给 |
| `stardew-inventory-flow` | 背包满会让任务中途失败：出货 > 存箱 > 丢弃，【留着】不能动 |
| `stardew-quest-triage` | 多目标排序：硬截止 > 依赖顺序 > 顺路合并 |
| `stardew-farm-round` | 农活顺序：看天气 → 收获 → 浇水 → 清杂物 → 开垦 → 播种 |
| `stardew-festival-prep` | 节日流程：进场 → 打招呼 → 主活动；「没有主活动」是确定结论 |
| `stardew-gift-rotation` | 送礼覆盖广度优先于单点深度 |
| `stardew-mine-run` | 下矿五项前置检查 + 撤退时机 |
| `stardew-fishing-session` | 低体力高时间成本：什么时候值得钓、一场多久 |
| `stardew-end-of-day` | 收工检查清单：出货、归位、看明日安排 |

## 两处实测发现

1. **索引预算 600 字装不下 10 个 Skill**。第一版按 I 文档的 600 字写，实测 10 个描述全列出约 700–800 字，会静默截掉 2–3 个——模型看不到的技能等于不存在。改为 **900 字**，能容下 12 个左右，仍远小于攻略索引与状态上下文。

2. **集成测试放错了包**。第一版把 `skill-planner-integration.spec.ts` 放进 `game-bridge-mcp`，反向 import 了 `desktop-host` 的 `SkillHost`，Gate 1 直接以 `rootDir` 错误拦下。这个方向违反分层——移到 `apps/desktop-host/src/main/` 后通过。

## 验证

**`[SIMULATION]` 已通过（2026-11-28）**：

```
pnpm exec vitest run apps/desktop-host/src/main/skill-host.spec.ts          → 23/23
pnpm exec vitest run apps/desktop-host/src/main/skill-planner-integration.spec.ts → 5/5
pnpm exec vitest run packages/game-bridge-mcp/src/skill-tool.spec.ts        → 13/13
pnpm typecheck (tsc -b)                                                      → 零错误
pnpm verify:gate                                                             → 8 过 / 0 跳过
```

覆盖率：`skill-tool.ts` 分支 95.45%，`llm-planner.ts` 分支 88.47%（既有文件，新增分支摊薄）。

**验收条对照**（I 文档 §ECO-05）：

| 验收条 | 结果 |
| --- | --- |
| ① 放 `SKILL.md` → `list()` 出现 | `skill-host.spec.ts` 断言 |
| ② `setScope('character')` 重启后保留 | 重建 `SkillHost` 后断言保留 |
| ③ `blocked` 的 Skill 不可启用 | `enable` 返回错误 + 历史状态不恢复 + 不进索引 + `readBody` 拒绝 |
| ④ 规划器提示中出现 Skill 索引 | 集成测试断言 prompt 含 id/描述/`read_skill` |
| ⑤ `read_skill` 每轮 ≤ 2 次 | 纯函数层 + 集成层各断言一次 |

**`[E2E-HOST]` 待人工验收**：需在真实 Electron 里打开客户端，确认 Skill 页能列出 10 个、能启停、重启后状态保留、规划器日志里出现索引段。

## 遗留与后续

- **Skill 页 UI 未做**。IPC 8 条通道已就绪，但中控台还没有 Skill 管理界面——这属于 ECO-08（生态中心只读 UI）范围。
- **`blocked` 判定依赖 `SkillRegistry.scanSkillSafety` 的既有规则**。本单没有扩充规则；如果后续要加（如检测 `fetch` 外发），应在 `plugin-kit` 里加，不要在 `skill-host` 里另起一套。
- **索引按 id 字典序截断**，不是按相关性。如果以后 Skill 数量到 30+，需要考虑按当前游戏状态/目标做相关性排序——但那要先有「Skill 何时相关」的判据，不能凭空排。
- **Skill 与攻略的边界**：本单把 Skill 定位为「工作流」、攻略为「知识」。这个划分不是游戏规则，是我们的内容组织约定；如果真机发现模型把两者混用，应在 prompt 里加强区分而不是删掉一层。
