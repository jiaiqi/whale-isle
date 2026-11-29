# ADR-007：实时二维网格渲染后端路线 —— LivLiv SDK 优先 PoC、p2lrt 第二候选、与 VRM 1.0 优先并存

- **状态**：**Accepted**（2026-11-30 owner 拍板采纳，D10 关闭；当日 `V2-P3-10B` 契约落地。备注：会话内推蔓项超时自动采录，owner 可翻案——契约与枚举均为增量，翻案退路径见 §回退）
- **关联**：`REQ-EMB-02`、`REQ-EMB-03`、`REQ-EMB-04`、`REQ-EMB-05`（新）、`REQ-EMB-06`（新）、`REQ-PERF-02`、`REQ-STAGE-08`（新）、`REQ-LIVE-06`（新）、`V2-P3-07C`、`V2-P3-08C`、`V2-P3-10A…10M`、ADR-005 §2.4/§2.5、ADR-002 D-103
- **上游依据**：owner 2026-11-29 任务书《Whale Isle — 实时二维角色、自动建模与直播表现体系专项研究及融合》（§4 LivLiv「首选作为新增实时二维渲染后端的 PoC」「不要 fork 全部核心源码」「优先使用固定版本 SDK」；§7 psd2live「编辑器及 GPL 模块作为外部独立工具使用」「MIT runtime 独立评估」「不将进程隔离视为自动解决所有许可问题」；§17 小星生产冻结；§20「保留 ADR-005 的 VRM 1.0 优先舞台路线」）
- **配套材料**：[RT2D-A1](../evidence/RT2D-A1-whale-gap-audit-render-motion-voice.md)、[RT2D-A2](../evidence/RT2D-A2-whale-gap-audit-live-game-assets-eco.md)、[RT2D-F 许可证与格式矩阵](../evidence/RT2D-F-license-format-matrix.md)、[RT2D-G PoC 设计与工单](../evidence/RT2D-G-poc-design-and-tickets.md)、[REFERENCE-livliv-player](../../REFERENCE-livliv-player.md)、[REFERENCE-psd2live](../../REFERENCE-psd2live.md)

---

## 1. 背景（为什么需要这条 ADR）

ADR-005 把 **VRM 1.0 优先**定为舞台形象路线，并把 Live2D（Cubism）定为「不取消、不阻塞、排在 VRM 之后」。owner 2026-11-29 任务书在此基础上提出一个**专项**：研究四个实时二维 / 自动建模项目并把有价值的能力融合进鲸屿，明确「LivLiv 首选作为新增实时二维渲染后端的 PoC」，同时「保留 ADR-005 的 VRM 1.0 优先舞台路线」。

`V2-P3-10A` 审计（基线 `fa38009`）确立以下事实，构成本 ADR 的决策依据：

1. **鲸屿目前零 WebGL、零网格、零逐帧参数渲染**；三条像素路径（WebM `<video>` / Sprite Canvas 2D / pose-skin `<img>`）全是「换预制成品」；四个 `StageAdapter` 是参数壳（`stage-runtime.ts:487` `realDeviceRenderVerified:false` 硬编码）。ADR-005 §2.4「阶段一要补的是真实渲染器」对 2D 与 3D 同样成立。
2. **LivLiv Player 是可被 Electron 渲染进程消费的库**：代码 Apache-2.0、核心零运行时依赖、ESM-only 带 d.ts、three/mediapipe 仅可选子入口（`REFERENCE-livliv-player` §4.3，高置信）；上游测试在无头 SwiftShader **真实读像素**（非截图）。**但 `.livliv` 唯一生产者是闭源 SaaS livliv.ai**，仓库无任何拆层/绑定/导出工具。
3. **psd2live 的许可切分到 Gradle 模块级成立**（14 个 MIT 模块 0 处 import `org.umamo`），但有 4 个无许可声明模块，且 `.p2lrt` 生产链在 GPL 侧——MIT 运行时只能走「外部 GPL 应用产 `.p2lrt` + 鲸屿 MIT 运行时播放」的进程外路线，**进程隔离不自动解决许可问题**。
4. **在途 `08b2a31`（V2-P2-12A pose-live）是刚性切片 + CSS 变换**，无口型/表情/视线/身体动作；与 LivLiv 网格后端在「生图-only 桌宠」目标上重叠。
5. `PetRendererTypeSchema` 已声明 `'live2d'` 但**无实现且静默回落 webm**（`main.ts:659-660`）；`v2-kernel-host.ts:785-815` 注册的 live2d/vrm 绑定指向不存在的 `assets/stage/`。

