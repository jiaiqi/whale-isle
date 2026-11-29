# RT2D-A1 · 鲸屿差距审计（渲染 / 动作 / 语音 / 契约）

- **基线**：`feat/whale-isle-v2` @ `fa38009e7c23c1ee661638db7a6a481905bffe47`（worktree `/Users/jiaqi/Documents/vibe/ai-vtuber-workbench-rt2d-audit`，分支 `feat/whale-isle-v2-p3-10a-rt2d-gap-audit`，工作树干净）。**本文所有行号均为该树实读**。
- **在途参考**：`08b2a31`（`feat/whale-isle-v2-12a-layered2d-proto`，未合入，仅经 `git show` 只读审阅）。
- **日期**：2026-11-30 · **性质**：只读源码审计，不改任何产品代码。
- **证据分级**（沿用鲸屿口径）：**一手代码·实读** = 本轮逐行读到的实现；**[E2E-HOST]** = 引用既有证据文档、本轮未复跑；**[DOC-ONLY]** = 只有注释/文档声明、代码未兑现；**UNVERIFIED** = 本轮未查或查不到。
- **范围**：任务书 §8 前半 + §10/§11/§12 的「现状面」。许可证审查、参考仓（LivLiv / RuiC-2D / Halfbody Skill / PSD2Live）机制、PoC 设计均不在本文件。

---

## 0. 与现有文档冲突 / 过时（如实）

| # | 文档声明 | 代码现状（fa38009） | 判定 |
| --- | --- | --- | --- |
| 0.1 | `AGENTS.md §1.1`：「透明桌宠窗口**统一**使用 Chromium 原生 VP9-Alpha `.webm` 双 `<video>` 交叉淡入渲染，预留 `Live2DRenderer` 扩展接口」 | 实际有 **3 个**已合入渲染器：`WebmVideoRenderer` / `SpritesheetRenderer`（Canvas 2D 逐帧）/ `PoseSkinRenderer`（`<img>` 静态姿势），按 `manifest.renderer` 三分支分发（`apps/desktop-host/src/renderer/pet-stage/main.ts:644-660`）；在途第 4 个 `PoseLiveRenderer`（div + background-image）。**不存在名为 `Live2DRenderer` 的接口**，扩展口是通用接口 `PetAvatarRenderer`（`packages/pet-renderer/src/types.ts:59-83`）。`PetRendererTypeSchema` 声明了 `'live2d'`（`packages/shared-protocol/src/index.ts:15`）但 **pet-renderer 无任何 live2d 实现**；main.ts 分支把非 sprite/非 pose-skin 一律落到 `WebmVideoRenderer`（`:659-660`）→ `renderer:'live2d'` 的清单会被**静默当成 webm 播**。 | **过时 + 有一处隐患**（声明值无实现） |
| 0.2 | `AGENTS.md §1.4`：OBS 透明图层源端口 `18765` | 全仓主进程 **零命中** `18765` / `obs-overlay`（grep `apps/desktop-host/src/main`）；renderer 目录只有 `director / pet-stage / tray-popover` 三个 HTML 入口。OBS 挂件实际由 `webui-server.ts` 的 `/obs` 路由以**字符串 HTML** 提供（`apps/desktop-host/src/main/webui-server.ts:417-424`），默认端口 **`18_780`**（`:144`）。 | **过时**（端口与模块归属均不符） |
| 0.3 | `AGENTS.md §1.4` + `§3.2`：OBS 透明图层源是「直播表现」的一环 | `/obs` 页面是**纯文字状态卡**：角色名、工具标签、回执卡、互动榜（`webui-server.ts:417-760` 内无 `<canvas>` / `<video>` / `<img>` / WebGL / 口型 / 表情渲染）。`LiveObsStagePayload` 带 `expression / lyrics / activeSongTitle`（`packages/live-stream-hub/src/live-runtime.ts:576-593`），但页面脚本只消费 `liveStage.engagement`（`webui-server.ts` 的 `renderEngagement`）。 | **名实不符**：有「OBS 舞台」数据契约，无「OBS 角色像素」 |
| 0.4 | `packages/pet-renderer/src/stage-runtime.ts:2-5` 头注释：「统一 2D / Live2D / VRM 3D 舞台化身调度层……切换后端时自动保留并重放场景、表情、口型包络（映射至 VRM BlendShapes / Live2D ParamMouth*）、舞蹈动作」 | 四个 Adapter 全是**纯参数状态容器**：无 canvas、无 WebGL、无 pixi/three/cubism 导入（文件唯一 import 是 `@workbench/shared-protocol`，`:8-22`）；`applyLipSync` 只是把 frame 存进字段（`Desktop2d :162-164` / `Live2d :229-233` / `Vrm3d :300-307`）；快照里 **`realDeviceRenderVerified: false` 硬编码**（`:487`）。「映射」在参数层为真，「渲染」为零。 | **[DOC-ONLY]**（注释暗示渲染，代码只有状态） |
| 0.5 | `apps/desktop-host/src/main/v2-kernel-host.ts:785-815`：为 `char_xiaojing` 注册 `live2d`（`assets/stage/live2d/char_xiaojing.model3.json`）与 `vrm-3d`（`assets/stage/vrm/char_xiaojing.vrm`）绑定 | `assets/stage/` 目录**不存在**；全仓（排除 node_modules）**零个** `.moc3` / `.model3.json` / `.vrm` 文件。绑定指向不存在的资产。 | **悬空引用** |
| 0.6 | `docs/v2/CURRENT.md` 11X 条目：「『情绪 → 动作』链在运行期是断的（`actionForEmotion` / `speakWithEmotion` 都只有 spec 消费、无生产消费方）」 | `speakWithEmotion` 仍定义于 `pet-stage/main.ts:2041`，全仓**零调用方**；其内部 `AudioLeaseManager` 适配器是空骨架（`:2010-2036`，注释自述「真实实现：`<audio>.play()` + onended」，`abort()` 为空）。 | **仍为真**（11X 口径准确，未修） |
| 0.7 | 任务书 §20：「保留 ADR-005 的 VRM 1.0 优先舞台路线」 | 仓库内有 VRM **生产管线**（`apps/desktop-host/src/main/pipeline-3d.ts`，含 `hasLipSyncVisemes` 检测 `:132/142`），但**无 VRM 运行时渲染器**；`Vrm3dStageAdapter` 是参数壳（`stage-runtime.ts:259-331`）。本轮**不评价** ADR 方向，只记录「路线已定、运行时为零」。 | **记录差距** |
| 0.8 | 命名陷阱：`PerformanceChannel`（`packages/shared-protocol/src/voice.ts:231-236`） | 取值 `private_desktop / livestream_public / commercial_distribution` —— 是**版权分发渠道**，**不是** §11 的「表演通道」。§11 要的动作通道在现有契约里**没有对应概念**。 | **命名冲突**，后续设计必须避开 |

---

## 1. 审计方法

1. **问题复述**：在 fa38009 树上，鲸屿「渲染 / 动作生命周期 / 语音口型 / 契约」四层的**真实现状**是什么；哪些是像素实现、哪些只是参数状态；哪些契约有生产消费方；与任务书 §9/§10/§11 的要求各差多少。
2. **读法**：从出口读起（`pet-renderer/src/index.ts` barrel → `types.ts` 接口 → 各实现 → 宿主 `pet-stage/main.ts` 装配 → 主进程 `v2-kernel-host.ts` / `index.ts` 接线 → OBS 侧 `webui-server.ts`）。每个「接口存在」都追问「谁消费、消费的是哪个字段」。
3. **消费方核实**：对 6 个契约文件里与渲染/表演/口型/舞台相关的 **68 个 Schema**，用 `grep -rlw <Name>` 在 `apps/ packages/ tools/ services/` 全仓统计（排除 `node_modules`、`dist`、`schema/` 生成物、`.spec.`、`/e2e/`、`shared-protocol/src` 自身、`protocol_models.py`），分别计 **Schema 常量**与**推断类型**两种消费；零常量命中者再查是否被父 Schema 嵌套、以及字段是否被生产代码**读取**（「被解析」≠「被读」）。
4. **反向检索**：对「无 WebGL」「无面捕」「无 18765」「无 live2d 实现」「`speakWithEmotion` 无调用方」五条结论分别做了全仓 grep 反证，均零命中（见各节）。
5. **在途路线**：`git show 08b2a31 --stat` + 三份文件全文只读；**未进入** `ai-vtuber-workbench-layered2d-p1` 目录。
6. **未做**：未跑任何测试 / 门禁（只读审计）；未读 `tools/mock-harness`、`GameBridge`、`ControlLease`、`MCP Bridge`、`Capability SDK`（任务书 §8 后半，不属本刀）；`docs/REFERENCE-*.md` 未对照。

---

## 2. 渲染层逐项表

> 证据等级默认 **一手代码·实读**；「重复建设风险」指同一职责在仓库内已有 ≥2 处平行实现。

