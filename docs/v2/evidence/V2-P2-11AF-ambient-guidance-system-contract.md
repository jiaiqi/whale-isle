# V2-P2-11AF · 花活引导进 system message 的跨包契约门禁 + 堵住静默回落

> 切片：`V2-P2-11AF`（V2-P2-11 的子切片，接在 11AD 之后）
> 分支：`feat/whale-isle-v2-11af-ambient-contract`（独立 Git Worktree `ai-vtuber-workbench-ambient-contract`，基线 `f7c29f8`）
> 日期：2026-11-29
> 状态：`IMPLEMENTED_UNVERIFIED`
> 规模：**1 个业务源码文件**（`packages/game-bridge-mcp/src/llm-prompt.ts`）+ **1 个测试文件**（新建 `llm-prompt.spec.ts`）

## 1. 一句话结论

11X 把花活引导接在**死字段**上（模型从未收到），11Y 把它挪到了**真正生效的** persona prompt 上 —— 但**整条链的最后一环「persona 真的进了 LLM 的 system message」从来没有任何一条断言钉住**。本刀把这条链**变成门禁**（新建 `llm-prompt.spec.ts` 5 例），并**堵住一处真实的静默回落**：persona 为空时原本会**无声**换成一句别的人设、让引导整个消失且不留任何痕迹。

## 2. 开工前的查证（★ 先把链摸清再动手）

### 2.1 链路确认（通的）

```
autodrive-host.ts:239  effectivePersonaPrompt = () => composePersonaPrompt(characterNow()?.personaPrompt ?? '', buildAmbientGuidance(...))
autodrive-host.ts:405  personaPrompt: () => effectivePersonaPrompt()      ← 惰性，每轮重新求值
autodrive-host.ts:1139 ...(plannerOptions.personaPrompt === undefined ? {} : { personaPrompt: plannerOptions.personaPrompt })
llm-planner.ts:338     const personaPrompt = typeof this.deps.personaPrompt === 'function' ? this.deps.personaPrompt() : ...
llm-planner.ts:353     buildAutonomousDecisionMessages({ ..., personaPrompt })
llm-prompt.ts:1068     const persona = resolvePersonaPrompt(params.personaPrompt)   ← 改动前是 || 硬编码人设
llm-prompt.ts:1069     const system = `${persona}，此刻你正在替主人全自动游玩《星露谷物语》。…`
```

**结论：引导确实进 system message 的第一段** —— 11Y 的接线是通的。

### 2.2 ★ 但有**两条互斥**的决策提示词路径（查出来的关键事实）

`llm-planner.ts:203`：

```ts
return adapterPrompt !== undefined ? this.decideForAdapter(state, adapterPrompt) : this.decideAutonomous(state);
```

| 路径 | system 里有什么 | 有 persona 槽位吗 |
| --- | --- | --- |
| `decideAutonomous`（星露谷自主决策） | `${persona}，此刻你正在替主人全自动游玩…` | **有** → 引导能到 |
| `decideForAdapter`（多游戏适配器） | `params.systemPrompt` 原样 | **没有** —— `buildAdapterDecisionMessages` 的参数里**根本没有 personaPrompt** |

**实测：全仓无人设置 `deps.systemPrompt`** → 适配器路径当前**不可达** → 星露谷永远走自主路径。
**但这个「不可达」是巧合，不是保证** —— 仓库里已经有 `terraria-adapter.ts` / `dst-adapter.ts`，将来谁给适配器接上 `systemPrompt`，**引导就会再次静默消失**（没有任何报错）。本刀把它写成了一条**会提醒人的用例**（见 §4 用例 ⑤）。

### 2.3 ★ 静默回落陷阱（本刀修掉的真问题）

改动前：

```ts
const persona = params.personaPrompt?.trim() || '你是「小鲸」——一条住在主人桌面上的傲娇干饭蓝鲸女仆';
```

**persona 为空时**：不报错、不留痕、**无声**换成一句**小鲸**的人设。而**花活引导正是拼在 persona 后面**（11Y 的 `composePersonaPrompt`）→ **引导整个消失**，而面板上一切正常、模型只是「不写标记了」。

这正是 **11X「引导接在死字段上」的同类陷阱的第四个实例** —— 前三次都是「根本没接上」，这次是「接上了，但会静默掉线」。

## 3. 采用 / 不采用

