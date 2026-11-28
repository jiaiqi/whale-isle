# REFERENCE — dsh-pet 复评档案

> 仓库：https://github.com/PC2005-cloud/dsh-pet ｜ 许可证：**代码 MIT**（LICENSE 原文核实）｜ 主语言：TypeScript ｜ Stars：6292 ｜ 最近推送：2026-11-15
> 分析方式：README 全文 + 顶层结构 + LICENSE 原文；未逐行审计源码。分析日期：2026-11-15

## 1. 结论摘要

可直接移植的桌宠**渲染 / 物理 / 资产链底座**（MIT，且是同生态最高成熟度：npm 发包、独立模式绿色包、多端实测）。但注意两级红线：① 代码 MIT 可移植需保留版权头；② **"大肥鱼（DeepSeek 鲸鱼娘）"形象本身为 CC BY-NC-SA 4.0**（原型溟月 @上善无形，DeepSeek 女仆版设计 @ZipZipPipe，B站声明原文：不可以以任何形式商业化），内置动画素材连带受限——`DEV_ONLY_NON_COMMERCIAL` 标记是硬约束。

## 2. 采用什么

- **渲染形态**：三种运行形态（DSH web overlay / Electron 透明置顶窗 / 完全独立模式）——与我们 `desktop-host` 的 pet-stage + obs-layer 双形态同构；100+ 段 VP9-Alpha webm 动画按权重**首尾相接无缝衔接**（印证双 video 交叉淡入方案）。
- **物理交互**：点击 Q 弹、拖拽甩抛、双击弹弓、宠物互撞，同一套物理与挤压手感参数可调；**多显示器异构 DPI**（各屏工作区为界、任务栏条带、屏间空洞判定、可锁定当前屏）。
- **安静模式**：睡觉时随机动作 / 碎碎念 / 余额 / 待办全部不打扰 + 周期梦话——`sleep_mute` 状态的直接出处。
- **余额分档动画**：按余额已用百分比分档（满溢→告急→分文不剩）播动画弹气泡——"赛博饭碗"饥饿态动画的分档参照。
- **对外接口设计**：`openapi.yaml`（OpenAPI 3.1 完整契约）+ HTTP（只监听本机）与页内 Cordis 双通道、动作类只回 `{ok}`、数据统一从 `GET /state` 读——与我们"契约先行 + JSON-RPC 回执"的思路一致。
- **工程分层**：`host / client / shared（纯逻辑）/ standalone` 四层，物理与菜单归 shared 便于单测。
- **资产三件套**：`prompts/`（绿幕提示词配方）→ 绿幕视频 → 透明动画管线（`MAKE-YOUR-OWN-PET.md`）→ 插件；CI 含 Safari/HEVC `.mov` 转码流水线——T-M2-04 素材管线的直接蓝本（macOS Safari 不认 webm alpha 会黑底，需 `.mov` 分支）。

## 3. 不采用什么（为什么）

- DSH 插件宿主形态：我们是独立 Electron 宿主，仅吸收机制。
- 手机触屏 / 重力传感器 / 摇一摇玩法：非本项目目标平台能力。
- 天气定位、待办清单等周边功能：超出范围，不引入。
- **内置"蓝色大肥鱼" `.webm` 素材商用**：CC BY-NC-SA 4.0。

## 4. 验证路径、预算边界与回退方案

- ✅ **已核实（2026-11-15，FEATURES.md「🔊 语音」节原文）**：① **"哪一端出声：一次只在一端响——按这只宠物的显示位置推导，两端都开时优先桌面端"**（单端互斥锁语义）；② **"气泡会等语音：合成慢的时候气泡挂着等，出声并播完再收，不会出现'字没了才响'"**（播放完成回执驱动 UI 生命周期）；③ **"合成失败或超时，气泡上留一个静音喇叭，不打断对话"**（失败/超时兜底路径）。TTL 超时与排队为本仓在上述机制上的工程化（`AudioLeaseManager`：TTL 强制释放 + 优先级队列 + P0 抢占）。
- 验证路径：T-M1-01 组件单测（状态切换零黑帧）+ T-M1-02 Playwright 验证 alpha 穿透阈值。
- 回退：若其语音锁实现复杂或与 Electron 不适配，以 `AudioPlaybackLeaseSchema` / `AudioPlaybackReceiptSchema` 契约自研（dsh-pet 仅作机制参考）。