| 组件 | 文件:行号 | 真实做什么 | 证据等级 | 缺口 | 重复建设风险 |
| --- | --- | --- | --- | --- | --- |
| **`PetAvatarRenderer` 接口** | `packages/pet-renderer/src/types.ts:59-83` | 7 个成员：`load(manifest)` / `play(action)→resolve=新画面已上屏` / `currentAction` / `onEnded?`（可选）/ `devWatermark` / `manifest` / `dispose`。**无逐帧 / 无参数驱动 / 无 canvas 概念**。 | 一手 | 只有「切片段」一个动词；没有 `setParam(name,value)`、`tick(dt)`、`getCanvas()` 之类实时接口；`onEnded` 是可选成员 → 调用方无法强约束 | — |
| **`VideoHandle`** | `types.ts:10-33` | 单段媒体句柄：`play(loop,rate)` / `pause` / `frameIndex?` / `onEnded?` / `detach`；`el?: unknown`（真实为 `HTMLVideoElement` / `HTMLCanvasElement` / 根 div）。 | 一手 | `onEnded` 可选；注释明确「宿主未提供时渲染器降级不触发续播」 | — |
| **`RendererHost`** | `types.ts:36-52` | 引擎对 DOM 的**全部**副作用出口：`mountVideo` / `showVideo` / `hideVideo` / `detachVideo` / `setDevBadge` / `applyLayout` / `applySquash(scaleX,scaleY)`。 | 一手 | 没有 `requestFrame` / `measure` / `hitTest` 出口 → 任何逐帧渲染器都得绕开 Host 直连 DOM | — |
| **`WebmVideoRenderer`** | `packages/pet-renderer/src/webm-renderer.ts:92-309`；关键：`:110` `clipQueue`、`:111` `loadEpoch`、`:172-179` `playClip` 串行排队、`:181-224` `playClipNow`、`:226-272` `play`、`:281-292` `dispose` | **真实像素**（经宿主 `<video>`）：`mount(standby,隐藏) → standby.play() 可展示 → epoch 校验(:193/:246) → show(new) → hide+detach(old)`。零黑帧切换；新片失败旧画面保留（`:215/:266`）。同动作短路 `:233`。**发 ended**（`:207/:258` 绑定到 `ended` 分发器）。 | 一手 | 只能「换一段视频」；无帧内参数；`play()` 在 `switching` 时**抛错**（`:230-232`）而非排队（仅 `playClip` 修了 11Y 排队，`play()` 未修） | `play()` 与 `playClip()` 两条几乎相同的切换路径（`:181-224` vs `:226-271`） |
| **`SpritesheetRenderer`** | `packages/pet-renderer/src/spritesheet-renderer.ts:67-236`；`:141-142` `playClip` 开头 `if (this.switching) return;` | **真实像素**（经宿主 `CanvasSpriteSurface`，Canvas **2D** `drawImage` 逐帧，`main.ts:455-520`）。帧索引→裁切矩形纯函数 `:26-42`。**发 ended**（`:207`；宿主侧末帧到达即上报 `main.ts:511-513`）。原声 duck `:227-231`。 | 一手 | **11Y 只修了 webm 的静默丢弃，sprite 的 `playClip` 仍静默 `return`**（`:142`）→ 连点预览在精灵图角色上仍会丢 | 与 webm 共用 Host 但各自维护一套 `switching/loadEpoch/active` 状态机 |
| **`PoseSkinRenderer`** | `packages/pet-renderer/src/pose-skin.ts:56-255`；`:131-160` `commitSwap`（240ms 定时 detach 旧图 `:144-152`）、`:197-199` `onEnded` 空实现 | **真实像素**（`<img>` 静态姿势图交叉淡入，宿主 `PoseImageSurface` `main.ts:390-421`，CSS `transition: opacity 220ms`）。一个动作 = 一张图。 | 一手 | **不发 ended**（诚实空实现，注释说明「静态图无播放过程」）；无动画 | 与 pose-live 在途路线**职责重叠**（见 §3） |
| **`PoseEffects`** | `packages/pet-renderer/src/pose-effects.ts:9-19` GLYPHS、`:52` `poseEffectSvg` | 11 种头顶 SVG 小图标（心/蒸汽/星星/音符/zzz/怒…）纯函数产片段；宿主每 700ms 轮询当前动作挂到 `#pose-effect-layer`（`main.ts:449-451`）。 | 一手 | 是「表情符号」不是「表情」；只在 `PoseSkinRenderer` 下渲染（`main.ts:449`） | — |
| **`Squash`（Q 弹）** | `packages/pet-renderer/src/squash.ts:28-36` | 阻尼余弦振荡 `scaleY = 1 - A·e^(-t/τ)·cos(ωt)`，`scaleX = 1/scaleY` 体积守恒。宿主 `applySquash` 落到 `stage.style.scale`（`main.ts:290-292`）。 | 一手 | 作用对象是**整个舞台**，不是角色骨骼 | 三处各自调用：弹弓 `main.ts:1670`、落定 `:1870`、pose-live `stepBounce` |
| **`StageAdapter` 接口** | `stage-runtime.ts:115-126` | 8 个方法：`loadCharacter / loadScene / setExpression / playAnimation / applyLipSync / showLyrics / stop / inspectState`。 | 一手 | **没有 render/tick**；接口本身就是「状态容器」形状 | — |
| **`Desktop2dStageAdapter`** | `stage-runtime.ts:128-191` | **纯字段赋值**：`setExpression` → `expressionToDesktopAction` 把情绪词映射到 12 态槽位（`:104-121`，`includes('rage')→'rage_spray'`…）并存入 `petAction`（`:153-155`）；`applyLipSync` → `this.lipSync = frame`（`:162-164`）。**不画任何像素**。`obs-stage` 变体 = 同一个类换 `backend` 字符串（`:359`），仅把 `transparentBackground` 强制 true（`:181`）。 | 一手 | 与 pet-stage 的真实渲染**零连接**——没有任何代码把这个 `petAction` 喂给 `PetAvatarRenderer.play` | 与 `emotion-map.ts`（`classifyAutodriveReceipt` 等，`main.ts:6`）是**两套情绪→动作映射** |
| **`Live2dStageAdapter`** | `stage-runtime.ts:193-257`；`:204-212` `params` 硬编码 5 键 | **纯字段赋值**：`applyLipSync` → `visemeToLive2dParams`（`:63-80`）写 `ParamMouthOpenY/Form`；`setExpression` 只按 `happy/sing` 调 `ParamEyeLOpen/ROpen`（`:217-222`）；`playAnimation` 存 `motionGroup` 字符串 + `ParamBodyAngleX = dance?8:0`（`:224-227`）。**无 Cubism SDK、无 `.moc3` 加载、无 WebGL**。 | 一手 | **空壳**：`capability` 字符串写着「cubism model3.json + ParamMouthOpenY/Form + MotionGroup」（`:195`）但无一行加载代码；参数只有 5 个，无 `ParamEyeLSmile`、`ParamBrow*`、`ParamAngleX/Y/Z`（无视线/头转） | 参数表与 `visemeToLive2dParams` 的输出键**耦合死**（新增参数要改两处） |
| **`Vrm3dStageAdapter`** | `stage-runtime.ts:259-331`；`:271-284` `blendShapes` 硬编码 11 键 | **纯字段赋值**：`applyLipSync` → `visemeToVrmBlendShapes`（`:38-61`）写 `aa/ih/ou/ee/oh`；`setExpression` → `expressionToVrmBlendShapes`（`:82-102`）写 `happy/angry/sad/relaxed/surprised`；`playAnimation` 只存 `humanoidMotionTag` 字符串（`:296-298`）。**无 three.js / @pixiv/three-vrm、无 humanoid 骨骼**。 | 一手 | **空壳**：`capability` 写「VRM 0.x/1.0 humanoid bones」（`:261`）但无骨骼、无姿态、无场景、无灯光（`lightingPreset` 只是个字符串 `:326`） | 与 `pipeline-3d.ts`（VRM 生产）无运行时衔接 |
| **`StageRuntime`** | `stage-runtime.ts:339-495`；`:354-360` 默认四 Adapter；`:366-373` `registerBinding`（characterId 不同则 `bindings.clear()`）；`:392-411` `switchBackend`；`:487` `realDeviceRenderVerified: false` | 调度器：持有 4 个参数 Adapter、当前 backend、表情/口型/歌词快照；`switchBackend` 时把同一组表情/口型/歌词**重新赋值**给目标 Adapter（「保留并重放」= 字段拷贝）。消费方是 **director UI**（`apps/desktop-host/src/renderer/director/views/life-console-view.tsx:1028` 列出四 backend，经 `bridge.v2StageSwitchBackend` `bridge.ts:1360-1363`）—— 数据级消费，**无任何像素出口**。 | 一手 | 它与 pet-stage 是**两套互不连通的舞台栈**：pet-stage 从不读 `StageRuntimeSnapshot`，`StageRuntime` 从不调 `PetAvatarRenderer` | **三处** obs-stage 表示：`Desktop2dStageAdapter('obs-stage')` / `LiveObsStagePayload`（live.ts:146）/ `StageRuntimeSnapshot` |
| **`RendererHost` 真实实现** | `pet-stage/main.ts:266-296` | `mountVideo` = `opacity:0` + appendChild；`show/hide` = 改 opacity；`detach` = remove；`applyLayout` = 改 `left/top`；`applySquash` = `stage.style.scale`；`setDevBadge` **永远 `display:none`**（D5 豁免，`:280-285`）。 | 一手 | `setDevBadge` 隐藏 → NC 素材水印在 UI 不可见（台账数据仍完整；公开/商用前须恢复，注释已标） | — |
| **`CanvasSpriteSurface`** | `main.ts:455-520` | 宿主侧精灵图表面：`<canvas>` 2D，`requestAnimationFrame` 逐帧 `clearRect+drawImage`；省电时 30fps 节流（`:484`）；`onEnded` 由末帧触发（`:495-499`，方法定义 `:511-513`）。 | 一手 | 时钟是 `performance.now()` 起点差，**与任何音频时钟无关** | — |
| **`PoseImageSurface`** | `main.ts:390-421` | `<img crossorigin>`，`play()` 等 `onload`；`pause()` 空。 | 一手 | — | — |
| **pet-stage 渲染分发** | `main.ts:298` 默认 Webm；`:644-660` 三分支 | `renderer==='sprite-sheet'` → Spritesheet；`'pose-skin'` → PoseSkin；**其余（含 `'live2d'`）→ Webm**。每次 `loadCharacterManifest` **新建一个渲染器实例**，旧实例 `dispose()` 后 `querySelectorAll('video, canvas, img').remove()`（`:668-669`）。 | 一手 | 见 §0.1（`live2d` 静默回落）；切换时**旧画面先拆再等新 idle 上屏**（`:668` → `:679`）→ 存在短暂无画面窗口 | — |
| **alpha 穿透探针** | `pet-stage/alpha-probe.ts:15` 阈值 64、`:19-21` 判定；`main.ts:1316-1319` 1×1 canvas、`:1443` 装配 | 每 interval 采样鼠标处像素 alpha：`>64` 交互 / `≤64` 穿透，翻转时才 IPC `setIgnoreMouseEvents`。采样源是 `video / canvas / img`（`main.ts:1341-1345`、`:1412-1414`）。 | 一手 | **div + background-image 不在采样路径**（pose-live 自标未适配，proto §6.3）；WebGL canvas 若用 `preserveDrawingBuffer:false` 则 `drawImage` 可能取到空帧 → PoC 必须实测 | — |
| **点击命中分区** | `pet-stage/hit-zones.ts:13-23` | 按剪影可见高度比例：0–0.35 head / 0.35–0.55 face / 0.55–1 body。 | 一手 | 依赖 alpha 包围盒（`:bboxTop/Bottom`），对非像素渲染器同样失效 | — |
| **OBS 挂件** | `webui-server.ts:144` 端口 18780；`:417-424` `renderObsHtml` | 字符串 HTML，`data-stage-protocol="1"`、`obs-readonly`；脚本只渲染 engagement（榜单/规则卡）与回执卡。 | 一手 | **无角色像素、无口型、无表情**（§0.3） | — |

**§2 小结**：仓库内**真实画像素的只有三条路径**（`<video>` webm / Canvas 2D 精灵图 / `<img>` 姿势图），全部是「换一段预制成品」，**没有一条是逐帧参数驱动渲染**。四个 StageAdapter **零像素**。全仓 `getContext` 调用只有 `'2d'`（`main.ts:486/503/1319/1414`、`alpha-probe.ts` 注释），**零 WebGL**。

---

## 3. 在途 pose-live 路线评估（`08b2a31`，未合入）

**提交**：`08b2a31d3d4de7de0d263cc0d3d3dce42af91978` · 2026-11-29 22:57 · 27 文件 +3041/−16 · 自标 `IMPLEMENTED_UNVERIFIED`。

### 3.1 它是「单图程序动画」还是「网格变形」？

