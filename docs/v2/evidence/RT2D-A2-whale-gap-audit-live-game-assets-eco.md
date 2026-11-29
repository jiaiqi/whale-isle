# RT2D-A2 · 鲸屿差距审计（直播 / 游戏伴随 / 资产与创作 / 生态 / 许可治理 / 动画烘焙）

> 基准：worktree `ai-vtuber-workbench-rt2d-audit`，分支 `feat/whale-isle-v2-p3-10a-rt2d-gap-audit`，HEAD `fa38009`，工作树干净（`git status --porcelain` 零输出）。
> 范围：任务书 §8 后半 + §13/§14/§15/§16/§18 的「现状面」。只读审计，不改任何产品代码。
> 日期：2026-11-30。证据等级沿用鲸屿口径：一手代码（静态阅读） / [E2E-HOST] / [SIMULATION] / [DOC-ONLY] / UNVERIFIED。本文所有「现状」均为一手代码静态阅读；引用现有文档的落地口径时单独标注其原有等级。

---

## 0. 与现有文档冲突 / 过时

| # | 现有文档说法 | 代码实际 | 判定 | 证据 |
| --- | --- | --- | --- | --- |
| 0.1 | `AGENTS.md` §1.4：本地消息总线统管 `obs-overlay`（OBS 透明图层源，**端口 18765**）作为独立进程 | 无独立 `obs-overlay` 包（`apps/` 仅 `desktop-host`；`packages/` 无 obs 包）。OBS 挂件是 `desktop-host` 内嵌 WebUI 的一条路由，默认端口 **18780**（`apps/desktop-host/src/main/webui-server.ts:144` `DEFAULT_PORT = 18_780`；`:876` `if (pathname === '/obs')`） | **过时**。`docs/ARCHITECTURE.md:50` ADR-9 已记录「原规划独立端口 18765 合并至 18780」，AGENTS.md 未同步 | 一手代码 + DOC-ONLY |
| 0.2 | `apps/desktop-host/README.md:13`：`src/renderer/obs-layer/` OBS 专用透明浏览器源（端口 18765）：高帧率字幕、点歌歌词滚屏、弹幕投票面板 | 目录 `apps/desktop-host/src/renderer/obs-layer/` **不存在**（`ls` 报 No such file；`git log --all -- obs-layer` 零命中）；`renderer/` 下仅 `director/ pet-stage/ tray-popover/` | **过时 + 指向不存在的目录** | 一手代码 |
| 0.3 | `apps/desktop-host/src/renderer/director/plugins-panel.tsx:32`：`{ id: 'obs', name: 'OBS 挂件', desc: '18765 透明源：双轨气泡/议会/歌词/饭碗' }` | 端口过时；`/obs` 页实际只有「动作卡 + 回执卡 + 直播互动面板（规则/点赞/榜单）」（`webui-server.ts:498-513`），**没有**「议会/歌词/饭碗」三层 | **过时 + 功能夸大**（用户可见的插件描述） | 一手代码 |
| 0.4 | 任务书 / 共享上下文：`ActionReceipt` **三态** + effect | 回执状态是 **5 态**：`packages/game-bridge-mcp/src/autodrive.ts:42` `'COMPLETED' | 'FAILED' | 'UNCERTAIN' | 'TIMEOUT' | 'ERROR'`；`receipt-effect.ts:10` 同。effect 是 **5 种**：`receipt-effect.ts:12-26` | **口径不准**（任务书侧），不影响实现 | 一手代码 |
| 0.5 | `AGENTS.md` §1.4：`LiveRuntimeV2` 做 P0/P1/P2 抢占 | `live-runtime.ts` 里的「P0」是 **P0 急停锁定**（`:317` 「离线、下播和 P0 锁定期间不得触发编排」；`:545-556`），不是事件抢占。真正的 P0/P1/P2 枚举在**语音租约**：`packages/shared-protocol/src/index.ts:38` `priority: 'P0_INTERRUPT' | 'P1_CADENCE' | 'P2_IDLE'`。直播注意力分层是 `quiet | normal | busy` 三档（`attention.ts:13`） | **概念混用**：AGENTS.md 把三个不同层的优先级写成了一个 | 一手代码 |
| 0.6 | `AGENTS.md` §2.3 Gate 2：「校验 `docs/THIRD_PARTY_NOTICES.md` **完整性**」 | 扫描器只校验**文件存在且非空壳**：`tools/mock-harness/src/license-scanner.mjs:86-88` `existsSync` + 长度判断 → 「台账缺失」违规；**不校验**台账条目与实际依赖/素材的一一对应 | **文档承诺高于实现**（非过时，是措辞过强） | 一手代码 |
| 0.7 | `docs/v2/ROADMAP.md:290`（P3-01）：`StageRuntime` 跨 `desktop-2d / live2d / vrm-3d / obs-stage` 无缝切换；同条目自述「pet-stage 实为 WebM 视频渲染（0 canvas）、无 `.moc3`/`.vrm` 资产」 | `stage-runtime.ts:130-191` `Desktop2dStageAdapter` 是**纯字段存储 + `inspectState()`**，`obs-stage` 只是构造参数（`:140` `constructor(backend: 'desktop-2d' | 'obs-stage')`，`:181` 仅决定 `transparentBackground` 布尔值）。`v2-kernel-host.ts:785-821` 登记的 4 个 binding 的 `assetPath` 指向**不存在的资产** | ROADMAP 自述诚实；但 `AGENTS.md` §1.1「预留 `Live2DRenderer` 扩展接口」容易被读成已有渲染能力。**本审计明确：`obs-stage` 是 StageAdapter 参数态，不是渲染器** | 一手代码 + DOC-ONLY |

---

## 1. 审计方法

- **问题复述**：在 `fa38009` 树上，直播/OBS、游戏伴随、资产与创作、生态与许可治理、动画烘焙五个模块**实际**有哪些能力（契约 + 生产消费方），对照任务书 §13/§14/§15/§16/§18 逐项标「已有 / 缺」。
- **路径**：先 `ls`/`wc`/`grep` 定位真实文件（文档指的路径不可信，见 §0），再逐文件读关键段；「有没有」用全仓 grep 标识符（排除 `node_modules`、`reference-clones`、`*.spec.*`）判定「契约存在」与「有生产消费方」两件事；**接口存在 ≠ 有消费方 ≠ 真实像素已渲染**，三者分开记。
- **不做**：不运行任何代码、不改任何文件；不读参考仓（A2 只审鲸屿现状面）。
- **止损**：每条线索读到「契约 + 消费方 + 关键实现行」即停；连续两轮 grep 无新证据即记「未找到」。

---

## 2. 直播与 OBS 逐项表

