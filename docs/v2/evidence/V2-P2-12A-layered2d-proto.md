# V2-P2-12A — 分层 2D 原型（第一刀）：单图程序动画验证 pose-live 渲染路线

- **状态**：`IMPLEMENTED_UNVERIFIED`（代码/单测/E2E-HOST 完成；**观感与真机项待 owner 目视验收**，未达 DONE）
- **开发位置**：独立 worktree `/Users/jiaqi/Documents/vibe/ai-vtuber-workbench-layered2d-p1`（分支 `feat/whale-isle-v2-12a-layered2d-proto`，基线 `fa38009`），验证通过等 owner 验收后合回
- **日期**：2026-11-29
- **上游**：Owner 批准的《仅依赖生图模型的实时二维桌宠动画技术研究》立项（「用独立 worktree 走第一刀最小原型」）

## 1. 目标与范围（第一刀三件事）

验证「**零新生成视频**」的二维桌宠路线：用一张已批准的原创定妆图 + 程序动画，在真实 Electron 桌宠窗口渲染，并与小鲸 WebM 路线（webm-alpha，115 文件预制视频）实测性能/观感对照。第一刀只做三件事：**呼吸 / 眨眼（含指针视差与切换 Q 弹）/ 睡眠常闭眼**。

## 2. 决策声明（开工前）

- **采用什么**：新增 `PetRendererType='pose-live'` 渲染器 `PoseLiveRenderer`——渲染器只做几何计算与动画调度（呼吸正弦/眨眼状态机/指针视差缓动/Q 弹复用 `squashAt`），DOM 全部经 `LiveLayerFactory` 注入（生产 = div + background-image 裁切；测试 = 录制型 Fake）；契约先行：`live-puppet.ts` 6 个 Zod Schema（Layer/BlinkZone 含 `lidRegion` 皮肤切片/Breath/State/Config）+ `PetAvatarManifest.livePuppet` 可选字段 + superRefine 强制（renderer='pose-live' 必须带配置）+ registry 登记 6 条 → gen:contracts 跨语言导出（契约 147→153）。
- **不采用什么**：① 不用 Live2D（本刀验证的是生图-only 路线，Live2D 需要全新 rig 管线）；② 不改 12 态语义层（manifest 只注册 idle/happy_maid/sleep_mute 三态，其余动作抛 `ACTION_NOT_IN_MANIFEST` 由宿主静默吞掉——映射层留第二刀）；③ **不触发 ended 信号**（静态分层图没有「播完」语义，与 PoseSkinRenderer V2-P2-11D 诚实口径一致，避免空氛围池的未知续播行为）；④ 不解除小星素材冻结、不动 V2-P4-01 唯一 NEXT、不烧任何生成额度（零新生图，锚点图是 V2-P2-10 已批准的 rev3 定妆图的**本地派生**）。
- **验证路径**：契约 → gen:contracts → typecheck → 渲染器确定性单测（注入时钟/帧调度/Fake 工厂）→ desktop-host build → 真实 Electron E2E（切角色→分层断言→动效探针→截图→性能采样）→ 全量 verify:gate。
- **预算边界**：单工单 ≤8 业务源码文件（实际 8 个）；E2E 性能采样为本机单采样对照（非长跑统计）；眼区几何允许一次坐标修正（E2E 截图目检后确认无需修正）。
- **失败回退方案**：pose-live 是纯新增枚举值 + 可选字段——既有 manifest/角色/渲染器零改动（`mirrorAllowed` 语义逐字未动）；若路线被否决，回退 = 删除 8 个文件 + 契约字段（无数据迁移，无行为残留）。

## 3. 零生成素材处理（本地派生，如实记录）

- 源：`gemini-astral-anchor.png`（1024×1536，V2-P2-10 定妆锚点 rev3，sha256 `f9b03735…b2e4`，`revisionStatus=approved_as_anchor`，asset-provenance.json 在册）。
- 处理：锚点 RGB **无 alpha 通道**（背景均匀浅粉 ~253,246,243）→ PIL 边缘泛洪去底（TOL=30 曼哈顿色距）+ MinFilter(3) 腐蚀 + GaussianBlur(0.8) 羽化 → `gemini-astral-anchor-live.png`（1024×1536 RGBA，背景移除 50.3%）。
- **目视 QA 通过**：发丝/猫耳/裙摆/尾部边缘完好，主体镂空正确。
- 许可口径：小星为 Owner 委托生成的原创角色设计；本图为其派生处理产物；`licenseScope=DEV_ONLY_NON_COMMERCIAL`、manifest 顶层 `mirrorAllowed=false`（异色瞳角色级一票否决，V2-P2-11B 闸门语义逐字未动）、三权利开关维持关闭。

## 4. 交付物（8 业务源码文件，符合 ≤8 硬限）

| # | 文件 | 内容 |
| --- | --- | --- |
| 1 | `packages/shared-protocol/src/live-puppet.ts`（新） | LivePuppetRegion/Layer/BlinkZone（含 lidRegion）/Breath/State/Config 六契约 |
| 2 | `packages/shared-protocol/src/index.ts` | `PetRendererTypeSchema += 'pose-live'`；manifest 加 `livePuppet` optional + superRefine；re-export |
| 3 | `packages/shared-protocol/src/registry.ts` | 登记 6 条契约（编号 148–153） |
| 4 | `packages/pet-renderer/src/pose-live.ts`（新） | PoseLiveRenderer：分层几何（contain-fit 单点 `geometryOf`）、呼吸/眨眼/视差/Q 弹帧循环、`applyDisplayBox`（petScale 联动）、诚实空 `onEnded` |
| 5 | `packages/pet-renderer/src/index.ts` | barrel 导出 |
| 6 | `apps/desktop-host/src/renderer/pet-stage/main.ts` | pose-live 分发分支 + `poseLiveLayerFactory`（div + data-live-layer）+ window pointermove 归一化 [-1,1] + applyStageScale 钩子 + 三个 clip 播放点照顾新联合类型 |
| 7 | `apps/desktop-host/src/main/character-registry.ts` | BUILTIN_CHARACTERS 加 `gemini-astral-proto`（builtin 第二角色） |
| 8 | `apps/desktop-host/src/main/character-persona.ts` | PERSONA_PRESETS 加同名「小星（双子星灵）」人设与鱼类雷区（与 aboutme-kimi 撞名系有意：同一角色两条渲染路线共用人设） |