**单图程序动画**。证据：
- `pose-live.ts:4-8` 自述「一张已批准的原创定妆图 + 程序动画四件事……本文件只做几何计算与动画调度，DOM 一律经 `LiveLayerFactory` 注入（生产 = div + background-image 裁切）」。
- 分层模型 `:10-15`：`root → base（整图 contain-fit）+ head（头部区域裁切，底边羽化）→ lid×N（眼睑皮肤切片拉伸盖眼）+ lash×N（眼区裁切 scaleY 压缩）`。
- 实现 `cropStyle()`（`:249-263`）= `position/left/top/width/height + backgroundImage:url(源图) + backgroundSize + backgroundPosition` —— **CSS 背景裁切，不是顶点/网格/纹理**。`lidStyle()`（`:266-287`）把 `lidRegion` 皮肤切片按 `kx,ky` 拉伸铺满眼盒。
- **无 canvas、无 WebGL、无三角剖分、无顶点着色**；变换只有 CSS `transform: scale() / translate() rotate() / scaleY()`。
- 提交说明与 proto 文档标题均写「单图程序动画路线」（`V2-P2-12A-layered2d-proto.md` 标题）。

### 3.2 分层几何 / 呼吸 / 眨眼 / 视差怎么做的

| 机制 | 位置 | 做法 | 诚实边界 |
| --- | --- | --- | --- |
| 分层几何 | `pose-live.ts:101-106` `geometryOf`；`:186-241` `buildLayers/buildLayerStyles` | contain-fit 单点算 `scale/offsetX/offsetY/imgW/imgH`；每层 = 源图矩形 `region{x,y,w,h}` 经 `cropStyle` 贴同一张图；`head` 层 `transformOrigin:'50% 100%'` + `maskImage: linear-gradient` 底边羽化（`:226-234`） | 几何来自 manifest **单次目测标定**（`live-puppet.ts:100-101` `calibrationNote`）；proto §6.1 自标「第二刀以分层 rig 数据取代」 |
| 呼吸 | `:377-385` `stepBreath` | 根层整体 `scale(1/scaleY, scaleY)`，`scaleY = 1 + amplitude·sin(2π·phase)`；默认 `periodMs 4200 / amplitude 0.008`（`live-puppet.ts:65-69`） | **全身等比缩放**，不是胸廓/肩部局部形变 |
| 眨眼 | `:404-452` `scheduleNextBlink/stepBlink` | 间隔 × `[0.65,1.35]` 随机抖动（`:405`）；闭眼 = `lid` 层 `opacity:1` 盖住睁眼 + `lash` 层 `scaleY(closedScale)` 压成睫线；三段曲线（闭 0–0.45 / 保持 0.45–0.6 / 开 0.6–1）；`eyesClosed` 常闭（睡眠） | 无 `lidRegion` 时退化为「只压睫线、露出睁眼」（`:268-271`，proto §6.6 标「观感降级」）；所有眼区**同步**同一曲线，无双眼差异 |
| 指针视差 | `:388-402` `stepParallax` | 归一化指针 `[-1,1]` → 指数缓动（`ease = 1 - e^(-dt/140)`）→ `head` 层 `translate(dx,dy) rotate(deg)`，幅度 `parallaxMaxPx≤24 / tiltMaxDeg≤6`（`live-puppet.ts:42-44`） | **这是「头随鼠标」不是「视线」**：眼珠不转、瞳孔不移、头身分离靠羽化遮缝 |
| 切换 Q 弹 | `:455-465` `stepBounce` | 状态 `bounce>0` 时复用 `squashAt` 经 `host.applySquash`（整舞台缩放） | proto §6.5「拖拽/甩抛下分层表现未验」 |
| 帧循环 | `:363-375` `tick` | `scheduleFrame` 由宿主注入（rAF）；`dt` 钳 1..100ms | 无暂停/恢复接口（只有 `dispose`） |

### 3.3 契约 `livePuppet` 字段（`08b2a31:packages/shared-protocol/src/live-puppet.ts`，103 行）

| Schema | 行 | 字段 |
| --- | --- | --- |
| `LivePuppetRegionSchema` | `:23-28` | `x, y, width, height`（源图像素，左上原点） |
| `LivePuppetLayerSchema` | `:36-47` | `id, region, parallax(bool, 默认 false), parallaxMaxPx(0..24, 默认 3), tiltMaxDeg(0..6, 默认 1.2), featherBottomPx(默认 24)` |
| `LivePuppetBlinkZoneSchema` | `:51-61` | `region, lidRegion?(optional), closedScale(0.02..0.5, 默认 0.1)` |
| `LivePuppetBreathSchema` | `:65-69` | `periodMs(800..12000, 默认 4200), amplitude(0..0.05, 默认 0.008)` |
| `LivePuppetStateSchema` | `:76-88` | `breath?, blink(默认 true), blinkIntervalMs(默认 4200), blinkDurationMs(默认 150), eyesClosed(默认 false), bounce(0..0.8)` |
| `LivePuppetConfigSchema` | `:92-102` | `imagePath, imageWidth, imageHeight, layers(min 1), blinkZones(max 4), states: Record<PetActionState, LivePuppetState>, calibrationNote` |

挂载点：`PetAvatarManifest.livePuppet`（optional + `superRefine` 强制 `renderer='pose-live'` 时必填，proto §4 第 2 项）；`PetRendererTypeSchema += 'pose-live'`。**没有**口型、表情、视线、身体部位、物理、参数范围、权重、淡入淡出字段。

### 3.4 与任务书 §9 LivLiv 网格后端的关系

| 维度 | pose-live（08b2a31） | §9 LivLivRenderer PoC | 关系 |
| --- | --- | --- | --- |
| 渲染原语 | CSS 背景裁切 + transform（**刚性矩形切片**） | WebGL2 网格变形（顶点级） | **不同层级**：pose-live 做不出头部转动透视、发丝弯曲、身体扭转 |
| 可动自由度 | 根层缩放 / 头层平移旋转 / 眼区 scaleY | 参数驱动网格（呼吸、眨眼、视线、表情、身体、物理） | pose-live ≈ LivLiv 的**一个很小的子集**（呼吸=全身缩放、眨眼=盖片、视差=头平移） |
| 口型 / 表情 | **无** | 有（口型参数、表情） | pose-live **不覆盖** |
| 资产生产 | 1 张图 + 目测矩形 | 分层 + 网格 + 参数绑定 | pose-live 的 `layers/blinkZones` 字段形状自述「为 rig 数据的上游容器」（`live-puppet.ts:11-12`）→ 可作 LivLiv 的**最小标定格式**，但不足以表达网格 |
| 既有管线复用 | 复用 `RendererHost` 交叉淡入、`squashAt`、`PetAvatarRenderer` 接口、12 态语义层 | 同样要复用这些 | **互补**：两者共享 Host/接口/清单分发 |

**判定**：
- **互补面**：pose-live 证明了「`PetAvatarRenderer` + `RendererHost` + `manifest.renderer` 分发」这条管线能承载非视频渲染器（proto §5 E2E 1/1 `[E2E-HOST]`），LivLiv PoC 可直接沿用同一接入方式（新增枚举值 + 分支）。
- **重叠面**：两者都想成为「生图-only 二维桌宠」的答案；若 LivLiv 网格后端落地，pose-live 的呼吸/眨眼/视差**全部可被网格参数覆盖且效果更好** → pose-live 有成为「平行引擎」的风险（任务书 §4 明确「不要 fork 全部核心源码后自行维护平行引擎」；pose-live 虽非 fork，但会是第 5 个渲染器）。
- **冲突面**：① `PetRendererTypeSchema` 同时多出 `'pose-live'` 与（未来）LivLiv 的类型值，`alpha-probe` 对两者**都不适配**（非 `video/canvas/img` 像素源）；② `onEnded` 空、仅注册 3 态 → 剧本链/氛围链对两者都失效；③ pose-live 用 `div`，LivLiv 用 `canvas` → `hit-zones` 的 alpha 包围盒需要两套采样。
- **建议**（供 PoC 设计参考，非本刀决定）：把 pose-live 定位为「LivLiv 不可用时的零依赖回落」或「标定数据的生产工具」，而不是并列长期路线。

### 3.5 它没解决什么（proto §6 自标 7 条 + 本轮补 3 条）

自标（`V2-P2-12A-layered2d-proto.md` §6）：① 观感未验；② E2E 是 `[E2E-HOST]` 非 `[REAL-DEVICE]`，FPS/CPU 单采样；③ alpha 探针未适配（点击/拍头未验）；④ 12 态只注册 3 态；⑤ 巡逻/拖拽下分层未验；⑥ 无 `lidRegion` 时眨眼露眼；⑦ 权利：研究用途、三开关恒 false。
本轮补：⑧ **无口型/表情/视线/身体动作**（契约层就没有这些字段）；⑨ **头层平移会在头身拼接处露底**（只靠 `featherBottomPx` 羽化遮盖，无「被遮挡区域补绘」）；⑩ **无暂停/恢复、无 WebGL 上下文概念**（天然不涉及，但也没给 LivLiv 留位）。

---

## 4. 动作与生命周期

### 4.1 `action-runtime.ts`（`packages/pet-renderer/src/action-runtime.ts`，511 行）

| 机制 | 行 | 做什么 | 备注 |
| --- | --- | --- | --- |
| 动作去重 | `:62-79` `pickDistinct`、`:96-120` `pickWeightedDistinct` | 排除当前项 → 池空退回原池 → 按权重抽 | 头注释标「移植 dsh-pet pickers.ts」 |
| per-action 冷却 | `:131-135` 接口、`:159-186` `createActionCooldownTable` | 按 scriptId 记 `lastPlayedAt`；`cooldownMs=0` 不冷却 | 头注释标「鲸屿自研扩展，dsh-pet 无对应实现」（诚实） |
| 续播纯决策 | `:193-200` `ScriptCue`、`:218-241` `decideScriptCue` | `LOOP→continue-loop / ENTER→找同槽位 LOOP / EVENT→同槽位轮换 / 其余→idle` | 纯函数，可单测 |
| 事件选剧本 | `:290-343` `selectScript` | 事件精确匹配 → 正则 → 冷却 → 去重 → 权重；**逐级放宽**（严格档 → 放宽去重 → 放宽冷却 → 全量）标 `source:'relaxed'` | `trigger.regex` 用 `new RegExp(s.trigger.regex).test(event)`（`:303`）—— 对**事件名字符串**而非事件内容做正则 |
| 剧本播放器 | `:376-502` `createScriptPlayer` | `trigger/playById/replayCurrent/cueAfterEnded/currentScript`；`playScript` 优先按 `segmentRole` 命中片段（`:414-422`），缺片段走 `fallback`（`:426-429`）；冷却从**开始播放**起算（`:440`） | `lastError` 如实回填（`no-manifest/no-script/no-clip/fallback-used`） |
| ended 执行 | `:525-545` `handleScriptEnded` | `currentScriptId()===null → 'none'`（氛围链片段不触发）；按 cue 调 `playById/replayCurrent/playIdle` | 决策与执行分离 |

### 4.2 `ended.ts`（67 行）—— 真实 ended 事件机制现状

- 分发器 `createEndedDispatcher`（`:33-65`）：`bind(handle,{loop,isCurrentEpoch,isFront})`；`loop===true || handle.onEnded===undefined → 不绑定`（`:45`）；回调里 **③世代号 `isCurrentEpoch()`（`:47`）→ ①前台 `isFront()`（`:49`）→ ②逐订阅者上报且吞单个异常（`:51-56`）**。`clear()` 在渲染器 `dispose` 时调用。
- **哪些 renderer 发 / 不发**：