| 能力 | 文件:行号 | 现状 | 证据等级 | 缺口 |
| --- | --- | --- | --- | --- |
| `LiveRuntimeV2` 开播会话 | `packages/live-stream-hub/src/live-runtime.ts:232-259` | `startSession()` 生成 `sessionId = live-${uuid8}`（`:248`），`sceneId` 默认 `'obs-live-stage'`（`:252`）；`endSession` 产出 `LiveSessionSummary`（`:514-531`） | 一手代码 + spec（`live-runtime.spec.ts` 283 行） | — |
| OBS 舞台快照契约 | `packages/shared-protocol/src/live.ts:146-162` `LiveObsStagePayloadSchema` | 含 `liveActive / sessionId / characterId / platform / roomId / connectionState / sceneId / expression / activeSongTitle / lyrics / recentDanmaku / recentGifts / engagement / realPlatformVerified`；实现 `live-runtime.ts:576-595` | 一手代码 | **无序列号、无时间戳、无资产版本/世代号、无姿态/动作/口型字段**（`expression` 是字符串，`:507` 唯一赋值点） |
| 事件归一 | `packages/live-stream-hub/src/hub.ts:114` `ingest()`；`:24` `IngestStatus = accepted|duplicate|dropped|rejected` | `ingest(raw) → NormalizedLiveEventSchema 校验 → Guard → scheduler`（头注释 `:4`） | 一手代码 + spec（677 行） | — |
| 防封护栏 | `packages/live-stream-hub/src/guard.ts:1-30` | `block / mask / drop` 三级 + 频控 + UTF-16 安全截断；默认词表为占位样本 | 一手代码 | — |
| P0 急停锁定 | `live-runtime.ts:317`；`:545-556` | `halted` 期间不触发编排；P0 急停 → `endSession('急停中断')` | 一手代码 | — |
| 点歌授权门禁（四重） | `live-runtime.ts:43-59` `checkLivestreamSongRights()`；`:396` | 声音模型 / 主版权 / 伴奏 / 歌词四重；不在已核验曲库 → `禁止公开直播演唱` | 一手代码 | 只管**歌曲**，不管角色 |
| **NC 角色公开直播限制判定位置** | `apps/desktop-host/src/main/character-studio-v2.ts:98-130`；`asset-registry-v2.ts:742`；`pixel-avatar-v2.ts:668`；`v2-kernel-host.ts:2740`；`packages/pet-renderer/src/stage-runtime.ts:376,398` | 判定在**分发/导出层**：`channelCheckMap.livestream_public → provenance.allowLivestream`，`allowed = !isNcLicense && !isReviewRequired && flag`（`character-studio-v2.ts:115-118`）；`exportCleanBundle` 过滤 NC 资产；舞台层只把 NC 映射为 `devWatermarkActive` 水印 | 一手代码 | **`LiveRuntimeV2.startSession()` 不检查角色 `licenseScope`**——NC 角色可以开播，只是带水印。任务书「不得放宽 NC 角色公开直播限制」：现状是「限制只在导出层，开播层没有限制」，新实时角色投影若不复用 `checkLicenseDistribution`，会在这条缝里漏出去 |
| OBS 图层源路由 | `apps/desktop-host/src/main/webui-server.ts:876-893`；头注释 `:417-423` | `GET /obs` 返回 `renderObsHtml(token)`；「只读：仅订阅 `/ws` 事件与 `/api/state` 快照，不包含任何指令/审批入口」；CSP `:884-887` | 一手代码 + [E2E-HOST]（ROADMAP:291 P3-02 OBS 本地闭环实测，像素 13186→19775 B） | 页面内容是**自驾事件卡**，不是角色投影 |
| 表演状态获取方式 | `webui-server.ts:601-616`（WS）；`:589-600`（轮询）；`:895-910`（`/api/state`） | **WS + 轮询混合**：`/ws` 收 `event`（`state|decision|receipt`）与 `hello` 回放最近 20 条；互动面板每 **1000ms** 轮询 `/api/state`（`liveStage`）。`/api/state` 字段：`events / running / brainMode / characterName / memoryStats / voice / liveStage` | 一手代码 | **没有任何表演/姿态快照通道**。任务书 §13「通过既有鉴权本地服务传递表演状态或姿态快照」——鉴权本地服务有（`webui-server`），表演状态载荷**没有** |
| WebUI 事件源 | `apps/desktop-host/src/main/index.ts:1677-1679` | `getBusEventSources: () => [{ subscribe: (l) => autodrive.subscribe(l) }]` —— **唯一源是自驾** | 一手代码 | 桌宠渲染层（pet-stage）**不向 WebUI 发任何事件**；OBS 看不到桌宠在做什么 |
| `obs-stage` 化身实例 | `apps/desktop-host/src/main/v2-kernel-host.ts:803-808`；`packages/pet-renderer/src/stage-runtime.ts:140,181,359` | `registerBinding({ backend: 'obs-stage', capabilities: ['transparent-obs','lyrics-overlay'] })`；适配器是 `Desktop2dStageAdapter('obs-stage')`——**纯参数态，不渲染** | 一手代码 | 无真实 OBS 角色渲染实例 |
| `tools/obs-selfcheck` | `tools/obs-selfcheck/src/cli.ts:252-274`；`config-probe.ts`；`obs-websocket-client.ts`；`png-decode.ts` | 三模式：① 只读 `global.ini`/obs-websocket 配置探测；② `--serve` 起静态红页；③ `--probe` 连 obs-websocket 建临时 `browser_source` 取中心像素后立即删除。退出码 0-4 | 一手代码 + [REAL-DEVICE]（`RUNBOOK-OBS-OVERLAY.md` §0.3） | 是**环境自检**，不验证我方页面像素 |
| 中控「直播与 OBS」页 | `apps/desktop-host/src/renderer/director/obs-panel.tsx:1-3,58,62-63` | 内嵌 `/obs` URL 构造（18780）；头注释自述「投票/歌词层仍为预演」；`votes` 硬编码 `[12, 7, 4]` 仅手动 +1 | 一手代码 | 预演层未接真实数据（已如实标注） |
| 跨进程同步：会话 ID | `live-runtime.ts:248`（直播）；`control-lease.ts:17-23`（游戏） | 直播会话有 `live-xxx`；自驾会话有 `sessionId + generation`；**桌宠窗口/OBS 页/表演层无会话 ID** | 一手代码 | 三套 ID 互不关联 |
| 跨进程同步：序列号 | 全仓 grep `seq\b\|sequence` 于 webui-server/live.ts | **未找到** | — | 缺 |
| 跨进程同步：单调时钟 | `webui-server.ts:1028`；`control-lease.ts:52` | WS 心跳回 `Date.now()`；ControlLease 默认 `now = Date.now` | 一手代码 | 缺（全部墙钟） |
| 跨进程同步：陈旧失效 | `webui-server.ts:690-700` `publish()` | `eventBuffer` 纯 FIFO 环形缓冲，无时间戳、无过期 | 一手代码 | 缺 |
| 跨进程同步：重连恢复 | `webui-server.ts:613-615`；`:1026` | OBS 页 `close` 后 **2s** 重连；握手即 `hello` 回放最近 20 条 | 一手代码 | 有（但回放的是自驾事件，不是表演状态） |
| 跨进程同步：无权限拒绝 | `apps/desktop-host/src/webui/http-utils.ts:96-109` `authorize()`；`webui-server.ts:853-856`（HTTP 401）；`:1001-1012`（upgrade 401） | 设备 token（`randomUUID`，`:651`）query 或 `Bearer` 任一命中，`safeEqual` 常数时间比较；所有路由含静态/外壳先过校验 | 一手代码 + spec | **有**，且是本模块最扎实的一项 |
| 桌面 / 直播 / 编辑预览三类实例分离 | `stage-runtime.ts:343,376,393-410`；全仓 grep `petInstanceId\|embodimentInstanceId\|instanceId` | `StageRuntime` **单 `activeBackend`**，`switchBackend()` 在同一实例上切换；`petInstanceId` 等标识符**零命中** | 一手代码 | **缺**：三类「实例」是同一个对象的三个状态，不是三个实例 |

