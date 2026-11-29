# V2-P2-12A — 分层 2D 原型（第一刀）：单图程序动画验证 pose-live 渲染路线

- **状态**：`IMPLEMENTED_UNVERIFIED`（代码/单测/E2E-HOST 完成；**两轮 owner 目视反馈（不自然+鼠标无反应 / 闭眼+气泡）均已定位修复并经 E2E 实证，待 owner 三次目视验收**，未达 DONE）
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
| 2 | `packages/shared-protocol/src/index.ts` | `PetRendererTypeSchema += 'pose-live'`；manifest 加 `livePuppet` optional + superRefine；**`bubbleAnchor?: { headYRatio }`（二次修复：气泡锚点随角色）**；re-export |
| 3 | `packages/shared-protocol/src/registry.ts` | 登记 6 条契约（编号 148–153） |
| 4 | `packages/pet-renderer/src/pose-live.ts`（新） | PoseLiveRenderer：分层几何（contain-fit 单点 `geometryOf`）、呼吸/眨眼/视差/Q 弹帧循环、`applyDisplayBox`（petScale 联动）、诚实空 `onEnded` |
| 5 | `packages/pet-renderer/src/index.ts` | barrel 导出 |
| 6 | `apps/desktop-host/src/renderer/pet-stage/main.ts` | pose-live 分发分支 + `poseLiveLayerFactory`（div + data-live-layer）+ window pointermove 归一化 [-1,1] + applyStageScale 钩子 + 三个 clip 播放点照顾新联合类型 |
| 7 | `apps/desktop-host/src/main/character-registry.ts` | BUILTIN_CHARACTERS 加 `gemini-astral-proto`（builtin 第二角色） |
| 8 | `apps/desktop-host/src/main/character-persona.ts` | PERSONA_PRESETS 加同名「小星（双子星灵）」人设与鱼类雷区（与 aboutme-kimi 撞名系有意：同一角色两条渲染路线共用人设） |

资产：`packages/pet-renderer/assets/gemini-astral/{gemini-astral-anchor-live.png, manifest-proto.json}`（随 build 拷入 pet-stage/assets）。测试：`pose-live.spec.ts`（17 例）、`e2e/pose-live-proto.e2e.spec.ts`（1 例，含真实指针交互 + 闭眼覆盖 + 气泡锚点）。

## 5. 验证证据（全部真实执行）