| 渲染器 | `onEnded` 实现 | 真实结束信号来源 | 证据 |
| --- | --- | --- | --- |
| `WebmVideoRenderer` | `:119-121` 订阅；`:207/:258` 每次 swap 后 `ended.bind` | 宿主 `video-factory.ts:64-67` **DOM 原生 `ended`（`once:true`）** | 一手 |
| `SpritesheetRenderer` | `:99-101` 订阅；`:207` bind | 宿主 `CanvasSpriteSurface.onEnded`（`main.ts:511-513` 注册、`:495-499` 末帧触发）**末帧到达** | 一手 |
| `PoseSkinRenderer` | `:197-199` **空实现** | 无（静态图） | 一手 |
| `PoseLiveRenderer`（在途） | `08b2a31:pose-live.ts:314-316` **空实现** | 无 | 一手（在途） |
| 四个 `StageAdapter` | **无 `onEnded` 成员** | 无 | 一手 |

- 宿主订阅点 `main.ts:362-380` `subscribeRendererEnded`：记录 `endedProbeLog`（≤64 条，testMode 探针）→ 摘 `activeScriptId` → `handleScriptEnded`。渲染器实例更换后**重新订阅**（`:673`）。
- **缺口**：① ended 是**无载荷回调** `() => void`（`ended.ts:23`）→ 没有「哪个 clip / 正常结束还是被打断 / 实际播了多久」的回执，§10 的 `motionCompletion` 无等价物；② 只对「非循环」片段绑定（`:45`），循环片段被 `play()` 替换时**没有「被打断」事件**；③ sprite 的 `playClip` 并发仍静默丢弃（§2）。

### 4.3 `ambient-gate.ts`（103 行）

`gateAmbientAction(input)`（`:57-103`）首拒即返，顺序：`rendererReady → asleep → scriptActive → previewing → 空闲窗 → coolingDown → poolEmpty → 安静窗`。**省电不再一票否决**（`:64-70` 注释：省电只影响帧率不该掐内容；字段保留向后兼容）。纯函数、零 DOM 零时钟。**只回答「能不能播」不回答「播哪条」**（头注释）。

### 4.4 `PerformanceDirector`（`packages/voice-runtime/src/performance.ts`，945 行）

- **6 层优先级** `LAYER_RANK`（`:50-57`）：`safety_system 100 > interactive_game 80 > vocal_lipsync 60 > performance_choreo 50 > emotion_gesture 30 > idle_ambient 10`。
- **仲裁** `requestLayer`（`:614-635`）：`safety_system` 占用时全拒；**`vocal_lipsync` 豁免身体层阻挡**（`:618` `if (layer !== 'vocal_lipsync')`）→ 说话永不被舞蹈/情绪/空闲挡住（这就是「同时说话与动作」的现有处理）；同层重复请求**覆盖**（`:633`）。`releaseLayer`（`:637-639`）。
- **自然沉默权** `decideSpeechSilence`（`:642-676`）：halted 静默 / P0 或点名立即说 / 安静陪伴不说 / P2 低能量不说 / P2 冷却不说。
- **`planSpeech`**（`:686-736`）：时长按**字数×语速**估算（`:717`），口型帧用 **`synthesizeTextLipSyncFrames(plan.text, …)`（`:718`）——文本合成，不是 WAV**（见 §5）。
- **`startSinging`**（`:738-822`）/ `startDance`（`:824-838`）/ `tickClock(positionMs)`（`:840-851`，**外部喂时钟**）/ `stopPerformance`（`:855-875`）/ `emergencyHalt`（`:877-885`，停混音 + 占 safety 层）/ `resumeFromHalt`（`:887-893`）。
- **通道划分——现有 vs 缺**（对照 §11 八通道）：

| §11 通道 | PerformanceDirector 现状 | 位置 |
| --- | --- | --- |
| 语音嘴型 | **有**：`vocal_lipsync` 层 + `LipSyncFrame` | `:594`、`:840-851` |
| 表情 | **合并**：`emotion_gesture` 层（表情与手势同层） | `:596`、`:712-714` |
| 视线 | **缺** | — |
| 身体姿态 | **部分**：`performance_choreo` 层只承载舞蹈 `DanceRoutine`，动作 ID 是字符串 `poseId/vrmMotionTag/live2dMotionGroup`（`voice.ts:396-405`） | `:824-838` |
| 头发/尾部物理 | **缺** | — |
| 道具 | **缺** | — |
| 特效 | **缺**（`PoseEffects` 在 pet-stage 侧，Director 不知情） | — |
| 全局交互位移 | **缺**（巡逻/拖拽/停靠全在 pet-stage 侧） | — |

- **缺口**：层 = **优先级槽位**，不是**通道**——没有「同一层内多通道加权混合」、没有 `weight/fadeIn/fadeOut` 概念；`characterId` 是 `readonly` 且宿主硬编码 `'char_xiaojing'`（`v2-kernel-host.ts:772-773`）→ **不能切换角色**。

### 4.5 `LifeRuntime`（`packages/character-core/src/life-runtime.ts`，351 行，只记表演相关）

- 活动→默认表情映射 `DEFAULT_EXPRESSION_BY_ACTIVITY`（`:22-30`）：`companion→idle / gaming→gaming / streaming→speaking / creative→thinking / social→listening / resting→resting / halted→idle`。
- `selectActivity`（`:117-158`）：三拒 `CHARACTER_HALTED / MANUAL_TAKEOVER_ACTIVE（仅 life_runtime→gaming）/ BUDGET_EXHAUSTED`；切活动时 `expression` 一并写入并 `syncRegistryExpressionAndGoal`（`:343-351`）→ **表情从这里流向 `CharacterRegistryCore`**，但**不流向任何渲染器**。
- `interruptFor` / `resumeInterrupted`（`:171-208`）：中断栈 ≤8，可恢复 —— 这是「人类接管/中断后恢复」的 Activity 级机制。
- `evaluateSchedule`（`:210-240`）：时段 → `recommendedActivity/quietMode`，`canAutoSwitch` 受 halted/接管/user_command 约束。
- `setControlMode`（`:280-296`）/ `emergencyHalt`（`:298-317`）/ `resume`（`:319-345`）。
- **表演相关缺口**：`CharacterExpression` 是 9 值枚举（`character.ts:318-329`），与 pet-stage 12 态 `PetActionState`（`index.ts:17`）**是两套词表**，`expressionToDesktopAction`（`stage-runtime.ts:104-121`）用 `includes()` 做字符串模糊映射（`'sing'→'sing_stage'`、`'gam'→'game_focus'`）。

### 4.6 花活链（`apps/desktop-host/src/main/autodrive-host.ts`，1195 行）—— 11X/11Y/11Z 已落地事实与诚实边界

| 项 | 位置 | 事实 |
| --- | --- | --- |
| 引导拼装 | `:234-242` | 「花活引导唯一的生效点」：惰性取 persona 时动态拼 `buildAmbientGuidance(...)`（11Y 修 11X「接在死字段上」） |
| 标记解析 | `:824-827`（`cleanEvent` 钩子剥离） / `:942-946`（decision 事件自动触发） | 模型在 intent 末尾写 `[花活:类别]` → `parseAmbientIntent` → 剥离后主人看不到标记 |
| 精确派发 | `:791-818` `performAmbientIntent` | `throttleAmbientPerform`（`:805`，**120s 暂定**）→ `pickAmbientByCategory`（`:808-811`，类别不存在**不播不替换**）→ `window.send('pet:preview-clip',{characterId,clipId})`（`:816`，复用 11U 精确通道） |
| 只读诊断 | `:775-780` `pet:ambient-runtime-status` | 返回**真正传给 llm-planner 的那份** persona prompt |
| 手动入口 | `:757-766` `pet:ambient-perform-intent` | 与自动触发共用一份逻辑 |

**诚实边界**（引 `docs/v2/CURRENT.md` 顶部对应条目，本轮不复验）：11X（13:5x 条）：「模型是否真的会写标记」未验、花活只在模型回合发生、主人强制命令不触发；11Y（15:0x 条）：120s 阈值未经手感评估、引导文案未经真实 LLM 验证、「角色切换后 manifest 未就绪」产品侧未修；11Z（15:4x 条）：原缺陷在 E2E 无法稳定复现、联机桌宠窗口未逐窗验证；11AF/11AG（19:0x 条）：`llm-planner.ts:203` 适配器路径（`deps.systemPrompt`）**无 persona 槽位但全仓无人设置 → 当前不可达是巧合不是保证**、默认人设仍照抄小鲸。**§11 口径**：「闲时自然眨眼与程序化呼吸不应被误计为 LLM 花活」—— 当前**没有**眨眼/呼吸（在途 pose-live 也未接花活计数），暂无冲突，但 PoC 接入后必须保证 `ambientRuntimeState` 不被程序动画刷新。

### 4.7 角色身份判定 / 世代号在渲染层与主进程的位置（§9「快速切换、旧任务不得覆盖新角色」要复用的机制）

| 机制 | 位置 | 层 | 作用 |
| --- | --- | --- | --- |
| `manifestLoadSeq` | `pet-stage/main.ts:619` 声明；`:624/:637/:641/:664/:680/:686` 每个 `await` 后校验 | 渲染层 | 同一窗口内「后到的加载请求作废先到的」 |
| `manifestReadyCharacterId` | `:560` 声明；`:701` 清单真正加载完成后赋值；`:704-709` 重放挂起预览 | 渲染层 | **区分「目标（`currentCharacterId`，入口即改）」与「现状」**（11Z 核心） |
| `pendingPreviews` + `prunePendingPreviews` / `resolvePreviewTarget` | `:563-566`；`pet-stage/preview-target.ts` | 渲染层 | 宁可晚播，不拿旧清单播新角色片段；上限 4 |
| 渲染器级 `loadEpoch` | `webm-renderer.ts:111` / `spritesheet-renderer.ts:74` / `pose-skin.ts:70`；`dispose()` 时 `+1` | 渲染层包 | 迟到的 `play()` resolve 后发现 epoch 变 → detach 不上屏（`webm :193/:246`） |
| `ended` 世代号 | `ended.ts:47` `isCurrentEpoch` | 渲染层包 | 旧元素迟到 ended 丢弃 |
| `event.generation` | `autodrive-host.ts:297/971`（主进程）；`main.ts:1194-1196`（渲染层 `latestGeneration` 单调校验） | 主进程→渲染层 | **游戏会话世代**（切游戏/重启后旧事件不驱动动画），**不是角色切换世代** |
| `StageRuntime.registerBinding` | `stage-runtime.ts:366-373`：characterId 不同则 `bindings.clear()` | 主进程 | 绑定表随角色清空，但**无世代号**、无进行中加载任务概念 |
| `PerformanceDirector.characterId` | `performance.ts:570` `private readonly`；`v2-kernel-host.ts:773` 硬编码 | 主进程 | **无法切换角色** |