---

## 3. 游戏伴随逐项表

| 能力 | 文件:行号 | 现状 | 证据等级 | 缺口 |
| --- | --- | --- | --- | --- |
| `ControlLease` 结构 | `packages/game-bridge-mcp/src/control-lease.ts:32-60` | `leaseId / characterId / gameId / sessionId / generation / owner: ai\|human\|paused\|halted / expiresAt` | 一手代码 + spec（ROADMAP:78 `action-lock` native 能力） | — |
| P0 人工接管 | `control-lease.ts:93-107` `takeOverByHuman` / `releaseHumanControl`；`:129-135` `emergencyStop`；`:142-177` `validateDirective` | 人类接管无条件抢占；`validateDirective` 三种拒绝码 **`STALE_SESSION / STALE_GENERATION / CONTROL_BLOCKED`** | 一手代码 + [E2E-HOST]（CURRENT.md 01:25 受控真机：接管后 receipt 8→8 冻结、在飞 forage 被 cancel） | 本模块已有的最佳「陈旧失效」实现，但**未用于表演层** |
| `PausedBrainPlanner` / `BrainSwitch` | `control-lease.ts:196`；`brain-switch.ts:10,59,86-87` | 四态 `llm / paused / rule / rule-standin`；默认不静默降级；网关抖动宽限 90s / 4 次后才暂停 | 一手代码 | — |
| `ActionReceipt` 事件 | `packages/game-bridge-mcp/src/autodrive.ts:42` | `{ type: 'receipt'; tool; status: COMPLETED\|FAILED\|UNCERTAIN\|TIMEOUT\|ERROR; summary; effect? }`——**effect 可选**，非星露谷适配器不带 | 一手代码 | effect 非必填 → 下游不能依赖 |
| `effect` 分类 | `receipt-effect.ts:59-72` `classifyActionEffect()` | 纯函数、基于归一后回执**文本正则**：`verified-change / not-applicable / already-satisfied / no-effect / unknown`；`status !== 'COMPLETED'` 直接 `unknown` | 一手代码 + [REAL-DEVICE]（CURRENT.md 01:55 ECO-17 真机 40/48 回执带 effect） | 文本归纳，不是状态差分 |
| `AutodriveEvent` 全集 | `autodrive.ts:35-54` | 10 种：`state / decision / receipt / watchdog / objective / plan / brain / chat-stance / human-control / cycle-end` | 一手代码 | — |
| 迟到事件丢弃 | `apps/desktop-host/src/main/autodrive-host.ts:885-888` | `if (meta.generation !== generation) return;` 旧会话销毁后的事件直接丢弃 | 一手代码 | 有 |
| 「游戏事件 → 桌宠表演」消费方 | `autodrive-host.ts:921-925` → `dispatchReactions` `:875-882`；`apps/desktop-host/src/main/stardew-companion-reactions.ts:12-24` | **唯一消费方是 `companionReactions.onEvent()`**，返回 `CompanionReaction { bubble?, speech? }`；`dispatchReactions` 只做 `emitPetBubble` 与 `speak` | 一手代码 + spec（268 行纯模块） | **没有动作/片段/表情通道**——桌宠对游戏事件只有「说话」 |
| 「成功反馈必须有真实结果支撑」 | `stardew-companion-reactions.ts:192-248` | **只读 `event.status`，全文件 `effect` 出现次数 = 0**。`:224-240` `status === 'COMPLETED'` 且工具命中 `harvest_crops / donate_bundles / upgrade_tool / build / explore_mine / sleep` → 庆祝气泡 + 语音 | 一手代码 | **`COMPLETED + no-effect`（ECO-01 真机卡死形态：每步成功、世界零进展）会触发「庄稼收获好啦！」**。effect 的唯一消费方是 UI：`renderer/director/game-panel.tsx:870-872` |
| 「取消 / 超时 / 失败时表演层降级」 | `stardew-companion-reactions.ts:192,242` | `UNCERTAIN` → 心虚气泡（8s 节流）；`FAILED` → 生气气泡；**`TIMEOUT` / `ERROR` 无分支；`cancel` 无事件类型** | 一手代码 | 表演层本身不存在动作，故「降级」无从谈起；TIMEOUT/ERROR 静默 |
| 模型自主花活（§11 相关） | `autodrive-host.ts:944-947` → `performAmbientIntent` `:799-820` → `:816 window.send('pet:preview-clip')` | `decision.planner !== 'remote'` 时解析 `[花活:类别]` → 节流 120s → 精确 clipId 派发 | 一手代码 + [E2E-HOST]（CURRENT.md 13:1x 11X 14/14） | 是「模型台词驱动」不是「游戏结果驱动」；且 CURRENT.md 明示「模型是否真的会写标记仍未验」 |
| `Embodiment` 契约 | `packages/shared-protocol/src/character.ts:289-313` | `EmbodimentKind = desktop-2d | live2d | vrm-3d | game | stage`；`EmbodimentBinding { embodimentId, characterId, kind, targetId, assetId, assetVersionId, manifestPath?, anchorRatio?, licenseScope, enabled, active, updatedAt }` | 一手代码 | **无 `rendererCapability`、无 `poseSnapshot`、无 `instanceId`** |
| `CharacterCore` 持有 embodiments | `packages/character-core/src/character-core.ts:136-146,217,257,330-331`；`profile-stores.ts:311-360` | 默认一条 `emb-desktop-default`（`kind: 'desktop-2d'`，`assetVersionId: 'v1'`）；`EmbodimentRegistry.list/getActive/upsert/switchDesktopAppearance` | 一手代码 | `assetVersionId` **恒 `'v1'`**（`profile-stores.ts:368` 硬编码）→ 无版本推进 |
| `BodyBinding`（桌面身体 vs 游戏身体） | `apps/desktop-host/src/main/v2-kernel-host.ts:2480-2485`；`renderer/director/bridge.ts:1202`；`e2e/coop-identity.e2e.spec.ts` | `BodyBinding` 只存在于**联机身份**：`StardewScreenBinding { screenId, uniqueMultiplayerID, role }`，由 `coopRuntime.claimBodyBinding()` 认领 | 一手代码 | 桌宠身体与游戏内身体的**唯一共享点是 `characterId` 字符串**；没有一个对象同时描述两副身体的渲染能力与状态。`EmbodimentKind 'game'` 枚举值**无任何绑定实例**（默认只有 desktop-2d） |
| 星露谷像素形象流水线 | `apps/desktop-host/src/main/pixel-avatar-v2.ts:1-9,198,227,368`；`packages/stardew-mods/src/{install,scan,toggle,manifest}.ts` | 一句话：`PixelAvatarPipelineV2` 是 11 步「生成 → 候选区 QA → 批准 → 导出 Mod」的纯 Node PNG 流水线，`verifyStardewAvatarExport` 恒返回 `realDeviceInGameVisualVerified: false`；`packages/stardew-mods` 只负责 Mod 安装/扫描/开关，不生成形象 | 一手代码 + [E2E-HOST] | — |

