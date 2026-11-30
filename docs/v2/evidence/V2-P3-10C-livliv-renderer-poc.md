# V2-P3-10C — LivLiveRenderer PoC：真实逐帧网格渲染后端接入 pet-stage

- **状态**：`IMPLEMENTED_UNVERIFIED`（代码/单测/[E2E-HOST] 真实 WebGL 像素完成；**白名单样本非正式角色，`[REAL-DEVICE]` 未做，10D 生命周期硬化未做**，不得 DONE）
- **开发位置**：worktree `ai-vtuber-workbench-rt2d-audit`，分支 `feat/whale-isle-v2-p3-10b-rt2d-contracts`（与 10B 同分支叠交，未合回）
- **日期**：2026-11-30
- **前置**：10B 契约（`baf4fbd`）+ owner 拍板 D10（ADR-007 Accepted）/ D2（白名单样本仅本地）

## 1. 开工前决策声明（AGENTS.md §2.1）

- **采用什么**：按 RT2D-G §4 落 `LivLiveRenderer`；**SDK 只在 pet-stage（DOM 侧）import**——pet-renderer 包无 DOM lib（V2-P2-12A 决策），经 `LivlivPlayerFactory` 注入结构化 `LivlivPlayerLike`（单测注入 Fake，全绿不依赖 SDK）；`PARAM_RANGES` 同路注入，parameterRange 上报**不预写死数值**；画布复用（dispose 不 release，release.ts 语义）；动作完成按可观测包络（增量 < ε 连续 8 帧），不用定时器猜时长。
- **不采用什么（为什么）**：不把 LivLiv 接成第 4 个 param-only `StageAdapter`（有状态无像素前车之鉴）；不在 pet-renderer 直接 `new Player`（DOM lib 缺失）；不使用 SDK `SpeechPlayer`/`/tracking`（双播/面捕红线，任务书 §12）；不 vendor SDK 源码（锁版 npm 依赖）；白名单样本模型**不进仓库不随包**（D2），E2E 缺模型时显式跳过。
- **验证路径、预算边界与回退方案**：验证 = `gen:contracts`（10B 已跑）→ typecheck → 契约单测（Fake Player）→ desktop-host build → **[E2E-HOST] 真实 WebGL 像素断言**（RT2D-G §5 #1–#9 子集 + #14 子集）→ `verify:gate`；预算 = 7 个业务源码文件（≤8）；回退 = 删新文件 + 摘除 types 三接口/main.ts 分支/package.json 依赖/NOTICES 行，即回 `10B`（`baf4fbd`）。

## 2. 交付物（7 个业务源码文件 + 2 个测试文件）

| # | 文件 | 内容 |
| --- | --- | --- |
| 1 | `packages/pet-renderer/src/livliv-renderer.ts`（新） | `LivLiveRenderer implements PetAvatarRenderer, ParametricRenderer`：load（renderer/meshModel 校验 → mountCanvas → 注入 Player → load(packagePath)）、play（motions 映射 → act/setAway/setExpression；未映射显式拒绝）、applyCommand（lip_sync/gaze/expression/body_pose 四通道路由 + assetVersion 世代闸）、可观测包络 motionCompletion（completed/interrupted）、失败保旧、画布复用 dispose、`squashPoseAt`（与既有渲染器同一 `squashAt` 手感）、getPose/getReport/getExpressionIds 断言面 |
| 2 | `packages/pet-renderer/src/types.ts` | `MeshRendererHost`（mountCanvas/detachCanvas/applyLayout/applySquash/setDevBadge）、`LivlivPlayerLike/LivlivPose/LivlivModelInfo/LivlivDriver/LivlivPlayerFactory`（结构化注入面，零 DOM 类型）、`ParametricRenderer` |
| 3 | `packages/pet-renderer/src/index.ts` | barrel 导出 |
| 4 | `apps/desktop-host/package.json` | `@livliv-dev/player@0.6.1` 精确锁版（**偏离 RT2D-G §13**：依赖在 desktop-host 而非 pet-renderer——SDK 只在 DOM 侧 import，见 §4 偏离记录） |
| 5 | `apps/desktop-host/src/renderer/pet-stage/main.ts` | `renderer='livliv'` 分支、`livlivMeshHost`（canvas 创建/挂载/布局/Q 弹/徽标）、`livlivPlayerFactory`（真实 Player + PARAM_RANGES）、**alpha 探针 WebGL 分支**（2D ctx=null 的画布经离屏 drawImage 回读）、舞台清媒体跳过 `data-livliv-canvas`、`__petStageTest.livlivReport/livlivPose/livlivExpressions/applyLivlivCommand/alphaState` 探针 |
| 6 | `docs/THIRD_PARTY_NOTICES.md` | `@livliv-dev/player@0.6.1` Apache-2.0 台账（SDK 画布角标义务 + D2 白名单边界） |
| 7 | `apps/desktop-host/e2e/livliv-renderer.e2e.spec.ts`（新，测试文件） | §5 断言集（见 §5） |

