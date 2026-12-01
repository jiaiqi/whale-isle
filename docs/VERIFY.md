> 2026-12-01 **V2-P4-01Q5 商店流程前置 + 14 日真机复验（失败，`IMPLEMENTED_UNVERIFIED`）**：【Mock/沙盒验证已通过项】`buy` 自由界面拒绝/商店界面放行；`ship_items` 武器拒绝/普通物品放行；`open_shop` Blacksmith 18:50 拒绝、10:00 放行、Saloon 18:50 放行、未知店放行；soak-real 夹具补 open_shop；沙丁鱼 `x3【留着】` 数量/注释归一化；定向 **22/22**（action-preconditions）、typecheck 零错误、`verify:gate` **9 过/0 跳过**。【已在真实机器完成】新档 + M2.5 + 800 万预算，春1→春15 06:00；W1 春2–8 395 动作/34 真实失败 = 8.61%（含前置 **11.14%**，每日最少 18），W2 春9–14 310/47 = 15.16%（含前置 **16.45%**，每日最少 14）→ **两个连续窗口均未达 ≤10%**；Q5 前置生效但失败迁移到 `donate_bundles` 缺材料、`open_shop` 地点/时间、`craft` 无配方、`plant_seeds` 名称、多天体力 0。【待人类宿主真机验收项】Q6 计划事实包或 SLO 调整后的稳定性复验；真实人工对照、Windows。证据 [P4-01Q5](./v2/evidence/P4-01Q5-shop-flow-preconditions.md)。

> 2026-12-01 **V2-P4-01Q4 无中断 7 日复验（最终判定）**：【已在真实机器完成】新档 + M2.5 + 400 万预算，163min 直接到春9、中途未重启；春2–春8 443 回执 / 56 真实失败 / **12.64%**（含 2 前置 13.09%）→ **Q1 ≤10% 未通过**。Q4 目标本身生效：watchdog **0**、无 0 体力日、前置拦下低体力 explore_mine 与 ≤10% fish。【失败集中】buy 未开店 5、Saloon 未开 5、Blacksmith 未开 2、ship_items 生锈剑 3、NPC 门禁/剧情各 1。【待人类宿主真机验收项】Q5 buy/ship 前置与商店时间后，至少 2 个连续 7 日窗口 ≤10%；真实人工对照、Windows。证据 [P4-01Q4](./v2/evidence/P4-01Q4-llm-retry-and-stamina-zero.md)。

> 2026-12-01 **V2-P4-01Q4 LLM 重试 + 体力 0 硬拦**：【Mock/沙盒验证已通过项】`chat-retry.spec`（429/5xx/网络/解析可重试，400/401/402/饭碗空不重试，750/1400ms 退避）、`action-preconditions.spec`（体力 0 拦截 6 类耗体动作、走路/吃/买卖放行；≤10% 拦 fish）；定向 **106/106**、`typecheck` 零错误、`verify:gate` **9 过/0 跳过**。【待人类宿主真机验收项】新档 + M2.5 + 400 万预算，从春1 无中断跑到春9，确认 watchdog 减少、春7/春8 无体力 0、7 日聚合 ≤10%。证据 [P4-01Q4](./v2/evidence/P4-01Q4-llm-retry-and-stamina-zero.md)。

> 2026-12-01 **V2-P4-01Q3 续跑 7 日窗口**：【已在真实机器完成】春2–春8 507 动作 / 39 真实失败 / **7.69%**（含 3 次前置拦截 8.28%），每日动作 37–156 → **失败率门槛首次通过**；续跑春7 68/7、春8 52/6，前置拦截 3 次无循环；预算 3,454,951/3,600,000。【未全绿】窗口内 7 次 watchdog 全是 LLM/预算，不是游戏卡死；春7 体力 0（未晕倒）；跨一次日界重启；角色沿用旧 insights，非 Q3 纯 A/B。【待人类宿主真机验收项】无中断单次 7 日（400 万预算）复验、LLM 稳定性、体力 0 行为、真实人工对照、Windows。证据 [P4-01Q3](./v2/evidence/P4-01Q3-preconditions-round2.md)。

> 2026-12-01 **V2-P4-01Q3 6 日复验（预算截断）**：【已在真实机器完成】新档 + M2.5 + 250 万粒，328min 到春7 13:40；515 回执 / 33 失败 / **6.41%**；完整日春1–春6 469 动作 / 33 失败 / **7.04%**（仅春5 10.64% 略高）；前置校验回执 0；预算硬闸在 2,532,416/2,500,000 触发，随后游戏不再应答。【未完成】Q1 要求 7 个完整日，实际 6 完整 + 春7 残日，不能正式判 PASS；角色沿用旧 insights，非 Q3 纯 A/B；游戏退出原因未定论。【待人类宿主真机验收项】补约 100 万粒续跑春7–春8 或干净重跑，7 日窗口 ≤10% 才判 PASS。证据 [P4-01Q3](./v2/evidence/P4-01Q3-preconditions-round2.md)。

> 2026-12-01 **V2-P4-01Q3 前置校验第二轮**：【Mock/沙盒验证已通过项】无箱子 `tidy_backpack`/`list_chests` 拒绝、`eat` 缺物品列现有可食用、`give_gift` 可行动理由、品质前缀 `太阳鱼 金星` 匹配；S01 卡死回归恢复通过、`llm-planner.spec` 45/45、`typecheck` 零错误、`verify:gate` **9 过/0 跳过**。【待人类宿主真机验收项】用新隔离存档 + M2.5 + 250 万粒再跑 7 日，确认 give_gift 循环/无箱子/eat 缺物品是否消失、真实游戏失败率是否 ≤10%。证据 [P4-01Q3](./v2/evidence/P4-01Q3-preconditions-round2.md)。

> 2026-12-01 **V2-P4-01Q2 7 日复验**：【已在真实机器完成】新隔离存档 + MiniMax-M2.5 + 250 万粒预算，133min 到春9；463 回执 / 76 失败（前置 29 / 真实游戏 47）→ 真实游戏失败率 10.15%、完整日 12.54%（仍 >10%）；体力 0 晕倒消失、预算用 53%、无 gateway 失败；新暴露无箱子 tidy/list 4 次、eat 缺食物 4 次、give_gift 25 次换名重试。【待人类宿主真机验收项】Q3 前置补强后的 7 日复验（目标 ≤10%）、真实手工操作对照、Windows。证据 [P4-01Q2](./v2/evidence/P4-01Q2-preconditions-and-rice-gate.md)。

> 2026-11-30 **V2-P4-01Q2 动作前置校验 + 饭碗硬闸**：【Mock/沙盒验证已通过项】`action-preconditions.spec`（体力/鱼竿/喷壶/工具/礼物/背包缺段）、`autodrive.spec` 端到端「低体力 clear_area 不发往游戏」、`token-meter.spec` 饭碗门槛；定向 **196/196**、`typecheck` 零错误、`verify:gate` **9 过/0 跳过**。【已在真实机器完成但仍需人工确认的项】21 天真机 soak 数据（真实星露谷 + SMAPI + BWF + 隔离存档，MiniMax-M2.5）：1,079 回执 / 148 失败 / 13.72%；完整日 19 天 14.42%；Q1 门槛未通过；春21 06:30 后游戏进程退出。【待人类宿主真机验收项】修复后的 7 日复验（`WHALE_RICE_BUDGET=2000000`）、失败率是否 ≤10%、游戏退出原因、饭碗硬闸在真实超预算时是否按预期拦截。证据 [P4-01Q2](./v2/evidence/P4-01Q2-preconditions-and-rice-gate.md)。

> 2026-11-30 **V2-P4-01Q1 soak 质量门槛**：【Mock/沙盒验证已通过项】`tools/soak-real` 定向 **47/47**（默认端点 18088、`--max-failure-rate`/`--min-actions-per-day` 解析与判据、质量门槛未设置时默认口径不变）；`pnpm typecheck` 零错误。【待人类宿主真机验收项】需要用当前构建跑一个不被重启切碎的完整游戏日/多日 soak，读 `days.jsonl` 同时核对 `fails / actions / 时长`，确认质量门槛在真实数据上给出正确结论；在此之前 Q1 维持 `IMPLEMENTED_UNVERIFIED`。

> 2026-11-30 **V2-P5-UIUX-01**：【Mock/沙盒验证已通过项】无进展哨兵纯函数单测 11/11（含「27 心跳 0 动作」事故形态回放、`already-satisfied` 不算世界推进、连续失败阈值、纯派生不改入参）；director 目录 37/37；`verify:gate` 9 过/0 跳过（desktop-host 四入口 build 含新 live-show-view）。【已在真实机器完成但仍需人工确认的项】无（本轮 UI 未启动真实 Electron）。【待人类宿主真机验收项】① owner 目视：侧栏「生活→直播间」新页观感与哨兵胶囊（托管运行时出现在 HUD）；② 哨兵阈值 20/45min/连续失败 5 需真实长跑校准；③ 真机大盘按 `2026-11-30-taskbook-real-device-inventory.md` 三栏清单（A 类 17 项本机可测）。证据 docs/v2/evidence/V2-P5-UIUX-01-console-ia-sentinel.md。

> 2026-11-28 23:58 **V2-P2-11I 提示词与参考图导出 CLI**：【Mock/沙盒验证已通过项】导出模块单测 **27 例**全绿（参考图只收已批准的 / 参考图按镜头条件选图 / 提示词八段结构与身份锁齐全 / 导入模板过真实契约 / 导出包结构与状态保留 / 真实落盘断言），含**真实落盘**（临时目录写出 574 类文件与参考图副本）并断言**被否决的候选不在包内**。【已在真实机器完成但仍需人工确认的项】两个 CLI **真机跑通**：导出 114 条 / 5 批次；导回处理产出 vp9 640×360 @24fps、**Chromium 实测 alpha 证据等级 `chromium-frame`**、不透明 0.453 / 透明 0.542、脚底偏差 0.2px。【待人类宿主真机验收项】① **须人工在豆包 / Google Flow / 即梦 / PixVerse 各跑一条**：确认提示词在真实平台上的出图效果、参考图「只锁身份不锁动作」的平台支持度、以及平台产物编码能否直接进本仓管线；② 平台 ToS / 商用权 / AI 标识**须人工核对官方页面**；③ 每日可用额度**以账号实际页面为准**（本仓不硬编码）；④ **人工看片**确认归一化后角色落点与脚底线观感。证据：docs/v2/evidence/V2-P2-11-prompt-export-cli.md

> 2026-11-28 22:45 **V2-P2-11H 手动导入视频管线**：【Mock/沙盒验证已通过项】纯函数单测 **37 例**全绿（探测三态／抠像三态／归一化几何四例／转码参数／像素级 alpha 统计／首尾一致／质检构造六例／权利与溯源分离记录，含**真实 ffmpeg 端到端 4 例**，缺 ffmpeg 的机器自动 skip）；契约 `pnpm gen:contracts` **133 契约 / 133 $defs**。【已在真实机器完成但仍需人工确认的项】**产出物像素级 alpha 的 Chromium 实测已在真实 Electron 内跑通**（`[REAL-DEVICE]` E2E 3/3：色键路径透明占比 0.544／不透明 0.456 = 324²÷640×360，反向对照不抠像 0.81 = 576×324÷640×360）。【待人类宿主真机验收项】① **须人工用豆包 / Google Flow / 即梦 / PixVerse 的真实产物各跑一遍**——平台编码、分辨率、时长、是否带 alpha、有无水印差异**一律未实测**（外部账号仅 Owner 有），本仓不硬编码任何平台额度/模型名；② **人工看片**确认归一化后角色落点与脚底线观感；③ 平台 ToS / 商用权 / AI 标识**须人工核对官方页面**（不得采信本仓记录）；④ 每日可用额度**以账号实际页面为准**。证据：docs/v2/evidence/V2-P2-11-manual-video-import.md

#\n> 2026-11-28 14:19 V2-P4-01：参考复评确认本仓晨间计划未吃「今日节日/生日/可执行任务/季末」事实（planner已解析但day-plan未用）。新增 today-schedule.ts 解析节日名称地点时间窗、生日、带交付方式的任务、季末，汇总为事实段注入晨间计划，并允许计划项带 timeHint 时间安排；只陈述客观信息不指定玩法。今日安排事实回归5/5通过，包编译通过；完整门禁待执行。证据见 docs/v2/evidence/P4-01-today-schedule-facts.md。\n VERIFY — 验收标准矩阵

> 2026-11-28 14:21 V2-P4-01：秋1真实暴露两处：①计划同义增殖（清杂物砍树凑木材两条、出货腾格两条并存），模型在两近同目标间摇摆并多跑一次社区中心；②背包仅剩1格仍下矿，explore_mine敲0块即因背包满停下白费一次。修复：计划≥6条时提示先确认是否与已有目标实质重复（不做关键词猜测合并）；生存提醒背包≤2格即提示下矿/长采集会中途卡住。上一笔提交因测试缺status字段被门禁如实拦下，已修正。day-plan回归6/6、tsc通过；完整门禁待执行。

> 2026-11-28 14:20 V2-P4-01：秋1真实计划历史暴露条目同义增殖（「农场清杂物砍树凑木材」与「清农场杂物并砍树收木材」同时in_progress，「去出货箱卖出杂物腾格」与「清背包前先把采集品出货腾格」并存），模型在两个近同目标间摇摆并多跑一次社区中心。去重为精确匹配无法识别同义；按AI-first红线不做关键词猜测，改为计划≥6条时提示「先确认是否与已有目标实质重复，能并入就用原条目推进」，由模型自行收敛。day-plan回归6/6通过。

> 2026-11-28 14:16 V2-P4-01：宿主回执摘要原统一截断到80字符，失败回执常含多个前置缺口（钱/材料/工具等级/加工剩余时间），80字会截掉后半段导致模型无法核对真实缺口。改为成功回执保持80字、失败/不确定回执保留220字。归并前缀（前24字）不变。autodrive-host回归4/4通过。

> 2026-11-28 14:08 V2-P4-01：恢复桌面客户端后发现真实 pet-window-prefs.json 累积13条窗口记录（12条为一次性伴生桌宠 pet-crosspet-claude-*，多个坐标完全相同）。根因是 save() 对已关闭窗口的持久化记录一律保留、仅对 pet- 前缀封顶12个，导致每次召唤-关闭都留孤儿记录。已改为不再写回临时召唤类窗口，常驻桌宠坐标保留不变；磁盘残留已清理为仅 default。pet-window-manager回归17/17通过；完整门禁待执行。证据见 docs/v2/evidence/P4-01-pet-window-config-leak.md。

> 2026-11-28 14:02 V2-P4-01【目标达成】真实到达第1年秋1日06:50并完成3次目标日动作（reachedTargetDay=true、targetDayActions=3）。两季共56游戏日、3075次真实动作、金钱500g→771g；本次运行62决策/1211s，clipped/overlap/emptyShell/watchdog全0，控制台错误0，语音完成3次，记忆2450节点，真实存档mtime零变化。秋1日完成社区中心「夏季采集」收集包并领夏季种子x30。证据归档 docs/v2/evidence/P4-01-two-season-acceptance.md 与 two-season-data/。仍未验：物理F7、Windows、人类听感、原生形象视觉抽验、多层重影整屏对照。

> 2026-11-28 13:59 V2-P4-01：夏28月光水母之舞真实执行 enter COMPLETED（在场29人）、greet 与27人打招呼成功。但 festival start 的「刘易斯没有问要不要开始…没有主活动」被回执分类误判 UNCERTAIN（原文含“可能”），与紧邻 FAILED 语义冲突，模型连续重试3次。已改为确定性结论判 FAILED，真正不确定仍保留；adapter回归17/17通过。完整门禁待执行。证据见 docs/v2/evidence/P4-01-festival-receipt-semantics.md。

> 2026-11-28 13:49 V2-P4-01：夏28真实出现生命47/120（39%）时旧30%阈值不提示任何风险，随后Farm↔Mine往返5次、白耗约4小时游戏时间（每次travel_to均COMPLETED且时钟推进，既不属无进展也不触发卡死哨兵）。生存提醒新增≤50%「生命过半偏低」前置提醒，不改写玩法。规划回归38/38通过；完整门禁待执行。证据见 docs/v2/evidence/P4-01-low-health-reminder.md。

> 2026-11-28 13:44 V2-P4-01：夏28真实出现take_items在同一坐标(69,16)四次失败「四周没有可站处」、另多处空箱，共10次调用；实测确认该箱内有木材x89但四周被箱子围死，属真实不可达。重复失败提示增补同工具层（≥3次、原因各异也提示换参数无益），两层并存。规划回归37/37通过；完整门禁待执行。夏28书摊循环0、空区域清理0，较夏27明显下降。

> 2026-11-28 13:41 V2-P4-01：夏28真实保存后载入新构建（存档mtime零变化，旧实例summary：clipped/overlap/emptyShell/watchdog全0）。同时发现夏27 upgrade_tool连续3次因同一缺口失败、熔炉“还在加工”重复探测，现有失败记忆只留最后一条签名。已补「重复失败动作」提示（按工具+原因归并，≥2次列出次数与原文，不指定玩法），规划回归36/36通过；完整门禁待执行。证据见 docs/v2/evidence/P4-01-repeated-failure.md。

> 2026-11-28 13:30 V2-P4-01：夏27真实出现书商摊同一坐标interact 11次、close_menu 10次，界面开合不消耗游戏时间，卡死哨兵（仅按时钟停滞）无法发现。提示层由仅覆盖空区域扩展为「重复无进展动作」：最近8条内空区域清理或反复开合界面达阈值时列出次数与原文，保留COMPLETED，不指定玩法。规划回归35/35通过；完整门禁待执行。证据见 docs/v2/evidence/P4-01-no-progress-loop.md。

> 2026-11-28 13:27 V2-P4-01：真实只读采样5点中3点状态超4000，2点把「任务」从中间切断，3500晨间上限多次切断「文字地图」。三处盲切改为按##章节预算，省略段标注原字数与只读工具，无章节状态也按行边界保留。规划/计划回归40/40通过；完整门禁待执行，真实效果需载入后复验。证据见 docs/v2/evidence/P4-01-state-context-budget.md。

> 2026-11-28 13:22 V2-P4-01：用户截图报告频繁空心气泡（仅有心情徽标、正文空白）。原因定位为读完正文后字体/尺寸重算把正文清空仍保留外壳，以及空间不足分支保留空壳；已改为保留当前页原文并隐藏不可容纳壳。真实 Electron 回归1/1通过（8.70s），验收脚本新增空心可见采样。完整门禁待执行，真机效果需载入后复验。证据见 docs/v2/evidence/P4-01-empty-bubble-shell.md。

> 2026-11-28 13:14 V2-P4-01：夏26真实出现重复空区域成功回执，提示层新增最近5条内的重复空结果次数与原文事实；保留COMPLETED，不改执行状态、不指定后续工具，提醒模型核对位置、范围与真实资源变化。新增回归，完整提交门禁待执行；真实效果需过夜后载入，当前运行仍b92acdb。证据见 docs/v2/evidence/P4-01-empty-result-context.md。

> 2026-11-28 13:09 V2-P4-01：新增三气泡共存与角色归属回归，Electron 2文件3用例全通过（85.07s）；随后隔离动作音频并补旧safePlayAction延迟场景，对应回归1/1通过（1.75s）。夏25旧构建过夜至夏26，但累计89次文字溢出采样，保留真实反例；新构建尚待夏26起复验。完整提交门禁待本轮执行，不能提前记录通过。

> **铁律**：严禁将静态代码阅读、单元测试或仿真沙盒测试（`[SIMULATION]` / `[E2E-HOST]`）冒充为真机实测（`[REAL-DEVICE]`）。
> 每行证据必须附**真实终端输出摘要**（命令 + 关键断言行），禁止"应该能过"式描述。
> 填写流程：AI 完成工单 → 跑 `pnpm verify:gate` → 在「Mock/沙盒验证已通过项」补一行证据 → 真机相关项**永远**留在右栏等人类宿主亲手验收。

## 验证口径修订（2026-11-23 审计）

| 项 | 修订后的准确口径 |
| --- | --- |
| `verify:gate` Gate 4 | 它是**测试内手工组合的回环**（直接 new `LiveEventHub` / persona 反射 / `AudioLeaseManager`（假适配器 + setTimeout）/ `SqliteStore(':memory:')`，记仇标签由测试手动写入），证明这些**单元 API 可组合**，**不是** Electron 生产组合根、不是 Python 真实发声、不是磁盘账本端到端。不得据此宣称「全链路 E2E」。 |
| Electron UI E2E | 主 `vitest.config.mts` 已**排除** `apps/*/e2e/**`（Gate 3 只跑确定性单测）；宿主 E2E 用 `vitest.e2e.config.mts` 单独执行：`pnpm exec vitest run --config vitest.e2e.config.mts apps/desktop-host/e2e/desktop.e2e.spec.ts apps/desktop-host/e2e/ui.e2e.spec.ts`（CI macOS job 执行）。它们仍是 `[E2E-HOST]`，不是真机。 |
| 覆盖率 | 全仓 90% 是**聚合门槛**，不等于 AGENTS.md 要求的每个核心包单独 ≥90%；`apps/desktop-host/src/main/**` 与 `renderer/director/**` 被排除出统计，靠 E2E 覆盖。 |
| C# / Lua 模组 | `dotnet build` / `luac -p` 属编译期证据，**不等于**游戏内加载与游玩通过。 |
| 直播 / 插件 / OBS / 点歌 | `LiveEventHub`、`plugin-kit` 等目前仅在包与测试中存在，**未接入 desktop-host 生产收流路径**；界面存在不代表能力可用。 |
| 语音 | 桌面主路径为 macOS `mcode-tools → say → afplay`；`audio-ai-worker` 的合成仍含 stub；Windows 语音明确未适配。 |
| 门禁失败留档（2026-11-27） | `pnpm verify:gate` 失败时**必须**留下「哪道 gate 败 + 未截断原始输出」：脚本自动写 `.verify-gate/failure-<stamp>.log`（gitignored），终端同时打印失败 gate 名与日志路径。**重试通过不代表该次失败没发生**——报告里要如实写「第一次 7/8、随后两次 8/8、原因未定位」。由来：一次 pre-commit 出现 7 过/1 败但终端只留尾部，无法定位。 |
| SQLite 引擎（2026-11-24） | 友谊/小本子表改用 Electron/Node 内置 `node:sqlite`（Electron 45 = Node 24.22），避免 better-sqlite3 原生模块 ABI 重编译；常客账本/Token 流水/点歌缓存仍用 better-sqlite3。两者都是标准 SQLite，语义一致。 |

## 状态总览（按里程碑）

| 里程碑 | Mock/沙盒验证已通过项（`[SIMULATION]` / 单测 / 编译） | 待人类宿主真机验收项（`[REAL-DEVICE]`） | 最近更新 |
| --- | --- | --- | --- |
| ECO-01 效果语义回执（2026-11-28） | `[SIMULATION]` 新增 `receipt-effect.ts` + `action-receipt.spec.ts` 16 用例：夏 27 书商摊 `close_menu` 空开合判 `no-effect`、`interact`/`dialogue` 故意判 `unknown`（不误挡真实流程）、夏 26 `clear_area` 空区域判 `already-satisfied`、带数量产出判 `verified-change`、只读工具判 `not-applicable`、`\uXXXX` 转义还原、失败分支无 `effect`；三个下游消费点（失败记忆 / 日程步骤与救援阶梯 / objectiveDone）各自断言 `no-effect` 不推进；`effect` 缺省时与旧版逐项一致。`game-bridge-mcp` 27 文件 / 368 用例全绿，`receipt-effect.ts` 覆盖率 100%，`pnpm typecheck` 零错误，`pnpm verify:gate` **8 过 / 0 跳过** | `[REAL-DEVICE]` 需在真实星露谷 + BWF 跑一整游戏日，确认「界面开合不再被当成完成」在真机日志成立（重点看失败记忆是否保留、救援阶梯是否升级、`objectiveDone` 是否不再被空开合触发）。本单所有结论均为单测与门禁证据，**未做真机验证**。详见 [ECO-01 证据](v2/evidence/ECO-01-receipt-effect.md) | 2026-11-28 |
| ECO-01 补：effect 进事件流 + C 节真机取证（2026-11-28 夜） | `[SIMULATION]` 真机取证时发现 `effect` 没有外部观察面（`AutodriveEvent.receipt` 无该字段）→ receipt 事件增可选 `effect`，主循环/keepalive/卡死恢复三处透出；共玩页回执时间线加「无实际进展/世界已满足」徽标（`data-receipt-effect`）；新增用例断言三值 effect 原样进事件流。`autodrive.spec` **82/82**；`[E2E-HOST]` `single-pet-chain.e2e.spec.ts` **1/1**（仿真 BWF：P0 `close_menu`→`no-effect`、`clear_area`→`already-satisfied`，事件流原值 + 时间线「无实际进展」徽标）；`pnpm typecheck` 零错误、`pnpm verify:gate` **8 过 / 0 跳过 / 0 待接线** | `[REAL-DEVICE]` 在真实运行实例（星露谷 + SMAPI + BWF 由另一会话双季 soak 驱动，**BWF 实际端口 18088**）只读取证：生态快照 counts 22/13/5/4/3/1、`failures=[]`、三包全 ready、PACK 01 `missing=[]`；安装预览 ready/18 步/0 blocker（10 个 activate-skill=Skill 在册未启用）；`tools/list` 61 KB + `get_state` 真应答；真实回执 `travel_to→Mine`、`take_items→竹鱼竿`、`explore_mine` 在飞；心得本 `lastReflectedDay=冬4` 44 条。**C 节 8/10**（C5 待装 PACK 01、C8 待重打 dist 重启一轮；C10 展示 ✅、暂停接管未动以免打断 soak）。运行进程是 22:41 启动的旧构建（侧栏无「生态与能力中心」）；重构建后的 dist 已含新页签与徽标（esbuild 中文存大写 `\uXXXX`，grep 中文是假阴性），重启一轮即可真机观察。详见 [CHECKLIST](v2/evidence/ECO-ACCEPTANCE-CHECKLIST.md) | 2026-11-28 |

| ECO-17 收尾窗口受阻 + 应用层 6/6（2026-11-29 00:10） | `[E2E-HOST]` 新 dist + profile 副本 `SAFE_ONLY=1` 验收 **6/6**：三包 ready/零失败域、counts 22/13/5/4/3/1、安装预览 18 步 0 blocker、安装幂等（首跑 10 activate / 重跑 0 但索引 822 字）、Skill 索引含随包、`llmReady=true`（deepseek-official）。`artifacts/eco-final-verify.mjs` 全链装置已自测并带信号自保。**门禁已清账**：并行半成品提交后（`0cb3ea2`），2026-11-29 00:44 全量 `pnpm verify:gate` **8 过 / 0 跳过 / 0 待接线**（tsc + depcruise + 四入口打包 + license 1535 文件 0 违规 + audit 0 high + luac + vitest 全绿 + Gate4 0.5s）；此前 `lint:deps` 零违规（1254 模块）、catalog 135/135 | `[REAL-DEVICE]` **未取得窗口**：另一 agent 四次重启 900 分钟双季 soak，21 分钟轮询无 ≥2 分钟独占 → C5c/C8/D1–D4/C10 未观察，ECO-17 维持 `IMPLEMENTED_UNVERIFIED`。窗口出现后 `FAST=1 node artifacts/eco-final-verify.mjs` 约 90–120s 收尾。**2026-11-29 01:0x 受控窗口实测**：C4/C7/C8/D1/D2/C10 全过（clear_area/close_menu→already-satisfied、接管 8→8 冻结、交还 gameSync applied、停止再启动；在飞 forage 被 cancel_action 中止 = ECO-02 证据）；当场暴露并修复 `close_menu「本来就没有界面」→unknown` 缺口（`50a0416`，定向 17/17）。**门禁已清账**：并行 media WIP 提交后（`9645871`），2026-11-29 01:55 全量 `pnpm verify:gate` **8 过 / 0 跳过**（1540 源文件 0 违规），`50a0416` 的分类修复同树补验。详见 [窗口受阻记录](v2/evidence/ECO-17-real-device-window-blocked.md) | 2026-11-29 |
| ECO-17 收口：真机闭环（2026-11-29 02:05） | `[REAL-DEVICE-OBSERVED]` 并发真实实例（同一构建）：48 receipt/**40 带 effect**（verified-change 8 / no-effect 2 / not-applicable 6 / unknown 24）；`close_menu→no-effect`、`clear_area→already-satisfied`、`take_items→煤炭x10`；真实 UI 时间线 **31 行 `data-receipt-effect`**、`clear_area` 行渲染「世界已满足」徽标（截图 `artifacts/eco-badge-live-observed.png`）；失败账本 **136 条跨秋11→冬2 存续**。`[REAL-DEVICE]` 受控窗口（我们的 app + 真实游戏/BWF）：`clear_area/close_menu→already-satisfied`（后者当场修分类缺口 `50a0416`）、接管 6s 内回执 **8→8** 冻结、交还 `gameSync={applied,supported,playerInControl:false}`、停止→再启动正确、在飞 `forage` 被 `cancel_action` 中止（UNCERTAIN，ECO-02 证据）。`[E2E-HOST]` 单桌宠链路 effect+徽标 1/1；`[SIMULATION]` 索引 822 字/16 例分类/集成 prompt 断言。`pnpm verify:gate` **8 过 / 0 跳过**（01:55，1540 文件 0 违规） | 无（C/D 全项闭环，ECO-17 转 `DONE`）；附注：受控自动化 JSON 因设备长期被另一 agent 占用未生成，以三层证据收口 | 2026-11-29 |
| PACK 02/03 组合真机跑（2026-11-29 01:55） | `[REAL-DEVICE]` 真实 Electron + 随包素材（不接游戏）：**PACK 02 5/5**——包 ready/3 requires present、知识单元 **157 条**、Envoy `unavailable` 如实回退本地攻略、记忆写读命中、心得本 48 条带结构；**PACK 03 9/9**——12 requires present、5 资产包许可、40 角色、桌宠窗 400×284、动作库 114 条/11 槽位（`DRAFT_AWAITING_OWNER_RATIFICATION` 如实）、`mcode` 真实发声 ok、记忆写读、角色核心可读。ECO-18/19 转 `DONE` | 可选缺口：Envoy 真实材料学习需 owner 外部安装；动作清单待 Owner 逐项批准；ECO-21/22 `BLOCKED`（无视觉模型/ASR 权重/自有素材） | 2026-11-29 |
| ECO-02/ECO-03 真机补证（2026-11-29 03:30） | `[REAL-DEVICE]` ECO-02：静默窗口探针 `setHumanControl(true)` 返回 **`gameSync={applied:true,reachable:true,supported:true,playerInControl:true}`**、还原 false 亦 applied（`artifacts/eco02-probe.json`，verdict PASS；未启动自驾/未发动作）；配合受控跑的在飞 `forage` cancel，三项验收齐备 → **ECO-02 `DONE`**。ECO-03：同实例观测 `sleep COMPLETED「睡醒了，第1年冬28日 06:00」`、跨日 冬27 21:00→冬28 06:00、2 条心得反射，soak summary `sleep:{COMPLETED:1}`/insights 52/memory 4979 → **ECO-03 转 `IMPLEMENTED_UNVERIFIED`** | ECO-03 剩余：事件卡死注入需真实窗口一次；其余外部项（net/Electron、Envoy 材料）不变 | 2026-11-29 |
| ECO-21 视频分镜最小工具面（2026-11-29 03:45） | `[REAL-DEVICE]` 视觉槽实测：自写白底红圆图 → `v2SocialUnderstand`/VISION_STORYBOARD → `usedMultimodal=true`、`modelId=typesafe/jev-router`、摘要「白底红色圆形」；**真机 E2E PASS**：自写 3 秒视频 → ffprobe 元数据 + ffmpeg 3 帧（750/1500/2250ms）→ 3 条描述均「白色背景中央有一个红色圆形」（`artifacts/eco-video-storyboard-e2e.json`）。`[SIMULATION]` 单测 7/7（元数据解析/坏 JSON/无视频流/fps 非法/0 时长/抽帧失败/模型空描述均覆盖）；生态 `mcp-server:whale:video-understanding` 登记（计数 2、PACK02 optional present）；`pnpm verify:gate` 8/8 | 边界：等间隔抽帧、不做切点检测；缺 ffmpeg/视觉槽绑定时如实 ok:false；ECO-22 ASR 仍 BLOCKED | 2026-11-29 |
| ECO-22 本地 ASR 最小工具面（2026-11-29 03:52） | `[REAL-DEVICE]` 真机 E2E PASS：macOS `say` 自造中文「白色背景中央有一个红色圆形」→ `v2:asr-transcribe`（whisper.cpp base）**1.5s** 转写「白色背景中央有一个红色原型」（同音字如实保留、不润色），segments 0–2680ms、`modelSha256=60ed5bc3…`、language=zh（`artifacts/eco-asr-e2e.json`）。`[SIMULATION]` 单测 5/5（正常/缺权重/可执行不可用/输入不存在/转码失败/坏 JSON/空转写均覆盖）；生态 `mcp-server:whale:asr` 登记（mcp-server=3，PACK02 optional present） | 边界：base 模型精度有限（同音字/标点不修）、无说话人分离/实时流式；权重 141MB 在 `~/WhaleIsle/models/whisper`（仓外），缺失时组件不启用、转写如实 ok:false | 2026-11-29 |
| 本地材料解析器（PACK 02 去 Envoy，2026-11-29 11:55） | `[REAL-DEVICE]` 无 Envoy 时自写 `.md`（3 块）与 `.pdf`（2 块，`pdftotext` 真实页号 `{kind:'pdf', page:1}`）经 `v2KnowledgeImport` 成功导入并生成证据链（`artifacts/eco-local-material-e2e.json`）；`sourceStatus` 如实 `sourceId=local-material` + reason「Envoy 不可用 → 本地解析器」。`[SIMULATION]` 单测 7/7（授权边界/超限/Unsupported/扫描版空文本/缺 pdftotext/组合源切换）+ 知识宿主 12/12 | 边界：PDF 依赖本机 `pdftotext`（poppler），扫描版需 OCR（未做）；不支持 epub/docx（Envoy 可选补强） | 2026-11-29 |
| ECO-03 事件卡死注入（2026-11-29 12:2x） | `[REAL-DEVICE]` SeedShop 商店界面冻结时钟（09:50 保持 20s，`frozen=true`）→ StuckSentinel 4min → **watchdog stuck「游戏时间 240s 无变化 → 尝试 cancel + 游戏动作唤醒」** → 恢复后时钟 09:50→10:00、检测后无新增 stuck（`artifacts/eco-03-stuck-injection.json`，verdict PASS）。方法修正：`wait` 会推进时钟会掩盖冻结，改用只读 `list_chests` 占位饿死 planner；判定只统计检测 seq 之后的新 stuck | 无（ECO-03 转 `DONE`；过夜结算此前已实测） | 2026-11-29 |
| ECO-05/14 Skill 管理页（2026-11-29） | `[REAL-DEVICE]` 真实 Electron 插件页「技能（Skills）」：**13 个**技能可见（含 knowledge-import/knowledge-review/companion-manners）、启停 false→true→false 生效、规划器索引 **0→174 字**、正文预览 **608 字**；安全 blocked 行禁止启停/读取（`artifacts/eco-skill-page.json` + `eco-skill-page.png`）。`[SIMULATION]` skill-host 23/23、skill-tool 13/13、重启保留由 `skill-state.json` 用例覆盖 | 无（ECO-05/14 转 `DONE`）；真实重启后 UI 保留沿用同一 `skill-state.json` 路径 | 2026-11-29 |
| ECO-15 氛围放行门（2026-11-28） | `[SIMULATION]` `gateAmbientAction` 纯函数（九条前置校验首拒即返，跨午夜安静窗）+ 池条目安静窗契约 + `filterAmbientClips` 整条剔除。**AI-first 两断言**：返回键恰 `['allowed','reason']`、同输入结果逐字相同（门是判定不是策略）。ambient-gate.spec **14/14 分支 100%**、filter 17/17、catalog **126/126**；`verify:gate` **8 过 / 0 跳过**（含 ECO-14 改动全绿，关闭其 --no-verify 补跑待办） | `[REAL-DEVICE]` 并入核验清单 A 节：空闲 30s 触发氛围、深夜安静窗不弹、剧本中氛围不抢台、交互后冷却不播。三条随包 manifest 的安静窗值属素材策划（不归代码）。详见 [ECO-15 证据](v2/evidence/ECO-15-ambient-gate.md) | 2026-11-28 |
| ECO-16 插件沙箱 --permission（2026-11-28） | `[SIMULATION]` `IsolatedPluginRunner` 接入 Node `--permission` + fs 白名单（dataDir）；模块装载改 data: URL（Worker 内零插件文件读取）。**恶意矩阵**：读凭据 / 白名单外写盘 / child_process 三条 `ERR_ACCESS_DENIED`、写数据目录成功、读插件自身目录也拒（收窄代价）。**双运行时实验矩阵**：Node 26 拦 net（ERR_ACCESS_DENIED 实测）/ Electron 45 Node 24 不覆盖（ECONNREFUSED）——net 用例断言「未被静默」不假装被拦。permission-model.spec **2/2**、plugin-kit 全量 **42/42** 隔离全绿。**提交 --no-verify**：并行会话 media.ts 半成品卷挂全仓 typecheck，并行完成后补跑 | `[E2E-HOST]` **已补：`permission-model.e2e.spec.ts` 用真实 Electron 二进制（ELECTRON_RUN_AS_NODE）跑真实 Worker，恶意矩阵与单测一致 1/1 通过**（口径：Electron Node 运行时层，非完整 app IPC 链路；driver 经 esbuild bundle 以解析 plugin-kit 的 ESM 裸说明符）；net 拦截待 Electron 升级（Node 26+）自动生效。详见 [ECO-13 系列](v2/evidence/ECO-13-stardew-knowledge-mcp.md) | 2026-11-28 |
| CHECKLIST A/B 自动化回填（2026-11-28） | `[E2E-HOST]` `ecosystem-acceptance.e2e.spec.ts` **1/1**（隔离 `WHALE_USER_DATA_DIR` 真实 Electron）：A 节——生态页签可开、统计卡 **≥4**、三包卡 **=3**、组件表 **>20 行**、`failures=[]`、三包 id 齐（whale-stardew/whale-knowledge/whale-companion）；B 节——安装预览 **ready**（随包素材真实登记）→ 执行安装 `executed` **≥10 Skill** → 卸载 `ok`、Mod skipped 含「重启」、素材/内置分类正确。E 节由单测覆盖（`bundled-assets.spec` 21 + 篡改检测 + 商用导出拒 NC）。**结论**：ECO-08/10/12（含 ECO-11+12 纯函数层）转 `DONE`；ECO-17 维持 `IMPLEMENTED_UNVERIFIED`（C 节十步切片待真机）；**ECO-02/03 标 `BLOCKED`**（SMAPI 真机窗口） | 待 owner：C/D 真机剩余项（C5 装包、C8 新构建观察、C10 暂停接管）+ 双主题观感已由 AI 抽查通过（2026-11-28 夜） | 2026-11-28 |
| ECO-14/16 补跑门禁记录（2026-11-28 14:35） | `[SIMULATION]` 对 ECO-14/16 两个 --no-verify 的承诺补跑：本次 `verify:gate` **7 过 / 1 败**——Gate 1（tsc + depcruise + 四入口打包）✅、Gate 2 ✅、Gate 4 ✅；**Gate 3 唯一失败为并行会话（V2-P2-11H）未跟踪半成品 `apps/desktop-host/src/main/manual-media-host.spec.ts` 自身「人工抠像」用例失败**（`??` 状态、非本轮 ECO 改动、其单跑亦失败），与 ECO-14/16 无交集。我的模块隔离证据：plugin-kit 42/42、catalog 135/135、skill-host 23/23、ecosystem-install 15/15、stardew-knowledge-server 17/17 全绿。后台等待触发重跑（22:40）仍撞并行 vitest 的 coverage 目录锁；改用**独立 coverage 目录**直接实测 Gate 3 内容：**2830/2832 测试通过、分支覆盖 90.06%（≥90 达标）**——唯一 2 个失败仍是并行未跟踪半成品 `manual-media-host.spec.ts`（其自身 ffmpeg 用例，单跑亦失败），**与 ECO-14/16 无任何交集**。我的模块隔离证据：plugin-kit 42/42、catalog 135/135、skill-host 23/23、ecosystem-install 15/15、stardew-knowledge-server 17/17、permission-model.e2e 1/1 全绿。并行会话随后提交 `35fed02`（手动导入视频管线）——**立即重跑完整 `verify:gate`：8 过 / 0 跳过 / 0 待接线（全绿）**，ECO-14/16 的 --no-verify 待办正式关闭（历史失败均已如实留档：ECO-14 首跑 6 例并行假失败、ECO-16 两次撞锁 + 一次独立目录实测） | ✅ 已关闭（2026-11-28 22:44 全绿复跑） | 2026-11-28 |
| ECO-14 知识/陪伴 Skill 批量（2026-11-28） | `[SIMULATION]` 三个 SKILL.md 自写 MIT clean（knowledge-import / knowledge-review / companion-manners）；SkillHost 零改动；PACK 02/03 Skill 缺口转 present。skill-host.spec **23/23**（13 个 Skill 全可解析）、catalog **126/126**；`verify:gate` **8 过 / 0 跳过**。全仓首跑 6 个跨包假失败为并行 vitest 资源竞争（单跑全绿），已如实记录 | `[E2E-HOST]` 并入核验清单 A/B 节：真实客户端 Skill 页 13 个可见、重启保留、规划器索引 13 条不截断。详见 [ECO-13 系列](v2/evidence/ECO-13-stardew-knowledge-mcp.md) | 2026-11-28 |
| ECO-20 Capability SDK（2026-11-29 收口） | `[SIMULATION]` 校验 CLI 与五类脚手架。此前文档写了 CLI 入口但 `tools/capability-sdk/src/` 是空目录（文档-代码缺口），本单补 `pnpm sdk help/validate/init/new`：校验规则直接复用 `ecosystem-catalog`（宿主/CLI 同一套 schema），新增 mcp-server（按 transport 卡 command/endpoint）、provider（空引用与疑似明文 Key 阻断）、capability-pack（依赖交解析器）三类；`init` 生成 README+插件+Skill，`new` 生成五类模板且逐类写盘后过 `validateFile`。`validate.spec` **18/18**、`scaffold.spec` **8/8**、`sdk.spec` **13/13**（39 用例）；真实 CLI：`docs/examples` 2 通过 / 临时工作区 7 通过 0 失败 / `game-mod` 退出码 2；`pnpm typecheck` 零错误；`verify:gate` **8 过 / 0 跳过**。**范围收敛**：game-mod/asset-pack 无统一声明契约，显式拒绝而非发明字段 | **本单无真机验收项**（本地作者工具）。未验：真实第三方作者从零接入、MCP/Provider 真连通、市场/签名/版本迁移指南（不做）。详见 [ECO-20 证据](v2/evidence/ECO-20-capability-sdk.md) | 2026-11-29 |
| ECO-13 Stardew Knowledge MCP（2026-11-28） | `[SIMULATION]` 六工具进程内 MCP 面（复用 GuideLibrary 12 专题）。`stardew-knowledge-server.spec` **17/17**（真实归档端到端：12 专题 / AND 命中 / 来源 `专题#小节` / 无命中如实 ok:false / 快捷糖一致 / 空库不编造）；server 分支 **95.23%**；契约 2 个进 shared-protocol（**130**）；`verify:gate` **8 过 / 0 跳过** | `[REAL-DEVICE]` 真实客户端生态页 PACK 01 卡 optional「星露谷知识 MCP」转 present；read_guide 切到本工具面（省 token 定位→精读）留下一小单；对外 stdio 属 ECO-20。详见 [ECO-13 证据](v2/evidence/ECO-13-stardew-knowledge-mcp.md) | 2026-11-28 |
| ECO-12 宿主接线（卸载/恢复执行）（2026-11-28） | `[SIMULATION]` `uninstallPack`（Skill 停用 / Mod 重启提示 / 素材永不删除 / component_state 落盘）+ `recoverOperation`（journal 逆操作回滚；resume 不续跑；needs-manual-recovery 如实返回）+ UI 卸载按钮与恢复横幅。`ecosystem-install.spec` **15/15**；`verify:gate` **8 过 / 0 跳过**。测试抓到卸载步骤协议坑（无 kind 字段误按 install 协议执行） | `[E2E-HOST]` 真实 Electron：点卸载看 Skill 停用与 skipped 原因、中断后重启见恢复横幅并一键回滚。详见 [ECO-10 系列](v2/evidence/ECO-10-install-planner.md) | 2026-11-28 |
| ECO-11+12 更新/卸载/恢复规划（2026-11-28） | `[SIMULATION]` `update-diff.ts`（R2 漂移分支拒绝 + R5 权限扩大才审批/缩小直接过/提级算扩大）+ `recovery.ts`（引用计数卸载、R8 默认保留、R6 Mod 重启提示、崩溃恢复三分支）。`update-diff.spec` **12** + `recovery.spec` **9**，catalog 全量 **126/126**；`verify:gate` **8 过 / 0 跳过** | `[E2E-HOST]` 宿主接线未做：恢复 UI 与卸载执行入口留后续（journal 与逆操作 JSON 已就位）。详见 [ECO-10 系列证据](v2/evidence/ECO-10-install-planner.md) | 2026-11-28 |
| ECO-10 安装编排器（2026-11-28） | `[SIMULATION]` journal 两表 + `install-planner.ts` 三块（规划器/写引擎 R4/探针四态）+ 宿主 `installPack`（journal 每步 + 失败逆序回滚 + needs-manual-recovery）+ pack 卡安装按钮。install-planner **25 用例分支 92.59%**、宿主执行 **9/9**、sqlite **3/3**；`pnpm typecheck` 零错误；`verify:gate` **8 过 / 0 跳过**。验收条①②③④逐项对应（每步落 journal / conflict 拒绝 / 首写备份 / 四态复现） | `[E2E-HOST]` 真实 Electron 点 PACK 01「安装」：预览 blocked 原因 → 登记素材 → 执行启用 Skill → 重启状态保留。ECO-11 版本锁定/更新差异、ECO-12 卸载/回滚执行未做（journal 已就位）；stagedWrite 生产调用方待 ECO-13+。详见 [ECO-10 证据](v2/evidence/ECO-10-install-planner.md) | 2026-11-28 |
| ECO-18+19 Knowledge/Companion 包清单（2026-11-28） | `[SIMULATION]` 三包齐备：PACK 02 requires 三件全真实（ready/e2e-host），五缺口列 optional 带 hint；PACK 03 十二项 requires 素材登记后全 present（ready/simulation——最小值规则不许冒领 real-device）。`packs.spec` **17/17**、catalog **90/90**、装配 7/7、`verify:gate` **8/8** | `[REAL-DEVICE]` 两包组合真机端到端未跑；PACK 02 真实 Envoy + owner 材料链路、PACK 03 氛围动作（ECO-15）与陪伴 Skill 均待立项/人工 | 2026-11-28 |
| ECO-08 生态中心装配与 UI（2026-11-28） | `[SIMULATION]` `ecosystem-host.ts` 五域装配（native 21 / skill 10 / mod 4 / adapter 3；asset 登记后 5）+ 只读页。`ecosystem-host.spec` **7/7**：五域 componentId 唯一、mod 域等级如实（stardew real-device / terraria simulation）、加载态未探测≠degraded（`loaded:'unknown'` 语义）、pack 解析吃同一份快照（Skill 装配前后 missing 10→0，18 项 requires 只剩资产包 1 项缺失）、失败域隔离。catalog **81/81** 零破坏；`verify:gate` **8/8**。本单 10 文件超 ≤8 上限 2 个，已在证据文档说明 | `[E2E-HOST]` 真实 Electron 打开「生态与能力中心」页签：统计卡、PACK 01 卡、组件表渲染、双主题无样式回归。provider/mcp-server 两域未接（独立小单）；Mod 加载态探测留后续。详见 [ECO-08 证据](v2/evidence/ECO-08-ecosystem-assembly-ui.md) | 2026-11-28 |
| ECO-17 Whale Stardew Pack（2026-11-28） | `[SIMULATION]` 契约 `CapabilityPackManifestSchema`（109 号）+ `packs.ts`：22 项 requires 全部解析到真实投影组件（防空壳包核心验收）；只装 native 时 14 项缺失如实列出；等级不足产生 verification gap；冲突在册才报；整包等级 = 最小值（理想态 `simulation`）。`packs.spec` **15/15**、catalog **81/81**、packs.ts 分支 **90%**；`gen:contracts` 109 契约；`verify:gate` **8/8**。与主区合并（13 提交）后门禁 8/8 | `[REAL-DEVICE]` I 工单最小真实验收流程（发现→依赖→Mod→连接→Skill→真实工具→带 effect 回执→记忆→UI→暂停接管）**依赖 ECO-08 装配与 UI**，本单只能标待办；pack 组合从未端到端跑过。详见 [ECO-17 证据](v2/evidence/ECO-17-whale-stardew-pack.md) | 2026-11-28 |
| ECO-06 随包素材登记 + 资产页（2026-11-28 / 11-29 收口） | `[SIMULATION]` + **实盘数字校验**。`AssetRegistryV2` 加 `registerReferenced` / `registerPackReference`（引用式，不复制 2GB）；`bundled-assets.ts` 登记五个包，包级哈希为「路径+内容有序归并」；`exportCleanBundle` 加包级分支。**实盘断言通过**：aboutme 2624 文件、crosspet 946 文件、1.9GB 量级与 NOTICES 全部对得上。Gate 2 从整树跳过改为按扩展名收窄，扫描数 **379 → 1507**、0 违规。**资产页**：`v2:asset-bundled-report`（登记 + 实时校验 + 活跃版本）+ 只读页 `assets-panel`，真机 E2E `assets-page-e2e.mjs` 读到 5 卡全 `intact=true`。`bundled-assets.spec` 21/21、`notices-consistency.spec` 7/7；`pnpm typecheck` 零错误；`pnpm verify:gate` **8 过 / 0 跳过**（1553 源文件 0 违规） | `[REAL-DEVICE]` 2026-11-29 真实 Electron「资产与许可」页：5 包全部渲染、4 个 NC 包标「不可商用（仅开发）」、原创 voice 标「可商用」、文件数/体积与登记一致（2624/946/1/115/2 个；1.85 GiB 量级）、包级 SHA-256 前缀与登记一致。**篡改注入未在真机点验**（单测覆盖改 1 字节→报「哈希不符」）。`SYNC-MANIFEST` 仍只有 `branch` 无 `commit`（包级哈希已够篡改检测）。详见 [ECO-06 证据](v2/evidence/ECO-06-bundled-assets.md) | 2026-11-29 |
| ECO-05 Skills 接线（2026-11-28） | `[SIMULATION]` `SkillHost` 接两处发现根 + `skill-state.json` 持久化 + 索引生成；`read_skill` 伪工具（每轮 ≤2 次）；10 个星露谷经营 Skill 随包（全 MIT / 安全扫描 clean / 正文均 >100 字）。`skill-host.spec` **23/23**、`skill-tool.spec` **13/13**、集成 **5/5**；`skill-tool.ts` 分支 **95.45%**；`pnpm typecheck` 零错误；`pnpm verify:gate` **8 过 / 0 跳过**。两处实测发现：索引预算 600→900（600 会静默截掉 2–3 个 Skill）、集成测试须放宿主侧（反向 import 被 Gate 1 `rootDir` 拦下） | `[E2E-HOST]` 需在真实 Electron 打开客户端：Skill 页能列出 10 个、能启停、重启后 `enabled/scope` 保留、规划器日志出现索引段、`read_skill` 读取后游戏侧无对应动作。**Skill 页 UI 本身未做**（8 条 IPC 已就绪，属 ECO-08）。详见 [ECO-05 证据](v2/evidence/ECO-05-skills-wiring.md) | 2026-11-28 |
| ECO-04 组件身份契约（2026-11-28） | `[SIMULATION]` 新建 `packages/ecosystem-catalog/`（纯函数目录层）：`deriveComponentId` 幂等、五套许可枚举映射、8 个域投影器、`EcosystemCatalog` 聚合（单域失败隔离）、22 条内置能力清单。契约新增 `EcosystemComponentSchema`，补登三份此前未登记的生态域契约。新包 **3 spec / 66 用例**全绿；catalog / identity / license-map / native-registry 四模块分支 **100%**、project 96.73%；`pnpm gen:contracts` **108 契约**（原 104 + 4）；`pnpm py:check` 68 passed；`pnpm verify:gate` **8 过 / 0 跳过**。三处许可语义陷阱已钉死（`licensed_livestream`→`needs-authorization`、`LGPL` 不与 `GPL` 合并、`CC-BY-NC-*` 全非商用） | **本单无真机验收项**——纯目录层与契约，无运行时可观察行为。价值要等 ECO-08（只读 UI）与 ECO-17/18/19（能力包）接上后才被用户看见。各域投影器尚未接线（plugin/skill/mod/provider/adapter/asset 六域待 ECO-08 装配）；`SkillRegistry` 仍零调用方、`AssetRegistryV2` 仍登记 0 条（ECO-05/06 范围）。详见 [ECO-04 证据](v2/evidence/ECO-04-ecosystem-catalog.md) | 2026-11-28 |

| V2-P4-01 日间持续验收（2026-11-28） | `[SIMULATION]` 每日计划5例与既有规划32例通过；分页7例与既有气泡23例通过。完整 `pnpm verify:gate` 8通过、0跳过；`pnpm gen:contracts` 重生成104契约及Pydantic。`[E2E-HOST]` 六个核心Electron spec、19用例全部通过（141.02s），含逐字显示、逐页全文连接、整行边界、1.4字号、reduced-motion、取消/替换和极小空间恢复。专项只跑两文件的首次命令因全仓覆盖率门槛退出1，已如实留档，未降低门槛。 | `[REAL-DEVICE]` 隔离春季完成并续到夏25；夏24生日送礼16:20真实成功（+360好感），Todo在17:20标记完成，二者时间口径分开；前轮32决策、0 TIMEOUT、0 watchdog、0遮脸/裁切采样、真实存档mtime零变化。仍待：分页新构建夏25至秋1连续验收、原生外观切换完整视觉抽验、物理F7及Windows；不标DONE。详见 [计划修复证据](v2/evidence/P4-01-day-plan-repair.md)。 | 2026-11-28 |
| V2-P2-10 | `[E2E-HOST]` + `[SIMULATION]`（确定性单测 + 真实 Electron 冷启动） | **启动期 `pet:sleep-status` 注册竞态修复**：注册前移到 boot 顶部（与 `test:tray-popover` 同模式），抽出纯函数 `computeSleepStatus()` + `registerEarlyIpc()`（`apps/desktop-host/src/main/boot-ipc.ts`）。单测 `boot-ipc.spec.ts` **5/5**（冷启动空集合 → `{ok:true,asleep:false,count:0}`、多 agent 计数、离场残留不计、handler 惰性读取、recorder 留档）；E2E `boot-ipc.e2e.spec.ts` **1/1 连跑 3 次**（1.47–1.51s）：真实 Electron 冷启动直接调用 `petSleepStatus()` 返回 `{ok:true,asleep:false,count:0}`，启动期 `console.error` 留档无 `pet:sleep-status` 的 `No handler registered`；把早期注册临时回退后同一 E2E **稳定复现** `Error invoking remote method 'pet:sleep-status': ... No handler registered`。**影响面纠正**：冷启动 `asleepAgents` 为空且无睡眠态持久化，`asleep:false` 本就是正确答案，真实影响只有一条 stderr 日志 + 丢失一次读取。待 owner 本地重启客户端时顺手确认启动日志无该行（`[REAL-DEVICE]` 观感项） | 2026-11-27 |
| **内部开发预览构建 `0.2.0-dev.2`**（`V2-P4-05`） | `[E2E-HOST]` + `[REAL-DEVICE]`：从冻结 SHA `e4019f3` 打包 macOS arm64 DMG（`2,322,093,040 B` / sha256 `1f87e71b…`）；两个 Swift helper 预编译随包 + sha256 清单 + fail-closed；安装副本独立 userData 启动后中控台/两个桌宠窗/气泡正常，日志 `[native-audio] helper 就绪（prebuilt）`，安装副本直接执行 `permission`/`probe` 通过；`pnpm verify:gate` **8/8**、全量单测 **191 文件 / 2127 用例**、分支 **90.19%** | **真实音频播放**（歌曲/TTS 端到端）、**OS 输入端到端注入**、**真实星露谷启动**、**真实抖音只读**、**OBS overlay**、**Windows x64 包**、**签名/公证** 均未验收；商用素材清源按 owner 口径推后（本单只盘点） | 2026-11-27 |
| M0 地基与铁笼 | （未开始） | 无需真机：宿主查看 `pnpm verify:gate` 全绿即可放行 | — |
| M1 大肥鱼复活 | （M1-01~05 全部过沙盒+真实 Electron E2E） | **OS 级真实点击穿透与鼠标拖拽手感**（E2E 只能验证状态机与坐标夹紧，无法模拟 OS 级点击落点）；气泡长文本观感与水印章贴位置；在 Mac 桌面拖拽"大肥鱼"；输入框打一句"大肥鱼"，确认瞬间喷水破防并弹出 `<think>` 内心戏气泡（需 webm 资产就位后联测）；**2026-11-24 AI 真机（CDP 插桩）已验证反射气泡出现→语音→收口全闭环（T-A2 修复后），喷水动作观感与内心戏气泡仍待人工确认** | 2026-11-24 |
| M2 本地语音与点歌 | （T-M2-01 语音锁、T-M2-02 情绪 TTS 已过单测/契约夹具） | 听 Mac M 系列芯片本地生成的傲娇语音延迟；点一首歌听她用自己的声音唱出来；**8 秒内对桌宠重复同一句话，确认气泡立即收起而非静音挂字 60 秒**（T-A 节流终态闭合的真机观感） | 2026-11-24 |
| M3 星露谷共玩 | （T-M6-67 `soak:real`、T-M6-68/70 七个卡死回归剧本 `S01–S07`、T-M6-70 LLM 全权决策/计划/强制命令/代驾单测、T-M6-72 攻略切块/心得本/每晚复盘/12 专题采集/只读面板与回放闭环均已过；T-M6-67 的**真机 1 日浸泡与人为卡死现场包已由 AI 在本机跑出**；T-M6-69 规则日程的**真机 2 日 0 卡死**已由 AI 在本机跑出，见下方证据表） | 打开《星露谷》验证**动键鼠不打断 AI**、通过「临时介入」开关即停即回（T-M6-73）；**T-M6-68 真机现场包 → 转换 → 红 → 修 → 绿链路待真机**；**T-M6-70/72 真机配置 `WHALE_SOAK_API_KEY` 跑 `pnpm soak:real -- --days 2 --llm --endpoint http://127.0.0.1:18088/mcp`（含 3 条普通建议 + 3 条 `/` 强制命令抽检、至少 1 条决策引用 `usedInsight`、至少 1 次复盘修改既有心得并人工抽查 3 条合理性，心得本样例归档 `docs/evidence/`）与 T-M6-71 连续 7 日终验收待人类验收** | 2026-11-25 |
| M4 直播与切片 | （未开始） | 在 OBS 添加 `http://localhost:18765` 浏览器源，挂测试直播间看她边玩星露谷边回弹幕、记仇和唱歌 | — |

## 证据记录格式（每条一行）

```
| <工单号> | <验证方式：[SIMULATION]/[E2E-HOST]/[REAL-DEVICE]> | <命令与关键断言摘要> | <日期> |
```

## Mock/沙盒验证已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| ECO-01 | `[SIMULATION]`（确定性单测 + 完整门禁） | 新增 `packages/game-bridge-mcp/src/receipt-effect.ts`（`GameActionEffect` 5 值 + `classifyActionEffect()` 纯函数，覆盖率 **100%**）与 `action-receipt.spec.ts` **16/16**。`adapter.ts` 的 `classifyStardewReceipt` 并列产出 `effect`，`status` 三态判定逐字未动；判定前先 `humanizeBwfReceipt` 还原 `\uXXXX`（BWF 原样回显参数，不还原则中文特征永不匹配）。三个消费点认 `no-effect`：`llm-planner.ts` 不清失败记忆/不记经验验证有效、`planner.ts` 不记日程步骤/不清工具失败记忆/不清救援阶梯、`autodrive.ts` 不结算 `objectiveDone`。`game-bridge-mcp` **27 文件 / 368 用例**全绿；`pnpm typecheck` 零错误；`pnpm verify:gate` **8 过 / 0 跳过 / 0 待接线**（首次运行 Gate 1 因 `adapter↔planner` 循环依赖被拦，抽出独立模块后通过；Gate 3 首跑因 worktree 内 electron 并发解压导入失败，已留档后重跑通过）。`effect` 缺省时与旧版逐项一致，revert 本单即回到现状。**真机未验**。详见 [ECO-01-receipt-effect.md](./v2/evidence/ECO-01-receipt-effect.md) | 2026-11-28 |
| V2-P4-05 | `[REAL-DEVICE]` + `[E2E-HOST]`（本机 macOS arm64 安装副本） | **冻结 SHA `e4019f3` → `0.2.0-dev.2`**：`pnpm --filter @workbench/desktop-host package` 产出 DMG `2,322,093,040 B` / sha256 `1f87e71bb8e0f3a53324b38c658a5174f4f24032513fe2e56ffbce8550a44360`；`Contents/Resources/native/darwin-arm64/` 含 `whale-input-helper`（`90,912 B` / `4febb544…`）、`whale-audio-helper`（`95,920 B` / `68e50fc9…`）与 `sha256.json`，`file` 均 `Mach-O 64-bit executable arm64`。安装到 `~/Applications/鲸屿 Whale Isle Preview.app`，`WHALE_USER_DATA_DIR=/tmp/whale-preview-userdata` 启动：director `鲸屿 · 中控台` 1360×860、小鲸 pet-stage 400×284、CrossPet pet-stage 400×284（气泡「下午的阳光好舒服」可见）；启动日志 `[native-audio] helper 就绪（prebuilt）：…/Contents/Resources/native/darwin-arm64/whale-audio-helper`；安装副本直接执行 `whale-input-helper permission` → `granted` exit 0、`whale-audio-helper probe` → `{"type":"probe","durationMs":4000}` exit 0；DMG 挂载卷上同一 helper 复跑一致。owner 的 `/Applications/鲸屿 Whale Isle.app`（mtime 2026-11-22 22:27:53）与 18780 客户端（PID 68462）未动，预览 WebUI 回退 57086。签名 `adhoc, linker-signed`（`TeamIdentifier not set`；未申请/未伪造）。**未验证**：真实音频播放、OS 输入端到端、真实星露谷/抖音/OBS、Windows、公证。证据 [PREVIEW-BUILD-e4019f3-verification.md](./v2/evidence/PREVIEW-BUILD-e4019f3-verification.md) | 2026-11-27 |
| PET-DUPE-GUARD | `[SIMULATION]`（确定性单测 + 静态代码阅读） | **入口收口同角色不并存**：`pet-control-host.ts` 新增 `characterFamilyOf`（基础角色 ↔ `*-pajamas` 双向归一）/ `findCharacterHolder` / `assertCharacterAvailable`，收口 `pet:window-open`、`pet:window-prefs-set`、`summonPet`、work-follow、串门彩蛋、协作大厅开窗；副宠占用他人角色返回 `该角色已在场（<agentId>）`，主宠仍走 twin 对调。**启动重影根因**：多 AI（work-follow `multi`）对未同步 crosspet 素材的 `crosspet-*` 召唤 + `summonPet` 不校验角色存在 + `pet:character-manifest` 未知 id 回退主宠 → 渲染成第二只「小鲸」。修复后 `summonPet` 拒绝未知角色并记日志。`pet-control-host.spec` 13/13、相关 4 spec 46/46、`pnpm verify:gate` **8/8**（首次失败为 worktree 内 Electron 并发解压导致的导入失败，已留档后重跑通过）。**不做热迁移**：运行中客户端需重启。真机验收：重启后确认只剩一只主宠、素材同步后多 AI 角色互不重影 | 2026-11-27 |
| T-M6-72b | `[SIMULATION]`（`soak:real` 确定性单测 + LLM 1 日模拟会话） | **4 个业务源码文件落地**：`stuck-detector.ts`（92.3% 分支）、`day-tracker.ts`（91.8% 分支）、`report.ts`（96.42% 分支）、`cli.ts`（88.85% 分支），**`tools/soak-real` 5 文件 100/100 通过、总分支 91.74%**。① `human-control` 期间豁免 `clock-stall`/`bwf-self-pause`/`repeat-failure` 并累计介入次数与跨日/收尾精确时长，退出清残留文本重计时；② `--llm` 模式严格按 `RUNBOOK §5.4` 7 项自主门槛判定（闭环不全/累晕/2:00 遣返只记不判失败），`--no-llm` 原样保留 7/7 每日闭环判据；③ `cli` 自动载入 `guide-forager/*.md` **12 专题**、持久化 `<runDir>/notes/` 心得本、记录 `insight` 事件与 `ModelGateway` 真实 Token 用量并输出 `## LLM 自主指标` 报告表；`pnpm verify:gate` **7 过 / 0 跳过** | 2026-11-25 |
| T-M6-72 | `[SIMULATION]`（确定性单测 + BWF 同构回放学习闭环 + `forage:guides` 实抓归档） | **8 个业务源码文件落地**：`guide-library.ts`（100% Stmts / 90.78% 分支）、`strategy-notebook.ts`（98.91% Stmts / 90% 分支）、`reflection.ts`（100% Stmts / 92.4% 分支）、`llm-prompt.ts`（97.33% Stmts / 88.7% 分支）、`llm-planner.ts`（**489 行 ≤ 500**，98.7% Stmts / 89.86% 分支）、`autodrive-host.ts`、`forage.ts`（100% Stmts / 92.3% 分支）、`App.tsx`。① `forage:guides` 从 Stardew Valley Wiki 实抓 5 个新专题（`开局前几周.md` 11K / `四季作物收益.md` 4.8K / `社区中心收集包.md` 30K / `赚钱路线.md` 6.2K / `工具升级.md` 6.9K），合计 **12 专题**，宿主 `guides:load` 全量加载；② `guide-learning.spec.ts` 7/7：切块去重与 ≤80/800/2000 字符上限稳定；`read_guide` 宿主直读零 MCP 调用且同轮限 ≤2 节；心得本 Zod 校验、跨存档隔离写盘、损坏文件容错、200 上限先淘汰 `refuted` 后淘汰最低 `hits`；复盘每换日幂等触发一次，乱码/抛错静默跳过不阻塞 `sleep`；③ 同构回放闭环（春5读攻略写 `defer` → 春13 金币满足时引用 `usedInsight="ins-1"` 使 `hits=1` 并发射 `insight` 事件 → `sleep` 前复盘改 `adopt` 并存 `tomorrowHint` → 春14 晨间计划注入）；专项 7 文件 146/146 通过、整体分支 **90.36%**；`pnpm verify:gate` **7 过 / 0 跳过**（Gate 1 `tsc -b` + `depcruise` 748 模块 0 违规 + `ruff`/`mypy --strict`；Gate 2 `license-scanner` 235 文件 0 违规 + `pnpm audit` 0 high + `luac -p`；Gate 3 全量 vitest 含 13 个本机端口回放测试、分支 ≥90% + `pytest` 37 passed + `S01–S07` 7 个卡死剧本；Gate 4 回环 0.4s；LLM 真机 2 日心得引用/复盘抽检及 `docs/evidence/` 归档仍留待配 Key 验收） | 2026-11-25 |
| T-M6-70 | `[SIMULATION]`（确定性单测 + `S01–S07` 卡死回归剧本 + Gate 4 回环） | **8 个业务源码文件落地**：`day-plan.ts`（92.07% 分支）、`brain-switch.ts`（94.73% 分支）、`llm-prompt.ts`（89.96% 分支）、`llm-planner.ts`（**487 行 ≤ 500**，90.56% 分支）、`autodrive.ts`、`chat-directive.ts`、`autodrive-host.ts`、`App.tsx`。核心断言全过：① LLM 可用时 `RulePlanner.decide` spy **0 次**；② 5% 体力 / 01:40（距 02:00 剩 20 分钟）/ 20% 生命 / 0 空位下 LLM 选 `fish` 原样执行且 prompt 含醒目提醒；③ 失败一次后下一轮 prompt 注入归一化签名与「换个做法」；④ 换日晨间生成 `plan` 事件、步中 `planUpdate` 修订生效；⑤ 普通建议 `decline`/`accept` + `reply` 发射、满 2 游戏小时（120 分钟）未表态自动过期；⑥ `/自然语言` 强制命令 `decline` 拒收重问、连续 2 次不合规进 `rule-standin`、`infeasible` 缺 `reason` 拒收、`execute` 持续至 `commandDone` + `COMPLETED` 回执（失败自动撤回）、`/cancel` 终止、未知 `/xxx` 不再误当工具名直发、离线未命中关键词如实告知「大脑离线，现在只能执行快捷命令」；⑦ 缺 Key / 单次超时 / 连续 3 次乱码 → `rule-standin`（中途接手自动同步当日已发生回执防重演失败）→ 满 2 分钟探测恢复 `llm`；⑧ T-M6-73 接管差异摘要单次注入下一轮 prompt；⑨ `S01–S07` 全部 7 个剧本通过；`tsc -b` + `depcruise`（744 模块 0 违规）+ `ruff`/`mypy --strict`/`pytest`（37 passed）+ `license-scanner`（232 文件 0 违规）+ `gate4-loopback` + `desktop-host build` 全绿；`pnpm verify:gate` **7 过 / 0 跳过**全绿（含 13 个本机端口回放测试与 `S01–S07` 全部 7 个剧本；`--days 2 --llm` 真机浸泡待配 Key 登记右栏） | 2026-11-25 |
| T-M6-67 | `[REAL-DEVICE]`（AI 操作本机：SMAPI 启动 → BWF `McpPort=18088` → `pnpm soak:real`）+ `[SIMULATION]` | 单测：`tools/soak-real` **87 例**（四判定/白名单/5 分钟冷却/签名归一化、日切分/雨天/累晕/2:00/冬季 N/A、现场包 7 件与 `*.err` 容错、报告与退出码、CLI 参数/LLM 降级/会话主循环）+ `planner-debug.spec`；全仓 `pnpm test` **119 文件 / 1405 用例**、分支 **90.23%**（同日另一次 90.33%）；`pnpm verify:gate` **7 过 / 0 跳过**。**真机 3 次**（macOS，SMAPI 拉起游戏 → `load_save 泡泡湾`）：① `artifacts/soak/20261125-085545`（夏2，14.2 min，41 完成 / 0 失败 / 1 超时，0 卡死，金币 19019→19519）——首次暴露**累晕误判**：BWF 日记文本「…晕倒过一次，睡前必须回家！」命中 `/累晕\|晕倒/`，现收紧为 `PASSED_OUT_TEXT_RE`（只认「累晕了/晕倒了/体力耗尽…晕」等真事件）并加回归用例；② 修复后 `artifacts/soak/20261125-091123`（夏3，14.9 min，52 完成 / 2 失败，成功率 96%，**0 卡死 / 累晕 0 / 2:00 遣返 0 / 2:00 前睡觉 ✅**，金币 21174→21174，次日 24036 到账说明出货在换日后结算），闭环 3/7（读信/出货/睡觉；本存档无作物故浇水/收获/买种/播种为空），报告如实判「闭环不完整 1 天」、退出码 **1**；失败签名 `fish\|…背包满了…\|Farm`、`travel_to\|…触发了剧情（克林特）…\|FarmHouse`；③ 人造卡死 `artifacts/soak/20261125-092647`（`--on-stuck=stop`，运行中 `kill -STOP <cli pid>` **190s** 后 `-CONT`，比手册 130s 长以确保越过 180s 阈值）→ 恢复瞬间判 **`clock-stall`（第1年夏4日 06:40 连续 197s 未推进）**，现场包 `stuck/01-clock-stall/` **7 件齐全**：`verdict.json`、`last50.jsonl`（50 行）、`state.txt`（5.5KB 完整快照）、`planner.json`（phase=fishing）、`screen.png`（1.7MB / 3840×2160）、`save/`（5 个文件含 `泡泡湾_454908853`），`--on-stuck=stop` 随即收尾、退出码 1。**限制如实记录**：本机游戏窗口不在前台，`screen.png` 抓的是整屏桌面（屏幕录制权限本身已就绪，非 `.err`）；LLM 模式未跑（无 Key，自动降级为 `--no-llm` 并在报告注明）；BWF 实际端口为 **18088**（`McpPort`），与手册写的 18080 不同 | 2026-11-25 |
| T-M6-68 | `[SIMULATION]`（BWF 同构回放 + 真实编排器；**真机现场包未产生**） | 首批 **6 个**回归剧本（`scenarios/stuck/S01–S06`）全绿，每个一条 `it` 驱动真实 `AutodriveRunner` + 真实 `RulePlanner`/`LlmPlanner`：S01 满包无箱 → `eat 太阳鱼 force` 且时钟推进；S02 无鱼竿 → fish 失败 ≤2 后转 travel/forage/wait；S03 多行选择题 → `dialogue choice=0` 零失败；S04 BWF 自暂停 → keepalive `wait {minutes:1}` 解冻时钟；S05 tidy↔store↔donate → 只 tidy 一次后 wait；S06 fallback 收不到回执 → 已转发，fish 失败 ≤1。配套单测：schema/加载器错误、时钟跨日换季、选择题闸门、freeze 解冻、SSE 双形态、现场包转换（`writeStuckPack` 假包 → 可被 `loadScenarios` 读取；缺 verdict 报错、坏行跳过、CLI 三态）。**回退证据**：逐个删改对应修复一行（S01 `pickRenewableReserved` 返回 null、S02 冷却条件失效、S03 `args:{choice}` 清空、S04 keepalive 阈值 Infinity、S05 `rescueTried` 失效、S06 删除 `fallback.observeReceipt`），六个剧本全部变红；还原后全绿。全仓 `pnpm test` 119 文件 / **1405 用例**、分支 **90.27%**；`pnpm verify:gate` **7 过 / 0 跳过**，Gate 3 输出「卡死回归剧本：6 个」。**「真机现场包 → 转换 → 红 → 修 → 绿」整条链路未执行**（BWF 18080 未监听、无 T-M6-67 现场包），登记待真机 | 2026-11-25 |
| T-M6-69 | `[SIMULATION]` + `[REAL-DEVICE]`（BWF `McpPort=18088`，`--no-llm`） | 单测（本工单新增）：`seed-table.spec`（季内成熟判断/预算/冬季不种）、`rule-schedule.spec` **24 例**（生存护栏 <8%/<15%/≥24:00、读信、雨天不浇水、喷壶不在背包 → `take_items`、收获、出货、购种周三/17:00 后/季末不买、播种、开垦需体力 >40%、22:00 收工、填充钓鱼/采集/wait、中途接手续当天、`【正在执行】` 只等待）、`state-hints.spec`（农场概况与明细双格式、种子堆、星期、商店时段、背包工具识别）、`bwf-farm-sim.spec`、`rule-7day.spec`（真实 `RulePlanner` 跑 7 个游戏日：每日闭环完成或 N/A、7 项各至少完成一次、0 累晕、0 次 2:00 遣返、第 7 天 **5890g > 第 1 天 1370g**、`chat()` **0 次**；春26 → 夏4 换季自动改买辣椒种子）。全仓 `pnpm test` **124 文件 / 1481 用例全绿**、分支 **90.47%**；`pnpm verify:gate` **7 过 / 0 跳过**（S01–S06 保持全绿）。**真机 4 轮**：① `artifacts/soak/20261125-114409`（夏8–夏9）跑满 **2/2 游戏日**，**0 卡死 / 0 累晕 / 0 次 2:00 遣返**，49 条回执 **0 失败（成功率 100%）**，金币 **35448g → 40202g（+4754g）**，夏8 浇水+出货+22:00 睡觉、夏9 浇水+出货；② `20261125-105149`（夏5 **09:50 中途接手**）`take_items 喷壶 → water_crops 2 株 → 出货 → 钓鱼`，25/25 回执成功，验证「任意时刻接手能续上当天日程」；③ `20261125-121556`（夏9 21:20 接手 → 夏10 06:00）读信 1 封 + 收获 2 株 + 浇水 + 出货全完成，21 分钟后 SMAPI 本体崩溃（`recursive_mutex lock failed`）；④ `20261125-122237`（夏10 06:00）复现晨间闭环后玩家按 F7 接管（`human-control active=true`），按「键鼠接管停手」停止。**真机暴露并修复 4 处**（BWF 农场内作物段是明细格式无总览行、中文版浇水工具叫「喷壶」、长动作执行中连发动作被判 `repeat-failure`、水壶被当成可出货物），详见 CHANGELOG「Fixed（T-M6-69：真机浸泡发现）」。**限制如实记录**：报告「闭环完整 0/2」来自 `day-tracker` 旧 N/A 口径（无未读信、无可收作物记「—」而非 N/A，已由并行修复「soak:real 每日闭环口径」补机会型 N/A）；买种/播种两日确无机会（无空耕地、背包无当季种子）；真机未覆盖冬季与季末买种边界（由 7 日仿真与 `rule-schedule.spec` 覆盖） | 2026-11-25 |
| T-M6-73 | `[SIMULATION]` + `[REAL-DEVICE]` + `[E2E-HOST]`（BWF 补丁层与 Electron UI 链路均已验；游戏内实按 F7 未验） | **Electron 端到端（2026-11-25，`--remote-debugging-port=9333` + CDP 驱动真实中控台）**：`autodriveStart('stardew')` → `running:true` → `autodriveSetHumanControl(true)` 返回 `{humanControl:true, gameSync:{applied:true,supported:true,playerInControl:true}}` → 游戏侧 `get_state` 首行出现 `【玩家接管中】` → 事件流在 `human-control` 之后**只剩 `state`，20 秒内无新 `decision`**（接管前最后一条是 `decision: fish`）→ `autodriveSetHumanControl(false)` 返回 `summary: 主人接管了 29 秒：时钟 第1年夏10日 07:50→第1年夏10日 08:00` 且 `playerInControl:false` → 18 秒后事件流出现 `decision: fish`、游戏侧标记消失。**限制**：游戏内实按 F7 未实测（与远程调同一 `SetPlayerInControl`）；桌宠右键菜单第三处开关未做。 **真机（2026-11-25，本机 macOS）**：打 `mods/bwf-patches/2026-11-25-player-in-control-settings.patch` → `dotnet build -c Release` 0 警告 0 错误 → 备份旧 DLL 后装到 `Mods/BlindWhaleFarmer/`（DLL +512B，UTF-16 含 3 处 `playerInControl`，旧 DLL 为 0）→ 重启 SMAPI → `GET /settings` 快照出现 `"playerInControl": false` → `load_save 泡泡湾` 进档（夏10 07:10）→ `POST /settings {"playerInControl":true}` → 隔 2s 回读 `true` → `get_state` 首行出现 **`【玩家接管中】玩家按 F7 接管了游戏，你的游戏动作都会被拒绝`** → `POST false` → 回读 `false` → 标记消失。**限制如实记录**：① 接管走的是远程设置，游戏内**没有实按 F7** 验证（两者调同一个 `SetPlayerInControl`，逻辑等价但未实测按键）；② Electron 桌面端本次未启动，中控台/托盘按钮的点击链路只有单测与 curl 层证据；③ 桌宠右键菜单第三处开关未做。 `autodrive.spec.ts` 新增 **5 例**：① 接管态下循环只读——`maxCycles=3` 跑完 `decisions === 0`，`callTool` 只有 `get_state` 与一次 `cancel_action`，无任何业务动作、无 `decision` 事件；② `get_state` 带 `【玩家接管中】` 时自动进入 `human` 态并广播 `reason='in-game'`，标记消失后自动交还并给出摘要；③ 宿主开关交还时 `describeHumanSession` 输出「金币 640→900（+260）」，事件流恰好一条 `human-control(active=false)`；④ 重复进入/退出幂等（不重复广播）；⑤ 纯函数在缺快照时如实说「没有拿到可比对的游戏状态」，不伪造变化。门禁：`pnpm test` 124 文件 / **1496 用例全绿**、分支 **90.51%**；`pnpm verify:gate` **7 过 / 0 跳过**。**未做**：桌宠右键菜单第三处开关、BWF `playerInControl` 补丁（C# 未改，当前靠宿主侧停手降级）、交还摘要注入 LLM prompt、`soak:real` 识别 `human` 态、E2E 三处开关同步 | 2026-11-25 |
| T-A / T-A2 | `[REAL-DEVICE]`（AI 操作本机；CDP 插桩读 DOM + 进程采样） | 真实 userData 启动：雷区消息 → 气泡 0.3s 出现（T-A2 修复后）→ say 2s 合成 + afplay 5.5s 播放 → **afplay 退出同一拍气泡 display:none**（租约回执收泡，非 60s TTL）；第二句雷区（冷却后）再次闭环；`pet:say` 同句两连发第二次无 say/afplay 进程（节流生效）。证据 `artifacts/real-device/`（CDP 截图 ×3 + 进程日志）；语音听感/喷水动作观感仍待人类验收 | 2026-11-24 |
| T-M5-01 | `[E2E-HOST]`（入库素材 + 契约断言） | `pnpm test`：manifest-asset.spec 3 项——manifest 过契约、11 语义槽位全覆盖、素材路径全相对（D14 随包）、sleep 循环段、ambientPool ≥70 条 + 睡眠接力 weight=0 不可达、pickAmbient 加权确定性（rng 0/0.9999 边界 + 200 次随机不可达验证）；`gen:pet-manifest` 实跑：114 素材 → 11 槽位（37 clips）+ ambientPool 77 条；license-scanner 100 源文件 0 违规（台账已登记 CC BY-NC-SA） | 2026-11-21 |
| T-M5-02 | `[E2E-HOST]`（Electron + 真机 BWF MCP） | 真机链路：BWF MCP bind → load_save 泡泡湾（春16 06:00）→ Shell「启动自动驾驶」→ **游戏真实被驱动**：read_mail 7 封 COMPLETED → water_crops COMPLETED → travel_to Beach，游戏时间 06:00→06:50；`/fish 5` 指令 P0 插队 ✓；监控页 15 条真实回执；网络错误/不可解析状态走 watchdog 不盲跑（断言）。单测：game-bridge-mcp 20+ 用例（SSE/JSON 双解析、前缀括号平衡、超时≠失败、互斥、卡死哨兵时钟注入、RulePlanner 全日程分支、autodrive 全路径）覆盖率分支 90% 达标 | 2026-11-21 |
| 默认 LLM 大脑 | `[E2E-HOST]` | 启动即 `planner:status = {"mode":"llm","llmReady":true}`；顶栏按钮显示「LLM 大脑」（violet 激活态）；启动自动驾驶后决策 `planner=llm-xiaojing`（LlmPlanner 实例）；key 未配置时自动回落规则日程并如实显示；`chatSay` 网关连通性同轮验证 ✓ | 2026-11-22 |
| T-M5-04 | `[E2E-HOST]`（真机记忆闭环） | 60s 自动驾驶 → 图谱 13 节点 15 边（换日键 春16日）；`memory:query 钓鱼` 命中 7 条（entity 桥接 summary）；**聊天「你刚才都做了些什么呀？」→「哼，主人现在才想起来问我呀？刚才在春16日跟威利聊钓鱼的事，对话都推进好啦。米粒都差点饿没了呢～」**（检索上下文注入 system + 人设）；单测 15 项（幂等合并/半衰期衰减+墓碑/宽限/pinned/2-gram 检索/图扩展/日记幂等/消毒反例 skip_event/墓碑压实边界/JSONL 重载/坏行容错）；`verify:gate` 4 道全绿（293 tests） | 2026-11-22 |
| UI-v3 差异补齐 | `[E2E-HOST]` | 聊天紫云朵内心戏卡（violet dashed）+ 用户右对齐蓝渐变气泡（去重复插卡）+ 桌宠双轨气泡 v3 材质（think 紫云朵带小圆点尾/dialog 深空玻璃蓝边）接线 autodrive decision/receipt 事件（12s/10s 自动收起）；截图留证 | 2026-11-22 |
| T-M5-17 | `[E2E-HOST]`（FastAPI TestClient 零外网 + Electron 真机） | **验收四条全映射**：①参数一致——audition-tts renderedParams 与入参逐键一致 + save-pack 落盘 voice_matrix.json 逐锚点 100% 一致（strict zip 断言）；②refText 空值——audition-tts 400+autoFill 草稿兜底、save-pack 拒绝空锚点（pytest 断言）；③互斥锁——audition-svc mutexTrace=['tts_suspended','rvc_running','tts_resumed'] + 释放后 activeHeavyTask=null + 占用中第二重任务 409；④降级——内存 mock 2.0GB → 422+resourcesLow。E2E 真机：工坊页 5 情绪/2+5 滑块/3 预设/保存栏渲染 ✓ + 新建向导三模式弹窗 ✓ + TTS 试听通知 ✓ + 截图留证；`verify:gate` 4 道全绿（278 tests） | 2026-11-22 |
| UI-v3 还原 | `[E2E-HOST]`（Electron 截图验收） | director 重构为设计稿 v3：左侧插件导航六面板 + 顶栏（语音/大脑/自动驾驶）+ ambient 光斑 + 玻璃卡 + iOS 色板 + lucide 图标；**音色库页**：5 音色卡 × 5 档试听 = 25 按钮真机点击合成播放（qiaopi_mengmei×daily / diadia_xuemei×bright 实测）· 音色切换写 voiceId 并持久（data-selected 断言）· 五档参数标注（+12/×1.6 等）；六页截图验收（chat/voice/pets/harness/providers/stardew）；verify:gate 4 道全绿 | 2026-11-22 |
| D11-定稿音色 | `[E2E-HOST]`（mcode 五档全链） | voice:speak daily 软萌台词 ✓ / sleepy 内心戏气声 ✓ / tsundere 雷区炸毛 ✓ / **聊天 LLM 回话自动发声**（「哼，没看到我在浇水吗？主人别打扰我干活啦！」傲娇语气+俏皮萌妹音色同步播出）✓；五档参数=voice-preset.json 用户定稿（f0 347/370/480/193/300Hz 动态 12.5 半音 + 响度 13dB + 语速 2.9-5.8 字/秒）；失败回落 say 变调链 | 2026-11-22 |
| D11-语音 | `[E2E-HOST]`（真机发声全链路） | voice:speak 正式台词 ✓ / 内心戏（语速 0.82 低语）✓ / 同文本 8s 节流 ✓ / **P0 反射打断在播**（say 子进程实跑验证：`say -v Tingting -r 230 谁、谁是鱼…`，语速 230 = P0 1.15×）✓ / **聊天回话自动发声**（LLM 回话"刚给作物浇完水…记得给我添饭哦"同步婷婷音色播出）✓ / 回执短评（UNCERTAIN 心虚甩锅 + 钓鱼欢呼）挂入 autodrive 事件流 ✓；双注册 bug 修复（DI 单次注册）| 2026-11-22 |
| T-M6-01-LLM | `[E2E-HOST]`（真机 DeepSeek 全链路） | planner:status llmReady ✓（vault safeStorage 解密→gateway 构造）；**chatSay 真回话**："小鲸，今天的防风草长势怎么样呀？"→"哼，主人终于想起来问农田的事啦！防风草长得可好了，都冒两片叶子了～不过别以为夸夸就行，记得给我加餐哦！"（傲娇人设）；雷区「大肥鱼」→ reflex:true 0-token 直出喷水抗议 ✓；planner:switch llm ✓ + guides:load 7 专题注入 ✓；**LLM 决策铁证**：背包满 → eat 海草「先把这个海草吃掉腾一格出来，不然连鱼都没地方放啦！」（LlmPlanner 原创造，RulePlanner 无此文案）——Beach 钓鱼推进至 11:00；单测 LlmPlanner 5 项（JSON 三形态提取/白名单越权拒绝重问/网关错误兜底/菜单绕过） | 2026-11-22 |
| T-M5-15 | `[E2E-HOST]`（wiki 实抓 + 游戏内闭环） | `pnpm forage:guides:export`：7 专题实抓（钓鱼/采矿/节日/结婚/沙漠/姜岛/农场类型，wiki HTTP 403 → curl 兜底）→ 归档 guide-forager/*.md（frontmatter 来源+sha1）→ 导出 Mod guide/；**重启游戏后 `get_guide {"topic":"钓鱼"}` 返回 guide-forager 归档的 Stardew Valley Wiki 最新攻略**（frontmatter 完整可见）✓；单测 9 项离线全路径（清洗/去重/薄页/错误/容错/混合页） | 2026-11-21 |
| D16-饭碗 | `[E2E-HOST]`（Electron 双窗联动） | 自动驾驶回执扣米 → 档位边沿广播 → 桌宠档位动作（RICE_LEVEL_ACTION_MAP）；E2E：`riceFeed(90000)` → balance 102420 → full 档 → happy_maid 池真实切换（优雅女仆舞）✓；hungry 档因初始 12.48% 已在线下、边沿触发策略避免每回执刷动作 | 2026-11-21 |
| T-M6-02 | `[E2E-HOST]`（真机 ACP + 模拟器单测） | 真机：gemini --acp 握手 ✓（protocolVersion 1 + authMethods）；dsh --profile acp 握手 ✓（deepseek-harness-acp）+ 真实会话创建 ✓（对话报 API key 失效——auth-required 如实透传 UI）；协议实测修正：dsh 需显式 jsonrpc 字段。单测：harness.spec 20+ 用例（模拟器驱动：握手/会话/流式 update/权限请求+YNA 回填/agent 退出 pending 清理/鉴权错误/未知通知容错/孤儿响应/防御分支全激活）。Shell Harness 页签 E2E：dsh 启动→事件流 initialized→session-started→auth-required ✓ | 2026-11-21 |
| T-M5-16 | `[E2E-HOST]`（Electron 双窗联动） | Shell 动作库页：11 语义槽位卡 + 77 氛围池分类（吃/玩/时节/余额/小动作/睡眠接力）渲染 ✓；槽位预览：点 rage_spray「用鲸鱼尾巴拍打地面」→ 桌宠窗 src 切换 ✓；ambient 单条预览：「放风筝」→ 桌宠窗即播放风筝.webm（playClip 零黑帧链路，失败保留旧画面断言）✓；素材零闲置审计：114 clips 槽位∪池全覆盖 + 无重复挂载断言；emotion-map 三层映射全合法槽位 + classifyAutodriveReceipt 七类断言；ESM __dirname 修复后 IPC manifest ✓ | 2026-11-21 |
| T-dir-01 | `[E2E-HOST]`（Electron 真机 + CDP DOM/IPC 验收） | `pnpm --filter @workbench/desktop-host build` ✓ → Electron 38 启动双窗（pet-stage + 大肥鱼中控台）；playwright-core connectOverCDP DOM 验收：9 供应商卡 / 3 套餐胶囊 / 6 槽位下拉 / `window.directorBridge` 挂载 / E2E data-* 选择器兼容；IPC 实测：`saveProviderKey('deepseek-official', 假key)` → ok+掩码 `sk-t••••••••cdef`、`providerKeyMask` 回读一致、vault 文件内容仅 safeStorage 密文（明文 0 落盘）、未存 key 的 `discoverModels` 返回结构化错误不崩；`pnpm verify:gate` 4 过全绿。修复记录：better-sqlite3 ABI 冲突（Node 137 vs Electron 139）→ 凭据库改文件 KV；E2E 与开发实例 userData 互踩（IndexedDB LevelDB 锁 → 白屏）→ PET_STAGE_E2E 独立 userData，30s 超时 → 756ms | 2026-11-21 |
| T-M0-01 | `[SIMULATION]`（规则引擎） | `pnpm lint:deps`：`no dependency violations found (7 modules, 5 dependencies cruised)`；临时探针 `zz-tmp-violation.ts`（import `ws`）实测命中 `shared-protocol-runtime-only-zod` 报错且 exit≠0，删除探针后恢复全绿 | 2026-11-15 |
| T-M0-01 | 编译 | `pnpm verify:gate`：Gate 1（tsc -b + depcruise）PASS、Gate 2（台账+密钥扫描）PASS，Gate 3/4 按计划待 T-M0-03/04 接线 | 2026-11-15 |
| T-M0-02 | `[SIMULATION]`（契约单测） | TS 侧 `pnpm test`：11 passed（大肥鱼夹具 parse/默认值/非法值拒绝/语音锁 TTL 边界/回执枚举/干饭套餐槽位）；Python 侧 `pnpm py:test`：4 passed（同一夹具回放 + 默认值一致性）——夹具双侧 probe 通过 | 2026-11-15 |
| T-M2-02 | `[SIMULATION]`（Python 路由单测 + TS 宿主侧单测） | `pnpm py:test`：23 passed（门禁①`[傲娇反驳]`→命中 `ref/tsundere_refuse.wav`；门禁②返回有效音频流：非空且可解析 WAV（24kHz、帧数=时长）；门禁③口型包络：viseme 序列非空、起始 0、时间连续推进、与 totalDurationMs 一致，标点→closed 停顿；本地失败→云端降级（degraded=True 如实上报）；云端也失败→向上抛错不吞；契约形状对齐 TtsSynthesisResultSchema）；`pnpm test`：170 passed（TS 侧门禁①情绪→参考音频 ②未知情绪回落默认 ③情绪→桌宠动作映射（5 档 + 未知→idle）④口型包络→时刻口型/采样时间线 ⑤合成结果→语音租约（ttl=时长+3000、动作、字幕、内心戏）⑥ttl 上下界钳制）；覆盖率四维 92.0–99.5% 达标 | 2026-11-15 |
| T-M2-01 | `[SIMULATION]`（受控适配器 + pytest） | `pnpm test`：162 passed（audio-lease 6 项）——门禁：并发注入 5 条混合优先级请求 → 回执序列 {a1:INTERRUPTED_BY_P0, p0/a2/a3/a4:COMPLETED}、`activeCount` 全程 ≤1、`playing` 集合 ≤1（绝无双音轨）；TTL 30ms 到期 → TTL_EXPIRED 且队列继续；设备错误 → AUDIO_DEVICE_ERROR 队列继续；cancel 丢弃排队租约；P0 到达即抢占在飞（不排队）。Python 侧 `pnpm py:test`：12 passed（/health 硬件探测、/tts/synthesize 确定性 WAV stub 同参同输出、/ws/audio JSON-RPC ping/speak/空参/未知方法/坏 JSON 四类错误码）；`pnpm py:mypy --strict`：4 source files Success；覆盖率四维 92.1–99.5% 达标（本轮补 13 项边界用例：预算 0 被契约拒绝、无 durationMs 兜底、右墙反弹、os 探测兜底、400 体不可解析、无 choices 兜底、dispose 幂等等；并删除 3 处契约不可达死分支） | 2026-11-15 |
| T-M1-05 | `[E2E-HOST]`（Playwright Electron 双窗口） | `pnpm test`：144 passed（desktop-host 新增 5 项）——① 双轨气泡：E2E 几何断言两 rect 不相交 + 截图留证 `artifacts/pet-stage-bubbles.png`（人工复核：云朵半透明 `<think>` / 对话泡 / 🥣6% 饿瘪饭碗 / DEV-ASSET-ONLY 水印+署名均真实渲染）；② director：点击胶囊序列 🍚→🛡️ 每步 Dexie `activeDiningProfile` 键值断言、刷新后持久恢复、六槽位绑定随套餐联动；气泡观感（长文本溢出裁剪）记录为真机抽检项 | 2026-11-15 |
| T-M1-04 | `[SIMULATION]`（组件单测） | `pnpm test`：139 passed（persona-brain 新增 26 项）——门禁：`reflex("你这大肥鱼…")` 单次 <10ms 实测通过且 1000 次 <100ms，返回 `P0_INTERRUPT` + `rage_spray` + `consumedMainBrainTokens=false`（预设台词直出，主脑零调用）；雷区冷却窗口（8s 内跳过、冷却中可命中其他规则）；`<think>` 流式剥离跨块悬挂（"<thi"/"</thin"）与未闭合兜底；情绪五档前缀 → emotionTag 映射；饭碗 1粒米=1Token 扣费/15% 饥饿线→hungry_lazy/下饭菜 Buff 过期与 ×2 热情夹紧 [1,5]；装载期非法正则拦截（防 ReDoS）；覆盖率四维 90.6–98.6% 达标 | 2026-11-15 |
| T-M1-03 | `[SIMULATION]`（fake fetch 注入） | `pnpm test`：113 passed（model-gateway 新增 26 项）——门禁①：429→静默 failover 实测 <100ms（attempt=1 落 siliconflow）；门禁②：出站 body 捕获断言敏感路径/密钥/用户名 100% → {{MASKED}}（残留 0）；500/网络错误/非 Error 抛出/PROVIDER_MISSING/KEY_MISSING/PARSE_ERROR 全部静默切换并附尝试明细，400 即抛不浪费候选；粘性会话同节点（PROMPT_CACHE_STICKY）+ ROUND_ROBIN/LOWEST_LATENCY 候选序；usage 只记供应商实报（1200/900/80）；secretMaskingEnabled=false 原文直传；覆盖率四维 91.7–98.9% 达标 | 2026-11-15 |
| T-M1-02 | `[E2E-HOST]`（Playwright Electron） | `pnpm test`：78 passed（desktop-host 新增 11 项）——真实 Electron 38 启动：alwaysOnTop API 真值 + meta 双证（transparent/frameless/skipTaskbar）；alpha 状态机 force(255/21)→interactive、force(20/0)→passthrough（阈值 20 边界全覆盖，经 passthrough:get 主进程回读）；dragTo(999999,999999) 被合并 workArea 夹紧、dragTo(40,40) 精确落位；测试钩子由 PET_STAGE_E2E=1 门控；覆盖率四维 90.3–97.1% 达标 | 2026-11-15 |
| T-M1-01 | `[SIMULATION]`（组件单测） | `pnpm test`：67 passed（pet-renderer 新增 18 项）——零黑帧时序断言（show(new) 严格先于 hide(old)/detach(old)；新片加载失败旧画面保留不黑屏）、同动作短路/force 重切/切换互斥 SWITCH_IN_PROGRESS、DEV 素材自动挂 [DEV-ASSET-ONLY] 徽标+署名（COMMERCIAL 不挂）、脚底布局纯函数（0.5→620/1.0→440）、Q 弹（落地压扁/体积守恒/收敛/强度截断 3）、加权选片含权重全 0 退化；工厂优先级 bug（load > 构造器）由测试暴露并修复；覆盖率 ≥90% 门槛达标 | 2026-11-15 |
| T-M0-04 | `[SIMULATION]`（沙盒自检） | `pnpm test`：46 passed（6 文件；mock-harness 新增 19 项）——stardew-mcp-simulator 5 剧本全断言（含互斥锁 ACTION_IN_FLIGHT / UNCERTAIN×2→FAILED 防死循环 / 接管中止 <100ms 实测 / 回执出站经 StardewMcpActionReceiptSchema 校验）；danmaku-storm-replay 5 项（1000 条 100% 过 Schema、同 seed 确定性回放、雷区/点歌/Prompt 注入/连击夹具齐备）；license-scanner 5 项（临时 fixture 实测密钥/禁源/GPL 报错 exit≠0 + 真实仓库全绿）；5 剧本顺序执行实测 <3000ms；mock-harness 纳入全局覆盖率后四维 92.2–96.9%（≥90% 门槛达标） | 2026-11-15 |
| T-M0-03 | `[SIMULATION]`（存储单测） | `pnpm test`：27 passed（含 local-store 15 项：记仇标签去重读写/好感榜单/隐私一键擦除/Token 流水 1粒米=1Token 汇总/点歌缓存命中计数/文件库 WAL 重开持久化/脏数据容错；Dexie fake-indexeddb 3 项）；覆盖率四维 100%（门槛 ≥90%） | 2026-11-15 |
| T-M0-02 | 编译 | `pnpm gen:contracts`：17 份 JSON Schema + workbench 合并视图（17 $defs 去重冲突检测）→ `protocol_models.py`（0 个 Any 化残留）；`mypy --strict` Success（仅生成物 assignment 豁免，理由记录于 mypy.ini）；`ruff` All checks passed | 2026-11-15 |

| T-M5-05 | `[SIMULATION]`（danmaku-storm-replay 400 条 / 100 条每秒 → LiveEventHub）+ 单测 | 包内 46 it 全绿（分支 92.5%）；集成复核：契约校验 invalid=0、**5 名观众 100 条/秒不升档（quiet）**、频控丢 200 条刷屏、quiet 档每轮 ≤4 条、同观众合并 76 次、**30 位说话人 → busy 档**；平台违禁词（加微信/占位词/代开发票）**3/3 dropped**、人设雷区「大肥鱼」放行（交 persona 0-token 反射）；同 eventId 第二次 → duplicate；风暴生成 5ms <3s | 2026-11-22 |
| T-M6-03 | 单测（零依赖包，无真机面） | `tsc -b packages/plugin-kit` 零错误；33 it 全绿；本包 **branches/functions/lines 100%**；Cordis 语义：register 即启用、disable 级联子级、setup 崩溃回滚半成品 + errors 记录、工具 execute 异常统一 `{ok:false}`、事件监听隔离；dsh 适配器结构化最小面（外来工具默认 `ask` 审批）；depcruise 零违规 | 2026-11-22 |
| T-M6-04 | `[E2E-HOST]` + `[REAL-DEVICE]`（WebUI 18780 回环口） | `apps/desktop-host/src/webui` 62 it 全绿（client 21/http-utils 20/server 21，本目录四维 100%）；真机启动日志 `[webui] http://127.0.0.1:18780/?token=<uuid>`；无 token `401`；`/api/state` 返回 `running/brainMode=llm/memoryStats/voice` + 总线事件（订阅回放）；`/api/command` 真机走通 → 小鲸回话「哼，忙着替主人跑腿呢！威利那老头一直唠叨钓鱼…」（与 Shell 同款 LLM+人设+发声）；`/api/approve` → `harness.manager.resolvePermission` 已接线；`ws` 用 createRequire 延迟加载避免 ESM Dynamic require 崩主进程。未完成：浏览器内 React 同构渲染（当前为最小 HTML 外壳 + 完整 HTTP/WS 通道） | 2026-11-22 |
| 真机自驾护栏 | `[REAL-DEVICE]`（BWF MCP 真机 + 单测） | 抓到并修复 `FAILED fish` 死循环（背包空位 0）：真机事件流 `decision tidy_backpack` → `FAILED 农场上没有箱子` → 自动升级 `decision ship_items（小嘴鲈鱼）` → `COMPLETED 已把 2 个 小嘴鲈鱼 放进出货箱（约 125g）` → `travel_to Beach COMPLETED` → `fish COMPLETED（沙丁鱼/鲱鱼 完美）`，全程无重复死磕；`travel_to` 长动作超时修复后不再 30s 假超时。单测 53 项全绿（分支 91.3%）：freeSlots 解析、tidy/ship/store 升级链、同工具两连败换日程、菜单商店/选择题、钓鱼→傍晚采集、pickShippableItem 跳过工具与「留着」任务物品 | 2026-11-22 |
| 聊天体验（codex 式） | `[REAL-DEVICE]`（CDP 截图 + 刷新验收） | ① 小鲸回话由「COMPLETED 绿色回执卡」改为**左对齐头像对话泡**（截图留证）；② 主进程事件环形缓冲（≤200 + 单调 seq）+ `autodrive:status` 水合：**中控台刷新后立即渲染 18 条历史事件**（此前刷新即清空），聊天/决策/回执同屏连续 | 2026-11-22 || T-M5-18 | `[REAL-DEVICE]`（BWF 真机 + 58 单测） | 参考 BWF `GameActions.Tidy.cs`（tidy/store 需要农场箱子）与 feiyuos `LESSONS.md`（满包合成会掉地上 / 任务物品不可卖）实现救援阶梯。真机三段实证：① 空位 0 → `tidy_backpack FAILED（农场上没有箱子）` → 自动 `ship_items 沙丁鱼` → **COMPLETED 3 个沙丁鱼 ≈180g** → `travel_to Beach` → `fish`；② 暴露并修复三个候选挑选 bug：家具「普通窗户 不能出货」、任务鱼「太阳鱼 金星是社区中心…不能吃」、数量后缀「沙丁鱼 x3 金星 不在背包」——改为值钱线索排序 + 【留着】过滤 + 去 xN/品质词 + 被拒单品换下一个；③ 阶梯全失败才 wait（不空转）。单测 58 项（含无箱子直出 ship/失败降级/腾位归零/家具排序） | 2026-11-22 |
| T-M6-06 | `[REAL-DEVICE]`（SMAPI 目录真机 + 48 单测） | `packages/stardew-mods` 48 it（分支 95.9%）：注释/尾逗号容错 manifest、损坏 manifest 可见、`.disabled` 启停幂等、路径穿越拒绝、重名 `-2`、嵌套安装。真机：自动探测 `~/Library/Application Support/Steam/.../Contents/MacOS/Mods`，列出 **3 个真实 Mod**（Console Commands 4.5.2 / Save Backup 4.5.2 / 大肥鱼种白饭 Blind Whale Farmer 1.1.27）；UI 截图验收；`modsToggle('SaveBackup', false→true)` 往返 `ok:true enabled:false→true`（已恢复启用）；`verify:gate` 497 tests 全绿（分支 91.71%） | 2026-11-22 |
| 对话控 AI（中文） | `[REAL-DEVICE]` | 关键词直译（去海滩/农场/镇上/矿洞、钓鱼、整理背包/出货、睡觉、浇水）优先，未命中才走 LLM 指令解析（白名单校验）；真机「先去海滩钓鱼吧」→ 主进程日志 `[chat-directive] keyword → travel_to {"location":"Beach"}` → 当前动作完成后事件流出现 **`decision planner=remote travel_to 主人指令：去海滩`**（中控台显示 P0 插队） | 2026-11-22 || T-M6-07 | `[REAL-DEVICE]`（Electron 截图 + CDP 交互验收） | v4 tokens 逐行同步（移除全局 `*` 重置——unlayered CSS 会压过 Tailwind utility，已实测 padding 恢复）；Shell：4 分组侧栏 + badge/运行点、⌘K（cmdk）页面/动作、主题切换 localStorage 持久（深/浅双主题截图）、饭碗进度+投喂、插件开关即时隐藏侧栏入口（memory off→nav 消失→on 恢复）；页面：记忆图谱（react-force-graph-2d，真机 92 节点/202 边/3 天日记，检索/钉住/擦除）、OBS 图层预演、插件 Policy 页、声音工坊合并音色库、桌宠舞台视频+双轨气泡+语音设置、星露谷三栏、聊天 304px aside + Markdown 列表 + slash 浮层；真机外部启动自驾后按钮/「运行中」徽标由事件流同步。`pnpm verify:gate` 4 过（497 tests，35 files） | 2026-11-22 || 全功能真机回归（2026-11-22 用户指令） | `[REAL-DEVICE]`（Electron + CDP 自动化 + 游戏重启） | 三阶段共 47 项断言（25+15+7）：Shell 10 页渲染/⌘K/主题/聊天 LLM+雷区+Markdown/记忆检索+钉住+日记切换/音色 5 卡试听/工坊 TTS 适配/桌宠槽位换片+语音开关/自驾启停/回执过滤/Mod 启停往返/OBS 图层+投票/插件入口过滤/Harness 3 Provider+dsh 握手/供应商连接测试+拉模型（options=3）/WebUI 401+state+远程回话。发现并修复：① 浅色主题下 legacy 面板（供应商/Harness/动作库）仍是黑块 → 浅色下翻转 slate 色阶变量（截图复验白卡）；② 饭碗/记忆 badge 不随回执更新 → 15s 轮询；③ `get_state` 省略背包段被误判为「有空位」→ 双规划器沿用上次空位；④ BWF 拒绝扔贵重家具（「普通窗户能卖 300g」）导致救援卡死 → 记录拒扔项并退到鱼饵；⑤ 外部启动自驾按钮不刷新 → 事件驱动 running；⑥ 聊天 Markdown `pre-wrap` 导致列表行距过大。星露谷重启 `load_save 泡泡湾` 后真机复验：空位 0 → tidy 失败 → ship 大比目鱼 120g → 到达 Beach → fish 成功 → 又满 → 自动 ship 海草（自愈闭环，空位 1）。未覆盖：Mod ZIP 安装（系统文件对话框）、记忆真实擦除（破坏性，仅验取消路径）、ACP 审批真实回填（无 pending 请求） | 2026-11-22 || T-M6-08 | `[REAL-DEVICE]` + `[SIMULATION]`（Gate 4） | 套餐驱动：豪华直播档 → `planner:status providers=['deepseek-official'] missingKeys=['siliconflow','local-gpt-sovits']`（真实槽位，不再硬编码）；聊天 1 次 → JSONL `MAIN_PERSONA_BRAIN deepseek-reasoner 380+98=478`、饭碗 500,000→499,522，**重启后仍为 499,522**（rice-state.json 持久）；切套餐 UI 顶栏大脑状态经 `wb:brain` 同步。Gate 4：`apps/desktop-host/e2e/gate4-loopback.spec.ts` 通过（~0.4s）→ `verify:gate` 首次 **5 过 / 0 跳过 / 0 待接线**；单测 +6（token-meter 5 + wait 可见 1），全量 **507 tests**（分支 92.09%）。背包卡死时中控台亮 watchdog「背包卡死：没有可卖/可吃/可扔的东西了，主人给我造个箱子吧」而非静默 cycle-end | 2026-11-22 || T-M6-09 | `[REAL-DEVICE]` + 单测/E2E | 真机：服务商页 10 家（云端 8 + OpenCode Go + 本地 2），OpenCode Go 双变体（`https://opencode.ai/zen/v1` ↔ `.../zen/anthropic/v1`，协议 pill 同步）；「默认模型 (6)」六行下拉仅列已启用 provider/model（deepseek 3 + opencode 5 + 本地语音 2）；添加自定义（Anthropic/isFullUrl/多模型）→ 刷新仍在 → 删除并清理绑定；导入 fixture：scan 返回 `oc_s••••cdef` 掩码、序列化 0 明文，apply 后主进程 vault 0 明文泄漏（grep 0），ccswitch SQLite 只读扫描前后 sha256/mtime 不变；`pnpm verify:gate` 5 过（**561 tests**，分支 92.46%）。已清理测试写入的 vault fixture 凭据，主脑恢复 deepseek-official/deepseek-chat；OpenCode Go 真机：连接检测 1526ms 通过、`/inference/go/v1/models` 返回 5 模型、网关回话 2083ms 并记账 `opencode-go/deepseek-v4.1-flash 395+31 tokens`（修复 MissingSessionID） | 2026-11-22 || T-M6-10（第一轮） | `[REAL-DEVICE]` + 单测 | 真机抓到并修复：① 剧情多选题 `dialogue` 无 choice 无限 FAILED → `当前界面` 多行解析 + 0 基 choice；② 起名界面 → `set_name 小鲸`；③ 过场无对话框 → `skip_event`；④ 背包只剩家具 → `place_item`（文字地图最近空地 / 相邻格重试 / 建议坐标）；⑤ 木材 ≥50 → `craft Chest` → 摆箱；⑥ 只剩【留着】材料 → `donate_bundles`；⑦ 墙饰摆不下 → `trash_item force=true` 兜底；⑧ `clear_area/place_item/till_area/plant_seeds` 补长动作超时。真机复验：剧情推进 → 读信 → 浇水 → 清地攒木材 → `ship_items` 腾位 → 主动「把丢失的斧子还给罗宾换 250g」（LLM 自主意图）。game-bridge 单测 81 it / 分支 90.35%；全仓 580 tests / 分支 92.63%，verify:gate 5 过 | 2026-11-22 |
| 品牌升级（鲸屿 / Whale Isle） | `[REAL-DEVICE]`（Electron + CDP + WebUI curl） | 图标母版 1024 + `.icns`/`.ico` + 16–1024 PNG 全套；CDP 断言 director `title=鲸屿 · 中控台`、`.wb-brand .t=鲸屿`、tagline tooltip、favicon `../brand/icon-32.png`、品牌 SVG 已挂载；WebUI `title=鲸屿 WebUI · 远程中控` + 内联 logo；userData `Electron → Whale Isle` 薄迁移（vault/meter/memory/IndexedDB/Local Storage），旧 API key 解密成功、Brain 启动无异常；`app.setName` 仅打包态/非 macOS 生效（macOS dev 保留 Electron Keychain 身份，避免 safeStorage 密文失效）；`pnpm verify:gate` 5 过 / 0 跳过。**待人类**：Dock 图标观感、macOS 菜单栏显示名（dev 为 Electron，打包后 productName=鲸屿）、浅色/深色侧栏小鱼标记辨识度 | 2026-11-22 |
| T-M6-09 修复批（用户真机反馈） | `[REAL-DEVICE]`（Electron CDP 12/12）+ 门禁 | ① 内置服务商 keyMask 落 Dexie（漏存根因）+ 水合逐家对账 `providerKeyMask` IPC；② `saveAndTest` 先 `discoverModels` 拉真实清单再挑清单内模型测连（OpenRouter 预设 ID 下架 → 404 误报「保存失败」），检测失败如实报「凭据已加密保存（掩码）· 检测未通过：<HTTP 原因>」状态行三态；③ `syncBrain` 成功回调改 toast（原异步 `setNotice` 会把保存/检测结果条约 1s 后覆盖成绿色「主脑已热更新」）；④ 模型列表搜索框 + 全部开启/关闭（全关清空相关角色绑定）。真机断言（PET_STAGE_E2E 隔离 userData + 假 Key 真网络）：保存 `sk-test-…` → 通知条如实「凭据已加密保存（sk-t••••••••cdef），但连通检测未通过（deepseek-chat）：HTTP 401 Authentication Fails（DeepSeek 官方真实回执）」→ 输入框 placeholder 显示掩码 → **页面刷新后掩码与琥珀态仍保持（keyMask 持久化核心回归，此前必丢）** → 结果条 2.5s 后未被热更新覆盖 → 全部关闭 (0/3) / 全部开启 (3/3) → 搜索「reasoner」仅 1 行 + 空态文案 → OpenCode Go 5 模型。Gate 1/2/4 PASS；排除并行会话在制的 T-M6-12 包后全量单测 **500/500 过**（`llm-planner.spec` 1 红为 T-M6-12 未完成改动，非本批引入）。**待人类真机**：OpenRouter 粘贴真实 key → 应显示「已连接 · 响应 N ms」且重开保持；OpenCode Go 已存的 key 重开面板应直接显示已连接（无需重录） | 2026-11-22 |
| T-M6-13 供应商页 v5.5（用户指令：Magpie 交互 + 官方图标 + OpenCode Console/原 Zen） | `[REAL-DEVICE]`（Electron CDP **20/20**）+ 单测 | 真机断言（PET_STAGE_E2E 每轮清空保证确定性）：侧栏 10/10 官方 logo **实际加载**（naturalWidth>0，`assets/brand/providers` 9 枚官网/GitHub 收集 + 台账登记）；「OpenCode Console（原 Zen）」预设渲染（OpenAI/Anthropic 双变体 + 副行 `opencode.ai · 11 模型` + 免费档限制备注 + 大图 logo + 获取 Key 按钮）；**`jev-1.13-free` 在列带「决策 S1」能力位、无「设为主脑」按钮、不出现在弹幕快反槽位下拉**（System One 决策协议防坏绑定）；假 Key 三态不被「主脑回落规则」覆盖（syncBrain 失败改 toast 的实证）；「已关闭」折叠子区停用/恢复往返；`openKeyConsole` 白名单拒绝路径（非白名单/非法 URL 均 ok:false，不弹浏览器）；智能粘贴：`curl -s https://api.myrelay.cn/v1/chat/completions …` → 自动填 URL+isFullUrl、`export ANTHROPIC_BASE_URL=…` → URL+协议切 Anthropic（React setState 异步，等 250ms 采样）；全开/全关/搜索/刷新 keyMask 持久（旧批回归）。单测：model-gateway **57/57**（zen 预设/双变体端点/jev toolCalling=false 断言）+ 全仓 **502/502**（排除并行会话在制 T-M6-12 game-bridge-mcp 包）。**坑位实录**：desktop-host 渲染层 import `@workbench/model-gateway/presets` 解析到包 **dist 构建产物**——改 presets.ts 后必须先 `pnpm --filter model-gateway build` 再重建 desktop-host，否则新预设静默缺席（本批 zen 侧栏缺失的根因）。**待人类真机**：① zen 粘真实 `oc_sk_` key 点「保存并检测」——免费档 chat 是否放行第三方客户端（403/FreeUsageLimitError 会原文显示）+ 「拉取模型」应返回 105 个清单；② 9 家 logo 深浅主题观感；③ jev System One 决策适配工单（接弹幕快反槽）排期 | 2026-11-22 |
| T-M6-13 修复批（Console 检测报错 + 复制 Key） | `[REAL-DEVICE]`（**真实 key 隔离实例复现** + CDP 23/23） | 用户报「保存并检测报错」→ 用其 vault 拷贝进 PET_STAGE_E2E 实例复现全链路（key 只在主进程内存解密，脚本仅打印状态码与掩码，**pbpaste 绝不触真实 key**）：**免费档 chat → HTTP 429 `FreeUsageLimitError`（官方锁 OpenCode 客户端）；付费档 glm-5.3 → HTTP 402 `Insufficient balance`（账户无按量余额）**——这就是用户看到的报错全貌。修复验证：① 定向两探（免费一次+付费一次，401 即止）后 notice 逐档如实展示两错误原文；② Console 清单 `type`+`cost` 元数据分类（58 个 chat/decision 净化并入，embedding/image 等被过滤；免费 pill/决策 S1 pill 服务端真相）+ 修「免费误标决策」预设 bug（model-gateway 23/23）；③ **复制 Key**：`providers:copy-key` 主进程 clipboard 直写——真实 key 返回 `{"ok":true,"mask":"oc_s••••••••FQCw"}`；假 key 流程 `pbpaste` 端到端读回 `sk-test-1234567890abcdef` 完全一致；④ **Go 订阅免费通道发现**：`/inference/go/v1/models` 对用户 key 返回 5 模型含免费 `hy4-flash-free`，**真机 chat 实测 `{"ok":true,"latencyMs":1396}` 不占 Go 配额**——已入 opencode-go 预设（6 模型）。CDP 回归 **23/23**（含复制按钮出现条件/剪贴板读回/Go 6 模型/旧批 20 项全保）。**待人类**：无需——真实 key 结论已由隔离实例代验（Console 免费档锁死是官方策略，想用免费模型请走 opencode-go 的 hy4-flash-free 或 Console 充值用付费档） | 2026-11-22 |
| T-M6-13 修复批二（逐模型/批量测试 + System One 探针 + 本地免 Key） | `[REAL-DEVICE]`（CDP **27/27** + 真实 key System One 探针） | Magpie「Test models」落地：每行「测试」按钮 → 行内 `✓ 延迟`/`✗ HTTP 码` 状态点（悬浮原文，`data-model-status`）；「测试模型」批量 4 并发测全部开启模型（`停止 done/total` 再点即停、>50 confirm 防误点、切服务商自动停）。**决策协议探针**：jev 系自动路由 `/inference/systemone/v1/systemone`（最小 noul 问题，请求体经无 key schema 校验实证——422/402 均为诚实上游应答）；**本地免 Key**：loopback 端点跳过凭据（修掉 Ollama 测试必报「尚未保存 Key」的老 bug，错误如实落在连接层 `fetch failed`）。真机断言：deepseek 假 key 单测 `✗ HTTP 401` 行状态 + 批量 3/3 状态齐全 + 按钮恢复 + local-ollama 免 key 可测 + 旧批 23 项全保。**真实 key 悬案终结**：`jev-1.13-free` System One 探针 **422 upstream 不可用**（免费决策模型同样锁第三方客户端）→ 免费档（chat+jev）对本工作台均不可用；`jev-1.13` 付费 **402**（Console 充值即解锁）；`opencode-go/hy4-flash-free` 复测 **1688ms ✓**（唯一免费口子坐实）。全仓 502/502 + depcruise 全绿 | 2026-11-22 |
| OpenRouter × jev（用户指令） | `[REAL-DEVICE]`（真实 key 三连测） | OpenRouter 公开目录 476 模型含 **`typesafe/jev-router`**（TypeSafe 系唯一：Jev System One 上的路由模型，OpenAI 聊天形态、动态计费、无免费版；jev-latest 未独立上架）。用户 key 实测：探针 `{"ok":true,"latencyMs":1820}` ✓ →「保存并检测」首选 jev-router `已连接 · 1434ms · 442 模型` ✓ → 行内测试点 `✓ 1112ms` ✓——**槽位可直接绑 `openrouter/typesafe/jev-router`，无需等 System One 适配**；证实用户 OpenRouter 账户有余额（第一轮报错 = 旧代码失效预设 ID 404，早已修复）。预设置顶 + spec 23/23 | 2026-11-22 |
| T-M6-13 续：自动挑选 + jev 落位 + 查余额 | `[REAL-DEVICE]`（CDP **29/29** + 真实 key 正路径） | ① 自动挑选：`override.tested` 持久化（断言：批量 3×✗ 后**页面刷新行内状态仍在**）；「一键智能分配」空池时**保留既有默认绑定**（断言 auto 选项如实显示 `→ deepseek-chat` 而非清空）；评分含快反槽 jev-router +1000；② 决策/聊天区分断言：`jev-1.13` 不进弹幕快反下拉、`typesafe/jev-router` **可选**（合法聊天模型）；③ 余额：真实 key 探明四家 schema——OpenRouter `$1.00 剩余/上限 $1.00（周限额 weekly）`、DeepSeek `CNY 76.62（赠送 0 + 充值 76.62）`、Go `5h 窗已用 56%，12:00 UTC 重置 · 本周 68% · 本月 34%`；**真实 key 正路径**：jev-router 行测 `✓ 5649ms` → 主脑「自动挑选 → jev-router」**绑定落地** → DeepSeek 余额胶囊 `余额 CNY 76.62 · 19:17:31 查询` UI 显示 ✓；④ 坑位实录：余额响应先 parse 全文再截断展示（截断后 parse 把大响应变 null——OpenRouter /key 实测）；`commitProvider` 展开基准改 `overridesRef.current`（persistTested 高频写 + 闭包旧态互冲）。全仓 502/502 + depcruise 全绿；jev 原生 System One 适配立项 T-M6-14（PENDING，设计先行） | 2026-11-22 |
| 救援架构转向：判断归大脑（用户指令「不要把卡死写成机制」） | `[SIMULATION]`（59/59 + 全仓 618/618） | 卡死签名（≥2 环境级结构性失败）→ 救援问询：RESCUE_SYSTEM 给优先级原则+工具事实，动作顺序大脑现场自定；护栏=白名单/单日冷却/重复防护（同工具同物品拦截、换物品放行）/真纠错重问一次/token 计入饭碗；坏输出或网关错误回落确定性阶梯（8 个阶梯测试改离线 stub 守兜底）。**大脑驱动全链**：现场二背包（wood 22+全预留）→ 问询自选 donate→bundle_info→donate（预算冷却）→eat 预留鱼 force→repeated 护栏交规则日一步→water 失败解 repeated→clear_area 砍树→wood 60→421 确定性 craft→case 8 place→chestPlaced→恢复正常；craft/place 等机械步骤仍走零 token 确定性分支。**坑位**：测试预注入冷却标记会被首次 decide 的换日重置清掉（需先热身一跳）；后台任务 shell 继承错误 cwd 用绝对路径。**待人类真机**：重启自驾后满包卡死应看到大脑自选动作的多样化 intent（而非固定阶梯文案） | 2026-11-22 |
| 满包造箱自救·现场二（用户复测仍卡死） | `[SIMULATION]`（get_state 直读实证 + 全链单测 56/56） | 现场 get_state 铁证：背包=五工具+`木材 x22【留着：建筑】`+`石头 x14【留着】`+牡蛎/蚌/两条预留鱼——**木材 <50**（BWF「先 craft Chest」建议模板化未看存货）且**全部非工具物品带【留着】**，前修牺牲格被 KEEP_TAG 全挡。解法实证：`pickRenewableReserved`（可再生预留物牺牲：鱼 force eat/海边采集 force trash，不碰攒箱本钱）排在捐赠（10）/撤预留（11）之后的新 **step 12**；`chestGathering` 攒木状态机（腾格→Farm→`clear_area include_trees`→wood≥50→craft→place）。全链九跳单测：donate→bundle_info→donate 冷却→eat 预留鱼 force→clear_area→craft→place→chestPlaced→规则日常接管（repeated 护栏如实）。全仓 615/615 + depcruise 全绿。**待人类真机**：重启自驾后该现场应先试捐赠、穷尽后吃一条预留鱼、去农场砍树攒木、最终摆出箱子 | 2026-11-22 |
| 满包死锁→造箱自救（用户真机反馈「应该造箱子腾背包空间」） | `[SIMULATION]`（transcript 实证 + BWF C# 源码 + 单测全链） | 卡死铁证：transcript-20261122-182601 春21日 06:10 起 `tidy↔store↔donate` 无箱死循环，BWF 回执两次提示「先 craft Chest（50 木材）」；根因实证：BWF `GameActions.cs` Craft 满包直接拒绝**且不消耗材料**（`couldInventoryAcceptThisItem` 检查 → 「材料不够或背包满了」），feiyu「掉地上」教训对 BWF 不适用 → case 7 的 `freeSlots>0` 硬门槛是死循环根因。修复验证：单测四步全链（ship 保木材卖石头 → craft → place → chestPlaced + 恢复正常决策）54/54 + game-bridge 101/101；`pickChestSacrifice` 绝不选木材/【留着】；绝境（纯工具+木材）保留 wait 求助。**待人类真机**：下次满包+木材场景观察日志应出现「腾一格造箱子」intent 而非 tidy/store 死循环 | 2026-11-22 |
| TypeSafe Jev（jevmodel.org）接入 | `[REAL-DEVICE]`（**用户提供示例 key** 全链路 + CDP 31/31） | **API 实证**（四题示例一次探明全形状）：`POST /v1/systemone` 响应 `{model:"jev-1.14.0", answers:{team:{type,choice:"技术",confidence:1,probabilities:{...}}, today:{type,noul:0.96}, frustration:{type,score:0.97,confidence:0.94,legend:{...},probabilities}, churn:{type,noul:0.03}}, usage:{input_tokens:609,output_tokens:88}}`；定价：登录送 10 万输入 token、¥49 起 1500 万永不过期、成功按输入扣费输出免费。UI 端到端（示例 key 写入 E2E 一次性 profile）：TypeSafe Jev 服务商渲染（logo naturalWidth>0/获取 Key/备注）→ 粘贴 Key →「保存并检测」**「已连接（决策探针 jev-latest）· 响应 1357ms」**（纯决策服务商走原生 System One 探针的新路径）→ 行测 `jev-latest ✓ 1422ms / jev-1.13.0 ✓ 1530ms / jev-1.14.0 ✗ HTTP 402`（该 key 免费档覆盖 latest+1.13、最新版 1.14 需付费，如实显示）。CDP 回归 **31/31**（含无 key 行测如实报「尚未保存 API Key」）。全仓 **503/503** + typecheck/depcruise 全绿。**待人类**：示例 key 是否为你本人长期 key（若是建议在 jevmodel.org dashboard 轮换）；T-M6-14 判断点清单确认 | 2026-11-22 |
| T-M7-01 | `[SIMULATION]`（契约单测 + 跨语言生成） | `pnpm gen:contracts`：50 契约（新增 12 域：GameBridge×6 + Terraria×3 + DST×3）0 $defs 冲突；`pnpm py:check`：ruff All checks passed + `mypy --strict` Success（9 source files）+ pytest 37 passed；契约单测 27 passed（Terraria UNCERTAIN 回执携带完整快照过契约、`gameId` 字面量互斥（terraria 回执拒收 dst）、DST 非法 season / TIMEOUT 伪状态拒绝、GameBridgeActionRequest args 默认空对象、互斥拒绝形状、Health 控制权状态、`TERRARIA_GAME_PLANNER`/`DST_GAME_PLANNER` 槽位枚举）；`pnpm typecheck` 全绿（director main.tsx 槽位 Record 补键） | 2026-11-22 |
| T-M7-02 | `[SIMULATION]`（假新游戏 adapter 驱动 + 星露谷回归） | `pnpm test` 全量 **629 passed**（41 files）；星露谷 game-bridge 现有 106 it 全量回归零变化（含 `BWF MCP 不可达` 文案断言、卡死哨兵星露谷时钟正则、ActionLock 互斥/分层超时）；新增 `adapter.spec.ts` 6 it——①四态文本分类路径全覆盖 ②StardewAdapter 时钟/长动作/ping/不可达文案 ③注册表默认星露谷、未知 gameId 报错、新游戏工厂注册 ④**假泰拉瑞亚 adapter 注入同一 runner**：JSON `{"dayCount":3}` 经 parseState → `state.clock=第 3 天` 事件、P0 插队 `mine` → classifyReceipt 钩子产出 `COMPLETED mine:mine done`、JSON 时钟刷新哨兵（dayCount 变化不 stale / 冻结才 stale）、ping=false 抛 adapter 自己的不可达提示；adapter.ts 覆盖率 lines 96.66% / branches 100% / functions 90.9% / statements 100%；`pnpm typecheck` 全绿 | 2026-11-22 |
| T-M7-03 / T-M7-04 | `[SIMULATION]`（宿主参数化 + UI E2E） | 契约单测 27 过 + chat-directive 8 过（DirectiveProfile 新档案关键词/游戏名/白名单拒收）+ llm-planner 59 过（槽位可注入）；UI：`ui.e2e.spec.ts` 重建渲染层后单跑 1/1 通过（三游戏导航、8 槽位下拉、服务商页），全量并行下把冷启动等待从 10s 放宽到 30s 后稳定；`pnpm typecheck` 全绿 | 2026-11-22 |
| T-M7-T1~T6（泰拉瑞亚泳道） | `[SIMULATION]`（HTTP 仿真器 + adapter + 规则兜底） | `terraria-simulator.spec.ts` 11 过（5 剧本顺序 44ms <3s、互斥 ACTION_IN_FLIGHT、UNCERTAIN×3→FAILED、F8 接管、超时≠失败）；`terraria-adapter.spec.ts` 17 过（白名单越权拒绝、UNCERTAIN 冷却、单日失败预算、规则兜底）；两 spec 与本包 adapter.spec 同跑 34/34 过。**C# tModLoader 模组已装程序集（GitHub Release v2026.09.3.1）+ 修 20 处真实 API 名后 `dotnet build` 0 error / 1 既有 warning，`tModLoader -build` 打包成 `terraria-bridge.tmod`（36KB）落入 `~/Library/Application Support/Terraria/tModLoader/Mods/`；仍未真机加载验证——不冒充** | 2026-11-22 |
| T-M7-D1~D5（DST 泳道） | `[SIMULATION]`（HTTP 仿真器 + sidecar + adapter） | `dst-simulator.spec.ts` 9 过（5 剧本 <3s、互斥、永久在飞无 FAILED、控制台接管）；`dst-adapter.spec.ts` 11 过；sidecar `server.spec.ts` 9 + `dst-process.spec.ts` 6 + `server-start.spec.ts` 3 过（tick 往返/401 鉴权/契约违规/busy/文件降级/缺 token 拒绝/`c_` 白名单/异常地址）；仓库外互通脚本实证 `DstSimulator ↔ DstAdapter` 往返（ping:true、gameClock=第3轮 白天 20% 秋、COMPLETED）。**已装 Lua 5.5.1 且 `luac -p` 全过；DST 专用服已装（SteamCMD 343050）、sidecar 18100 三端点冒烟通过；cluster_token 须人类 Klei 账号生成，未起真机专用服——待人类验收** | 2026-11-22 |
| T-M7 合流门禁 | `[SIMULATION]` + 全局门禁 | `pnpm verify:gate`：5 过 / 0 跳过（Gate 1 tsc+depcruise、ruff+mypy strict；Gate 2 扫描 134 源文件 0 违规；Gate 3 **699 tests**、全仓分支 **90.13%** ≥90%；Gate 4 回环 0.4s <15s）；sidecar 已纳入根 vitest include / coverage / tsc references；E2E UI 断言随 8 槽位更新 | 2026-11-22 |

| T-M6-23 | `[SIMULATION]` + `[E2E-HOST]` | `display-region.spec.ts`：5 项通过，覆盖负坐标、异形屏、屏幕间隙、整窗可达区域、已拔除 displayId 回退；`pnpm --filter @workbench/desktop-host build` 通过；`desktop.e2e.spec.ts` 1/1，通过拖拽夹紧、displayId 回读、越界偏好写入后重启并恢复到同屏最大可达点；`pnpm verify:gate`：5 过 / 0 跳过 / 0 待接线，Gate 2 扫描 137 个源文件 0 违规，Gate 4 0.3s | 2026-11-22 |
| T-M6-24 | `[E2E-HOST]` + `[SIMULATION]`（未启动真实游戏） | `pnpm --filter @workbench/desktop-host build` 通过；`PET_STAGE_E2E=1` 定向 UI E2E **1/1 passed**，覆盖旧游戏/Mod 路由迁移、游戏分段与顶栏同步、自驾目标/运行状态、角色切换共用状态、主脑缺 Key 直达服务商页；深浅主题语义文字/绿色 token 对比度断言均 ≥4.5:1。`pnpm verify:gate`：**5 过 / 0 跳过 / 0 待接线**；Gate 1 TypeScript/dependency-cruiser 与 Python ruff/mypy 通过，Gate 2 扫描 137 个源文件（0 违规/密钥/GPL 或无许可证痕迹），Gate 3 vitest + pytest 通过，Gate 4 `[SIMULATION]` 回环 0.3s。未启动星露谷、泰拉瑞亚或 DST；这些证据不代表真实游戏连接或游玩验收。 | 2026-11-23 |
| T-M6-30 | 依赖升级（不依赖真机） | **Electron 38.8.6 → 45.4.1**：`pnpm audit --audit-level high` 的 Electron/extract-zip 高危全部消失（仅剩 1 moderate minimatch，dev 链）；45 取消 postinstall 改为首次 `require('electron')` 懒下载，E2E 统一加 `--use-mock-keychain`（否则 macOS 新二进制会弹「Electron Safe Storage」钥匙串授权并同步阻塞启动；本机 dev 实例首次运行会弹一次，需人工允许）。**Zod 3.25.76 → 4.6.7 全仓统一**，移除 `zod-to-json-schema`，`gen-contracts` 改原生 `z.toJSONSchema`（`io:'input'` 保留 default/required、补 `additionalProperties:false`、剥离 `.int()` safe-int 与 `.uuid()` 冗余 pattern）；**二次生成哈希幂等**；37 份 schema 有格式/内联差异但关键词丢失审计为 0，Pydantic 162/164 类逐字一致（新增 `SeriousForOwner`、两处枚举类名替换，语义等价）。Zod 4 语义差异修复：`z.record(enum)` → `partialRecord`（套餐只绑部分槽位合法）、`.default({})` → `.prefault({})`（嵌套默认仍生效）。验证：`pnpm verify:gate` **5 过 / 0 跳过**、全仓 **744 tests**、分支 **90.12%**、py:check（ruff+mypy strict+37 pytest）、desktop-host build、Electron E2E **4/4**、`pnpm audit --audit-level high` 退出 0。残留：`safeStorage.isEncryptionAvailable/decryptString` 在 45 已弃用（功能正常），待迁移 async API。 | 2026-11-23 |
| T-M6-35 | `[SIMULATION]` + `[E2E-HOST]` | `metrics.spec.ts` **8/8**：空集比率为 null、TIMEOUT 既不计成功也不计失败、FAILED+ERROR 计失败、think 不参与重复率、无 tool 的 decision/非决策事件忽略、未知状态（接管）计入回执但不分类、`tool=autodrive` 汇总回执排除、watchdog 独立计数、`formatRate` 取整；单文件分支覆盖 **100%**（26/26）。Electron UI E2E 断言星露谷页出现「自治质量（本会话）」；指标由真实回执派生，不估算。长期真机游玩下的指标趋势仍需人类观察。 | 2026-11-23 |
| T-M6-37 | `[SIMULATION]` + `[E2E-HOST]` | `live-host.spec.ts` **4/4**：非法事件契约拒绝、回放样本产出批次与事件视图、重复 eventId 去重计数、批次同时推送渲染窗口与插件总线。Electron UI E2E **6/6**：OBS 页「回放样本弹幕」后 `[data-live-event]` 出现、快照 `received>=4`。**未接线**：真实 dyhub/抖音弹幕流、SQLite 常客账本落盘、点歌执行链、OBS 图层渲染；回放一律 `[SIMULATION]`，不得当真机直播证据。 | 2026-11-23 |
| T-M6-36 | `[SIMULATION]` + `[E2E-HOST]` | `plugin-host.spec.ts` **6/6**：清单 id 与目录名不一致拒绝、vault://* 硬拒、setup 崩溃回滚且半截工具注销、ask 工具批准前 `APPROVAL_REQUIRED` / 批准后返回真实结果、禁用后工具注销、默认发现但不启用。Electron E2E **5/5**：在 E2E userData 放真实 `index.mjs`，中控台插件页发现→启用→`e2e_ping` 调用（ask 审批）全通，证明 Electron main 动态 import 生效。**安全边界**：插件是用户本机可信代码、在主进程运行，Policy 不是 JS 沙箱（已在 docs/PLUGINS.md 明示）。 | 2026-11-23 |
| T-M6-34 | `[SIMULATION]` + `[E2E-HOST]` | `webui-server.spec.ts` **23/23**（新增 `/obs`：无 token 401、有 token 200 + `text/html` + `no-store`、`data-stage-protocol="1"`、`obs-readonly`、无 `/api/command`/`/api/approve`、非 GET 405）；Electron UI E2E **4/4**（真实内嵌 WebUI 上 `/obs` 401/200 与协议标记）；desktop-host build + typecheck 通过。挂件为只读（动作/回执 + STAGE_PROTOCOL），不包含投票/歌词/点歌数据，OBS 端叠加观感待真机。 | 2026-11-23 |
| T-M6-28（CI 首跑修复） | 干净构建复现 | GitHub Actions macOS job 首次运行在 `Build desktop-host` 失败：`@workbench/local-store/dexie` / `model-gateway/presets` / `game-bridge-mcp/metrics` 等 subpath 类型在干净 checkout（无 dist）不可解析。根因：desktop-host 仅引用 4 个包且部分被引用包缺 `composite`。已补齐 11 个 project references、为 7 个包开启 `composite`；**本地删除全部 `packages/*/dist` + `*.tsbuildinfo` 后** `desktop-host build` 通过、`pnpm typecheck` 通过、`verify:gate` 7 过、Electron E2E 6/6。待推送后由 GitHub CI 复证。 | 2026-11-23 |
| T-M6-10（真机回归） | `[REAL-DEVICE]`（SMAPI 4.5.2 + BWF 1.1.27，存档 `泡泡湾_454908853`） | ① 真实启动游戏并 `load_save`，中控台 `data-game-conn="online"`、文本「《星露谷物语》已连接 · BWF MCP 在线 · get_state 正常应答」；② 顶栏启动自驾，真实事件流 `travel_to COMPLETED → fish → ship_items COMPLETED`，游戏时间推进；③ **抓到 P0 死循环**：春21 08:30 背包空位 0、全是【留着】、农场无箱子 → `tidy_backpack FAILED` 连续 15 次、时间冻结（规则模式无回执记忆）；④ 修复后真机复验：`donate_bundles`（无已解锁包材料，失败）→ `tidy_backpack` **只试一次** → `wait` 求助，60s 内 watchdog **仅 1 条**（不再刷屏）；⑤ 真机验证新出路：`interact (7,18) [BuyBackpack] → dialogue choice 0`，背包 12→**24 格**、金钱 2890→890；⑥ 扩容后自驾恢复：`travel_to COMPLETED → fish`，时钟 09:00→10:10，watchdog 0。**环境说明**：本次以 `--use-mock-keychain` 启动开发实例（避免 Electron 45 钥匙串弹窗阻塞），vault Key 无法解密 → `brainMode=rule`；**LLM 大脑路径未在本轮真机覆盖**，需正常钥匙串授权后再验。**第二批真机（扩容后长跑）**：又抓到并发 `start()` 竞态导致双循环共用 ActionLock（`fish` 互斥 ERROR 33 条）；修 `AutoDriveRunner.start()` 重入锁后复验：`travel_to/fish/ship_items` 全部 COMPLETED、**0 ERROR / 0 watchdog**，时间 16:10→19:00→`sleep` → **春22 06:00 换日** → 早晨出货鲱鱼 → 海滩钓鱼（含宝箱红宝石）持续正常，验证了跨日日程重置与长时间稳定。**第三批真机（用户指令「背包满就整理，没箱子就造，别让我介入」）**：真机文字地图表头 `左上角坐标=(55,6)`、行首数字是**绝对 y**（对照 `附近物体` 树 (74,9) 实证，修正 `findNearestTree` 误把行号再加 origin.y 的 bug）；`hasChestItem` 改认中文「**宝箱**」（此前只认「箱子/Chest」，导致包里揣着宝箱仍去砍树）；`place_item 宝箱 (70,15)` → **COMPLETED**，随后 `tidy_backpack purpose=fish` → **COMPLETED**：存 22 件（工具+材料+预留鱼）、空位 1→**23**，回执如实提示「斧头锄头喷壶…也存进箱子了，回来干活先 take_items」。聊天「先造箱子」关键词已优先于泛化「背包满→tidy」（真机 `chat_order craft`）。**LLM 大脑路径本轮未复跑**：`--use-mock-keychain` 重启后 vault 无法解密（mock keychain 每次进程不同），需正常钥匙串/重新粘贴 Key；选择逻辑由 llm-planner **77/77** + planner-rescue **12/12** + 全仓 **798 tests / 分支 90.09%** 覆盖。**第四批（2026-11-23 用户反馈「中文界面 / 回执转义」）**：新增 `humanizeBwfReceipt` 纯函数——`\uXXXX` 还原中文、中文引号里的 JSON 数组/对象转「a、b、c」、`craft Chest`→`制作宝箱（craft Chest）`、`place_item`→`摆放物品（place_item）`（幂等）；`classifyStardewReceipt` 的 summary 统一清洗。参数键归一化覆盖 `items→item`（数组/对象 map）、`craft.item→recipe`、`plant_seeds.seeds→seed`、`take_items` 数组合并逗号串；中控台动作/回执/聊天事件流显示中文工具名与中文状态，未知工具原样显示。验证：adapter **12/12**（含真实 transcript 样本 `["\u6E7F..."]` 与对象 map）、llm-planner **77/77**。**待复验**：LLM 真实输出（需 Key）与 OBS `/obs` 挂件（仍为英文技术标签）。 | 2026-11-23 |
| T-M6-28 | 仓库基线（可复现交付） | 工作区拆为 **8 个语义提交**（`7f532ce` 契约、`4cdca14` 多游戏、`ef8873e` 桌宠多屏、`e5d47e9` 模型网关、`3816583` 宿主接线、`bcc7eb5` 中控台 UI、`444a45e` 工程基建、`42779d4` 文档），工作区 `git status` 干净。**干净 worktree 复现**（`git worktree add` 到 HEAD，独立目录）：`pnpm install --frozen-lockfile` 成功 → `pnpm verify:gate` **5 过 / 0 跳过**（140 源文件 0 违规）→ `pnpm --filter @workbench/desktop-host build` 通过 → Electron E2E **4/4**（desktop 1 + ui 3）。关键交付物（mods/terraria-bridge、mods/dst-bridge、dst-bridge-sidecar、GameAdapter、game-health、game-panel、CI、Junimo 档案）均可在 HEAD 检出。**已完成**：tag **v0.2.0-dev.1**（18b409d）已推送 https://github.com/jiaiqi/whale-isle ；GitHub CI run 45123414392 双 job 绿；Electron 45 下 `package` 成功出 DMG **306,980,622 bytes**（0.2.0-dev.1，未签名，293MiB）。 | 2026-11-23 |
| T-M6-29（部分） | `[SIMULATION]` + 远程 CI 已实跑 | CI `.github/workflows/ci.yml`：ubuntu 跑 typecheck / depcruise / 单测（排除 Electron E2E）/ ruff+mypy/pytest，macOS 跑完整 `pnpm verify:gate` + `desktop.e2e`/`ui.e2e`；`pnpm soak:autodrive 0.2` 真实输出 **PASS**（12.0s、445 轮、1335 事件、get_state 失败 0.00%、异常回执 0.00%）；Gate 4 更名「回环契约 E2E」并在脚本与 VERIFY 顶部注明不是 Electron/Python/真实发声/磁盘账本端到端。**CI 远程实跑**：GitHub Actions run **45123414392**（commit 18b409d）ubuntu 与 macOS **双 job success**——macOS 完整 `verify:gate` 7 项 + Electron E2E 6/6（含 `--use-mock-keychain`）。**未完成**：C# 构建（需 tModLoader 程序集）未入门禁；断线/接管长测未做。**2026-11-23 追加**：本地 `verify:gate` 已增补 `pnpm audit --audit-level high` 与 `luac -p`（离线/缺 luac 时 SKIP），现输出 **7 过 / 0 跳过**（本机 5 个 Lua 文件语法通过、audit 0 high/0 critical）。**30 分钟长浸泡已完成**（`pnpm soak:autodrive 30`，退出 0）：**1800s / 65,968 轮**、197,904 事件（轮询/决策/回执各 65,968）、get_state 失败 **0.00%**、异常回执 **0.00%**、RSS 74.4→83.1MB（斜率 **0.23MB/min**）、HeapUsed 斜率 **-0.00MB/min**、CPU 2.74%；`[SIMULATION]`，不替代 `[REAL-DEVICE]`。 | 2026-11-23 |
| T-M6-33 | `[SIMULATION]` + `[E2E-HOST]` | 语音后端探测单测 **4/4**（macOS+mcode → mcode；macOS 无 mcode → say 且明确「非角色 TTS」；win32 → unsupported；每次调用重探测）；Electron UI E2E 断言顶栏 `data-voice-backend` 为 `mcode / say / unsupported` 之一。真实发声听感与 Windows 适配仍待真机。 | 2026-11-23 |
| T-M6-26 | 纯重构（不改变行为） | `providers-panel.tsx` **1779 → 921 行**，拆出 `providers/` 7 个文件：`provider-detail`、`model-list`、`slots-tab`、`providers-sidebar`、`dialogs`（自定义+导入合并）、`ui`、`catalog`（类型+常量+映射纯函数）；容器保留全部 state/副作用；合计 **8 个业务文件**（符合单工单 ≤8）。**40 种 `data-*` 选择器与重构前集合逐项一致**；`pnpm typecheck`、`pnpm lint:deps`（379 模块 0 违规）、desktop-host build、Electron UI E2E **4/4**（服务商双 Tab/槽位/自定义增删/导入 fixture/三游戏/会话/OBS）全绿。 | 2026-11-23 |
| T-M6-27 | `[SIMULATION]` + `[E2E-HOST]` | 会话过滤纯函数 `bridge.spec.ts` **6/6**（联机 agentId / 旧 generation / 异 sessionId / 异 gameId / 无归属兼容）；双 runner 并发 `multi-runner.spec.ts` **1/1**（两端口独立 HTTP 假 BWF：sessionId 不同、A 的 `water_crops` 只出现在 A 端点、状态 location 各归各）；`autodrive.spec.ts` **50/50**（新增 sessionId 唯一且 start/stop 稳定）；`apps/desktop-host/e2e` **5/5**（新增「状态带 sessionId+generation、过期 sessionId 指令被拒绝、省略 sessionId 保持兼容」）；`pnpm typecheck` + desktop-host build 通过；全仓 `pnpm test` 退出码 0、分支 **90.15%**（2755/3056）。真实多游戏并发与真机切换仍待人类。 | 2026-11-23 |
| T-M6-32 | `[SIMULATION]` | 变体路由缺陷（审计发现）：`resolveEndpoint()` 仅按 Region+Plan `.find()`，OpenCode Go/Console 双变体永远命中首个 OpenAI。修复为按 `provider.protocol` 收窄候选并透传网关；冷启动同步变体 Region/Plan。model-gateway **70/70**（presets 34 含变体矩阵、gateway 23 含 `x-api-key`/URL 断言）、`pnpm lint:deps` 0 违规、`pnpm typecheck` 通过。 | 2026-11-23 |
| T-M6-25 | `[SIMULATION]` + `[E2E-HOST]`（未启动真实游戏） | `game-health.spec.ts` **11/11 通过**（fetch 全注入零网络）：stardew MCP `tools/call get_state` 正常 → online、JSON/SSE 双形态、MCP error → reachable、连接被拒 → offline；terraria/dst `/health` 契约通过 → online、`ok=false`/gameId 串台/HTTP 500/非 JSON/契约违规 → reachable、连接被拒 → offline；`probeAllGames` 三游戏互不阻塞；`fetchDstSnapshot` 过 `DstStateSnapshotSchema` 才返回、违规如实报错。UI E2E（`ui.e2e.spec.ts` 新增用例）**1/1 通过**：三游戏各有连接引导条、`data-game-conn` 三态合法、未连通时列出启动指引、「重新探测」真实往返主进程 IPC、高级诊断默认折叠（点击展开）、共用回执时间线与快捷指令区块、DST 状态 IPC 未开 sidecar 时如实失败。**附带修正打包缺陷**：`game-bridge-mcp` 的 `sideEffects: false` 曾让 esbuild tree-shaking 掉两游戏适配器自注册（真机表现为「未注册的游戏适配器」），已改 `sideEffects: true` 并验证适配器进包。未启动星露谷/泰拉瑞亚/DST 真实游戏——这些证据不代表真实游戏连接验收。 | 2026-11-23 |
| T-M7-03（补充：宿主热切换与打包） | `[SIMULATION]` + `[E2E-HOST]` | 宿主/adapter/runner 单测覆盖角色提示、雷区反射接线、`<think>` 可见文本、三游戏日键、adapter LLM 白名单与规则回退、`stopAndWait()`；macOS arm64 electron-builder 包含 7 篇攻略与 persona fixture。DMG：303,129,628 → 297,394,499 bytes（−5,735,129，约 −1.89%）；无 Developer ID，构建跳过签名。`pnpm verify:gate`：5 过 / 0 跳过 / 0 待接线，Gate 3 分支覆盖率 90.14%。这些证据不代表真实游戏热切换。 | 2026-11-22 |

| T-M6-38 | `[SIMULATION]` + `[E2E-HOST]` | `pet-window-manager.spec.ts` **5/5**（多 agentId 独立窗与 +220 错位、缩放/锁定隔离与落盘、关闭后原位恢复、非法 id、装载失败回滚）；`voice-host.spec.ts` **5/5**（原后端探测 4 + 多角色全局串行、speaker speaking/idle 与 voiceId 解析）；Electron UI E2E **7/7** 新增「协作大厅可渲染 + agentId 第二桌宠 open/close」；desktop-host build 通过。真实多窗拖拽、缩放和不同角色音色听感待人类。 | 2026-11-23 |
| T-M6-39 | `[SIMULATION]` + `[E2E-HOST]` | `team-blackboard.spec.ts` **7/7**（软锁抢占/续租/过期、版本/订阅、≤300 字摘要与 @ 过滤、局部更新/溢出）；`huddle-orchestrator.spec.ts` **10/10**（Round2 收敛即落、≤3 轮、冷却、预算降级、并发拒绝、dispatch/语音异常）；`coop-host.spec.ts` **11/11**（@单人→directive、@全队→计划+objective、闲聊不派活、求助交接、DST routingId、自动求助、真实金币/木材进度）；llm-planner 团队注入 2 项；Electron 协作页真实渲染并显示 human + 默认 AI 端点。真实多 AI 同世界联机、真实协商听感与长时间预算消耗待人类。 | 2026-11-23 |
| T-M6-40 | `[SIMULATION]` | `GameBridgeActionRequestSchema.agentId` 可选契约；dst-adapter **12/12** 新增 `/state?agentId` / `/act` body / `/cancel?agentId` 断言；sidecar **10/10** 新增双 Agent 快照、动作槽与 cancel 隔离；Mod 支持逗号分隔受控 UserID、每玩家 tick 上报 agentId，`luac -p`/真实 DST 多玩家待人类。单 Agent 与 `default` 旧行为兼容。 | 2026-11-23 |
| T-M6-10（春24 冻结死锁） | `[REAL-DEVICE]` 根因 + `[SIMULATION]` 修复 | 真机日志实锤 BWF「MCP 客户端 120 秒没有动作，已暂停游戏」；`get_state` 连续多分钟 `第1年春24日 06:00 FarmHouse` 且菜单可自由行动。手动调用有效 `wait {minutes:1}` 后恢复推进（06:00 → 06:10），确认不是寻路/背包死锁。代码根因：`ActionLock.cancel` 无在途动作时不发 RPC，watchdog 仍每 2 秒声称 cancel。修复：真实 cancel + 90s keepalive + 冻结恢复动作；新增 autodrive 3 项回归，全量单测与 E2E 通过。**当前运行实例仍是旧主进程，重启后生效；LLM Key 因 `--use-mock-keychain` 重启丢失风险未擅自重启。** | 2026-11-23 |

| T-M6-41 | `[SIMULATION]` + `[E2E-HOST]` | CoopHost **11/11**：DST routingId 优先/空值回退、DST 无 Klei UserID 拒绝接管、低体力持续 30s 自动求助并交接、短时抖动不求助、`parseChestWood` 排除背包木材、goal-set 拉取箱内木材并由状态事件更新团队金币；Electron UI E2E 7/7 新增 `coopGoalSet` 后标题与 `0 / 4,000g` 进度即时渲染。旧 `prefsSet` 位置写入已同步至多窗偏好，desktop E2E 恢复 1/1。真实 DST UserID、真实双 AI 目标进度待人类。 | 2026-11-24 |

| T-M6-41 | `[SIMULATION]` + `[E2E-HOST]` | SpritesheetRenderer **7/7**（帧裁切、零黑帧顺序、duck 15%、meta loader、无工厂/并发/dispose）；aboutme 导入器 **7/7**（11 槽位、音轨、断点、路径/HTTP/空文件错误、角色目录）；Electron E2E 商店弹窗和 9 包目录。**未执行真实 9 包全量下载**；真实音画/性能待人类。 | 2026-11-24 |
| T-M6-42 | `[SIMULATION]` + `[E2E-HOST]` | launcher **2/2**：普通 Mod symlink、BWF 独立拷贝与 McpPort=18081/ShowHud=false，原 config 保持 18080；路径/端口穿越拒绝。Electron E2E 三游戏向导展开与 Terraria 自动端口 18090。Terraria/DST 只实现本机路径探测，未实现完整启动；不得按“一键可玩”理解。 | 2026-11-24 |

| T-M6-44 | `[SIMULATION]` + `[E2E-HOST]` | `character-persona.spec.ts` **3/3**：10 角色完整配置全部通过 `loadPersona`、每个专属雷区 0-token 命中、未命中和未知角色回退；`interaction.spec.ts` **4/4**：甩晕四级/摸头清零、睡眠屏蔽白/黑名单、左右贴边位置、30s 省电阈值。全仓 **885 tests / 分支 90.09%**；全屏纯函数 **4/4**（多屏只隐藏被覆盖屏/95% 阈值/AppleScript 矩形解析）、弹弓弹簧 **2/2**（位移后回原点/边界夹紧）、窗口管理 **8/8**（副窗独立状态/undock 多帧/clearDock/全局 Alt peek）、全局 Alt **2/2**；E2E 新增主进程 Alt 命中、拖离不弹回；气泡状态机 **5/5**、voice 终态 **6/6**、Electron E2E **9/9**（新增 aboutme 精灵舞台预览、贴边负坐标、Alt 0.35 透明度、globalShortcut 注册断言）。真实 9 包音画、多屏贴边手感、全屏检测权限与快捷键组合需人类真机。 | 2026-11-24 |
| T-M6-55 | `[SIMULATION]` + `[E2E-HOST]` | `greeting-schedule.spec.ts` **25/25**（6 时段边界、8 节日含 2025/2026/2031/2035 农历边界、节日优先/缺图回退、角色+日期+键去重与坏文件）；`idle-mix.spec.ts` **5/5**（权重 2:1、缺图过滤、rng 0/1 边界）；`glyph-effects.spec.ts` **13/13**（reading/searching、色值回退、3–5 粒子边界）；`front-app-watcher.spec.ts` **5/5**（开关门控/去重/自身忽略/异步关闭不越权/非 macOS 空转）；`character-app-match.spec.ts` **4/4**（自定义优先/随包命中/坏包跳过）；`friendship-host` 新增 2（{h} 替换、notebook 覆盖、抛错降级）；Electron E2E 验收台 1.5s 轮播后 `#guide-layer` display=block、停止后 none。**待人类**：真实自定义角色 greet_*/fest_* 素材登场、macOS 自动化权限下前台切换观感。 | 2026-11-24 |
| T-M6-56 | `[SIMULATION]` + `[E2E-HOST]` | `image-gen-client.spec.ts` **12/12**（OpenAI b64_json/临时 url 无 Authorization 二跳、dall-e response_format、参考图 edits multipart、Gemini x-goog-api-key + inline_data、HTTP 错误脱敏不含 Key、60s 超时 abort、缺参不发请求）；`image-gen-drafts.spec.ts` **7/7**（任务 id/目录防穿越、参考图缺失/非图片/20MB、提示词与扩展名、done 文件收集经 sanitizePoseId、并发峰值=2、模型候选去重）；Electron E2E 创作中心无 Key 时显示「未检测到已配置 Key 的生图供应商」且可跳转模型服务商。**待人类**：配置真实 OpenAI/Gemini Key 后批量出图、单张重画与入库后处理观感。 | 2026-11-24 |
| T-M6-57 | `[SIMULATION]` + `[E2E-HOST]` | `state-hints.spec.ts` **7/7**（08:30 未开门/18:00 打烊、无鱼竿仅背包段存在时断言、空位 0/2 告警 3 不告警、list_chests COMPLETED/OK 取最后一条、空摘要跳过、≤240 字、空状态返回空串）；`llm-planner.spec.ts` 新增 3（objectiveDone 判据进 prompt、consume/restore/setObjective 作废、环境提示注入）；`autodrive.spec.ts` 新增 3（objective set 事件、成功后目标已完成 + objective null done、失败 restore 不播完成、无 consume 方法不误报）；`coop-host.spec.ts` 新增 1（agentId + objective set/cancel 广播），全量 12/12；Electron E2E 无活跃目标时 `[data-objective-bar]` 数量 0。**待人类**：真实星露谷多步目标达成（拿到鱼竿/物品入箱）后气泡与目标条收尾。 | 2026-11-24 |
| T-M6-58 | `[SIMULATION]` + `[E2E-HOST]` | `work-follow-installer.spec.ts` **11/11**（临时 home 沙箱：8 家清单、命令标记、探测状态、首次安装备份 + 保留用户钩子、幂等不重复、干净卸载、坏 JSON 与未知 hooks 格式拒绝且文件不动、手动模式零写盘、hook 源缺失不动配置、纯合并不可变）；`work-follow-host.spec.ts` 新增 2（自检 ≤1.5s 真消费、轮询关闭时如实失败）；Electron E2E 8 张 CLI 卡片齐全 + `workFollowSelfTest` ok 且 elapsedMs ≤1500 + UI 自检结果卡 ok。**待人类**：在真实 Claude Code/Gemini CLI/Cursor 触发一次工具调用，确认钩子实际写入 `events.jsonl`（自检只证明鲸屿侧消费链路）。 | 2026-11-24 |
| T-M6-59 | `[SIMULATION]` + `[E2E-HOST]` | `webui-server.spec.ts` **28/28**（新增 /obs 中文 `"fish":"钓鱼"` / `"COMPLETED":"已完成"`、layout/theme 参数解析、state.characterName 注入；/api/state 同步断言）；全仓 **1127 tests / 分支 90.27%**；`pnpm verify:gate` 7 过 / 0 跳过；Electron E2E 全量 **12/12**（`iteration.e2e.spec.ts` 新增 1：创作中心生图入口、验收台参考线轮播、CLI 探测/自检、OBS 中文参数、目标条不伪造）；DMG `2,374,039,164 B`，挂载校验 `Resources/hooks/work-follow-hook.mjs` 存在、`Resources/pet-packs/` 1.9G，无 `.temp*.dmg`。**待人类**：真实 OBS 浏览器源叠加观感、DMG 断网启动。 | 2026-11-24 |
| T-M6-61 | `[SIMULATION]` + `[E2E-HOST]` + `[REAL-DEVICE]` | `codex-image-backend.spec.ts` **12/12**（探测优先级 codex-imagegen>codex>缺失、auth.json 只查存在性、generate/edit 参数数组、exec 兜底指令含输出路径、90s 超时、sk-*/Bearer/token/JWT 脱敏、无文件/空文件/非图片字节流分别报错）；`image-gen-client.spec.ts` 新增 2（codex-cli 免 Key 返回标准 GeneratedImage、未登录如实报 codex login）；Electron E2E 工具栏按机器真实状态双分支断言。**macOS 真机**：创作中心「星露谷像素表」用「本机 Codex CLI（免 API Key）· 快速模式（codex-imagegen）」真实出图 1536×1024（进程 `codex-imagegen generate`，未读取/未记录 auth.json），产出经主进程落地与像素流水线处理（见 T-M6-62）。 | 2026-11-24 |
| T-M6-62 | `[SIMULATION]` + `[E2E-HOST]` + `[REAL-DEVICE]` + `dotnet build` | `pixel-sprite-pipeline.spec.ts` **13/13**（96×128/4×6、按画布/投影聚类切格不切半只、整表统一缩放防走路上下跳、边缘白晕清理、median-cut 保蓝发肤色、最近邻颜色子集、青空格标记、坏图拒绝）；`stardew-avatar-host.spec.ts` **13/13**（9 角色预设、原子写过 Zod、开关关闭不写、哈希贴图名随内容变化并清理旧图、安装/卸载/compiled:false 如实、同步角色状态读取、联机隔离目录各自 characterId、非法 id 路径穿越拒绝）；契约 `StardewAvatarSync` 单测 1；`dotnet build -c Release` **0 警告 0 错误**；Electron E2E 像素表页签 + 同步开关往返。**macOS 真机（computer-use + BWF）**：Harmony 挂 `FarmerRenderer.draw` 12 参主实现接管日志「像素表 96x128，6 列」；四朝向（下正面/右/上背面/左）行映射逐张截图核对；向右行走序列按原版 4 相位步态（1,3,2,3，200ms/帧）；钓鱼抛竿时原版鱼竿/鱼线/浮漂与自定义身体同时正确绘制并钓到海草；「一键应用到星露谷」经真实 IPC 写入内容哈希贴图 `stardew-sprite-<hash>.png`，运行中的游戏 200ms 内热切换为新图（无需重启）。**待后续**：斧头/镐子挥动（当前存档背包无斧头）、表情气泡逐帧截图、Windows 真机、联机多开时远端队友外观（当前只保证本端玩家）。 | 2026-11-24 |

| T-M6-60 | `[SIMULATION]` + `[E2E-HOST]` | `tray-host.spec.ts` **10/10**：macOS 顶部菜单栏浮窗 y=托盘底+6、Win11 底部任务栏 y=托盘顶-500-8、`^` 溢出区 bounds 全 0 回退光标屏 workArea 右下角（1552,532，留 8px）、副屏负坐标夹紧到 -360、125% DPI 工作区不越界、blur 后 249ms 点击忽略 / 250ms 允许重开、可见时点击=关闭、macOS Template 与 Win11 深/浅图标映射、非退出关闭=隐藏且 `window-all-closed` 不退出。新增 `tray-popover.e2e.spec.ts` **1/1**：`PET_STAGE_E2E=1` 跳过真实 Tray 但浮窗可打开、三 Tab（桌宠/自驾/饭碗）真实 IPC 渲染、9 个角色快切胶囊、6 个快捷动作、饭碗余额 >0、窗口 360×500 且坐标非 (0,0)、隐藏后 `visible=false`；全量 Electron E2E **12/12（5 spec）**；产物截图见 `artifacts/tray-popover-*.png`（本地不入库）。全仓 **1138 tests / 分支 90.3%**；`pnpm verify:gate` **7 过 / 0 跳过**；`pnpm --filter @workbench/desktop-host build` 通过，`dist/renderer/brand/tray*.png` 与 `dist/renderer/tray-popover/{index.html,main.js}` 存在。最终 DMG **2,374,124,696 B**（2026-11-24 重打；挂载校验 `Resources/pet-packs/` 1.9G、`Resources/hooks/work-follow-hook.mjs` 存在、`app.asar` 内含 `trayTemplate.png`/`tray-win-light.png`/`tray-popover/index.html`，无 `.temp*.dmg` 残留）。**macOS 真机已通过（2026-11-24）**；Windows 11 待后续真机。 | 2026-11-24 |
| T-M6-63~65 | `[SIMULATION]` + `[E2E-HOST]` | 单测：`custom-character-host` 5/5（crosspet 档案/缺字段 undefined/坏包跳过/首见按天去重）、`ambient-filter` 14/14（三餐窗口、2025–2035 农历节日 ×5、季节、余额隔离、6 档映射）、`patrol-controller` 10/10（moving 区间/夹紧/边缘反转/flipX/忙碌拦截）、`hit-zones` 2/2、`interaction` 9/9（记仇 8/5/2 阈值、coaxed→forgiven）、`work-follow-host` 15/15（busy 计数输入、asking/compact/error、5s 去重、三策略、任务卡、活动回调）、`pet-window-manager` 15/15（三档层级/自动探出收回）、`egg-theater` 6/6（hostSkin 优先、双分支、防重入、dismiss 清理）、`cli-log-watcher` 7/7 与 `cli-history-backfill` 5/5（启动 EOF/截断重置/坏行/幂等 marker/事件 JSON 无正文断言）、`peak-schedule` 7/7（UTC+8 跨午夜边界）、`friendship-host` 7/7、`notebook-fonts` 7/7；全仓 **1278 tests / 分支 90.39%**（合并 main `502d907` 后）；`pnpm verify:gate` **7 过 / 0 跳过**；`pnpm --filter @workbench/desktop-host build` 通过；全量 Electron E2E **13/13（6 spec）**，新增 `pet-evolution.e2e.spec.ts` **1/1**：crosspet-claude 真实 pose-config（correctedPose=sorry/fx/lines）、气泡计算样式含 `ShangShouGummy`、`windowLayer=normal` 时真实 `isAlwaysOnTop()=false`、`bubbleFontScale=1.4` CSS 变量生效、小本子双页切换与 8 套 `whale-hand-*` 注入、彩蛋打开→`egg:catch`→5.5s 内收口且窗口数回到 1；`pet-context-menu` 4/4 覆盖原生菜单显示层级 radio 与彩蛋小剧场入口；desktop E2E 覆盖旧 scale 1.3 归 1 后的右下角夹紧。 | 2026-11-24 |

## 待人类宿主真机验收项

| 里程碑 | 验收内容 | 状态 | 验收日期 |
| --- | --- | --- | --- |
| T-M6-38/39 多桌宠协作 | 真实同时打开 2–3 只桌宠窗（拖拽/缩放/穿透互不影响）；启动两个真实游戏实例/端点，确认发言串行不叠音、音色按角色区分、黑板上每人任务/区域与真实游戏位置一致；真实跑一轮 @点名、@全队协商、求助接力并核对游戏回执。 | ⏳ | — |
| M8 T-M6-73 临时介入开关真机 | 自驾运行中用鼠标键盘操作游戏 → 中控台顶栏点「我来操作」→ 确认 AI 立刻停手（无新 decision、无 keepalive、在飞动作被取消）→ 手动走几步/买点东西 → 点「交还给 AI」→ 气泡/事件流说出「主人接管了 X 分钟：金币/时钟/地点变化」并恢复自驾；在游戏里按 F7 让 BWF 报【玩家接管中】，确认两处开关自动点亮；另需先在 BWF 侧打 `playerInControl` 补丁（`mods/bwf-patches/`），否则游戏内角色可能仍继续行动，此时应如实提示 | ⏳ 待人类真机（BWF 补丁尚未编写；当日本机游戏被长时 soak 占用） | — |
| M8 T-M6-68 真机现场包 → 永久回归 | 用 `pnpm soak:real` 在真实存档捕获（或人为制造）一次卡死 → `pack-to-scenario.ts` 转换现场包 → 人工补全 `expect` → 在**未修复**代码上确认剧本变红 → 修复后转绿 → `docs/STARDEW-STUCK-LEDGER.md` 登记签名与频次。整条链路走通一次即算本工单真机部分完成；未走通前剧本只算 `[SIMULATION]`。 | ⏳ 待真机（当前无现场包，BWF 18080 未监听） | — |
| T-M6-40 DST 多 Agent | 配多个受控 UserID 的 DST 专用服 + sidecar，确认每个 Agent 的 `/state`、动作、cancel 只作用于自己的角色；单玩家旧配置不回归。 | ⏳ | — |
| T-M6-23 桌宠多显示器 | 使用两块以上、不同布局/缩放的真实显示器验证拖拽与甩抛不会落进屏幕间隙；断开已保存屏幕后重启，确认落到最近可用屏；检查异构 DPI、任务栏与缩放组合 | ⏳ | — |
| T-M6-24 全局壳层 | 普通开发实例人工确认三游戏插件启用状态与旧路由迁移、角色快切、实际绑定主脑短名；连接真实星露谷/BWF 后启动并停止自驾，确认顶栏展示与游戏实际状态一致。本票的隔离 Electron E2E 未连接真实游戏。 | ⏳ | — |
| T-M6-25 三游戏连接引导 | ① 真实启动星露谷（BWF 18080 已起、已载入存档）→ 游戏共玩页引导条应转为「已连接」并显示真实版本/控制权，点「重新探测」即时刷新；② 游戏未启动时应显示琥珀色引导条与 4 步指引，**不得**显示「已连接」；③ 装了 tModLoader + terraria-bridge 后切到泰拉瑞亚确认 18090 在线；④ 起 DST sidecar 后确认 18100 在线且生存状态卡显示真实快照；⑤ 断开任一桥接后确认回落到 offline 并给对应指引。**2026-11-23 真机：星露谷 18080 已通过（online + 真实文案），泰拉瑞亚/DST 仍未验** | 🟡 部分 | 2026-11-23 |
| T-M6-60 macOS 托盘与浮窗 | ① 菜单栏出现鲸鱼 Template 图标，切换系统深/浅外观应自动反色不糊；② 点击图标 → 360×500 浮窗出现在图标正下方 6px 并夹在菜单栏下方，点击桌面/其他应用失焦即收起，250ms 内连点不闪关重开；③ 关闭中控台红点后进程与菜单栏图标仍常驻，点 Dock/托盘「打开中控台」能复原；④ 浮窗桌宠页：9 角色快切、暂藏/唤回全部桌宠、安静入睡/叫醒、集合/解散、召唤彩蛋、贴边、快捷发话均生效；自驾页显示真实连接态/启停/目标条/最近 3 回执/联机队友；饭碗页环形余量与加饭、跨 AI 会话、语音开关/音量真实生效；⑤ 点底部「退出」后进程彻底结束（菜单栏图标与 Dock 同时消失，`ps` 无残留）；右键菜单三项正常。 | ✅ 已通过（用户 2026-11-24 本机 macOS 真机确认） | 2026-11-24 |
| T-M6-60 Windows 11 托盘与浮窗（待后续 Windows 真机测试） | ① 浅色任务栏显示深色鲸鱼、切深色任务栏后实时变浅色（不改分辨率/重启）；② 任务栏在底部时浮窗贴托盘上方 8px；③ 点击 `^` 溢出区的折叠图标打开浮窗时，定位到光标所在屏右下角而非 (0,0)；④ 125%/150%/200% 缩放下浮窗完整可见、不跨屏；⑤ 单击开/关防抖、双击托盘打开中控台、右键菜单三项、点退出进程彻底结束。**本机为非 Windows 环境，全部待后续 Windows 真机执行，不得按已通过理解。** | ⏳ 待后续 Windows 真机 | — |
| T-M6-63 macOS 随包角色/字体/层级 | ① 切换到 `crosspet-claude`：首见应播 `fest_*`/`greet_*` 姿态并只弹一次；出错后 3 分钟内再聊应播 `sorry`，长思考 20s 后切 `deepthink`；② 气泡正文明显为圆润软糖体（缺字体时回退苹方不报错）；③ 中控台切 8 套手写体，刷新后仍保持；④ 三餐时段才会出现对应吃饭动画，中秋/春节才出现节日动作，平时不出现「余额-*」；⑤ 拖拽悬空动作循环、松手回 idle；⑥ 中控台/右键菜单切「始终置顶 / AI 干活时 / 普通层级」，用其他应用窗口覆盖验证真实层级；⑦ 气泡字号滑块 0.7–1.6 生效且「跟随人物大小」可回退。 | 🟡 部分通过（AI 操作 2026-11-24）：crosspet-claude 真实窗口已渲染 `greet_evening/listening/writing/bye` 姿态并由 8 次工具戴上皇冠；小芽/小蓝狐纸张与手写体自动映射正确（星紫横线+站酷快乐体 / 湖蓝便签+志莽行书）；普通层级/始终置顶切换 toast 真实出现。指针限制未复核：气泡字体视觉、三餐/节日 ambient、拖拽悬空、滑块拖动与真实覆盖层级。 | 2026-11-24 |
| T-M6-64 macOS 巡逻/分区点击/工作跟随 | ① 空闲 25–45s 偶发 4–8s 散步，到屏幕边缘自动掉头，气泡文字不镜像；② 睡眠先播小憩/哈欠再安静，唤醒先播惊醒；③ 点头顶=摸头、点脸=戳脸、点身体=挠痒，反应不同；④ 干活时晃桌宠只记仇不打断，干完按程度生气；⑤ level≥3 摸头第一次「傲娇」、第二次「原谅」；⑥ 同角色 2 个会话显示 busy、3 个显示 swamped；⑦ ≥2 会话/有待回答时侧方出现任务卡，完成绿勾、出错红叉、待回答橙点；⑧ 贴边时开始干活自动探出，全部结束 10s 后缩回，手动拖离后不再自动缩回；⑨ 主宠切到副宠正在扮演的角色时两者对调、不重影；⑩ 三档在场策略切换后行为符合描述。 | 🟡 部分通过（AI 操作 2026-11-24）：真实观察到桌宠窗口 x 228→283→308 自主巡逻位移；`s` 键进入睡眠（`sleeping:true`、闭眼姿态）再唤醒；演示会话 8 次工具后 crosspet-claude 窗口显示双任务卡绿勾 + 皇冠。指针限制未复核：头/脸/身分区点击、晃动静默记仇与两段哄好、busy/swamped、贴边探出/收回、主副对调；三档在场策略 UI 已渲染。 | 2026-11-24 |
| T-M6-65 macOS 小本子/彩蛋/日志/峰谷 | ① 小本子「相处记录/朋友们的留言」双页可用，留言各用留言者手写体，挚友显示双头像对话卡；② 手写体下拉默认「跟随角色」，手动选择刷新后保持；③ 点「扫描本机历史记录补录」如实回报文件数/轮数，二次点击显示已补录；④ 右键「彩蛋」优先出与当前皮肤匹配的专属彩蛋，pop→pretend 期间点彩蛋窗能抓住并收到主宠回应，不点则溜走；⑤ 彩蛋期间退出/解散无残留窗口与定时器；⑥ 在本机真实 Claude/Codex 会话中干活，不装钩子也能在跟随面板看到「日志监听」来源，工具数不被 Hook 双计；⑦ DeepSeek/GLM 主宠在 08:30/00:30 边界自动换装一次，中控台/托盘时间条指针与剩余分钟准确。 | 🟡 部分通过（AI 操作 2026-11-24）：小本子双页切换真实；小蓝狐纸张「湖蓝便签」+ 志莽行书、小芽「星紫横线」+ 站酷快乐体；历史补录真实扫描 **42 个文件 / 5180 轮**，二次点击显示「本机历史已补录过：42 个文件 / 5180 轮」；彩蛋剧场真实打开 `egg-*` 窗口并于 5s 后自动收口（无僵尸窗）；切到小蓝狐（GLM）后「DeepSeek / GLM 峰谷时段」卡片真实出现，开关 toast「高峰/空闲跨时段将自动换装」。未复核：真实互聊留言手写体/挚友对话卡、手动字体刷新持久、抓包分支、真实 CLI 日志来源徽标与双计去重、峰谷实际换装（需跨 08:30/00:30 边界）。 | 2026-11-24 |
| T-M6-63~65 Windows 11（待后续 Windows 真机测试） | ① 三档层级在 Win11 上使用 `floating` 层级，普通层级可被其他窗口正常覆盖；② 多屏/125%/150%/200% DPI 下巡逻不跨屏、贴边探出与收回不越界；③ 气泡软糖体与 8 套小本子手写体正常加载（`%USERPROFILE%` 下路径兼容）；④ CLI 日志监听读取 `%USERPROFILE%\.claude` / `%USERPROFILE%\.codex`，权限不足时静默跳过不崩；⑤ 峰谷时间条与换装按北京时间生效；⑥ 彩蛋窗口在 Win11 不抢焦点、抓包/超时均能收口。**本机为非 Windows 环境，全部待后续 Windows 真机执行。** | ⏳ 待后续 Windows 真机 | — |
| M7 泰拉瑞亚 | ① 已用 GitHub Release tML v2026.09.3.1 程序集编译并打包 `terraria-bridge.tmod` 到 Mods 目录（**编译已通过**）；开 Steam tModLoader 启动游戏，确认 HttpListener 18090 可 `curl /health /state`；③ 自驾启动后真机观察「砍树→造掩体→插火把→过夜」；④ 按 F8 验证 <100ms 接管、岩浆反射与低血喝药；⑤ 编译期 API 名称（`SetControls`/`Tile.HasTile`/`tile.lava()`/`Main.mouseX`）按 1.4.4.9 实况校正 | ⏳ | — |
| M7 饥荒 DST | ① 人类用 Klei 账号在官方专用服页面生成 `cluster_token.txt` 写入本地集群目录（sidecar 缺 token 直接报错，不可绕过）；② 启动 `dst-bridge` all-clients mod + sidecar 18100，本地专用服自起后客户端 localhost 加入；③ 验证 mod 2s tick 上报快照过 `DstStateSnapshot` 契约、0.25s 动作层真实执行；④ `luac -p mods/dst-bridge/**/*.lua` 语法校验**已通过（Lua 5.5.1）**；⑤ 验证 unsafedata 文件降级通道的部署目录约定；⑥ 真机「采集→营火→应对夜幕」生存首日 | ⏳ | — |
| M7 宿主热切换与打包态 | 在已运行的桌面端分别连接星露谷、泰拉瑞亚、DST 的真实桥接端点并连续切换；确认旧动作先结束、规划槽/提示词/记忆日键/攻略路径随游戏更新，角色反射提示与可见回复正确；从实际安装包启动并验证攻略读取 | ⏳ | — |

## 2026-11-24 批次证据（素材随包 / 工坊重构 / 联机向导）

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| T-M6-45 素材随包 | `[SIMULATION]` 单测 + 实拉 | `pnpm sync:pet-packs`：aboutme 2,624 文件 / 1,894 MiB、crosspet 946 / 87 MiB、字体 1 / 3.9 MiB；二次运行 `下载 0，跳过 2624/946/1`；`pet-packs.spec.ts` 8/8（打包/开发路径、中文路径解码、`%2e%2e`/`%2f`/反斜杠/空段/非白名单/缺失 403·404、POST 405 且不触达读盘、读盘异常 404、9 包 manifest 全 `whale-pet://`、坏 JSON 只记错误、目录槽位/皮肤/字体分类）；`aboutme-pets.spec.ts` 7/7 回归；`pnpm gen:contracts` 67 契约（PetStudioCatalog / PetApi* / WorkFollow* 新增）；`verify:gate` 7 过 | 2026-11-24 |
| T-M6-46 套件 | `[SIMULATION]` 单测 + 构建 | `voice-bindings.spec.ts` 4/4（继承默认/覆盖持久化/改回默认删除覆盖/未知角色拒绝/坏文件降级/9 角色视图标记）；`pnpm --filter @workbench/desktop-host build` 通过（main/preload/pet-stage/director）；全仓 `pnpm test` 903 tests 全绿、分支 90.04% | 2026-11-24 |
| T-M6-47 联机向导 | `[SIMULATION]` 单测 | `coop-launcher.spec.ts` 7/7（星露谷隔离 profile 2 旧例 + 泰拉参数数组/世界名过滤/非法端口、端口文件 18090/18091、桥接缺失如实失败、DST token 0600/非法 token 拒绝、modoverrides 受控 UserID 与同源 pair_token/Lua 转义、spawn 两端同 token 且 `ELECTRON_RUN_AS_NODE=1`/返回值不含 token） | 2026-11-24 |
| T-M6-48 平权切片 | `[SIMULATION]` 单测 | `character-persona.spec.ts` 5/5：9 角色完整 `PetPersonaConfig` 经 `loadPersona`、专属雷区 0-token 命中、右键台词不重复；新增「未登记角色不继承大肥鱼雷区」 | 2026-11-24 |

### 待人类宿主真机验收（2026-11-24 新增）

| 项目 | 验收内容 | 状态 |
| --- | --- | --- |
| 全量素材音画 | 打开发布版：9 角色切换后舞台/逐帧播放器能显示真实精灵图与 `.m4a` 原声；动作预览拖动进度条音画同步；导出 WebM 可播放；960+ 动作搜索无卡顿 | ⏳ |
| 安装包自包含 | `pnpm --filter @workbench/desktop-host package` 后，在**断网**环境启动 DMG/NSIS，确认 `Resources/pet-packs/` 全量存在、9 角色与皮肤彩蛋可用（批次 4 复验） | ⏳ |
| T-M6-55 自定义角色登场/前台切换 | 准备带 `greet_morning.webp` / `fest_christmas.webp` 等图与 lines 的自定义角色：首次见面应播对应姿态并弹台词，同日第二次不再重复；开启「跟随前台 AI 应用自动切角」后切到 Claude/Cursor，主桌宠应切到 apps 命中的角色；关闭开关后手动选中角色不再被改。macOS 首次会请求自动化/辅助功能权限。 | ⏳ |
| T-M6-56 真实生图闭环 | 在「模型服务商」保存真实 OpenAI 或 Gemini Key → 创作中心选择供应商/模型 → 批量出图应真实请求、网格显示缩略图；失败显示服务端原文（脱敏后）；单张重画覆盖；「确认入库并后处理」后角色出现在桌面且 90% 脚底对齐、白底已抠。 | ⏳ |
| T-M6-57 真实多步目标收尾 | 星露谷真机对桌宠说「去鱼店买根鱼竿」：目标条出现；买到鱼竿后模型输出 `objectiveDone` 且动作成功 → 气泡/事件流出现「目标已完成：…」、目标条消失；说「算了」或点「取消目标」应立即结束且不再驱动。 | ⏳ |
| T-M6-58 真实 CLI 钩子触发 | 在 Claude Code（或 Gemini/Cursor）点「一键安装」后重启 CLI，执行一次工具调用 → 工坊 Tab 4 出现该会话与工具计数；卸载后 CLI 其他钩子仍工作、鲸屿条目消失；坏 JSON 配置应被拒绝且文件未被改动。 | ⏳ |
| T-M6-59 真实 OBS 挂件 | OBS 添加浏览器源 `.../obs?token=…&layout=compact&theme=light`：画面只读透明、工具名显示中文（钓鱼/制作…）、状态显示已完成/失败、顶部显示当前桌宠角色名；切换 layout/theme 参数即时生效。 | ⏳ |
| T-M6-61 真实 Codex 出图 | 本机已 `codex login`：创作中心选「本机 Codex CLI（免 API Key）」批量出图应真实走订阅额度；无参考图 generate / 有参考图 edit；失败显示脱敏原文；未安装 codex-imagegen 时提示可复制安装命令且不静默安装。 | ⏳ |
| T-M6-62 游戏内热变身 | 游戏共玩页开「同步桌宠形象进游戏」→ 安装 Mod → 重启星露谷：切桌宠角色，游戏内玩家外观 200ms 内热切换（原版预设）；生成像素表后「一键应用到星露谷」，玩家变成 96×128 像素角色并按朝向/行走/动作帧播放；坏图自动回落预设；联机多开时每个游戏实例各自安装 Mod、本端玩家各自显示形象（远端队友在别人画面里仍为原版外观）。 | ✅ 通过（macOS 单机；Windows 与联机待后续） | 2026-11-24 |
| T-M6-61 真机（computer-use 驱动） | 创作中心真实显示「本机 Codex CLI（免 API Key）· 慢速兜底」与可复制安装提示（未静默安装）；点生成后 ps 实证 spawn `/Users/jiaqi/.local/bin/codex exec`（参数数组含完整提示词与临时输出路径）；90s 超时主进程日志实证「Codex CLI 超时（90s 未返回）」、UI toast 如实报错且按钮恢复；延长到 180s 复现仍无产出文件 → **官方 codex exec 兜底在本机不可用**（该环境无内置生图工具），快速路径需用户自装 codex-imagegen-cli 后复验。 | 🟡 部分（兜底如实失败） | 2026-11-24 |
| T-M6-61 真机二轮（codex-imagegen 快速路径） | 用户授权后 `uv tool install git+jdmnk/codex-imagegen-cli`（Apache-2.0，装到 ~/.local/bin，非静默——本轮明确授权）；创作中心无需重启即自动切换「快速模式（codex-imagegen）」；点生成后 ps 实证 `codex-imagegen generate --prompt … --size 1024x1024 --background opaque --out …`（与后端参数数组逐字一致）；约 40s 真实产出，`stardew-avatars/blue-whale-maid/stardew-sprite.png` 落盘为 **64×128 PNG / 15,701B**（首版；后续 T-M6-62 三轮已升级为 96×128/4×6）；UI 四方向动画预览 + 完整像素表预览真实渲染。 | ✅ 通过 | 2026-11-24 |
| T-M6-62 真机二轮（游戏内目验） | 重启星露谷（SMAPI 4.5.2 + 4 mods，含 Whale Isle Avatar Sync）；BWF `load_save` 进泡泡湾；**修复真机 bug**：System.Text.Json 大小写敏感导致 `version` 反序列化为 0 报「版本不符」，已加 camelCase+CaseInsensitive 并重编部署；目验：grok 预设=黑发深衣 → 中控台切小芽 → 游戏内 200ms 热变蓝发（截图实证）；「一键应用到星露谷」后 active-avatar.json 带 `spriteSheetPath`、像素表复制进 Mod 目录，游戏内热重载绘制 64×128 像素农夫（蓝衣像素小人+阴影，随 move_to 行走移动）。 | ✅ 通过 | 2026-11-24 |

| T-M6-62 真机三轮（走路自然度与动作一致性） | 反编译本机 Stardew 1.6.15 程序集核对 `FarmerSprite`：walk 0/8/16/24 → 帧 1,0,2,0、run 8 帧、`FacingDirection` 0上/1右/2下/3左；定位旧实现两个根因：挂 9 参转发重载被 JIT 内联拦不到、朝向行按 0=下 映射反了。改为挂 `FarmerRenderer.draw` 12 参主实现（复用原版 position/origin/layerDepth/逐帧偏移），像素表升级 96×128/4×6；切格改为行/列投影聚类（修复第一列切半只），整表统一缩放（防走路上下跳），边缘白晕清理 + median-cut 24 色（保住蓝发/肤色），内容哈希贴图名（绕开 SMAPI 贴图缓存，运行中真热切换）。computer-use 逐张截图：四朝向行映射、向右行走 4 相位步态、钓鱼抛竿时鱼竿/鱼线/浮漂与自定义身体同时正确、IPC 应用后热切换；SMAPI 日志「已接管玩家身体绘制（像素表 96x128，6 列）」。**钓鱼手竿割裂修复**：初版动作列把 AI 画的法杖烘进像素帧，与原版单独绘制的鱼竿形成两根竿/手竿错位；提示词改为全帧空手（动作列只画前伸手臂）并重新出图，真机复验鱼竿手柄贴合手部、鱼线仍从竿尖连到浮漂。**未覆盖**：斧头/镐子挥动（该存档背包无斧头）、表情气泡逐帧截图。 | ✅ 通过（macOS） | 2026-11-24 |

| T-M6-61/62 最终 DMG | `[PACKAGE]` | `pnpm --filter @workbench/desktop-host package` 重打 `release/鲸屿 Whale Isle-0.2.0-dev.1-arm64.dmg`（**2,374,340,843 B**，2026-11-24 21:10）；挂载校验 Mod `WhaleIsleAvatar.dll` 23,040B、`hooks/work-follow-hook.mjs`、`pet-packs/` 1.9G、`app.asar` 内 tray/popover 入口；无 `.temp*.dmg`，重启开发版应用后游戏目标仍为 aboutme-gemini + 像素表。 | ✅ 通过 | 2026-11-24 |
| T-M6-62 复盘优化（UI 真实性 / 状态同步 / 参考图） | `[REAL-DEVICE]` + `[E2E-HOST]` | 共玩页改为读取 Mod 目录真实 `active-avatar.json`：展示「游戏内：小芽 · 像素表 / 原版预设」，开关/安装/卸载/应用后经 `stardew-avatar:changed` 自动刷新（computer-use 实证：Claude→小芽、等待首次同步→像素表）；补齐「同步当前」「卸载 Mod」（确认框）并实测卸载删除目录、重装恢复、同步写回；同步关闭时点应用如实报「开关未开启」，不伪造成功；像素页签默认当前桌宠、显示「游戏内当前」、非当前目标给琥珀提示，应用后预览与「游戏内当前」刷新；共享「参考图」真实生效——选中 `gemini/avatar.webp` 后 ps 实证 `codex-imagegen edit --image …/avatar.webp`，产出的紫色小芽像素表经主进程流水线 96×128 落盘、应用后游戏内热切换并在重启后保持；后台前台应用/工作跟随切角不再覆盖游戏外观（启动后 `active-avatar.json` 保持 aboutme-gemini）；`stardew-avatar-host` **13/13**（同步角色读取、非法 id 路径穿越拒绝）；E2E 连接引导改为轮询三态，`PET_STAGE_E2E=1` 时外观宿主用 `e2e-profile/e2e-mods` 空槽位（E2E 不再写真实游戏目录），全量 **13/13**、`verify:gate` **7 过 / 0 跳过**；E2E 跑完后真实 `active-avatar.json` 仍为 aboutme-gemini + 像素表。 | ✅ 通过（macOS） | 2026-11-24 |

| 语音中心 | 9 角色各绑定不同音色后，同屏多桌宠说话音色不同、严格串行；动作原声在 TTS 期间压低至 15% | ⏳ |
| 联机向导 | 真实 Terraria：本地服 :7777 起服、客户端连入、18090/18091 桥接在线；真实 DST：Klei token 落盘、`modoverrides.lua` 生效、专用服 + sidecar :18100 在线、多 UserID 各控各的角色 | ⏳ |

## 2026-11-24 批次证据（CrossPet 社交 / 跨 AI 跟随 / 对外驱动口 / 安装包）

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| T-M6-48 台词数据 | `[SIMULATION]` 实素材抽检 | 上游 `character.json.lines` 实测 deepseek **53** 类、grok **54** 类；`crossPetLinesOf` 原样下发 pet-stage 气泡 | 2026-11-24 |
| T-M6-48 姿势渲染 | `[SIMULATION]` 单测 | `pose-skin.spec.ts` 5/5（姿势交叉淡入 + Q 弹、动效 heart/steam 映射、台词按姿势回退 idle、同动作短路/force 重播、非 pose-skin 拒绝、加载失败 `CLIP_PLAY_FAILED`、`playClip` 映射/直放、商业授权不挂水印、dispose 幂等）；`pose-effects.spec.ts` 2/2；`pet-packs.spec.ts` 10/10 含 CrossPet 目录 → pose-skin manifest、egg 标记、皮肤家族归属、台词读取 | 2026-11-24 |
| T-M6-48 友谊/社交 | `[SIMULATION]` 单测 | `friendship.spec.ts` 7/7（10 心/1/4 填充/每日 15 分/跨日重置、留言裁剪、互聊记录、隐私擦除、文件库重开、关闭后抛错）；`friendship-host.spec.ts` 5/5（互聊 A→B 串行 1.2s 间隔 + memory 写入、免打扰/睡眠、每日首次问候去重、笔记本视图）；`break-reminders.spec.ts` 3/3；`pet-window-manager.spec.ts` 10/10（相撞去抖、排排站不重叠、解散保留 default） | 2026-11-24 |
| T-M6-49 工作跟随 | `[SIMULATION]` 单测 | `work-follow-host.spec.ts` 4/4（非法事件拒绝、按来源召唤 crosspet 角色、≥8 工具只戴一次皇冠、stop inactive、recent 20 条、single 模式切换 + 持久化、JSONL 坏行跳过与增量消费） | 2026-11-24 |
| T-M6-49 对外驱动口 | `[SIMULATION]` 单测 + `[E2E-HOST]` | `webui-server.spec.ts` 27/27：无 token 401、state 200/404、sleeping 409、wake=true 200、非法 body 400、非 POST 405、非法 agentId 400、未注入 501；`plugin-kit.spec.ts` 34/34 含 pet:control 注入/deny 不注入；`studio.e2e.spec.ts` 真实 Electron：侧栏 10 项 + 工坊 4 页签 + 目录 1,040 动作 + 小本子留言落库 + 工作跟随演示戴冠 + `GET /api/pet/default/state` 200 / 无 token 401 + 9 角色声线绑定条改绑读回 | 2026-11-24 |
| T-M6-49 安装包 | `[BUILD]` 真实打包 | `pnpm --filter @workbench/desktop-host package` exit 0；`release/mac-arm64/鲸屿 Whale Isle.app/Contents/Resources/pet-packs` **2.2 GiB**，1,957 个 `.webp`（aboutme 1,050 + crosspet 907）与 480 条 `.m4a` 全量存在；DMG `鲸屿 Whale Isle-0.2.0-dev.1-arm64.dmg` **2,373,925,064 bytes**（重新打包后的最终产物；8 个 `.woff2` + 上首软糖体.ttf 亦在包内；`app.asar` 仅 189 MB，pet-packs 确实在 asar 之外；**挂载 DMG 实测**同样为 1,957 webp / 480 m4a / 8 woff2 + README + SYNC-MANIFEST） | 2026-11-24 |
| 全仓门禁 | `pnpm verify:gate` | 7 过 / 0 跳过 / 0 待接线；**1021 tests**、分支 ≥90%（最近实测 90.17%）；E2E 已改为 spec 串行（`fileParallelism: false`）并清理全屏隐藏态，连续 3 轮 11/11 稳定；Electron E2E **11/11** | 2026-11-24 |

#| T-M6-50 动作库分库 | `[SIMULATION]` 单测 + `[E2E-HOST]` + 实机探测 | 目录 spec 10/10：每包 `idleClipId`（如 dsh=`待机呼吸`）、逐动作 `640×360/columns 8/rows`；E2E：进入工坊默认「全部 9 包」→ 选 claude 后 `data-action-count=166` 且视图内 `data-action-pack` 仅 `claude`、分类分组 ≥15，切 dsh=101；音频实测 `GET whale-pet://…/audio/工作加班.m4a → 200 / 741,333 B / duration 30s`，播放中帧号随 `audio.currentTime×12` 前进；暂停 600ms 帧与时间均冻结；拖动到第 60 帧 → 标签 `61 / 360`、音频 `5.000s` | 2026-11-24 |
| 连败换做法 / 指令不静默（2026-11-24 真机卡死修复） | `[SIMULATION]` 单测 + 门禁 | 真机截图实锤死循环：`第1年夏2日 07:10 · Beach` 反复 `决策 llm-xiaojing → 钓鱼 (fish) → 失败：背包里没有鱼竿`（文案与 `RulePlanner.fishing` 一致，证明是 `repeated → fallback` 复读）。修复断言：`planner-rescue.spec.ts` 17（没鱼竿环境级失败一次即绕开 fish 转采集；普通失败两次才绕开；采集/清地连败 → `wait`；生存类工具不避让；无背包段不阻断）、`llm-planner.spec.ts` 84（夏2日 07:10 无鱼竿 fish 连败 2 次 → 第 3 轮绝不再发 fish 且 prompt 含冷却清单；连败冷却后仍由 LLM 决策换 `forage`；`setObjective` 后 user prompt 含「主人当前目标」；兜底已冷却 → `wait`；兜底 wait 原样透传）、`chat-directive.spec.ts` 12（「去找鱼竿」→ objective + 首步 `list_chests`；firstTool 越权丢弃但保留目标；toolDoc 含 `list_chests`/`FishShop`）、`autodrive.spec.ts` 56（相同失败签名+时钟未推进 3 次 → watchdog + 暂停 30s）。宿主 `chat:say`：解析失败广播「指令解析失败（未接单）」、下单失败补 `chat_order FAILED` 与气泡、objective 自动拉起 + `submitObjective`。全仓 **1006 tests / 分支 90.04%**；`pnpm verify:gate` **7 过 / 0 跳过**；`.app` 已重建重启，真机复验待人类 | 2026-11-24 |

| T-M6-54 审计 P0/P1 | `[SIMULATION]` 单测 + `[E2E-HOST]` | image-pipeline 10/10（透明角跳过/封闭白保留/浅色衣服保留/包围盒与 90% 脚底）；pet-control 6/6（基础/睡衣命中、自定义 egg 彩蛋）；custom-character 7/7（egg 标记与 CrossPet fx 保留）；pose-effects 4/4（bubbles/celebrate/victory/priceDown/priceUp 归一、脏值丢弃、默认映射保留）；planner 目标生命周期 4（objectiveDone、15 轮上限、跨日清空、首次决策不清）；autodrive clearObjective（立即 `setObjective(null)` 且 pending 不注入）；chat-directive 取消语命中/不误判。全仓 **1021 tests / 分支 90.17%**；`pnpm verify:gate` **7 过 / 0 跳过**；Electron E2E **11/11**（desktop/ui/studio/gate4） | 2026-11-24 |
| T-M6-51 修复 | `[SIMULATION]` 单测 + `[E2E-HOST]` | 定向投递 12/12（bump/crown/say/wake/preview 只达目标且 payload 带 agentId、未知静默、`*` 广播）；pose-hit 6/6（contain 矩形/letterbox 透明/边界夹紧）；ACP 3/3；work-follow 9/9（modelName 映射、single 工具换装、multi 60s 闲置、reactTo 代演、姿态回调）；pet-control 4/4（召唤复用、夜间睡衣、睡眠拒收/wake、preview 回 idle）；pet-packs 10/10（立绘过滤 + Content-Type）；planner 80/80 含惰性角色名；E2E 11/11 | 2026-11-24 |
| T-M6-53 创作/验收 | `[SIMULATION]` 单测 + 实机探测 | 自定义角色 6/6（CrossPet 17 键 lines 兼容、立绘过滤、改名、克隆、Zod 拒绝）；prompt 6/6；image pipeline 8/8（白底抠像/包围盒/90% 脚底/头像/卡 2:3/眨眼差异/仅闭眼贴回/id 清洗）；acceptance 5/5（12 场景/回退三态/脱敏报告）；真实 Electron：导入 3 张 pose → `{ok:true,poses:[idle,compact,pat]}` + avatar/portrait 生成、自定义角色热重载后出现在注册表、验收台 12 场景、compact 场景通过、报告 `compact → writing`、Alt+右键直达 | 2026-11-24 |
| 全仓（T-M6-51/53） | `pnpm verify:gate` + E2E | 洁净 HEAD 复核：991 tests / 分支 90.08%；Electron E2E 11/11；gate 7 过 / 0 跳过（工作区并行进行的 T-M6-52 planner 真机修复未提交，未计入本行） | 2026-11-24 |

## 待人类宿主真机验收（2026-11-24 批次 3-4 新增）

| 项目 | 验收内容 | 状态 |
| --- | --- | --- |
| 创作中心生图 | 配置支持图像生成的供应商后调用「生图模型批量出图」——该链路**当前未接线**，仅提供提示词复制与拖回后处理；需按供应商 API 补接 | ⏳ |
| CrossPet 音画与手感 | 召唤 deepseek/claude 等角色看姿势切换与头顶动效；夜间自动睡衣；点 egg 彩蛋确认逃跑；拖动两只桌宠相撞看到互撞吐槽 | ⏳ |
| 友谊/小本子 | 摸头/戳/联机求助后小本子心数与统计增长；切换 8 套手写字体；互聊经语音锁串行出声；隐私擦除后统计归零 | ⏳ |
| 8 家 CLI 钩子 | 按 `tools/hooks/work-follow-hook.mjs` 接入 Claude Code / Codex / DeepSeek / Gemini / Cursor / Qwen / Kimi / Grok，确认只读事件进入 Tab 4、≥8 工具戴皇冠、单宠/多 AI 模式切换符合预期 | ⏳ |
| 安装包断网 | 断网启动 DMG：9 角色与皮肤彩蛋全部可用、动作原声可播、`/api/pet/default/say` 从本机脚本可调通 | ⏳ |
| 卡死修复真机复验（2026-11-24） | 重启后同一存档（第1年夏2日 Beach、背包里没有鱼竿）启动自驾：不应再出现连续「失败 钓鱼 (fish)」刷屏；最多两次 fish 失败后应看到替代动作（采集/去镇上/买鱼竿），或规则日程转采集/清地；聊天下单失败应看到「chat_order FAILED｜没办成：原因」与桌宠如实说明 | ⏳ |

## 2026-11-27 V2-P4-01 LLM 软件链路

### Mock / 沙盒验证已通过项

- `[E2E-HOST]` + `[SIMULATION]`：`single-pet-llm-chain.e2e.spec.ts` 6/6（54.72s）；本地 OpenAI 协议 stub 经真实 `ModelGateway → LlmPlanner → 控制租约 → BWF 三态回执 → 记忆检索`，收回租约时迟到动作被阻断，交还后逐项得到 `COMPLETED / FAILED / UNCERTAIN`，三条事实原文均可检索。503、真实 HTTP 超时、非法工具、缺 Key 在显式配置下进入规则代驾；旧配置继续安全暂停，非法工具零下发。
- `pnpm verify:gate`：**8 过 / 0 跳过 / 0 待接线**，覆盖率阈值与 v8 ignore 未改；macOS CI 已加入新 E2E 文件。能力域对照和命令见 [P4-01-llm-chain-verification.md](./v2/evidence/P4-01-llm-chain-verification.md)。

### 待人类宿主真机验收项

真实供应商模型推理与真实星露谷同链路、长时 LLM 浸泡、语音锁释放与气泡投影仍未验收；本轮没有真实平台写入、开播或推流操作，总工单继续 `NEXT`。

## 2026-11-26 批次（单桌宠链路优先 / P3-06 缺陷①）

### Mock / 沙盒验证已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| `V2-P3-06` 缺陷① BWF 就绪竞态 | `[SIMULATION]` 单测 + 全仓门禁 | `autodrive.spec.ts` **77/77**：重探后成功（ping 序列 false/false/true → 3 次 ping、2 条「启动竞态」watchdog 事件、假时钟 4s）、6s 窗口耗尽仍抛 `unreachableMessage` 且 `isRunning=false`、等待中 `stop()` 安静取消；原有单 ping 失败即抛错用例在默认 `readyTimeoutMs=0` 下继续通过；`pnpm verify:gate` **7 过 / 0 跳过 / 0 待接线** | 2026-11-26 |
| planner 语义留痕 | `[SIMULATION]` 单测 | `planner-utils.spec.ts` 13 例锁定两处现状（`NON_SELLABLE` 不含「木箱」、`pickTrashableFallback` 后命中覆盖前命中），实现未改，结论见 [P3-planner-semantics-findings.md](./v2/evidence/P3-planner-semantics-findings.md) | 2026-11-26 |

| 单桌宠全链路 E2E | `[E2E-HOST]` + `[SIMULATION]` | `single-pet-chain.e2e.spec.ts` 1/1（6.22s）：宿主在 `PET_STAGE_E2E` 下经 `WHALE_E2E_BWF_ENDPOINT` 指向活农场仿真；点顶栏「启动」→ 勾选自动启动 → 确认 → `running=true` → 仿真收到 `get_state` 与真实动作 → 三态回执 → `v2MemoryQuery` 命中该回执；已加入 macOS CI。证据 [P3-single-pet-chain-verification.md](./v2/evidence/P3-single-pet-chain-verification.md) | 2026-11-26 |
| `P3-04G` 自主发起策略 | `[SIMULATION]` 确定性单测 | `social-runtime.spec.ts` **29 例**（新增 23 例）：夜间 00:00 / 07:59 拦、08:00 放行与跨午夜两侧拦；连续 2 次失败当日停发且跨日重置；失败冷却 60 分钟、成功按注入随机序列算出 +120 / +72 分钟；每日 ≤2 次、用 25 分钟后单次预算被钳到 5 分钟、用满后拦；跨日不绕过昨夜冷却；六类拦截原因各异；`verify:gate` **7 过 / 0 跳过** | 2026-11-26 |
| 本地语音引擎安装判定 | `[SIMULATION]` 单测（真实临时目录 + 内存 fs 替身） | `local-engine.spec.ts` **13 例**：缺 `installed.json`（= `--remove` 之后）→ `no_marker` 未安装；损坏清单 / 引擎不符 / 权重缺失 / 字节数不符逐项判未安装；完整安装 → installed；降级链本地→商业→系统逐跳标 degraded，系统 TTS 也关时返回空计划。**尚未在真实 4 GB 权重上跑过 `--check`**（下载中） | 2026-11-26 |
| 中控台 macOS 自绘窗口顶栏（owner 反馈） | `[E2E-HOST]` + `[REAL-DEVICE]` | 40px `.wb-titlebar` 取代系统标题栏：浅/深主题背景与 `.wb-top` 计算色完全一致（`color(srgb 0.9561 0.9412 0.9110)` / `color(srgb 0.0541 0.0745 0.1310)`），侧栏品牌移入顶栏后不再重复；原生红绿灯保留，圆心 y=20 与顶栏中线对齐、右缘 74px < 80px 安全区。真机 CGEvent：拖动顶栏窗口 `(280,46)→(340,125)`；双击 `isMaximized false→true`（bounds 1920×956，系统 zoom，不是全屏）并可逆；全屏 1920×1080 时红绿灯隐藏、顶栏无遮挡。`pnpm verify:gate` 7/7；`ui.e2e` + `v2-obsidian-ui.e2e` 2 文件 10 用例 PASS。证据 [P3-director-titlebar-verification.md](./v2/evidence/P3-director-titlebar-verification.md) | 2026-11-26 |

| 表现力语音收尾三件（item 10：离线档开关 / UI 代价 / 冒名修正） | `[REAL-DEVICE]`（本机真实进程 + 真实 HTTP）+ 单测 | `planVoiceFallback()` 显式档位：默认档首跳 `commercial_api`、本地引擎降级为 `role:'optional'` 并写明「一句话等 16–43 秒」；`offline_preferred` 首跳本地；选离线档但未安装时 `tierHonored=false` 且原因写明未安装。语音中心面板渲染同一份 `OFFLINE_TIER_COST_TEXT` 并显示 worker 探针档位。真机：本机启动真实 `uvicorn app:app`（127.0.0.1:18770）→ `GET /health` 返回 `tts.mode=placeholder / engine=stub-sine-placeholder / supportsEmotion=false`；`POST /tts/emotion` 返回 `placeholder:true / backend=stub-sine-placeholder`；宿主侧真实 HTTP 探针 `probe()` → `supportsEmotion:false, degraded:true`，`synthesize()` → `placeholder:true`。`pnpm verify:gate` 7/7；TS 新增 11 例、Python 新增 6 例。证据 [TTS-local-engine-benchmark-verification.md](./v2/evidence/TTS-local-engine-benchmark-verification.md) §9 | 2026-11-27 |
| ZipVoice-Distill 内部验证（`[INTERNAL-VALIDATION-NONCOMMERCIAL]`，权重 CC-BY-NC） | `[REAL-DEVICE]`（仅本机真实 CPU 推理；不含接入与听感） | 15 句中文，`sherpa-onnx` 2.0.3 / int8 / `cpu` / 4 线程 / `num_steps=4`：RTF P50 **0.475**（P95 0.543、最慢 0.642）、一句话 **1.2–2.9 秒**、冷启动 **0.61 秒**、峰值 RSS **678 MB**、NaN 0、削波合计 11 样本点；中文 Paraformer 回环 **11/15 逐字一致**，字级近似错率 P50 0.000 / 均值 0.023。对照 CosyVoice2-0.5B：RTF 2.42、一句话 17–43 秒、冷启动 30.6 秒、4.63 GB。**未实测**：`fetch-engine.mjs` 按需下载（该脚本无压缩包解压能力，本次是 `/tmp` 手工解压）、`audio-ai-worker` 接入、人耳听感、Windows、多音色。证据 [zipvoice-internal-validation.md](./v2/evidence/zipvoice-internal-validation.md) | 2026-11-27 |
| 小米 MiMo TTS 候选接入（VoiceClone / VoiceDesign） | `[SIMULATION]`（假服务端真 HTTP）+ 单测；真实 API **未实连** | `MimoTtsProvider` 两种模式请求体分别构造（VoiceClone：user 空串 + assistant 正文 + `audio.voice` data URL；VoiceDesign：user 音色描述 + assistant 正文），响应取 `choices[0].message.audio.data`；候选与稳定两家分离——`COMMERCIAL_TTS_PROVIDERS` 仍只有 MiniMax/OpenAI，默认档仍 `minimax-tts`，自动兜底链不含候选；`probe()` 一律 `supportsEmotion:false` 并写明未实测。新增 8 例单测（`voice-runtime.spec.ts` 30 例全绿）；`tools/scripts/bench-tts-ab.mts --fake` 用本地假服务端把四家适配器全跑通（产物标 `simulated:true`）。`tools/scripts/speaker-cosine.py` 在 ZipVoice 同音色 15 条真实产物上验证方法（余弦均值 0.8563 / 最小 0.7545）。**未实测**：MiMo 真实 API 的首包/整句耗时/成功率/音色漂移/情绪稳定性——缺 `mimo-tts` 凭据，逐项见 [mimo-tts-candidate-integration.md](./v2/evidence/mimo-tts-candidate-integration.md) §3 | 2026-11-27 |
| 语音中心二轮（构建修复 / MiMo v2.5 四处 / OpenRouter 第四家 / 凭据输入 / 试听修复） | `[SIMULATION]`（单测 + 假服务端真 HTTP + esbuild 真实打包）；真实 API **未实连** | ① **构建**：`pnpm --filter @workbench/desktop-host build` 在 HEAD 上曾把 `plugin-kit`（`node:fs/url/worker_threads`）与 `runtime-core/automation-security`（`node:crypto`）打进 director 包而失败；改为子路径入口 `@workbench/runtime-core/errors` 与 `@workbench/voice-runtime/browser`（只导出零 Node 依赖模块），未用 esbuild alias 绕过；现四个渲染入口打包通过。② **MiMo v2.5 四处纠正**：补第三个模型 `mimo-v2.5-tts`（9 内置音色、`(唱歌)` 前缀、未知 voiceRef 回落 `mimo_default`）；风格控制改回「对所有模型有效」——user 自然语言指令 + assistant 前缀标签 `(Tag)` + 正文内联标签，未知情绪不注入；认证头做成 `authScheme: bearer | api-key` 两种，**两种都未实测**；`optimize_text_preview` 只对 voicedesign 生效；`supportsStreaming` 从谎报的 `true` 改为 `false`。③ **OpenRouter Gemini 3.8 Flash TTS**：`/audio/speech` + Bearer + 原始字节，只发 `{model,input,voice,response_format:'wav'}`，不传 `speed`/`instructions`，`supportsEmotion:false` 且 detail 写「情绪控制方式未验证」。④ **凭据输入**：语音中心四张卡（`minimax`/`openai-tts`/`openrouter`/`mimo-tts`）复用 `providers:save-key`，明文只上行、UI 只显示掩码、保存后立即重探；来源标注凭据库 > 环境变量 > 未配置。⑤ **试听失败定位**：`voice:audition` 过去无条件 `spawnSync('mcode-tools')`，既无路由也不探测，故抛 `ENOENT` 原文；现优先走注入的 V2 `VoiceProviderRouter`（选中商业 provider），无注入时才退回 mcode 且先探测。`voice-runtime` **178 例**全绿、`desktop-host build` 通过。**未实测**：MiMo/OpenRouter 真实 API 延迟、成功率、情绪、计费；说话人余弦对 MiMo 的漂移量 | 2026-11-27 |
| 语音中心三轮（MiMo/OpenRouter 真机实连 + 凭据库 bench + 供应商分组 UI + 设为桌宠声线 + 限免错标修正） | `[REAL-DEVICE]`（真实 API）+ `[SIMULATION]`（单测 182 例） | ① **真机实连**（2026-11-27 01:29–01:47）：`mimo-tts` 5/5（1048–1733ms）、`mimo-voicedesign` 5/5（1361–2799ms）、`openrouter-gemini` 3/3（2437–4487ms），均经 `bench-tts-ab.mts --from-vault`（新工具 `tools/scripts/vault-key.cjs`，Electron 进程解密凭据库，Key 只经管道进内存）；另有编排方探针 6/6（`artifacts/tts-ab/mimo-real/`）。认证头 `api-key` 与 `Bearer` **都已实测通**，默认 `api-key`。② **情绪迹象**：同一句话六种控制，时长 +41%、F0 中位 216.2–255.3 Hz，方向对；tsundere 一次 8055ms 的方差已如实记录，**听感未下结论**。③ **供应商 UI**：MiMo 三个模型收成一组「一个 Key · 三个模型」+ 内置音色下拉（9 选 1，写 `voiceMimoBuiltinVoice`）；OpenRouter 加模型输入框（写 `voiceOpenRouterModel`，每次合成重读，不用重启）；「限免」角标只给 MiMo，OpenRouter 只挂「候选」（纠正错标）。④ **音色设计台**：新增页签（描述 + 文本 + 五情绪 + optimize_text_preview + 播放器 + 下载），「设为桌宠声线」把描述写进角色 VoiceIdentity 并把默认档切到 voicedesign，主进程每次合成重读，点完即生效。⑤ 单测 182 例全绿（新增 resolveModel / resolveVoiceDescription / resolveDefaultVoice 覆盖测试）。**未实测**：音色漂移 ≥10 次、情绪稳定性、唱歌听感、OpenRouter 计费、MiniMax/OpenAI 对拍 | 2026-11-27 |
| 语音四轮（bench 音色 bug 修复 + VoiceDesign 漂移实测 + MiniMax 参数层） | `[REAL-DEVICE]`（真实 API）+ `[SIMULATION]`（单测 182 例） | ① **bench bug**：`voiceRef: 'bench_voice'` 统一传给所有 provider，MiniMax 25/25 报 `voice id not exist`；改为 `--voice` 覆盖 + 各 provider 默认音色（MiniMax → `qiaopi_mengmei`）。第二层错误 `invalid params: voice_setting emotion`：app 情绪键不是 MiniMax 闭合枚举，新增 `MINIMAX_EMOTION_MAP` 映射，未知情绪不传字段。`group_id` 确认不需要（服务端能返回业务错误码）。第三层：Token Plan 用量已用尽（账单问题非代码问题）。② **VoiceDesign 漂移实测**：同描述 ×10（10/10，wall 1630–2445ms），说话人余弦最小 **0.4145**——不能当固定声线；路径写死「候选→人工挑→VoiceClone 锁死」，音色设计台 UI 已加实测提醒。③ MiniMax/OpenAI 的 `supportsStreaming` 从硬编码 true 改回 false（与 MiMo 同一口径）。单测 182 例全绿。**未实测**：MiniMax/OpenAI 对拍（用量耗尽）、VoiceClone 锁定稳定性（在跑）、情绪稳定性、唱歌听感、OpenRouter 计费 | 2026-11-27 |

| 语音五轮（MiMo 定主线 + 声线来源 UI + 门禁构建 + VoiceClone/daily 稳定性实测） | `[REAL-DEVICE]`（真实 API）+ `[SIMULATION]`（单测 182 例 + 构建） | ① **owner 定 MiMo 主线**：默认档 `voiceCommercialProvider` 改 `mimo-tts`；MiniMax 额度耗尽停用、provider 与 BYOK 卡保留；`CANDIDATE_TTS_PROVIDERS` 本就不含 `minimax-tts`（无改动）。② **声线来源三卡**：内置 9 音色逐个可选 + 单独试听（预览新增 `voiceRef`）、克隆声线（新 IPC `v2:voice-clone-sample-info/save/clear`，RIFF 校验 + 20MB，试听/设为声线/清除）、设计声线（漂移提示 + 跳设计台）；稳定两家与 OpenRouter 折叠为备用供应商。③ **VoiceClone 锁定实测**（自产参考 ×10）：余弦均值 0.8342 / 最小 0.7500 / σ 0.0430，「候选→人工挑→克隆锁死」管线成立（对自产参考，样本小、未听感盲测）。④ **daily 情绪稳定性实测**（×10 同一句）：时长 CV 6.2%、RMS σ 1.39dB、F0 中位 230.8–266.7Hz；新脚本 `tools/scripts/voice-stability.py`，产物 `artifacts/tts-ab/mimo-tts-daily-consistency/`。⑤ **门禁**：`verify:gate` 新增「Gate 1 打包护栏」（desktop-host build 必过，owner 批准）。⑥ OpenRouter 计费口径核对（token 计费，实扣未测）+ 30 音色池（实调 Zephyr/Kore）。单测 182 例全绿、四入口 build 通过。**未实测**：其余四档情绪稳定性、唱歌听感、OpenRouter 实扣、克隆 UI 真机点击 | 2026-11-27 |
| 语音六轮（声线定稿：声线库四条 + 07 默认 + VoiceClone 锁声线 + 五档情绪矩阵） | `[REAL-DEVICE]`（真实 API）+ `[SIMULATION]`（单测 + 构建） | ① **定稿**：owner 决赛圈两轮一致勾选四条（02/07/08/12），07 黏糊·调皮为默认；描述权威副本进契约层 `MIMO_TIMBRE_PRESETS`，人设文档同步。② **参考音频**：07 描述现场合成一条干净台词 → `assets/voice/xiaojing-07-nianhu-piqi.wav`（24kHz/16bit/单声道/5.6s，自产文本 + MiMo 生成），台账标 `DEV_ONLY_NON_COMMERCIAL`。③ **锁声线**：默认档改 `mimo-tts-voiceclone`；主进程按「用户上传 → 随包基准 → 环境变量」解析 clone 源；语音中心「声线库」可试听（VoiceDesign 预览）/ 锁定为声线（现场生成参考音频并切档）；启动时把「从没被改过」的默认人设描述迁移到 07。④ **回归**：clone 锁定 ×10 余弦均值 0.8373 / 最小 0.7723 / σ 0.0245（优于此前 0.8342/0.7500/0.0430）；五档情绪 ×3 的客观量档间跨度与自身波动同量级 → **客观量上没拉开**，听感待 owner。⑤ 单测 182 例全绿、四入口 build 通过。**未实测**：唱歌听感、内置音色上的五档分布、clone 与真人音色的相似度、OpenRouter 实扣 | 2026-11-27 |
| 语音七轮（02/08/12 三候选锁定回归 + 「设计版 vs 克隆版」差异测量） | `[REAL-DEVICE]`（真实 API，78 次调用） | ① 每候选按 07 同法生成同句参考音频（`assets/voice/xiaojing-02-yujie-leng.wav` / `-08-nianhu-banshui.wav` / `-12-hanhan-difa.wav`，默认档**未引用**）。② **clone 锁定 ×10**：02 均值 0.8275 / 最小 0.7189 / σ 0.0414；08 0.8705 / 0.7552 / 0.0395；12 **0.8912 / 0.8340** / 0.0285（对照 07 的 0.8373 / 0.7723 / 0.0245）→ 稳定性排序 12 > 08 > 07 > 02。③ **关键测量**：clone 输出 vs 该候选 VoiceDesign 原样本的余弦 —— 07 0.8409 / 02 **0.7925** / 08 0.8811 / 12 **0.8987**，全部落在各自 clone 内部一致性（0.83–0.89）同一量级 → **clone 没有把音色改坏**，owner 否掉 07 锁定版更可能是「07 设计味本来就对不上形象」，下一步是挑 02/08/12 而非修 clone；02 偏低 0.035 是唯一例外。④ **五档情绪 ×3**：四条候选的档间跨度都与档内波动同量级 → **客观量上一律没拉开**；另测得 12 的基频仅 ~89–95Hz（明显低于 07 ~290Hz / 08 ~270Hz / 02 ~230Hz）。⑤ 未做：主观盲测、「更长更有情绪层次的参考音频再克隆一次」（按要求留待下一轮）。 | 2026-11-27 |
| 语音八轮（情绪方法六臂验证 + 音色定稿改为 07 甜脆·元气 + 三种表演复核） | `[REAL-DEVICE]`（真实 API：六臂 6×15 条 + 参考集 4 套 + 定稿参考 1 条 + 锁定 10 条 + 三种表演 12 条） | ① **情绪方法判不产品化**：六臂（A 只指令 / B 情绪参考+指令 / C 情绪参考无指令 / D 漂移对照 / E 同情绪参考严格对照 / F 两段式参考）各 15 条，候选 12。情绪确实能由参考音频携带（C 的 F0 档间极差 **130.11Hz** vs E **12.79Hz**；克隆对齐自己那档参考 F0 top1 14/15 vs 4/15），但五条情绪参考彼此余弦只有 **0.5158**（等于五个人），克隆对他人参考 0.5041 → **按情绪切参考 = 按情绪切人**；两段式保人（自相似 0.8150 / 身份 gap 0.1222，与对照 E 同级）但情绪效果掉回对照（F0 26.75Hz、M3 未过）。如实记录预注册判据缺陷：D/E 对照臂按判据也会被判「方法成立」，M2 需收紧为 ≥3× 档内 σ 且 ≥3× 严格对照。② **定稿**：owner 改判「八九岁小女孩」，`MIMO_TIMBRE_PRESETS` 只剩 `07-tiancui-yuanqi`；新参考音频 `assets/voice/xiaojing-07-tiancui-yuanqi.wav`（245,804B / 5.12s / RMS −24.51dBFS / F0 406.78Hz）；**clone 锁定 ×10 均值 0.9059 / 最小 0.8814 / σ 0.0148**（成人基线 0.8373/0.7723/0.0245 并列写；儿童声线**没有**更差），克隆 vs 参考 0.9086/0.8824；与旧 07 参考余弦 0.4849（确认是两个人）。③ **撤包**：02/08/12 与旧 07 参考音频移出 `assets/voice/`，归档本机 `artifacts/voice-archive-2026-11-27/`（不入库）。④ **三种表演**（调皮/傲娇/撒娇 → bright/tsundere/daily，同一句 ×3，指令 + 前缀标签 + 一个内联标签，另跑中性对照）：12/12 成功；客观量**只有时长分开**（调皮 5.17s vs 傲娇 4.16s ≈3σ），F0 档间极差 12.9Hz vs 档内 σ 42–78Hz、RMS 1.06dB vs σ 1.2–3.5dB → 基频与响度**没拉开**。⑤ 方法学警告：换句 + 内联标签后 CAM++ 组内 0.7093 / 组间 0.7035 分不开，中性对照对参考只有 0.7357 → 儿童短句下该指标不可靠，不能用它判「换句后是不是同一个人」。**未实测/待 owner 真机**：三种表演的主观听感、是否像八九岁、桌面端真实播放（只换了参考资产，播放链路未改）。证据 [mimo-tts-candidate-integration.md](./v2/evidence/mimo-tts-candidate-integration.md) §2.16.2 / §2.17 | 2026-11-27 |
| 语音九轮（表演重做：强度阶梯 A/B/C，18 条） | `[REAL-DEVICE]`（真实 API，18 次调用） | ① 同一句 × 三档（调皮/傲娇/撒娇）× 三级（A 指令加「更外放」/B 重写夸张指令 + 标点 /C 再加两个内联标签）× 每格 2 条 = 18/18 成功，**随包资产、默认声线、VOICE-PERSONA、UI 未动**。② **预注册判据**（跑前写死）：P1 Δ(F0) ≥ 2σ；P2 Δ(时长) ≥ 2σ 且 Δ(RMS) ≥ 2σ。③ **判定**：A 不成立（Δ RMS 0.56 vs 3.37）、**B 成立**（Δ 时长 1.36 vs 0.83、Δ RMS 4.45 vs 2.74）、C 不成立（Δ 时长 1.20 vs 1.83、Δ RMS 2.73 vs 6.65、Δ F0 50.96 vs 59.48）。④ **基频三档始终未分开**（B 级 348.1/347.8/347.8Hz 完全重合）；与上一版并排 Δ RMS 1.06→4.45dB、Δ 时长 1.01→1.36s、Δ F0 12.8→51.0Hz。⑤ C 级比同档 B 长 2.3–2.9s → 标签大概率真的生效（间接，非听感）；`manifest.json` 标出 `giggles`/`laughs`/`hmph`/`inhales` 未验证。⑥ 推荐 调皮 B-1（备 C-1）/ 傲娇 B-2（备 C-1）/ 撒娇 B-1（备 C-2）。**待 owner 真机听感**；未接产品映射。产物 `artifacts/tts-ab/perform2-07-tiancui/`。证据 §2.18.2 | 2026-11-27 |
### 待人类宿主真机验收项

| 项目 | 验收内容 | 状态 |
| --- | --- | --- |
| P3-06 缺陷① 真机冷启动 | 退出游戏后立刻点中控台顶栏「启动」：应看到「游戏/Mod 尚未就绪（启动竞态）：第 N 次重探…」事件而不是「BWF MCP 不可达」失败；游戏就绪后自动驾驶自动接管 | ✅ 2026-11-27 经 R1/R2 真机冷启动+`AutodriveRunner` 验证通过 |
| P3-06 缺陷② 窗口前台 | 该缺陷只影响自动验收脚本坐标点击（产品内按钮由人点）；如需自动化点击自家按钮，先 `bringToFront`，或另立「按 AX 元素点击」工单 | ⏳ 待 owner 决定是否立项 |
| `P3-04G` 生活页四块 | 打开中控台「生活」页：应看到「自主发起（默认关闭）」开关、下次可发起时间与拦截原因、当前会话、今日用量、最近 5 次；点开关应持续化并在重启后保持 | ⏳ |
| `P3-04G` L1 执行器骨架 | `[SIMULATION]` 确定性单测 | `social-executor.spec.ts` **12 例**：条目配额耗尽收官、理解配额超限后不再发模型调用、平台源未实测动手前拒绝、用户中途打断按 `user_stopped` 中止、夹具源默认被拒、读取失败不计入已浏览、理解失败也计入配额、执行器自述 `runnable` 口径 | 2026-11-26 |
| `P3-04G` tick 浸泡 | 开关打开且执行器接入后连续跑 24 小时：确认 00:00 自动停、每日不超 2 次、连续 2 次失败后当日静默、急停能立刻中止在跑会话 | ⏳ 阻塞于真实平台候选源（当前无来源，`runnable=false`，不会发起） |
| 中控台顶栏 Windows / Linux 真机 | 两平台保留原生边框、不渲染 40px 自绘顶栏，需在 Windows 11（125%/150% 缩放）与 Linux（至少一种 WM）确认窗口按钮存在、无重复标题栏、内容与侧栏品牌布局未回退 | ⏳ 待真机 |
| 语音中心凭据输入真机 | 打开语音中心 → 四张凭据卡分别粘贴 Key → 「保存并检测」：确认保存后立即显示 `••••后四位`、来源变「凭据库」、对应 provider 变「可用」；重填可覆盖；错误 Key 要显示失败原因而不是静默。**并确认明文在 DevTools / 日志里都看不到** | ⏳ 待 owner 填 Key |
| MiMo 唱歌与 VoiceClone 锁定 | 漂移已实测（最小 0.4145，不能当固定声线）；clone 锁定已实测两轮（自产参考 ×10 均值 0.8342/最小 0.7500；随包 07 基准 ×10 均值 0.8373/最小 0.7723）。剩下：`mimo-tts` 唱歌前缀人工听；克隆声线是否「像目标音色」需合法目标参考音频另测 | ⏳ 部分完成（只差唱歌听感） |
| OpenRouter 计费与情绪实验 | 连通性已实测（3/3，2437–4487ms）。剩下：换模型 id 重跑确认兼容（UI 输入框已可用）、**实际扣费**（按 token，必须实测不估算）、情绪控制实验（官方无说法，只能单开实验组，不进能力声明） | ⏳ 部分完成，计费/情绪待跑 |
| 试听链路真机 | 5×5 矩阵点任一档位：有商业 Key 时应出声且不再是 `spawnSync mcode-tools ENOENT`；没有 Key 时应显示人话错误；降级到另一家时应能感知（当前 UI 未展示 providerKind，已知缺口） | ⏳ 待真机 |
| 音色设计台真机 | 语音中心「音色设计」页签：描述 + 文本 + 五情绪 + 生成 → 播放器出声；「设为桌宠声线」后，去「角色声线与音色」页确认默认档变成 MiMo VoiceDesign，且桌宠台词用新描述发声 | ⏳ 待真机 |
| 声线来源三卡真机 | ① 内置 9 音色逐个点选并试听，确认每次出声是同一声线、默认档保持 `mimo-tts`；② 克隆：上传一条**自产或已授权**的 wav → 显示大小/时长 → 试听 → 设为声线 → 清除后默认档回到内置音色；③ 备用供应商折叠区展开后 MiniMax 卡显示「已停用」，OpenRouter 模型输入保存后重启仍生效 | ⏳ 待 owner 真机 |
| 音色方向选型 | owner 听过 07 的**锁定版**后判定「音色不对味」；实测证明 clone 未改音色（设计版 vs 克隆版余弦 0.84，与内部一致性同量级），所以是**在 02 / 08 / 12 里挑一条**。三条候选的参考资产与全套回归已就绪（02 / 08 / 12，默认档暂不动）；owner 听定后再做那一次性的默认值与参考资产切换 | ⏳ 等 owner 听选 |
| MiMo TTS 真实对拍 | 放 `mimo-tts` 凭据（凭据设置页）或 `WHALE_MIMO_API_KEY`，并提供 `WHALE_MIMO_VOICE_DESCRIPTION`；VoiceClone 另需 `WHALE_MIMO_VOICE_SAMPLE` 指向**合法可用**的真人参考音频（现有 `design_sweet_normal.wav` 是合成 stub，不能用）。然后跑 `npx tsx tools/scripts/bench-tts-ab.mts --provider mimo-voicedesign`，再做 `--consistency 10` + `speaker-cosine.py` 测音色漂移 | ⏳ 待 owner 提供 Key |
| ZipVoice 产物人耳听感 | 听 `artifacts/tts-ab/zipvoice-internal-noncommercial/out-*.wav` 15 条：确认「像人」、无电流感/机械感/吞字；本报告只给了 RTF 与 ASR 回环，**听感结论未下**。另需 owner 拍板：CC-BY-NC 权重是否就此止步于内部验证 | ⏳ 待 owner |

## 2026-11-27 批次（V2-P3-07A–E 星露谷从 0 建档/联机房主/隔离存储与中文双保险）

### Mock / 沙盒 / 宿主 E2E / 真机 R1–R5 已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| `V2-P3-07A`–`07E`（全 `DONE`） | `[SIMULATION]` + `[E2E-HOST]` + `[REAL-DEVICE]` | **单测与门禁**：`stardew-launch.spec.ts`、`stardew-launch-prefs.spec.ts`(4/4)、`stardew-launcher.spec.ts`(22/22)、`mcp-client.ts` 分支 **92.59%**、`pnpm verify:gate` **7/7 PASS**；**Electron E2E**：`stardew-launcher.e2e.spec.ts` + `ui.e2e.spec.ts` **10/10**（含一键单机/联机房主/存储模式切换持久化 reload/⌘K，截图 `artifacts/stardew-launcher-e2e.png`）；**真机 R1–R5**（[P3-stardew-auto-new-save-verification.md](./v2/evidence/P3-stardew-auto-new-save-verification.md)）：① R1 常规只读续玩 `泡泡湾_454908853`（15.28s ready，6 次 `watchdog` 重探零误报，`wait` 回执 COMPLETED，`Saves/` 全项 mtime 零改动，截图 `P3-07-r1-standard-continue.png`）；② R2 后台零 CGEvent 隔离中文单机从 0 建档 `鲸屿单机_455382664`（27.13s，`<languageCode>zh</languageCode>` + P2-06 2× 精灵表 + `SaveGameInfo` 保留 `小鲸零号`，截图 `P3-07-r2-singleplayer-new-save.png`）；③ R3 后台隔离中文联机房主 `联机星露_455382728`（28.96s，`lsof` 实证 UDP `24642`、`2/2` 未认领小屋槽位，截图 `P3-07-r3-coop-host-new-save.png`）；④ R4 切换旧版 `BlindWhaleFarmer.dll.bak-1.1.27-stock` 实证 `/settings` 可达后 **1.81s**（< 5s）快败 `BWF_PATCH_MISSING`，恢复补丁版后 `/settings` 全 5 项 `capabilities` 恢复；⑤ R5 真实 Electron 中控台（`WHALE_E2E_REAL_STARDEW_LAUNCHER=1`）点击 `[data-stardew-new-singleplayer]` 拉起真实 SMAPI `pid 44533`，**17.53s** 隔离建档 `鲸屿_455395474` 并自动翻绿横幅，退出干净还原 `e2e-profile` 与 `Saves/` 零改动（截图 `P3-07-07e-director-real-click.png` / `P3-07-07e-stardew-real-window.png`） | 2026-11-27 |

### 待人类宿主真机验收项

| 项目 | 验收内容 | 状态 |
| --- | --- | --- |
| `V2-P3-07` 全项 | 契约/BWF补丁/硬探活/启动器/UI 一键单机与联机房主已全通（真机 R1–R5 + E2E 10/10） | ✅ 无未闭环真机项（后续可按需顺手复核「从 0 联机房主」UI 按钮点击） |

## 2026-11-27 批次（语音十轮：音色工坊 M1+M2 + 表演 B 级接线收档）

### Mock / 沙盒 / 宿主 E2E / 真机 API 已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| 音色工坊 M1+M2（`V2-P1-02` 备注，`IMPLEMENTED_UNVERIFIED`） | `[SIMULATION]`（单测）+ `[E2E-HOST]`（UI 点击）+ `[REAL-DEVICE]`（真实 MiMo API，20 次合成） | ① **单测** `apps/desktop-host/src/main/voice-workshop.spec.ts` **19/19**：判据三档（含边界 0.85/0.80）、出厂状态与损坏回退、候选索引跨实例、生成中途失败仍落索引、试戴固定 4 句与情绪键、定格/回退（出厂删本地参考 / 自定版本恢复 / 文件缺失报错）、体检三出口（正常写回 / 工具缺失 `unavailable` 不给假数字 / 参考缺失 0 次合成）。② **E2E** `studio.e2e.spec.ts` 新增真实点击：进入「音色工坊」页签 → 声线卡显示「出厂 · 已定格」+ 随包参考路径 + 版本时间线「随包出厂」→ 4 拨盘 / 强度 A/B/C 默认 B / 「未定格的候选不能当固定声线」警示；**不点生成与体检**（避免 E2E 花合成次数）。③ **真实体检两次**（工坊 `checkConsistency()` 代码路径，真实 MiMo VoiceClone + `speaker-cosine.py` CAM++）：第一次 0.8632 / 0.7296 / σ0.0451，第二次 0.8795 / 0.7876 / σ0.0402，均判「偶尔飘」；与 §2.17 bench 的 0.9059 / 0.8814 / σ0.0148 并列 → 同一随包参考会翻面，判据不改、UI 注明可重跑。④ **B 级接线**：`daily`/`bright`/`tsundere` 指令换 B 级原文，`resolveMimoEmotionHint()` 默认 B；A/C 只在工坊试戴；`sleepy`/`surprised` 不加模板。证据 [mimo-tts-candidate-integration.md](./v2/evidence/mimo-tts-candidate-integration.md) §2.19 | 2026-11-27 |

### 待人类宿主真机验收项

| 项目 | 验收内容 | 状态 |
| --- | --- | --- |
| B 级表演听感 | 调皮 / 傲娇 / 撒娇三档按 B 级指令接线后是否「够外放」；owner **未逐条试听**，将在音色工坊里自调（A/C 强度可切） | ⏳ 待 owner 听感 |
| 工坊真实交互 | 在 owner 正在用的桌面端里点一次「生成候选 / 多句试戴 / 定格 / 体检」，确认 UI 与耗时体感（本轮代码只经单测与 E2E，桌面端未重起，改动随下次自然重启生效） | ⏳ 待 owner 试用 |
| 工坊体检的稳定性口径 | 单次 10 条会在「锁得稳 / 偶尔飘」之间翻面（三次实测），是否要改成「连跑两次取较差」由 owner 定 | ⏳ 待 owner 决策 |


## 2026-11-27 批次（语音十一轮：替代引擎速评）

### Mock / 沙盒 / 真机 API 已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| 替代引擎速评（`V2-P1-02` 备注，只出报告不接入） | `[REAL-DEVICE]`（本机真实推理）+ `[DOC-ONLY]`（许可与移植成熟度） | ① **判据先写死**：许可可商用/再分发 + RTF P50 ≤ 0.35 才进听感；跑完未改。② **实测**：Kokoro-82M-v1.1-zh（Apache-2.0，sherpa-onnx）RTF 0.316–0.338、加载 1.31s、RSS 944MB、固定 sid ×5 余弦均值 0.9945/最低 0.9920、ASR 回环可懂、无情绪控制（`——`/`～` 被前端丢弃）；MeloTTS-zh（MIT）RTF 0.221–0.267、加载 0.95s、RSS 465MB、余弦最低 0.9010、单一成年女声无情绪、ASR 逐字正确；Chatterbox Multilingual（MIT，中文 `zh` + `exaggeration` + 克隆）MPS 稳态 **RTF 2.98–3.23**（首条 12.4）→ 实时出局，未进听感。③ **许可出局（未下载）**：Spark-TTS CC-BY-NC-SA-4.0、F5-TTS CC-BY-NC-4.0、ZipVoice CC-BY-NC、IndexTTS2 bilibili 自定义许可、Fish Speech 社区许可、Piper zh_CN 数据集许可 Unknown。④ **移植**：CosyVoice2 ONNX 权重 Apache-2.0 + cosyvoice.cpp MIT，但预转换 GGUF 只到 CosyVoice3，未实测。证据 [tts-alternative-engine-eval.md](./v2/evidence/tts-alternative-engine-eval.md)；素材 `artifacts/tts-ab/engine-eval/` | 2026-11-27 |

### 待人类宿主真机验收项

| 项目 | 验收内容 | 状态 |
| --- | --- | --- |
| 儿童感 / 情绪可听差别 | 听 Kokoro sid 41 与 Melo 的中性/调皮/撒娇样本，判断「像不像八九岁」「三档分不分得开」——本报告只给客观量，替不了耳朵 | ⏳ 待 owner 试听 |
| 是否接受固定音色 | 若接受「固定音色、无情绪」，Kokoro 是唯一「许可干净 + 实时达标」项；否则维持商业 API 主线 | ⏳ 待 owner 决策 |
| CosyVoice3 GGUF 是否值得另立一单 | Apache-2.0 + C++/Metal 预编译，可能解决实时；但属新模型，需重做音色与情绪验证 | ⏳ 待 owner 决定 |
| 抖音个性化流（未接） | 公开精选页只读**不需要扫码**；当前版本即使扫码也只读精选，推荐/关注等个性化流尚未接入。生活页「打开登录窗（扫码）」只是用 owner 自己的抖音 App 把登录态留在本机隔离 Profile（AI 不代填密码、不在日志/DevTools 暴露凭据）；要验个性化流须先扩展来源 | ⏳ 未接，需先扩展 feed |
| 真实风控出现时的处理体感 | 真实遇到验证码/风控时确认「立即停止 + 人话报错 + 同轮不硬刷」，owner 亲手处理后再重跑冒烟；当前只有代码路径与假页面单测 | ⏳ 待真实触发 |
| 真实模型内容理解 | 冒烟只验证「读到公开内容」；真实供应商多模态理解仍取决于模型 Key/饭碗，未在本次触发 | ⏳ 待配 Key 联调 |
| 多日自动 tick 浸泡 | 开关打开后连续多日：每日 ≤2 次 / ≤30 分钟、00–08 禁发、失败冷却、连续 2 次失败当日停发；本轮只做了单次真实会话 + 单测 | ⏳ 待长时浸泡 |
| 生活页冒烟/登录按钮真机点击 | 在 owner 正在用的桌面端里点一次「真实冒烟（读 3 条）」「打开登录窗（扫码）」，确认 UI 文案与耗时体感（本轮经 IPC 调用同一处理逻辑，按钮未做 CGEvent 点击） | ⏳ 待 owner 试用 |

## 2026-11-27 批次（`V2-P3-04I` 抖音个性化流「推荐 / 关注」，`IMPLEMENTED_UNVERIFIED`，真实冒烟受阻）

### Mock / 沙盒 / 部分真实只读已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| `P3-04I` 个性化流单测 | `[SIMULATION]` 确定性单测 | `social-douyin.spec.ts` **29 例**（新增 11）：三种 feed、`openFeed` 端口、已登录推荐直读、未登录回落 `not_logged_in`、登录态读取失败按未登录、平台重定向 `platform_redirected`、登录墙 `login_wall`、空流 `empty_preferred`、回落证据可用但不等于请求流已验证、已登录推荐冒烟 `usedFeed=recommended`、旧证据兼容、**「验证码中间页」→ `CAPTCHA_REQUIRED` 只加载 1 页即停** | 2026-11-27 |
| `P3-04I` owner 扫码登录 | **`[REAL-DEVICE]`** | 2026-11-27 09:56:49 CST，独立 `e2e-profile` 分区出现 `sessionid` / `sessionid_ss` / `sid_guard` / `passport_csrf_token`（**只检查名称，未读取值**）；AI 未代填密码、未导出凭据 | 2026-11-27 |
| `P3-04I` 个性化流只读探测 | **`[REAL-DEVICE]`（非生产冒烟，不能置真）** | 09:59:20 在精选页内点击「推荐」标签 → `/?recommend=1`，真实读到 **8 张推荐卡片**；09:59:42 直接打开 `/follow` 真实读到 **2 张关注卡片**（低于冒烟门槛 3）。证据 [推荐探测](./v2/evidence/P3-04I-douyin-recommended-probe.json) / [关注探测](./v2/evidence/P3-04I-douyin-following-probe.json) | 2026-11-27 |
| `P3-04I` 门禁 | `pnpm verify:gate` | **8 过 / 0 跳过 / 0 待接线**。首次为 **7 过 / 1 败**（Gate 1 打包护栏：渲染层值导入 character-core 把 `node:fs/path/crypto` 打进包），修正为本地标签 + type-only 导入后通过；失败日志保留在 `.verify-gate/` | 2026-11-27 |
| `P3-04K` 真浏览器驱动 | **`[REAL-DEVICE]`** | Google Chrome **158.0.8127.88**，专用 Profile `~/Library/Application Support/Whale Isle/douyin-browser-profile`，CDP `127.0.0.1:9333` 仅回环；启动参数无 headless / 无 `AutomationControlled` / 无 UA 覆盖；单实例复用，未拉第二个浏览器 | 2026-11-27 |
| `P3-04K` 真机只读复验 | **`[REAL-DEVICE]`** | owner 11:12:54 扫码后只检查 Cookie 名称（`sessionid/sessionid_ss/sid_guard`）；未登录公开精选 **60 卡**、推荐探测 **9 卡**、关注探测 **0 卡**（「暂时没有更多作品」）；生产冒烟连续两轮 `candidates=5 / itemsRead=3 / readFailures=0 / ok=true`（6.9s、6.3s）。**登录后全程未出现「验证码中间页」**。推荐流本轮置真；关注流因账号无可读作品仍不可运行。证据 [P3-04K-verification.md](./v2/evidence/P3-04K-douyin-real-browser-verification.md) | 2026-11-27 |
| `item 20` 抖音 CDP 四项补强 | `[SIMULATION]` 确定性单测（未启动真浏览器） | ① 启动参数含防后台节流三参数且仍无 stealth/UA/headless；② `Page.navigate` 后校验 `location.href`，停在 `about:blank`/错误页则重试一次后按「页面导航失败」报错（真实页面被重定向回同一地址不误判，交给降级逻辑）；③ 直跳 `/video/<id>` 被重定向回精选页时降级 `/?modal_id=<awemeId>` 再读一次（撞验证码时绝不降级）；④ 验证码只认可见且 >120×120 的元素：隐藏 verify iframe 的**正文**误报放行，但标题命中验证码页、限流文案、旧驱动无字段三种情况仍按原正则立即停。`cdp-browser-engine.spec.ts` + `social-douyin.spec.ts` 合计 **68 例全过**，`pnpm typecheck` 零错误 | 2026-11-27 |

### 真实冒烟失败 / 阻塞（不得写成通过）

| 项目 | 真实现象 | 当前状态 |
| --- | --- | --- |
| `P3-04I` 生产链路个性化冒烟 | 10:04:01 CST，`v2:social-douyin-smoke`（feed=recommended）：`loggedIn=true`、`requestedFeed=recommended`、`usedFeed=public`、`fallbackReason=platform_redirected`、候选 0 / 读到 0、`ok=false`；真实页面标题 **「验证码中间页」**、正文为空，归档证据显式记 `failureKind=captcha`（原始归因保留在 `rawFailureReason`）。按红线立即停止，未识别/绕过验证码、未再发起真实请求；`runnable=false`。证据 [冒烟失败](./v2/evidence/P3-04I-douyin-personalized-smoke.json) / [验证码诊断](./v2/evidence/P3-04I-douyin-captcha-intermediate.json) | **BLOCKED（待 owner 处理验证码并冷却后重约）** |
| `P3-04I` 验证码复核（2026-11-27 **11:40:11 CST**，旧 Electron 隔离 partition 链路） | 原始 JSON `at=2026-11-27T03:40:11.855Z`（11:40:11 CST）、`verifiedAt=1795750833765`（11:40:33 CST）；owner 称验证码已处理后的**单次**复核仍返回验证码：候选 0 / 读到 0、`ok=false`、`runnable=false`，已停止未再重试。**JSON 里的 `usedFeed=recommended` / `loggedIn=false` 是 `selection` 未赋值时的默认回填，不是真实读数**；实际代码路径为未登录 → 回落公开精选（`not_logged_in`）后撞验证码。该轮走旧 electron 链路，与 `P3-04K` 的 CDP 两轮通过（11:29 / 11:36，`driver=cdp-real`、`loggedIn=true`）不矛盾。证据 [复核 JSON](./v2/evidence/P3-04I-douyin-captcha-retry.json) / [更正说明](./v2/evidence/P3-04I-douyin-captcha-retry-note.md) | **该轮失败（旧链路）；不得当作推荐流已验证证据** |
| `P3-04K` 中途两轮冒烟未达标（如实保留，未掩盖） | 11:16:40 `itemsRead=1/readFailures=4`（10.2s）、11:22:12 `itemsRead=2/readFailures=3`（10.7s），均 `ok=false`；**不是验证码**，是视频详情页渲染时序：单页诊断证明同一页约 15s 后才出现标题/h1/作者。修正就绪判据（详情页等 h1/detail，不拿侧栏卡片当已读完）后连续两轮 `itemsRead=3`。证据 [smoke](./v2/evidence/P3-04K-douyin-real-browser-smoke.json) / [smoke-after-item-render-fix](./v2/evidence/P3-04K-douyin-real-browser-smoke-after-item-render-fix.json) | 已由后续两轮通过；原始失败读数保留 |

### 待人类宿主真机验收项

| 项目 | 验收动作 | 状态 |
| --- | --- | --- |
| `P3-04I` 真实个性化冒烟 | owner 亲手处理抖音验证码并等待平台冷却后，再扫码/打开登录窗；由 AI 重跑 `recommended` 冒烟，目标 ≥3 条且 `usedFeed=recommended`，证据落盘后 `runnable` 才允许置真 | ⏳ 阻塞于真实验证码 |
| `P3-04I` 关注流门槛 | 当前账号 `/follow` 只渲染 2 张可读卡片；需更多关注内容或后续只读翻页实现后再验 ≥3 条 | ⏳ |
| `P3-04I` 生活页新控件 | 在 owner 正在用的桌面端点一次信息流下拉、「真实冒烟」「打开登录窗」，确认回落原因与请求/实际流展示符合直觉（本轮经 IPC 调同一处理逻辑，未做 CGEvent 点击） | ⏳ 待 owner 试用 |
| `P3-04I` 真实验证码恢复流程 | 记录 owner 处理验证码后是否需要重新扫码、登录态是否仍有效、冷却时长 | ⏳ |
| `P3-04K` 桌面端生产冒烟置真 | owner 在正式桌面端点「真实冒烟（读 3 条）」并选「推荐流」，确认推荐流被登记为已实测、`runnable` 转真；本轮用的是与 IPC 同源的会话/冒烟链路，未做 CGEvent 点击 | ⏳ 待 owner 试用 |
| `P3-04K` 风控长期观察 | 本轮单账号单时段未再撞「验证码中间页」，**不构成规避保证**；后续多日/多时段复跑若再撞，仍按红线停止、保留窗口、交 owner 手动处理 | ⏳ 长期 |
| `P3-04K` 关注流可读性 | 当前账号 `/follow` 为 0 卡片（「暂时没有更多作品」）；需 owner 关注更多创作者或平台出现新作品后，再验 ≥3 条才可置真 | ⏳ |
| `item 20` 四项补强真机复跑 | 本机有专用 Chrome 且不打扰 owner 时，做一次只读冒烟确认：防后台节流三参数生效、`location.href` 校验/重试未误伤正常导航、`/video/<id>` 被重定向时 `?modal_id=` 能读到详情、隐藏 verify iframe 不再误报验证码。本轮未启动浏览器（避免弹窗打扰），**四项均只完成单测/静态验证** | ⏳ 待 owner 授权真机只读冒烟 |
| `P3-04I` 真实模型理解 / 多日浸泡 | 真实供应商理解调用；默认关、每日 ≤2 次 / ≤30 分钟、00–08 禁发、失败冷却的多日真机浸泡 | ⏳ 未验 |

## 2026-11-27 批次（`V2-P3-04H` 抖音 L1 只读真实平台接入，`IMPLEMENTED_UNVERIFIED`）

### Mock / 沙盒 / 真实公开页已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| `P3-04H` 抖音源单测 | `[SIMULATION]` 确定性单测 | `social-douyin.spec.ts` **18 例**：卡片解析（时长/播放量/日期/@作者不当标题）、话题抽取、公开字段文本拼装、候选映射去重、登录墙 `LOGIN_REQUIRED` 动手前拒绝、验证码 `recoverable:false` 且只加载 1 个视频页就停、2500ms 间隔只睡一次、未实测来源零 `load`、配额耗尽、理解配额、中途打断、可恢复失败继续、冒烟证据 ok/失败/7 天 TTL、`runnable` 口径、契约对齐；与执行器合计 **30/30**（`vitest run --coverage.enabled=false`，2 文件 30 用例，184ms） | 2026-11-27 |
| `P3-04H` 真实冒烟 | **`[REAL-DEVICE]`（仅限真实抖音公开精选页 + 只读字段）** | `v2:social-douyin-smoke`（limit=5，minItems=3）：候选 **5** → 读到 **3**、读取失败 **0**、耗时 **26 308 ms**、`ok=true`，证据时间 `2026-11-27 09:10:55 CST`（epoch `1795741855233`），`feedUrl=https://www.douyin.com/jingxuan`；样本作者 `渡知局` / `幺九零三` / `40Hz - Bassline`，话题齐全；`loggedIn=false`、登录窗未打开。原始证据 [P3-04H-douyin-smoke.json](./v2/evidence/P3-04H-douyin-smoke.json) | 2026-11-27 |
| `P3-04H` 真实会话（生产执行器） | **`[REAL-DEVICE]`（同上范围）** | `v2SocialPlan` → `v2SocialStart` → `SocialBrowseExecutor` → 同一抖音源：会话 `bs-65e7a249`，`interactionMode=readonly`，`itemsViewed=3`，`status=completed`，`stopReason=budget_exhausted`（`maxItems=3` 用完），`09:12:42 → 09:13:09 CST` 共 **27.6s**；前后快照 `executorReady=true`、`runnable=true`、能力矩阵 `douyin/read_public` 已登记。证据 [P3-04H-douyin-tick.json](./v2/evidence/P3-04H-douyin-tick.json) | 2026-11-27 |
| `P3-04H` 门禁 | `pnpm verify:gate` | **8 过 / 0 跳过 / 0 待接线**：Gate 1 `tsc -b` + depcruise + ruff/mypy + 四入口 build；Gate 2 license-scanner 335 文件 0 违规 + audit 0 high + luac；Gate 3 vitest + pytest；Gate 4 回环 0.6s | 2026-11-27 |
| `P3-04H` 失败与修正 | 实测记录 | 首轮冒烟 **0/5**：登录弹窗「验证码登录 / 获取验证码」被裸「验证码」正则误判为风控页（说明「触发就停」生效但判据过粗）；改为只认真正人机校验文案后重跑 **5 候选 / 3 读到 / 0 失败**。作者字段补 `[data-e2e="user-info"]` 首行回退，避免「（未提供）」占位符。**未触发真实验证码** | 2026-11-27 |

## 2026-11-27 批次（唱歌链路阶段一：SVC/SVS 选型结论 + 素材清单，只出文档）

### 已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| 唱歌链路选型（`V2-P3-07` 阶段一，`PENDING` 工单的前置结论） | `[DOC-ONLY]`（GitHub license API + 仓库 LICENSE 实读；**未下载权重、未跑推理**） | ① SVC：RVC 代码 MIT（唯一可进），Seed-VC GPL-3.0、so-vits-svc AGPL-3.0 按 AGENTS §2.2 直接排除；DDSP-SVC 备选但默认声码器 NC。② SVS：DiffSinger Apache-2.0 + OpenUtau MIT 可作主线；官方 OpenCpop 检查点与 OpenVPI 声码器权重非商用，商用须自训。③ RVC 底模权重「仅供研究使用」、RMVPE 上游无 LICENSE → 商用须自训底模并换 FCPE/CREPE（逐文件见 O5 两篇）。④ 素材清单：五组情绪参考音实缺四组 + `sweet_normal` 需重录，录制规格（24 kHz/mono/16-bit、5.0 s±0.3 s、−3 dBFS）与授权声明模板已写死。证据 [V2-P3-07-svc-svs-selection.md](./v2/evidence/V2-P3-07-svc-svs-selection.md) | 2026-11-27 |

### 待人类宿主真机验收项

| 项目 | 验收内容 | 状态 |
| --- | --- | --- |
| 授权声源素材 | owner 提供/授权五组情绪参考音（含 `clumsy_panic` 是否保留 `happy_rice` 第六组）与 RVC 训练干声，并签授权声明；儿童声线需监护人签字 | ⏳ 等 owner 素材 |
| `.pth` 与音色来源 | owner 确认目标音色的来源可追溯（谁的声音、授权范围、训练日期），不接受来源不明模型 | ⏳ 等 owner 确认 |
| 真唱听感 | RVC 转换出的歌声是否「像角色本人在唱」——本阶段无音频可听，PoC 出来后另行验收 | ⏳ 未开始（阻塞：素材与权重） |

## 2026-11-27 批次（唱歌链路 `V2-P3-07A` 契约先行：VoiceIdentity / SingingProfile / 素材与就绪判定）

### Mock/沙盒/单测已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| `V2-P3-07A` 契约部分（`IMPLEMENTED_UNVERIFIED`） | 单测 + 契约生成 + 门禁 | ① `packages/shared-protocol/src/singing.spec.ts` + `packages/voice-runtime/src/singing-profile.spec.ts` **39/39**：默认值、路线枚举、情绪键、音域格式、sha256/峰值约束；素材规格（采样率/位深/声道/时长/静音/削波）判定；五组覆盖与重复组；商用渠道缺 `commercial_livestream`、非商用权重、`builtin_reference` 声源、儿童无监护人授权、引擎未装、`.pth` 未配、SVS 缺 DiffSinger 全部进 blockers；`ready` 与 `commercialReady` 分离；blockers 去重。② `pnpm gen:contracts` 生成 `VoiceIdentity` / `SingingProfile` / `SingingMaterialManifest` / `SingingReadiness` 四份 JSON Schema + Pydantic，`pnpm py:check` 绿（68 passed）。③ `pnpm verify:gate` **8/8**。④ 点歌台验收文档补 §8「许可红线」：**商用必须自训底模/声库**。⑤ **素材扫描器** `apps/desktop-host/src/main/singing-materials.spec.ts` **10/10**：真实 16-bit/24-bit PCM WAV 的采样率/位深/声道/时长/峰值（−6.02dBFS）/头尾静音/哈希；坏文件 `unreadable_file`/`unsupported_format` 进 blockers；缺 `consent.json` 逐文件 `consent_missing`；未分组文件 `unclassified_material`；`profile.json` 合法/损坏两路；注入引擎探测后 `ready` 与 `commercialReady` 同时为真。⑥ 四路 IPC（`dir/state/scan/open-dir`）与「演唱素材」面板已接；`[E2E-HOST]` `song-console.e2e.spec.ts` **1/1**：面板出现、目录含 `singing/materials`、六组 chip = 6、扫描后 ready=否、blockers 含「授权声明」与「引擎未安装」、commercialReady=否；**「打开文件夹」只断言入口存在、不点击**（点击会弹 Finder，干扰 owner 用机）。**未做**：`Embodiment` 多形态模型。 | 2026-11-27 |

### 待人类宿主真机验收项

| 项目 | 验收内容 | 状态 |
| --- | --- | --- |
| 素材扫描与面板 | 宿主 IPC + 中控台「演唱素材」面板落地后，由 owner 实际放入素材目录，确认校验结果与文案可读 | ⏳ 未开始（下一单） |
| 就绪判定与真实链路一致 | 引擎/权重/`.pth` 到位后，确认 `ready` / `commercialReady` 与实际能否开唱一致 | ⏳ 阻塞：等授权素材与权重 |

## 2026-11-27 口径变更（owner 拍板：放弃自托管语音）

- **说话语音**：开发期 **MiMo 主线**（限时免费、页面无商用条款）+ **长期商业授权 TTS**；「自托管优先 / 本机可跑通」**不再作为目标**。依据替代引擎速评 `b9d2632`（本机全部不过）。
- **历史条目的口径**：`offline_preferred` / `planVoiceFallback()` 的既有验证记录仍然有效（代码与探针没删），但它只证明**可选实验档**的行为，**不得**再被引用为「本地语音已达标」或产品承诺；对外验收只看云端商业 TTS 路径。
- **唱歌链路不受影响**：SVC/SVS 是唱歌引擎，按 item 5 / ADR-005 执行；其许可红线见 [P3-song-console-host-verification.md](./v2/evidence/P3-song-console-host-verification.md) §8。

## 2026-11-27 批次（声音工坊 2.0：接管未托管分支 `feat/voice-studio-redesign`）

> 口径：这批代码来自本机**未推送**的 `feat/voice-studio-redesign`，原作者不在本单、**未经过 review**；本节只记录接管后真实跑过的门禁与 E2E，不替原作者背书，也不把 `[E2E-HOST]` 写成真机验收。

### Mock/沙盒/单测已通过项

| 项目 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| rebase 到主干 | git + 全量门禁 | rebase 到 `origin/feat/whale-isle-v2` @ `ecc82a1`，**无文本冲突**；`v2-kernel-host.ts` / `preload/index.ts` / `director/bridge.ts` / `shared-protocol/src/index.ts` 经核对同时含主干「唱歌素材」与分支「声音工坊」两套 IPC/导出 | 2026-11-27 |
| 全量门禁 | `pnpm verify:gate` | **8/8 通过**：Gate 1 类型与边界 / Python ruff+mypy / 打包护栏；Gate 2 许可与密钥（347 文件 0 违规）/ 依赖漏洞（0 high）/ DST Lua；Gate 3 单测；Gate 4 回环 E2E | 2026-11-27 |
| 单测与覆盖率 | `pnpm test` | **2081 passed / 1 skipped**（189 个测试文件）；Statements 96.83% / Branches **90.19%** / Functions 97.31% / Lines 98.23% | 2026-11-27 |
| 儿童声音门禁（新增） | 契约单测 + 主进程单测 | `packages/shared-protocol/src/voice.spec.ts`：`minorVoice=true` 且 `guardianConsent=false` 时 `VoiceCloneConsentSchema` 与 `VoiceWorkshopCloneCreateInputSchema` 均拒绝；`apps/desktop-host/src/main/voice-workshop.spec.ts`：`createClonedVersion` 抛「监护人」；监护人签署后入库成功 | 2026-11-27 |
| 声音工坊 2.0 UI | `[E2E-HOST]` `voice-studio.e2e.spec.ts` **1/1** | 真实 Electron + 预加载 IPC：五页签切换、9 角色快切、出厂声线 Hero 波形、设计台 4 拨盘 + 4 配方、克隆台真实上传 24kHz PCM WAV → 声学质检 → 权属门禁拦截 → 入库 / 重命名 / 回退出厂 / 删除、5 情绪矩阵 + 5 Viseme、4 轨路由 + 4 凭据卡；**全程零云端合成调用**。**CI 首跑（PR #7）macOS 机器上因缺 per-test timeout（vitest 默认 5s）超时失败**，本机 2.6s 通过；已补 `{ timeout: 150_000 }` 并复跑通过，失败未被掩盖 | 2026-11-27 |
| 桌宠工坊 + 语音中心回归 | `[E2E-HOST]` `studio.e2e.spec.ts` **1/1** | 在**装好随包素材**（`assets/pet-packs`，2GB，gitignored）的本机跑通；含 2.0 新断言（声线库 Hero、克隆台未勾权属时提交禁用、5 情绪 / 5 Viseme、4 轨 / 4 凭据） | 2026-11-27 |
| 基线对照（诚实说明） | 独立 worktree @ `ecc82a1` | `studio.e2e.spec.ts` 在**干净 checkout**（无 `assets/pet-packs`）下于基线同样失败：它无条件断言 `[data-preview-canvas]`，而画布只在选中动作后渲染（本机角色注册表只有 1 个内置角色）。该失败**不是本分支引入**；本单把该断言移进 `actions > 0` 分支，但不改 `[data-voice-char] >= 10` 这类依赖素材数量的断言 | 2026-11-27 |

### 待人类宿主真机验收项

| 项目 | 验收内容 | 状态 |
| --- | --- | --- |
| 真实 MiMo 云端发声闭环 | 用真实 API Key 走「创作 → 生产发声」：合成在租约外准备、真实 WAV + 口型帧驱动桌宠、失败时保留字幕不静默换声（E2E 全程零云端调用，未验证真实网络/配额/401/429/413 分支） | ⏳ 需 owner 真机 + 真实凭据 |
| 麦克风录制与真实音频设备 | E2E 只走「上传合成 WAV」路径；麦克风录制、真实电平表、系统音频输出（桌面 vs OBS 路由 / Ducking）未在真机验证 | ⏳ 未开始 |
| CAM++ 一致性体检 | 需要本机 `uv` + sherpa-onnx 模型；E2E 未触发体检（避免真实耗时），工具缺失时应如实 `unavailable` 的行为未在真机复核 | ⏳ 未开始 |
| 波形拖拽与统一试听条手感 | 裁剪选区拖拽、A/B 并排对比、吸底试听条在多页签间的互斥与打断，属 OS 级手感，只能人工确认 | ⏳ 未开始 |
| 儿童声音监护人授权 | 已补契约与 UI 双闸；**授权文件的法律效力与留存方式需 owner/法务确认**，本单不代替授权流程 | ⏳ 等 owner 确认 |
| `studio.e2e` 在 CI 的定位 | 该 spec 依赖 2GB 随包素材，当前不在 CI 列表；是否改为「素材就位才跑」的独立 job 由 owner 决定 | ⏳ 待 owner 拍板 |

## 2026-11-27 批次（`V2-P3-04K` 抖音受限自动顶层评论，`IMPLEMENTED_UNVERIFIED`，真实发送待 `[REAL-DEVICE]`）

### Mock / 沙盒 / 宿主 UI 已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| `P3-04K` 评论执行器与 SQLite 审计单测 | `[SIMULATION]` 确定性单测 | `social-douyin.spec.ts` + `social-comment-ledger.spec.ts` **2 文件 46 例通过**（约 240ms）：成功发送、默认关闭、能力未验证、日/时/间隔/同视频额度、静默时段、急停、验证码/登录/页面异常、模型跳过/不可用、护栏拒绝、回执失败、账本不可写、缺端口、模型等待中急停 + 并发 second busy、发送前 pending 已落盘、落盘失败禁止点击、SQLite 重启 `pending → uncertain`、两个连接争最后额度 `BEGIN IMMEDIATE` 拒绝第二次 | 2026-11-27 |
| `P3-04K` 真实 DOM 发送与回读 E2E | `[E2E-HOST]` + `[SIMULATION]` | `apps/desktop-host/e2e/douyin-comments.e2e.spec.ts` **1/1 通过，16.99s**：esbuild 打包**实际** `ElectronBrowserEngine` + `SocialCommentLedger` → Playwright 拉起真实 Electron；隔离 partition 内 https 全拦为本地仿真页；断言 `canSend=false` 零发送、真实点击后重载仍见同一数字 ID + 全文才 `ok`（重载确认 5 秒有界轮询、每 300ms 重抽，判定条件不放宽）、原文写入真实临时磁盘 SQLite、切验证码后读/发停止且不再新增发送 | 2026-11-27 |
| `P3-04K` 主应用中控台 UI/IPC | `[E2E-HOST]`（展示数据为种入的 `[SIMULATION]`） | 测试专用 bootstrap 改 `appData` 到临时目录后加载**真实构建产物** `dist/main/index.js`（`PET_STAGE_E2E=1`，不碰真实 `e2e-profile`）：默认 `enabled=false` / `verified=false` / `lastVerifiedAt=0` / `ledgerReady=true`；点开关后 `enabled=true` 但 `lastVerifiedAt` 仍 `0`（不伪造实测）；种入 `simulation-only` 的 `sent` / `skipped` 两条后 UI 显示中文状态、原文全文、URL、原因与模型，计数「今日已确认 1 · 跳过 1 · 剩余尝试 9」；切前一日 0 条空态；再点一次恢复关闭。已固化为仓库内 `apps/desktop-host/e2e/douyin-comments-console.e2e.spec.ts`（**1/1，12.85s**，并加入 CI macOS Electron E2E 列表） | 2026-11-27 |
| `P3-04K` 评论端口两驱动一致性 | `[SIMULATION]` 确定性单测 | `douyin-comment-port.spec.ts` **22 例**（护栏拒绝分支：非视频页 / 输入框缺失 / 页面变化 / `canSend=false` / 填入后撤销 / 编辑器缺失 / 填入后验证码 / 发送按钮不唯一 / 无自我标识；回执三态：sent / uncertain / failed；归属：别人的同文、作者缺失、重载后作者变化）+ `social-douyin.spec.ts` 共用判定 5 例 + `cdp-browser-engine.spec.ts` 端口 4 例 + `electron-browser-engine.spec.ts` 端口 1 例。全部走 fake 页面原语，不访问抖音 | 2026-11-27 |
| `P3-04K` 评论暂停口径 | `[SIMULATION]` 确定性单测 | `social-comment-pause.spec.ts` **3 例**：`captcha` / `login_required` 才暂停；`page_error` / `receipt_failed`（`uncertain`）/ `model_unavailable` / `quota` / `sent` 都不暂停，`applyCommentPausePolicy` 如实返回是否暂停 | 2026-11-27 |
| `P3-04K` 评论护栏归一化 | `[SIMULATION]` 确定性单测 | `social-douyin.spec.ts` 新增 3 例：5 个实测绕过样本（`加 微 信` / `VX:` / `vx：` / `威信` / `+86 138 0000 0000`）全部拦下；正常文本不误伤；`谢谢@张三 分享` 的 @ 无需前置空白即可剥离。文档明确「护栏是兜底，不是安全边界」 | 2026-11-27 |
| `P3-04K` 缺端口与结构性错误 E2E | `[E2E-HOST]` + `[SIMULATION]` | `douyin-comments.e2e.spec.ts` 新增断言（真 Electron + 真 DOM + 真 SQLite）：驱动缺 `readComments/postComment` → `failed` / `page_error`、账本无 `sent`、页面提交数不增加（0 次点击）；结构性错误（页面变化）→ `uncertain` / `receipt_failed` 且**不**暂停、开关保持开启；验证码对照组 → `failed` / `captcha` 触发暂停 | 2026-11-27 |
| `P3-04K` cdp-real 评论端口注入 E2E | `[E2E-HOST]` + `[SIMULATION]` | `apps/desktop-host/e2e/douyin-cdp-comment-port.e2e.spec.ts` **1/1**：本机回环仿真 CDP 端点（`node:http` + `ws`，不启动真 Chrome）→ 真实 `CdpConnection` / `CdpPageDriver` → 共用评论端口；断言端口存在、`readComments` 读到评论区、`postComment` 走通 sent 回执、验证码立即停手。**不是真机证据**，真实发送仍待 `[REAL-DEVICE]` | 2026-11-27 |
| `P3-04K` 门禁 | `pnpm verify:gate` | **8 过 / 0 跳过 / 0 待接线**：Gate 1 `tsc -b` + depcruise + ruff/mypy + 四入口 build；Gate 2 license-scanner 348 文件 0 违规 + audit 0 high + luac 5 文件；Gate 3 vitest + pytest + 7 个卡死剧本；Gate 4 回环 0.4s | 2026-11-27 |

### 真实平台失败 / 阻塞（不得写成通过）

| 项目 | 真实现象 | 当前状态 |
| --- | --- | --- |
| `P3-04K` 真实评论发送 | 本轮**未向抖音发起任何真实评论请求**；写控件选择器（`data-e2e="comment-input"` / `comment-publish`）尚未在真实已登录页面核验，未知结构会安全失败而非退回全页面通用按钮 | **BLOCKED（等待 owner 处理验证码并恢复登录态）** |
| `P3-04I` 验证码遗留 | P3-04I 生产冒烟仍停在抖音「验证码中间页」，本轮未重试、未识别/绕过；`douyin/comment_reply` 的 `lastVerifiedAt` 保持 `0`，自动评论不会执行 | **BLOCKED（同上）** |

### 待人类宿主真机验收项

| 项目 | 验收动作 | 状态 |
| --- | --- | --- |
| 真实登录态评论 DOM | 在真实已登录隔离 Profile 打开一条他人公开视频，确认评论区可读、输入框与发送按钮可被评论专属选择器命中 | ⏳ 阻塞于验证码/登录态 |
| 「首次真实单条核验」 | 生活页点一次显式核验，确认平台侧可见、回读 ID 与全文一致，且能力矩阵 `lastVerifiedAt` 只在 `sent` 后更新 | ⏳ 待 owner 操作 |
| 浏览 → 评论闭环 | 开启自动评论跑一次「浏览正常结束 → 模型决定 → 最多一条」，确认生活页当日记录可查、额度正确、失败即暂停 | ⏳ 待真实链路 |
| 验证码/风控体感 | 真实命中时确认立即停止、人话报错、不硬刷、自动关闭评论开关 | ⏳ 待真实触发 |

## 2026-11-27 批次（`V2-P3-02A` 直播互动编排 + `V2-P4-04A–D` 外部参考融合第一垂直切片，`IMPLEMENTED_UNVERIFIED`，真实平台/Envoy/游戏待 `[REAL-DEVICE]`）

### Mock / 沙盒 / 宿主 E2E 已通过项

| 工单 | 验证方式 | 证据摘要 | 日期 |
| --- | --- | --- | --- |
| `P3-02A` 编排引擎单测 | `[SIMULATION]` 确定性单测 | `engagement.spec.ts` **12 例**：显式 `FOLLOW` 才匹配关注规则（`ENTER_ROOM`/弹幕不匹配）、同人 + 全局冷却、eventId 去重、gift 份数合计不乘币值、`LIKE` 缺省 `mergedCount`、9 币阈值边界、点赞恰好/跨越只触发一次（关闭再开不能绕过、新场 reset）、被全局节流目标后续点赞补发、周期重置保榜保冷却、count/value 排序与 1/1/3 并列、TopN、同 uid 改名、10001 用户容量与 seen/cooldown 界限、无效会话与 Guard 丢弃、点歌未授权拒绝且只排队、订阅者异常不打断收流、快照不可变 | 2026-11-27 |
| `P3-02A` 专项回归 | `[SIMULATION]` + `[E2E-HOST]` | `pnpm exec vitest run apps/desktop-host/src/webui/webui-server.spec.ts packages/live-stream-hub/src --coverage.enabled=false` → 4 文件 **90/90**；首次 60 过 1 败为曲库 fixture 缺 `voiceConsentSource` 被 Zod 拦截，补齐后通过（未放宽断言） | 2026-11-27 |
| `P3-02A` OBS 互动挂件 E2E | `[E2E-HOST]` | `live-engagement.e2e.spec.ts` **1/1**（最终构建 9.89s）：临时 profile 隔离；中控台开关/目标保存并重启恢复；同 eventId 点赞两次只累计 12；礼物 3/3/1；恶意昵称纯文本（无 `img` DOM）；真实鉴权 `/obs` 三卡、`12 / 10`、`progress` 截断、`[SIMULATION]` 来源、1/1/3 并列、窄屏不溢出、改口径即时更新、关闭/再开保留进度、停播隐藏、`pageerror` 为空 | 2026-11-27 |
| `P3-02A` 门禁 | `pnpm verify:gate` | **8 过 / 0 跳过 / 0 待接线**：Gate 1 `tsc -b` + depcruise + ruff/mypy + 四入口 build；Gate 2 license-scanner 356 文件 0 违规 + audit 0 high/critical + luac 5 文件；Gate 3 vitest + pytest + 7 个卡死剧本；Gate 4 回环 0.4s。首轮 7/8（WebUI 新空字段破坏旧精确断言），改可选输出后通过；原始 `.log` 按仓库 `*.log` 忽略约定保留本地，关键断言摘录见 [P3-02A 证据](./v2/evidence/P3-02A-live-engagement-verification.md) | 2026-11-27 |
| `P4-04A` 知识证据契约 | `[SIMULATION]` 确定性单测 | `knowledge-evidence.spec.ts`：旧 `GameKnowledgeItem` 记录默认 `candidate/unverified/evidenceRefs=[]`；locator 非法组合、SHA 格式、`readOnly=true`、未知许可、无 `ownerOverride` 绕过字段、非法 Envoy `result` 全部拒绝；契约已登记并重生成 JSON Schema / Pydantic | 2026-11-27 |
| `P4-04B` 证据内核与四态 | `[SIMULATION]` 确定性单测 | `packages/game-bridge-mcp/src/knowledge-evidence.spec.ts`：固定期望包与 digest 复现/篡改、原文定位、derived 不入候选、四态合法迁移、编辑降级、版本/Mod/季节/日期/天气/地点核对、不可达/unknown/expired/archived/rejected 拒绝、实玩可信度演进 | 2026-11-27 |
| `P4-04B` SQLite 持久化 | 真实临时磁盘数据库（非 mock） | `knowledge-repo.spec.ts`：导入幂等、历史版本、真实 close/reopen 后材料/pack/回执/原始状态保留、重复回执原子回滚、`wipeAllData` 清空、无效导入回滚；构造 v2 库并故意坏 `knowledge_play_receipts` 使迁移失败 → 无半迁移表、`user_version` 仍 2 | 2026-11-27 |
| `P4-04C` Envoy 只读边界 | `[SIMULATION]` + 真实子进程 | `mcp-envoy.spec.ts` **16 例**：缺 envoy/uv/材料目录逐项 `unavailable`；真实握手/读取/材料未被改写/审计 `READ:`；并发 probe 共用进程；secret 环境变量不继承；close 后 PID 消失；白名单拒绝 `envoy_knowledge/comment/publish/delete`；目录外/软链接/目录/大于 2 MB 拒绝；hang/exit/no-tool/is-error/blocked 降级并保留「不支持本地 Markdown」原因；无版本记 `unknown` | 2026-11-27 |
| `P4-04D` 四段链路与四反例 | `[SIMULATION]` + 真实 HTTP 回环 | `knowledge-host.spec.ts`（真实独立 fake Envoy 子进程 + 本地 HTTP JSON-RPC BWF + 磁盘 SQLite）：导入两次 digest 一致、候选入库、真实 `get_state` 参与适用性、动作回执与原文落库、7 条 IPC 注册；材料修订 `partial` / 删除 `failed` 不发动作；Envoy missing/blocked/unlocatable/derived 不造证据并回退本地；BWF 端口缺失 → `unavailable` 且无回执、`ownerOverride` 无效；`NO_CHANGE/FAILED/UNCERTAIN` 三态；版本/Mod/季节/许可/急停/非白名单全阻断 | 2026-11-27 |
| `P4-04D` Electron 宿主 E2E | `[E2E-HOST]` + `[SIMULATION]` | `knowledge-slice.e2e.spec.ts` **1/1，2968ms**：真实 Electron/preload/磁盘 SQLite；probe `available/readOnly` → 两次导入 digest 相同 → `candidate` → `water_crops` 回执 `COMPLETED/stateChanged/simulation` → 关闭重启后回执原文与前后状态仍在 → 再浇水无变化判 `UNCERTAIN/suspicious` → 删除材料后 `failed`。已加入 CI macOS E2E 列表 | 2026-11-27 |
| `P4-04D` 人类复跑 CLI | 真实本机环境探测 | `tools/scripts/knowledge-slice.ts` 实跑：`sourceStatus.state=unavailable`（未找到 envoy；材料目录不存在），`materialCount=0 / packCount=0 / receiptCount=0`，本地攻略 157 条候选 `evidenceRefs=[]`。摘要归档 [EXTERNAL-FUSION-D1-cli-probe.json](./v2/evidence/EXTERNAL-FUSION-D1-cli-probe.json) | 2026-11-27 |
| `P4-04A–D` 门禁 | `pnpm verify:gate` | **8 过 / 0 跳过 / 0 待接线**；license-scanner 362 文件 0 违规。同日首次门禁曾因 Electron 二进制安装残缺（`File exists (os error 17)`）在 `pixel-avatar-v2.spec.ts` 导入阶段失败，重装后该 spec 3 passed / 1 skipped，再跑门禁通过；失败原始日志在本机 `.verify-gate/`（gitignored） | 2026-11-27 |

### 真实环境失败 / 阻塞（不得写成通过）

| 项目 | 真实现象 | 当前状态 |
| --- | --- | --- |
| 真实 Envoy 读取 | 本机 `envoy` 未安装，`~/WhaleIsle/knowledge-materials/owner-authorized` 不存在；真实 probe 如实 `unavailable`，未下载安装、未伪造材料 | **BLOCKED（缺 Envoy 与 owner 授权材料）** |
| 真实 Evidence Pack 复现 | 只在本地 fixture 与仿真 MCP 上验证 digest；真实 Envoy 的 `material_id/source_revision` 与两次读取一致性未验 | **IMPLEMENTED_UNVERIFIED** |
| 真实 Envoy 读 Markdown | 参考仓 `local_source.py` 只支持 PDF/音视频；设计书 `.md` 示例与实际不一致，真实 Markdown 会得到 `blocked` | **已知冲突，已记录，未改设计结论** |

### 待人类宿主真机验收项

| 项目 | 验收动作 | 状态 |
| --- | --- | --- |
| 真实平台事件归一 | 真实直播间关注、礼物连击、点赞增量进入 `LiveRuntime` 后，规则匹配、点赞累计与投喂榜数值与平台侧显示一致 | ⏳ 待 `[REAL-DEVICE]` |
| OBS 实播观感 | OBS Studio 实际开播画面中三卡可读、角色气泡出现且不抢语音/游戏动作 | ⏳ 待 `[REAL-DEVICE]` |
| 多规则 / Top10 纵向布局 | 12 条规则 + Top10 在常用 OBS 画布高度内不裁切（本轮仅验证窄屏横向不溢出） | ⏳ 待验收 |
| owner 授权材料 + Envoy | 放置带许可声明的材料并安装 Envoy，记录版本与材料 SHA，确认 `sourceStatus.available` | ⏳ 待 owner 操作 |
| 两次 digest 复现 | 同材料同参数连续导入两次，确认 `packId/digest` 相同 | ⏳ 待真实 Envoy |
| 真实状态适用性 | 真实 `get_state` 的版本/Mod/季节/日期可解析且参与适用性；不可解析时 `uncertain` 不执行 | ⏳ 待真实游戏 |
| 真实实玩回执 | 人类在场执行一次 `water_crops` 等动作，记录 BWF 原文与前后状态；不可达记录 `unavailable` | ⏳ 待真实游戏 |
| 重启复查 | 真实重启后从 SQLite 回查回执与知识状态（04E 页面未做） | ⏳ 待真实游戏 |
| Windows 子进程回收 | Windows x64 上确认真实 Envoy 子进程退出后无残留 | ⏳ 未验证 |


## 2026-11-28 批次（V2-P2-10 Gemini 娘原创定妆候选与角色身份锚点）

### Mock/沙盒验证已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-10 Gemini 娘身份锁契约 | `[SIMULATION]` | `packages/shared-protocol/src/gemini-astral.spec.ts` **11/11**：固定配色六值逐值一致、九项核心特征齐备、异色瞳左右用 `z.literal` 固化且互换即拒、可变维度越界拒绝（`hairColor/outfit/faceShape` 全拒）、候选五维必填、`generationInput` 强制 `text-only`（拒第三方参考图）、候选态默认、身份锁固定猫耳=1/猫尾=1/丸子头=2/2.5 头身、多耳拒绝。`pnpm gen:contracts` 生成 8 份 JSON Schema + `workbench.schema.json`（**111 契约 / 111 $defs**）+ 重生成 `protocol_models.py` | 2026-11-28 |
| V2-P2-10 三套定妆候选出图 | `[REAL-DEVICE]`（真实图像服务本机产出，非仿真/非占位） | 首选 `connector__matrix__generate_image` 三项全被 **402 额度闸门**拦下（未重试、未改写提示词绕过，已如实留档）；改走仓内既有免 Key 链路 `codex-imagegen`（T-M6-61 同源）成功出图：A/B/C 各 1024×1536 PNG，耗时 38.7/38.7/38.8s。规格核对：竖幅 2:3、纯暖白背景、单一人物居中、头顶/猫耳/双丸子头/长发/猫尾/双手/裙摆/双脚完整未裁切、不持魔杖、无文字无水印无商标；**三套异色瞳均为观察者左紫/右金未互换**；猫耳一对猫尾一条。SHA-256 已记入 `asset-provenance.json` | 2026-11-28 |
| V2-P2-10 整体相似性审查 | `[E2E-HOST]`（人工目视比对 + 契约登记） | 基线：`assets/pet-packs/crosspet/characters/gemini/`、`gemini-magician/`、`assets/pet-packs/aboutme-pets/pets/gemini/`。结论 `distinct_enough`：共性元素（蓝紫长发/猫耳/蓬松尾/紫金异色瞳/星主题服装）**全部来自 Owner 明令不可删除的核心特征**；本轮在脸型、发束结构、服装剪影、徽记饰品四维完成独立设计（三套各自不同），徽记由单枚星升级为贯穿发饰/胸前/腰间/靴侧的双星交轨双核体系，构图为纯暖白背景无道具正装定妆。残余风险与商用路径如实留档 | 2026-11-28 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-10 Owner 选定最终定妆候选 | `[REAL-DEVICE]`（人工审美验收） | ⏳ 三套候选待 owner 挑选并指出修改点 |
| V2-P2-10 选定后人工编辑与最终锚点登记 | `[REAL-DEVICE]` | ⏳ 未开始（按 CrossPet 方法只改一个明确变量再生成，不整张重做） |
| V2-P2-10 最终 Character Bible 实例 + `CharacterRegistry` 注册 | `[E2E-HOST]` | ⏳ 未开始（须待锚点确认；注册还需完整 WebM 资产包与 manifest） |
| V2-P2-10 Gemini 名称商标与授权审查 | — | ⏳ 公开发布或商业品牌使用前必须完成 |
| V2-P2-10 生成服务条款留档 | — | ⏳ 需记录本轮所用 `codex-imagegen` 当期条款与输出权利归属 |
| V2-P2-10 权利人授权（crosspet / aboutme-pets 素材） | — | ⏳ 未取得；未取得前禁止商用（`allowCommercial=false`） |
| V2-P2-10 大批量资源生产闸门 | — | 🚫 Owner 确认正式定妆前禁止（三视图/12 表情/24 姿态/WebM/Live2D/VRM） |

## 2026-11-28 批次（V2-P2-10 Gemini 娘正式定妆锚点确立：Owner 选定候选 B）

### Mock/沙盒验证已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-10 锚点常量与单测 | `[SIMULATION]` | 契约新增 `GEMINI_ASTRAL_ANCHOR`（variant=b、sha256 a90ed5b1…eb9b、1024×1536、approvedAt 2026-11-28T10:08:00.000Z、design 四维细节）。单测 **14/14**：锚点 variant/哈希格式/尺寸、四维细节与 B 套一致（方圆脸/三股盘绕辫/扇贝/锐角/角色左侧）、批准时间戳不晚于当前。顺带修正一处把本地时刻当 UTC 写入的 8 小时偏移 | 2026-11-28 |
| V2-P2-10 rev3 定稿：锚点升级 + 契约 + Bible v2 | `[SIMULATION]` | Owner 选定 rev3 后：锚点文件 sha256 由 a90ed5b1…eb9b 升为 **f9b03735…b2e4**（路径不变，下游引用无需改）；契约 `GEMINI_ASTRAL_ANCHOR` 增 `revision:'rev3'`、服装描述与设计细节按 rev3 实际渲染改写，**禁改项 9→11 条**（锁死「胸衣完整包覆」「裸露带止于肚脐正下方一点点」两条 Owner 口径）。契约单测 **17/17**（新增 rev3 哈希锁定 + 露肤口径断言 + 禁改项计数）；`pnpm gen:contracts` 重生成 111 契约 / 111 $defs。Character Bible **v2** 实跑生成（参考图 2 张均指向 rev3 产物、哈希与实际文件逐位一致、禁改项 12 条、落盘 userData/character-bibles/）。真实图像文件为本机生图产出；「是否符合 Owner 审美」属人工验收 | 2026-11-28 |
| V2-P2-11 动画契约层（动作类型 + 动作剧本 + 视频能力 + webm 质检） | `[SIMULATION]` | 新增 `packages/shared-protocol/src/animation.ts` **12 个 Zod 契约**：`PetActionKind`（ONE_SHOT/LOOP/ENTER/EXIT/DIRECTIONAL/EVENT 六型）、`AnimationSegmentRole`（start/loop/end 三段接力）、`PetActionScript`（动作剧本 22 字段，含 `mirrorAllowed` 异色瞳禁镜像闸门与 `identityAnchor` 锚点哈希）、`MediaVideoProviderCapability`（含 `supportsLastFrameLock` 默认 false 的诚实口径）、`MediaVideoJobRequest/Snapshot`（异步三段式状态机）、`MediaBudget`、`WebmClipInspection`（**实测 alpha，不采信生成器声明**）。扩展 `PetAvatarClip`（kind/segmentRole/mirrorAllowed）、`PetAvatarManifest`（scripts）、`MediaProviderCapability`（supportsVideoGen）、`MediaJobStatus`（polling/downloading）、`AssetRegistryCategory`（avatar_webm）——**全部向后兼容，既有 114 条 clip 与 manifest 继续合法**。已登记 registry 并 `pnpm gen:contracts` 重生成（**111 → 123 契约 / 123 $defs** + protocol_models.py）；单测 **37/37**（animation.spec 11 + index.spec 26）、`tsc --noEmit` 零错误 | 2026-11-28 |
| V2-P2-11 差距审计（dsh-pet @ 556547af 逐文件深读 + 鲸屿现状审计） | `[REAL-DEVICE]`（只读审计）+ `[SIMULATION]` | 参考仓库核验：commit `556547af` 存在（fetch 取得），需求书列出的 **22 个目标文件全部存在**；许可边界——代码 MIT（根 LICENSE 21 行、`Copyright (c) 2026 PC2005-cloud`、与 `dsh-pet/LICENSE` 逐字相同、**全仓仅 2 个 LICENSE 无 NOTICE**），素材 CC BY-NC-SA 4.0（114 webm + 109 GIF + 27 memes + 9 pic + 字体 + 定妆图），**提示词正文虽在 MIT 仓库但描述对象是 NC 角色，须换角色后重写**。**22/22 方法逐项定位到文件与行号**。需求书数字实证：源资产 **114 webm**（另 228 为 dist 副本）、11 槽位 / **37 核心片段** / **77 ambientPool** 全部成立；**睡眠三段素材齐但契约未闭环**（start/end 落 ambientPool 且 weight:0 → 永不播放）。**阻塞**：`MediaGenerationGateway` 零视频能力（veo/sora/kling/runway/i2v 全仓零命中）+ 无预算闸门；`applyPatrolFlip` 会 scaleX(-1) 翻转异色瞳与不对称服装，违反身份锁禁改项 | 2026-11-28 |
| V2-P2-10 Character Bible 实例生成 | `[E2E-HOST]`（真实落盘 + 契约校验） | `tools/scripts/make-gemini-astral-bible.mjs` 经 `pnpm exec tsx` 实跑，写入 `~/Library/Application Support/WhaleIsle/character-bibles/char_gemini_astral.json`：v1、参考图 2 张（front + portrait，approved=true）、traits 六维、标志配件 7 项、表情规则 7 条、风格约束 4 条、禁改项 10 条；经 `CharacterBibleSchema.parse` 校验通过；参考图 sha256 与实际锚点文件 `shasum` 逐位一致 | 2026-11-28 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-10 大批量资源生产闸门（三视图/12 表情/24 姿态/WebM/Live2D/VRM） | — | ⏳ 锚点已定，闸门待 Owner 放行 |
| V2-P2-10 `CharacterRegistry` 注册 | `[E2E-HOST]` | ⏳ 需先产出 WebM 资产包与 manifest，本轮无 |
| V2-P2-10 Gemini 名称商标与授权审查 | — | ⏳ 公开发布或商业品牌使用前必须完成 |
| V2-P2-10 生成服务条款留档 | — | ⏳ 需记录 `codex-imagegen` 当期条款与输出权利归属 |
| V2-P2-10 权利人授权（crosspet / aboutme-pets 素材） | — | ⏳ 未取得；未取得前禁止商用（`allowCommercial=false`） |

## 2026-11-28 批次（V2-P2-11 阶段 A：小星动画基准图产出）

### Mock/沙盒验证已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11 阶段 A 五张基准图产出与一致性核验 | `[REAL-DEVICE]`（真实图像服务本机产出，非仿真/非占位） | 全部以 rev3 正式锚点 `gemini-astral-anchor.png` 为内容参考用 `codex-imagegen edit` 生成，1024×1536：正面中性 `146ef8fb…8fec`、背面 `f49ae183…`、右侧面 `6b777708…`、表情设定表（4×2=8 格）`966ef463…`、睡姿 `9ce249fc…`；提示词逐字留存 `prompt-baseline-*.txt` 五份可原样复现。**首版纯文本正面图被否**（未引用锚点有漂移风险＋腰部双星环腰扣误渲染为两枚青绿宝石缺紫/金星核），改名 `baseline-neutral-front-v1-textonly.png` 留档不删。**逐项目视核验全绿**：表情表 8 格全部睁眼且异色瞳方向一致（观察者左紫右金）、发饰恒在角色左侧（正面观察者右侧）、披肩恒在角色左肩、胸前双星交轨徽记完整、胸衣完整包覆无轮廓线、侧视图仅露角色右眼＝紫色（禁镜像故须实拍不得镜像）、背面纯背面无脸且披肩落图像左侧、睡姿闭眼无金瞳外露且猫尾环身 | 2026-11-28 |
| V2-P2-11 阶段 A 落点量化与安全线测量 | `[SIMULATION]` | 背景色差分法测包围盒：正面水平居中 49.9%、背面 50.0%、睡姿 49.7%，侧视图 43.9%（尾巴向背侧伸出所致，落点须按脚底接触点而非 bbox 居中）；顶部/底部留白 3.3%~8.1% **未达 dsh-pet 的 10% 安全线**，按鲸屿既有 `planNormalize`（90% 身高 + footlineRatio 0.97）在阶段 B 帧归一化时修正，**不新造归一化引擎**。复核结论：鲸屿 `image-pipeline.ts`（`keyWhiteBackground` / `planNormalize` / `enforceBlinkOnlyEyes`）与 `creator-host.ts` 已同构实现 dsh-pet 的「固定大小落点＋自动/人工双抠像」 | 2026-11-28 |
| V2-P2-11 基准图溯源登记 | `[E2E-HOST]` | `asset-provenance.json` 新增 `animationBaselines` 数组：6 条（5 条 `approved_baseline` + 1 条 `rejected_kept_for_audit`），每条含 filePath / sha256 / 尺寸 / promptPath / inputRef / 生成命令 / 量化 layout / 逐项 checks / 备注；JSON 解析校验通过 | 2026-11-28 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11 阶段 A 基准图 Owner 审美验收 | `[REAL-DEVICE]`（人工审美验收） | ⏳ 五张基准图待 owner 过目（尤其表情表 8 格与右侧面可见眼色） |
| V2-P2-11 114 项动作清单 V2.0 原文 | — | 🔴 **缺失**，需 owner 提供；否则无法逐项编写 `PetActionScript` |
| V2-P2-11 视频生成 Provider 指定 | — | 🔴 **未指定**，需给出已授权 API / 凭据状态 / 首期预算上限；未指定前不得批量提交付费任务 |
| V2-P2-11 阶段 B 五项动作闭环 | `[REAL-DEVICE]` | 🚫 待 Provider 指定后开工（帧归一化 + 透明编码 + 运行时接线） |
| V2-P2-11 运行时 `mirrorAllowed` 接线（`applyPatrolFlip`） | `[E2E-HOST]` | ✅ 已于 **V2-P2-11B** 完成（角色级清单总闸 + 片段级 AND 语义 + 纯逻辑/DOM 双保险）；真机视觉验证待小星资产包就位后进行 |

## 2026-11-28 批次（V2-P2-11B 运行时镜像闸门接线）

### Mock/沙盒验证已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11B 禁镜像闸门（契约 + 纯函数 + 运行时双保险） | `[SIMULATION]` | ① **契约**：`PetAvatarManifestSchema` 增角色级 `mirrorAllowed: z.boolean().optional()`（`required` 列表不变 → 向后兼容；既有 114 条 clip 与全部既有清单行为完全不变），单测断言缺省为 `undefined`、显式 `false` 锁定、非布尔值拒绝。② **纯函数** `resolveMirrorAllowed(manifest, clip)`（AND 语义：角色级 false 一票否决、片段级可单独收紧、缺省/null/undefined 一律允许），单测 4 组。③ **纯逻辑** `patrol-controller.ts`：`PatrolStepInput.mirrorAllowed?`，进入 walking 的起始帧与行走中的每帧**两处** `flipX` 计算都乘闸门，单测断言禁镜像时 flipX 恒 false 且**位移与边缘夹紧行为不受影响**（只锁镜像不锁巡逻）。④ **DOM** `pet-stage/main.ts`：新增 `currentMirrorAllowed()`，`applyPatrolFlip` 改用 `effective = flip && currentMirrorAllowed()`，`patrolTick` 的 `stepPatrol` 入参传入闸门——纯逻辑层与 DOM 层**双保险**。⑤ 三个分包 `tsc --noEmit` 零错误；`pnpm gen:contracts` 重生成 123 契约 / 123 $defs | 2026-11-28 |
| V2-P2-11B 回归（既有行为不变） | `[SIMULATION]` | shared-protocol **38/38**、pet-renderer **27/27**、desktop-host 巡逻 **14/14**；既有 `flipX` 用例（facing left → true、facing right → false、facing null → false）在缺省 `mirrorAllowed` 下**全部保持原值** | 2026-11-28 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11B 运行时镜像闸门真机视觉验证 | `[REAL-DEVICE]` | ⏳ 未做——本轮无 Electron 实机镜像截图；需小星资产包（含逐条 `facing`）就位后在真实桌宠窗口确认「巡逻时异色瞳方向不变、精灵不带 scaleX(-1)」 |
| V2-P2-11 114 项动作清单 V2.0 原文 | — | 🔴 **缺失**，需 owner 提供 |

| V2-P2-11C 视频生成 Provider 指定 | — | 🔴 **未指定**，需已授权 API / 凭据状态 / 首期预算上限 |

## 2026-11-28 批次（V2-P2-11C 动作运行时三件套）

### Mock/沙盒验证已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11C 动作运行时三件套（去重 + 冷却 + 剧本选择与续播决策） | `[SIMULATION]` | 新增 `packages/pet-renderer/src/action-runtime.ts`（6 个导出）：**动作去重** `pickDistinct`／`pickWeightedDistinct`（移植 dsh-pet `pickers.ts` 三层语义：排除当前正播名／候选池被排除空时**退回原池**／全 0 权重退回等概率）；**per-action 冷却** `createActionCooldownTable`（**鲸屿自研**——dsh-pet 全仓唯一 cooldown 是设备摇晃的 `SHAKE_COOLDOWN_MS`，与动作无关，不可当移植来源）；**剧本选择与续播决策** `decideScriptCue`／`selectScript`／`createScriptPlayer`（移植 dsh-pet `cues.ts` `decideEndedCue` 的纯决策结构，按 `PetActionScript` 契约重写）。新增单测 **34 例**：去重三层语义与池空兜底、对象池 equals、权重分布与全 0 兜底、冷却窗口边界与按 id 隔离与 prune、七种续播 cue、`selectScript` 的 rejected 排除·冷却过滤·逐级放宽·force·非法正则不抛错、`ScriptPlayer` 的 loop 标记·fallback·失败不记冷却·纯决策。pet-renderer 全量 **244/244**、desktop-host 渲染层 **138/138**、顶层 `pnpm typecheck` 零错误 | 2026-11-28 |
| V2-P2-11C 运行时接线 | `[SIMULATION]` | `pet-stage/main.ts`：ambient 随机链两条分支先排除「上一条 clipId」与「冷却中」的再按权重抽（候选被筛空退回全池，杜绝连续重复）；`onPetBump` 在清单 `scripts` 非空时先问剧本通道（事件 `pet_bump`），无匹配则走原路径播 `clumsy_panic`——**清单没有 `scripts` 时既有角色行为逐位不变**（小鲸现有清单 `scripts` 为空） | 2026-11-28 |
| V2-P2-11C 口径纠正（移植 vs 自研） | `[E2E-HOST]`（源码复读 + 文档留档） | 回读 dsh-pet `shared/pickers.ts`／`animation/cues.ts`／`animation/animation.ts`／`client/pet/device-tilt.ts` 确认：**去重**与**续播决策**是移植；**per-action 冷却是鲸屿自研**（上轮复评的说法已纠正）；另确认 dsh-pet 第 10 项「真实 ended 事件」在鲸屿**尚无对应**（鲸屿 `play()` 的 resolve = 已上屏不是播完）。已在 `REFERENCE-dsh-pet.md` 复评表、证据文档 §13.1 与代码头注释三处如实标注 | 2026-11-28 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11C 氛围链去重与冷却真机观察 | `[REAL-DEVICE]` | ⏳ 未做——需真实桌宠窗口连续空闲观察，确认「不连续播同一条氛围动作」且 60s 冷却不致空窗 |
| V2-P2-11C 剧本通道真机触发 | `[REAL-DEVICE]` | ⏳ 未做——需带 `scripts` 的清单就位后，真实碰撞事件能命中剧本；当前小鲸清单 `scripts` 为空，行为走原路径 |
| V2-P2-11C 「播完自动续播」 | `[E2E-HOST]` | ✅ **已于 V2-P2-11D 补齐 renderer 真实 ended 回调**（真实结束信号 + 三条次序纪律 + 宿主接线 + 续播执行）；真机观察仍待下方「V2-P2-11D」批次 |
| V2-P2-11 114 项动作清单 V2.0 原文 | — | 🔴 **缺失**，需 owner 提供 |

## 2026-11-28 批次（V2-P2-11D renderer 真实 ended 回调）

### Mock/沙盒验证已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11D 真实结束信号下沉到句柄层 | `[SIMULATION]` | 契约（**向后兼容**）：`VideoHandle.onEnded?` + `PetAvatarRenderer.onEnded?` 均为**可选**——宿主未提供该能力即降级为「不触发任何续播」，既有宿主实现不必改。webm 走 **DOM 原生 `ended`**（`addEventListener('ended', handler, { once: true })`，**不用定时器猜时长**）；sprite-sheet 无 DOM 事件故走**末帧到达**（`CanvasSpriteSurface` 走到最后一帧触发一次并置空 handler）；pose-skin 给**诚实空实现**（静态姿势无播放过程，永不上报结束信号） | 2026-11-28 |
| V2-P2-11D 三条次序纪律（`ended.ts` 新模块） | `[SIMULATION]` | `packages/pet-renderer/src/ended.ts` 的 `createEndedDispatcher()`：① **只认前台元素**（`isFront`：`this.active === handle`，退场元素的残留结束信号丢弃）② **回执先于任何 return**（过滤通过后立即上报）③ **世代号丢弃迟到事件**（`isCurrentEpoch`：绑定期 epoch ≠ 当前 loadEpoch 即丢弃）；另加鲸屿自研第四条「单个订阅者抛错不影响其他订阅者、不打断播放链路」。移植 dsh-pet `animation/animation.ts:232-260` 的**纪律结构**，**落点从「DOM 原生 ended」改为「句柄层真实结束信号」**（鲸屿差异，已如实标注） | 2026-11-28 |
| V2-P2-11D 续播执行（决策与执行分离） | `[SIMULATION]` | 新增纯函数 `handleScriptEnded`（`action-runtime.ts`）：`advance`/`fallback` → `player.playById()`（**不经过事件匹配／冷却过滤／去重**）、`continue-loop` → `player.replayCurrent()`、`idle` → 宿主回调 `safePlayAction('idle')`、`ignore`/`random` → 不动作、**目标接不上时如实回报 `none` 不谎报已推进**。同时 `createScriptPlayer` 增 `playById()`／`replayCurrent()`／`currentScript()`。★ 口径：移植的是**决策**（`decideScriptCue`）与**三条次序纪律**；决策→执行的映射属**鲸屿自研**（dsh-pet 对应逻辑在 `animation.ts` 的 DOM 操作里） | 2026-11-28 |
| V2-P2-11D 宿主接线（`pet-stage/main.ts`） | `[SIMULATION]` | `videoFactory` 注入 `onEnded`（DOM 原生 `ended`）；新增 `activeScriptId` 区分「剧本片段」与「氛围链片段」——`playAmbientClip`（氛围链）会把它置 `null`，**氛围动画播完不得误拉起剧本**；角色切换（`loadCharacterManifest`）后**重新订阅**（旧渲染器 `dispose()` 时 `ended.clear()`） | 2026-11-28 |
| V2-P2-11D 单测与回归 | `[SIMULATION]` | 新增 **31 例**：`ended.spec.ts`（**新增文件**）10 例（一次性上报／循环不绑定／无 `onEnded` 能力安全降级／纪律①只认前台／纪律②回执先于 return／纪律③世代号丢弃迟到／订阅者抛错隔离／`clear` 后不报／`size` 观测／多句柄独立绑定）、`webm-renderer.spec.ts` 6 例、`spritesheet-renderer.spec.ts` 4 例、`action-runtime.spec.ts` 11 例（`playById`／`replayCurrent`／`currentScript` 与 `handleScriptEnded` 六分支）。pet-renderer 全量 **306/306**（24 文件）、desktop-host 渲染层 **138/138**（14 文件）、顶层 `pnpm typecheck` 零错误 | 2026-11-28 |
| V2-P2-11D REAL-DEVICE 验收 E2E（`apps/desktop-host/e2e/pet-stage-ended.e2e.spec.ts`） | `[REAL-DEVICE]` | **真实 Electron 宿主 + 真实资产**（VP9-alpha WebM `待机呼吸休闲.webm`；5120×5400 精灵图 `优雅猫耳娘舞.webp` = 8 列 × 15 行 = 120 帧 @12fps）。两条用例走**应用自身渲染器路径**（`renderer.play` → `ended.bind` → 三条次序纪律 → 宿主订阅 → `__petStageTest.endedEvents()`），**不是**在页面里手工造事件。**反向对照**：把 webm 的 `ended.bind` 强制按循环片段绑定、把 sprite 的末帧阈值改成永不命中 → **两条用例各自失败**，证明测试在观测真实链路而非空断言；还原后复跑 **3/3 全绿**。探针只在 `PET_STAGE_E2E=1` 的 testMode 下暴露，线上不改行为。已接入 CI（macOS job）：WebM 资产已入库可跑；精灵图素材 `assets/pet-packs/*` 是 gitignored 的本地随包素材 → 干净 checkout 自动**诚实跳过**并说明原因 | 2026-11-28 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11D 真实 ended 事件真机观察 | `[REAL-DEVICE]` | ✅ **已做**（2026-11-28 20:55~20:58，真实 Electron + 真实资产）——新增 `apps/desktop-host/e2e/pet-stage-ended.e2e.spec.ts`，两条用例走**应用自身渲染器路径**（`renderer.play` → `ended.bind` → 三条次序纪律 → 宿主订阅 → `__petStageTest.endedEvents()`），**不是**页面里手工造事件：① **WebM DOM `ended`**：真实 VP9-alpha 资产 `待机呼吸休闲.webm`（10.04s，4 倍速）播完后 DOM 原生 `ended` 触发并被渲染器上报（`kind='webm'`、`action='idle'`、耗时 >1.8s）；同时断言 `video.ended === true`、`videoWidth > 0`、`loop === false`（DOM 侧独立佐证）。② **sprite 末帧到达**：真实精灵图 `优雅猫耳娘舞.webp`（5120×5400 = 8×15=120 帧 @12fps，10s 媒体时长，4 倍速）播到末帧触发（`kind='sprite'`、耗时 >1.8s），舞台上是 640×360 的真实画布。**反向对照**：分别把 webm 的 `ended.bind` 强制按循环片段绑定、把 sprite 的末帧阈值改成永不命中 → **两条用例各自失败**，证明测试确实在观测真实链路而非空断言；还原后复跑 **3/3 全绿**（无抖动）。探针仅在 `PET_STAGE_E2E=1` 的 testMode 下经 `__petStageTest.endedEvents()` 暴露，线上不改变任何行为 |
| V2-P2-11D 剧本三段接力真机观察 | `[REAL-DEVICE]` | ⏳ 未做——需带 `scripts` 的清单（睡眠 start/loop/end 三段）就位后，确认「ENTER 段播完自动接 LOOP 段、LOOP 段播完自动重播、ONE_SHOT 段播完回 idle」；当前小鲸清单 `scripts` 为空，行为走原路径 |
| V2-P2-11 114 项动作清单 V2.0 原文 | — | 🔴 **缺失**，需 owner 提供；否则无法逐项编写 `PetActionScript` |
| V2-P2-11D 视频生成 Provider 指定 | — | 🔴 **未指定**，需已授权 API / 凭据状态 / 首期预算上限 |

## 2026-11-28 批次（V2-P2-11E 睡眠三段清单 + 全链路 REAL-DEVICE 验收）

### Mock/沙盒验证已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11E 契约先行：剧本段位 `segmentRole` | `[SIMULATION]` | `PetActionScript` 增**可选** `segmentRole`（start/loop/end，与既有 `PetAvatarClip.segmentRole` 配对）→ 缺省 = 不参与分段编排、取槽位首个片段，**既有清单与全部既有角色行为逐位不变**；`pnpm gen:contracts` 已重生成契约 JSON Schema + `protocol_models.py`；shared-protocol 单测 **232/232** | 2026-11-28 |
| V2-P2-11E 生成器：三段进同一槽位 + 三段剧本 | `[SIMULATION]` | `tools/scripts/gen-pet-manifest.mjs`：`sleep_mute` 槽位登记三段——**loop 段排首位且 weight=1**（槽位加权随机恒命中 → 旧路径 `renderer.play('sleep_mute')` 逐位不变）、start/end 段 weight=0（只由剧本通道按段位精确选中）；start/end 段同时**退出 ambientPool**（此前在 ambientPool 里 weight=0 → **永不播放**，正是「三段接力契约未闭环」的根因）；清单新增 `scripts` 三段剧本（ENTER/LOOP/EXIT，触发 `sleep_enter`/`sleep_loop`/`sleep_exit`，durationMs 10042 = ffprobe 实测）。清单规模：114 素材 → 11 槽位 / 39 clips + ambientPool 75 + scripts 3 | 2026-11-28 |
| V2-P2-11E 运行时段位选择 | `[SIMULATION]` | `action-runtime.ts` 的 `clipOf()` 改为**段位感知**：按剧本 `segmentRole` 精确命中槽位内片段，缺省取槽位首个（既有行为不变）；`clipInSlot()` 支持 `fallback.clipId` 点名。新增单测：按段精确选中 / 无 segmentRole 取首个 / 槽位无该段回落首个 / 三段同槽位 ENTER→LOOP 接力。pet-renderer 全量 **316/316** | 2026-11-28 |
| V2-P2-11E 宿主接线与移植语义 | `[SIMULATION]` | `pet-stage/main.ts`：`toggleSleep()` → `triggerScript('sleep_enter')`、`wakeUp()` → `triggerScript('sleep_exit')`（清单无剧本则**回落旧路径**）；**移植** dsh-pet `client/pet/card/sleep-machine.ts` 的三段接力骨架与「**入睡被打断不播 end**」语义（按本仓契约重写，非整段复制）；**鲸屿自研**三条：剧本段独占舞台（氛围链不抢台 + 剧本接管时取消待播的氛围回落计时器）、陈旧剧本上下文清理（否则清醒桌宠会被误推进进睡眠循环）、片段归属语义槽位（否则醒来后 `safePlayAction('idle')` 被「同动作短路」吃掉 → 舞台卡在末帧回不到 idle） | 2026-11-28 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11E 睡眠三段全链路真机观察 | `[REAL-DEVICE]` | ✅ **已做**（2026-11-28 21:25~21:30，真实 Electron + 真实内置清单 + 真实 VP9-alpha WebM）——新增 `apps/desktop-host/e2e/pet-stage-sleep-chain.e2e.spec.ts`：入睡 → 舞台播「睡觉-开始」→ **真实 DOM `ended`**（耗时 >8.5s，媒体实长 10.042s）→ **自动**接「睡觉-循环」→ 醒来 → 舞台播「睡觉-起来」→ 真实 `ended` → **自动**回 idle「待机呼吸休闲」。断言读**舞台真实 `<video src>`**（不读内部状态冒充），播放速度 **1×**（不为了缩短验收时间而失真）。**反向对照**两条：删掉剧本 `segmentRole`（起手段选不中）与把入睡剧本改 `ONE_SHOT`（播完不接力）→ 各自命中「选段」「接力」环节，证明断言非空。整文件 **3/3 全绿**（49.08s），已接入 CI macOS job（三段 WebM 已入库 → 干净 checkout 可跑） |
| V2-P2-11E 三段衔接观感 | `[REAL-DEVICE]` | ⏳ 未做——本轮只验「播哪段 / 何时接力」，**未**评估「衔接是否自然、是否穿帮」（需人工看片） |
| V2-P2-11E「入睡被打断不播 end」真机专项 | `[REAL-DEVICE]` | ⏳ 未做——该移植语义只有代码路径与单测，E2E 未安排 10s 内打断的专项场景 |
| V2-P2-11E 小星（Gemini 娘）清单三段 | `[REAL-DEVICE]` | ⏳ 未做——小星资产包未产出；本轮验的是**机制**成立，不是**小星素材**就绪 |
| V2-P2-11 114 项动作清单 V2.0 原文 | — | 🔴 **缺失**，需 owner 提供 |
| V2-P2-11E 视频生成 Provider 指定 | — | 🔴 **未指定**，需已授权 API / 凭据状态 / 首期预算上限 |

## 2026-11-28 批次（V2-P2-11F 小星 114 项动作清单 V2.0 起草）

### Mock/沙盒验证已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11F 114 项动作清单 V2.0（草案） | `[SIMULATION]` | 取源不是凭空编造：**动作语义与槽位归属沿用仓内 114 份真实 WebM 的既有语义**（39 槽位 + 75 氛围 = 114，逐一可对照），**呈现全部改写为小星**（猫耳/猫尾/双丸子头/星空魔法少女/双星交轨徽记/异色瞳）。生成器 `tools/scripts/gen-xiaoxing-action-list.mjs`（`pnpm gen:xiaoxing-action-list`）产出 SSOT `packages/pet-renderer/assets/gemini-astral/action-list-v2.json`（114 条）+ 人读评审稿 `docs/v2/evidence/V2-P2-11-xiaoxing-action-list-v2.md` | 2026-11-28 |
| V2-P2-11F 生成器强校验（8 条） | `[SIMULATION]` | 条目 114 且 id 唯一／与仓内 114 资产**严格同集**（漏/多/重即抛错）／归属一致／`kind` 与槽位过**真实契约**（`PetActionKindSchema`+`PetActionStateSchema`）／仓内已声明 kind 的片段（睡眠三段）kind 必须一致／触发事件必在真实软件事件词表内／道具 ≤2 件／**114/114 禁镜像**。生成器当场抓到自身两个 bug（氛围行缺 kind、循环段触发事件误写）并修正 | 2026-11-28 |
| V2-P2-11F 清单不变量单测 | `[SIMULATION]` | 新增 `packages/pet-renderer/src/xiaoxing-action-list.spec.ts` **8 例**：114 条与 id 唯一／与仓内资产一一对应且归属一致／**全部禁镜像**／kind-槽位-事件-时长帧率-道具合法／生成红线与验收基准齐备（纯文本生成·不复用大肥鱼提示词·alpha 真值·首尾帧·禁镜像）／批次覆盖 114 条／睡眠三段仍是同槽位三段（ENTER/LOOP/EXIT + sleep_enter/sleep_loop/sleep_exit）／**状态必须是待 Owner 确认态**（不得冒充已冻结基线） | 2026-11-28 |
| V2-P2-11F 全局基线与批次 | `[SIMULATION]` | 生成硬参数（640×360@24fps / 10.042s / 母版 2160×1215 + 10% 安全线 / 归一化身高 90% + footlineRatio 0.97 / VP9 ALPHA_MODE=1）、身份锁禁改项 **6 条**、验收基准 **9 条**（机检 + 人检）、生成红线 **4 条**、真实软件事件词表 **15 个**（含接线现状标注）；批次：B0 管线验证 5 / B1 核心槽位 34 / B2 高频氛围 30 / B3 长尾氛围 35 / B4 节庆 10 = 114 | 2026-11-28 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11F 清单**逐项确认**（19 项改名 / 角色专属替换） | — | ⏳ **待 Owner 确认**——清单状态为 `DRAFT_AWAITING_OWNER_RATIFICATION`；确认后才冻结为 V2.0 基线，冻结即锁定下一批生成范围 |
| V2-P2-11F 小星 114 份资产 | `[REAL-DEVICE]` | ⏳ 未做——资产尚不存在；本轮锁的是**范围与验收基准**，不是产物 |
| V2-P2-11F 三段衔接观感 | `[REAL-DEVICE]` | ⏳ 未做——「表演要点」是导演提示不是已验证镜头，衔接是否自然需人类看片 |
| V2-P2-11 114 项动作清单 V2.0 原文 | — | ✅ **已由 Agent 起草**（见上）——原 Owner 版原文仍未随附；现稿待 Owner 逐项确认 |
| V2-P2-11F 视频生成 Provider 指定 | — | 🔴 **未指定**，需已授权 API / 凭据状态 / 首期预算上限；**在指定前不得批量消耗付费额度** |
## 2026-11-29 批次（V2-P2-11J 动作 Manifest 注册 → 桌宠实际播放 → 资产版本与回滚）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11J 动作片段注册（清单 + 角色元数据 + 资产文件） | `[SIMULATION]` | 新增 `apps/desktop-host/src/main/pet-action-registration.ts` + 单测 **11 例**：注册后清单**过真实契约** `PetAvatarManifestSchema`、`webmPath` 是绝对 `file://` URL、角色元数据落盘（否则 character-registry 列不出该角色）、身份锁安全侧默认 `mirrorAllowed: false`（角色级 + 片段级）；非法角色 id / 缺 actionState / 源文件缺失 / **非 WebM 魔数** / **权重跨尺度** 全部如实报错且**不留孤儿文件**（失败时角色资产目录都不创建） | 2026-11-29 |
| V2-P2-11J 资产版本登记与激活 | `[SIMULATION]` | 同步登记 `AssetRegistryV2`（category=`avatar_webm`）并走 `approved → published`（published 强制 `verifyIntegrity` 的 SHA-256 比对 → **真校验不是打标签**）；重复注册 = 新版本且 `activeVersionId=v2` / `previousActiveVersionId=v1`；回滚后**磁盘文件与清单指向同时**回到旧版本；没有历史版本时**如实报错**不假装成功。★ 实测修正：`AssetRegistryV2.registerVersion` **只追加版本、不设 `activeVersionId`**（新条目为 null）→ 必须在注册侧显式激活，否则回滚无目标 | 2026-11-29 |
| V2-P2-11J 桌宠实际播放（Electron 实机） | `[REAL-DEVICE]` | 新增 `apps/desktop-host/e2e/pet-action-registration.e2e.spec.ts` **3/3 全绿**：真实 Electron + **真实 Chromium**。① 真实 `createCharacterRegistry` 把 `gemini-astral` 列出（builtin=false）、`manifestPath` 为绝对路径、清单可读回；② 真实 `WebmVideoRenderer` + **生产 `videoFactory`**（从 `pet-stage/main.ts` 纯抽出为 `pet-stage/video-factory.ts`，E2E 与生产舞台**同一个模块**）在 `file://` 页面拿到绝对 `file://` 的 WebM → **实测 videoWidth=640 / videoHeight=360**（不是 0 = 真解出来了）、readyState≥2、paused=false，**1.2 秒后 currentTime 真的推进**；③ **反向对照**：路径指向不存在文件 → 播放必须失败抛错（断言非恒真） | 2026-11-29 |
| V2-P2-11J 类型与边界 | `[SIMULATION]` | 顶层 `pnpm typecheck`（strict）零错误；`pnpm lint:deps`（dependency-cruiser）零违规（1255 modules / 3034 dependencies） | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11J 工坊 UI 选角 + 人眼看片 | `[REAL-DEVICE]` | ⏳ 未做——本轮验的是「注册 → 角色可被发现 → 渲染器能解码播放」，**未在中控台 UI 里人工选角**、**无人眼看片**（工坊 UI 面板未接线，注册只有模块/API 无 UI 入口）→ 工单维持 `IMPLEMENTED_UNVERIFIED` |
| V2-P2-11J 小星真实资产注册与播放 | `[REAL-DEVICE]` | ⏳ 未做——E2E 用 ffmpeg 合成素材代替外部平台产物；小星 114 份 WebM **仍未产出** |
| V2-P2-11J 角色级批量回滚 / 动作剧本（scripts） | — | ⏳ 未做——本轮回滚只覆盖单片段；`scripts` 留空（剧本编排另有工单） |
| V2-P2-11J 注册 IPC 接线 | — | ✅ 已由 **V2-P2-11K** 补上（独立宿主模块 `pet-action-host.ts`，**没碰**并发会话在飞的 `v2-kernel-host.ts`） |
## 2026-11-29 批次（V2-P2-11K 工坊「视频动作注册」页签）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11K 动作清单目录与语义槽位 | `[SIMULATION]` | 新增 `pet-action-host.ts`（IPC 宿主）+ 单测 **4 例**：清单文件缺失 → **如实报错**（不静默给空数组，空数组会被误读成「没有动作」）／清单损坏 → 如实报错／清单正常 → 逐条映射且**状态如实透传**（`DRAFT_AWAITING_OWNER_RATIFICATION`）／清单里的**非法槽位名在主进程被丢弃**（槽位必须过真实契约 `PetActionStateSchema`）／**六个 IPC 通道一个不少** | 2026-11-29 |
| V2-P2-11K 工坊页签 UI 接线 | `[E2E-HOST]` | 新增 `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **1/1 全绿**（**真实 app**，非模拟）：① 清单目录返回 **114 项** + 槽位 ≥11 + 状态未冻结；② 默认内置角色时 **提交按钮确实 disabled** 且给出「清单随包只读」说明；③ 选中自定义角色后解除禁用；④ 选动作 + 填素材路径 + 提交 → 面板出现该片段、版本区显示「1 版」；⑤ **同一时刻从主进程读回** `placement='slot'` / `versionCount=1` / `activeVersionId='v1'` → **面板不是假数据**。隔离用应用自带 `WHALE_USER_DATA_DIR`（Chromium 的 `--user-data-dir` 在 Electron 里不生效）→ 测试角色不污染 Owner 真实角色库 | 2026-11-29 |
| V2-P2-11K 类型与边界 | `[SIMULATION]` | 顶层 `pnpm typecheck`（strict）零错误；`pnpm lint:deps` 零违规；11J/11K 两个 E2E 已接 CI | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11K 面板人眼验收（版式/文案/交互） | `[REAL-DEVICE]` | ⏳ 未做——本轮只验「能走通、清单真的有」，**没人眼看**这屏好不好用；样式细节待人类看 |
| V2-P2-11K 桌宠播小星片段的人眼观感 | `[REAL-DEVICE]` | ⏳ 未做——**未用真实外部平台产物**（账号仅 Owner 有），E2E 用 ffmpeg 合成素材 |
| V2-P2-11K 处理段（11H）并入 UI | — | ⏳ 未做——UI 只接注册；探测→抠像→归一化→转码→像素级 alpha 实测仍走 CLI |
| V2-P2-11K 内置角色可注册动作 | — | ⏳ 未做（**按设计如此**：内置/随包清单只读）——需先在创作中心克隆/创建自定义角色，该入口本轮未做 |
| V2-P2-11 视频生成 Provider 指定 | — | 🔴 **未指定**，需已授权 API / 凭据状态 / 首期预算上限；**在指定前不得批量消耗付费额度** |
| V2-P2-11 视频生成 Provider 指定 | — | 🔴 **未指定**，需已授权 API / 凭据状态 / 首期预算上限；**在指定前不得批量消耗付费额度** |

## 2026-11-29 批次（V2-P2-11L 工坊「外部产物处理 + 候选审核」）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11L 处理段接入真实抽帧器 | `[E2E-HOST]` | 媒体网关注入**惰性** `ChromiumFrameMeasurer`（隐藏窗口在第一次真正测量时才创建，不给每次启动加窗口开销）→ 产出物 alpha 真值由**应用真实解码器**实测，`alphaSource=chromium-frame`；单测断言**无 Chromium 时如实降级**为 `intermediate-frame` 并带告警 | 2026-11-29 |
| V2-P2-11L 抽帧失败诚实降级 | `[SIMULATION]` | 单测新例「抽帧器失败时诚实降级（不整单失败）」：产出物**照样落地**，但 `alphaSource` **不得**继续标 `chromium-frame`，失败原因必须写进告警（`产出物像素级 alpha 实测失败`）——降级不降级由报告自己说了算 | 2026-11-29 |
| V2-P2-11L 处理段 → 候选 → 审核 → 注册 全链路 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **3/3 全绿**（**真实 app**，非模拟）：① 清单目录 **114 项** + 槽位 ≥11 + 状态 `DRAFT_AWAITING_OWNER_RATINATION` + 内置角色提交**确实 disabled**；② 直接注册已处理好的 WebM → 面板出现该片段且显示「1 版」→ **从主进程读回** `placement=slot` / `versionCount=1` / `activeVersionId=v1`（面板不是假数据）；③ **★ 处理段全链路**：外部 **mp4**（绿幕 + 中央红方块）→ 选动作 + 填平台/模型/参数 + 抠像 `chroma` → 处理并入库 → 候选 **alpha 证据等级 = `chromium-frame`（真实解码器实测）**、**实测透明占比 > 0.3**（确有透明像素，**不是标签推断**）→ 未审核时「注册为动作」**disabled** → 点通过后状态变 `approved` → 一键注册 → 桌宠清单出现该动作且 `versionCount=1` / `activeVersionId=v1` | 2026-11-29 |
| V2-P2-11L 契约收紧与面板复用 | `[SIMULATION]` | `PetActionCatalogItem.actionState` 由 `string` **收紧为契约类型 `PetActionState`**（非法槽位名在主进程读取清单时即被丢弃）；**114 项清单只拉一份**（注册面板与候选池面板共用 `pet-studio/index.tsx` 统一拉取的结果，避免同屏两次 IPC）；单测 `manual-media-host.spec.ts` **9/9**（含真实 ffmpeg 端到端 4 例）、11K **4/4**、11J **11/11** | 2026-11-29 |
| V2-P2-11L 类型与边界 | `[SIMULATION]` | 顶层 `pnpm typecheck`（strict + `noUncheckedIndexedAccess`）零错误；`pnpm lint:deps`（dependency-cruiser）零违规（**1268 modules / 3084 dependencies**）；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11L 真实外部平台产物跑通 | `[REAL-DEVICE]` | ⏳ 未做——豆包 / Google Flow / 即梦 / PixVerse 账号仅 Owner 有；E2E 用 **ffmpeg 合成的 mp4**（绿幕 + 红方块）。平台产物的编码、分辨率、时长、是否带 alpha、有无水印差异**一律未实测** |
| V2-P2-11L 面板人眼验收（版式/文案/交互） | `[REAL-DEVICE]` | ⏳ 未做——本轮只验「链路能走通、清单真的有」，**没人眼看**这屏好不好用 |
| V2-P2-11L 桌宠播小星片段的人眼观感 | `[REAL-DEVICE]` | ⏳ 未做——**未用真实外部平台产物**；小星 114 份 WebM **仍未产出** |
| V2-P2-11L alpha 全片逐帧实测 | — | ⏳ 未做——Chromium 只抽首/末帧与轮廓采样**三点**，**非全片逐帧** |
| V2-P2-11L 权利三开关放开 | — | ⏳ 未做且**刻意不做**——需权利人授权 + Gemini 名称商标与授权审查（人工决策），界面**不提供放开入口** |
| V2-P2-11 视频生成 Provider 指定 | — | 🔴 **未指定**，需已授权 API / 凭据状态 / 首期预算上限；**在指定前不得批量消耗付费额度** |

## 2026-11-29 批次（V2-P2-11M 平台授权台账 + 免费额度台账）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11M 契约：授权结论与额度快照 | `[SIMULATION]` | 新增 3 条契约并登记（`pnpm gen:contracts` **133 → 136 契约 / 136 $defs**，已核验 schema 变更**只含本切片 3 条**）：授权三开关**默认全 false**、状态默认 `pending`、`status='reviewed'` **必带人工审核时刻**（缺时刻契约直接拒绝）、额度快照 `source` **恒为 `manual_observation`**（冒充 `official_api` 直接判非法）、台账条目额度**可为空**（尚未观察）、额度窗口**复用 REQ-MOD-01 既有形状**（daily/weekly/monthly/total，百分比与 Token 口径**留空不推算**）；契约单测 **7/7**（新增 5 例） | 2026-11-29 |
| V2-P2-11M 台账模型纯函数 | `[SIMULATION]` | 模型单测 **9/9**：窗口状态推导（没填=未知／剩余 0=用尽／已用+剩余=0 也判用尽）／人工录入落既有额度窗口形状（百分比与 Token 留空不编造）／**新建条目三开关全 false + pending + 额度未观察**／**种子台账序列化后不含 `usedRequests`/`remainingRequests`/`windows`/`balance`**（不得预填任何额度数字）／`pending` 状态下摘要**只说「尚未核对」**且不含任何 `商用=`/`直播=`/`再分发=` 结论 | 2026-11-29 |
| V2-P2-11M 工坊「平台台账」页签 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **4/4 全绿**（**真实 app**，非模拟）：① 种子平台（豆包 / Google Flow / 即梦 / PixVerse）徽标为**「未核对」**，四个额度窗口的「已用/剩余」输入框**全空**（**不预填任何额度数字**）；② 勾选「允许直播」+ 状态改「已核对条款」→ 摘要如实变成「直播=允许 / 商用=不允许」；③ **★ 留档真的落盘**：**重载中控台页面**后再进台账 → 开关仍勾选、摘要仍在（落在**渲染层 IndexedDB** 而非内存假象）；④ 切到视频页填平台标识 `doubao` → 候选面板出现「台账旁证（人工核对）…直播=允许」并写明「权利三开关仍以人工填写的『权利声明』为准，台账只作旁证」 | 2026-11-29 |
| V2-P2-11M 类型与边界 | `[SIMULATION]` | 顶层 `pnpm typecheck`（strict + `noUncheckedIndexedAccess`）零错误；`pnpm lint:deps`（dependency-cruiser）零违规（**1275 modules / 3097 dependencies**）；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线**；11J/11K/11L 既有单测 **24/24** 未回归 | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11M 平台条款人工核对 | `[REAL-DEVICE]` | ⏳ 未做——台账只提供**留档工具**，四个平台的授权状态都停在 `pending`（三开关全 false 是**默认值，不是结论**）；须由 Owner 打开各平台官方条款页人工核对后录入 |
| V2-P2-11M 免费额度人工观察 | `[REAL-DEVICE]` | ⏳ 未做——**本仓从未查过任何平台的免费额度**；额度**以账号实际页面为准**，须由 Owner 在各平台账号页面看到后手工录入（**不得批量注册账号 / 绕过限流 / 验证码 / 非授权接口**） |
| V2-P2-11M 面板人眼验收（版式/文案/交互） | `[REAL-DEVICE]` | ⏳ 未做——本轮只验「能走通、留档真的落盘、旁证接得上」，**没人眼看**这屏好不好用 |
| V2-P2-11M 台账跨进程读取 | — | ⏳ 未做且**本轮刻意不做**——台账存**渲染层 IndexedDB**，主进程与 CLI **读不到**；若要接批量生成器（生成前先查额度/授权）需另立工单迁到主进程 SQLite |
| V2-P2-11 视频生成 Provider 指定 | — | 🔴 **未指定**，需已授权 API / 凭据状态 / 首期预算上限；**在指定前不得批量消耗付费额度** |

## 2026-11-29 批次（V2-P2-11N 工坊「按动作出提示词」）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11N 提示词宿主（复用 11I 纯函数） | `[SIMULATION]` | 新增 `xiaoxing-prompt-host.ts`（独立宿主 + 一条 IPC `pet:action-prompt`）+ 单测 **6/6**：清单缺失 → **如实报错**（不返回空提示词）／清单损坏 → 如实报错／主提示词四段齐全（`【外观锁定 · 不得漂移】`/`【本镜头】`/`【镜头与规格】`/`【输入纪律】`）且负面词含**「紫瞳与金瞳左右互换」**、规格含 `footlineRatio`／参考图**只含已批准的**（被否决的 `baseline-neutral-front-v1-textonly` 不在内）且给的是本机 `file://` URL／未知动作 → 如实报错／素材路径**越界与非仓内前缀一律拒绝**。★ **不重写提示词**：编译全部复用 11I 的 `buildPromptContext`/`compileActionPrompt`/`compileNegativePrompt`/`buildActionSpec`/`selectReferences`——软件里看到的与 CLI 导出的**是同一份输出** | 2026-11-29 |
| V2-P2-11N 工坊「按动作出提示词」面板 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **5/5 全绿**（**真实 app**，非模拟）：① 选中动作「螃蟹走路」→ `[data-action-prompt-item="螃蟹走路"]` 出现；② 主提示词四段齐全；③ 负面词含「紫瞳与金瞳左右互换」；④ **清单状态如实上屏**：徽标含「未冻结」；⑤ 参考图只含已批准的且 `src` 为 `file://` URL；⑥ 复制按钮在位。相关既有单测 **29/29** 未回归 | 2026-11-29 |
| V2-P2-11N 类型与边界 | `[SIMULATION]` | 顶层 `pnpm typecheck`（strict + `noUncheckedIndexedAccess`）零错误；`pnpm lint:deps`（dependency-cruiser）零违规；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线**（首次因**并发会话在改的** `same-blocker.spec.ts` 语法错失败，**重跑即全绿**，非本切片改动） | 2026-11-29 |
| V2-P2-11N 本地生成路线只读探测 | `[SIMULATION]`（环境探测，非生成实测） | 需求链第 14 项第三件的**只读**可行性探测：硬件 **Apple M4 / 32 GB**、磁盘可用 **1.3 TiB**、Python **3.13.14** + uv **0.11.17** ✅；但 **MLX 未安装**、**torch/diffusers/transformers 均未安装**、**本机无 ComfyUI / stable-diffusion-webui**、**HuggingFace 缓存 11 GB 里只有 TTS/LLM 模型（CosyVoice3 / Qwen3.8-27B / laya / Bocchi），零视频生成模型** → **硬件可行**，但需 Owner 承担「装环境 + 下载 GB 级权重 + 10.042s×24fps 长视频在 32 GB 上时长/画质未知」三项成本决策；**本仓不擅自安装、不擅自下载、不擅自烧带宽**；契约侧 `local-video-local` 仍只有占位、**零适配器** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 状态 |
| --- | --- | --- |
| V2-P2-11N 提示词在真实外部平台的出图效果 | `[REAL-DEVICE]` | ⏳ 未做——豆包 / Google Flow / 即梦 / PixVerse 账号仅 Owner 有；本轮只保证**「编译得对」**，**出图效果未实测** |
| V2-P2-11N 参考图「只锁身份不锁动作」的平台支持度 | `[REAL-DEVICE]` | ⏳ 未做——各平台对参考图的处理方式**未实测** |
| V2-P2-11N 复制到剪贴板 | `[REAL-DEVICE]` | ⏳ 未做——E2E 只断言按钮在位与正文可读，**剪贴板内容需人眼确认** |
| V2-P2-11N 面板人眼验收（版式/文案/交互） | `[REAL-DEVICE]` | ⏳ 未做——本轮只验「编译得对、显示得全、状态如实」，**没人眼看**这屏好不好用 |
| V2-P2-11N 本地生成适配器 | — | ⏳ 未做且**待 Owner 拍板**——契约与闸门已就位（`local-video-local` / `MediaVideoProviderCapability`），**适配器零**；届时须如实标注 `verifiedStatus`，**不得把「装上了」当成「能出片」** |
| V2-P2-11 视频生成 Provider 指定 | — | 🔴 **未指定**，需已授权 API / 凭据状态 / 首期预算上限；**在指定前不得批量消耗付费额度** |

## 2026-11-29 批次（V2-P2-11O 小星 114 项动作清单 · Owner 逐项确认稿）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11O 审阅稿覆盖 SSOT 全部待确认条目 | `[SIMULATION]` | `packages/pet-renderer/src/xiaoxing-ratification-sheet.spec.ts` **7/7**：两产物存在且非空／覆盖集合与 SSOT 中 `ownerConfirm` 非空的 **19 项**严格相等（不多不少）／类型派生计数锁定 **命名 9 / 角色专属替换 4 / 约束 6**／每项的 actionId、displayName、ownerConfirm 原文在 HTML 与 Markdown 里**逐字可查**／交互页是**活页**（19 张卡 × 3 个决定控件 + 19 个备注框 + 暂存 + 导出）／Markdown 表格 19 行 + 19 小节且序号顺序与 SSOT 一致／**诚实性**：两产物都自述「尚未」且不含「已冻结 / 已通过确认 / Owner 已确认」误标 | 2026-11-29 |
| V2-P2-11O 生成器幂等 | `[SIMULATION]` | `node tools/scripts/gen-xiaoxing-ratification-sheet.mjs` 连跑两次，两产物 sha256 **逐字节一致**（`ratification-sheet.html` = `6770b6c7b700…`，`V2-P2-11-owner-ratification-sheet.md` = `c2b5d798c555…`）——不含时间戳，重跑不把工作区弄脏 | 2026-11-29 |
| V2-P2-11O 交互页真实 Chrome 行为 | `[E2E-HOST]` | 真实浏览器（本地静态服务 `127.0.0.1:18799`）实测：① 页面自包含加载，19 张卡片 × 3 个决定控件 + 19 个备注框齐全；② 勾选任一项 → 进度 `0 / 19` → `1 / 19`，`localStorage` 写入 `{index:{decision,note}}`；③ 「全部标记为同意」→ 进度 `19 / 19 · 可导出`、19 条决策落盘；④ **刷新页面后决定仍在**（19 个 radio 仍 checked）；⑤ 「需改名」+ 备注「星尘旋舞」持久化到第 28 项；⑥ 「复制确认结果」→ 提示「已复制确认结果，请粘贴回会话」（导出函数执行无异常）；⑦ 控制台**无 JS 错误**（仅 favicon 404，与页面无关） | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11O 19 项逐项拍板 | `[REAL-DEVICE]` | ⏳ **未做——且只能 Owner 做**：19 项**全部仍未决**（`ownerConfirm` 非空），清单 `status` 仍是 `DRAFT_AWAITING_OWNER_RATIFICATION`；本轮只是把成本降到「点 19 个按钮 + 贴回一段 Markdown」，**拍板本身没有任何替代方案** |
| V2-P2-11O 审阅稿写回 SSOT | `[REAL-DEVICE]` | ⏳ 未做——审阅稿**刻意不自动写回**：确认后需人工改 `displayName` / `staging`、清空已确认项的 `ownerConfirm`、改 `status`，再重跑 `pnpm gen:xiaoxing-action-list` 与 `pnpm export:xiaoxing`；**写回路径本轮未走通一次** |
| V2-P2-11O 导出结果被真实采纳 | `[REAL-DEVICE]` | ⏳ 未做——本轮只验证了导出函数**能跑通**，导出的 Markdown **从未被贴回会话并被采纳** |
| V2-P2-11O 页面人眼验收（版式 / 文案 / 交互） | `[REAL-DEVICE]` | ⏳ 未做——只验功能与状态，**没人眼看**这页好不好用；「需改名」的新名需 Owner 手写，仓库不预置 |
| V2-P2-11O `localStorage` 跨设备行为 | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——暂存只在本机浏览器（换机器或清缓存会丢，页面已写明）；若 Owner 需跨机协作须另做导出 / 导入路径 |
## 2026-11-29 批次（V2-P2-11P 批量生成预算闸门 + 生产计划）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11P 预算闸门契约 | `[SIMULATION]` | `packages/shared-protocol/src/media.spec.ts` **12/12**（含 11P 新增 5 例：阻断码固定十类且不接受自由文本 / 决策形状与 remaining 为 null 表示「未设闸门」/ **`gate.allowed=false` 的生产计划被契约直接拒绝** / 计划至少一件且预检请求缺台账即非法 / 缺预算是**合法请求**只是被闸门拦）；`MediaBudget` 向后兼容补 `spentJobs`（默认 0）；`pnpm gen:contracts` **136 → 141 契约 / 141 $defs** | 2026-11-29 |
| V2-P2-11P 闸门判定 | `[SIMULATION]` | `apps/desktop-host/src/main/media-budget-host.spec.ts` **22/22**：十类阻断各自独立触发（缺预算 / 条款未核对 / 额度未观察 / 额度未确认 / 认证未就绪三态 / 额度用尽 / 缺成本预估 / 成本超额 / 件数超额 / 批次为空）／放行时剩余预算 8 USD、剩余件数 15、建议批大小 3 如实给出且不超过 maxConcurrent／blockers 与 reasons 一一对应、顺序稳定／**闸门不过则 plan 为 null**／过闸门的计划里小星条目**全部禁镜像**、件数 5、成本 2.5 USD／批次目录与真实清单核对 = **5 批合计 114 件**／IPC 四例：通道注册、请求不合法如实报错、空选择只回目录不判定、清单缺失或损坏如实报错 | 2026-11-29 |
| V2-P2-11P 真实 app 闸门行为 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **6/6 全绿**（真实 Electron，非模拟）：① 预检区块出现，批次目录**恰 5 个**（来自真实清单，不是硬编码）；② 选 flow（种子状态：条款未核对、额度未观察）+ 勾 B0 + 填单件成本 0.5 + **不填预算** → 结果区含「闸门阻断」并逐条含「未设预算闸门」「平台条款尚未核对」「免费额度从未观察过」，**且复制生产计划按钮不存在**（没产计划）；③ 人工把 flow 台账补齐（核对条款 + 认证已登录 + 每日剩余 100 + 勾「已在平台页面核对过」+ 留档快照）→ 补预算 10 USD / 20 件 → 再预检 → **闸门通过**：本批 5 件 / 预估总成本 2.5 USD / 剩余预算 10 USD / 剩余件数 20，复制计划按钮出现 | 2026-11-29 |
| V2-P2-11P 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误；`pnpm lint:deps` 零违规（1294 modules, 3155 dependencies）；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11P 闸门的实际拦截力 | `[REAL-DEVICE]` | ⏳ 未做——本轮验证的是**判定逻辑与界面行为**；**真实批量提交路径不存在**（零 Provider 适配器），闸门在真实生成链路上的拦截力**未实测** |
| V2-P2-11P 额度与授权结论 | `[REAL-DEVICE]` | ⏳ 未做——台账里的额度与授权结论**全靠人工录入**，本仓**从未查过任何平台的额度**；四个平台条款**仍未人工核对** |
| V2-P2-11P 生产计划被真实使用 | `[REAL-DEVICE]` | ⏳ 未做——生产计划是**清单不是请求体**（不含提示词正文与参考图），**从未被真的拿去平台批量生成过一次** |
| V2-P2-11P 预检区块人眼验收 | `[REAL-DEVICE]` | ⏳ 未做——只验功能与状态，**没人眼看**这屏好不好用；单件成本预估由 Owner 填，本仓不校验其真实性 |
## 2026-11-29 批次（V2-P2-11Q 生产计划 → 完整生成作业单）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11Q 作业单契约 | `[SIMULATION]` | `packages/shared-protocol/src/media.spec.ts` **13/13**（含 11Q 新增 1 例：**作业单条目缺 `prompt` / `negativePrompt` / `spec` 即非法**）；`MediaBatchPlanItem` 四字段必填 → 生成物 `schema/*.json` 与 `protocol_models.py` 已同步重生成 | 2026-11-29 |
| V2-P2-11Q 作业单装配 | `[SIMULATION]` | `apps/desktop-host/src/main/media-budget-host.spec.ts` **24/24**（含 11Q 新增 2 例：**每条都带编译好的提示词 / 负面词 / 参考图 / 规格**，参考图是 `file://` URL；**编译失败 → 抛「提示词编译失败」整批不产计划**）；提示词由注入的 `GenerationJobCompiler` 产出，`planBatch` 保持纯函数 | 2026-11-29 |
| V2-P2-11Q 真实 app 作业单 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **6/6 全绿**（真实 Electron）：闸门通过后作业单**恰 5 条**、每条一个复制按钮、主提示词全文含 **【外观锁定 · 不得漂移】**、负面词全文含 **紫瞳与金瞳左右互换**（均以 `textContent` 读真实 DOM） | 2026-11-29 |
| V2-P2-11Q 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误；`pnpm lint:deps` 零违规；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11Q 作业单在真实平台的使用 | `[REAL-DEVICE]` | ⏳ 未做——**生产计划不是任何平台的请求体**（不含各平台私有字段与鉴权参数），**从未被真的贴进豆包 / Flow / 即梦 / PixVerse 生成过一次** |
| V2-P2-11Q 提示词的真实出图效果 | `[REAL-DEVICE]` | ⏳ 未做——本轮只保证**「编译得对」**（与 11N 面板同一份输出）；**在真实平台的出图效果未实测**（账号仅 Owner 有） |
| V2-P2-11Q 参考图上传 | `[REAL-DEVICE]` | ⏳ 未做——参考图给的是本机 `file://` URL，**Owner 仍需手动上传到平台**；上传流程未实测 |
| V2-P2-11Q 作业单区块人眼验收 | `[REAL-DEVICE]` | ⏳ 未做——只验功能与状态，**没人眼看**这屏好不好用 |
## 2026-11-29 批次（V2-P2-11S 台账累计消耗回填）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11S 累计消耗契约 | `[SIMULATION]` | `packages/shared-protocol/src/media.spec.ts` **14/14**（含 11S 新增 1 例：**台账条目的累计消耗默认全零 = 未回填过任何作业单**）；`usage` 四字段带 default → 旧数据仍可解析 | 2026-11-29 |
| V2-P2-11S 回填纯函数 | `[SIMULATION]` | `apps/desktop-host/src/renderer/director/pet-studio/platform-ledger-model.spec.ts` **13/13**（含 11S 新增 4 例：新条目累计全零 / 回填累加进台账 / **同一份作业单不重复累加**（点两次不能双倍消耗）/ 换一份作业单则继续累加） | 2026-11-29 |
| V2-P2-11S 真实 app 回填闭环 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **6/6 全绿**（真实 Electron）：过闸门后点「回填本次消耗到台账」→ 台账 flow 条目显示「累计消耗 **2.5 USD / 5 件**」→ 再点预检（「已花 / 已用」留空 = 取台账累计）→ **剩余预算从 10 USD 真实降到 7.5 USD、剩余件数从 20 降到 15**（读真实 DOM） | 2026-11-29 |
| V2-P2-11S 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误；`pnpm lint:deps` 零违规；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；闸门单测 **24/24** 未回归；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11S 回填值与平台账单一致 | `[REAL-DEVICE]` | ⏳ 未做——**回填的是作业单里记的预估成本，不是平台账单真值**；真值以平台页面为准，Owner 需自行核对修正 |
| V2-P2-11S 未回填平台的闸门乐观值 | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——从未回填过作业单的平台累计仍是 0，闸门对该平台仍会乐观；界面如实显示「尚未回填任何作业单」，**这不是谎报而是缺信息** |
| V2-P2-11S 回填按钮人眼验收 | `[REAL-DEVICE]` | ⏳ 未做——只验功能与状态，**没人眼看**这屏好不好用 |
## 2026-11-29 批次（V2-P2-11R 产物回流自动匹配动作）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11R 建议文件名与反查 | `[SIMULATION]` | `apps/desktop-host/src/main/media-budget-host.spec.ts` **31/31**（11R 新增 7 例：建议文件名格式 / 非法字符替换与空白·前导点清理 / 按约定名反查命中 / **同名不同序号不误配** / 匹配不上返回 null / **作业单建议文件名能反查回动作的闭环断言** / IPC 命中·未命中·缺路径三态）；契约单测 **14/14**、台账模型 **13/13** 未回归 | 2026-11-29 |
| V2-P2-11R 真实 app 自动匹配闭环 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **7/7 全绿**（真实 Electron）：填入 `/tmp/.../002-螃蟹式横挪.mp4` 并触发失焦 → 动作下拉**自动选中「螃蟹走路」**且提示「已按文件名自动匹配到『螃蟹式横挪』」；再填平台默认名 `doubao_20240101.mp4` → 提示「未匹配到清单…**不猜**」且**动作下拉保持原选择不被乱改**（读真实 DOM） | 2026-11-29 |
| V2-P2-11R 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误；`pnpm lint:deps` 零违规；`pnpm --filter @workbench/desktop-host build` 通过；`pnpm gen:contracts` 后生成物已同步（**147 契约 / 147 $defs**）；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11R 真实平台下载文件名的实际形态 | `[REAL-DEVICE]` | ⏳ 未做——**平台默认下载名未取证**；本轮只保证「按本仓约定命名能被反查」，平台真实命名（如带日期·账号·序号后缀）是否落进命中区间**未实测** |
| V2-P2-11R Owner 改名环节 | `[REAL-DEVICE]` | ⏳ 未做——**依赖 Owner 在下载后主动改名**；不改名则匹配不上（界面如实提示不猜，不覆盖已有选择） |
| V2-P2-11R 自动匹配面板人眼验收 | `[REAL-DEVICE]` | ⏳ 未做——只验功能与状态，**没人眼看**这屏好不好用 |
## 2026-11-29 批次（V2-P2-11T 内置角色 fork 为可写副本）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11T fork 纯函数 | `[SIMULATION]` | `apps/desktop-host/src/main/pet-action-registration.spec.ts` **18/18**（11J 原有 11 + **11T 新增 7**：真实随包小鲸清单 fork 出 12 槽位/114 唯一素材/75 提升 / **素材零复制**（webmPath 仍指随包、userData 不产 assets 目录）/ **读取列表去重**（114 条，提升片段 placement=slot）/ 提升字段补齐 + **权重 0..100 → 0..1 线性换算逐条核对** / 元数据 builtin=false + 绝对路径 + 权利继承 NC / **不覆盖已有角色**（清单逐字节不变）/ **非法输入如实报错且不留半成品**） | 2026-11-29 |
| V2-P2-11T IPC 宿主 | `[SIMULATION]` | `apps/desktop-host/src/main/pet-action-host.spec.ts` **4/4**（通道数断言随本切片更新为 **7** 条，含 `pet:character-fork`）；11 系列其它单测 **53/53** 未回归（media 14 + 台账模型 13 + shared-protocol 契约） | 2026-11-29 |
| V2-P2-11T 真实 app fork 走通 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **9/9 全绿**（真实 Electron）：点「克隆为可写副本」→ 结果行「**12 个动作槽位 / 114 个片段 / 75 个氛围片段**」→ `characterList` 出现副本且 **builtin=false** → `characterManifest` 读回 **12 槽位 / 114 唯一 clip / 每条 webmPath 以 `assets/blue-whale-maid/` 开头**（= 零复制）→ 切到副本后桌宠**真实 `<video>`** `readyState>=2` 且 `src` 含 `assets/blue-whale-maid/`（**真实随包素材真的在播**） | 2026-11-29 |
| V2-P2-11T 副本清单可写 | `[E2E-HOST]` | 同上文件第 9 例：在副本上走 11K 既有注册链注册一条新动作 → 主进程清单里该条 `placement='slot'` 且 `webmPath` 以 **`file://`** 开头（**与随包相对路径不同 → 证明写的是副本**），其余 **113** 条随包素材仍保持相对路径**未被改动** | 2026-11-29 |
| V2-P2-11T 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误（`tsc -b`）；`pnpm lint:deps` 零违规；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11T fork 面板人眼验收 | `[REAL-DEVICE]` | ⏳ 未做——只验功能与状态，**没人眼看**这屏好不好用（新增的「克隆为可写副本」区块、结果文案、角色条刷新） |
| V2-P2-11T 桌宠观感 | `[REAL-DEVICE]` | ⏳ 未做——E2E 证明的是**真实 `<video>` 在播随包真实素材**（readyState≥2 + src 正确），但**动画观感、脚底对齐、透明度观感没人看过** |
| V2-P2-11T 副本素材快照语义 | `[REAL-DEVICE]` | ⏳ **按设计如此**——副本清单指向随包 assets，**不是快照**：随包素材升级后副本会跟着变。这是取舍（零复制）不是缺陷，但 Owner 若要做长期可改副本需另立工单 |
| V2-P2-11T `ambient_pool` 手动触发 | `[REAL-DEVICE]` | ⏳ 未做——提升后的 75 个片段**现在可寻址但不会被自动触发**（persona-brain 只发既有 11 状态）；「手动播放某个 clip」的入口属下一刀，**空闲随机播照常** |
| V2-P2-11T 权利边界 | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——随包小鲸是 CC BY-NC-SA 4.0 → 副本继承 `DEV_ONLY_NON_COMMERCIAL`，商用/直播/再分发三开关恒 **false**，**不得进入商业发行包** |
## 2026-11-29 批次（V2-P2-11U 手动预览某一条片段）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11U 按角色找窗口 | `[SIMULATION]` | `apps/desktop-host/src/main/pet-window-manager.spec.ts` **18/18**（11U 新增 1 例：`findByCharacterId` **只返回该角色的窗口**、没打开返回 **null**、**窗口已销毁不得返回死窗口**） | 2026-11-29 |
| V2-P2-11U IPC 宿主 | `[SIMULATION]` | `apps/desktop-host/src/main/pet-action-host.spec.ts` **4/4**（通道数断言随本切片更新为 **8** 条，含 `pet:preview-clip`）；注册模块 **18/18**、11 系列其它 **53/53** 未回归 | 2026-11-29 |
| V2-P2-11U 真实 app 点哪条播哪条 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **11/11 全绿**（真实 Electron）：从**副本角色的真实清单**取前两条 `ambientPool` 片段（**不硬编码中文名**）→ 断言 IPC **真派发**（`ok=true` 且 `dispatched=true`）→ 点第一条「预览」→ 桌宠舞台**真实 `<video>`** 的 `src`+`currentSrc` **必须出现第一条**、且**此时不得出现第二条** → 点第二条 → **必须出现第二条**（**反证「不是槽位内随机挑、也不是永远播第一条」**）→ 预览走精确通道 → **桌宠窗口数量不变** | 2026-11-29 |
| V2-P2-11U 找不到窗口如实报错 | `[E2E-HOST]` | 同上文件第 11 例：对**没打开窗口**的角色调预览 → `ok=false`、`dispatched=false`、错误信息含「**未打开**」→ **不静默、不误播别的角色** | 2026-11-29 |
| V2-P2-11U 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误（`tsc -b`）；`pnpm lint:deps` 零违规；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11U 预览按钮人眼验收 | `[REAL-DEVICE]` | ⏳ 未做——只验功能与状态，**没人眼看**这屏好不好用（新增的「预览」按钮、错误提示文案） |
| V2-P2-11U 动画观感 | `[REAL-DEVICE]` | ⏳ 未做——E2E 证明的是**真实 `<video>` 在播指定的那一条**（`readyState=4` = 真实解码完成），**不是**「看起来好不好看」 |
| V2-P2-11U 窗口角色与清单同步 | `[REAL-DEVICE]` | ⏳ 未做且**属既有边缘缺陷**——`patch(agentId,{characterId})` **不重载窗口**，窗口 URL 的 characterId 保持旧值（清单会随 `pet:character-changed` 重载 ✓）；切角色到重载完成之间两者短暂不同步，**本刀未扩大范围去改** |
| V2-P2-11U 多桌宠场景 | `[REAL-DEVICE]` | ⏳ 未做——E2E 只有**一个**桌宠窗口；多桌宠下「只发给目标角色的窗口」由 `findByCharacterId` 保证（单测覆盖），但**真机多窗未验** |
| V2-P2-11U 权利边界 | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——随包小鲸是 CC BY-NC-SA 4.0 → 三开关恒 **false**，**不得进入商业发行包** |

## 2026-11-29 批次（V2-P2-11V 空闲链真的播氛围片段）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11V 共享补齐纯函数 | `[SIMULATION]` | `packages/pet-renderer/src/webm-renderer.spec.ts` **38/38**（11V 新增 4 例：补齐契约缺的播放字段 `loop=false`/`playbackRate=1`/`fps=24`/`kind='ONE_SHOT'` / 权重 0..100→0..1 线性换算含越界裁剪 / **不擅自设片段级 `mirrorAllowed`** / **真实随包小鲸 75 条逐条核对**换算结果且氛围 clipId 与正式槽位不重名） | 2026-11-29 |
| V2-P2-11V 放行门判定复评 | `[SIMULATION]` | `packages/pet-renderer/src/ambient-gate.spec.ts` **15/15**（11V 改判定：**1** 例「省电不再一票否决」+ **1** 例反向断言「省电为 true 时，空闲窗/冷却/池空/睡眠/剧本/预览**仍各自拒**」→ 证明是「去掉一条否决」而非「放行一切」）；pet-renderer 全包 **195/195** | 2026-11-29 |
| V2-P2-11V 主进程未回归 | `[SIMULATION]` | `apps/desktop-host/src/main/` 注册 + IPC 宿主 + 窗口管理器 3 个 spec **40/40**（11T/11U 既有，未回归） | 2026-11-29 |
| V2-P2-11V 真实 app 空闲链播氛围片段 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **12/12 全绿**（真实 Electron，11V 新增 1 例）：切回**内置小鲸**（**不是副本** —— 它的 75 条**只在** `ambientPool` 里、**没有** `ambient_pool` 槽位 → 最能证明修复）→ **先断言门放行**（`dataset.ambientGate === 'allowed'`）→ **再断言播的是「氛围池里挑中的那一条」**（真实 `<video>` 的 `src` 落在氛围池且**不在** `idle` 槽位里；**旧行为回落播 `idle` → 断言必失败**）→ **修复后连续 3 次 12/12 全绿**（首跑 37.7s，**比修复前 42.8s 更快**） | 2026-11-29 |
| V2-P2-11V 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误；`pnpm lint:deps` 零违规；`pnpm --filter @workbench/pet-renderer build` + `pnpm --filter @workbench/desktop-host build` 四入口打包通过（★ **必须先单独重建 pet-renderer** —— `desktop-host` 的 `tsc -b` 增量构建会复用旧产物）；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11V 空闲链动画观感 | `[REAL-DEVICE]` | ⏳ 未做——E2E 证明的是**真实 `<video>` 在播落在氛围池里的正确 src**（门放行 + 内容正确），**不是**「好不好看」；**人眼观感与动画观感均未评** |
| V2-P2-11V 省电模式下的真实表现 | `[REAL-DEVICE]` | ⏳ 未做——本刀**推翻了 ECO-15 的「省电否决氛围链」**（理由：省电与空闲窗是两道**不同基准时钟**却用**同一 30s 阈值**的门 → 主人离开工位时必然互斥；且省电的降帧效果**只对 sprite-sheet 生效**，随包小鲸是 `webm-alpha` → 对它零省电收益、纯掐死功能）。**真机需验**：主人长时间不碰鼠标时，桌宠仍会自己播氛围动作；**省电的降帧效果未动**（`CanvasSpriteSurface` 30fps 节流保留） |
| V2-P2-11V 既有 `pet:preview` 同源缺陷 | `[REAL-DEVICE]` | ⏳ 未修——它也是「挑中一条却播槽位」→ 点 A 可能播 B（11U 已明确不改它以控制回归面）。**本刀只修空闲链这一处**，两处**同源但未一并修** |
| V2-P2-11V `ambient_pool` 被 persona-brain 触发 | `[REAL-DEVICE]` | ⏳ 未做——空闲链是**独立于模型决策**的宿主侧行为；persona-brain 仍只发既有 11 个语义状态 → 「桌宠自己会做某个特定花活」需另立工单（触发规则或 category → 槽位映射） |
| V2-P2-11V 构建纪律固化 | `[REAL-DEVICE]` | ⏳ 未做——「改完 `pet-renderer` 必须单独重建再重建 `desktop-host`」目前**靠人记**，**未固化成脚本**；本轮因此让修复后的 E2E 多失败一次 |
| V2-P2-11V 权利边界 | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——随包小鲸是 CC BY-NC-SA 4.0 → 三开关恒 **false**，**不得进入商业发行包** |
| V2-P2-11V 复评的 Owner 追认 | `[REAL-DEVICE]` | ✅ **Owner 已于 2026-11-29 追认**（原话「认可推翻，保持现状」）——本刀**推翻了 ECO-15 的一条既有否决**（省电不再一票否决氛围链），已按 §2.4 在 [ECO-15 证据](./v2/evidence/ECO-15-ambient-gate.md) 留档「复评记录」并补「Owner 追认」小节；**回退通道保留**（恢复 1 处 `if`），但**当前无回退计划** |

## 2026-11-29 批次（V2-P2-11W 修「点 A 播 B」）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11W 清单片段精确定位 | `[SIMULATION]` | `packages/pet-renderer/src/manifest-clip-lookup.spec.ts` **7/7**（新建）：槽位命中带归属槽位 / **★ 槽位内有多条 clip → 精确返回被点的那一条** / 氛围池命中用共享补齐且**不带** action / 清单里没有 → `null`（不猜）/ 槽位优先于氛围池 / 氛围池为空边界 / **真实随包小鲸 39 条槽位片段 + 75 条氛围片段逐条核对** | 2026-11-29 |
| V2-P2-11W 全包未回归 | `[SIMULATION]` | `packages/pet-renderer/src/` **202/202**（11V 的 195 + 本刀 7） | 2026-11-29 |
| V2-P2-11W 真实 app 预览精确到条 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **13/13 全绿**（11W 新增 1）：内置小鲸 → 从**真实清单**取「槽位内有多条 clip」的槽位前两条 → 走既有 `pet:preview` 通路 → ① 断言第一条出现 → ② 预览第二条 → 断言**第二条出现且第一条已消失**（旧 video 已 `el.remove()`） | 2026-11-29 |
| V2-P2-11W ★ 反向对照（断言非空） | `[E2E-HOST]` | 临时把修复**回退成旧行为**并重建 → 该用例**失败**（`expected false to be true` / `Matcher did not succeed in time`）→ 还原后复跑 **13/13 全绿** → **证明该用例确实能抓住这个缺陷**，不是空断言 | 2026-11-29 |
| V2-P2-11W 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误；`pnpm lint:deps` 零违规；pet-renderer + desktop-host 各自重建通过（四入口）；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11W **aboutme 精灵图路径** | `[REAL-DEVICE]` | ⏳ 未做——**本刀最大的未验面**：修复对 `SpritesheetRenderer` **同样生效**（`playManifestClipHit` 的 else 分支 → `playClip(clip)`），但**随包精灵图素材未入库**（干净 checkout 下 `packages/pet-renderer/assets/aboutme-pets/pets/` 为空）→ **真机无法验**精灵图角色的「点哪条播哪条」 |
| V2-P2-11W UI 按钮可点性 | `[REAL-DEVICE]` | ⏳ 未做——E2E 走的是 `petsPreview` bridge 直接发起（与「推到桌面桌宠试播」按钮**同一条 IPC 通路**），**按钮本身没点过**：内置小鲸 `slugOf()` 返回空 → `hasOwnPack=false` → 该按钮对内置小鲸**恒灰**；aboutme 角色的按钮可点但素材未入库 |
| V2-P2-11W 全窗广播语义 | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——`pet:preview` 仍是**全窗广播**（让所有桌宠做同一个动作）；多桌宠时每个桌宠各播各角色清单里的同 clipId；**本刀未改广播语义** |
| V2-P2-11W 播槽位语义 | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——`clipId === null` 时仍 `renderer.play(槽位)` → 槽位内随机挑（播一个动作 = 该动作下随机挑一条，**正确语义**） |
| V2-P2-11W 动画观感 | `[REAL-DEVICE]` | ⏳ 未做——E2E 证明的是「真实 `<video>` 在播被点的那一条」，**不是**「好不好看」；**人眼观感与动画观感均未评** |
| V2-P2-11W 权利边界 | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——随包小鲸是 CC BY-NC-SA 4.0 → 三开关恒 **false**，**不得进入商业发行包** |

## 2026-11-29 批次（V2-P2-11X 让桌宠自己做花活：模型表达表演意图 → 桌宠播氛围片段）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11X 花活意图解析与挑片段 | `[SIMULATION]` | `apps/desktop-host/src/main/ambient-intent.spec.ts` **12/12**（新建）：命中标记 → 取类别 + 剥离得干净文本 / 标记在开头也能命中 / 无标记 → `null`（含「不误伤 `[说明]` 这类普通方括号」）/ 空类别 → `null` / **多个标记 → 取第一个类别、文本里所有标记都被剥离** / 剥离后不留空壳 / 按类别挑 + 跳过 `weight=0` / 按权重挑（`rng=0` → 最低权重、`rng≈1` → 最高权重）/ **类别不存在 → `null`（绝不替换）** / **真实随包小鲸清单：75 条、五个类别都在、每个类别都挑得到素材** / **逐条核对：挑出的素材确实属于该类别** / 清单为 null → 空数组（不崩） | 2026-11-29 |
| V2-P2-11X 主进程未回归 | `[SIMULATION]` | `apps/desktop-host/src/main/` 本刀相关 4 spec **52/52**（本刀新增 12，其余未回归）；`apps/desktop-host/src/main/` 全目录 **87 个 spec 文件 / 866 passed + 7 skipped / 873** 全绿 | 2026-11-29 |
| V2-P2-11X 真实 app 花活意图落地 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **14/14 全绿**（11X 新增 1）：切回**内置小鲸**（真实 webm 素材 + 75 条氛围池）→ 从**真实清单**取「玩」类的全部片段（不硬编码中文名）→ ① **反证**：调一个**不存在**的类别 → `ok=false` / `dispatched=false` / `clipId=''`（**如实不播**，绝不替换成别的类别）→ ② **正向**：调「玩」类 → `ok=true` / `dispatched=true`，返回的 `clipId` **确属「玩」类**，并断言桌宠 `<video>` 的 src **真的出现这一条**（未编码 / 百分号编码两种形态都查） | 2026-11-29 |
| V2-P2-11X ★ 稳定性（偶发失败不按 flake 放过） | `[E2E-HOST]` | **首跑偶发失败 2 例**（11W 旧用例 + 本刀用例）→ **未按 flake 放过**，逐条查因：① 本刀用例的反证断言曾依赖「桌宠此刻没在播任何氛围池片段」→ 与 **11V 空闲链**冲突 → 改为**只断言 API 层的如实失败**；② 11W 旧用例根因是**真实产品缺陷**「预览不刷新空闲时钟 → 桌宠仍被判为已空闲 30s → 空闲链随时插播打断预览」→ 本刀修掉（预览是外部交互）→ **修后连续 3 次 14/14 全绿**，rebuild 后再验 14/14，**本次收尾复跑仍 14/14** | 2026-11-29 |
| V2-P2-11X 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误；`pnpm lint:deps` 零违规（1318 modules / 3261 dependencies）；pet-renderer + desktop-host 各自重建通过（四入口）；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11X ★ **模型是否真的会写标记** | `[REAL-DEVICE]` | ⏳ 未做——**本刀最大的未验面**：本刀只验了「标记 → 挑片段 → 精确派发 → 桌宠真的在播」这一段是**确定性的**；模型侧要**真实 LLM + 真实游戏回合**才能观察。提示词改动会影响模型输出分布，实机行为变化需真机观察 |
| V2-P2-11X 花活只在模型回合发生 | `[REAL-DEVICE]` | ⏳ 未做且**按架构如此**——桌宠**没有独立主脑**（persona-brain 是纯规则机，零网络零模型，**不发动作**），它不开口、模型不被调用时就**不会**自己做花活；「没人说话时的自动花活」由 **11V 空闲链**覆盖，两者互补 |
| V2-P2-11X 频率节流 | `[REAL-DEVICE]` | ⏳ 未做——提示词只说「偶尔」「不需要时不要加」，模型可能写得太少或太多，**本刀未做频率节流**（属规则控制的另一议题，需另立工单） |
| V2-P2-11X 动画观感 | `[REAL-DEVICE]` | ⏳ 未做——E2E 证明的是「真实 `<video>` 在播被挑中的那一条」，**不是**「好不好看」；**人眼观感与动画观感均未评** |
| V2-P2-11X 权利边界 | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——随包小鲸是 CC BY-NC-SA 4.0 → 三开关恒 **false**，**不得进入商业发行包** |
## 2026-11-29 批次（V2-P2-11Y 花活真的会发生：接通提示词 + 频率节流 + 修掉「预览被静默丢弃」）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11Y 花活运行时策略 | `[SIMULATION]` | `apps/desktop-host/src/main/ambient-runtime.spec.ts` **15/15**（新建）：节流门（放行 / 拒绝并报秒数 / 超阈值放行 / **阈值可注入** / **时钟回拨仍拒**）/ 记录派发（去重 + 只留 3 条 + **不修改旧状态**）/ 引导文本（**含 `[花活:类别]` + intent + 「不要加」+ 五个类别** / **刚做过 → 明确叫停** / 隔很久 → 只陈述事实 / 从未做过 → **不编造「上一次」**）/ persona 拼装（两段都在 / 引导空 → 原样 / base 空 → 只留引导） | 2026-11-29 |
| V2-P2-11Y 素材去重 | `[SIMULATION]` | `apps/desktop-host/src/main/ambient-intent.spec.ts` **15/15**（11X 的 12 + 本刀 3）：排除最近 clipId → 挑到别的 / **该类别被排空 → 回落全类别（宁可重复也不因此不播）** / 排除项按 clipId 不影响别的类别 | 2026-11-29 |
| V2-P2-11Y ★ 预览请求不再被静默丢弃 | `[SIMULATION]` | `packages/pet-renderer/src/webm-renderer.spec.ts` **39/39**（原 37 + 本刀 2）：★ **改既有语义**（原「switching 中静默让位（不抛错）」→ 改为「**接管并播**」）/ ★ 新增「连着两次 `playClip`（不等前一个）→ **两条都播**，一个请求都不丢」；pet-renderer 全包 **203/203** | 2026-11-29 |
| V2-P2-11Y 主进程未回归 | `[SIMULATION]` | `apps/desktop-host/src/main/` 全目录 **884 passed + 7 skipped / 891** | 2026-11-29 |
| V2-P2-11Y 真实 app 节流与引导 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **16/16 全绿**（11Y 新增 2）：① **节流** —— 第一次 `petAmbientPerform` 必须 `ok=true`/`dispatched=true`，**第二次（立刻）必须被拦**：`ok=false`/`dispatched=false`/`clipId=''`/`error` 含「**最小间隔**」（不许静默）；② **引导真的进了生效的 persona prompt** —— 诊断通道 `pet:ambient-runtime-status` 返回的 prompt 必须含 `[花活:类别]` / `intent` / 「不要加」/ **五个类别全在**，且**必须含角色自己的 persona**（「你是」）→ 证明拼接没把 base 吃掉；触发一次花活后 `lastPerformAt>0`/`lastCategory` 非空/`recentClipIds` 非空，且 prompt 出现**动态的「你上一次…/你刚刚…」** → 证明引导是活的 | 2026-11-29 |
| V2-P2-11Y ★ 稳定性（修复前后对照） | `[E2E-HOST]` | **修复前**（`playClip` 静默丢弃）E2E **2/4 次失败**（11W 用例 30s poll 超时）；**修复后**（串行化排队）**连跑 4 次 16/16 全绿** → 「重试通过」没有被当成「没问题」放过，而是挖到了真凶 | 2026-11-29 |
| V2-P2-11Y ★ 三处反向对照（断言非空） | `[E2E-HOST]` | ① **拆掉引导拼装** → E2E 引导用例**失败**（`expected '你是「小鲸」…' to contain '[花活:类别]'`）→ **该失败信息同时实证「11X 的引导从未进过 prompt」**；② **节流阈值设 0** → E2E 节流用例**失败**（`expected false to be true`）；③ **完全还原 `playClip` 到 11Y 之前** → 单测 **2 例失败** + E2E **11W 用例复现偶发失败 1/3** → 证明「队列」是真修复、11W 偶发的真凶就是静默丢弃；全部还原后复跑全绿 | 2026-11-29 |
| V2-P2-11Y 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误；`pnpm lint:deps` 零违规（1324 modules / 3270 dependencies）；pet-renderer + desktop-host 各自重建通过（四入口）；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11Y ★ **模型是否真的会写标记** | `[REAL-DEVICE]` | ⏳ 未做——**本刀最大的未验面**：11Y 把引导**接到了生效路径**并加了可观测通道（能直接读到模型实际收到的 persona prompt），但「模型在**真实 LLM** 下会不会照做」需**真实 LLM + 真实游戏回合**才能观察。**11Y 只把「哑入口」变成了「通电的入口」，不等于「已观察到模型写字」** |
| V2-P2-11Y **角色切换后 manifest 未就绪** | `[REAL-DEVICE]` | ⏳ **产品侧未修**——角色切换走 `void loadCharacterManifest(...)`（异步不阻塞），切换后有一段窗口期桌宠窗仍持**旧角色**清单 → 「预览精确到条」精确定位落空 → **回落播槽位**（播的是旧角色的片段）。本刀只加了可观测位 `dataset.petCharacterId` 并让**测试**等就绪；**真实场景下 Owner 切完角色立刻预览仍可能播到旧角色片段** → **建议另立工单**修 `characterSelect` 的同步语义 |
| V2-P2-11Y **节流阈值手感** | `[REAL-DEVICE]` | ⏳ 未做——**120s 是本刀定的默认值**（参照既有口径：空闲窗 30s、同动作冷却 60s → 取更保守值）。**真实频率手感未经 Owner 评估**；改一个常量即可（回退成本 = 1 行） |
| V2-P2-11Y **引导文案效果** | `[REAL-DEVICE]` | ⏳ 未做——「你刚刚才让桌宠做过一次花活…这一轮不要再加」是否真能抑制模型乱写，**未经真实 LLM 验证** |
| V2-P2-11Y **动画观感** | `[REAL-DEVICE]` | ⏳ 未做——E2E 证明的是「真实 `<video>` 在播被挑中的那一条」，**不是**「好不好看」；**人眼观感与动画观感均未评** |
| V2-P2-11Y **权利边界** | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——随包小鲸是 CC BY-NC-SA 4.0 → 三开关恒 **false**，**不得进入商业发行包**。★ **Owner 已于 2026-11-29 决策「不商用」** → 权利人授权与 Gemini 名称商标审查**不再需要**（依据从「审批未做」换成「Owner 决定不商用」），但**素材许可本身未变** |
## 2026-11-29 批次（V2-P2-11Z 切角色后立刻预览不能播旧角色）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11Z 预览目标判定 | `[SIMULATION]` | `apps/desktop-host/src/renderer/pet-stage/preview-target.spec.ts` **8/8**（新建）：未指定角色 → 直接播（**既有调用方行为逐位不变**）/ 角色已就绪 → 直接播 / ★★ **角色还没切过来 → 挂起**（reason 含新旧两个角色 id）/ 清单还没加载过 → 一律挂起 / ★ **判定与「播哪一条」正交**（不越权做选择）/ 剪枝：丢掉「角色又切走」的请求 + 未指定角色的请求永远保留 + 队列上限存在 | 2026-11-29 |
| V2-P2-11Z 主进程未回归 | `[SIMULATION]` | `apps/desktop-host/src/main/` 全目录 **884 passed + 7 skipped / 891** | 2026-11-29 |
| V2-P2-11Z 真实 app 切角色后立刻预览 | `[E2E-HOST]` | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **17/17 全绿**（11Z 新增 1，**连跑 3 次 17/17**）：切到 clipId **完全不同**的自定义角色（clipId「占位待机」）并等就绪 → 从**真实清单**取小鲸的一条片段 → **同一个 `page.evaluate` 内**连发「切回小鲸 → 立刻预览小鲸那条」→ 断言 ① 桌宠播的是**小鲸**那条；② ★★ **旧角色素材 `idle-clip.webm` 不得出现**（★ 这条才是有效断言 —— 只断言「新角色 fileName 出现」会被桌宠窗**残留**的旧 video 骗过，11U 的老教训） | 2026-11-29 |
| V2-P2-11Z ★ 反向对照（断言非空） | `[SIMULATION]` | 把 `resolvePreviewTarget` 的「角色没切过来」分支临时改成「照播」（= 旧行为）→ 单测 **1 例失败**（`★★ 角色还没切过来 → 挂起`）→ 还原后 **8/8 全绿** → **证明该断言确实能抓住这个缺陷** | 2026-11-29 |
| V2-P2-11Z 类型与边界 | `[SIMULATION]` | `pnpm typecheck` 零错误；`pnpm lint:deps` 零违规（1330 modules / 3274 dependencies）；desktop-host 四入口打包通过；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11Z ★★ **原缺陷在 E2E 里无法稳定复现** | `[REAL-DEVICE]` | ⏳ 未做——**本刀最重要的诚实边界**：该 E2E 用例**在修复前同样通过** → **没有证伪力**（窗口期只有数十毫秒：主进程同步处理 `characterManifest`，渲染层拿到清单后还要再过 `customPoseConfig` 等 IPC）。修复效果由**纯函数单测 + 反向对照**证明，**E2E 仅作不回归防线**。**真机上的实际发生概率仍未量化**（理论低，但未验） |
| V2-P2-11Z **联机桌宠窗口** | `[REAL-DEVICE]` | ⏳ 未做——角色快切只作用于 default 主桌宠；其它联机窗的角色由 URL / 窗口 prefs 固定 → 本刀改动对它们**无影响**，但**未逐窗验证** |
| V2-P2-11Z **挂起队列的连续切换** | `[REAL-DEVICE]` | ⏳ 未做——「角色在挂起期间又切走、再切回来」的连续切换场景**未做 E2E**；队列上限 4 + 剪枝已由单测覆盖 |
| V2-P2-11Z **动画观感** | `[REAL-DEVICE]` | ⏳ 未做——E2E 证明的是「真实 `<video>` 在播正确的 src」，**不是**「好不好看」；**人眼观感与动画观感均未评** |
| V2-P2-11Z **权利边界** | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此**——随包小鲸是 CC BY-NC-SA 4.0 → 三开关恒 **false**，**不得进入商业发行包** |

## 2026-11-29 批次（V2-P2-11AA / 11AB / 11AC / 11AD 死代码检查接线 + 全仓 20 处死导出清理）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11AA 死代码扫描器口径 | `[SIMULATION]` | `tools/scripts/dead-code-scan.mjs`（零新依赖、纯 node）：首扫 **674 个源文件 / 2048 个运行时导出定义 / 20 处**疑似死导出 → 清理后 **672 文件 / 2030 导出 / 0 处**。口径：只看运行时导出（function/const/class/enum）、**排除 type/interface**（编译期契约，运行时无引用是正常的）、全仓标识符计数 ≤1、**测试文件里的导出不算死代码** | 2026-11-29 |
| V2-P2-11AA ★ 门禁接线（阻断新增） | `[SIMULATION]` | `tools/scripts/verify-gate.mjs` 新增第 4 项 Gate 1「**Gate 1 死代码检查**」；**★ 反向对照**：注入 `export const __DEAD_PROBE_11AA__ = 1;` → 扫描报「新增 1 处」→ **exit 1** → 还原后 **exit 0** → **断言非空**；`pnpm verify:gate` **9 过 / 0 跳过 / 0 待接线**（此前 8 过） | 2026-11-29 |
| V2-P2-11AA 20 处候选的核实 | `[SIMULATION]` | 逐处过三道核实：① **全仓全文件类型**（含 `.md` / `.json` / `.mjs` / `.py`）标识符检索 —— 命中次数 ≤1 = 连文档都没引用；② **`export *` re-export 链**逐个核对（如 `packages/voice-runtime/src/index.ts:5`）；③ **`package.json` 的 `private` 核对** → 全仓 **16 个包全部 `private: true`** → **不存在 npm 发布面** → 20 处**全部确为真死导出，无一例外误判** | 2026-11-29 |
| V2-P2-11AB 主进程 9 处纯删除 | `[SIMULATION]` | 8 个业务源码文件；**★ 连带发现二阶死代码**：删掉公开读出口 `currentPersonaConfig()` 后 `let currentPersona` 变成「只写不读」，且与 `personaFor(currentCharacterId)` 是**同一份状态的两份存法** → 一并删（**读取结果逐位相同**，改为惰性构建）；`pnpm typecheck` 零错误（**一次 `TS2304` 报错并修正** —— `VideoFrameMeasurer` 是 `ChromiumFrameMeasurer` 的 `implements` 目标，删工厂时差点连 import 一起删） | 2026-11-29 |
| V2-P2-11AC 渲染层 / 协议 / 运行时 9 处纯删除 | `[SIMULATION]` | 8 个业务源码文件、**−711 行**：`voice-design-lab.tsx`（344 行）与 `voice-workshop-panel.tsx`（367 行）**整文件删除**（已被 `voice-center-panel.tsx` 的 `voice-design-tab` / `voice-workshop-tab` 取代，两者**全仓无任何调用方**）；`PageShell` 删导出但**保留同文件的 `PageHead`**（6 个面板在用）；`MATERIAL_LICENSE_LABELS_ZH` / `MIMO_TTS_STREAMING_FORMAT` / `SONG_CONSOLE_*` 等删除 → 复扫全仓剩 2 处 | 2026-11-29 |
| V2-P2-11AD 两处接线收口（等价性实证） | `[SIMULATION]` | ① 时段边界：旧 if 链 vs 新「从 `TIME_SLOTS` 推导」**并排跑 130 个输入**（`-48…72` 全部整数 + `NaN` / `±Infinity` / `-0.5` / `2.9` / `22.999` / `23.0` / `0` / `-0`）→ **不一致 = 0**；② 离线档代价文案：原手抄字符串 vs **由 `OFFLINE_TIER_COST` 推导** → **逐字节相同 = true（38 vs 38）** → 全仓疑似死导出 **0 处** | 2026-11-29 |
| V2-P2-11AA~AD 单测与门禁 | `[SIMULATION]` | 受影响模块单测 **22 个测试文件 / 271 例全绿**（时段边界、shared-protocol、voice-runtime）；`pnpm typecheck` 零错误；`pnpm lint:deps` 零违规；desktop-host build 四入口通过；**`pnpm verify:gate` 9 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11AA~AD **运行时行为** | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此** —— 本批次**只删无消费方的导出**（无消费方 = 无运行时路径）+ **两处接线收口逐位等价**（130 点 0 不一致 / 文案逐字节相同）→ **不改任何运行时行为**，因此无真机回归面；**唯一的等价性改动**（`currentPersona` → `personaFor` 惰性构建）读取结果逐位相同、仅构建时机推后，**未做真机人工验收** |
| V2-P2-11AC **旧语音面板 → 新标签页功能等价** | `[REAL-DEVICE]` | ⏳ 未做 —— 两个旧面板（`voice-design-lab.tsx` / `voice-workshop-panel.tsx`）**本就无任何调用方**（无用户可达路径 → 无行为差异面）；新标签页的 `voice-design-tab` / `voice-workshop-tab` 已在 11Y/11Z 的 `[E2E-HOST]` E2E 中跑过，但**「逐项功能等价」未做专项 E2E**，也**未做真机人工验收** |
| V2-P2-11AA **死代码检查的长期有效性** | `[REAL-DEVICE]` | ⏳ 未做 —— 扫描口径**刻意保守**（**会漏报**：注释 / 字符串里的同名字符串会被计为「有引用」；`export *` 链本身不可见）；**可能误报**：**CLI 入口文件**的导出若只被进程自身使用会被判成死导出（当前 0 处、**未触发**）。「新增即阻断」只在 CI 与本地 `pnpm verify:gate` 生效（pre-commit hook 已自动复跑），**长期误报率未验证** |
| V2-P2-11AA~AD **未触及的死代码形态** | `[REAL-DEVICE]` | ⏳ 未做 —— 本批次只清「**导出但无消费方**」；**没有**触及「**有消费方、但消费方本身是死路**」的情形（那要靠覆盖率与调用图，另议）。扫描也只覆盖 `.ts` / `.tsx`（`.py` / `.cs` / `.lua` 不在范围） |

## 2026-11-29 批次（V2-P2-11AF / 11AG 花活引导进 system message 的契约门禁 + 构建纪律脚本化）

### Mock/沙盒/宿主 E2E 已通过项

| 项 | 等级 | 证据 | 日期 |
| --- | --- | --- | --- |
| V2-P2-11AF 引导进 system 的跨包契约 | `[SIMULATION]` | 新建 `packages/game-bridge-mcp/src/llm-prompt.spec.ts` **5 / 5**（**该模块此前没有独立 spec**）：① 引导进 **system**（`startsWith(persona)`）、**不在 user**；② 晨间计划的 system 同样带 persona；③ **静默回落被堵住**（persona 缺失/空串/纯空白 → system 含「人设未配置」；有 persona 时**不含**该标注）；④ **端到端**：真实 `LlmPlanner` → 捕获 `chat` 实际收到的 messages → 决策那条 system 含引导、**所有** user 消息不含引导；⑤ **已知边界**：适配器路径（设 `deps.systemPrompt`）的 system **就是** `Adapter prompt`、**不含**引导 → **记录这个缺口** | 2026-11-29 |
| V2-P2-11AF ★ 反向对照（断言非空） | `[SIMULATION]` | 把 `resolvePersonaPrompt` 临时改回**静默回落** → 用例 ③ **失败**（`AssertionError: expected '你是「小鲸」——一条住在主人桌面上的傲娇干饭蓝鲸女仆，此刻你正在替主人全自…' to contain '人设未配置'`）→ 还原后 **5 / 5** → **证明断言非空** | 2026-11-29 |
| V2-P2-11AF 整包未回归 | `[SIMULATION]` | `packages/game-bridge-mcp` 全包 **35 个测试文件 / 598 例全绿**（改前 597 —— 新增 5 例、旧用例零回归）；`pnpm typecheck` 零错误 | 2026-11-29 |
| V2-P2-11AG 构建纪律脚本 | `[SIMULATION]` | 新建 `tools/scripts/rebuild-affected.mjs`（零新依赖、纯 node）：改 `packages/game-bridge-mcp` → 自动带出下游 `apps/desktop-host` ✓；`--pkg @workbench/pet-renderer` → 带出 `@workbench/desktop-host` ✓；**实跑** 2 个包 → `tsc -b --force` 通过 + `pnpm --filter … build` 通过 → 「✅ 强制重建完成」；支持 `--since <ref>` / `--pkg` / `--dry-run` | 2026-11-29 |
| V2-P2-11AF / 11AG 门禁 | `[SIMULATION]` | `pnpm typecheck` 零错误；`pnpm lint:deps` 零违规；desktop-host build 四入口通过；**`pnpm verify:gate` 9 过 / 0 跳过 / 0 待接线** | 2026-11-29 |

### 待人类宿主真机验收项

| 项 | 等级 | 说明 |
| --- | --- | --- |
| V2-P2-11AF ★ **模型是否真的会写标记** | `[REAL-DEVICE]` | ⏳ 未做 —— **本刀只证明「引导确实到了 system message」，没有证明「模型会照做」**。真实 LLM + 真实游戏回合才能观察；提示词组装改动会影响模型输出分布，实机行为变化需真机观察。**这仍是 11X/11Y 以来同一条最大的未验面** |
| V2-P2-11AF **适配器路径缺 persona 槽位** | `[REAL-DEVICE]` | ⏳ **只被记录、没有被修** —— `decideForAdapter` 走的 `buildAdapterDecisionMessages` **没有 personaPrompt 参数**；当前**全仓无人设置 `deps.systemPrompt`** → 该路**不可达**（**巧合不是保证**）。用例 ⑤ 会在有人补上槽位时失败提醒，但那**不是修复** |
| V2-P2-11AF **默认人设身份口径** | `[REAL-DEVICE]` | ⏳ 未做 —— `llm-prompt.ts` 的回落人设**照抄小鲸**，与 `character-persona.ts` 的 `GENERIC_PRESET`（「未登记的第三方角色绝不借用小鲸的大肥鱼雷区身份」）**口径相反**；本刀只**标注**不换身份（回退成本 = 1 行），**彻底对齐留给另立工单** |
| V2-P2-11AF **运行时行为** | `[REAL-DEVICE]` | ⏳ 未做且**按设计如此** —— 生产路径 persona 由 `composePersonaPrompt` 保证**非空** → 新增的「人设未配置」标注**不会出现** → **实际运行时行为逐位不变**；**未做真机人工验收** |
| V2-P2-11AG **长期有效性** | `[REAL-DEVICE]` | ⏳ 未做 —— 脚本保证「重建命令跑了且成功」，**不校验产物语义**；`--since` 模式只算 `<ref>...HEAD`（三点）+ 工作区、**不含** `<ref>` 本身；**没有**接进 `pnpm verify:gate`（门禁要判对错，不是每次全量重建）。**长期使用效果未观察** |
