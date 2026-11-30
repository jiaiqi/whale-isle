# V2-P5-UIUX-01 — 用户任务书（2026-11-30）：整体功能分析 / 真机测试 / UIUX 分析与优化实施

- 分支：`feat/whale-isle-v2-uiux-sentinel`（基线 `feat/whale-isle-v2` @ `fa38009`，独立于 RT2D 10A–10D 票链）
- 状态：`DONE`（纯中控台 UI + 单测 + 回环 E2E，不涉及真实游戏/直播/硬件面 → 不触发 7 态限制；但见「诚实边界」）

## 0. 决策声明（开工前，AGENTS.md §2.1）

- **采用**：① 「无进展哨兵」（SV-1）做成纯渲染层派生状态——数据源只用 autodrive 真实事件流（receipt/decision/watchdog），事件到达打墙钟戳（游戏内 clock 会暂停不可用），不扩契约、不新增 IPC、不做预测；呈现为 ControlOwnershipHud 常驻胶囊（ok 绿/quiet 琥珀/stuck 红），点击跳生命中枢时间线。② 「直播导演台」（IA-1/LV-1）新增一级页：开播控制 + 开播前检查单 + 节目实况 + 弹幕流水 + 事故横幅，全部只读既有 `v2LiveSnapshot`/`v2LiveSessionStart/End` 契约；真实平台（douyin_dyhub/bilibili_open/youtube_live）如实标「待接线」，不放假按钮；「规划中」区（节目状态机/唱歌/跳舞/社交代理/真实推流）明确标注未实现——结合未来六条功能线预留归宿但绝不伪造能力。③ stardew-view 两处硬编码虚假指标（「78 个可用动作」「30 粒米/回执」）按「零虚假指标」红线改为诚实表述。
- **不采用**：改后端 watchdog/预算闸（GV-2 属行为变更，另行工单）；拆生命中枢巨页（IA-2，牵 12 域/额度/记忆等 8 节，>8 文件红线，另立工单）；动 pet-stage 的 D5 徽标豁免与 RT2D 渲染线（审查报告 P1×3 属 RT2D 10C/10D 修复面，不混票）；新增任何 Zod 契约（快照既有字段已够）。
- **验证路径与预算**：typecheck + director 目录 spec + 全量 `pnpm verify:gate`（9 过/0 跳过）；失败回退 = 分支整体 revert（单分支独立、未合回）。

## 1. 变更清单（8 个业务源码文件，恰在上限）

1. `apps/desktop-host/src/renderer/director/v2/progress-sentinel.ts`（新）：`ProgressMarks`/`applyProgressEvent`/`evaluateProgress` + 阈值常量（QUIET 20min / STUCK 45min / 连续失败 ≥5）。ECO-01 口径：**只有 `effect==='verified-change'`（或无 effect 的 COMPLETED）才算世界真实推进**；`already-satisfied/not-applicable/no-effect/unknown` 只证明管线活着，不算推进、也不算失败（但任何 COMPLETED 都把连续失败数归零）。
2. `apps/desktop-host/src/renderer/director/v2/progress-sentinel.spec.ts`（新）：11 例，含「27 心跳 0 动作」形态（ROADMAP 春16 真实事故）、有动作但从未确认推进、连续失败阈值、纯派生不改入参。
3. `apps/desktop-host/src/renderer/director/v2/progress-sentinel-pill.tsx`（新）：HUD 胶囊，idle 不渲染；`data-v2-progress-sentinel` 可观测位。
4. `apps/desktop-host/src/renderer/director/v2/signature-widgets.tsx`：`ControlOwnershipHud` 增可选 `progressSlot`（插在托管 pill 旁）。
5. `apps/desktop-host/src/renderer/director/App.tsx`：marks ref + 5s 重评估 effect（running 变化即评一次）；hydrate 时**不伪造历史墙钟戳**（只从当前时刻重新起算并如实注释）；autodriveStart 成功重置 marks；isTabEnabled 常驻白名单加 `live`（IA-4 教训：新页面不得默认不可见）；`tab === 'live'` 路由。
6. `apps/desktop-host/src/renderer/director/shell/sidebar.tsx`：Tab 类型 + 「生活」组首位新增「直播间」；原「直播与 OBS」改名「OBS 挂件」（职责：透明挂件源/预演）。
7. `apps/desktop-host/src/renderer/director/views/live-show-view.tsx`（新）：直播导演台（详见 §3）。
8. `apps/desktop-host/src/renderer/director/views/stardew-view.tsx`：「78 个可用动作」→「动作白名单 78 项（静态）」（title 注明非运行时读数）；「30 粒米 / 回执」→「按 Token 计费 · 余额见侧栏饭碗」（token-meter 实为 1 粒=1 token，且每次回执消耗不同，原 pill 与计费口径矛盾）。

## 2. 真实测试抓到的自家缺陷（记录）

- 单测首跑 1 红：「COMPLETED + effect='already-satisfied'」被误计入「世界推进」——正是 ECO-01 要区分的「改了界面 ≠ 游戏世界推进」；修正判定后 11/11 绿。这条证明哨兵的语义必须钉在 effect 上而不是 status 上。