---

## 4. 资产与创作逐项表

| 能力 | 文件:行号 | 现状 | 证据等级 | 缺口 |
| --- | --- | --- | --- | --- |
| `AssetRegistryV2` 十态 + SHA-256 | `apps/desktop-host/src/main/asset-registry-v2.ts:1-10,346,391-447,742` | 版本落 `<userData>/asset-registry/snapshots/` 不可变快照；每次发布/校验/回滚/清源导出重算 SHA-256；`exportCleanBundle` 强拦截 NC/DEV_ONLY/未审图/篡改 | 一手代码 | — |
| 资产类别枚举 | `packages/shared-protocol/src/media.ts:619-631` `AssetRegistryCategorySchema` | **10 类**：`avatar_2d / avatar_webm / live2d / vrm_3d / pixel_sprite / stage_background / desktop_wallpaper / sound_sfx / voice_bgm / character_bible` | 一手代码 | 无 `rig_source / motion_library / image_layer / baked_animation / qa_report` 类别 |
| 流水线状态 | `media.ts:13-24` `AssetPipelineStatusSchema` | 10 态 `draft → generating → candidate → processing → validation_failed / review_required → approved → published → deprecated / restricted` | 一手代码 | — |
| 来源与权利字段 | `media.ts:101-115` `AssetProvenanceSchema` | `sourceType: ai-generated\|user-upload\|third-party-import`、`author`、`license`、**`allowCommercial / allowLivestream / allowRedistribution`**、`modelProvider/modelId`、`inputRefPaths`、`sha256` | 一手代码 | 无「权重许可」「生成工具许可」字段（§18「分别登记权利来源」只到资产级） |
| `MediaGenerationGateway` | `apps/desktop-host/src/main/media-gateway.ts:147,209,223,245,263` | 四个 Provider **全部 `verifiedStatus: 'adapter-only'`**；产物强制进 `<userData>/media-candidates/<jobId>/` 候选区 + QA（`:8-10`） | 一手代码 | **零真实生成调用** |
| 预算闸门（11P/11Q/11S） | `apps/desktop-host/src/main/media-budget-host.ts:71 evaluateBudgetGate`（十类阻断）、`:214 planBatch`（不允许 → `plan: null`） | 已落地：契约 5 条 + 闸门 + 作业单 + 台账回填；IPC `pet:batch-plan` | [E2E-HOST]（CURRENT.md 2026-11-29 02:55 / 03:05 / 03:15，`IMPLEMENTED_UNVERIFIED`） | 闸门只管本仓提交路径；零 Provider 适配器 |
| 11T fork 副本 | `packages/shared-protocol/src/index.ts:29-32`（`PetActionStateSchema += 'ambient_pool'`）；CURRENT.md 10:45 | `forkBuiltinCharacter` 素材零复制（`webmPath` 指向随包 assets），氛围池 75 条提升为正式槽位 | [E2E-HOST] 9/9 | 副本不是素材快照 |
| 11U 精确预览通道 | `autodrive-host.ts:816`（复用）；`apps/desktop-host/src/main/pet-window-manager.ts:607 findByCharacterId` | `pet:preview-clip { characterId, clipId }` 只发给该角色窗口；窗口未开如实报错 | [E2E-HOST] 11/11 | 不进剧本、不写资产版本 |
| 清单模型 | `packages/shared-protocol/src/index.ts:699-748` `PetAvatarClipSchema`；`:750-800` `PetAvatarManifestSchema`；`:15` `PetRendererTypeSchema` | clip：`clipId / webmPath / spriteSheetPath? / spriteMetaPath? / sprite? / audioPath? / loop / playbackRate / mirrorAllowed?`；manifest：`actions[{ actionState, clips[] }]` 槽位 + `ambientPool[{ clipId, webmPath, category, weight, facing?, moving? }]`；渲染器类型 `webm-alpha | live2d | sprite-sheet | pose-skin` | 一手代码 | 槽位按 `PetActionState` 枚举（12 值），**不是按「动作语义」**；无参数化动作、无混合 |
| 像素形象流水线 | 见 §3 末行 | — | — | — |

### 4.1 §18 十一个逻辑资产类别 × （契约 | 消费方 | 状态）

