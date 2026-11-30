# Whale Isle `[REAL-DEVICE]` 真机待验收盘点 — 按本机（Mac mini M4）条件三栏分类

- 生成：2026-11-30，工作区 `/Users/jiaqi/Documents/vibe/ai-vtuber-workbench-rt2d-audit`（分支 `feat/whale-isle-v2-p3-10b-rt2d-contracts` @ `bc1e798`）
- 数据源：`docs/VERIFY.md`（含末尾 38 个「待人类宿主真机验收项」小节）、`docs/v2/EVALUATION.md`、`docs/v2/evidence/REAL-DEVICE-CHECKLIST.md`（12 单积压，2026-11-26）、`docs/v2/evidence/OWNER-UNBLOCK-CHECKLIST.md`（2026-11-29）、`docs/v2/ROADMAP.md` 未完成工单、重点四份 `V2-P3-10B/10C/10D` + `V2-P2-12A-layered2d-proto.md`（12A 在 worktree `ai-vtuber-workbench-layered2d-p1`）。
- 方法：只读仓库与系统探测；未启动任何应用实例、未修改仓库文件（本报告除外）。

---

## 0. 本机实际条件（2026-11-30 实测）

| 项 | 实测结果 | 对验收的影响 |
| --- | --- | --- |
| 系统 / 硬件 | macOS 27.2.1（Build 26B131），Apple M4，32 GB，arm64，**单台 4K 显示器**（3840×2160） | 多显示器项无法本机做 |
| 运行实例 | **鲸屿实例正在运行**（从本 worktree `apps/desktop-host/dist` 启动，Electron 45.4.1，PID 组 61713+，使用真实 userData） | 单实例锁被占用：E2E / 重启类验收必须先协调退出窗口（12A 打磨轮 E2E 正因此未跑完） |
| 已装：星露谷 + SMAPI | Steam 版在 `~/Library/Application Support/Steam/steamapps/common/Stardew Valley`；SMAPI 4.5.2；`Contents/MacOS/Mods/` 实测有 **BlindWhaleFarmer、WhaleIsleAvatar、ConsoleCommands、SaveBackup**（无 stardew-mcp-mod；BWF 自带 MCP） | A 类星露谷大项全部可测 |
| 星露谷存档 | `泡泡湾_454908853`（soak 用）、`qi的_451149533` | soak/目视可直接用 |
| 游戏：泰拉瑞亚 / tModLoader / DST | Terraria + tModLoader 已装；`terraria-bridge.tmod` 已打包进 tModLoader Mods（2026-11-22，未真机加载）；DST + Dedicated Server 已装，**cluster_token.txt 已存在**（`~/Documents/Klei/DoNotStarveTogether/`） | 泰拉/DST 项只差启动验证 |
| OBS / Blender | OBS 33.0.3（`/Applications/OBS.app`）；Blender 5.3.0；**BlackHole 未装**（HAL 只有 Oray/Parrot/ToDesk 远控声卡）；**pdftotext（poppler）未装** | OBS 画面侧可测、音频路由需装 BlackHole；知识 PDF 导入需装 poppler |
| CLI 工具（登录 shell） | pnpm（volta）、node（volta）、uv（`~/.local/bin`）、**ffmpeg 9.1 + ffprobe**、whisper.cpp 全家（Metal/BLAS）、luac 5.5、git；**dotnet SDK 在 `~/.dotnet`**；docker 无 | C# 补丁/模组可本机构建；媒体管线全通 |
| 模型权重 | `~/WhaleIsle/models/whisper/ggml-base.bin`（148 MB，ECO-22 已用） | ASR 已闭环，无待验项 |
| SVS/SVC 仓库 | `~/Documents/vibe/{GPT-SoVITS, CosyVoice}` 存在 | 唱歌 Worker 可本机部署（需授权素材） |
| 已装 App | 鲸屿 Whale Isle.app（0.1.0）+ Preview.app（0.2.0-dev.2，`~/Applications`）、微信、豆包（Doubao/豆包浏览器）、Codex、Claude、Kimi、ChatGPT、Gemini、Ollama、QQ/网易音乐、剪映 | 观感/听感/抖音只读可本机做 |
| userData（`~/Library/Application Support/Whale Isle/`） | `voiceEngineTier="commercial_default"`、`voiceCommercialProvider="mimo-tts-voicedesign"`、OpenRouter gemini-tts、`douyin-browser-profile/`（**抖音登录态 2026-11-27 已在本机 profile 确认**，P3-04I 证据）、`provider-vault.json`、`friendship.sqlite`、`stardew-isolated/` 等 | 云 TTS 主线已配置；抖音 L1 只读可本机续测 |
| ⚠️ 配置陷阱 | userData `mcp-endpoints.json` 写的端点是 `http://127.0.0.1:18080/mcp`，**BWF 实际端口是 18088**（T-M6-67 实测、REAL-DEVICE-CHECKLIST E2 均标注） | 连接类验收先修这个端点，否则误报「不可达」 |