## 3. 直播导演台设计要点（未来功能线考虑）

- 事故横幅（LV-2）：只在真实异常时出现——急停锁定（红）/ 连接降级 / 护栏拦截数>0 / `realPlatformVerified=false` 且非本地回放（琥珀）；不渲染装饰性告警。
- 开播控制：本地回放会话（沿用 `[SIMULATION]` 徽章口径）+ 下播归档摘要 toast；三个真实平台灰 pill「待接线」（title 说明接入前不提供按钮）。
- 开播前检查单 4 项：OBS 源（跳 obs 页）/ 形象许可核对（跳 assets 页；NC 素材禁商用直播提醒）/ 互动护栏（读真实 `engagement.config.enabled` 与全局间隔）/ 点歌授权（跳 song 页）。
- 节目实况：表情/在唱歌曲/歌词帧/点歌队列（含被拒数与授权未过标记）/礼物答谢（连击合并文本）/互动榜单前三与点赞数。
- 「接下来（按路线图，全部未实现）」灰卡 6 项：节目状态机、唱歌 SVS/RVC、跳舞编排、社交平台浏览代理（抖音/小红书）、真实平台推流与弹幕直连、开播数据复盘——每项一句话写现状，为功能翻倍预留 IA 归宿（分析师压力测试结论：六条线中五条现无承重页面）。

## 4. 验证记录

- `pnpm typecheck` 零错误；director 目录 vitest 5 文件 37 例全绿（含新哨兵 11 例）；全量 `pnpm verify:gate` **9 过 / 0 跳过 / 0 待接线**（Gate 1 tsc+dependency-cruiser+ruff/mypy+desktop-host 四入口 build+死代码 0；Gate 2 license 1560 文件 0 违规+audit 0 high；Gate 3 vitest+pytest 全绿；Gate 4 回环 0.4s）。
- 未声称任何真机验证：本轮 UI 改动**未启动真实 Electron 人工目视**（build 通过=编译级证据）。

## 5. 本轮三份盘点报告（归档副本）

- `2026-11-30-taskbook-review-code-issues.md`：代码审查（P0 无；P1×3：webm play() 绕过 clipQueue 竞态 / 跨渲染器切换先拆旧后播新失败保旧不成立 / livliv load() 无世代守卫；P2×15 + 安全专项结论）——**属 RT2D 10C/10D 修复面，未在本票改动**。
- `2026-11-30-taskbook-uiux-analysis.md`：UIUX 全面分析（P1×12/P2×8/P3×4，IA 压力测试：六条未来功能线中五条无承重页面）——本票实施其中 SV-1、IA-1+LV-1、IA-4（部分）、SV-2（部分），其余留后续。
- `2026-11-30-taskbook-real-device-inventory.md`：真机可测性盘点（本机可测 17 / 需配置 13 / 测不了 10；含本机条件实测与两个执行陷阱：单实例锁、mcp-endpoints 18080→18088）。

**派发史（如实记录）**：代码审查曾首次派发（job `ENC6RY0dsvEK9KRbUvhqAA`）因 agentId 拼写错误直接失败，**未启动、零产出**；同一范围当轮用正确 ID 重派（job `hTBGFGziZNxtz_SQq5qT4w`）并成功完成——上列 review-code-issues.md 即其产物，范围覆盖 ① 线（rt2d-audit：pet-renderer 7 个焦点文件全文 + pet-stage main.ts 2408 行 + realtime-performance.ts + alpha-probe.ts）与 ② 线（layered2d-p1：pose-live.ts / live-puppet.ts / manifest-proto.json / E2E spec 全文 + main.ts 接线段 + 证据文档）；② 线的 git log 核对因子代理无 shell，改用 12A 证据 §4 交付物清单与实际文件逐一相符（报告中已注明）。无未覆盖范围。另：分析师与规划师两个子代理会话未授予写盘工具，报告正文由主会话代为落盘归档（内容未改动，仅截取正文段）。

## 6. 诚实边界

1. 新页面/新胶囊**未经真机目视**——owner 打开中控台核对观感（哨兵胶囊只在托管运行时出现；导演台侧栏「生活 → 直播间」）。
2. 哨兵阈值（20/45min、连续失败 5）是启发式，未经真实长跑校准；哨兵只提示不自动停机（急停仍在 F8/HUD）。
3. 历史事件无墙钟戳，hydrate 后哨兵从零起算——重启中控台会短暂「忘记」之前的无进展时长（设计取舍，不伪造）。
4. stardew-view「78 项白名单」按 REFERENCE 记录为静态数量，未在运行时清点。
5. 审查 P1×3 未修（另立 RT2D 修复工单）；IA-2 巨页拆分、GV-1 在飞动作、GV-2 预算闸、PB-1 D5 徽标对齐等 P1 未在本票范围。
6. 真机测试（livliv 渲染/CPU/ prefs 还原）是在 rt2d-audit worktree 构建（`bc1e798`）上做的，见 §5 第三份报告与本文件同目录的会话记录。