## 5. 复评记录

| 日期 | 工单 | 结论变化 | 原因 |
| --- | --- | --- | --- |
| 2026-11-15 | 预置 | 初版档案建立；许可证由"MIT（素材待核实）"细化为"代码 MIT + 大肥鱼形象/素材 CC BY-NC-SA 4.0" | GitHub API + LICENSE 原文核实 |
| 2026-11-24 | 融合分析（recon/07） | 复核：11-15 后仅 1 提交（fb38ce6 记忆素材修复），§2/§3/§4 结论全部维持；补充 **DIY 素材链（prompts/ 3 配方 + chroma_step02 HSV 自动抠像 + 睡觉三段帧连续规则）为 MIT 直移蓝本**，与 Transparent-Video-Maker（MIT）共同构成 T-F 自制素材管线 | 本地克隆 HEAD fb38ce6 + FEATURES/MAKE-YOUR-OWN-PET 全文 |
| 2026-11-28 | `V2-P2-11`（小星动画工厂差距审计） | **代码级复核升级为逐文件深读**：在 commit `556547af`（2026-11-28 12:23:20 +0800，「docs(settings): 补余额与碎碎念的自动请求说明」）建独立 worktree 逐文件读完需求书列出的 22 个目标文件 + animation/motion/shared 全目录 + scripts/ 全 11 个。**§2/§3/§4 结论全部维持**，补充五条：(1) **许可边界细化**——MIT 覆盖 `src/**`/`runtime/**`/`scripts/**`/`prompts/**`（文字）/`tools/**`；CC BY-NC-SA 4.0 覆盖 `assets/webm`(114)/`assets/preview`(109 GIF)/`assets/memes`(27)/`assets/pic`(9)/`assets/main-character.png`/`assets/fonts`；全仓**仅 2 个 LICENSE、无 NOTICE**，且 `assets/` 无独立声明（许可只写在 README）；**提示词文件虽在 MIT 仓库内，但其正文描述的是 NC 角色，鲸屿必须换角色后重写，不得复用大肥鱼外观/站姿/睡姿文字**；(2) **镜像机制升级为契约级闸门**——dsh-pet 用 `noMirror` 布尔标在分类层（`shared/pickers.ts:65`），本仓改为在 `PetAvatarClip.mirrorAllowed` + `PetActionScript.mirrorAllowed` 落契约（因小星异色瞳 + 不对称服装，运行时 `applyPatrolFlip` 会直接违反身份锁禁改项）；(3) **归一化数字来源确认**——`2160×1215` 是母版画布、`900` 是 `TARGET_HEIGHT`、`1115` = `CANVAS_H-100`（**底部必须留 100px 余量**）、`640×360` 是播放变体、`24FPS` 两处都有；(4) **自动抠像路线判断修正**——dsh-pet 实际**全部走人工 PR 路线**（`MAKE-YOUR-OWN-PET.md`「本项目全部采用路线 B」），因 chromakey 对蓝/白彩色道具会误抠；鲸屿照此选人工为主、自动兜底；(5) **Windows 硬编码确认**——`watermark_step01.py:26`/`make_mask_black.py:16` 硬编码 `D:\Source\…` 与 `ffmpeg.exe`，移植必须改为 `shutil.which('ffmpeg')` | 独立 worktree `/tmp/dsh-pet-study` @ 556547af 逐文件深读（22 个指定文件 + animation/motion/shared/scripts 全目录）+ `ffprobe` 只读探测 3 个 webm（vp9, 640×360, 24/1 fps, TAG:ALPHA_MODE=1） |
| 2026-11-28 | `V2-P2-11C`（动作运行时三件套） | **口径校准 + 三件套落地**：回读 `shared/pickers.ts`（去重三层：① 排除当前正播名 ② 池空退回原池 ③ 工作状态轮换也排除当前）、`animation/cues.ts`（`decideEndedCue` 纯决策：只回答「这段播完该走哪条分支」，7 种 cue）与 `animation/animation.ts`（真实 ended 事件三条次序纪律：只认前台元素 / 回执先于任何 return / 先清再上报）。**★ 结论变化（纠正上轮复评的说法）**：上轮把「per-action 冷却」列为 dsh-pet 的方法之一，**本轮核实该说法不成立**——dsh-pet 全仓唯一的 cooldown 是 `client/pet/device-tilt.ts:17` 的 `SHAKE_COOLDOWN_MS`（**设备摇晃防抖**，与动作无关），故 **per-action 冷却是鲸屿自研扩展，不得声称移植**；本轮已按此口径实现并在契约与文档中如实标注。另确认 dsh-pet 第 10 项「真实 ended 事件」在鲸屿**尚无对应实现**（鲸屿 `PetAvatarRenderer.play()` 的 resolve 时机是**新画面已上屏**，不是播完），故「播完自动续播」须先给 renderer 补 ended 回调（结构性改动），本切片只交付纯决策与触发式播放 | 口径诚实性优先：把「自研」写成「移植」会让后来人误以为有可对照的上游实现，从而抄错方向 |
| 2026-11-28 | `V2-P2-11B`（运行时镜像闸门接线） | **镜像闸门从「契约声明」升级为「运行时真正生效」**：dsh-pet 的 `noMirror` 只标在分类层、由其自身播放器消费；本仓在 V2-P2-11 已落 `PetAvatarClip.mirrorAllowed` + `PetActionScript.mirrorAllowed` 契约位，**本切片把判定接到运行时**——① `PetAvatarManifest` 增**角色级 `mirrorAllowed` 总闸**（缺省视为允许 → 既有 114 条 clip 与全部既有清单行为完全不变）；② 新增 `resolveMirrorAllowed()` 纯函数做**角色级 ∧ 片段级 AND 语义**（任一层 false 即禁镜像，**片段级无法覆盖角色级**，避免漏标某条 clip 就破功）；③ `patrol-controller.ts` 的两处 `flipX` 计算与 `pet-stage/main.ts` 的 `applyPatrolFlip` DOM 侧**同时**受闸门约束（纯逻辑层 + DOM 层双保险）。**dsh-pet 的 `noMirror` 语义差异**：它是「带文字的分类不参与随机链」，本仓是「角色身份锁的硬约束」——禁镜像角色靠**动画素材自带 `facing`** 表达方向，不靠镜像 | 最高红线落地：小星「观察者左紫右金」异色瞳 + 不对称服装被运行时巡逻 `scaleX(-1)` 镜像会直接违反身份锁禁改项；既有 manifest 114 条 clip 均无 `facing` 字段才侥幸未触发 |
| 2026-11-28 | `V2-P2-11D`（renderer 真实 ended 回调） | **dsh-pet 第 10 项「真实 ended 事件」在鲸屿落地**：上轮复评确认「鲸屿 `play()` 的 resolve = 已上屏、不是播完」，故 `decideScriptCue` 的决策无处触发。本切片把「播完」**下沉为句柄层的真实结束信号**——① **移植**：dsh-pet `animation/animation.ts:232-260` 的**三条次序纪律**（只认前台元素／回执先于任何 return／世代号丢弃迟到事件），落点为新模块 `packages/pet-renderer/src/ended.ts`；② **移植** `decideScriptCue` 的纯决策结构（本轮未改其语义，只补执行侧）；③ **鲸屿差异（如实标注）**：dsh-pet 的 ended 直接来自 **DOM 原生 `ended` 事件**，鲸屿把它抽象为 `VideoHandle.onEnded`——webm 仍走 DOM 原生事件，**sprite-sheet 无 DOM 事件故走「末帧到达」这一真实信号**，pose-skin 则给**诚实空实现**（静态姿势无播放过程，永不上报结束信号）；④ **鲸屿自研**：`handleScriptEnded`（决策→执行的映射：advance→`playById`／continue-loop→`replayCurrent`／idle→宿主回调）与「单个订阅者抛错不影响其他订阅者」——dsh-pet 的对应逻辑在 `animation.ts` 里直接操作 DOM，不在本包职责内，**不得声称移植**；⑤ **不采用**：用 `setTimeout`／帧数×帧率估算时长冒充「播完」（低帧率机器与后台标签页会退化成随机切段）；拿 `play()` 的 resolve 当「播完」（会把「切上屏」误判成「播完」） | 纪律移植必须连同「落点差异」一起标注：dsh-pet 的三条纪律依附于它的双 `<video>` 交叉淡入实现，鲸屿同为前台/退场两态故纪律整体适用，但结束信号的**物理来源**不同（DOM 事件 vs 末帧到达 vs 无）——不写清楚，后来人会以为鲸屿也有 DOM `ended` 可用 |

