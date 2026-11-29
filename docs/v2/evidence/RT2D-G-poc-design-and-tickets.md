# RT2D-G · PoC 设计：LivLivRenderer（实时二维网格渲染后端）+ 实时表演契约 + 原子工单拆分

- **基线**：`feat/whale-isle-v2` @ `fa38009e7c23c1ee661638db7a6a481905bffe47`（worktree `ai-vtuber-workbench-rt2d-audit`）· **工单** `V2-P3-10A` · **日期** 2026-11-30 · **性质** `[DOC-ONLY]` 设计文档，**未写任何产品代码**；所有「文件:行号」均指基线树实读（转引 [RT2D-A1](./RT2D-A1-whale-gap-audit-render-motion-voice.md) / [RT2D-A2](./RT2D-A2-whale-gap-audit-live-game-assets-eco.md) / 四份 [REFERENCE](#1-路线结论四仓对照) 档案）。
- **输入**：Owner 任务书（§9 PoC / §10 契约 / §11 动作 / §12 语音 / §13 OBS / §14 游戏 / §15 MCP / §16 烘焙 / §18 治理 / §20 限制）；ADR-005 §2.5「Live2D 不取消不阻塞」与 §2.4「阶段一要补的是真实渲染器」；ADR-007（[PROPOSED](../adr/ADR-007-realtime-2d-mesh-backend-route.md)，待 owner 拍板）。
- **纪律**：本设计遵守任务书 §20——契约先行、单工单业务源码 ≤8 文件、不直接修改 main、不创建没有消费方的类型/空 Adapter/测试专用分支；真机验收口径见 §5。

---

## 0. 决策声明（AGENTS.md §2.1）

**本次采用什么**：① 以 **`@livliv-dev/player@0.6.1` 精确锁版 SDK 依赖**（Apache-2.0，核心零运行时依赖、ESM-only、可被 esbuild 打进鲸屿 IIFE——[REFERENCE-livliv-player §4.3](../../REFERENCE-livliv-player.md)）作为鲸屿**第一个真实逐帧参数驱动的二维渲染后端**，新建 `LivLivRenderer` 接入 **pet-stage 管线**（有像素、有 `ended`、有世代号、有 alpha 探针、有拖拽 Q 弹），`PerformanceDirector / StageRuntime` 定位为上层语义而非渲染栈；② 契约先行：先在 `shared-protocol` 落 §10 缺的五个字段（`generation / motionChannel / parameterRange / gaze / fadeIn-fadeOut`）+ `capabilities` 枚举 + `motionChannel` 枚举，再写渲染器；③ 「自动拆层 / 补绘 / 绑定」这一半**不**从 LivLiv 取（生产端闭源），而是把 RuiC-2D 的「导入三件套」与 Halfbody Skill 的「方法」拆进既有能力中心（`MediaGenerationGateway` / `layered-2d-pack` / 技能目录），全部 MIT 移植并保留版权头；④ psd2live 只走「外部 GPL 应用产 `.p2lrt` + 鲸屿 MIT 运行时播放」的**进程外**候选路线，**先过 [RT2D-F §6](./RT2D-F-license-format-matrix.md) 法务清单**。

**不采用什么（为什么）**：不 fork LivLiv 核心源码自建平行引擎（任务书 §4 明令）；**不**把 LivLiv 接成第 4 个 param-only `StageAdapter`（`stage-runtime.ts:193/259/487` 已有「有状态无像素」的前车之鉴，`realDeviceRenderVerified:false` 硬编码）；不用 LivLiv `SpeechPlayer`/`VoiceMeter`（与 VoiceRuntime + AudioLease **双播**，§12 明禁）；不用 LivLiv `/tracking` 面捕（AI 角色不依赖真人面捕 + MediaPipe 向 Google 发统计）；不用 RuiC 的 `codex exec --approve-for-me` 与无 token `/draw` 端点（红线，鲸屿 `codex-image-backend.ts:184` 已是无批准标志口径）；**不**把 RuiC `BroadcastChannel` 作跨进程同步主线（同源限定、无鉴权、无序列、无重连）；不 vendor psd2live 任何 GPL 模块与其 **4 个无许可声明模块**；不把任何 LivLiv/RuiC 样本角色、Pen、大肥鱼素材进仓库或随包；不宣称 Halfbody Skill 支持全身；不把 `.moc3` 当可编辑 `.cmo3`；不在 §17 解冻前恢复小星素材生产。

**验证路径、预算边界与回退方案**：验证 = `V2-P3-10C` 起每单跑 `pnpm verify:gate`（完整登录 PATH，9 过 / 0 跳过）+ Electron E2E **真实像素断言**（§5）+ `[REAL-DEVICE]` 分栏（Mac mini M4 / Win11 RX6600XT）。预算边界 = 单工单 ≤8 业务文件；首期只用白名单测试模型（[RT2D-F §3](./RT2D-F-license-format-matrix.md)），不采购、不生图。回退 = `PetRendererTypeSchema` 新增 `'livliv'` 为**增量枚举**，所有既有 WebM / Sprite / pose-skin 路径字节不变；PoC 失败（Electron 透明窗 WebGL2 不可用、性能不达标、许可未过）→ `manifest.renderer` 回落 `'webm-alpha'`，删除新分支即可，零遗留；法务 D5/D6 未过 → p2lrt 候选整体放弃，不影响 LivLiv 路线。

---

## 1. 路线结论（四仓对照）

| 仓 | 对 Owner §1 十重点的贡献 | 结论 | 在鲸屿的定位 |
| --- | --- | --- | --- |
| **LivLiv Player** | ③ 实时呼吸/眨眼/表情/口型/视线/物理 **直接解决**（运行时层）；⑩ 降低视频依赖 **直接解决**；④⑥⑦⑨ 部分解决；①②⑧ **不解决** | 裸 WebGL2 + 自写 GLSL、CPU 顶点变形、stencil + 遮罩纹理、Verlet 绳链、15 固定参数、5 硬编码短动作、RMS 带通 + 两频带元音 cue；**`.livliv` 唯一生产者闭源 livliv.ai** | **首选 PoC 后端**（§3–§5） |
| **RuiC-2D** | ② 自动拆层/补绘/绑定 **高**（PSD 读取 + 三点锚点 rig + 三类切分 + 本地 inpaint 兜底）；① 方法可用、执行机制不可用；⑧ 格式矩阵是前车之鉴 | 导入三件套 MIT 可移植；`.yxavatar→.mavatar` 有损单向、`.livliv` 零互通；`--approve-for-me` + 无 token 红线；6 个 Node 用例、证据面薄 | **导入三件套 + 配准守恒** 进 10K；BroadcastChannel 换 10G |
| **Halfbody Skill** | ② 高（统一身份锚点、一次只改一处、差分/蒙版、补绘、See-through、分层、自动绑定、图集、翻折检测、露底检查、VTS 非破坏安装）；③ 半身 | MIT + py-moc3 MIT；`.moc3` 纯 Python 写出**不需 Core**；Codex 出图路径缺「将上传」提示；零自动化测试；**半身限定三处原文** | **三张 Skill 的方法来源**（10K）；`.moc3` 写出思路归 08C |
| **PSD2Live** | ② 高（全身骨架 / 耳尾绑定 / 长发链 / 原子编辑 / 损失报告 / 多目标导出）；但**腿运行时不蒙皮**、**无披肩**、Agent 实测多项不可用/未测 | 应用 GPL-3.0；MIT 运行时（Rust + `p2l.js` WebGL1）；4 模块无声明；`.p2lrt` 生产链 GPL 侧；MCP 无代码级批准门、token 打 stdout | **第二候选**（进程外，BLOCKED on 法务）；MCP 五操作进 10I |
| **在途 pose-live（`08b2a31`）** | ③ 的一小部分（全身缩放呼吸 / 盖片眨眼 / 头平移视差） | 刚性矩形切片 + CSS 变换；无口型/表情/视线/身体动作；alpha 探针未适配；仅 3 态 | **定位 = LivLiv 不可用时的零依赖回落 + 标定数据容器**（`layers/blinkZones` 字段形状自述「为 rig 数据的上游容器」），不并列长期路线 |

---

## 2. 架构落点

```
PerformanceDirector（上层语义：层仲裁 / 沉默权 / 歌舞）     ← 不改其「层 = 优先级槽位」语义
        │  RealtimePerformanceCommand（新契约，§3）
        ▼
pet-stage main.ts（真实像素管线：manifestLoadSeq / manifestReadyCharacterId / ended / alpha-probe / hit-zones / drag-throw / squash）
        │  manifest.renderer === 'livliv'（新分支）
        ▼
LivLiveRenderer（packages/pet-renderer/src/livliv-renderer.ts）
   ├─ 实现 PetAvatarRenderer（load / play / onEnded / dispose）→ 与既有分发兼容
   ├─ 扩展 ParametricRenderer（applyCommand / setParams / getCapabilities / onMotionCompletion / onRenderReady / pause / resume）
   ├─ 经 MeshRendererHost 挂 <canvas> 到 #stage（applyLayout / applySquash 复用）
   └─ 内部：@livliv-dev/player Player（idle 呼吸/眨眼/指针视线、链物理）+ player.use(driver) 承接 LipSyncFrame / gaze / expression / act
```

- **为什么不接 `StageRuntime`**：它是参数壳且与 pet-stage 互不连通（A1 §2「两套互不连通的舞台栈」）；接 pet-stage 直接复用 11Z 世代号链与 alpha 探针。
- **为什么仍保留 `StageRuntime`**：它是 director UI 的数据级消费方（`life-console-view.tsx:1028`），不删不降级；ADR-005 §2.5 口径「不删、不降级、不合并」同样适用于本系列。
- **主进程侧世代号**：10G（OBS 投影）需要在主进程加载/转发姿态快照 → 必须新建主进程侧 `generation`（A1 §4.7：`pet-window-manager / character-registry / pet-control-host` 零世代号）；复用 `ControlLease.validateDirective()` 的 `STALE_SESSION / STALE_GENERATION` 思想（A2 §3，`control-lease.ts:142-177`）。

---

## 3. 契约先行（`V2-P3-10B`）——§10 十九字段逐项落位

### 3.1 现有契约位（复用，不新造）

| §10 字段 | 复用的现有位 | 文件:行号 | 处理 |
| --- | --- | --- | --- |
| `characterId` | `PetAvatarManifest.petId` / `StageCharacterBinding.characterId` / `EmbodimentBinding.characterId` | `index.ts:751`、`voice.ts:502`、`character.ts:298` | 直接复用 |
| `embodimentInstanceId`（部分） | `EmbodimentBinding.embodimentId` | `character.ts:297` | 复用 `embodimentId` 作绑定 ID；**实例 ID 新增**（见 3.2） |
| `assetVersion`（部分） | `EmbodimentBinding.assetVersionId` / `AssetVersionRecord.versionId+sha256` | `character.ts:301`、`media.ts:664-671` | 复用；**`PetAvatarManifest` 补版本字段** |
| `lipSync` | `LipSyncFrameSchema` | `voice.ts:144-150` | 直接复用（viseme + amplitude） |
| `priority`（部分） | `PerformancePriorityLayer`（6 层） | `voice.ts:444-451` | 复用层枚举作 `priority` |
| `expression`（部分） | `CharacterExpression`（9 值） | `character.ts:318-329` | 复用枚举；模型侧表情词表由 `capabilities` 决定 |
| `motionId`（部分） | `PetAvatarClip.clipId` / `PetActionScript.scriptId` | `animation.ts:158` | 新契约 `motionId` 为自由字符串，**命名空间 = `manifest.meshModel.motions[]`** |

### 3.2 新增契约（草案，`packages/shared-protocol/src/realtime-performance.ts`，随 10B 落地并跑跨语言导出）

```ts
// 身份上下文（每条命令 / 快照都带）
RealtimeTargetSchema = {
  characterId,                 // 复用 petId
  petInstanceId,               // 新：窗口实例（渲染层现用 IPC agentId，main.ts:67）
  embodimentInstanceId,        // 新：同角色同化身的多实例（OBS / 编辑预览）
  assetVersion,                // 新：PetAvatarManifest 版本字段（sha256 或 versionId）
  generation,                  // 新：单调递增；复用渲染层 manifestLoadSeq 语义（main.ts:619）
}

RealtimeMotionChannelSchema = z.enum([
  'lip_sync', 'expression', 'gaze', 'body_pose', 'physics', 'prop', 'fx', 'locomotion',
])   // §11 八通道；★ 不得复用 PerformanceChannel（那是版权渠道，voice.ts:231-236）

RealtimeParameterIdSchema = z.enum([
  'angleX','angleY','angleZ','bodyAngleX','bodyAngleZ','breath',
  'eyeLOpen','eyeROpen','eyeSmile','gazeX','gazeY','browY','browAngle',
  'mouthOpen','mouthForm','vowel','blush','armAngle','handAngle',
])   // 规范参数集（并集）；后端映射表在渲染器内：LivLive 15 固定参数 / Cubism Param* / VRM BlendShape / p2lrt Param*

RealtimeParameterRangeSchema = { id, min, max, default }   // parameterRange：由 capabilities 决定哪些真实可用

RealtimeGazeSchema = { x: number(-1..1), y: number(-1..1), target: 'pointer' | 'explicit' | null }

RealtimeInterruptibilitySchema = z.enum(['never', 'on_complete', 'immediate'])
MotionCompletionStatusSchema  = z.enum(['completed', 'interrupted', 'failed'])
RealtimeCapabilitySchema = z.enum([
  'webgl2','mesh_deform','chain_physics','lip_sync_vowel','expression_set',
  'gaze','fullbody_anchors','pose_snapshot','offline_render',
])   // ★ 真实支持能力由模型加载结果 + 渲染器确定（任务书 §10）；替代 StageCharacterBinding.capabilities 自由字符串（voice.ts:507）

RealtimePerformanceCommandSchema = {
  target: RealtimeTarget,
  motionId?: string,                       // 来自 manifest.meshModel.motions[]
  motionChannel: RealtimeMotionChannel,
  parameterRange?: RealtimeParameterRange[],  // 可选：LLM/编排层声明想驱动的参数范围
  expression?: string, intensity?: number(0..1),
  gaze?: RealtimeGaze,
  lipSync?: LipSyncFrame,
  weight: number(0..1),                    // 混合权重（★ 不是 PetAvatarClip.weight 的选择概率）
  priority: PerformancePriorityLayer,
  fadeInMs: number(≥0, default 120), fadeOutMs: number(≥0, default 180),
  interruptibility: RealtimeInterruptibility,   // 启用既有 PetActionScript.interruptible 语义（animation.ts:212，当前解析不读）
}

RealtimePerformanceReportSchema = {        // 渲染器 → 宿主
  target: RealtimeTarget,
  renderReady: boolean, firstFrameAtMs?: number,   // 首帧真实上屏时刻（§9「首帧提交必须有真实画面证据」）
  capabilities: RealtimeCapability[], parameterRange: RealtimeParameterRange[],
  motionCompletion?: { motionId, status: MotionCompletionStatus, elapsedMs },  // 替代无载荷的 onEnded（ended.ts:23）
  contextLost?: boolean,
}

// 清单扩展
PetRendererTypeSchema += 'livliv'           // 后续 'p2lrt'；★ 'live2d' 保留给 08C（当前无实现、静默回落 webm，main.ts:659-660——建议 10B 顺手把它改成显式拒绝）
PetAvatarManifestSchema += {
  assetVersion: string,                     // 补版本可追溯
  meshModel?: { kind: 'livliv'; formatVersion: 4; packagePath; sha256; licenseScope?; attribution?; motions: {motionId, action: 'nod'|'shake'|'tilt'|'hop'|'shy'|'away'|expression: string}[] }
}

// 跨进程快照（§13，10G）
PerformanceStateSnapshotSchema = {
  sessionId, characterId, embodimentInstanceId, assetVersion, generation,
  seq: number,                 // 会话内单调递增
  monotonicMs: number,         // performance.now() 口径，不做墙钟
  instanceKind: 'desktop' | 'obs' | 'editor-preview',
  params: Partial<Record<RealtimeParameterId, number>>,   // 可 JSON 的姿态快照（LivLive PlaybackPose 同构，base.ts:54-70）
  expression: string|null, activeChannels: RealtimeMotionChannel[],
  staleAfterMs: number,        // 订阅方超时回退待机
}
```

- **LLM 边界**（§10）：LLM 只输出 `motionId / expression / gaze.target / motionChannel` 这类高层语义；`params` 的插值、冲突消解、物理更新全部在渲染器 + `PerformanceDirector` 内确定性完成；契约**不含**任何顶点/网格/程序字段。
- **登记**：新 Schema 进 `registry.ts` 并跑跨语言导出脚本（命令以仓库 `package.json` 为准）；`protocol_models.py` 随之更新。

---

## 4. LivLiveRenderer 设计（`V2-P3-10C` / `10D`）

### 4.1 接口

```ts
// packages/pet-renderer/src/types.ts（扩展，不改既有成员）
export interface MeshRendererHost {           // RendererHost 是 video 句柄导向（types.ts:36-52），canvas 后端需要独立宿主面
  mountCanvas(canvas: HTMLCanvasElement): void;
  detachCanvas(canvas: HTMLCanvasElement): void;
  applyLayout(layout): void;                  // 同 RendererHost
  applySquash(pose): void;                    // 同 RendererHost（作用于 #stage，main.ts:290-292）
  setDevBadge(text: string|null): void;
}
export interface ParametricRenderer {         // PetAvatarRenderer 之外的可选能力面
  applyCommand(cmd: RealtimePerformanceCommand): void;
  setParams(patch: Partial<Record<RealtimeParameterId, number>>): void;
  getReport(): RealtimePerformanceReport;
  onMotionCompletion?(h: (r: MotionCompletion) => void): void;
  onRenderReady?(h: (r: RealtimePerformanceReport) => void): void;
  onContextLost?(h: () => void): void;
  pause(): void; resume(): void;
}
export class LivLiveRenderer implements PetAvatarRenderer, ParametricRenderer { … }
```

- `load(manifest)`：校验 `manifest.meshModel.kind==='livliv'` → 读本地包（路径来自宿主注入的 `packageLoader`，不直接 fetch）→ `Player.isSupported()` → `new Player(canvas, { idle:true, followPointer:'page', autoplay:true, renderWhenHidden:false })` → `await player.load(blob)`；**每个 `await` 后校验 `manifestLoadSeq`**（复用 `main.ts:619-687` 守卫）；失败抛 `PetRendererError('CLIP_LOAD_FAILED')` 且**不触碰旧画面**（LivLive 自身「新 load 失败或被替换 → 旧模型原样保留」`index.ts:128-170`，与鲸屿语义一致）。
- `play(action: PetActionState)`：`idle` → `setAway(false)`；有 `meshModel.motions[]` 映射 → `act(id, strength)`；否则表情预设 → `setExpression(id, weight)`。**诚实边界**：LivLive 短动作无 ended 事件；`motionCompletion` 以 `onFrame` 观察动作包络回到静止（参数增量 < ε 持续 N 帧）上报 `completed`，被新命令替换上报 `interrupted`——**不用定时器猜时长**（`ended.ts` 纪律），具体可观测面待 10C 实测 SDK 后确认。
- `applyCommand(cmd)`：按 `motionChannel` 路由：`lip_sync` → driver `mouthOpen=frame.amplitude, vowel: wide→+1 / round→−1 / 其他→0`（`player.use({order:10})`，与 LivLive 口型 order 一致 `base.ts:98-104`）；`expression` → `setExpression`；`gaze` → `lookAt(x,y)`（`follow.ts:66-88`）；`body_pose` → `act` / 参数偏移；`physics` → 不直接写（由 LivLive 链物理自演，命令只改 `wind/strength` 增益）；`prop / fx / locomotion` → **不在 10C 范围**（`capabilities` 不上报）。
- `pause()/resume()`：`document.hidden` 与舞台级暂停时停 rAF（LivLive `renderWhenHidden:false`），恢复后 LivLive `dt` 钳制（`pose-live.ts:373` 同款 1..100ms）保证时间轴不跳。
- `dispose()`：`player.dispose()`（GPU 资源）；快速切角色**复用画布**不 `release`（LivLive `release.ts:15-34`，Safari 拿不回已释放上下文；Chromium 有上下文数上限）。
- context lost：`onContextLost` → 上报 `renderReady:false, contextLost:true` → 宿主挂回落画面（上一个 WebM 清单的 `idle` 片段或 pose-skin 静态图）→ `webglcontextrestored` 后重 `load`。

### 4.2 宿主接线（pet-stage `main.ts`）

- 分支：`manifest.renderer==='livliv'` → `new LivLiveRenderer({ host: meshHost, packageLoader, scheduleFrame })`；**同时**把 `'live2d'` 从「静默回落 webm」改为显式 `PetRendererError('NO_FACTORY')`（A1 §0.1 隐患，10B 顺手）。
- alpha 探针：LivLive 用 `preserveDrawingBuffer:true`（`puppet.ts:701`）→ `drawImage(canvas)` 可取像素；**必须在 E2E 实测**探针在 WebGL canvas 上的 alpha 读数（A1 §7 第 3 项前提），否则 `hit-zones` 与点击穿透失效。
- 切换次序（10D）：现路径 `:668` 先 `dispose` 旧渲染器再 `:679` 等新 idle 上屏 → 改为**新渲染器 `onRenderReady` 后再 dispose 旧渲染器**；过期请求仍按 `manifestLoadSeq` 直接 dispose。
- 水印：LivLive 自带画布角标（不可关）+ 鲸屿 `DEV_ONLY_NON_COMMERCIAL` 台账；pet-stage `setDevBadge` 当前 `display:none`（D5 豁免）——**公开/商用前须恢复**，本系列不改此豁免。

---

## 5. §9 十四项验收 × 断言方法 × 证据等级

| # | 验收项 | 断言方法（Electron E2E，`[E2E-HOST]`） | 真机（`[REAL-DEVICE]`） | 复用 / 前置 |
| --- | --- | --- | --- | --- |
| 1 | 实际模型加载 | `load()` resolve 后 `getReport().renderReady===true` 且 `firstFrameAtMs` 非空；坏包 / 版本不符 → 抛 `CLIP_LOAD_FAILED`，旧画面像素不变 | Mac/Win 各 1 次冷加载耗时 | `manifestLoadSeq`（`main.ts:619-687`） |
| 2 | 真实 WebGL 像素 | 2D canvas `drawImage(glCanvas)` → `getImageData`：alpha>0 占比 > 0.05；非透明像素 RGB 方差 > 阈值；与加载前空帧差异 > 0.01（镜像 LivLive `smoke.html:17-43`） | `desktopCapturer` 截图目检 | 全仓零 WebGL，**从零起**（A1 §2 小结） |
| 3 | 透明窗口 | 探针采样（`alpha-probe.ts:15-21`）在角色轮廓内 alpha>64、轮廓外 ≤64；`setIgnoreMouseEvents` 翻转正确 | 透明边缘目检（§19） | `preserveDrawingBuffer:true` 前提实测 |
| 4 | 自然呼吸 | idle 开启，t0 与 t0+2s 两帧 `changed()` > 阈值；关闭 idle（`idle:false`）两次 `renderPose` `changed()===0` | — | LivLive `idle.ts` |
| 5 | 自动眨眼 | 记录 30 s 内 `eyeLOpen` 过 0 的次数 ≥ 1；`blinkRate` 调高后次数增加 | — | LivLive `params.ts:34-50` |
| 6 | 视线驱动 | `pointermove` 到画布左/右 → `gazeX` 符号翻转且眼部 ROI 像素变化 | — | `follow.ts:66-88` |
| 7 | 表情 | `setExpression('smile')` 前后像素差 > 阈值；未知表情 id → `capabilities` 不含则忽略并上报 | — | `expressions[]`（模型自带） |
| 8 | 轻微身体动作 | `act('nod')` 期间帧间差 > 阈值，结束后回到静止帧 | — | `actions.ts:41-80` |
| 9 | 头发物理 | d03ft（22 链）甩头后链段衰减 ≤ 2 s 回稳；无 NaN | 目检 | `puppet.ts:1326-1363` |
| 10 | 点击命中 | `hit-zones.ts:13-23` 三分区：点击 head 区触发摸头反应；轮廓外点击穿透 | — | 前置 #3 |
| 11 | 拖拽及落地 | 既有 `drag-throw` + `squashAt` 落定 Q 弹作用于 `#stage` → canvas 同步缩放 | 手感 | `main.ts:1866-1875` |
| 12 | 暂停与恢复 | `pause()` 后 `onFrame` 不再触发；`resume()` 后首帧 `dt` ≤ 100ms | — | 10D |
| 13 | 快速角色切换 | 连续 10 次 `loadCharacterManifest`：最终画面为新角色（主色匹配）；被替换的 load 以 `AbortError` 静默；**旧画面在新 `renderReady` 前像素不变** | — | 11Z 链 + 10D 次序修正 |
| 14 | context 丢失 / 资源释放 | `WEBGL_lose_context.loseContext()` → `onContextLost` 恰 1 次、`renderReady:false`、回落画面出现；`dispose()` 后 `gl.isTexture/isBuffer` 旧句柄均为 false | `app.getGPUFeatureStatus()` | LivLive `release.ts` |

性能（§19）：rAF 间隔 P50/P95/P99、丢帧数、`process.memoryUsage` / `app.getAppMetrics()` GPU 内存；Mac mini M4 与 Win11 RX6600XT 各测单桌宠 / 双桌宠 / 桌宠+星露谷 / 桌宠+OBS。

---

## 6. §11 动作编排

- **通道**：`RealtimeMotionChannel` 八通道（§3.2）。`PerformanceDirector` 的六层 **保留为优先级**（`performance.ts:50-57`），在其下新增「同层多通道加权混合」：`requestLayer(layer, cmd)` 时按 `motionChannel` 登记，`weight × fade` 混合，`interruptibility` 决定能否被同层/低层替换；`vocal_lipsync` 豁免身体层阻挡（`performance.ts:618`）保持。
- **闲时不是花活**：LivLive idle 呼吸/眨眼在渲染器内自演，**不经过** `ambient-gate` / `ambientRuntimeState`（`autodrive-host.ts:791-818`），因此天然不计入 120 s 花活节流（11Y 暂定值不改）。
- **六场景处理点**：同时说话与动作 → 通道正交 + `vocal_lipsync` 豁免；快速取消 → `interruptibility:'immediate'` 的命令被替换时上报 `interrupted`（替代 sprite `playClip` 静默 `return` 的旧路，`spritesheet-renderer.ts:142`）；睡眠 → `interaction.asleep` 闸门 + `eyeLOpen/ROpen=0` 常闭；拖拽 → `drag-throw` 在 pet-stage 侧，渲染器只收 `applySquash`；人类接管 → `ControlLease` P0 → `safety_system` 层 + `interruptibility:'never'`；角色切换 → 世代号链 + 10D 次序。**「闭眼打盹 ≠ 游戏已存档」**：存档事实只认 `ActionReceipt`（10H）。

---

## 7. §12 VoiceRuntime 融合

- 映射：`LipSyncFrame{viseme, amplitude}` → `mouthOpen = amplitude`、`vowel`：`wide→+1 / round→−1 / closed,open,teeth→0`；取消 → closed 帧 → `mouthOpen=0`（`index.ts:1159-1165` 已有）。
- **不双播**：不使用 `createSpeech` / `SpeechPlayer`；音频仍由 VoiceRuntime + AudioLease 单端播放。
- **诚实边界（写进 10E 验收）**：(a) 当前说话口型时钟是 `setTimeout` 逐帧（`lip-sync.ts:201`），不是音频时钟——PoC 只保证「嘴随帧动」，**不承诺音画同步**；真实播放头只给点歌（`v2-kernel-host.ts:656-686`）；(b) 无真实 WAV 时按**说话者名字**合成假包络（`index.ts:1141-1146`，`synthesizeTextLipSyncFrames`）——testMode 必须显示 `lipSyncSource: 'wav' | 'text-synth'`，**不得把 text-synth 写成真实口型验收**；(c) 5 态 viseme 是 RMS+ZCR 启发式（`lip-sync.ts:46-53`），**不是音素**，文档与 UI 不得用「音素口型」措辞。
- 摄像头/面捕默认不启用（A1 §5.6 已核实无面捕）。

---

## 8. §13 OBS 与自主直播（10G）

- **通道**：复用 `webui-server.ts` 既有鉴权 `/ws`（随机 device token + `safeEqual`，`webui-server.ts:853-856,1001-1012`）广播 `PerformanceStateSnapshotSchema`（§3.2）；**不用** BroadcastChannel。
- **OBS 页**：`/obs`（`webui-server.ts:417-424`，当前纯文字卡）新增 `<canvas>` + 第二个 LivLive Player 实例以 `renderPose(snapshot.params, dt)` 离线重绘（`base.ts:527-550`：不跑 idle/driver/action）；`seq` 非单调或 `monotonicMs` 超 `staleAfterMs` → 回退待机；重连先拉 `/api/state` 快照再续订。
- **三类实例分离**：`instanceKind: desktop | obs | editor-preview`；OBS 与编辑预览**只读**（不接收 `RealtimePerformanceCommand`）。
- **NC 不放宽**：`LiveRuntimeV2.startSession()` 须读 `licenseScope`，`DEV_ONLY_NON_COMMERCIAL` 角色拒绝公开开播（当前只在导出层，[RT2D-F §4](./RT2D-F-license-format-matrix.md)）——随 10G 或 10L 落地。
- 后台降频 / OBS CEF WebGL2 / 透明渲染 → `[REAL-DEVICE]` 实测。

---

## 9. §14 游戏伴随表现（10H）

- `stardew-companion-reactions.ts:192-248`：加 `receipt.effect` 判定——`COMPLETED + no-effect` **不**庆祝；`TIMEOUT / ERROR / CANCELLED / UNCERTAIN` → 降级表情（担忧/思考）+ 不播成功动作；反应除气泡/语音外新增一条 `RealtimePerformanceCommand`（`expression` + `body_pose` 短动作）经 `pet:perform` IPC 下发。
- P0 接管：`ControlLease` 持有期间 `safety_system` 层独占，游戏反应命令 `interruptibility:'never'`。
- 实时角色**不抢**游戏窗口焦点：pet-stage 既有 `setIgnoreMouseEvents` + 不 `focus()`；10H 只加断言不改机制。
- 桌面/直播身体与游戏内身体共享 `CharacterCore`，不同 `EmbodimentBinding`（`character.ts:289-301`）。

---

## 10. §15 PSD2Live MCP 能力包（10I，**BLOCKED on 法务 D5/D6/D7**）

- 经既有 `WhaleMcpClient`（`packages/agent-harness/src/mcp-bridge.ts:46-50`）接 **外部独立** HeadlessMcp（`127.0.0.1:23871`，Bearer）；第一批五操作 `workspace_overview / workspace_inspect / workspace_list_operations / workspace_preview_edits / workspace_apply_edits`。
- **批准门在鲸屿**（psd2live 代码层不存在）：pack 内强制 `preview_edits` 先于 `apply_edits`（无 dry-run 结果则拒绝 apply）；`apply` 前发 `v2:psd2live-approval-requested`，director UI 用户批准后才调用；记录批准与 `state` token。
- 凭据：token 存 Electron `safeStorage`（既有凭据接口），HeadlessMcp 把 token 打到 stdout → 捕获后**不进日志**。
- 权限：`autodrive-host` 处于 `gaming | streaming` 时拒绝 `apply_edits`（只读三操作允许）。
- 禁止向公网暴露；输出真实资产 + 损失报告（`<base>.<target>.report.json`）登记为 `QA Report` 逻辑类别。

---

## 11. §16 动画烘焙流水线（10J）

- 输入：已批准角色（`meshModel`）+ 确定性时间轴（`RealtimePerformanceCommand[]` 或 `manifest.meshModel.motions[]`）+ 固定初始参数 + 帧率 / 画布 / 脚底基准（LivLive `anchors.body.ground_y`）/ 预算。
- 过程：隐藏 `BrowserWindow` 内 LivLive `renderPose(pose, dt=1/fps, size)` **固定步长逐帧** → `canvas.toBlob('image/png')` 序列 → IPC 主进程 → FFmpeg `libvpx-vp9 + yuva420p`（复用 `video-pipeline.ts:306-328`）→ QA 复用 `WebmClipInspection` + alpha 实测（`video-pipeline.ts:114` `ALPHA_MODE`）。
- 输出：PNG 序列 / Sprite-WebP / VP9 Alpha WebM / 母版 / 预览图 / `BakedAnimationManifest`（`media.ts` 新契约，含 `sourceModelSha256`、`timelineHash`、`qa`）。
- `MediaRecorder` 仅作轻量备选，产物必须过同一 alpha 实测；**不强制**全部角色用预制视频。

---

## 12. §18 能力中心与资产治理（10L）

| 逻辑类别 | 现有契约位 | 状态 | 动作 |
| --- | --- | --- | --- |
| MCP Server | `EcosystemComponentType 'mcp-server'` | 有 | 复用 |
| Skill | `'skill'` + `SkillRegistry`（ECO-05/14） | 有 | 复用 |
| **Renderer** | **无**（`ecosystem.ts:125` 无 `renderer`） | 缺 | 加 `'renderer'`；登记 `native:whale:livliv-renderer`（Apache-2.0 + NOTICE） |
| Provider | `'provider'` | 有 | 复用 |
| Character Pack | `'asset-pack'` | 有 | 复用 |
| **Rig Source Project** | **无** | 缺 | 新增类别（外部 `.yxavatar` / `.psd2live` 只登记指针 + 权利来源） |
| **Runtime Model** | `Asset2dStudioPackage.kind` 可扩 | 部分 | 加 `'livliv-model' | 'p2lrt'` + `licenseScope` 映射 |
| **Motion Library** | `manifest.meshModel.motions[]` | 缺 | 10B 新增 |
| **Image Layer** | `layered-2d-pack` + `Live2dLayerRoleSchema` | 有 | 扩 `psdImport?` 元信息 |
| **Baked Animation** | `PetAvatarClip`（webm/sprite） | 部分 | 加 `BakedAnimationManifest`（10J） |
| **QA Report** | `WebmClipInspection` / `PixelSpriteQaReport` | 部分 | 加导出损失报告解析（10I 子项） |

- Gate 2 增强：`THIRD_PARTY_NOTICES` ↔ 实际依赖一一对应（当前只校验存在）。

---

## 13. 原子工单拆分（编号 `V2-P3-10*`，均 `PENDING`，**不抢 `V2-P4-01` 的唯一 NEXT**）

| 编号 | 名称 | 业务文件（≤8） | 依赖 | 验收 / 状态上限 |
| --- | --- | --- | --- | --- |
| **10A** | 源码差距审计 + 许可审查 + PoC 设计（本单） | 0（文档） | — | `[DOC-ONLY]`；**`IMPLEMENTED_UNVERIFIED`**（未验 = owner 未审阅 ADR-007 与 D1–D11） |
| **10B** | 实时表演契约（契约先行） | `shared-protocol/src/realtime-performance.ts`（新）、`index.ts`（PetRendererType/Manifest）、`voice.ts`（PerformanceStateSnapshot）、`registry.ts`、`realtime-performance.spec.ts`、生成物 | 10A + D10 | `pnpm typecheck` + 单测 + 跨语言导出；上限 `IMPLEMENTED_UNVERIFIED`（无消费方前不得 DONE） |
| **10C** | LivLiveRenderer PoC | `pet-renderer/src/livliv-renderer.ts`（新）、`types.ts`（MeshRendererHost/ParametricRenderer）、`index.ts`、`pet-renderer/package.json`（锁 `0.6.1`）、`pet-stage/main.ts`（分支 + canvas 宿主）、`e2e/livliv-renderer.e2e.spec.ts`、`docs/THIRD_PARTY_NOTICES.md` | 10B + D2 | §5 #1–#9 `[E2E-HOST]` 真实像素；上限 `IMPLEMENTED_UNVERIFIED` |
| **10D** | 生命周期硬化 | `pet-stage/main.ts`（切换次序 :668→:679）、`livliv-renderer.ts`、spec、e2e 扩展 | 10C | §5 #10–#14；真机透明边缘/双桌宠 `[REAL-DEVICE]` |
| **10E** | VoiceRuntime → 口型驱动 | `pet-renderer/src/livliv-lipsync-driver.ts`（新）、`livliv-renderer.ts`、`pet-stage/main.ts`、`voice-runtime/src/performance.ts`、spec | 10C | 嘴型像素随 `amplitude` 变化；取消归零；`lipSyncSource` 可见；真实 TTS `[REAL-DEVICE]` |
| **10F** | 动作编排八通道 | `voice-runtime/src/performance.ts`、`pet-renderer/src/action-runtime.ts`、`ambient-gate.ts`、`livliv-renderer.ts`、spec | 10B, 10C | 六场景单测；闲时不计花活 |
| **10G** | OBS 实时角色投影 | `live.ts`（快照契约已在 10B）、`live-stream-hub/src/live-runtime.ts`、`webui-server.ts`（/ws 广播 + /obs canvas）、`renderer/obs/*`（新页脚本）、spec | 10B, 10C | 无 token 401；旧 generation 丢弃；超时回退；重连恢复；OBS CEF `[REAL-DEVICE]` |
| **10H** | 游戏伴随表现 | `stardew-companion-reactions.ts`、`autodrive-host.ts`、`emotion-map.ts`、`pet-stage/main.ts`（pet:perform）、spec | 10B, 10C | `COMPLETED+no-effect` 不庆祝；失败降级；P0 独占 |
| **10I** | PSD2Live MCP 能力包 | `agent-harness/src/psd2live-mcp-pack.ts`（新）、`mcp-bridge.ts`、凭据封装、`autodrive-host.ts`（权限）、director UI 批准态、spec ×2 | 10B + **D5/D6/D7** | **BLOCKED** 直至法务回执；dry-run 强制、批准记录、token 不进日志 |
| **10J** | 动画烘焙流水线 | `main/bake-pipeline.ts`（新）、`media.ts`（BakedAnimationManifest）、`video-pipeline.ts`（复用）、`livliv-renderer.ts`（renderPose 导出）、隐藏窗口页、spec | 10C + D8 | PNG 序列→VP9 alpha→QA 全链 `[E2E-HOST]`；帧率/画布/脚底基准可配 |
| **10K** | 三张 Skill + 导入三件套本地化 | `apps/desktop-host/resources/skills/<skill>/SKILL.md` × 3（现有技能目录，13 个技能在此）、`main/psd-import.ts`（RuiC-01）、`main/variant-import.ts`（RuiC-03）、`character-studio-v2.ts`、spec ×2 | 10A + D9 | PSD 夹具往返；ECC 失败显式报错；蒙版外差异**回填前**测量；每个外部上传步骤有授权门 |
| **10L** | 资产治理与许可门禁 | `ecosystem.ts`（+renderer）、`media.ts`（类别/许可映射）、`asset-registry-v2.ts`、`ecosystem-catalog/src/native-registry.ts`、`packs.ts`、`live-runtime.ts`（startSession 读 licenseScope）、Gate 2 脚本 | 10B + D1 | `verify:gate` Gate 2；NC 开播拒绝单测 |
| **10M** | 小星生产路线比较 | — | **§17 解冻** | **BLOCKED**（owner 明确恢复后执行） |

**Owner 决策项（非工单）**：D1–D11 见 [RT2D-F §6](./RT2D-F-license-format-matrix.md)；ADR-007 拍板。

---

## 14. 本设计明确不做的事

不做自研 `.livliv` 导出器（等于重做闭源端）；不把 LivLive 接成 param-only StageAdapter；不改 `PerformanceChannel` 语义；不改 120 s 花活阈值；不改 `setDevBadge` D5 豁免；不改 AGENTS.md（见 §15 建议）；不在 10C 采购或生成任何素材；不在法务回执前启动 10I；不解冻小星生产。

---

## 15. 对 AGENTS.md 的修订建议（治理文件，本单不改，交 owner 决定）

| 条目 | 现文 | 事实（`fa38009`） | 建议 |
| --- | --- | --- | --- |
| §1.1 | 「透明桌宠窗口统一使用 VP9-Alpha `.webm` 双 `<video>` 交叉淡入渲染，预留 `Live2DRenderer` 扩展接口」 | 3 个已合入渲染器（WebM / Sprite Canvas 2D / pose-skin `<img>`）按 `manifest.renderer` 分发（`main.ts:644-660`）；扩展口是通用接口 `PetAvatarRenderer`（`types.ts:59-83`）；**无 `Live2DRenderer`** | 改为「以 `PetAvatarRenderer` 为统一渲染接口，WebM / Sprite / pose-skin / pose-live / livliv 多后端可插拔」 |
| §1.4 | OBS 透明图层源端口 `18765` | 全仓零命中 `18765`；OBS 挂件由 `webui-server.ts` `/obs` 路由提供，端口 `18_780`（`:144`），且当前是**纯文字状态卡**（无角色像素） | 改端口与归属；注明「角色像素投影待 V2-P3-10G」 |
| §4 速查表 | 无「实时二维角色」主题行 | 本专项四仓 + 在途 pose-live | 新增一行指向 `docs/REFERENCE-{livliv-player,ruic-2d,live2d-halfbody-skill,psd2live}.md` |

---

## 16. 待 Owner 拍板项

1. **ADR-007**（[PROPOSED](../adr/ADR-007-realtime-2d-mesh-backend-route.md)）：LivLiv SDK 优先 PoC、p2lrt 第二候选（进程外）、Cubism 保留 `08C`、pose-live 定位回落、VRM 1.0 优先不变。
2. **RT2D-F §6 D1–D11**：商业化主体、测试模型边界、小星生产路线（冻结）、Cubism EULA、psd2live 进程外路线与输出物、4 个无声明模块、FFmpeg、Halfbody 外部服务、AGENTS.md 修订。
3. **测试模型采购口径**：接受「白名单样本仅本地、不进仓库、不随包」（D2）或申请书面许可。

拍板前，10B 起全部工单保持 `PENDING`；本 worktree 文档可先目视验收。

---

## 17. 委托覆盖对账（六个并行子任务 · 2026-11-30）

> 口径：6 个子任务全部返回**可用**结果（0 失败 / 0 停止 / 0 空回执），产出六份档案（A1 / A2 / B / C / D / E）。本节逐个列出**子任务自己声明的未覆盖范围**与**任务书范围内没有任何子任务覆盖的部分**；RT2D-F 与本文的综合结论**不得**把这些写成已覆盖。

| 子任务 | 承担范围 | 结果 | 子任务自述的未覆盖 / UNVERIFIED | 去向 |
| --- | --- | --- | --- | --- |
| **A1** 鲸屿差距审计（渲染 / 动作 / 语音 / 契约） | 任务书 §8 前半 + §10/§11/§12 现状面 | 可用（485 行，§0–§10 齐全） | ① `tools/mock-harness` 的 `headless-stage-inspector` 实际断言了什么**未读**；② 拖拽进行中氛围链是否被 `ambient-gate` 挡住——接口看「不挡」，**未实测**；③ 「睡眠 ≠ 已存档」的游戏侧保障（需读 GameBridge / autodrive-host 存档回执）不在本刀；④ 11X/11Y/11Z/11AF 的测试通过数与 E2E 结论均**引用** CURRENT.md，**未复跑**；⑤ `docs/REFERENCE-*.md` 既有档案未对照 | ①③ → 10C/10H 开工前置阅读；② → 10F 单测；④ → 各工单开工时复跑；⑤ → 见下第 1 条 |
| **A2** 鲸屿差距审计（直播 / 游戏 / 资产 / 生态） | §8 后半 + §13/§14/§15/§16/§18 现状面 | 可用（251 行，§0–§10 齐全） | 隐藏页面 / 后台降频 / OBS CEF / WebGL2 / 透明渲染实测**未验**（ROADMAP:291 只验过 browser_source 像素变化与 CEF profile 全黑）；其余为一手静态阅读 | → §19 真机验收（10D / 10G） |
| **B** LivLiv Player | §4 必读清单（src 28 文件 + FORMAT / FORMAT-v3 / API / schema / test / example / characters / NOTICE / package.json） | 可用（276 行，§1–§11） | ① livliv.ai/terms 条款**未抓取**；② 上游测试（headless Chromium + SwiftShader）鲸屿**未复跑**；③ example/ **未执行** | ① → D3；②③ → 10C 实测 |
| **C** RuiC-2D | §5 必读清单 + 格式矩阵 + 红线证据 + 测试真相 | 可用（364 行，§1–§12） | ① 运行时像素与生图链路 UNVERIFIED（按纪律未运行）；② 上游 `.mavatar` 双向兼容**无测试**，UNVERIFIED；③ `npm test` 6 用例**未运行** | ① → 不采信为「链路可用」；② → 不依赖该兼容；③ → 10K 移植时以鲸屿自测替代 |
| **D** Halfbody Skill | §6 必读清单（SKILL.md 243 行 / references 四份 / 40 份提示词 / rigkit 全模块 / vendor 逐项） | 可用（347 行，§1–§14） | HF Space 页 / 魔搭端点 / OpenAI 条款 / 两个 See-through 权重仓库**未访问**，许可 UNVERIFIED；作者 4 个演示 gif 的效果**未复现** | → D9（10K 前逐项核查） |
| **E** PSD2Live | §7 必读清单 + Gradle 依赖图 + 348 文件 grep | 可用（331 行，§1–§12） | ① 示例素材 CC0 的实际文件在独立仓库，**未下载核实**（L8）；② `.moc3/.cmo3` 输出物条款仓库内无原文；③ **未找到**自动化「PSD → p2lrt → GPU 像素」测试（WebGL 像素比对为人工开发工具 `WebPlayerCheckTool.kt`） | ① → 10C/10I 前核实；② → D4；③ → 不采信为运行时像素证据 |

**任务书范围内、本轮没有任何子任务覆盖的部分（如实）**：

1. **§2「结合此前研究的 dsh-pet、CrossPet、aboutme-pets 与 ADR-005，不重新发明已经存在的成熟能力」的系统性对照未做。** 六个子任务均未逐一回读 `docs/REFERENCE-dsh-pet.md` / `REFERENCE-crosspet.md` / `REFERENCE-aboutme-pets.md` 的「采用什么」清单并与本专项交叉去重；本轮唯一的交叉点是 LivLiv Kujira 与 dsh-pet 大肥鱼同源（[REFERENCE-livliv-player §2](../../REFERENCE-livliv-player.md)）以及 A1 §3 的 pose-live 评估。**风险**：10K 的三张 Skill 与 RuiC 导入三件套，可能与 CrossPet 导入链 / aboutme-pets 精灵链 / 11T–11Q 素材生产链的既有能力重叠。**去向**：10K 开工前先补一张「既有档案采用清单 × 10K 步骤」去重表（docs-only，约 1 小时阅读）。
2. **§17 小星生产路线**：按 §20 冻结，未评估（10M BLOCKED）。
3. **§19 真机验收**：本单为文档类，全部 `[REAL-DEVICE]` 项未做（Mac mini M4 / Win11 均未测）。
4. **`AGENTS.md §3.2 headless-stage-inspector` 的真实断言面**：未读（A1 ①）；它决定 10C 能否复用其截图 / 穿透校验，10C 开工第一步补读。
5. **四个参考仓的运行时行为**：一律**未运行**（纪律），所有「能跑」结论均为代码级推断；其在鲸屿 Electron 透明窗内的真实表现只能在 10C / 10I 实测。

**主控本人核验范围（与子任务区分）**：四仓根 LICENSE / NOTICE / `package.json`，psd2live `runtime/LICENSE`、`targets/runtime/LICENSE`、`targets/web/LICENSE`、`format-model/LICENSE`、`README §许可`，LivLiv 与 RuiC `characters/LICENSE.md`，RuiC `public/vendor/LICENSE-mesh-avatar.txt`，psd2live `THIRD_PARTY_NOTICES.md` 前 60 行，均为本会话一手阅读；本文 §13 工单表所列 15 个鲸屿既有文件路径已逐一 `test -f` 核实存在（含 `packages/ecosystem-catalog/src/native-registry.ts`、`packs.ts`）；其余行号**转引**各档案，未做第三方交叉复核。