资产：`packages/pet-renderer/assets/gemini-astral/{gemini-astral-anchor-live.png, manifest-proto.json}`（随 build 拷入 pet-stage/assets）。测试：`pose-live.spec.ts`（15 例）、`e2e/pose-live-proto.e2e.spec.ts`（1 例）。

## 5. 验证证据（全部真实执行）

| 项 | 结果 |
| --- | --- |
| `pnpm gen:contracts` | 6 个新 JSON Schema + PetAvatarManifest/PetRendererType/PetDesktopPrefs/workbench.schema.json + `protocol_models.py` 重生成（153 契约） |
| `pnpm typecheck` | tsc -b 零错误（strict + noUncheckedIndexedAccess） |
| `pose-live.spec.ts` | **15/15**（分层顺序/contain-fit 几何/呼吸相位精确断言/眨眼调度与复原/双眼同步/视差收敛与回中/Q 弹起压与复位/睡眠常闭眼/未注册动作报错/ended 永不上报/applyDisplayBox 联动/dispose/幂等/契约 superRefine/COMMERCIAL_READY 分支/无 lidRegion 退化/blink=false/https 透传/路径归一化） |
| E2E `[E2E-HOST]` `pose-live-proto.e2e.spec.ts` | **1/1（连跑 2 次通过；第 1 次失败为 userData 残留偏好导致基线角色错位，修为每次全新 userData）**。真实 Electron 冷启动 → 中控台 `characterSelect('gemini-astral-proto')` → pet 窗自动换装 → 分层 root/base/head/lid×2/lash×2 全部上屏 → background 命中锚点图 → 呼吸 transform 双采样不同 → 眨眼真实发生（lid opacity 1→0）→ sleep_mute 常闭眼路径可用 → 截图留证 |
| 截图目检（几何校准） | `artifacts/v2-p2-12a-pose-live-proto.png`：小星完整清晰、无白边无裁切残缺；**异色瞳方向正确（左紫右金）**；睁眼无错位/重影；头身拼接处无硬缝、无双重轮廓 → **单次目测标定直接可用，未消耗修正预算** |
| 性能对照（同窗顺序单采样） | 小鲸 WebM：FPS **60.8** / heap 19.6MB / Renderer CPU **18.2%**；pose-live：FPS **60.8** / heap 19.6MB / CPU **14.8%**（`artifacts/v2-p2-12a-perf-sample.json`；CPU 为 ps 瞬时采样衰减均值，只作路线对照参考） |
| `pnpm verify:gate` | **9 过 / 0 跳过 / 0 待接线**（Gate 1 含死代码检查 + 打包护栏、Gate 2、Gate 3 分支覆盖 ≥90%（首跑 89.95% 被门槛真实拦下 → 补 6 例分支强化后 90%+）、Gate 4） |

**踩坑记录**：① 渲染器包无 DOM lib → rAF/页面尺寸必须注入（`scheduleFrame`/`displayBox`），不能像 pose-skin 那样直接用 `document`；② `Record<string,string>` 索引访问在 noUncheckedIndexedAccess 下返回 `string|undefined`，spec 断言需统一守卫；③ E2E 的临时 userData 目录跨运行残留偏好 → 第二次启动直接载入小星导致「等小鲸 video」超时——**隔离目录必须每次清空**；④ `app.evaluate()` 返回 Promise，忘了 await 使 pgrep 拿到 `[object Promise]` → CPU 采样 null；⑤ macOS `pgrep -P` 仍要求模式参数。

## 6. 诚实边界与待真机/人工验收项（IMPLEMENTED_UNVERIFIED 原因）

1. **观感验收未做**：眨眼（皮肤切片盖眼 + 睫线压缩）在真实桌面观感是否自然、视差幅度是否舒适、呼吸是否可感知——全部待 owner 目视验收（本刀最大的未验面）。
2. **E2E 是 `[E2E-HOST]` 不是 `[REAL-DEVICE]`**：真实 Electron 渲染链路已验，但非真机长跑；FPS/CPU 为本机单采样对照，非统计结论。
3. **alpha 穿透探针未适配**：`createAlphaProbe` 消费 video/canvas/img 像素，pose-live 是 div + background-image → 点击穿透/拍头交互在本角色上未验证（第二刀把锚点图画到探针 canvas 或按层 bbox 判定）。
4. **12 态语义映射未做**：仅 3 态注册；雷区反射触发 rage_spray 时本角色无动作可播（保持 idle），气泡/记账不受影响。
5. **未做窗口巡逻/拖拽甩抛下的分层表现验证**（squashPoseAt 手感接口已对齐，未实测）。
6. **无 lidRegion 的眨眼是观感降级**（露出睁眼）；正式清单必须提供皮肤切片。
7. 权利边界：研究用途；三开关恒 false；不得进商业发行包。

## 7. 第二刀展望（待 owner 验收本刀后定）

分层 rig 数据（取代单次目测标定）、alpha 探针适配、12 态映射、眨眼皮肤切片自动采样、姿态切换（呼吸之外的第二张图交叉淡入）、长跑性能统计。
