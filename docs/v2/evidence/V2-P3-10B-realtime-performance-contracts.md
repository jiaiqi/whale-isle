# V2-P3-10B — 实时表演契约（契约先行）：RealtimePerformance 三面契约落地

- **状态**：`IMPLEMENTED_UNVERIFIED`（契约 + 单测 + 跨语言导出完成；**无消费方**——10C 渲染器未接，上限即此，不得 DONE）
- **开发位置**：worktree `ai-vtuber-workbench-rt2d-audit`，分支 `feat/whale-isle-v2-p3-10b-rt2d-contracts`（叠在 10A 分支上，均未合回）
- **日期**：2026-11-30
- **基线**：`fa38009` + `V2-P3-10A`（`6fed307`）

## 1. 开工前决策声明（AGENTS.md §2.1）

- **采用什么**：契约先行——全部实时表演契约集中在**一个新文件** `shared-protocol/src/realtime-performance.ts`（命令 / 上报 / 跨进程快照三面），registry 登记 13 条并跑跨语言导出；manifest 增量字段用 **optional 而非 default**（保证既有**构造侧**代码零改动）；`PetRendererTypeSchema += 'livliv'`，同时把 pet-stage 的未接线渲染器（`live2d`/`livliv`）从「终极 else 静默回落 webm」改为**显式拒绝**。
- **不采用什么（为什么）**：不改 voice.ts——`LipSyncFrame` 与 `PerformancePriorityLayer` 直接 import 复用，不复制不改名；不接 StageAdapter（A1 §2「有状态无像素」前车之鉴）；不写任何消费方代码（渲染器/编排层归 10C/10F）；不动 `PerformanceChannel` 语义（那是版权分发渠道）；契约不含任何顶点/网格/程序化字段（LLM 只出高层语义，RT2D-G §3「LLM 边界」）。
- **验证路径、预算边界与回退方案**：验证 = `gen:contracts` → `typecheck` → 契约单测 → `verify:gate`（完整登录 PATH）；预算 = 6 个业务源码文件（≤8）；回退 = 新枚举值与 optional 字段全部增量——删 `realtime-performance.ts` + 摘除枚举 `'livliv'` 与 manifest 两字段 + 摘除 pet-stage 拒绝分支，即回 `fa38009+10A`，无数据迁移。

## 2. Owner 拍板（当日解锁）

| 项 | 决策 | 方式 |
| --- | --- | --- |
| D10 | 采纳 ADR-007（状态 Proposed → **Accepted**） | 会话内提问，推荐项超时自动采录（owner 可翻案；翻案仅改决策记录，10B 增量契约可整体回退） |
| D2 | 接受「白名单样本模型仅本地、不进仓库、不随包」 | 同上；10C 测试模型解锁，正式角色仍走 10M（小星冻结不解除） |

其余 D 项（D1/D5–D9/D11）**未拍板**，分别卡 10I/10J/10K/10L 与治理修订，随各工单开工前逐项拍板。

## 3. 交付物（6 个业务源码文件，≤8 硬限内）

| # | 文件 | 内容 |
| --- | --- | --- |
| 1 | `packages/shared-protocol/src/realtime-performance.ts`（新） | 三面契约：`RealtimePerformanceCommand`（RealtimeTarget 五元组 + 八通道 + 19 规范参数 + parameterRange + gaze + lipSync + weight/priority/fade/interruptibility）→ `RealtimePerformanceReport`（renderReady/firstFrameAtMs/capabilities/parameterRange/motionCompletion/contextLost）→ `PerformanceStateSnapshot`（seq/monotonicMs/instanceKind/params/staleAfterMs）；附属枚举 `LivlivMotionAction`（nod/shake/tilt/hop/shy/away） |
| 2 | `packages/shared-protocol/src/index.ts` | `PetRendererTypeSchema += 'livliv'`；`PetAvatarManifest += assetVersion?.optional() / meshModel?.optional()`（kind/formatVersion=4/packagePath/sha256 64hex/licenseScope/attribution/motions 触发表 + superRefine 白名单校验）；re-export |
| 3 | `packages/shared-protocol/src/registry.ts` | 登记 13 条（153→166） |
| 4 | `packages/shared-protocol/src/realtime-performance.spec.ts`（新） | 10 例契约单测 |
| 5 | `apps/desktop-host/src/renderer/pet-stage/main.ts` | `'live2d'/'livliv'` 显式拒绝（终结静默回落） |
| 6 | 产物 | `schema/*.json`（LivePuppetLayer 等全部重生成）、`protocol_models.py`、`workbench.schema.json` |