| 项 | 结果 |
| --- | --- |
| `pnpm gen:contracts` | 6 个新 JSON Schema + PetAvatarManifest/PetRendererType/PetDesktopPrefs/workbench.schema.json + `protocol_models.py` 重生成（153 契约） |
| `pnpm typecheck` | tsc -b 零错误（strict + noUncheckedIndexedAccess） |
| `pose-live.spec.ts` | **16/16**（分层顺序/contain-fit 几何/**底图真 `<img>` + 头层/眼区挂载层级**/呼吸相位精确断言/眨眼调度与复原/**眼睑贴片 transform 拉伸几何 + 闭合落满 + 睁眼收回**/双眼同步/视差收敛与回中/Q 弹起压与复位/睡眠常闭眼/未注册动作报错/ended 永不上报/applyDisplayBox 联动/dispose/幂等/契约 superRefine/COMMERCIAL_READY 分支/无 lidRegion 退化/blink=false/https 透传/路径归一化/**宿主 video handle 空操作 + 缺 idle 回落**） |
| E2E `[E2E-HOST]` `pose-live-proto.e2e.spec.ts` | **1/1**。真实 Electron 冷启动 → 中控台 `characterSelect('gemini-astral-proto')` → pet 窗自动换装 → 分层上屏且**底图是真 `<img>`（naturalWidth 1024、object-fit contain、挂 root）**、头层挂 root、眼区是头层子元素且坐标相对头层 → 呼吸双采样不同 → 眨眼真实发生 → **sleep_mute 精确断言**（lash `scaleY(0.1)`、lid opacity 1、lid 矩形覆盖整个眼盒）+ 闭眼截图 → **真实指针交互**：pointermove 到达渲染层 3 次、头层视差 `translate(-0.6px, -0.66px) rotate(-0.179deg)`、**拖动使窗口 (80,80)→(348,308)**、**右键经 alpha 判定（255）触发 `openContextMenu`** → 性能采样 |
| 截图目检（几何校准） | `artifacts/v2-p2-12a-pose-live-proto.png`：小星完整清晰、无白边无裁切残缺；**异色瞳方向正确（左紫右金）**；睁眼无错位/重影；头身拼接处无硬缝、无双重轮廓 → **单次目测标定直接可用，未消耗修正预算** |
| 性能对照（同窗顺序单采样，交互后静息 2.5s） | 小鲸 WebM：FPS **60.8** / heap 19.6MB / Renderer CPU **18.5%**；pose-live：FPS **60.8** / heap 19.6MB / CPU **15.7%**（`artifacts/v2-p2-12a-perf-sample.json`；CPU 为 ps 瞬时采样衰减均值，只作路线对照参考；拖动/右键刚结束时采样会虚高至 ~29%，已改为静息后采样） |
| `pnpm verify:gate` | **9 过 / 0 跳过 / 0 待接线**（修复轮：Gate 3 曾因工具残留副本 `packages/pet-renderer/src/.zwork/artifacts/<hash>/pose-live.ts` 被 coverage.include 当作源文件统计（0 覆盖）而报 89.2%，**清理残留后真实分支覆盖 90.11%**；另补 1 例覆盖宿主 video handle 空操作与缺 idle 回落） |

**踩坑记录**：① 渲染器包无 DOM lib → rAF/页面尺寸必须注入（`scheduleFrame`/`displayBox`），不能像 pose-skin 那样直接用 `document`；② `Record<string,string>` 索引访问在 noUncheckedIndexedAccess 下返回 `string|undefined`，spec 断言需统一守卫；③ E2E 的临时 userData 目录跨运行残留偏好 → 第二次启动直接载入小星导致「等小鲸 video」超时——**隔离目录必须每次清空**；④ `app.evaluate()` 返回 Promise，忘了 await 使 pgrep 拿到 `[object Promise]` → CPU 采样 null；⑤ macOS `pgrep -P` 仍要求模式参数；⑥ **工具残留副本会被 coverage.include 误统计**（见 §5b 踩坑 ⑦）。

### 5b. Owner 验收反馈与修复（第一刀 → 修复轮，2026-11-29）

Owner 目视验收第一刀后反馈两点：**「感觉不太自然」**、**「小星这个角色不能用鼠标进行交互，右键跟拖动都没反应」**。取证（`artifacts/pose-live-diag*.mjs`，产物 `artifacts/pose-live-diag/`）定位出**四个真实 bug + 一个标定错误**，全部修复并经 E2E 实证：

| # | 症状 | 根因（取证方式） | 修复 |
| --- | --- | --- | --- |
| 1 | 眨眼/睡眠闭眼**肉眼不可见**，主人看到的只是一张静态图在缓慢缩放 | 眼睑/睫线是头层子元素，却用**舞台绝对坐标**定位（`offsetX + eye.x*scale`）→ 被摆到头层框外、被头层遮罩吃掉。DOM 状态生效（opacity 1 / scaleY 0.1 持续 2s）但截图与静息**字节级相同** | 引入 `Frame{origin,stage}`：子元素用**相对头层**坐标；E2E 断言 `lid.left < head.left` |
| 2 | 右键、拖动、悬停视差**全部无反应**（窗口永久穿透） | `sampleAlphaAtStage` 只认 video/canvas/img 像素；首版底图是 `div + background-image` → **无像素可探 → alpha 恒 0** | 底图改**真 `<img>`**（`object-fit: contain` 铺满舞台盒，与 pose-skin 同一命中几何），工厂 `spec.imageSrc` 时创建 `<img>`；**不设 `crossOrigin`**（file:// 下匿名 CORS 直接加载失败，与 pose-skin 的自定义协议不同）；宿主 `loadCharacterManifest` 的旧媒体清理跳过 `[data-live-layer]` 内元素（否则新底图被当旧残留删掉） |
| 3 | 呼吸只缩身体、头不动（「不自然」的第二个来源） | 首版把 `parent:'root'` 实现成「直接进舞台」，头层没挂在根容器里 | `LiveLayerSpec.parent` 语义改为 `'stage'` 仅根层；`'root'` = 根容器内；头层挂 root → 随呼吸缩放 |
| 4 | 闭眼贴片是一块**方形皮肤**盖住双眼 | 鼻梁 42px 窄条横拉 3.2× → 纹理条纹化；椭圆径向遮罩边缘半透明 → 眼睛从边缘透出；双线性 mask-composite 在 Chromium 行为不符预期（只剩倒三角） | 眼睑贴片 = **脸中央干净皮肤块 1:1 对齐**（复用 cropStyle 已验证路径）+ **CSS `transform: translate(dx,dy) scale(kx, ky·drop)`** 拉伸到眼盒（★ `background-size` 纵向放大后 Chromium 的 `background-position` 偏移与手算不符，贴片跑到鼻梁；transform 走合成路径精确）；椭圆圆角 `46% / 52%` 去矩形感；落下动画 = 同一 transform 的 scaleY 系数（origin 顶边） |
| 5 | 眼盒标定偏移 | 目测网格读数累计偏差 ~60 源 px；皮肤切片一度切到垂发与嘴角（放大成竖纹/迷你嘴） | **直接在源图 20px 网格叠框读数**：左眼 (296,396,128,88) / 右眼 (448,378,140,96)；皮肤块由脚本搜索最小方差纯肤色区 (398,514,72,30) / (515,486,80,30)；视差 3px/1.2° → **2px/0.6°**（±2px 实测无重影，10px 夸张实验才露底） |

**弱断言教训**：第一刀 E2E 的 `transform.includes('0.1')` 被普通眨眼过渡帧蒙混（闭眼根本不可见时仍「通过」）。修复后全部改为**精确断言**（`=== 'scaleY(0.1)'` + lid opacity `=== '1'` + 贴片矩形覆盖眼盒）并新增真实指针交互用例。

**取证踩坑**：⑥ Chromium `mask-composite: intersect` 实际 computed 为 `source-in, source-in`，双线性渐变 mask 行为不符预期；⑦ `apply_patch` 失败时工具在 `src/.zwork/artifacts/<hash>/` 留下源文件副本，被 `coverage.include` 当作 0 覆盖源文件统计 → Gate 3 虚报 89.2%，清理后真实值 90.11%；⑧ 截图坐标不要手算（DPR/contain 偏移/窗口位置三重叠加极易错），一律从 DOM `getBoundingClientRect()` 取。

**仍待 owner 目视验收**：闭眼观感（皮肤贴片是否自然、闭眼线位置）、视差幅度是否舒适、呼吸可感知度。

### 5c. Owner 二次验收反馈与修复（2026-11-30）

Owner 二次目视反馈两点：**「闭眼有问题」**（截图：左眼一块白斑、右眼仍睁着）、**「气泡位置也不对」**（气泡浮在猫耳上方约一个头高）。

| 症状 | 根因 | 修复 |
| --- | --- | --- |
| 右眼没盖住、左眼只盖上半（「独眼龙」） | ① 眼睑贴片加了 `border-radius: 46% / 52%` 椭圆——切片元素本身只有 ~6px 高，椭圆再经 `scale(≈2, ≈3)` 拉伸后上下边缘变成大弧 → 眼盒上下沿露出（眉毛带 + 虹膜下半可见）；② 眼盒右沿没含外眼角睫毛（右眼外眼角在源 x≈610，眼盒右沿 600） | 去圆角（纯皮肤矩形与眼周同色，直边不可见）；眼盒外扩：左 (286,396,146,94) / 右 (444,386,170,96) |
| 气泡浮在头顶上一个头高 | 气泡锚点 `headYRatio: 0.34` 是 **a867b18 气泡系统重设计时为 webm 角色硬编码的全局值**，从未按角色区分；小星全身立绘头顶在画布 ~2%，0.34 落在脸中部 → 气泡被推到 y≈50–88 | **契约先行**：`PetAvatarManifest.bubbleAnchor?: { headYRatio: 0.05–0.65 }`（gen:contracts 导出）；渲染层 `syncBubbleContext` 读 `renderer.manifest?.bubbleAnchor?.headYRatio ?? 0.34`（webm 不填兼容）；小星 manifest 设 **0.12**。实测气泡顶到画布顶 margin（y 6–44），底边距猫耳尖 ≈ 40px = 气泡自身高度 + 尾巴，已无「浮高」 |

**实证**：`pose-live.spec` **17/17**（+bubbleAnchor 契约范围用例）；E2E 新增断言：**两眼贴片矩形与各自眼盒（lash offset* 布局盒）四边误差 <1.5px、贴片无圆角**；**气泡底边 ≤ 头顶 + 气泡高 + 10**，且与 webm 默认锚点 0.34 的落点相距 >20px（证明确实走了角色锚点）。E2E 截图 `artifacts/v2-p2-12a-pose-live-{sleep,bubble}.png`。

**诚实边界**：闭眼仍是「肤色矩形贴片 + 睫线压缩」——零素材路线的本质上限，贴片比眼周略亮、边缘可见；要自然闭眼必须分层 rig 自带眼睑图层（第二刀）。

### 5d. 打磨轮（2026-11-30，owner「继续调试、打磨」）

取证（`artifacts/pose-live-diag6.mjs`：MutationObserver 逐帧记录眨眼时序 + 四角视差 + 1x 实机截图）发现三处可感知的「不自然」并修复：

| 问题 | 取证 | 修复 |
| --- | --- | --- |
| **眨眼是「闪一下」** | 眨眼全程 134ms，闭合仅停 1 帧（scaleY 峰值下一帧即开）；包络 45/15/40 且 manifest idle `blinkDurationMs` 只有 150 | 包络改 **闭合 35% / 停留 30% / 睁开 35%**；manifest idle 150→**280**、happy_maid 130→**220**。修后实测 266ms、闭合停留 83ms |
| **闭眼贴片「一块亮」** | 眼周参考色 (196,149,188) 偏暗紫（刘海投影），而最干净皮肤块 (253,227,226)——阴影区方差 >150 无干净匹配 | 贴片叠自上而下渐隐的紫阴影（CSS 多背景 `linear-gradient(rgba(96,64,128,.52) → .16 55% → .04)`），上缘融进刘海拔阴影；仍是矩形但不再是白斑 |
| **呼吸只是「缓慢缩放」** | root scaleY ±0.8% 在 260px 舞台仅 ±2px，全身等比缩放无头身联动 | 契约 `LivePuppetLayer.breathLiftPx`（0–6，默认 0）：头层 y 随呼吸相位正弦浮动（与 root 缩放同相位，吸气微升）；小星 1.2px |

**验证**：`pose-live.spec` **18/18**（+呼吸浮动相位精确断言：相位 0.25 头层 −2px 且 root 吸气放大、相位 0.75 +2px）；gen:contracts（LivePuppetLayer schema 导出）；typecheck/build；`verify:gate` **9 过/0 跳过**。
**★ 本轮 E2E 未跑通**：owner 正在运行 Whale Isle 实例（真实 userData，pid 68621）持有单例锁，E2E 的第二个 Electron 无法启动。已给 E2E 加**单实例护栏**（`pgrep` 检测 → 0.5s 内明确报错「请先退出桌宠再跑 E2E」，替代原 240s 沉默超时），护栏本身已验证；渲染改动的真实 Electron E2E 待 owner 退出实例后补跑（命令：`pnpm exec vitest run --config artifacts/vitest.e2e.config.mts`）。

## 6. 诚实边界与待真机/人工验收项（IMPLEMENTED_UNVERIFIED 原因）

1. **观感验收未做**：闭眼皮肤贴片是否自然、视差幅度是否舒适、呼吸是否可感知——待 owner 目视验收（修复轮后为**二次验收**）。
2. **E2E 是 `[E2E-HOST]` 不是 `[REAL-DEVICE]`**：真实 Electron 渲染链路已验（含 CDP 真实指针拖动/右键），但非真机长跑；FPS/CPU 为本机单采样对照，非统计结论。
3. ~~**alpha 穿透探针未适配**~~ → **已修复**（修复轮）：底图改真 `<img>` 后探针可回读（E2E 实证 alpha=255、拖动改窗口位置、右键触发 openContextMenu）；但**拍头（mousedown 命中头部区域）与甩抛**未单独验证。
4. **12 态语义映射未做**：仅 3 态注册；雷区反射触发 rage_spray 时本角色无动作可播（保持 idle），气泡/记账不受影响。
5. **未做窗口巡逻/拖拽甩抛下的分层表现验证**（squashPoseAt 手感接口已对齐，未实测）。
6. **闭眼贴片是「皮肤拉伸」而非真眼形**：零素材约束下的折中，圆角贴片 + 睫线压缩；正式做法需分层 rig 自带眼睑图层（第二刀）。
7. 权利边界：研究用途；三开关恒 false；不得进商业发行包。

## 7. 第二刀展望（待 owner 验收本刀后定）

分层 rig 数据（取代单次目测标定）、alpha 探针适配、12 态映射、眨眼皮肤切片自动采样、姿态切换（呼吸之外的第二张图交叉淡入）、长跑性能统计。
