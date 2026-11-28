# ECO-04 决策声明与实施记录：全量能力发现 + 组件身份契约

> 工单：`ECO-04`（`EXTERNAL-FUSION-I-atomic-tickets.md` §阶段 1）
> 基线：`feat/whale-isle-v2` @ `37ccb9b`（2026-11-28）
> worktree：`/Users/jiaqi/Documents/vibe/ai-vtuber-workbench-eco04`，分支 `feat/eco-04-ecosystem-catalog`

## 决策声明（AGENTS §2.1）

**采用什么**：新建 `packages/ecosystem-catalog/` 作为**纯函数目录层**——组件身份确定性派生、许可枚举映射、各域投影器、目录聚合。契约进 `packages/shared-protocol/src/ecosystem.ts`（`EcosystemComponentSchema` 等），并补登四份此前从未进 `CONTRACT_SCHEMAS` 的生态域契约。目录层不持有任何运行状态、不提供写接口：每次 `snapshot()` 向各域实时取，删掉本包各域照常运行（H §2「退路」）。

**不采用什么**：① 不新建数据库存全量副本（只读投影，避免第二真源）；② 不替换任何现有 manifest（`PluginManifestSchema` / `AgentSkillManifestSchema` / `McpServerConfigSchema` 原样保留）；③ 不删改仓库里已有的五套许可枚举（会破坏 90%+ 覆盖的既有单测与跨语言生成），只新增派生枚举做映射；④ 不在目录层实现任何启用/安装动作——那些必须回到各域权威自己的方法。

**为什么**：G 差距矩阵记录三条总图结论，第一条就是「能力→产品」断裂：`SkillRegistry` 零调用方、`AssetRegistryV2` 登记 0 条、扩展点生产路径零调用。在这三个缺口补上之前，任何能力包（ECO-17/18/19）写出来都是引用不存在组件的空壳。ECO-04 先让「我有什么」有答案。

**验证路径**：① 每个投影器产出必过 `EcosystemComponentSchema`；② 五套许可枚举各取一值映射到统一枚举且幂等；③ `componentId` 幂等（100 次调用同结果）；④ 单域 `snapshot()` 抛错时其余域照常出条目、失败如实留档；⑤ 内置能力清单每条 `verification.level` 不高于实际证据。再跑 `pnpm gen:contracts` + `pnpm py:check` + 完整 `pnpm verify:gate`。

**预算边界**：业务源码 6 个文件（契约 2 + 新包 4）+ 3 个 spec，符合单工单 ≤8 业务文件。

**失败回退方案**：整个 `packages/ecosystem-catalog/` 是新增包，revert 本单不影响任何既有能力；契约只新增不改旧字段，`EcosystemComponentSchema` 是纯增量。

## 实现明细

| 文件 | 改动 |
| --- | --- |
| `packages/shared-protocol/src/ecosystem.ts` | 新增 `EcosystemComponentTypeSchema`（10 类）、`LicenseScopeSchema`（8 值）、`ComponentSourceTypeSchema`（9 值）、`VerificationLevelSchema`（5 级，证据分级首次进代码）、`EcosystemComponentSchema`（六组 40+ 字段，全部带默认值） |
| `packages/shared-protocol/src/registry.ts` | 补登 `AgentSkillManifest` / `McpServerConfig` / `PluginSandboxHealth` / `EcosystemComponent` 四份契约（前三份此前从未登记） |
| `packages/ecosystem-catalog/src/identity.ts`（新） | `deriveComponentId` / `parseComponentId` / `normalizeNameSegment`；空片段与含冒号片段构造期抛错 |
| `packages/ecosystem-catalog/src/license-map.ts`（新） | 五套旧枚举 → 统一枚举映射、SPDX 推断、`licenseScopeToAssetState`、`canDistributeAsset`（三分发渠道） |
| `packages/ecosystem-catalog/src/project.ts`（新） | 8 个投影器：native / plugin / skill / game-mod / provider / adapter / asset-pack / song-asset；末尾统一过 Zod |
| `packages/ecosystem-catalog/src/catalog.ts`（新） | `EcosystemCatalog` 聚合、`resolveDependencies`、`describeConflicts`；单域失败隔离 |
| `packages/ecosystem-catalog/src/native-registry.ts`（新） | 22 条内置能力清单，每条带证据备注与验证等级 |
| 3 个 spec（新） | 66 用例 |