| 2026-11-28 | `V2-P2-11E`（睡眠三段清单 + 全链路 REAL-DEVICE 验收） | **dsh-pet 的睡眠三段从「素材齐备但契约未闭环」变成「真机跑通」**：回读 `client/pet/card/sleep-machine.ts`（`SleepPhase = start|loop|end`；`apply(sleeping=true)` 播 start 一次性；`consumeEnded()` 在 phase=start → 播 loop、phase=loop → 重新点名 loop、phase=end → 交回随机链；`apply(sleeping=false)` 在 phase=start 时**不播 end**）。**移植**的是**方法结构**（三段接力骨架 + 「入睡被打断不播 end」语义，按本仓 `PetActionScript` 契约**重写**，非整段复制）；**鲸屿自研**的是：① `segmentRole` 正交维度（dsh-pet 用播放器内部 `SleepPhase` 枚举，鲸屿把同一语义**上提为契约层**并与 `PetAvatarClip.segmentRole` 配对——因三段必须同属一个语义槽位，而 `PetActionState` 是固定枚举）；② **段位选择** `clipOf()`（dsh-pet 靠 phase 直接点名素材，鲸屿靠槽位内片段按段位命中）；③ **片段归属语义槽位** `playClip(clip, action)`；④ **剧本独占舞台**（氛围链不抢台）与**陈旧剧本上下文清理**；⑤ **触发事件名** `sleep_enter`/`sleep_exit`（dsh-pet 用内部布尔 `sleeping` 状态，鲸屿用真实软件事件名）。**结论变化**：dsh-pet 的「三段」是**播放器内部状态机**，鲸屿把同一语义**上提为契约 + 剧本通道**——因此能复用既有 `decideScriptCue` 的 ENTER→advance 接力判据，不必再造一套状态机；且 dsh-pet 侧「三段素材齐备」在鲸屿此前是**契约未闭环**（生成器只注册 loop 段，start/end 落在 ambientPool 且 weight=0 → 永不播放） | 真实 Electron + 真实内置清单 + 真实 WebM 全链路跑通（3/3），两道反向对照（删 segmentRole / 改 ONE_SHOT）分别命中「选段」「接力」环节，证明断言非空 |
| 2026-11-28 | `V2-P2-11F`（小星 114 项动作清单 V2.0 起草） | **「114 项动作清单」的取源问题澄清**：本仓的 **114** 有确切出处——dsh-pet 的 114 份真实 WebM（`assets/webm/*.webm`，CC BY-NC-SA 4.0），在 `gen-pet-manifest.mjs` 里被分成 **11 语义槽位 / 39 片段** + **ambientPool 75 条**。需求书第六节所称「Owner 已确认的小星 114 项动作清单 V2.0」的原文始终未随附；本切片改为**由 Agent 起草**：**动作语义沿用这 114 份资产的既有语义**（因而可对照、可继承节奏、可校验一一对应），**呈现全部改写为小星**（猫耳/猫尾/双丸子头/星空魔法少女/双星交轨徽记/异色瞳），并把生成硬参数与验收基准写死。**边界重申**：dsh-pet 的 114 资产只作**语义对照与节奏参照**，**绝不可作为小星的画面输入**（其素材为 NC 且描述对象是另一个角色），提示词正文必须重写；另 4 条属**角色专属替换**（鲸尾→猫尾、蓝鲸现世→双子星灵现世、鲸鱼吐泡→星辰吐泡、变鸽子→化作星鸽） | 清单状态 `DRAFT_AWAITING_OWNER_RATIFICATION`——待 Owner 逐项确认后冻结；生成器 8 条强校验 + 单测 8 例把不变量锁进 CI |