**结论**：§9 要的「角色身份判定 + 世代号」机制**只存在于渲染层**（pet-stage `manifestLoadSeq` + `manifestReadyCharacterId` + 各渲染器 `loadEpoch` + `ended.isCurrentEpoch`），且已被 11Z 证实有效（单测 + 反向对照）。主进程的 `pet-window-manager / character-registry / pet-control-host` **零世代号**（grep `generation|epoch|loadSeq|manifestSeq` 零命中）。LivLiv PoC 若在渲染层接入，可直接复用这套；若在主进程加载模型（如 §13 要的「鉴权本地服务传递姿态快照」），**需要新建主进程侧世代号**。另注意 `:668→:679`：旧渲染器在 `nextRenderer.play('idle')` **上屏之前**就被 `dispose` → 「旧模型在新模型未准备好时继续安全显示」**只在 `load()` 失败分支成立**（`:683-687` 抛错不换），**正常切换路径有短暂无画面窗口**。

---

## 5. 语音与口型

### 5.1 `LipSyncFrame` 结构与分类法（`packages/shared-protocol/src/voice.ts:141-150`；`packages/voice-runtime/src/lip-sync.ts`）

```
LipSyncViseme = 'closed' | 'wide' | 'round' | 'open' | 'teeth'        (voice.ts:141)
LipSyncFrame  = { timestampMs, durationMs, viseme, amplitude(0..1), rmsDb(-120..0) }  (voice.ts:144-150)
```

- **是 RMS 还是元音还是音素？—— 是「RMS 能量 + 过零率（ZCR）」的 5 态启发式，不是元音分类，更不是音素。**
  `classifyViseme(amplitude, zcr)`（`lip-sync.ts:46-53`）：`amplitude<0.06→closed`；`zcr>0.24→teeth`；`amplitude>0.58→open`；`zcr>0.12→wide`；否则 `round`。没有共振峰（F1/F2）、没有 MFCC、没有任何声学模型。
- **WAV 分析在哪**：`extractWavLipSyncFrames(wavBytes, frameMs=50)`（`:63-140`）—— 自写 RIFF 解析，**仅 PCM16**（`:88` `audioFormat!==1 → []`；`:92` `bitsPerSample!==16 → []`），每帧算 RMS（`:124`）与过零率（`:118-121`），`amplitude = min(1, rms*1.8)`。调用方：`v2-kernel-host.ts:538/1429`（真实 TTS WAV）、`performance.ts` 的 `SingEngine`（`:482`、`:535`）。
- **无 WAV 时的「假包络」**：`synthesizeTextLipSyncFrames(text, durationMs, frameMs)`（`:142-177`）—— 按**字符码**在 `['open','wide','round','teeth']` 里轮转（`:150-162`），标点处 `closed`；**与真实语音零关系**。

### 5.2 播放时钟（「实际音频播放时钟在哪」）

| 时钟 | 位置 | 真实性 |
| --- | --- | --- |
| `LipSyncTimelinePlayer` | `lip-sync.ts:182-232`；`:201` **每帧一个 `setTimeout(frame.timestampMs)`** | **不是音频时钟**，是墙钟定时器；`stop(emitClosingFrame=true)` 立即发 closed（`:216-221`）。主进程 `index.ts:1120-1135` 用它驱动 `pet:lip-sync` 广播。 |
| 真实播放头 | `v2-kernel-host.ts:656-660` 注释、`:673` `playbackHeadSink`、`:684-686` `onPosition→sink`、`:780-784` `sink→tickClock/applyLipSync/showLyrics` | **唯一**真实音频时钟：macOS `whale-audio-helper`（AVAudioPlayer）每 100ms 回报 `currentTime`，**仅用于点歌播放**（`songPlayback.playFile`）；`afplay` 回退**无位置回报**（`realPlayhead=false`）。**TTS 语音不走这条**。 |
| 精灵图帧时钟 | `main.ts:481` `performance.now()` 起点差 | 与音频无关 |
| pet-stage `AudioLeaseManager` 适配器 | `main.ts:2010-2036` | **空骨架**：按口型时间线 RAF 推进到末尾即 resolve，`abort()` 空（`:2029-2031`），`void current`（`:2022`）；`onReceipt` 丢弃回执（`:2032-2035`） |

**结论**：**说话（TTS）的口型没有任何真实音频播放时钟**——主进程用 `setTimeout` 按帧时间发 IPC；渲染层只收不校时。点歌有真实播放头但不驱动桌宠窗口（驱动的是主进程 `StageRuntime` 参数壳）。**OBS 侧零口型同步**（§0.3）。

### 5.3 VoiceRuntime → pet-stage 的口型接线现状（桌宠端到底在用 `LipSyncFrame` 驱动什么）

```
voice-host.ts onLipFrames({agentId, frames})
  → index.ts:1137-1139 startLipTimeline(agentId, frames, realWav=true)
  → LipSyncTimelinePlayer.onFrame → petWindowManager.broadcast('pet:lip-sync', {agentId, frame})   (index.ts:1129)
  → preload onLipSync (preload/index.ts:613-617)
  → pet-stage main.ts:1284-1291:
       dataset.viseme = frame.viseme                                   (:1286)
       style.setProperty('--pet-lip-amplitude', frame.amplitude)        (:1287)
       dataset.voiceSpeaking = viseme!=='closed' && amplitude>0.02 && !asleep  (:1288-1289)
       widgets.setDialogSpeaking(active)                               (:1290)
```

**消费方核实**（grep `--pet-lip-amplitude` / `dataset.viseme` / `data-viseme`，全仓非 spec）：
- `--pet-lip-amplitude` → ① `main.ts:1229` CSS：`html[data-voice-speaking="true"] #stage { transform: translateY(calc(var(--pet-lip-amplitude,0) * -4px)) }` —— **整个舞台随音量上浮 ≤4px**；② `widgets/bubbles.ts:207-209` 气泡内 3 根均衡器条高度。
- `dataset.viseme`（**viseme 字符串本身**）→ **零消费方**（只有 director 的 `data-viseme-cell` 是另一个东西）。5 态 viseme 被算出来、传过来、写进 DOM，**没有任何嘴用它**。

**结论**：桌宠窗口**没有嘴型渲染**；`LipSyncFrame` 在桌宠端的全部作用是「音量 → 舞台微浮 + 气泡跳动条」。`viseme/rmsDb/timestampMs/durationMs` 四个字段在桌宠端**未被消费**。这与 §12「不以简单音量包络冒充精准音素口型」不冲突（它连包络都没冒充，只是没做）。

### 5.4 无真实 WAV 时的回落（诚实边界）

`index.ts:1141-1146`：`onSpeakerChange` 且 `!lipPlayerDrivenByRealWav` → `synthesizeTextLipSyncFrames(event.speakerName || '小鲸', 1800, 60)` —— **用「说话者名字」的字符码生成 1.8s 假包络**。`event.speakerName` 不是台词文本。这是一处**必须写进 §12 融合设计的事实**：当前「有口型动」可能是假的，且判定位 `lipPlayerDrivenByRealWav` 不下发到渲染层。

### 5.5 取消后嘴型恢复

有：`onSpeechResult` → `activeLipPlayer.stop(true)` + 广播 closed 帧（`index.ts:1159-1165`）；`onSpeakerChange` idle 分支同样（`:1148-1154`）；渲染层收到 `closed` 后 `dataset.viseme='closed'`、`--pet-lip-amplitude=0`（`main.ts:1281-1282`）。`SpeechFloorArbiter.cancel` → `finishActive('CANCELLED')` + 回执（`audio-mixer.ts:94-104`）。**但**：「不得重复播放同一段语音」—— `SpeechFloorArbiter` 有 TTL 钳 500..300_000 ms（`:79`）与 P0 抢占（`:85-89`），**没有去重键**；`AudioMixer.startTrack`（`:237-262`）**只记状态不播音频**（无 AudioContext / 无 `<audio>`），`outputRoutes`（`:199-204`）只是设备 ID 账本。

### 5.6 摄像头 / 面捕

全仓（非 spec、非 node_modules）grep `face(cap|capture|tracking|landmark) | mocap | motion capture | getUserMedia | mediaDevices | webcam | camera`：唯一命中 `apps/desktop-host/src/renderer/director/voice/voice-clone-tab.tsx:276-281` **用户主动的麦克风 `getUserMedia`（声音克隆录音）**；`xiaoxing-prompt-export.ts:155` 的 `CAMERA_RULES` 是**生图提示词里的镜头规则**，与摄像头无关。**无面捕、无摄像头跟踪** —— 符合 §12「默认不启用」。

### 5.7 `AudioMixer`（`audio-mixer.ts`，378 行）一句话定性

`SpeechFloorArbiter`（`:50-171`）是**发言权仲裁**（P0 抢占 / TTL / 串行队列 / 回执）；`AudioMixer`（`:218-378`）是**音轨状态账本**（gain/duck/outputDeviceId 路由，BGM 在说话时 ×0.25）—— **两者都不接触音频设备**，真实播放由外部（V1 voice-host / `songPlayback`）完成。

---

## 6. 契约盘点表

> 统计口径：`grep -rlw <Name>` 于 `apps/ packages/ tools/ services/`，排除 `node_modules`、`dist`、`schema/`、`.spec.`、`/e2e/`、`shared-protocol/src`、`protocol_models.py`。「常量」= Schema 常量被生产代码直接引用的文件数；「类型」= 推断类型被引用的文件数。「嵌套」= 被另一 Schema 引用（随父级解析）。**「字段读」= 生产代码是否读取该 Schema 的字段**（本轮只对 `PetActionScript` 做了逐字段 grep）。

### 6.1 `animation.ts`

| Schema | 文件:行号 | 常量 | 类型 | 嵌套于 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `PetActionKindSchema` | `animation.ts:27` | 2（`pet-action-host.ts`、`gen-xiaoxing-action-list.mjs`） | 1 | `PetActionScriptSchema.kind` | 活 |
| `AnimationSegmentRoleSchema` | `:43` | 0 | 0 | `index.ts:731` `PetAvatarClip.segmentRole`、`PetActionScriptSchema.segmentRole` | 活（action-runtime `:414-422` 按 `segmentRole` 选片段） |
| `AnimationFacingSchema` | `:47` | 0 | 0 | `PetActionScriptSchema.facing` | **解析不读**：生产 `.facing` 读取全在 `PetAvatarClip.facing`（`main.ts:249/1982`、`patrol-controller.ts:138/181`），剧本级 `facing` 零读取 |
| `AnimationConditionOperatorSchema` | `:51` | 0 | 0 | `AnimationConditionSchema.op` | 解析不读 |
| `AnimationConditionSchema` | `:63` | 0 | 0 | `AnimationTriggerSchema.conditions` | 解析不读（`trigger.conditions` 零读取） |
| `AnimationTriggerSchema` | `:76` | 0 | 0 | `PetActionScriptSchema.trigger` | 活（`selectScript :299-310` 读 `event/regex`；**`conditions` 不读**） |
| `AnimationKeyframeSchema` | `:84` | 0 | 0 | `AnimationTimelineSchema.keyframes` | 解析不读（`keyframes` 零读取；含 `secondaryMotion` 字符串数组 `:89`，是头发物理的**唯一痕迹**，无人读） |
| `AnimationTimelineSchema` | `:95` | 0 | 0 | `PetActionScriptSchema.timeline` | **半活**：仅 `xiaoxing-prompt-export.ts:382`（导出）与 `media-budget-host.ts:232-233`（读 `durationMs/fps` 做预算）；运行时零读取 |
| `AnimationRootOffsetSchema` | `:103` | 0 | 0 | `PetActionScriptSchema.rootOffset` | 解析不读 |
| `AnimationMotionBoundsSchema` | `:115` | 0 | 0 | `PetActionScriptSchema.motionBounds` | 解析不读 |
| `AnimationSafeMarginSchema` | `:124` | 0 | 0 | `PetActionScriptSchema.safeMargin` | 解析不读 |
| `AnimationAudioPolicySchema` | `:133` | 0 | 0 | `PetActionScriptSchema.audioPolicy` | 仅导出工具读 1 次 |
| `AnimationBudgetSchema` | `:137` | 0 | 0 | `PetActionScriptSchema.budget` | 解析不读 |
| `AnimationFallbackSchema` | `:144` | 0 | 0 | `PetActionScriptSchema.fallback` | 活（action-runtime `:426-429` 读 `fallback.actionState/clipId`） |
| `PetActionScriptSchema` | `:157` | 0 | 1（`action-runtime.ts`） | `index.ts:820` `PetAvatarManifestSchema.scripts` | 活（随 manifest 解析）。**逐字段读况**：读 `scriptId/actionState/kind/segmentRole/trigger.event/trigger.regex/fallback/weight/cooldownMs/reviewStatus`；**不读** `trigger.conditions/timeline.keyframes/startPose/endPose/facing/transitionOutfit/rootOffset/motionBounds/props/emotion/safeMargin/interruptible(仅导出 1 次)/audioPolicy/budget/semantic/identityAnchor/generationRecord` |
| `WebmClipInspectionSchema` | `:330` | 0 | 1（`video-pipeline.ts`） | — | 类型级消费，无常量 `parse` |