测试：`packages/pet-renderer/src/livliv-renderer.spec.ts`（6 例，Fake Player）。

## 3. 架构与诚实边界要点

- **渲染器包无 DOM lib**：SDK d.ts 引用 HTMLCanvasElement → 本包以结构化 `LivlivPlayerLike` 消费（接缝处 pet-stage 一次性收窄，注释注明）；单测 Fake 全绿不依赖 SDK。
- **失败保旧**：`player.load` 拒绝时渲染器如实抛 `CLIP_LOAD_FAILED`，SDK 语义保证旧模型原样保留；宿主回落画面归 10D。
- **画布复用**：`dispose()` 不传 `{release:true}`——Safari 拿不回已释放上下文 + Chromium 上下文数上限（release.ts）；E2E 快速切角色归 10D 断言。
- **SDK 画布自带 LivLiv 角标**（不可关，Apache-2.0 使用即合规）——`setDevBadge` 徽标在 DEV_ONLY 角色上挂 `DEV-ASSET-ONLY` 说明。
- **`preserveDrawingBuffer` 实证**：SDK 内部开启 → alpha 探针 `drawImage` 回读 WebGL 像素可行（RT2D-G §4.2 预警项的实测闭环）；首帧前 alpha=0 属正常穿透。

## 4. 与 RT2D-G 设计的偏离（如实）

1. **SDK 依赖位置**：§13 工单表写 pet-renderer/package.json 锁版；实际锁在 **apps/desktop-host/package.json**——SDK 只被 pet-stage import（DOM 侧），pet-renderer 经工厂注入。
2. **`MeshRendererHost.mountCanvas` 返回 `unknown`**（草案为 HTMLCanvasElement）——本包无 DOM lib；真实 canvas 由 pet-stage 传给 SDK。
3. **`applyCommand` 仅四通道**（lip_sync/expression/gaze/body_pose）——prop/fx/locomotion 不在 10C capabilities；physics 直写不做（SDK 链自演）。
4. **ParametricRenderer 暂缺 `pause/resume`**（草案有）——SDK Player 无显式暂停 API，归 10D 生命周期硬化。

## 5. 实测证据（全部真实执行）