## 4. 契约要点（与 RT2D-G §3 草案的差异，如实）

1. **19 参数 id 逐字对齐草案**（angleX…handAngle）；量程数值**不预写死**——由渲染器按真实支持面上报（任务书 §10）。
2. **refine 三处**：parameterRange（min≤max 且 default 在界内）；Command（`motionChannel='lip_sync'` 必带 lipSync 帧，取消语义 = closed 帧 amplitude 0）；Snapshot（params 键必须是登记参数 id，非法键拒绝）。Refinement 不进跨语言产物（生成器跳过），运行时校验在 TS 侧。
3. **与草案的偏离（1 处，如实）**：快照 `params` 用 `z.record(z.string(), z.number())` + 键校验，而非 `Partial<Record<EnumId, number>>`——zod 枚举键 record 的 TS 推断会要求全键存在，且枚举键 record 的 JSON-Schema/Pydantic 导出面更脆；消费侧以 `RealtimeParameterId` 校验后的键索引。
4. **deviation 2**：RT2D-G §13 工单表把 `PerformanceStateSnapshot` 列在 voice.ts；实际与命令/上报同文件（realtime-performance.ts），`voice.ts` 零改动——快照与命令共享身份上下文与通道枚举，分文件只会造成双向 import。
5. **manifest 字段用 optional 而非 default（首版踩坑当场修正）**：`assetVersion: z.string().default('')` 的输出类型把 `pet-action-registration.ts:239` 的既有构造点打成缺字段（TS2741）——违背「既有代码零改动」回退承诺，改 `.optional()` 后 typecheck 干净；parse 侧语义不变（旧清单解析后 assetVersion === undefined）。

## 5. 验证证据（全部真实执行）

| 项 | 结果 |
| --- | --- |
| `pnpm gen:contracts` | ✓（12 条新 schema JSON + workbench.schema.json + protocol_models.py；datamodel_code_generator 对既有 Locator 命名碰撞的 Warning 为既有现象，非本单引入） |
| `pnpm typecheck` | 零错误（首版 default 写法在 `pet-action-registration.ts` 打出 TS2741 → 改 optional 后归零） |
| `realtime-performance.spec.ts` | **10/10**：命令缺省 120/180；lip_sync 必带帧（且非 lip_sync 通道无此要求）；weight 越界/非法通道/非法优先级拒绝；parameterRange min>max 与 default 出界拒绝；gaze 范围与 null target；快照 params 非法键拒绝、staleAfterMs>0、instanceKind 三值；旧清单（无 10B 字段）解析兼容且 `assetVersion`/`meshModel` 为 undefined；`renderer='livliv'` 合法、sha256 非 64hex 拒绝；action 触发词白名单（`wink` 拒）与 expression 自由 id（`sparkle_eyes` 过）；motions 缺省 [] |
| `shared-protocol` 全包 | **34 文件 / 282 用例全过**（289 含新 10 例中已计入；既有 282→本次全绿） |
| `pnpm verify:gate` | **9 过 / 0 跳过 / 0 待接线**（Gate 3 含全仓分支覆盖 ≥90%） |

## 6. 诚实边界（上限 IMPLEMENTED_UNVERIFIED 的原因）

1. **契约无消费方**：10C `LivLiveRenderer` 未接——当前 `renderer='livliv'` 的清单在 pet-stage 会显式报错（这正是 10B 的防静默语义）；10F 编排层未接——命令尚无生产者。
2. **跨语言产物只有生成证据**：Pydantic 模型与 JSON Schema 通过生成与 py:check，但没有运行时回放消费；10G（OBS）接入快照后才有真实序列化证据。
3. **`'live2d'` 显式拒绝是行为变化**：基线上 `'live2d'` 清单会静默播 webm；现在会报错。仓库内无 `'live2d'` 清单（A1 §0.1 已核实注册指向不存在的 assets/stage/），故无实际回归面，但口径上这是**可观察的行为变化**而非纯增量。
4. **D2 边界靠纪律执行**：白名单样本「不进仓库、不随包」由 10C 实施时自证（E2E 用本地路径注入 + Gate 2 扫描），本单无素材面。

## 7. 回退方案

删 `realtime-performance.ts` 与其 spec；摘除 index.ts 的 `'livliv'` 枚举值、manifest `assetVersion/meshModel` 两字段、import 与 re-export；摘除 registry 13 条与 import；摘除 pet-stage 显式拒绝分支；重跑 `gen:contracts` 还原产物 → 即回 `fa38009+10A`（`6fed307`）。无数据迁移、无行为残留。