### 6.2 `character.ts`（表演相关）

| Schema | 文件:行号 | 常量 | 嵌套于 | 备注 |
| --- | --- | --- | --- | --- |
| `EmbodimentKindSchema` | `:289` | 0 | `EmbodimentBindingSchema.kind` | 取值 `desktop-2d/live2d/vrm-3d/game/stage`（**无 `pose-live`**） |
| `EmbodimentBindingSchema` | `:298` | 1（`profile-stores.ts`） | `CharacterCoreSnapshotSchema.embodiments` | **有 `embodimentId` / `assetVersionId`**（§10 可复用） |
| `CharacterExpressionSchema` | `:318` | 0 | `ActivityStateDomainSchema.expression` | 9 值枚举，与 `PetActionState` 12 态是两套词表 |
| `CharacterControlModeSchema` | `:331` | 0 | `ActivityStateDomainSchema.controlMode` | 含 `manual_takeover`（人类接管的契约位） |
| `LifeActivityKindSchema` | `:164` | 1（`v2-kernel-host.ts`） | `ActivityStateDomainSchema.mode` | 活 |
| `ActivityStateDomainSchema` | `:375` | 1（`life-runtime.ts`） | `CharacterCoreSnapshotSchema.activityState` | 活 |
| `CharacterCoreSnapshotSchema` | `:403` | 1（`character-core.ts`） | — | 活 |
| `VoiceIdentityDomainSchema` | `:253` | 1（`profile-stores.ts`） | `CharacterCoreSnapshotSchema.voiceIdentity` | 活（§12 复用点） |

### 6.3 `media.ts`（渲染资产 / 舞台相关）

| Schema | 文件:行号 | 常量 | 嵌套于 | 备注 |
| --- | --- | --- | --- | --- |
| `Live2dLayerRoleSchema` | `:423` | 0 | `Live2dAssetInspectionSchema` | 只用于**检查** `.model3.json`，无运行时消费 |
| `Live2dAssetInspectionSchema` | `:437` | 1（`character-studio-v2.ts`） | — | 活（导入检查） |
| `Asset2dStudioPackageSchema` | `:478` | 1（`character-studio-v2.ts`） | — | 活 |
| `CrossPetImportRequestSchema` / `ImportedEntry` / `ImportResult` | `:494 / :504 / :520` | 1（`character-studio-v2.ts`） | — | 活 |
| `StageSceneInspectionSchema` | `:634` | 1（`asset-registry-v2.ts`） | — | 活（资产检查） |
| `VrmInspectionReportSchema` | `:325` | 1（`pipeline-3d.ts`） | — | 活（VRM 生成检查） |
| `Pipeline3dStageSchema` | `:343` | 0 | `Pipeline3dJobSnapshotSchema` | 活（嵌套） |
| `Pipeline3dRequestSchema` / `Pipeline3dJobSnapshotSchema` | `:356 / :370` | 1（`pipeline-3d.ts`） | — | 活 |
| `AssetRegistryCategorySchema` | `:619` | 1（`asset-registry-v2.ts`） | `AssetRegistryEntrySchema.category` | 活 |
| `AssetVersionRecordSchema` | `:663` | 0 | `AssetRegistryEntrySchema.versions` | 活（嵌套；**有 `versionId/versionNumber/sha256`**，§10 `assetVersion` 可复用） |
| `AssetRegistryEntrySchema` | `:678` | 1（`asset-registry-v2.ts`） | — | 活 |
| `PixelAvatarJobRequestSchema` / `PixelAvatarJobSnapshotSchema` / `PixelSpriteQaReportSchema` | `:562 / :577 / :545` | 1（`pixel-avatar-v2.ts`） | — | 活（星露谷像素角色） |

### 6.4 `voice.ts`（口型 / 表演 / 舞台）

| Schema | 文件:行号 | 常量 | 嵌套于 | 备注 |
| --- | --- | --- | --- | --- |
| `LipSyncVisemeSchema` | `:141` | 0 | `LipSyncFrameSchema.viseme` | 活（嵌套） |
| `LipSyncFrameSchema` | `:144` | 1（`lip-sync.ts`） | `PerformanceSnapshotSchema`、`StageRuntimeSnapshotSchema` | 活；**但桌宠端只消费 `amplitude`**（§5.3） |
| `PerformanceChannelSchema` | `:231` | 0 | `PerformanceSnapshotSchema` / `SongRightsCheckSchema` / `SingRequestSchema` | 活（嵌套）；**是版权渠道不是动作通道**（§0.8） |
| `DanceCueSchema` | `:396` | 0 | `DanceRoutineSchema` / `PerformanceSnapshotSchema.activeDanceCue` | 活（嵌套）；`poseId/vrmMotionTag/live2dMotionGroup`（`:400-403`）三选一是**动作 ID 的唯一契约位** |
| `DanceRoutineSchema` | `:409` | 1（`performance.ts`） | — | 活 |
| `SpeechPerformancePlanSchema` | `:419` | 1（`performance.ts`） | — | 活 |
| `SilenceDecisionSchema` | `:437` | 1（`performance.ts`） | — | 活 |
| `PerformancePriorityLayerSchema` | `:444` | 0 | `PerformanceSnapshotSchema.activeLayers` | 活（嵌套） |
| `PerformanceActivityModeSchema` | `:454` | 0 | `PerformanceSnapshotSchema.mode` | 活（嵌套） |
| `PerformanceSnapshotSchema` | `:464` | 1（`performance.ts`） | — | 活（director UI 经 IPC 读） |
| `StageBackendKindSchema` | `:483` | 1（`v2-kernel-host.ts`） | `StageCharacterBindingSchema` / `StageRuntimeSnapshotSchema` | 活 |
| `StageSceneSpecSchema` | `:491` | 2（`v2-kernel-host.ts`、`stage-runtime.ts`） | `StageRuntimeSnapshotSchema.scene` | 活 |
| `StageCharacterBindingSchema` | `:501` | 2（同上） | — | 活；**`capabilities: z.array(z.string())` 自由字符串**（`:507`）；**无 `embodimentInstanceId / assetVersion / generation`** |
| `StageRuntimeSnapshotSchema` | `:512` | 1（`stage-runtime.ts`） | — | 活；`realDeviceRenderVerified` 字段存在但被硬编码 false |
| `LyricsClockFrameSchema` / `BilingualLyricLineSchema` / `LyricsDisplayPolicySchema` | `:383 / :286 / :371` | 1（`performance.ts`） | — | 活（歌词时钟） |
| `AudioTrackKindSchema` / `AudioTrackStateSchema` / `AudioMixerSnapshotSchema` | `:191 / :194 / :217` | 2 / 1 / 1 | — | 活 |
| `SpeechFloorHolderSchema` | `:208` | 0 | `AudioMixerSnapshotSchema.speechFloorHolder` | 活（嵌套） |

### 6.5 `live.ts` / `ecosystem.ts` / `index.ts`

| Schema | 文件:行号 | 常量 | 嵌套于 | 备注 |
| --- | --- | --- | --- | --- |
| `LiveObsStagePayloadSchema` | `live.ts:146` | 1（`live-runtime.ts`） | `LiveRuntimeSnapshotSchema.obsStage` | 活；**消费方只有 director UI + webui `/api/state`**，OBS HTML 不渲染角色 |
| `LiveObsDanmakuItemSchema` | `:82` | 0 | `LiveObsStagePayloadSchema.recentDanmaku` | 活（嵌套） |
| `LiveEngagementActionSchema` | `:124` | 0 | `LiveEngagementSnapshotSchema.latestAction` | 活（嵌套） |
| `LiveRuntimeSnapshotSchema` | `:185` | 1（`live-runtime.ts`） | — | 活 |
| `EcosystemComponentTypeSchema` | `ecosystem.ts:125` | 0 | `EcosystemComponentSchema` | 活（嵌套）；取值 `native/plugin/mcp-server/skill/game-mod/provider/adapter/asset-pack/capability-pack/workflow` —— **无 `renderer`**（§18「Renderer」类别当前无契约位） |
| `CapabilityPackManifestSchema` | `:412` | 2（`packs.ts`、`validate.ts`） | — | 活 |
| `PetRendererTypeSchema` | `index.ts:15` | 0 | `PetAvatarManifestSchema.renderer` | 活（嵌套）；**`'live2d'` 无实现**（§0.1） |
| `PetAvatarManifestSchema` | `index.ts:750` | 8 | — | 活；**无 `assetVersion`、无 `generation`、无 `embodimentInstanceId`** |
| `PetSpriteMetaSchema` | — | 2（`aboutme-pets.ts`、`spritesheet-renderer.ts`） | — | 活 |
| `PetActionStateSchema` | `index.ts:17` | 4 | `PetAvatarManifestSchema` 多处 | 活 |
| `AmbientGateDecision` | — | 1（`ambient-gate.ts`） | — | 活 |

### 6.6 死契约口径小结（11AA 系列）

- **只有 spec 消费（常量与类型均 0、且未被任何 Schema 嵌套）**：本轮 68 个相关 Schema 中 **0 个**完全死 —— 零常量命中者全部被父 Schema 嵌套。
- **「解析但不读」的死字段面**（11AA 扫描器抓不到 —— 它只看导出符号，不看嵌套字段）：`PetActionScriptSchema` 的 **17 个字段**（§6.1 最后一行）在运行时零读取；其中 `interruptible`（`animation.ts:212`）、`motionBounds`（`:204`）、`timeline.keyframes[].secondaryMotion`（`:89`）、`props`（`:206`）、`facing`（`:187`）恰好是 §10/§11 要的能力位 —— **契约里有名字、运行时没人听**。
- **类型级半活**：`WebmClipInspectionSchema`（类型用于 `video-pipeline.ts`，无常量 parse）。
- **命名与实现脱节**：`PetRendererTypeSchema.'live2d'`、`StageCharacterBinding.capabilities` 自由字符串、`StageRuntimeSnapshot.realDeviceRenderVerified` 恒 false。