| 项 | 结果 |
| --- | --- |
| `pnpm --filter @workbench/desktop-host add --save-exact @livliv-dev/player@0.6.1` | ✓（npm 存在 0.4.0–0.6.1；锁 0.6.1） |
| `pnpm typecheck` | 零错误（三轮踩坑后：LivlivPlayerLike 补 `params` 可写面 / livliv 分支进 renderer 联合类型 / `hit.action ?? 'idle'` 收窄） |
| `livliv-renderer.spec.ts` | **6/6**：装载与拒绝（非 livliv/缺 meshModel）、报告面（renderReady/capabilities 九值含 chain_physics/parameterRange 未登记键过滤）、load 失败（CLIP_LOAD_FAILED + 摘画布 + dispose 不 release + 重试装载）、play 映射（idle→setAway(false)/act/setAway(true)/setExpression/未映射拒绝）、包络（completed 8 帧收敛/interrupted 替换上报）、applyCommand（lip_sync 写 params + vowel 映射 wide→+1 round→−1/gaze explicit→lookAt pointer→交还/expression/assetVersion 不符忽略）、dispose（不 release + 摘画布 + contextLost 上报） |
| **[E2E-HOST] `livliv-renderer.e2e.spec.ts`** | **1/1（11.6s）**：中控台 `characterSelect('livliv-poc')`（userData 自定义角色，manifest 指向**本地白名单** `d03ft.livliv`，sha256=assetVersion）→ `canvas[data-livliv-canvas]` 上屏 → `livlivReport.renderReady=true + firstFrameAtMs + capabilities(webgl2/expression_set)` → **真实像素**：drawImage 回读 alpha 占比 > 5% + RGB 方差 > 1 → **呼吸**：1.2s 间隔 breath 相位不同 → **眨眼**：渲染器 60fps 侧 1.2s 滚动 `eyeLOpen` 最小值 < 0.2（页面轮询必然漏采 ~110ms 低谷的教训）→ **视线**：指针左/右 `eyeBallX` 符号翻转 → **表情**：applyCommand(angry) 前后画布 24×24 像素签名不同 → **动作**：`playAction('happy_maid')` → act(nod) → 包络收敛 → `motionCompletion={motionId:'happy_maid',status:'completed'}` → **NaN 冒烟**：60 帧参数全有限 → **探针翻转**：forceAlpha 200/10 → interactive/passthrough → **丢上下文**：`WEBGL_lose_context.loseContext()` → `contextLost=true + renderReady=false` |
| `pnpm verify:gate` | **9 过 / 0 跳过 / 0 待接线**（提交钩子二次确认） |

**踩坑记录**：① 基线 `loadCharacterManifest` 成功后的「清空舞台媒体」把刚挂的 livliv 画布一起删（`renderReady=true` 但画布脱离 DOM）→ 跳过 `data-livliv-canvas`（12A 同类坑的 fa38009 变体）；② `data[i+3] ?? 0 > 10` 运算符优先级陷阱（`??` 低于 `>`）→ 显式括号；③ 眨眼低谷 ~110ms，150ms 页面轮询必然漏采 → 渲染器 60fps 侧滚动最小值；④ `PlaybackPose.expr` 在 0.6.1 不回显表达式权重（恒空）→ 表情按 §5 #7 本义改像素差断言；⑤ SDK `act()` 词表排除 `away`（setAway 专管打盹）→ 渲染器映射特判；⑥ Playwright `waitForFunction(fn, arg, options)` 三参签名（二参会把 options 当 arg，超时变 30s 默认）。

## 6. 诚实边界（上限 IMPLEMENTED_UNVERIFIED 的原因）

1. **白名单样本不是正式角色**：d03ft 为上游样本（许可仅本地），无正式鲸屿角色 `.livliv` 包（生产路线 10M，小星冻结未解除）。
2. **`[REAL-DEVICE]` 未做**：Mac mini M4 / Win11 RX6600XT、透明边缘目检、双桌宠、桌宠+星露谷/ OBS 同开、链物理衰减时长（本 E2E 只做 NaN 冒烟）。
3. **10D 生命周期硬化未做**：切换次序（新 renderReady 后再 dispose 旧渲染器）、pause/resume、contextLost 回落画面。
4. **口型/编排/OBS/烘焙**：10E–10J。
5. **SDK 行为依赖锁版**：`PlaybackPose.expr` 不回显、角标不可关均为 0.6.1 行为；升级须复评（RT2D-F §3 格式矩阵）。

## 7. 回退方案

删 `livliv-renderer.ts` + `livliv-renderer.spec.ts` + e2e spec；摘除 `types.ts` 三接口与 barrel 行；摘除 pet-stage 分支/注入面/探针/探针 WebGL 分支/清媒体跳过；`pnpm --filter @workbench/desktop-host remove @livliv-dev/player`；撤 NOTICES 行 → 即回 `10B`（`baf4fbd`）。无数据迁移、无行为残留（`'livliv'` 枚举值保留——10B 已独立可回退）。
