# Whale Isle 桌宠应用 UIUX 全面分析

> 基线：worktree `ai-vtuber-workbench-rt2d-audit`，分支 `feat/whale-isle-v2-p3-10b-rt2d-contracts`，HEAD `bc1e798`。只读审计，未改任何代码。证据全部来自本仓源码与 docs/v2 文档实读。

## 0. 方法与范围

问题定义：评估现有 UI（pet-stage 透明桌宠窗 + director-ui 中控台 16 个一级页/20+ 面板）能否承载路线图上的六条未来功能线（真实直播、唱歌、跳舞、泰拉瑞亚/饥荒自治、社交平台浏览代理、多桌宠/角色包商店）。判断标准：① 功能翻倍后导航是否仍然可寻址；② 用户能否一眼回答「在干什么/花多少/卡没卡」；③ 直播与游戏自治的事故路径有无 UI 出口；④ 桌宠本体交互是否可自解释。已实现的逐个实读，未实现的按 [design/tidepaper/SPEC.md](<design/tidepaper/SPEC.md#text=控制权永远在用户手里>) 规划的 23 页目标 IA 对照。

## 1. 现状盘点（界面资产地图）

- 导航：[shell/sidebar.tsx](<apps/desktop-host/src/renderer/director/shell/sidebar.tsx>) 六组 16 页：此刻（生命中枢/对话）、角色（声音与表演/记忆）、化身（桌宠工坊）、生活（游戏共玩/联机协作/直播与 OBS/点歌台）、能力（模型与饭碗/插件/生态/资产/Harness）、治理（**空组预留**）。
- 常驻件：[v2/signature-widgets.tsx](<apps/desktop-host/src/renderer/director/v2/signature-widgets.tsx>) 四大签名组件（SonarRing 9+1 态、ReceiptChip 四态、LicenseBadge、ControlOwnershipHud 三层租约 + F8/F9/F10）；[shell/topbar.tsx](<apps/desktop-host/src/renderer/director/shell/topbar.tsx>) 在场胶囊只亮真实灯。
- 独立表面：pet-stage（约 2400 行 [main.ts](<apps/desktop-host/src/renderer/pet-stage/main.ts>)：气泡双轨/拖拽甩抛/像素穿透/饭碗挂件/右键原生菜单/多宠）、tray-popover（360×500 三页签）、OBS 挂件（18780 `/obs`）。
- 数据侧：token-meter（1 粒米=1 token，档位 5%/15%/80%/90%）、Dexie + SQLite、live-stream-hub（P0/P1/P2 抢占）。

## 2. 维度① 信息架构

**IA-1【P1】直播没有家。**
证据：[life-console-view.tsx:1104-1207](<apps/desktop-host/src/renderer/director/views/life-console-view.tsx>)——「创作工坊资产与星露谷联机协作态势」卡片内嵌 `LiveEngagementSettings` 与直播中控（`data-v2-live-section`），开播按钮硬编码 `v2LiveSessionStart({ platform: 'local_replay', roomId: 'tide-room-1' })`，下播归档按钮也在同处；[obs-panel.tsx](<apps/desktop-host/src/renderer/director/obs-panel.tsx>) 整页是 520px 预演（投票/歌词全部本地 state + `预演` 徽章）。潮汐纸 SPEC §2 规划了独立的 `live.html` 直播导演台页。问题：真实抖音开播/弹幕互动/礼物连击/节目状态机上线后，直播相关操作散落三个页面，且「去开播」在用户心智里应是导航一级项。建议：新增「直播导演台」一级页（进「生活」组），四区布局——开播前检查单 → 开播中（弹幕流/礼物/节目状态机/预算）→ 事故横幅 → 下播归档；生命中枢只留只读快照。

**IA-2【P1】生命中枢是 8 节 ×1940 行的巨型页。**
证据：[life-console-view.tsx](<apps/desktop-host/src/renderer/director/views/life-console-view.tsx>) 的 section 依次为：12 域 CharacterCore（:817）→ VoiceProvider/AudioMixer（:935）→ PerformanceDirector 统一舞台（:1016）→ P2 创作资产+联机态势+**直播中控**（:1104）→ Browser/Computer Use + 账号凭据（:1212）→ Digital Life 社区浏览 + autostart（:1355）→ 四级额度矩阵（:1695）→ 五类记忆+级联删除（:1779）。问题：社交平台浏览代理（账号护栏是全项目最高风险面之一）与额度矩阵（花钱）埋在中段；未来唱歌编排、跳舞、社交扩展都会继续往这页塞，违反[设计系统「角色先于功能」的定位](<docs/v2/DESIGN-SYSTEM.md#text=角色先于功能>)。建议：拆四页——生命中枢只留 12 域+活动+情绪；Browser/Computer Use 移入「治理」组新页「设备与租约」；社区浏览移入「生活」组；额度矩阵移入「能力」组。

**IA-3【P2】潮汐纸 7 组导航缺「创作」「治理」，settings/home/onboarding 无实现。**
证据：[sidebar.tsx](<apps/desktop-host/src/renderer/director/shell/sidebar.tsx>) 治理组 `items: []`；[DESIGN-SYSTEM §五](<docs/v2/DESIGN-SYSTEM.md#text=此刻 / 角色 / 化身 / 生活 / 创作 / 能力 / 治理>) 推荐 7 组；SPEC §2 列 23 页，其中 home/character/knowledge/live/studio/devices/security/evolution/settings/onboarding 均无对应 tab。问题：设置目前散落顶栏（主题）、插件页（启停）、桌宠工坊（桌宠偏好）、语音中心（声线）等 5+ 处；功能翻倍后没有「治理」「设置」承接面。建议：先把治理组做实（设备与租约、审批收件箱、安全与进化观测），再收拢设置页。

**IA-4【P2】插件开关直接决定导航可见性。**
证据：App.tsx `isTabEnabled()`：`coop/life/song/assets` 白名单是补丁，注释自述「老用户本地已存的插件开关集合里没有 'song'，若按插件集合过滤会让点歌台对已存在的用户凭空消失」。问题：每新增页面都要决策进不进白名单，默认路径是「看不见」而非「未启用」。建议：解耦——禁用插件的页面保留导航、标「未启用」并提供一键启用。

**IA-5【P2】角色包商店无一级入口。**
证据：[character-pack-store.tsx](<apps/desktop-host/src/renderer/director/character-pack-store.tsx>) 被 [coop-panel.tsx:563](<apps/desktop-host/src/renderer/director/coop-panel.tsx>) 与 [pet-stage-panel.tsx:166](<apps/desktop-host/src/renderer/director/pet-stage-panel.tsx>) 双处内嵌。建议：提升为「化身」组一级入口或工坊首屏，为角色包商店/多桌宠预留商业面。

## 3. 维度② 状态可见性

**SV-1【P1】「卡没卡」没有主动答案。**
证据：[game-panel.tsx:1013](<apps/desktop-host/src/renderer/director/game-panel.tsx>) watchdog 事件仅进时间线；[ROADMAP 记录](<docs/v2/ROADMAP.md#text=27 条心跳、0 个动作>)春16 网关单次失败后 27 心跳 0 动作停摆一下午、靠主人截图倒推；决策间隔中位 16s（p90 59s）只在 soak 数据里，UI 无展示。建议：游戏页顶部「无进展哨兵条」——上次决策距今 / 连续失败数 / watchdog 次数，红色态直挂「急停/接管/取消目标」；HUD 的「AI 安全暂停」pill 补原因行（网关失败/缺 Key/预算耗尽）。

**SV-2【P1】Token 只有余额，无燃烧率，且两处计费口径矛盾。**
证据：[sidebar.tsx](<apps/desktop-host/src/renderer/director/shell/sidebar.tsx>) 底部仅「余额粒数+进度条」；[token-meter.ts](<apps/desktop-host/src/main/token-meter.ts>) `riceGrains: tokens`（1 粒=1 token）+ [档位阈值 5%/15%/80%/90%](<apps/desktop-host/src/main/token-meter.spec.ts>)；托盘有「今日已用」（[tray-popover/main.tsx:795-797](<apps/desktop-host/src/renderer/tray-popover/main.tsx>)）但中控台没有；[stardew-view.tsx:236](<apps/desktop-host/src/renderer/director/views/stardew-view.tsx>) 硬编码 pill「30 粒米 / 回执」与「78 个可用动作」均为写死文本。建议：侧栏饭碗 hover 显示今日已用/近 10 分钟燃烧率/预计耗尽时间；两个硬编码 pill 改真实读数或删除（设计系统「零虚假指标」红线）。

**SV-3【P2】「桌宠在干什么」两侧各说各话。**
证据：App.tsx `presenceSummary = mode · emotion` 只进侧栏角色卡；顶栏在场胶囊只亮灯不展细节；桌宠窗本体无活动常驻标识。建议：桌宠 hover 卡与托盘首屏统一「正在：活动 · 上个动作（回执）· 决策节奏」。

**SV-4【P3】事件流 500 条上限+自动滚底。**
证据：App.tsx `mergeHydrated` `slice(-500)`、`flowRef.scrollTop = scrollHeight`。建议：失败/watchdog 自动生成置顶摘要卡（并入 SV-1）。

## 4. 维度③ 直播场景

**LV-1【P1】开播/下播/真实平台选择缺失。**
证据：[life-console-view.tsx:1175](<apps/desktop-host/src/renderer/director/views/life-console-view.tsx>) 开播按钮硬编码 `local_replay`；ROADMAP P3-02A2 诚实边界记录真实平台事件与 OBS 实播观感属待验项。建议：见 IA-1 直播导演台；平台选择下拉 + 真实平台未授权时如实标 `BLOCKED`。

**LV-2【P1】弹幕风暴与模型故障无事故反馈面。**
证据：[obs-panel.tsx](<apps/desktop-host/src/renderer/director/obs-panel.tsx>) 仅有「收到/护栏拦截/当前档位」三个小卡（[SIMULATION] 回放），无风暴升档告警；模型故障只有游戏场景的 paused pill，直播场景零反馈。建议：导演台顶部事故横幅（档位升级/拦截速率/模型心跳丢失）+ 桌宠播「忙线」动作与气泡话术「弹幕太多，先攒一攒」。

**LV-3【P2】节目状态机不可视。**
证据：AGENTS.md §4 已吸收「节目状态机（打游戏↔点歌↔杂谈）」思想，但 UI 无当前节目展示。建议：导演台节目单卡（当前节目/切换原因/点歌队列）。

**LV-4【P3】点歌台是工程表单。**
证据：[song-console-panel.tsx](<apps/desktop-host/src/renderer/director/song-console-panel.tsx>) FormState 要求手填 songLicense/accompanimentLicense/lyricsLicense/voiceConsentSource/rvcModelPath 等十余授权字段（能力缺失如实显示，这点好）。建议：面向观众的点歌流程（标题/歌手 → 系统查授权台账与黑名单自动填 rights），工程字段收进高级折叠。

## 5. 维度④ 游戏自治场景

**GV-1【P1】「AI 正在替我按什么键」不可见。**
证据：[signature-widgets.tsx](<apps/desktop-host/src/renderer/director/v2/signature-widgets.tsx>) ControlOwnershipHud 三层租约完整，但游戏租约只有模式 pill，无在飞动作列表；[game-panel.tsx:772](<apps/desktop-host/src/renderer/director/game-panel.tsx>) 当前动作卡只有工具名+intent+三格指标；游戏内提示 HUD 默认关闭。泰拉瑞亚/DST 走物理键鼠租约后，「在飞动作」可见性直接决定接管是否来得及。建议：当前动作卡加执行进度（步骤/预期耗时/重试次数）；游戏租约行展开在飞动作；接管瞬间在飞动作清零并如实展示。

**GV-2【P2】预算耗尽没有闭环。**
证据：[token-meter.ts](<apps/desktop-host/src/main/token-meter.ts>) 只记账无闸门（主进程未找到 balance≤0 停止 autodrive 的逻辑）；[main.ts:795](<apps/desktop-host/src/renderer/pet-stage/main.ts>) starving→桌宠睡觉动作；侧栏 ≤15% 才变琥珀。建议：hungry(<15%) 通知+红点；starving(<5%) 安全暂停高级决策并告知用户（对齐 D-103，严禁静默降级规则机），HUD 显示「预算耗尽待投喂」。

**GV-3【P2】三游戏页面能力不对等。**
证据：[stardew-view.tsx](<apps/desktop-host/src/renderer/director/views/stardew-view.tsx>) 有监控+Mod 管理双 subtab，`ModsPanel` 仅 `activeGame==='stardew'` 渲染；terraria/dst 只有各自 monitor 面板。建议：「Mod 管理」升级为游戏无关的「游戏接入」页（MCP 状态/安装指引/端口），泰拉瑞亚/DST 接入时复用。

**GV-4【P3】启动引导好，启动后状态条过密。**
证据：stardew-view.tsx:228-350 工具栏约 15 个 pill（存档/语言/动作数/米价/BWF HUD/贴边/端口/形象同步×6/运行态）。建议：分「连接/形象/高级」三组，低频项折叠。

## 6. 维度⑤ 桌宠本体

**PB-1【P1】NC 素材徽标永久隐藏 + 直播场景无运行时阻断。**
证据：[main.ts:281-286](<apps/desktop-host/src/renderer/pet-stage/main.ts>) WebM host 的 `setDevBadge` 强制 `display:'none'`（D5 豁免注释：公开/商用前必须恢复）；而 livliv host 的同名方法（main.ts:1472-1475）仍会显示徽标——**同一语义两种行为**（10C 未对齐 D5）；[CURRENT.md 记录](<docs/v2/CURRENT.md#text=NC 公开直播限制只在导出层>)RT2D-A1 查明 NC 公开直播限制只在导出层；[DESIGN-SYSTEM](<docs/v2/DESIGN-SYSTEM.md#text=非商用素材进入商业发行或公开直播上下文时强制红色阻断确认按钮>) 要求公开直播上下文强制红色阻断。建议：徽标改为可配置（默认显示、本地私人模式可关）；开播检查单强制核对当前形象 licenseScope，NC→阻断确认；10D/10E 先对齐两个 host 行为。

**PB-2【P1】气泡可读性靠 8 轮点状补丁维持。**
证据：[ROADMAP P4-01](<docs/v2/ROADMAP.md#text=render-sweep>) 空气泡系列五笔（0.46px 半行/零宽字符/页码越界/无墨字符/render-sweep 兜底）+ 脸保护区约束；用户反馈「仍复现」，路线图自述 render-sweep 是兜底不是根因。用户可调项现状：[pet-stage-panel.tsx:284](<apps/desktop-host/src/renderer/director/pet-stage-panel.tsx>) 已有气泡字号滑杆 0.7–1.6×；停留时长/透明度无入口。建议：把「正文最小可视高度 ≥ 一整行」「页首必须有墨」前置为布局硬约束；补停留时长设置；`[bubble] empty-shell` 日志聚合为「气泡问题一键上报」。

**PB-3【P2】桌宠端「忙」状态不可见。**
证据：main.ts 有 workBusy/autodriveBusyUntil/巡逻/工作卡（≤4 张）；直播事件与游戏决策不改变桌宠表达。建议：头顶语义点四态（闲/忙/待命/睡），复用 SonarRing 语义色。

**PB-4【P2】穿透/命中是黑箱。**
证据：[alpha-probe.ts](<apps/desktop-host/src/renderer/pet-stage/alpha-probe.ts>) 像素级判定 + [hit-zones.ts](<apps/desktop-host/src/renderer/pet-stage/hit-zones.ts>) 脸保护区，但校验工具 headless-stage-inspector 是 E2E 专用；用户报障「点不动」无诊断出口。建议：右键菜单加「穿透诊断」模式（alpha 阈值/命中区/事件流）。

**PB-5【P3】拖拽甩抛机制齐备、无手感参数。**
证据：[drag-throw.ts](<apps/desktop-host/src/renderer/pet-stage/drag-throw.ts>) createGlide/createSlingshot/createThrow + 独立 spec；缩放有 prefs。建议：低优先，先按 AGENTS.md 口径做真机手感验收，不要凭空调参。

## 7. 矛盾与隐藏假设

数据 vs 数据：① 计费口径——token-meter.ts（1 粒=1 token）vs stardew-view.tsx「30 粒米 / 回执」硬编码，取更一手的 token-meter；② 动作数——「78 个可用动作」硬编码 vs pet-studio 动作清单 114 条（V2-P2-11L），两个数字都不是运行时读数；③ WebM host 隐藏徽标 vs livliv host 显示徽标（同名方法两行为）。假设 vs 假设：④ D5 豁免（2026-11-21，本地自用）与「NC 素材不进公开直播」红线共存——豁免早于直播功能，直播上线即冲突；⑤ 「生命中枢=角色先于功能总览」与「生命中枢=8 节工程堆叠」不自洽。数据 vs 文档：⑥ [DESIGN-SYSTEM §6.2](<docs/v2/DESIGN-SYSTEM.md#text=「生活」放>) 写生活组 3 项，sidebar 实际 4 项（点歌台），§五推荐 7 组实际 6 组——演进痕迹+文档滞后。时间维度：⑦ HUD 轮询——autoSnap 1s（注释自述人类抢占窗口 ≤1s 必须高频）但 v2Snapshot 5s，急停外的表情/模式切换可能延迟 5s 才可见，属演进中的不对称而非缺陷。

隐藏假设：用户会去「生命中枢」找开播按钮；「饭碗=token」隐喻自明无需燃烧率；「插件开关=导航开关」可持续扩展；NC 素材永远只在开发期使用；潮汐纸 IA（23 页/审批收件箱/settings）可以无限期欠账。

## 8. 优先级汇总

- **P1（12 条）**：IA-1、SV-1、SV-2、PB-1、PB-2、LV-1、LV-2、GV-1、IA-2、IA-4、IA-3、+开播前检查单（并入 IA-1 实施）。
- **P2（8 条）**：IA-5、SV-3、GV-2、GV-3、LV-3、LV-4、PB-3、PB-4。
- **P3（4 条）**：SV-4、GV-4、PB-5、及文档-代码 IA 口径同步。

## 9. 功能翻倍压力测试（落点推演）

真实抖音开播 → 现无落点（需 IA-1 导演台）；唱歌声源切换 → 点歌台已是工程表单（LV-4），唱歌编排无页面；跳舞动作编排 → 只在生命中枢 demo sing-and-dance（life-console-view.tsx:458-490），无编排界面；泰拉瑞亚/DST 接入 → seg-tabs 已预留、Mod 页不对等（GV-3）、在飞动作不可见（GV-1）被放大；社交平台代理 → 账号护栏埋在生命中枢 B3/B4（IA-2），审批收件箱（潮汐纸规划）未实现，pendingHandoffs 只有 HUD 一枚徽章；多桌宠/换装/角色包商店 → 商店无一级入口（IA-5）。结论：六条线中五条没有承重页面，翻倍前必须先还 IA-1/IA-2/IA-3 三笔债。

## 10. 所缺证据

真机观感（拖拽手感、气泡停留时长、亮色壁纸下透明窗可读性）全部 `[REAL-DEVICE]` 未做——路线图自述；潮汐纸 25 页原型只读了 SPEC.md 未逐页打开 HTML，live/home 页的信息层级未经眼；live-stream-hub 档位阈值与告警联动的后端能力未读源码（本轮只读 UI 侧）；obs-overlay 18780 `/obs` 真实渲染与 RT2D-A1「纯文字卡」结论的差异未实测。得到这四项后，PB-2/PB-5/LV-2 的优先级可能上移；其余结论方向不受影响。

---

**给你的操作提示**：把「完整分析正文」一节（自 `# Whale Isle 桌宠应用 UIUX 全面分析` 起）保存为 `artifacts/uiux-analysis.md` 即可；若下一轮会话授予写盘能力，我可以直接落盘并跑一次 deliver_file。