| # | 逻辑类别 | 契约（位置） | 生产消费方（位置） | 状态 |
| --- | --- | --- | --- | --- |
| 1 | **MCP Server** | `ecosystem.ts:125-136` 组件类型 `'mcp-server'`；`:62` `McpServerConfigSchema { transport: stdio\|streamable-http }` | `ecosystem-catalog/src/validate.ts:73 validateMcpServerJson`；`ecosystem-host.ts:521-585 mcpServerSource()` 投影；`agent-harness/src/mcp-bridge.ts:52 WhaleMcpClient` | **已有契约 + 消费方**。缺：启停（投影层只读）、运行态探活 |
| 2 | **Skill** | `ecosystem.ts:39` `AgentSkillManifestSchema`（含 `license`、`scope`、`safety`） | `validate.ts:54 validateSkillMarkdown`；`ecosystem-host.ts:162-168 skillSource()`；`skill-host.enable/disable`（`ecosystem-host.ts:272,275,383,484`）；ECO-05/14 Skill 管理页 | **已有契约 + 消费方 + 启停**。最完整的一类 |
| 3 | **Renderer** | 仅枚举：`index.ts:15 PetRendererTypeSchema`（4 值）、`stage-runtime.ts StageBackendKind`（4 值）。**`EcosystemComponentTypeSchema` 无 `'renderer'`** | `pet-stage/main.ts:5` 按清单选渲染器 | **枚举有、声明契约无、不能作为生态组件登记** |
| 4 | **Provider** | `ecosystem.ts:131` `'provider'`；`media.ts` `MediaProviderCapabilitySchema` | `validate.ts:101 validateProviderJson`；`media-gateway.ts` 4 个 Provider | **已有契约 + 消费方**。4 个全 `adapter-only` |
| 5 | **Character Pack** | `ecosystem.ts:133` `'asset-pack'`（**无校验器**——`capability-sdk/src/sdk.ts:49` 明示「game-mod / asset-pack 没有统一声明契约，不生成裸 JSON」）；运行时契约 `index.ts:1102 PetCharacterSchema` + `PetAvatarManifestSchema` | `character-registry.ts:18 BUILTIN_CHARACTERS`；pet-stage | **运行时契约有、生态声明契约无（显式拒绝生成，口径诚实）** |
| 6 | **Rig Source Project** | **未找到**（全仓 grep `RigSource / sourceProject / .cmo3` 于 shared-protocol 零命中） | 无 | **缺** |
| 7 | **Runtime Model** | **无命名类型**。近似：`media.ts:623-624` 类别 `'live2d' | 'vrm_3d'`；`stage-runtime.ts StageCharacterBinding.assetPath`（字符串路径）；`character.ts:302-303 EmbodimentBinding.assetId/assetVersionId` | `v2-kernel-host.ts:785-821` 登记 4 个 binding（`assetPath` 指向 `assets/stage/live2d/char_xiaojing.model3.json` 等——ROADMAP:290 自述**无 `.moc3`/`.vrm` 资产**） | **只有路径字符串登记，无哈希/版本推进/能力实测**。`assetVersionId` 恒 `'v1'` |
| 8 | **Motion Library** | **无独立契约**。内嵌于 `index.ts:780-800` `ambientPool` 与 `actions[].clips`；`animation.ts:157 PetActionScriptSchema`（剧本编排） | pet-stage `pickAmbient / play(slot)` | **以清单内嵌形式存在，不可独立登记/版本化/跨角色复用** |
| 9 | **Image Layer** | **无图层级契约**。整图级：`media.ts:620,630` 类别 `'avatar_2d' | 'character_bible'`；`gemini-astral.ts:132-155 GeminiAstralCostumeCandidateSchema`（`status: candidate\|approved\|rejected` + `sha256`）；`character.ts` Character Bible 参考图 | `media-gateway.ts:72 selectApprovedReferences`；`character-studio-v2.ts` `CharacterBibleStore` | **整图 / 候选级有，图层级无**（无 layer名/z序/锚点/遮罩语义） |
| 10 | **Baked Animation** | `media.ts:622` 类别 `'avatar_webm'`；`index.ts:699-748 PetAvatarClipSchema`；`animation.ts:330 WebmClipInspectionSchema`（首/尾帧 sha256） | pet-stage `WebmVideoRenderer / SpritesheetRenderer`；`video-pipeline.ts` 导入 | **已有契约 + 消费方**（但「生产」环节见 §6：只有 sprite→webm 的轻录制） |
| 11 | **QA Report** | 无统一契约。按类别各一份：`media.ts:545 PixelSpriteQaReportSchema`；`animation.ts:330 WebmClipInspectionSchema`；`AssetIntegrityCheckSchema`；`ecosystem.ts:195 ComponentVerification { level: none\|simulation\|e2e-host\|real-device\|real-platform }` | `pixel-avatar-v2.ts`；`video-pipeline.ts`；`asset-registry-v2.ts`；`ecosystem-host.ts` 各组件 | **按资产类别碎片化，无跨类别统一 QA Report** |

**结论**：11 类中 **4 类完整**（MCP Server / Skill / Provider / Baked Animation）、**2 类半**（Character Pack 有运行时契约无生态声明；Runtime Model 只有路径字符串）、**2 类内嵌**（Motion Library / Image Layer 以清单字段形式存在，不可独立登记）、**1 类仅枚举**（Renderer）、**1 类碎片化**（QA Report）、**1 类缺**（Rig Source Project）。

---

## 5. 生态与许可治理逐项表