## 三处语义陷阱（写测试时才发现的真问题）

1. **`licensed_livestream` ≠ 可分发**。直播表演权与复制分发权是两件事。映射成 `needs-authorization` 而不是 `commercial-ok`——「能播」不蕴含「能打进安装包」。

2. **`LGPL` 不能与 `GPL` 合并处理**。第一版把 `LGPL-3.0` 也判成 `prohibited`，测试直接抓到这个错误：LGPL 是弱 copyleft，允许动态链接而不传染整个作品。判 `prohibited` 是过度保守的失真，改判 `needs-authorization`（可用但须法务确认链接方式）。

3. **`CC-BY-NC-*` 的任何变体都是非商用**。NC 就是 NonCommercial，`CC-BY-NC-SA` / `CC-BY-NC-ND` 都不例外。这类映射一旦放宽，2GB 随包素材的合规判断就会全线失效。

## 验证

**`[SIMULATION]` 已通过（2026-11-28）**：

```
npx vitest run packages/ecosystem-catalog   → 3 files / 66 tests 全绿
  catalog.ts        100 / 100 / 100 / 100
  identity.ts       100 / 100 / 100 / 100
  license-map.ts    100 / 100 / 100 / 100
  native-registry.ts 100 / 100 / 100 / 100
  project.ts        100 /  96.73 / 100 / 100
pnpm typecheck (tsc -b)                      → 零错误
pnpm gen:contracts                           → 108 契约（原 104 + 新增 4）
pnpm py:check                                → ruff + mypy --strict + 68 pytest 全绿
pnpm verify:gate                             → 8 过 / 0 跳过 / 0 待接线
```

**验收条对照**（I 文档 §ECO-04）：

| 验收条 | 结果 |
| --- | --- |
| ① `list()` 返回的组件数 = 各域权威当前数量之和 | `nativeSource()` 返回 22 条，与 `nativeCapabilityNames()` 一一对应（spec 断言） |
| ② 任意组件 `componentId` 稳定（重启不变） | `deriveComponentId` 幂等（100 次调用同结果）+ 不同三元组必得不同 id（spec 断言） |
| ③ 五套许可枚举各取一值映射到 §3.3 且幂等 | 五套逐一断言 + 幂等 + 三处语义陷阱（spec 断言） |
| ④ 旧契约单测全过 | 全仓 566+ 用例全绿 |
| ⑤ `pnpm gen:contracts` 与 `pnpm py:check` 通过 | 108 契约、Python 侧 68 passed |

**`[REAL-DEVICE]` 待人工验收**：本单是纯目录层与契约，无运行时可观察行为，因此**没有真机验收项**——它的价值要等 ECO-08（只读 UI）与 ECO-17/18/19（能力包）接上后才能被用户看见。

## 遗留与后续

- **各域投影器尚未接线**。本单只提供 `project*` 函数与 `nativeSource()`；把 plugin / skill / mod / provider / adapter / asset 六域真实数据接进来是 ECO-08 的装配工作。当前 `nativeSource()` 是唯一可用的源。
- **`SkillRegistry` 仍零调用方**，`AssetRegistryV2` 仍登记 0 条。这两项是 ECO-05 与 ECO-06 的范围，不在本单。
- **`StardewModInfo` 等既有 manifest 未扩字段**。H §5 建议给 Mod 加 `sourceRepository / sourceCommit / contentHash / license`（可选），但那是各域自己的契约变更，应与 ECO-06 一起做，避免本单同时改两层。
- **`platformCompatibility` 全部 `unverified`**。逐项真机后才能置 `yes`，这是诚实口径的必然结果。
- **`project.ts` 分支 96.73%**：剩余三处是 `??` 与可选展开的组合分支（`input.license ?? 'UNKNOWN'` 两侧都取到过，但 `??` 与 `?.` 叠加产生的派生分支未全打满）。已远超 90% 门槛，不为此写无意义用例。