## 2. 决策（提案）

### 2.1 路线

| 项 | 决定 |
| --- | --- |
| **首选 PoC 后端** | `@livliv-dev/player@0.6.1` **精确锁版 SDK 依赖**，新建 `LivLiveRenderer` 接入 **pet-stage 管线**（不接 `StageRuntime` 参数壳）。**不 fork 核心源码**，不 import `/vrm` `/tracking` `/runtime` 子入口。 |
| **契约先行** | 先在 `shared-protocol` 落 `RealtimePerformance*` 契约（`generation / motionChannel / parameterRange / gaze / fadeIn-fadeOut` + `capabilities` 枚举 + 八通道 `motionChannel` 枚举），`PetRendererTypeSchema += 'livliv'`，`PetAvatarManifest.meshModel`；LLM 只出高层语义，参数插值 / 冲突消解 / 物理更新在运行时确定性完成。 |
| **第二候选** | psd2live **MIT 运行时**（Rust `p2l-runtime` + `p2l.js` WebGL1）以**进程外**路线评估：外部 GPL 应用产 `.p2lrt`，鲸屿只消费 `.p2lrt`。**BLOCKED 直至 [RT2D-F §6] D5/D6/D7 法务回执**。不 vendor 任何 GPL 模块与 4 个无声明模块。 |
| **Cubism 路线** | `V2-P3-08C`（Live2D 精细化 2D）**保留、不并入本系列**——不同渲染后端，验收口径独立（ADR-005 §2.5 口径同样适用）。`.moc3` 播放若启动须读 Live2D EULA。`PetRendererTypeSchema.'live2d'` 在 10B 改为显式拒绝（不再静默回落 webm）。 |
| **pose-live 定位** | 在途 `08b2a31` 定位为「LivLiv 不可用时的零依赖回落 + 标定数据容器」（`layers/blinkZones` 字段形状自述为 rig 数据上游容器），**不并列长期路线**；是否合入由 12A 自身验收决定，本 ADR 不改其状态。 |
| **自动建模这一半** | 不从 LivLiv 取（闭源）。把 RuiC-2D「导入三件套」（PSD 读取 / 三点锚点 rig / 配准 + 蒙版守恒导入）与 Halfbody Skill「方法」（身份锚点 / 一次只改一处 / 差分与蒙版 / 补绘 / See-through / 分层 / 自动绑定 / 图集 / 翻折检测 / 露底检查 / VTS 非破坏安装）拆进既有能力中心（`MediaGenerationGateway` / `layered-2d-pack` / 技能目录），MIT 移植保留版权头；**不复制** RuiC 的 `codex exec --approve-for-me` 与无 token 端点；外部上传步骤必须有用户授权门；**不宣称半身 Skill 支持全身**。 |
| **VRM 1.0 优先** | **不变**。`V2-P3-07C/07D` 继续按 ADR-005 推进；本 ADR 只是把「第一个真实逐帧渲染器」的 PoC 机会给到 2D（因为 LivLiv 有可直接消费的 SDK 与开放格式，而 VRM 运行时仍待 `07C` 自研 three + three-vrm）。**阶段顺序的解读**：ADR-005「Live2D 排在 VRM 之后」指 **Cubism** 路线；非 Cubism 的实时二维网格 PoC 作为**并行研究轨道**提前，不改变 VRM 优先的产品地位。 |

### 2.2 许可红线（随本 ADR 固化）