| 能力 | 文件:行号 | 现状 | 证据等级 | 缺口 |
| --- | --- | --- | --- | --- |
| 组件类型枚举 | `packages/shared-protocol/src/ecosystem.ts:125-136` | 十类：`native / plugin / mcp-server / skill / game-mod / provider / adapter / asset-pack / capability-pack / workflow` | 一手代码 | — |
| 统一许可范围 | `ecosystem.ts:144-163` `LicenseScopeSchema` | 8 值：`original-owned / commercial-ok / redistribution-with-attribution / dev-only-non-commercial / user-private / needs-authorization / unknown / prohibited`；`LicenseScopeSource: declared\|inferred\|unknown`（`:165`）；`license-map.ts` 把五套旧枚举映射进来（不改旧值） | 一手代码 + spec | — |
| 目录校验覆盖面 | `packages/ecosystem-catalog/src/validate.ts:29` | **只校验 5 类**：`'plugin' | 'skill' | 'mcp-server' | 'provider' | 'capability-pack'`；`validateFile` 按文件形态分派 | 一手代码 + spec | 另 5 类（native/game-mod/adapter/asset-pack/workflow）无声明校验 |
| Capability SDK | `tools/capability-sdk/src/sdk.ts:33-35,49,102` | `validate / init / new` 三命令；`new` 只生成五类模板；未知类型报错并提示可选列表 | 一手代码 + 39 用例 + 真实 CLI 冒烟（CURRENT.md 16:0x，ECO-20 DONE） | — |
| 安装规划 / 恢复 | `ecosystem-catalog/src/install-planner.ts`、`recovery.ts`、`update-diff.ts:143` | `requiresApproval: expandsPermission`（权限扩大需审批）；journal 每步落库；逆操作只支持 Skill enable/disable | 一手代码 + spec | — |
| `EcosystemHost` 装配 | `apps/desktop-host/src/main/ecosystem-host.ts:1-15,123-133,270-275,381,521-585` | **薄装配只读投影**：「本层无写接口、不探活、不改状态」；`register(native / skill / mcp-server)` 三源；唯一可执行动作 **Skill enable/disable**；mcp-server 组件 `enabled: server !== null`（`:532,548,562`） | 一手代码 | **Plugin / MCP Server 无启停**；进程态/连接态由各自面板另行展示 |
| ECO-06 资产与许可页 | `apps/desktop-host/src/renderer/director/assets-panel.tsx:1-2,78,86-88,95`；`ecosystem-panel.tsx:275` | 只读 5 包台账：许可徽标「可商用」/「不可商用（仅开发）」按 `pack.allowCommercial`；哈希一致/目录缺失/未通过三态；包级 SHA-256 前 24 位 | [REAL-DEVICE]（CURRENT.md 15:5x：真机 5 包全 `intact=true`） | 只读；替换/导入在工坊页 |
| `licenseScope` / NC 标记在契约的位置 | `ecosystem.ts:152`（`'dev-only-non-commercial'`）；`character.ts:279,307`（`'DEV_ONLY_NON_COMMERCIAL' | 'COMMERCIAL_READY'`，**默认 NC**）；`media.ts:101-115`（三 allow 旗标）；`media.ts:461`（`AssetDistributionChannel` 含 `'livestream_public'`） | 三套并存：生态层 kebab-case、角色/化身层 SCREAMING_SNAKE、资产层布尔旗标 | 一手代码 | 三套语义靠 `license-map.ts` 映射；**运行时开播不读任何一套**（见 §2 NC 行） |
| `THIRD_PARTY_NOTICES` + Gate 2 | `tools/mock-harness/src/license-scanner.mjs:1-12,40-50,86-88`；`tools/scripts/verify-gate.mjs:209-216` | 四项检查：① 台账存在非空壳；② 密钥规则 `sk- / ghp_ / AKIA / 明文 apiKey`；③ 禁源标记 `fore-vip/dsh-live`、`newbeejmc/Dsh_douyin`；④ GPL 传染源 `cortico-world-douyin-live`。`assets/pet-packs/` 按扩展名收窄扫描（`:27-30`）；Gate 2 另补 `pnpm audit --audit-level high` | 一手代码 + [SIMULATION]（扫描器自标） | 台账**完整性**不校验（见 §0.6）；禁源标记是**路径字符串**匹配，不比对代码相似度 |

---

## 6. 动画烘焙现状

| 项 | 文件:行号 | 现状 | 判定 |
| --- | --- | --- | --- |
| 「从渲染结果生成透明动画资源」 | 全仓 grep `MediaRecorder / 烘焙 / bake / captureStream`（排除 node_modules） | **仅一处**：`apps/desktop-host/src/renderer/director/pet-studio/action-player.tsx:380-410 exportWebm()` | 有，但是**sprite → webm**，不是 model → animation |
| 它录的是什么 | `action-player.tsx:388-391` | `document.querySelector('[data-preview-canvas]')`——**精灵图预览画布**（输入已是烘焙好的 sprite-sheet） | 输入不是实时模型 |
| 录制方式 | `:392-397` | `canvas.captureStream(sampleFps)` + `MediaRecorder(vp9)`；时长 = `setTimeout(frameCount / sampleFps * 1000)` **墙钟** | 非固定步长；掉帧不可控 |
| alpha 检测 | — | **无**（代码只判 `isTypeSupported`，不验产物像素透明） | 缺 |
| 输出 | `:405-409` | 仅浏览器下载 `${slug}-${clipId}.webm`；无 PNG 序列 / WebP / Manifest / QA | 缺 4/6 |
| `video-pipeline.ts`（11H 导入处理段） | `apps/desktop-host/src/main/video-pipeline.ts:1-18,306-328` | 外部 mp4/mov → ffmpeg 归一化 **640×360 / 24fps / VP9-Alpha（`libvpx-vp9` + `yuva420p`）**；alpha 真值实测（ffprobe 不暴露 VP9 alpha 轨 → Chromium 抽帧 / 抠像中间帧） | **可复用为烘焙流水线的「编码 + QA」段**；但输入是外部文件不是渲染器输出 |
| 固定时间步长逐帧渲染 | grep `renderFrame / fixedStep / stepFrame / 逐帧渲染` | **未找到**（唯一命中 `action-player.tsx` 是 sprite 逐帧**播放**器） | 缺 |
| PNG 序列 / Sprite / WebP 生成器 | grep `png sequence / PNG 序列 / generateSprite / buildSpritesheet` | **未找到**（只有 aboutme-pets sprite-sheet **导入**器） | 缺 |
| `release/` 或 `tools/scripts` 的 webm 制作脚本 | `ls release`（不存在）；`tools/scripts/` 仅 `import-xiaoxing-video.ts`（导入） | **不存在**制作脚本 | 缺 |
| `WebmClipInspectionSchema` | `packages/shared-protocol/src/animation.ts:330-341` | 首帧 / 尾帧 sha256 + 探测字段 | 导入质检用，不是烘焙产物 QA |

**结论**：现有能力 = 「精灵图预览一轮 → MediaRecorder → 下载 webm」（无 alpha 验证、无 QA、无清单）+ 「外部视频 → VP9-Alpha 归一化」（可作编码段）。**没有**「实时模型 → 固定步长逐帧 → PNG 序列 → Sprite/WebP/WebM → Manifest → QA」的任何一段驱动链。

---

## 7. 对照任务书 §13 跨进程同步逐项

| §13 要求 | 已有 / 缺 | 证据 | 说明 |
| --- | --- | --- | --- |
| 会话 ID | **部分有** | 直播：`live-runtime.ts:248`；游戏：`control-lease.ts:17-23`；OBS 页/桌宠窗口：**无** | 三域各自为政，OBS 快照里的 `sessionId` 是直播会话不是表演会话 |
| 角色 ID | **有** | `live.ts:150` `characterId`（`obsStageSnapshot` 填 `this.characterId`）；`index.ts:1660` `characterName` | 但 WebUI `/api/state` 只给 `characterName` 字符串，不给 `characterId` |
| 序列号 | **缺** | grep 零命中 | — |
| 单调时钟 | **缺** | `webui-server.ts:1028` `Date.now()`；`control-lease.ts:52` `Date.now` | — |
| 状态快照 | **部分有** | `webui-server.ts:895-910` `/api/state`（自驾事件 + 直播互动 + voice 配置）；`live.ts:146-162` `LiveObsStagePayload` | **无表演状态**（动作/表情/口型/视线/参数） |
| 模型版本 | **缺** | `character.ts:302-303 assetVersionId` 恒 `'v1'`；`stage-runtime.ts` 无版本字段 | 资产注册表有 SHA-256 但没传到舞台/OBS 层 |
| 陈旧数据失效 | **缺**（表演层）/ **有**（游戏指令层） | 表演层：`webui-server.ts:690-700` FIFO 无过期；游戏层：`control-lease.ts:142-177` `STALE_SESSION / STALE_GENERATION` | 机制存在但未复用 |
| 重连恢复 | **有**（OBS 页） | `webui-server.ts:613-615, 1026` 2s 重连 + `hello` 回放 20 条 | 恢复的是自驾事件 |
| 无权限状态拒绝 | **有** | `http-utils.ts:96-109`；`webui-server.ts:853-856, 1001-1012` | 设备 token，常数时间比较 |
| 三类实例分离（桌面/直播/编辑预览） | **缺** | `stage-runtime.ts:343,393-410` 单实例单 activeBackend；`petInstanceId` 零命中 | — |
| 隐藏页面 / 后台降频 / OBS CEF / WebGL2 / 透明渲染实测 | **未验** | ROADMAP:291 只验了 browser_source 像素变化与 CEF profile 全黑问题 | WebGL2 在 OBS CEF 下**无任何证据** |