- **采用**：新增 `resolvePersonaPrompt()` 作为**人设落进 system prompt 的唯一出口**（晨间计划与自主决策共用），回落时**在 prompt 里留痕**「★ 人设未配置」；并新建 `llm-prompt.spec.ts` 把整条链钉成门禁。
- **不采用**：
  - **不采用「删掉回落、persona 为空就报错」** —— 那会让「人设没配好」从「安静降级」变成「整个规划停摆」，风险更大；
  - **不采用「把默认人设改成 `character-persona.ts` 的 `GENERIC_PRESET`（桌宠 / 通用桌面伙伴）」** —— 那才是真正对齐「未登记的第三方角色绝不借用小鲸身份」的口径，但它**改的是共享提示词路径的身份**，本刀只标注、不改写身份（回退成本 = 1 行），**彻底对齐留给另立工单**；
  - **不采用「给适配器路径补 persona 槽位」** —— 适配器当前**不可达**，补了就是给没人用的路写代码（本刀改用一条**会提醒人的用例**占位）。

## 4. 验证

| 用例 | 断言 |
| --- | --- |
| ① 引导进 **system**、不在 **user** | `system.content.startsWith(persona)` ✓；`user.content` **不含** `[花活:类别]` ✓ |
| ② 晨间计划的 system 同样带 persona | 同上口径 ✓ |
| ③ **静默回落被堵住** | persona 缺失 / 空串 / 纯空白 → system **含「人设未配置」**；有 persona 时**不含**这条标注 |
| ④ **端到端** | 真实 `LlmPlanner` → 捕获 `chat` 实际收到的 messages → 决策那条 system **含引导**；**所有** user 消息**不含**引导 |
| ⑤ **已知边界** | 适配器路径（设了 `deps.systemPrompt`）→ system **就是** `'Adapter prompt'`、**不含**引导 → **记录这个缺口**（将来补上 persona 槽位时，这条用例会失败并提醒人） |

| 项 | 结果 |
| --- | --- |
| 新 spec | **5 / 5 通过** |
| **反向对照** | 把 `resolvePersonaPrompt` 临时改回静默回落 → 用例 ③ **失败**（`expected '你是「小鲸」…' to contain '人设未配置'`）→ 还原后 **5 / 5** → **断言非空** |
| `packages/game-bridge-mcp` 整包 | **35 个测试文件 / 598 例全绿**（改前 597 —— 新增 5 例、旧用例零回归） |
| `pnpm typecheck` | 零错误 |
| `pnpm verify:gate` | **9 / 9 全绿** |

## 5. 本轮踩到的真问题

1. **★ 「接上了」不等于「不会掉线」** —— 11Y 证明的是「引导进了 persona」，11AF 查出的落差是「persona 到 system 之间还有一次回落，而那次回落**会静默吃掉引导**」。**同一个能力，从「有没有接上」到「会不会掉线」是两个不同的验证面。**
2. **★ 一条互斥分支能让整条提示词链走另一条路** —— `llm-planner.ts:203` 那个三元表达式决定了走哪条路；本次全仓无人设置 `deps.systemPrompt` 才让星露谷走对，**但这是巧合不是保证**。
3. **★ 新建 worktree 依赖包未 build**（11X/11Y 踩过的同一个坑）→ `Failed to resolve entry for package @workbench/shared-protocol` → 先跑 `pnpm typecheck`（`tsc -b` 会把被引用的项目建出来）再跑测试。
4. **★ 测试样板要抄既有 spec 的参数形状** —— `buildAutonomousDecisionMessages` 的必填字段（`failureMemory` 的四个字段、`allowedTools` 等）照抄 `llm-planner.spec.ts` 里既有用例即可；第一版我给 `buildMorningPlanMessages` 传了它不收的 `dayPlanText` → `tsc` 报 TS2353 → 删掉即过。

## 6. 诚实边界

- **★ 「模型是否真的会写 `[花活:类别]`」仍未验** —— 本刀只证明了「引导**确实到了 system message**」，**没有**证明「模型会照做」。后者仍需**真实 LLM + 真实游戏回合**（11X/11Y 的同一条未验面，本刀只是把它的前置条件钉死了）。
- **适配器路径的缺口只是被「记录」，没有被修** —— 用例 ⑤ 会失败来提醒，但那**不是修复**。
- **默认人设仍照抄小鲸**，与 `character-persona.ts` 的 `GENERIC_PRESET` 口径相反；本刀只标注不换身份，**彻底对齐留给另立工单**（回退成本 = 1 行）。
- 本刀**只改提示词组装**，**不改任何模型可见的工具清单、决策逻辑或游戏行为**；新增的「人设未配置」标注**只在 persona 为空时出现**，而生产路径上 persona 由 `composePersonaPrompt` 保证非空 → **实际运行时行为逐位不变**（未做真机人工验收）。
