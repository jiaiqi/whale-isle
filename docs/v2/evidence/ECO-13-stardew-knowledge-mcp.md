# ECO-13 决策声明与实施记录：Stardew Knowledge MCP

> 工单：`ECO-13`（owner 2026-11-28 拍板立项）
> 基线：`feat/whale-isle-v2` @ 合并 `ed72c6f` 之后
> 工作区：主工作区（owner 已授权主线推进；注意同区有并行会话 V2-P2-11D 的未提交改动，逐文件提交避让）

## 决策声明（AGENTS §2.1）

**采用什么**：把 guide-forager 12 专题包装成**六个结构化查询工具**的进程内 MCP 工具面（`tools/list` + `execute` 的 MCP 语义）：`knowledge_list_topics` / `knowledge_list_sections` / `knowledge_search` / `knowledge_query_festivals` / `knowledge_query_bundles` / `knowledge_query_income`（后三个是预置专题的 search 糖）。数据源复用 `GuideLibrary`（与游戏共玩页的 read_guide 同一份切块索引，**复用不复制**）；`search` 为关键词 AND 检索（全部命中才算，单词误报率太高），每条答案必带 `sources`（`专题#小节`，与 PlayReceipt 的真实回执原则一致）——模型与人类都能复核。

**不采用什么**：① **不把 wiki 自由文本硬解析成表格 JSON**——归档是英文 wiki 正文（非结构化表格），解析器脆弱且失败时会编造行数据；「结构化」的诚实落地是目录树 + AND 检索 + 来源定位，解析失败宁可如实 `ok:false`；② 不做独立 stdio 进程——当前唯一消费方是本地目录与规划器，独立进程是纯开销；工具描述与入参 schema 可在未来对外暴露时平移；③ 不在知识 MCP 里塞任何「该干什么」的建议——只提供事实查询（AI-first 红线：策略归大脑）。

**为什么**：PACK 01 的 `mcp-server:whale:stardew-knowledge` 是清单里唯一标注「尚未开工」的 optional 缺口；owner 拍板立项。数据库面就位后，规划器与 Skill 的「查数据」诉求有了统一工具面（不再是裸 read_guide 全文）。

**验证路径**：① 真实 12 专题库端到端：list_topics 12 专题、list_sections 小节目录、真实关键词 AND 命中（`spring foraging` 命中收集包、`Egg festival` 命中节日）；② 无命中 → `ok:false` + 关键词回显（不返回空列表冒充「查过了没有」）；③ 快捷工具与显式 search 行为一致；④ 生态目录 `mcp-server:whale:stardew-knowledge` 由 missing 转 present；⑤ 完整 `pnpm verify:gate`。

**预算边界**：业务源码 8 个文件（契约 knowledge.ts + registry.ts + server 新建 + spec 新建 + catalog project.ts/index.ts + ecosystem-host.ts + v2-kernel-host.ts/index.ts 接线），符合 ≤8。

**失败回退方案**：契约纯增量；server 是新增文件且无既有调用方破坏；mcp-server 域的 source 在 `guidesDir` 缺失/加载失败时**如实 skipped**（组件不出现，PACK 01 optional 继续显示 missing——绝不伪造）。

## 诚实口径的三处实现

1. **数据源是英文 wiki 自由文本**（CC BY-NC-SA 本地自用 D5）——「结构化」指目录树 + AND 检索 + 来源引用，测试用词全部取自真实归档（`spring foraging` / `Egg festival`），不用编造词。
2. **不可达分支直接删**：`shortcut.topic` 类型收紧为必有；`GuideSection.summary` 是必有字段删 `?? ''`；「snippet 空兜底 summary」不可达（命中行必含关键词非空）——删分支比写凑数用例诚实。
3. **加载失败如实降级**：攻略目录缺失时 mcp-server 组件不出现（PACK 01 optional 继续 missing），健康 `warn` 带原因。

## 实现明细

| 文件 | 改动 |
| --- | --- |
| `packages/shared-protocol/src/knowledge.ts` | `StardewKnowledgeQuerySchema`（三 kind）+ `StardewKnowledgeHitSchema` + `StardewKnowledgeAnswerSchema` |
| `packages/shared-protocol/src/registry.ts` | 登记 2 契约（**130 个**） |
| `packages/game-bridge-mcp/src/stardew-knowledge-server.ts`（新） | 六工具 + AND 检索 + 快捷糖 + 容错专题匹配（全等→前缀→包含） |
| `apps/desktop-host/src/main/ecosystem-host.ts` | mcp-server 域 source（GuideLibrary 从 guidesDir 加载；失败如实 skipped） |
| `apps/desktop-host/src/main/v2-kernel-host.ts` / `index.ts` | `guidesDir` 透传 |
| `packages/ecosystem-catalog/src/project.ts` / `index.ts` | `projectMcpServer`（providedCapabilities: mcp-tool） |
| `stardew-knowledge-server.spec.ts`（新） | 17 用例 |

## 验证

**`[SIMULATION]` 已通过（2026-11-28）**：

```
stardew-knowledge-server.spec  → 17/17（真实 12 专题端到端）
catalog 全量                   → 126/126 零破坏
pnpm typecheck                 → 零错误
pnpm gen:contracts             → 130 契约
pnpm verify:gate               → 8 过 / 0 跳过
stardew-knowledge-server.ts    → 分支 95.23%（42 分支 40 覆盖）
```

**`[REAL-DEVICE]` 待人工验收**：真实客户端生态页 PACK 01 卡的 optional「星露谷知识 MCP」转 present（hint 消失）；真实 BWF 会话中一次 `knowledge_search` 查询（可由后续把 read_guide 升级到本工具面时一并验证）。

## 遗留与后续

- **read_guide 尚未切到本工具面**：规划器的 `read_guide` 伪工具仍是全文直读——本工具面就位后可让模型先用 `knowledge_search` 定位小节再 `read_guide` 精读（省 token），属下一小单。
- **真实 MCP 传输未接**：进程内 execute 语义已具备，对外 stdio/SSE 暴露属 ECO-20 SDK 范围。
- **PACK 01 清单结构未动**：stardew-knowledge 保持 optional（present 即可）——把它升 requires 需 owner 拍板（会改变「无此组件即 blocked」的安装语义）。