---

## 7. 对照任务书 §9 PoC 验收 14 项

| # | 验收项 | 判定 | 现有机制（文件:行号）/ 缺口说明 |
| --- | --- | --- | --- |
| 1 | 实际模型加载 | **部分** | 可复用：清单装载 `WebmVideoRenderer.load`（`webm-renderer.ts:135-166`，Zod 二次校验）+ 备用画面先 `play()` 可展示再切换（`:241-255`）；宿主 `loadCharacterManifest` 的 seq 守卫（`main.ts:619-687`）。**缺**：无「模型」（网格/纹理/骨骼）加载器；`PetAvatarRenderer.load` 入参是 `PetAvatarManifest`，无 `loadModel(url, onProgress)`、无进度回调、无失败分类（只有 `CLIP_LOAD_FAILED`）。 |
| 2 | 真实 WebGL 像素 | **缺** | 全仓 `getContext` 仅 `'2d'`（`main.ts:486/503/1319/1414`）；零 `webgl` / `WebGL` / `pixi` / `three` 命中（`apps/ packages/` 非 spec）。 |
| 3 | 透明窗 | **已有可复用（带前提）** | pet-stage 透明窗 + alpha 探针 `alpha-probe.ts:15-21`（阈值 64）+ `setIgnoreMouseEvents` 经 `bridge.setPassthrough`（`main.ts:53-54`）；`stage.style.opacity` 交叉淡入（`:268-280`）。**前提**：探针采样源是 `video/canvas/img`（`:1341-1345`、`:1412-1414`）→ WebGL `<canvas>` 必须可被 `drawImage` 取到像素（`preserveDrawingBuffer` 或帧后采样），否则点击穿透失效。 |
| 4 | 自然呼吸 | **部分（在途）** | 仅 `08b2a31:pose-live.ts:377-385` 根层整体 `scale()`；合入树**无**。 |
| 5 | 自动眨眼 | **部分（在途）** | 仅 `08b2a31:pose-live.ts:404-452`；`Live2dStageAdapter` 的 `ParamEyeLOpen` 只是字段（`stage-runtime.ts:217-222`）。 |
| 6 | 视线驱动 | **缺** | 无 gaze 参数、无瞳孔/眼球位移；pose-live 视差是头层平移（`pose-live.ts:388-402`）。 |
| 7 | 表情 | **部分** | 契约有 `CharacterExpression` 9 值（`character.ts:318-329`）+ `StageRuntime.setExpression(expr, intensity)`（`stage-runtime.ts:420-425`）；映射：桌面→动作槽位（`:104-121`）、Live2D→仅眼开合（`:217-222`）、VRM→5 个情绪 BlendShape（`:82-102`）。**全部停在参数层**，无一个像素表情。 |
| 8 | 轻微身体动作 | **部分** | 片段级：`play(action)` 切预制视频/精灵图/姿势图（`webm-renderer.ts:226-271`）；StageRuntime `playAnimation` 存字符串（`:427-431`）。**缺**程序化身体动作（无骨骼/无 IK/无网格）。 |
| 9 | 头发物理 | **缺** | 唯一痕迹是 `AnimationKeyframeSchema.secondaryMotion: string[]`（`animation.ts:89`），零读取。 |
| 10 | 点击命中 | **已有可复用（带前提）** | `alpha-probe.ts` 像素级穿透 + `hit-zones.ts:13-23` 三分区 + `interaction.ts:103-137`（摸头/戳/晃动/睡眠闸门）。**前提**同第 3 项；pose-live 已自标未适配（proto §6.3）。 |
| 11 | 拖拽及落地 | **已有可复用** | `drag-throw.ts`（`createThrow/createSlingshot/velocityFromSamples`，`main.ts:11`）+ `squash.ts:28-36` + 落定 `settle → squashLoop`（`main.ts:1866-1875`）+ 弹弓（`:1660-1678`）；`host.applySquash` 作用于 `#stage`（`:290-292`）→ 对任何渲染器生效。 |
| 12 | 暂停与恢复 | **部分** | 事件级：`eventsPaused`（`main.ts:941-942`）只挡事件处理，**不停渲染器**；`VideoHandle.pause`（`types.ts:20`）/ `CanvasSpriteSurface.pause`（`main.ts:514`）存在但无舞台级「暂停/恢复」调用；省电 30fps（`:484`）。Director 级：`emergencyHalt/resumeFromHalt`（`performance.ts:877-893`）；Activity 级：`interruptFor/resumeInterrupted`（`life-runtime.ts:171-208`）。**缺**：渲染帧循环的 pause/resume + 恢复后时间轴连续性。 |
| 13 | 快速角色切换 | **已有可复用（带缺口）** | `manifestLoadSeq` + 每个 await 后 seq 校验（`main.ts:619-687`）、`manifestReadyCharacterId`（`:560/:701`）、渲染器 `loadEpoch`（`webm:111` / `sprite:74` / `pose-skin:70`）、`ended.isCurrentEpoch`（`ended.ts:47`）、挂起预览重放（`:703-709`）。**缺口**：① 正常路径旧渲染器先 dispose 再等新 idle 上屏（`:668→:679`）→ 短暂无画面，不满足「旧模型在新模型未准备好时继续安全显示」；② 主进程无世代号（§4.7）。 |
| 14 | WebGL context 丢失 / 旧模型资源释放 | **缺 / 部分** | context 丢失：**零** `webglcontextlost` 处理（无 WebGL）。资源释放：可复用 `dispose()` 链（`webm-renderer.ts:281-292` pause+detach+`ended.clear()`；`spritesheet-renderer.ts:167-181`；`pose-skin.ts:242-254` 清定时器）+ 过期请求 `nextRenderer.dispose()`（`main.ts:665/:681`）。**缺**：纹理/几何体/program 的显式释放钩子（`RendererHost` 无 `dispose` 出口）。 |

---

## 8. 对照 §10 实时表演契约字段

| 字段 | 判定 | 现有等价字段（文件:行号）/ 说明 |
| --- | --- | --- |
| `characterId` | **已有** | `PetAvatarManifest.petId`（`index.ts:751`）、`StageCharacterBinding.characterId`（`voice.ts:502`）、`PerformanceSnapshot.characterId`（`:465`）、`EmbodimentBinding.characterId`（`character.ts:298`） |
| `petInstanceId` | **部分** | 契约层无；运行时用 IPC 事件 `agentId`（`main.ts:67`、`preload/index.ts:613`）与 `petContext.agentId`（`main.ts:716`）区分窗口实例。**未进任何 Schema**。 |
| `embodimentInstanceId` | **部分** | `EmbodimentBinding.embodimentId`（`character.ts:297`）—— 这是「化身绑定」ID，不是「实例」ID；`StageCharacterBinding` **无**实例字段（`voice.ts:501-509`）。 |
| `assetVersion` | **部分** | `EmbodimentBinding.assetVersionId`（`character.ts:301`，默认 `'v1'`）、`AssetVersionRecord.versionId/versionNumber/sha256`（`media.ts:664-671`）。**`PetAvatarManifest` 与 `StageCharacterBinding` 均无版本字段** → 桌宠窗口加载的清单不可追溯版本。 |
| `generation` | **无** | 契约零命中；仅渲染层内部 `loadEpoch/manifestLoadSeq`（§4.7）与游戏会话 `generation`（`autodrive-host.ts:297`，语义不同）。 |
| `motionId` | **部分** | `StageRuntimeSnapshot.animationId`（`voice.ts:520`）；`DanceCue.poseId / vrmMotionTag / live2dMotionGroup`（`voice.ts:400-403`，三选一）；`PetAvatarClip.clipId`、`PetActionScript.scriptId`（`animation.ts:158`）。**无统一 motionId 命名空间**。 |
| `motionChannel` | **无** | 现有最接近的是 `PerformancePriorityLayer`（优先级，`voice.ts:444-451`）；`PerformanceChannel` 是版权渠道（`:231-236`，§0.8）。 |
| `parameterRange` | **无** | 参数表硬编码：Live2D 5 键（`stage-runtime.ts:204-212`）、VRM 11 键（`:271-284`）；映射函数内写死系数（`visemeToLive2dParams :63-80` 的 `0.72/0.85/0.65`）；契约无 min/max/default。 |
| `expression` | **部分** | `CharacterExpression` 枚举（`character.ts:318-329`）；`StageRuntimeSnapshot.expression: string + expressionIntensity`（`voice.ts:518-519`）；`SpeechPerformancePlan.expressionId / emotion / intensity`。**无表情 ID 词表与模型参数的绑定声明**（模型自带哪些表情由谁决定 → 当前无人回答）。 |
| `gaze` | **无** | 零命中（`gaze` / `视线` 在契约与渲染层均无参数位）。 |
| `lipSync` | **已有** | `LipSyncFrameSchema`（`voice.ts:144-150`）。缺：`confidence`、音素/元音标注、与音频时钟的 `positionMs` 对齐字段。 |
| `weight` | **部分** | `PetAvatarClip.weight`（0..1）与 `PetActionScript.weight`（0..100，`animation.ts:214`）都是**选择概率**，不是混合权重。 |
| `priority` | **部分** | `PerformancePriorityLayer`（6 层）、`SpeechPriority P0/P1/P2`（`audio-mixer.ts:24`）、`SpeechPerformancePlan.priority`。 |
| `fadeIn` / `fadeOut` | **无** | 契约无；实现里是硬编码：`PoseSkinRenderer` 240ms detach 定时（`pose-skin.ts:144-152`）、`PoseImageSurface` CSS `transition: opacity 220ms`（`main.ts:404`）、webm `show/hide` 即时 opacity（`main.ts:272-277`）。 |
| `interruptibility` | **部分（死）** | `PetActionScript.interruptible: boolean`（`animation.ts:212`，默认 true）—— **解析后仅导出工具读 1 次**（`xiaoxing-prompt-export.ts:389`），运行时仲裁不读。`LifeRuntime` 的 `manual_takeover`（`character.ts:331`）是 Activity 级，不是动作级。 |
| `motionCompletion` | **部分** | `VideoHandle.onEnded`（`types.ts:27`）+ `ended.ts:33-65` —— **无载荷**（`handler: () => void`，`ended.ts:23`），无 `completed/interrupted/failed` 状态、无实际时长；循环片段被打断时**不发事件**；pose-skin/pose-live 不发。 |
| `renderReady` | **部分** | 渲染层 `manifestReadyCharacterId`（`main.ts:560`，未进契约）；`StageRuntimeSnapshot.realDeviceRenderVerified`（`voice.ts:525`）**硬编码 false**（`stage-runtime.ts:487`）；无「首帧已提交」事件。 |
| `capabilities` | **部分（自由字符串）** | `StageCharacterBinding.capabilities: z.array(z.string())`（`voice.ts:507`）；宿主注册时手填 `'ParamMouthOpenY'`、`'humanoid'` 等（`v2-kernel-host.ts:791/799/807/815`）—— **无枚举、无校验、无「由模型加载结果决定」的逻辑**（§10 明确「真实支持能力由模型加载和渲染器确定」→ 当前是人写的字符串）。 |