---

## A. 本机现在就能测（条件齐备；多数需 owner 亲手操作/观感，或协调运行实例窗口）

| # | 来源工单 | 验收项 | 怎么测 | 证据锚点 |
| --- | --- | --- | --- | --- |
| A1 | V2-P1-06 / T-M6-73 / V2-P4-01 | **游戏内物理 F7 接管 + 中控台/托盘/桌宠右键三处开关同步；13 项控制语义剩余 8 条逐项实按**（Stop/Pause/Resume 等）。BWF `playerInControl` 补丁 2026-11-25 已真机安装（远程设置已验，唯独没实按过 F7） | SMAPI 启动 → `load_save 泡泡湾` → 启动自驾 → 游戏内实按 F7 → `get_state` 首行应现【玩家接管中】→ 中控台/托盘同步点亮 → 逐项点按 8 条语义看执行层真停 | [P1-stardew-ai-first](../../ai-vtuber-workbench-rt2d-audit/docs/v2/evidence/P1-stardew-ai-first-verification.md)、[VERIFY M8 表](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |
| A2 | V2-P4-01（第 3~34 笔一致记录） | **形象 Mod 游戏内人类目视**——唯一阻塞 P4-01 收口的项。MeasureBody 放大 11–16%、素材出墨 85.9–89.8% 已验，就差人眼进游戏看 | 进游戏（WhaleIsleAvatar 0.4.0-dev.1 已装）看身高/上下走/贴边，放大截图对照；顺手补「上下走录像抽帧」 | [P4-01-two-season-final §21/§22](../../ai-vtuber-workbench-rt2d-audit/docs/v2/evidence/P4-01-two-season-final.md) |
| A3 | V2-P4-01 / V2-P2-01 / ECO-01 / 11X·Y·AF | **多日真机浸泡**：soak `--days 2 --llm`（T-M6-70/72 终验收）+ ECO-01 三处提示层补丁真机复验 + 攻略闭环多日（StrategyNotebook 置信度涨跌、复盘被引用）+ **观察模型是否真的写 `[花活:类别]` 标记**（11X/Y/AF 最大的未验面）。LLM 主脑 deepseek-official 真机 `llmReady=true` 已验 | `pnpm soak:real -- --days 2 --llm --endpoint http://127.0.0.1:18088/mcp`（注意 18088），桌宠在场观察气泡/回执/花活 | [REAL-DEVICE-CHECKLIST §1](../../ai-vtuber-workbench-rt2d-audit/docs/v2/evidence/REAL-DEVICE-CHECKLIST.md)、[V2-P2-11Y §6](../../ai-vtuber-workbench-rt2d-audit/docs/v2/evidence/V2-P2-11Y-ambient-throttle.md) |
| A4 | T-M6-68 | **真机现场包 → 转换 → 红 → 修 → 绿**整条链路（工具齐备，一直没跑通一次） | soak 捕获/人为制造一次卡死 → `pack-to-scenario.ts` 转换 → 补 `expect` → 未修复代码确认变红 → 修复转绿 → 登记 STARDEW-STUCK-LEDGER | [VERIFY M8 表](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |
| A5 | V2-P2-12A | **小星分层 2D 原型 owner 目视验收**（闭眼贴片自然度/视差幅度/呼吸可感知，二次反馈修复 + 打磨轮之后）+ **补跑被单实例锁挡住的打磨轮 E2E** | 先退出当前运行实例（PID 组 61713），`pnpm exec vitest run --config artifacts/vitest.e2e.config.mts`（layered2d-p1 worktree），再 owner 看片 | [12A §5d/§6](../../ai-vtuber-workbench-layered2d-p1/docs/v2/evidence/V2-P2-12A-layered2d-proto.md) |
| A6 | V2-P3-10C/10D | **LivLiv 渲染器真机面（本机就是目标机 M4）**：透明边缘目检、双桌宠上下文竞争、桌宠+星露谷/OBS 同开、contextLost 重建窗口期「角色消失 1.2s」过渡是否可接受（owner 定夺）、省电 pause/resume CPU 实测降幅 | 需 owner 的本地白名单 `d03ft.livliv` 模型仍在（10C E2E 用同一份）；双开桌宠窗 + 游戏同开观察帧率/黑帧 | [10C §6.2](../../ai-vtuber-workbench-rt2d-audit/docs/v2/evidence/V2-P3-10C-livliv-renderer-poc.md)、[10D §5](../../ai-vtuber-workbench-rt2d-audit/docs/v2/evidence/V2-P3-10D-livliv-lifecycle.md) |
| A7 | M1 里程碑表 | **桌面手感/观感组**：OS 级点击穿透与拖拽手感、输入「大肥鱼」看瞬间喷水破防+`<think>` 内心戏气泡、气泡长文本观感、DEV-ASSET-ONLY 水印位置（反射闭环 AI 已 CDP 验过，观感归人） | 桌面亲手拖/点/打字 | [VERIFY M1 行](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |
| A8 | V2-P1-02 / M2 里程碑 | **语音听感组**：说话+BGM 同时播放鸭降不破音；8 秒内对桌宠重复同一句话看气泡立即收起；B 级表演三档（调皮/傲娇/撒娇）是否「够外放」（音色工坊 A/C 强度可切）；MiMo `(唱歌)` 前缀人工听感 | 真实 userData 实例（voiceEngineTier=commercial_default 已配 MiMo）+ 工坊页签 | [VERIFY 语音中心待验收表](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |
| A9 | ECO-15 | **氛围放行门观感（核验清单 A 节）**：空闲 30s 触发氛围、深夜安静窗不弹、剧本中氛围不抢台、交互后冷却不播 | 空闲挂机 30 分钟观察 + 深夜窗口复核 | [ECO-15 证据](../../ai-vtuber-workbench-rt2d-audit/docs/v2/evidence/ECO-15-ambient-gate.md) |
| A10 | V2-P2-10 / PET-DUPE-GUARD / 品牌升级 | **重启观感组**：启动日志无 `pet:sleep-status No handler registered`；重启后只剩一只主宠不重影；Dock 图标/菜单栏名/侧栏小鱼标记辨识度 | 正常重启实例看日志与桌面 | [VERIFY 各行](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |
| A11 | T-M6-62 | 像素形象后续（本机部分）：斧头/镐子挥动帧、表情气泡逐帧截图（当时存档背包无工具未测） | 存档里拿工具后复测 + 截图 | [VERIFY T-M6-62 三轮](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |
| A12 | T-M6-58 / T-M6-65⑥ | **真实 CLI 钩子触发**：Claude Code/Codex（本机已装）点「一键安装」→ CLI 真跑一次工具调用 → 工坊 Tab 4 出现会话与计数；卸载后其他钩子不受损；「日志监听」来源徽标与工具数不双计 | 本机真实 CLI 会话触发 | [VERIFY T-M6-58 行](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |
| A13 | V2-P4-05 | **Preview.app（0.2.0-dev.2，已在 ~/Applications）安装副本**：真实音频播放端到端、OS 输入端到端注入（helper permission 已 granted，只差实跑）、真实星露谷启动、真实抖音只读（登录态在本机 profile）、OBS overlay 接入（画面侧链路 2026-11-26 已通） | `WHALE_USER_DATA_DIR` 独立副本启动 → 逐项跑 | [PREVIEW-BUILD 证据](../../ai-vtuber-workbench-rt2d-audit/docs/v2/evidence/PREVIEW-BUILD-e4019f3-verification.md)、[P3-02 证据](../../ai-vtuber-workbench-rt2d-audit/docs/v2/evidence/P3-02-obs-local-closure-verification.md) |
| A14 | T-M6-24/25 | 三游戏连接引导复验（星露谷 2026-11-23 已过）：未启动时琥珀引导条、断开回落 offline；**顺手修正 userData 端点 18080→18088** | 启停游戏看引导条状态机 | [VERIFY M8 表 T-M6-25](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |
| A15 | V2-P3-04G/H/I/K | **抖音 L1 本机长跑**：登录态已在本机（P3-04I 扫码 2026-11-27）；剩「多日自动 tick 浸泡」「生活页按钮 owner 亲自点」「真实验证码/风控出现时的停止体感」 | 生活页开关打开 → 多日观察（每日 ≤2 次/≤30 分钟/00–08 禁发）；风控页 owner 亲手处理 | [VERIFY 抖音批次](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |
| A16 | V2-P2-11C~Z 全系 + 11D/11E + ECO-06 | **工坊面板人眼验收大集合**（约 20 个小节的「没人眼看」项）：版式/文案/交互、动画观感与脚底对齐、节流 120s 手感、114 项清单 19 项逐项确认（Owner 拍板）、睡眠三段衔接是否穿帮 + 「入睡被打断不播 end」专项、ECO-06 资产页篡改注入点验 | 逐页签点开 + owner 看片/拍板 | [VERIFY 11 系列各节](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |
| A17 | T-M6-38/39/63~65 | **多桌宠与陪伴真机（本机部分）**：2–3 只桌宠窗拖拽/缩放/穿透互不影响、发言串行不叠音、音色按角色区分、黑板任务与真实位置一致、@点名/@全队/求助接力（单游戏实例内）；分区点击/巡逻/峰谷换装的未复核项 | 单机多窗即可测；「两个真实游戏实例」部分归 C3 | [VERIFY M8 表](../../ai-vtuber-workbench-rt2d-audit/docs/VERIFY.md) |

**小计：17 项**。前置提醒：A3/A5/A13 需要先与当前运行实例协调窗口；A14 顺手修端点 18080→18088。

## B. 本机可测，但需先配置/安装（列出缺口与大致成本）

| # | 来源工单 | 验收项 | 缺什么 / 怎么补 | 成本估计 |
| --- | --- | --- | --- | --- |
| B1 | V2-P3-02 / M4 | **把 app 声音接进 OBS（音频路由）**——P3-02 已明确：画面侧已通，音频侧卡 TCC 授权 + 无虚拟声卡 | `brew install blackhole-2ch` + OBS「屏幕/系统音频」TCC 授权 + owner 决定节目场景构成 | 驱动安装 10 分钟 + 重启；场景构成 owner 内容决策 |
| B2 | T-M7-T1~T6 / T-M6-25③ | **泰拉瑞亚真机加载**：`terraria-bridge.tmod` 已在 tModLoader Mods（2026-11-22 编译过），从未真机加载 | 启动 tModLoader 启用 mod → `curl 127.0.0.1:18090/health /state`；要改代码时 `~/.dotnet` SDK 可重建 | 0.5 天（含 1.4.4.9 API 实况校正风险） |
| B3 | T-M7-D1~D5 / T-M6-40/41 | **DST 真机**：专用服已装 + sidecar 18100 冒烟过 + **cluster_token.txt 已存在**；从未起过真机专用服 | 人类起专用服 + 客户端 localhost 加入 + dst-bridge mod 部署；多 Agent 再配受控 UserID | 1 天；token 已有（无需再申请） |
| B4 | V2-P2-08 / P2-09 | **联机（本机分屏部分）**：P2-09 审计确认硬阻塞是 BWF 进程级单例（代码缺口），方案 D = BWF 分屏感知补丁 | `mods/bwf-patches/<date>-split-screen-routing.patch` + `dotnet build`（本机可做）→ 分屏 farmhand：AI 种地/人类走路两路回执不串 | 1–2 天（C# 改动 + 真机双屏角色验证） |
| B5 | V2-P3-01 / V2-P3-07 | **唱歌 SVS/SVC**：`probeBackends()` 返回 worker_svs/worker_svc、授权歌曲 LRC 对齐听感 | 部署 SVS/SVC Worker（GPT-SoVITS/CosyVoice 仓库已在 `~/Documents/vibe`，uv 已装）；**RVC 真唱闭环需 owner 授权干声/.pth**（儿童声线素材有监护授权的法律硬边界，不可绕过） | 部署半天起；素材到位是 owner 动作 |
| B6 | V2-P2-05 / V2-P3-01 | **Live2D/VRM 渲染**：真实 `.moc3` 渲染切换、VRM 画布帧率、desktop-2d→live2d→vrm-3d→obs-stage 连续性 | 缺合法模型资产（E7：Live2D `.moc3` + VRM 各一，许可证须登记 AssetRegistry）；Blender 已装但 VRM 插件未验 | 资产获取为主要成本（授权/自制） |
| B7 | V2-P1-03 | **额度矩阵真实 Key**：Kimi `balance`、MiniMax Coding Plan `remains`（5h 窗口/重置）解析 | 把 Key 放进 OS 钥匙串/凭据库（MiniMax TTS Key 已有，Coding Plan Key 未知；MiniMax 额度已耗尽——探针照样能验证「用尽态解析正确」） | owner 填 Key 10 分钟 |
| B8 | V2-P2-02 / V2-P2-03 | **插件 harness 与生图**：Pi / OpenHands 安装登录后各真跑一次升级 `verifiedStatus`（Codex 已装、OpenCode Go 已真机验过）；生图 OpenAI/Gemini Key 批量出图+候选区审核 | `codex login` 已可用（T-M6-61 免 Key 路线已真机通过）；补装 Pi/OpenHands；填生图 Key | 各 0.5 天内 |
| B9 | V2-P2-04 | **Blender 无头后处理→VRM 导出→`inspectGlbOrVrm` 质检** | Blender 5.3 已装，缺 VRM add-on（E8 注明未验证）+ 一个模型 | 0.5–1 天 |
| B10 | PACK 02 本地材料解析 | **PDF 知识导入**走真实 `pdftotext`（本机现无 poppler；门禁已改为显式注入路径才绿） | `brew install poppler` | 5 分钟 |
| B11 | OWNER-UNBLOCK §3 | **Envoy（可选）**：epub/docx/扫描版 OCR 场景；`.md/.txt/.pdf` 已由本地解析器覆盖 | 装 Envoy（Apache-2.0 外部进程）+ owner 授权材料放 `~/WhaleIsle/knowledge-materials/owner-authorized/` | 可选；不装不阻塞现有项 |
| B12 | V2-P3-10D §5.1 | **真 GPU 驱动重置**（区别于已测的 `WEBGL_lose_context` 注入）：重建后透明边缘是否闪黑帧 | 无法主动触发驱动重置；只能双桌宠+游戏+OBS 长跑压力间接观察 | 低成本尝试，结果不保证 |
| B13 | V2-P2-11J/K/L/H | **外部平台产物跑本机导入管线**：拿到 owner 从豆包/Flow/即梦/PixVerse 下载的真实产物文件后，走「探测→抠像→归一化→转码→alpha 实测→注册→预览」全链（平台端生成本身归 C6） | owner 提供 4 个平台各 1 条真实产物（顺带取证平台默认下载名，供 11R） | 每平台一次生成（消耗 owner 额度） |

**小计：13 项**。

## C. 本机测不了（外部账号 / 其他机器 / 真实平台 / 外部依赖）

| # | 来源工单 | 缺什么 | 去哪测 |
| --- | --- | --- | --- |
| C1 | M4 / V2-P3-02 / V2-P3-02A / T-M6-37 | **真实直播平台收流与开播**：测试直播间权限（抖音/B站/YouTube 弹幕、礼物、关注、风控）；E9 审核周期最长 | owner 在抖音开放平台/开播入口申请测试直播间（建议最先提交），或借已授权直播间实测 |
| C2 | T-M6-60/63/64/65、V2-P1-02、V2-P4-05、10C、T-M6-62、V2-P4-01 | **Windows x64 全系**：SAPI 语音、Win11 托盘/层级/DPI、Windows 安装包、Win11+RX6600XT 显卡矩阵、联机远端外观 | 需一台 Windows 机器（任一台即可批量清账） |
| C3 | V2-P2-08 / V2-P5-02 / T-M6-38「两个真实游戏实例」 | **双端联机证据**：断线重连、跨端外观差异、双 Steam 账号 | 第二 Steam 账号或第二台机器（E3） |
| C4 | T-M6-23 | **多显示器**：拖拽/甩抛不落屏幕间隙、断屏恢复、异构 DPI | 本机实测仅 1 台 4K；需第二块显示器 |
| C5 | V2-P4-05 | **Apple 签名/公证**：Developer ID + notarization | Apple Developer 账号（$99/年） |
| C6 | V2-P2-11H/I/M/N/Q/L | **豆包 / Google Flow / 即梦 / PixVerse 真实平台面**：出图效果、参考图「只锁身份不锁动作」支持度、ToS/商用权/AI 标识人工核对、免费额度以账号页面为准、平台默认下载名取证 | owner 账号在平台网页端逐平台跑（外部账号仅 owner 有） |
| C7 | V2-P2-11 全系总闸 | **视频生成 Provider 指定**：需 owner 指定已授权 API/凭据/首期预算上限；指定前不得批量消耗付费额度；P/Q 的真实批量提交路径不存在（零 Provider 适配器） | owner 决策 + 凭据；随后才谈本机/平台批量 |
| C8 | V2-P2-11E/F/J/K/L | **小星 114 份 WebM 资产**：尚不存在——依赖 C6/C7 生产链；睡眠三段「小星清单三段」同卡此 | 先解 C6/C7，再走 11 系列生成管线 |
| C9 | V2-P1-07 | **Electron 46 stable**（插件 net 拦截闭环）：上游只有 alpha/nightly，owner 拍板等 stable | 等 Electron 46 stable 发布后本机升级 + async safeStorage 迁移 |
| C10 | T-M6-13 修复批 | **zen/OpenCode 付费档**：402 余额不足；充值后复验「付费档放行」 | owner 在 OpenCode Console 充值后本机复测（本机可测，卡在账单动作） |

**小计：10 项**。

---

## 最重要的 5 条「测不了但影响最大」

1. **真实直播平台收流与开播（C1）**——M4 直播与切片、V2-P3-02/02A 的弹幕/礼物/记仇/点歌/OBS 开播全链是产品核心场景，全部卡在测试直播间权限；且申请审核周期最长，**应最先提交**。
2. **Windows x64 全系（C2）**——跨平台承诺（宪章 §1 明列 Windows x64）的语音、托盘、DPI、安装包、显卡矩阵全悬空；一台机器可批量清账，涉及工单最多。
3. **四平台视频/图片生成账号 + Provider 指定（C6/C7→C8）**——V2-P2-11 整条动画资产生产链（提示词→平台出图→导入→注册→预览）的真实平台面与小星 114 份资产全部卡在 owner 账号与预算决策；这是角色动画管线的源头。
4. **第二 Steam 账号/第二台机器（C3）**——CoopRuntime v1（P2-08）的「双端」验收与后续跨设备协作无法收口；本机分屏补丁路线（B4）只能覆盖一部分。
5. **Apple 签名/公证 + Electron 46 stable（C5/C9）**——一次外部动作分别解锁「发行可信度」与「插件 net 沙箱闭环（P1-07）」，都是发行线与安全线的闸门。

## 待证项 / 建议下一步

- **端口陷阱**：userData `mcp-endpoints.json` 仍是 18080，而 BWF 实际 18088——所有 A 类连接验收前先确认该值（一处 JSON 编辑，建议顺手修并回填证据）。
- **运行实例窗口**：当前实例占单例锁；建议按 ECO-17 的经验排「受控窗口」（退出实例 → 跑 A5/A13 的 E2E/安装副本 → 重启），一次窗口可清多个 A 项。
- **Key 盘点**：MiniMax TTS/DeepSeek/OpenRouter/MiMo 已实测可用；Kimi、MiniMax Coding Plan、生图 OpenAI/Gemini 的 Key 在不在 vault 未逐一核实（本审计不读凭据内容）——B7/B8 前先在语音中心/服务商页看掩码卡即可确认。
- 未纳入盘点：RT2D 后续工单（10E–10M，未开工/部分 BLOCKED）、`V2-P4-05` 商用素材清源（owner 口径推后）——它们当前不产生「真机待验收」行。