**10 项：已有 3（角色 ID、重连恢复、无权限拒绝）、部分 2（会话 ID、状态快照）、缺 5（序列号、单调时钟、模型版本、陈旧失效-表演层、三类实例分离）。**

---

## 8. 对照任务书 §15 PSD2Live MCP 能力包

### 8.1 现有 MCP Bridge 能承载什么

| 现有能力 | 文件:行号 | 说明 |
| --- | --- | --- |
| `WhaleMcpClient`（出站客户端） | `packages/agent-harness/src/mcp-bridge.ts:52` | 支持 `streamable-http` 与 `stdio`（`:109`）；`initialize / listTools / callTool / listResources / readResource / listPrompts / getPrompt`（`:150-188`）；`authHeader` 透传 `Authorization`（`:119`）；`redactSecrets()` 日志脱敏（`:22-33`） |
| `WhaleMcpServer`（入站服务端） | `mcp-bridge.ts:227-251` | token + scope 鉴权（`UNAUTHORIZED / FORBIDDEN`，`-32001`）+ `McpAuditEntry` 审计 |
| `McpServerConfigSchema` | `ecosystem.ts:62` | `transport` 必填；`validateMcpServerJson`（`validate.ts:73`）阻断缺 command/endpoint 与明文 Key |

### 8.2 五个操作 × 五条原则

| §15 要求 | 现有能承载？ | 缺口 | 证据 |
| --- | --- | --- | --- |
| `workspace_overview` | **能**（`readResource` 或 `callTool` 透传） | 无专用契约；返回值是 `unknown` | `mcp-bridge.ts:168-170, 177-179` |
| `workspace_inspect` | **能**（同上） | 同上 | — |
| `workspace_list_operations` | **能**（同上） | 同上 | — |
| `workspace_preview_edits`（dry-run） | **传输层能，语义层不能** | `callTool` 是**裸透传**，无「这次调用必须带 dry-run 标志」的强制点 | `mcp-bridge.ts:168-170` |
| `workspace_apply_edits` | **传输层能，治理层不能** | 见下 | — |
| 读取实际工程 revision | **缺** | 无 revision 字段、无「调用前先读 revision」的流程 | `ecosystem.ts` 无 revision；`animation.ts:227,274` 的 `revision` 是媒体作业的可选字符串 |
| 编辑前锁定目标工程 | **缺** | 无锁原语。仓内唯一 `action-lock` 是**游戏动作**互斥锁（`native-registry.ts:73-78`），语义不同 | — |
| 先 dry-run | **缺** | 无强制 | — |
| 检查候选模型 | **部分** | 资产注册表有候选区 + QA（`media-gateway.ts:8-10`），但不对 MCP 返回的模型产物做检查 | — |
| 由用户批准正式变更 | **部分** | `update-diff.ts:143 requiresApproval: expandsPermission` 是生态安装层的审批；ACP 有 `resolvePermission`（`index.ts:1687`）；**MCP `callTool` 路径无审批钩子** | — |
| 输出真实资产及诊断报告 | **缺** | `callTool` 返回 `unknown`，无产物落盘/登记到 `AssetRegistryV2` 的路径 | — |
| 不默认给正在玩游戏或直播的 AI 角色授予模型修改权限 | **缺** | 无「按活动态拒绝」的策略层。现有最接近的是 `P3-04G` scheduler 的「用户玩游戏/直播时不发起」拦截（ROADMAP:300），但那是社交浏览不是 MCP | — |
| Token 保存在安全凭据管理、不进日志 | **部分** | 日志脱敏有（`redactSecrets`）；但 `authHeader` 是**明文字符串**由调用方传入，未接 `safeStorage`/`provider-vault` | `mcp-bridge.ts:46-50, 119` |
| 禁止公网暴露 | **无约束** | `streamable-http` endpoint 可填任意 URL，`validateMcpServerJson` 不校验是否回环 | `validate.ts:98` 测试用例用的是 `127.0.0.1` 但未强制 |

### 8.3 关键事实

- `WhaleMcpClient` **生产消费方只有 1 个**：`packages/agent-harness/src/mcp-envoy.ts:90`（Envoy 外部 MCP **只读**适配，头注释 `:1` 「没有通用 callTool 出口」）。即：**仓内目前没有任何一条生产路径会对外部 MCP Server 发起 `tools/call`**。
- `WhaleMcpServer` **生产消费方 0 个**（仅 spec）。
- `mcp-bridge.ts` 不在 `plugin-kit`（任务书共享上下文写的 `packages/plugin-kit` 不准确；plugin-kit 只有 `define-tool / dsh-bridge / event-bus / manifest / plugin-host / v2-sandbox-skills`）。

---

## 9. 对照任务书 §16 烘焙流水线输入 / 输出