---

## 9. 对照 §11 八通道与六场景

### 9.1 八通道

| 通道 | 现有处理 | 位置 | 判定 |
| --- | --- | --- | --- |
| 语音嘴型 | `vocal_lipsync` 层 + `LipSyncFrame` + `pet:lip-sync` IPC；桌宠端只消费 `amplitude`（舞台浮 4px + 气泡条） | `performance.ts:594/840-851`；`main.ts:1229/1284-1291`；`bubbles.ts:207-209` | **有通道、无嘴** |
| 表情 | `emotion_gesture` 层（与手势合并）+ `StageRuntime.setExpression` → 桌面动作槽位 | `performance.ts:596/712-714`；`stage-runtime.ts:104-121/420-425` | **有（参数级）** |
| 视线 | 无 | — | **缺** |
| 身体姿态 | `performance_choreo` 层只承载 `DanceRoutine`；动作 ID 字符串三选一 | `performance.ts:824-838`；`voice.ts:396-416` | **部分** |
| 头发/尾部物理 | 无（`secondaryMotion: string[]` 零读取） | `animation.ts:89` | **缺** |
| 道具 | 无（`props: string[]` 零读取） | `animation.ts:213` | **缺** |
| 特效 | `PoseEffects` SVG 头顶图标，pet-stage 侧 700ms 轮询，Director 不知情 | `pose-effects.ts`；`main.ts:449-451` | **部分（游离于仲裁之外）** |
| 全局交互位移 | 巡逻 / 拖拽 / 停靠全在 pet-stage，Director 无层 | `patrol-controller.ts`、`drag-throw.ts`、`main.ts:1966+` | **部分（游离于仲裁之外）** |

### 9.2 六场景

| 场景 | 现有处理 | 位置 | 判定 |
| --- | --- | --- | --- |
| 同时说话与动作 | `requestLayer` 对 `vocal_lipsync` 豁免身体层阻挡（说话永不被舞蹈/情绪/空闲挡）；pet-stage 里 `onPetAction → renderer.play` 不受 speaking 状态影响，`speakerDucking` 只压精灵图原声 | `performance.ts:618`；`main.ts:1239/1294-1297` | **有（两套各自为政）** —— Director 的层仲裁与 pet-stage 的片段播放互不知道对方 |
| 快速取消 | 片段：`safePlayAction` 串行/合并（`main.ts:585-610`）+ webm `clipQueue` 串行不丢（`webm-renderer.ts:172-179`）—— 是**排队**不是**取消**；sprite `playClip` 仍静默 `return`（`spritesheet-renderer.ts:142`）。语音：`SpeechFloorArbiter.cancel → CANCELLED` + closed 帧（`audio-mixer.ts:94-104`；`index.ts:1151-1155`）；`LipSyncTimelinePlayer.stop(true)` 立即 closed（`lip-sync.ts:216-221`） | — | **语音侧有、动作侧是排队而非取消** |
| 睡眠 | `interaction.asleep` + `shouldBlockWhileAsleep`（挡 ambient/thought/rice/work/sleep-talk/wake 六类）；`ambient-gate` asleep 一票否决；`quietCompanionMode` 让 Director 不抢话；在途 pose-live `eyesClosed` 常闭眼 | `interaction.ts:118-137`；`ambient-gate.ts:66-68`；`performance.ts:608-611/661-664` | **有**。「不得将闭眼打盹等同于已完成游戏存档」—— 本轮未读 GameBridge，**未核** |
| 拖拽 | `drag-throw.ts` 物理 + 落定 Q 弹；`ambient-gate` 不感知拖拽（拖拽中氛围链仍可能插播？—— 未验） | `main.ts:1862-1876` | **有（渲染层）** |
| 人类接管 | `LifeRuntime.setControlMode('manual_takeover')` → `selectActivity` 拒绝 `life_runtime→gaming`；`emergencyHalt` 全停；`evaluateSchedule.canAutoSwitch` 受接管约束。Autodrive `ControlLease` 不在本刀 | `life-runtime.ts:128-134/280-296/298-317/210-240` | **有（Activity 级）**；渲染层对「接管中」无专门表现（只有 `eventsPaused`） |
| 角色切换 | 渲染层世代号链（§4.7）+ 挂起预览重放；`StageRuntime.registerBinding` 换角色清绑定表；**`PerformanceDirector.characterId` readonly 硬编码，不能切** | `main.ts:619-709`；`stage-runtime.ts:366-373`；`performance.ts:570`；`v2-kernel-host.ts:773` | **渲染层有、Director 无** |

---

## 10. 本刀结论 Top 10 缺口（按对 Owner §1 十个重点的影响排序）

> Owner §1 十重点缩写：① 生图制宠 ② 自动拆层/补绘/骨架/网格 ③ 实时呼吸/眨眼/表情/口型/视线/物理 ④ 丰富可组合动作 ⑤ 游戏真实事件表现 ⑥ AI 直播与 OBS ⑦ 同一角色多种身体 ⑧ 可编辑源工程 ⑨ 烘焙 WebM/Sprite ⑩ 降低批量视频依赖。

| # | 缺口 | 影响的重点 | 证据 | 对 PoC 的直接含义 |
| --- | --- | --- | --- | --- |
| 1 | **零 WebGL / 零网格 / 零逐帧参数渲染**；三条像素路径全是「换预制成品」；四个 StageAdapter 是参数壳（`realDeviceRenderVerified:false` 硬编码） | ①③④⑦ | §2 小结；`stage-runtime.ts:128-331/487`；全仓 `getContext` 仅 `'2d'` | LivLivRenderer 将是仓库**第一个**真实逐帧渲染器，§9 第 2 项从零起 |
| 2 | **`live2d` / `vrm-3d` 是悬空路线**：`PetRendererTypeSchema` 有 `'live2d'` 无实现且静默回落 webm；v2-kernel-host 绑定指向不存在的 `.model3.json/.vrm`；仓内零 `.moc3/.vrm` | ③⑦ | `index.ts:15`；`main.ts:659-660`；`v2-kernel-host.ts:785-815`；`find` 零命中 | PoC 不要假设「live2d 后端已有一半」；ADR-005 VRM 路线运行时为零 |
| 3 | **OBS 侧零角色像素**：`18765` 不存在；`/obs` 是文字卡（18780）；`LiveObsStagePayload.expression/lyrics` 无人渲染 | ⑥ | `webui-server.ts:144/417-760`；`live-runtime.ts:576-593` | §13「实时角色投影」需新建渲染面 + 同步链（§13 的 session/seq/单调时钟全部为零） |
| 4 | **口型链三断**：(a) 5 态 viseme 在桌宠端**零消费**，只有 `amplitude` 驱动舞台浮 4px + 气泡条；(b) 说话口型时钟是 `setTimeout` 非音频时钟（真实播放头只给点歌）；(c) 无 WAV 时按**说话者名字**字符码造假包络且判定位不下发 | ③ | `main.ts:1229/1284-1291`；`lip-sync.ts:46-53/142-177/201`；`index.ts:1141-1146`；`v2-kernel-host.ts:656-686` | PoC 的嘴必须自己接 `viseme`；§12 融合前先把 (b)(c) 两条诚实边界写进设计 |
| 5 | **§10 十九字段里 `generation / motionChannel / parameterRange / gaze / fadeIn-fadeOut` 五个完全无契约位**；`capabilities` 是自由字符串、`interruptible` 解析不读、`motionCompletion` 无载荷 | ③④⑦ | §8 表 | 新契约必须**先**在 `shared-protocol` 落这五个字段 + `capabilities` 枚举，再写渲染器（契约先行） |
| 6 | **动作通道概念缺失**：`PerformanceDirector` 的「层」是优先级槽位，不是通道；视线/物理/道具/特效/位移五个通道 Director 不知情；`PerformanceChannel` 是版权渠道（命名陷阱） | ③④ | `performance.ts:50-57/614-635`；`voice.ts:231-236` | 需要新的 `motionChannel` 枚举 + 同层内多通道混合（weight/fade）仲裁，不能复用 `PerformanceChannel` 名 |
| 7 | **角色切换世代号只在渲染层**；主进程 pet-window/character-registry 零世代号；正常切换路径旧画面先拆再等新画面（短暂无画面）；`PerformanceDirector.characterId` 硬编码不可切 | ⑦ | §4.7；`main.ts:668→:679`；`performance.ts:570` | 渲染层接入可直接复用 11Z 机制；主进程加载路径需**新建**世代号 |
| 8 | **两套互不连通的表演栈**：pet-stage（真实像素，12 态 `PetActionState`，不读 Director）vs `PerformanceDirector + StageRuntime`（参数壳，`CharacterExpression` 9 值，不碰像素）；情绪→动作有两套映射（`expressionToDesktopAction` vs `emotion-map.ts`） | ③④⑤⑥ | §2 StageRuntime 行；§4.4/4.5 | PoC 必须明确接**哪一套**；建议接 pet-stage 管线（有像素、有 ended、有世代号），Director 作上层语义 |
| 9 | **契约「有名字没人听」的死字段面**：`PetActionScript` 17 个字段运行时零读取（含 `interruptible/motionBounds/keyframes[].secondaryMotion/props/facing`）；`sprite playClip` 仍静默丢弃；`speakWithEmotion` 死代码 | ④⑧ | §6.1/§6.6；`spritesheet-renderer.ts:142`；`main.ts:2041` | 设计时可**直接启用**这些既有字段而非新造；11AA 扫描器抓不到嵌套字段死面，需补口径 |
| 10 | **在途 pose-live 只是「刚性切片 + CSS 变换」**：无口型/表情/视线/身体动作；alpha 探针未适配；仅 3 态；与 LivLiv 网格后端在「生图-only 桌宠」目标上**重叠** | ①③⑩ | §3 | 定位为 LivLiv 的回落或标定工具，避免成为第 5 个平行渲染器 |

---

## 附：本轮未核 / 待证

- `tools/mock-harness` 的 `headless-stage-inspector` 实际断言了什么（AGENTS.md §3.2 声明「自动截图校验透明窗口 / ignoreMouseEvents / 语音锁 TTL」）—— 未读。
- 拖拽进行中氛围链是否被 `ambient-gate` 挡住（`AmbientGateInput` 无 `dragging` 字段，`ambient-gate.ts:17-43`）—— 从接口看**不挡**，未实测。
- 「睡眠 ≠ 已存档」的游戏侧保障 —— 需读 `GameBridge` / `autodrive-host` 存档回执，不在本刀。
- `Autodrive ControlLease` / `MCP Bridge` / `Capability SDK` 与表演层的接点 —— 任务书 §8 后半。
- 11X/11Y/11Z/11AF 的测试通过数与 E2E 结论均**引用** CURRENT.md，本轮未复跑。