- LivLiv 样本角色（20 位精选 v1.1 / Kujira NC-SA / **Pen 无授权**）与 RuiC 全部素材：**仅本地 `DEV_ONLY_NON_COMMERCIAL` 测试，不进仓库、不随包、不做生图输入、不上公开直播**；Pen 一律不用（[RT2D-F §3](../evidence/RT2D-F-license-format-matrix.md)）。
- `@livliv-dev/player` 随包分发须附 LICENSE + **NOTICE 原文**并登记 `docs/THIRD_PARTY_NOTICES.md`；LivLive 画布角标不可关（许可要求），鲸屿 dev badge 不能替代。
- psd2live：**禁止 vendor** GPL 模块与 4 个无许可声明模块；FFmpeg（GPL）若随 Windows 包分发须单独审查；MCP 接入的批准门在鲸屿侧实现。
- Halfbody：Cubism Core 不随仓分发、鲸屿不嵌入；外部服务（HF Space / 魔搭 / OpenAI / See-through 权重）许可 UNVERIFIED，接入前逐项核查。

### 2.3 诚实状态口径

- 10B 起全部工单最高 `IMPLEMENTED_UNVERIFIED`；真实像素以 Electron E2E 断言为 `[E2E-HOST]`，Mac mini M4 / Win11 RX6600XT 实测为 `[REAL-DEVICE]`；第三方作者自述（LivLiv smoke / psd2live STATUS / Halfbody gif）**不等于**鲸屿验收。
- 「自动拆层 / 补绘 / 绑定」在 10K 落地前**不得**宣称已具备；「小星生产路线」在 §17 解冻前**不得**宣称已选。

## 3. 后果

- **正向**：鲸屿获得第一个真实逐帧参数驱动渲染器，直接解决 Owner 重点 ③（实时呼吸/眨眼/表情/口型/视线/物理）与 ⑩（降低批量视频依赖）；为 OBS 投影（10G）、游戏伴随（10H）、烘焙（10J）提供真实像素源；契约补齐 §10 十九字段中的五个空洞，顺带激活 `PetActionScript.interruptible` 等既有死字段。
- **代价**：新增一个 Apache-2.0 依赖与 ~110 KB 体积（API.md 自述，两处文档自相矛盾，以 `npm pack` 为准）；pet-stage 多一条 `manifest.renderer` 分支；主进程需新建世代号（10G）；测试模型只能本地使用。
- **风险**：Electron 透明窗口下 WebGL2 + `premultipliedAlpha` 边缘未验；LivLive `preserveDrawingBuffer:true` 的性能代价未量化；CPU 顶点变形随顶点数线性增长；OBS CEF 的 WebGL2 可用性未验。全部列入 §9/§19 实测项。
- **不做**：自研 `.livliv` 导出器；param-only StageAdapter；修改 `PerformanceChannel` 语义；修改 120 s 花活阈值；修改 AGENTS.md（仅提修订建议，见 RT2D-G §15）。

## 4. 与 ADR-005 的关系

- **不修改** ADR-005 §1 owner 原文与 §3 约束表中的任何一条；四条口径（SVC 优先 / VRM 优先 / Live2D 不取消不阻塞 / 重型模型不进主包）**全部维持**。
- 本 ADR 是对 ADR-005 §2.5「Live2D 的定位」的**补充说明**：Cubism 路线仍排 VRM 之后；非 Cubism 的实时二维网格 PoC 作为并行研究轨道提前，不改变 VRM 优先的产品地位。若 owner 认为此解读构成口径变更，则按 ADR-005 §4「新开 ADR 修订」处理——本文件即该修订的提案。

## 5. 待 owner 拍板（勾选即生效）

- [ ] 采纳 §2.1 路线（LivLiv SDK 优先 PoC / p2lrt 第二候选 / Cubism 保留 08C / pose-live 定位回落 / VRM 优先不变）
- [ ] 测试模型边界：白名单样本仅本地、不进仓库、不随包（或改为申请书面许可）
- [ ] 商业化主体身份（个人 / 公司组织）
- [ ] psd2live 进程外路线与输出物条款交法务（D5/D6/D7）
- [ ] AGENTS.md §1.1 / §1.4 修订（RT2D-G §15）
- [ ] 小星生产路线：**维持冻结**（§17），直至 owner 明确恢复

> 拍板记录：__________（日期 / 签名）—— 拍板后本文件状态改为 `Accepted`，并在 §6 记录日期与变更点。