| §16 项 | 已有 / 缺 | 证据 |
| --- | --- | --- |
| **输入** | | |
| 已批准角色模型 | **缺**（无模型）；**有**（批准态）：`media.ts:13-24` `approved` 状态 + `gemini-astral.ts:152` `status: approved` | — |
| 确定性动画时间轴 | **部分**：`animation.ts:95 AnimationTimelineSchema`、`:157 PetActionScriptSchema`（剧本编排，驱动 webm 槽位切换）；**无参数曲线时间轴** | — |
| 固定初始参数 | **缺** | — |
| 动作语义 | **部分**：`PetActionState` 12 值枚举 + `ambientPool.category` 自由字符串 | `index.ts:17-32, 793` |
| 目标帧率 | **有**（导入侧）：`PetSpriteMeta.sampleFps`（`index.ts:697`）、video-pipeline 目标 24fps | — |
| 画布尺寸 | **有**（导入侧）：video-pipeline 目标 640×360 | `video-pipeline.ts:306` |
| 脚底基准 | **有**（口径）：video-pipeline 复用「身高 90%、脚底线 0.97、水平居中」 | `video-pipeline.ts:14-15` |
| 资源预算 | **缺**（烘焙侧）；`MediaBudget` 只管生成作业 | `animation.ts:311` |
| **输出** | | |
| 透明 PNG 序列 | **缺** | — |
| Sprite / WebP | **缺**（只有导入） | — |
| VP9 Alpha WebM | **部分**：video-pipeline 能从外部文件**转码**出 VP9-Alpha；action-player 能录出 vp9 webm 但不验 alpha | §6 |
| 高质量母版 | **缺** | — |
| 动作预览图 | **缺**（video-pipeline 抽帧是质检用） | — |
| Manifest | **缺**（烘焙不产出 `PetAvatarManifest`） | — |
| 真实 QA 结果 | **部分**：`WebmClipInspectionSchema` 可复用 | `animation.ts:330` |
| 优先评估固定步长逐帧渲染 → FFmpeg 编码 | **缺渲染段**；**有 FFmpeg 编码段** | `video-pipeline.ts:306-328` |
| MediaRecorder 轻量录制 + 真实检测透明通道与掉帧 | **有录制，无检测** | `action-player.tsx:392-397` |

**输入 8 项：有 3 / 部分 3 / 缺 2；输出 7 项：有 0 / 部分 2 / 缺 5。**

---

## 10. 本刀结论 Top 10 缺口（按对 Owner §1 十个重点的影响排序）

| 排名 | 缺口 | 影响的 Owner 重点 | 证据 | 建议归属 |
| --- | --- | --- | --- | --- |
| 1 | **`obs-stage` 是参数态适配器，无真实 OBS 角色渲染实例**；WebUI 事件源只有自驾，无表演状态通道；`StageRuntime` 单实例单 activeBackend | ⑥ AI 自主直播和 OBS 输出；⑦ 同一角色多种身体表现 | `stage-runtime.ts:140,181,359`；`index.ts:1677-1679`；`webui-server.ts:895-910` | 实时表演契约 + OBS 投影工单 |
| 2 | **游戏成功反馈不看 `effect`**：`COMPLETED + no-effect` 触发庆祝；`TIMEOUT/ERROR/cancel` 无分支；伴随反应只有气泡 + 语音、无动作通道 | ⑤ 桌宠自主玩游戏时的真实事件表现 | `stardew-companion-reactions.ts:192-248`（effect 0 次）；`autodrive-host.ts:875-882` | 游戏伴随表现工单（先接 effect，再接动作通道） |
| 3 | **动画烘焙链不存在**：只有 sprite→webm 墙钟录制（无 alpha 验证/QA/manifest），无固定步长逐帧渲染，无 PNG 序列/Sprite/WebP 生成 | ⑨ 将实时模型动作烘焙为 WebM / Sprite；⑩ 降低对批量视频生成的依赖 | §6 全表 | 烘焙流水线工单（复用 `video-pipeline.ts` 编码段 + `WebmClipInspectionSchema`） |
| 4 | **跨进程同步 10 项缺 5**：序列号、单调时钟、模型版本、表演层陈旧失效、三类实例分离 | ⑥ OBS 输出；③ 实时表演的连续性 | §7 全表 | 与 #1 同一工单（契约先行） |
| 5 | **11 类逻辑资产中 7 类无独立声明契约**（Rig Source Project 缺；Runtime Model 只有路径字符串；Motion Library / Image Layer 内嵌于清单；Renderer 仅枚举；QA Report 碎片化；Character Pack 无生态声明） | ② 自动拆层/补绘/绑定；④ 可组合动作；⑧ 可编辑角色源工程 | §4.1 全表 | 资产契约扩展工单（先 Rig Source Project + Image Layer，再 Motion Library） |
| 6 | **NC 角色公开直播限制只在导出层**：`LiveRuntimeV2.startSession()` 不读 `licenseScope`；舞台层只打水印 | ⑥ 直播（合规面） | `character-studio-v2.ts:98-130`；`live-runtime.ts:232-259`；`stage-runtime.ts:376` | 并入 #1（新角色投影接 `checkLicenseDistribution`） |
| 7 | **桌面身体与游戏身体无共享身份对象**：唯一共享点是 `characterId` 字符串；`EmbodimentKind 'game'` 零实例；`assetVersionId` 恒 `'v1'` | ⑦ 同一角色多种身体表现 | `character.ts:289-313`；`v2-kernel-host.ts:2480-2485`；`profile-stores.ts:368` | 并入 #5（Embodiment 契约扩展） |
| 8 | **MCP Bridge 无治理层**：`callTool` 裸透传；无 revision / 锁 / dry-run 强制 / 审批钩子 / 活动态拒绝；`authHeader` 明文；endpoint 不强制回环；生产无任何 `tools/call` 路径 | ⑧ 可编辑角色源工程（§15 PSD2Live 接入的前置） | `mcp-bridge.ts:46-50,119,168-170`；`mcp-envoy.ts:1` | MCP 治理层工单（先立契约再接 PSD2Live） |
| 9 | **零真实 Provider、零模型资产**：4 Provider 全 `adapter-only`；`live2d/vrm-3d` binding 指向不存在文件；预算闸门管不到真实调用 | ① 高质量桌宠；③ 实时呼吸/眨眼/口型 | `media-gateway.ts:209,223,245,263`；ROADMAP:290 | 已由 Owner 决策冻结（CURRENT.md 13:1x），非本刀新增缺口，如实列出 |
| 10 | **文档与代码三处过时**：AGENTS.md §1.4（18765 / 独立 obs-overlay 进程）、desktop-host README:13（不存在的 `obs-layer/` 目录）、plugins-panel.tsx:32（用户可见的夸大描述） | 全部（误导接手者） | §0.1-0.3 | 文档同步（README/AGENTS 需 Owner 决定；plugins-panel 文案可随 #1 修） |

**证据强度总评**：§2-§6 全部为一手代码静态阅读（高置信）；§7-§9 为逐项对照（高置信，「缺」= 全仓 grep 零命中 + 关键文件通读）；引用现有文档落地口径处（11P/11Q/11S/11T/11U、ECO-05/06/20、P3-02 OBS 实测）保留其原有 `[E2E-HOST]` / `[REAL-DEVICE]` / `IMPLEMENTED_UNVERIFIED` 标记。本审计未运行任何代码、未做真机，**不产生任何新的 [REAL-DEVICE] 证据**。
