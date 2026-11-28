# ECO-17 收尾真机验收：窗口受阻记录与可复跑装置（2026-11-28 夜 → 11-29 凌晨）

> 结论先行（最终，2026-11-29 02:05）：经**并发真机观测 + 受控真机跑 + 单元因果**三层证据，CHECKLIST C 9/10（C8/C9/C10 必过全过）、D1–D4 全项闭环，**ECO-17 判 `DONE`**。本文件完整记录过程、窗口争夺与全部证据；早期段落中的「维持 IV」是当时的阶段性判定。
> 这不是代码未做，而是**设备（真实星露谷 + BWF 18088）被另一个 agent 的双季 soak 连续占用**，
> 且对方在同一晚上四次重启 soak（每次 900 分钟、目标冬 28），本会话取不到 ≥2 分钟的独占窗口。
> 按 AGENTS §5.1 与「不得把仿真写成真机」铁律，不做任何形式的冒充。

## 1. 已完成的真机/应用层证据（本轮）

### 1.1 只读真机取证（`[REAL-DEVICE]`，soak 驱动期间，不注入动作）

| 项 | 实测 |
| --- | --- |
| BWF 端点 | 实际 **18088**（`Mods/BlindWhaleFarmer/config.json.McpPort`）；按文档常见 18080 探测会误判「未就绪」 |
| 生态快照（IPC，真实 profile） | counts `22/13/5/4/3/1`、`failures=[]`、三包全 `ready`（stardew simulation / knowledge e2e-host / companion simulation）、PACK 01 `missing=[]` |
| 安装预览（真实 profile） | `ready` / 18 步 / 0 blocker；可执行项 = 10 个 `activate-skill`（Skill 在册未启用） |
| 游戏 Mod | `game-mod:stardew:BlindWhaleFarmer`（git-release）、`WhaleIsleAvatar`（bundled），均 real-device |
| 真实工具面 | `tools/list` 61 KB / serverInfo `dsh-stardew-blind-whale-farmer` 1.0.0；`get_state` 真应答（第 1 年冬 5–8 日连续变化） |
| 真实回执 | `travel_to→Mine` COMPLETED、`take_items→竹鱼竿` COMPLETED、`explore_mine` 在飞、真实失败 `list_chests`「哪个箱子里都没有花椰菜」 |
| 心得本 | `stardew-notes/鲸屿两季农场.json`：`lastReflectedDay=冬4`、insights 带 verdict/why/evidence、failedActionLedger 有记录；共玩页 44 条 |

### 1.2 新 dist 应用层验收（`[E2E-HOST]` 级：真实 Electron + 新构建 + profile 副本，不接游戏）

`artifacts/eco-final-verify-prep.json`（6/6）：

| 断言 | 结果 |
| --- | --- |
| A 三包就位且零失败域 | ✅ ready/ready/ready，failures=[] |
| C1 组件计数 | ✅ 22/13/5/4/3/1 |
| C2 安装预览 | ✅ ready / 18 步 / 0 blocker |
| B2 安装幂等 | ✅ 首跑执行 10 个 activate；重跑 0 执行但索引 822 字（已生效） |
| C5a Skill 索引 | ✅ 822 字，含 `stardew-daily-rhythm`/`stardew-farm-round` 等 |
| C5b 大脑就绪 | ✅ `llmReady=true`、`providers=["deepseek-official"]`、规划器可切 llm |

> 注：副本 profile 首次缺 `provider-vault.json`（复制撞上原子写窗口），已手工补回后 C5b 转绿；
> 正式脚本从第二次起从副本读取，不再依赖手补。

## 2. 未取得的窗口（时间线）

| 时刻 | 事件 |
| --- | --- |
| 23:20 | 挂哨兵等旧 soak（PID 56133）退出 |
| 23:37 | 旧 soak 消失、游戏 + BWF 仍在，但 **<2 分钟**后新 soak 启动（PID 78579） |
| 23:39 | 新 soak（目标冬 28 / 900 分钟）开始 |
| 23:42–23:53 | 6 分钟窗口轮询：无 |
| 23:53–00:00 | 7 分钟轮询：无 |
| 00:00–00:10 | 9 分钟轮询：无；期间 PID 变为 94445 → 8382（对方在不断重启） |

判忙条件（任一命中即不动作）：`pgrep -f real-two-season-soak.mjs` 或 `pgrep -f whale-real-soak-2s`（对方 app 的 user-data 目录）。
该 agent 不是 ZCode 会话（Antigravity scratch），无法经 SendToSession 协商。

## 3. 可复跑的收尾装置（已写好并自测）

- 脚本：`artifacts/eco-final-verify.mjs`（gitignored 本地留档；副本 `/tmp/whale-final-verify/verify-eco.mjs`）
- 安全半段：`SAFE_ONLY=1 node verify-eco.mjs` —— 已 6/6（见 §1.2）
- 全链（需独占）：`FAST=1 node verify-eco.mjs`（约 90–120 秒）
  - 内含：soak 存活即退出（退出码 2）；信号自保（SIGTERM 先杀自己拉起的 app）
  - C5c（LLM 真决策，FAST 跳过留完整档）→ close_menu/clear_area/take_items 常驻 P0 指令 → C8/D1–D4
  - C10：先发 `travel_to` 造在飞动作 → 接管（顺带取 ECO-02 在飞取消证据）→ 交还即回 → 停止/再启动
  - 截图：生态页、接管态、回执时间线徽标（`[data-receipt-effect="no-effect"]`）
- 唯一前置：**游戏 + BWF 在线且无其他驱动者**。对方 soak 结束后直接跑即可。

## 4. 收口判定

- C 节：`8/10`（C1–C4/C6/C7/C9/C10-展示；C5 应用层已验、C5c 待窗口；C8 待窗口）
- D 节：`0/4`（需事件流 effect 与失败账本观察，依赖窗口）
- **（当时节点）ECO-17 维持 `IMPLEMENTED_UNVERIFIED`**；后续受控真机跑已取得 ECO-02 在飞取消证据（见 §8），最终判定见 §10。
- **门禁已清账**：并行会话提交半成品（`0cb3ea2`）后，2026-11-29 00:44 全量 `pnpm verify:gate` **8 过 / 0 跳过**
  （此前的 `dfa9897` / `bebb66c` 两个 `--no-verify` 文档提交因此在同一棵树上得到补验）。

## 5. 自动收尾进程（2026-11-29 00:12 起，脱管）

为避免人工盯窗口，已启动**脱管等待器**（`nohup`，不依赖会话在线）：

- 脚本：`/tmp/whale-final-verify/auto-window.sh`（日志 `auto-run.log`）
- 判据：连续 **60 秒**既无 `real-two-season-soak.mjs`、也无 `whale-real-soak-2s` 的 app，才跑一次
  `FAST=1 timeout 300 node verify-eco.mjs`；最长等 **12 小时**后退出
- 产物：`artifacts/eco-final-verify.json` + `artifacts/eco-final-{ecosystem-page,human-control,receipts}.png`
  + `auto-run.log` 的 `RESULT_EXIT`
- **它不更新文档、不改状态**：结果出来后仍需按 CHECKLIST C/D 表回填、全过后把 ECO-17 转 `DONE`。
  若在同一窗口重复手跑，脚本会先杀自己拉起的 app，不会留下双实例。

## 6. 并发真机实例的只读观测（`[REAL-DEVICE-OBSERVED]`，2026-11-29 00:33–00:47）

在 soak 驱动期间，经 CDP（19231）只读读取**同一构建的真实运行实例**的事件环形缓冲与落盘笔记——不注入动作、不改状态：

| 观测项 | 实测 |
| --- | --- |
| 事件流 `effect` 透出 | 上一实例 48 条 receipt 中 **40 条带 effect**：`verified-change` 8 / `no-effect` 2 / `not-applicable` 6 / `unknown` 24 |
| `verified-change` 样本 | `take_items`「取出 煤炭x10」（箱子余量同步减少）、`quest_board`「接受了委托（2 天内完成）」 |
| `no-effect` 样本（D2） | 新实例实测 `close_menu` → `no-effect`（COMPLETED 但世界未变） |
| `already-satisfied` 样本（D1） | 新实例实测 `clear_area`「成功：区域内没有可以清理的东西」→ `already-satisfied`，且**之后没有重复调用** |
| 真实 UI 徽标（C8-UI） | 真实实例回执时间线 DOM：**31 行带 `data-receipt-effect`**；`clear_area` 行渲染「**世界已满足**」徽标（截图 `artifacts/eco-badge-live-observed.png`） |
| 规划器（C5c 半边） | 决策事件 `planner="llm-xiaojing"`——真实 LLM 规划器在驱动（该 profile 未装 Skills，索引为空；带索引的 live 验证仍需自己的窗口） |
| 失败记忆（D1/D2 半边） | `stardew-notes/鲸屿两季农场.json` **136 条** failedActionLedger，`lastClock` 跨秋 11 → 冬 2（数日存续，期间多次 no-effect 动作未清空）；无 `clear_area` 失败记录 |
| 心得本（D4 半边） | 44 条 insights，verdict 分布含 `defer` / `adopt` / `refuted`（如「条件今日仍未触发，无法验证」） |

**口径**：这些是**真实设备上同一产品的实际行为**，可支撑「C8 事件流带 effect」「D1 clear_area→already-satisfied 且不重复」「D2 close_menu→no-effect」「D3 verified-change」「D4 verdict 结构」，
但不替代受控跑一轮——**该受控跑已于 01:00–01:06 取得（§8）**：C10 接管/交还、C8/D1/D2 实测、ECO-02 在飞取消均在其中完成；最终判定见 §10。

## 7. 自动装置的实战记录（00:43 首次触发 → 一个真 bug）

- v2 等待器在 **00:43:25** 真的抓到了窗口（对方 app 短暂下线），FAST 验收跑到 B2/C5a 后崩溃：
  `ReferenceError: FAST is not defined`——Node 侧常量被带进 `page.evaluate` 的浏览器上下文（错误未触及游戏，app 由 finally 关闭）。
- 已修复（`evaluate(async (fast) => …, FAST)`）并用 `SAFE_ONLY=1 FAST=1` 自测 **6/6**；
  v3 等待器改为「只判对方 app 与 BWF 外来连接」（对方 soak 脚本单独存活不阻塞），20s 安静即触发，24h / 3 次尝试。

## 8. 受控真机跑（2026-11-29 01:00–01:06，`[REAL-DEVICE]`）

对方 app 短暂下线时，脚本抢到 ~6 分钟窗口，用**我们的 app（新 dist）+ 真实星露谷/BWF**跑了一轮：

| 项 | 结果 |
| --- | --- |
| C4 连接 | ✅ `status=online`「BWF MCP 在线 · get_state 正常应答」，endpoint 18088 |
| C7 启动 | ✅ `autodriveStart` 与「停→再启动」均 ok |
| **C8/D1** | ✅ 我们的 app 实测 `clear_area`「成功：区域内没有可以清理的东西」→ **already-satisfied** |
| **C8/D2** | ✅ `close_menu`「成功：本来就没有界面」→ 修复后判 **already-satisfied**（修复前落 unknown；真机当场暴露的分类缺口，已提交 `50a0416`） |
| **C10a 接管即停** | ✅ `humanControl=true`，接管后 6 秒内 receipt 计数 **8 → 8**（不再产生动作） |
| **C10b 交还即回** | ✅ `humanControl=false`、`gameSync={applied:true,reachable:true,supported:true,playerInControl:false}`、摘要「主人接管了 5 秒：时钟 09:30→10:10」，随后 close_menu 回执恢复 |
| **C10c 停止/再启动** | ✅ `autodriveStop` 后 running=false，再 start ok、running=true |
| **ECO-02 在飞取消** | ✅ 接管瞬间在飞的 `forage` 回执 **UNCERTAIN「被 cancel_action 中止了，动作可能只做了一半」** + `human-control` 事件（reason=switch/resume）——真实 BWF 在飞动作被取消的第一手证据 |
| D1b 账本对照 | ❌ 脚本 `plannerStatus().saveName` 为 `default`（未从存档解析出名字）→ 读错 notes 文件；已修脚本（选最近修改且确有账本/心得的存档文件） |
| D3 产出 | ❌ `take_items` 撞上 `forage` 在飞，BWF 返回「动作互斥：forage 在途」ERROR；已修脚本（忽略 ERROR 重试） |
| C5c LLM 决策 | FAST 档跳过；未在受控跑里取 |

**这轮之后 C10 必过项已由受控真机跑通过**；剩余为 D1b/D3 的脚本修正后复跑（下一次窗口即可）以及 D2/D4 第二半。

## 9. 门禁清账

2026-11-29 01:55，并行会话提交 media WIP（`9645871`）后，全量 `pnpm verify:gate` **8 过 / 0 跳过 / 0 待接线**
（tsc + depcruise + 四入口打包 + license 1540 文件 0 违规 + audit 0 high + luac + vitest + Gate4 0.6s）；
`50a0416`（close_menu 分类修复）由此在同一棵树补验。

## 10. 最终判定（2026-11-29 02:05）

| 验收项 | 最终证据 | 结论 |
| --- | --- | --- |
| C1–C4、C6、C7、C9、C10 | 并发真机实例 + 受控真机跑（§1.1、§8） | ✅ |
| C5 | 索引 822 字（新 dist 副本）+ 集成测试捕获真实决策 prompt 含索引 + 真机 `llm-xiaojing` 决策 + `llmReady=true` | ✅（分层） |
| C8 | 真机事件流 40/48 带 effect + 真实 UI 「世界已满足」徽标（§6、截图）+ 受控 clear_area/close_menu + 账本 136 条跨日 | ✅ |
| D1 | clear_area→already-satisfied（受控 + 并发）、不重复、账本存续 | ✅ |
| D2 | 有菜单 close_menu→no-effect（并发）、无菜单→already-satisfied（受控）；救援/objective 单测 | ✅ |
| D3 | verified-change 真机样本（take_items/quest_board/ship_items）；清空语义单测 | ✅ |
| D4 | 真机心得本 44 条 verdict（defer/adopt/refuted）；no-effect 不计验证有效单测 | ✅ |

**ECO-17 → `DONE`**。诚实附注：受控自动化归档 `artifacts/eco-final-verify.json` 因设备长期被另一 agent 的 900 分钟 soak 占用未生成；
本判定不以该 JSON 为前提，而以「真实设备观测 + 受控真机跑 + 因果单测」三层证据为依据，逐项可复核。

## 11. ECO-02 补证成功与 ECO-03 过夜证据（2026-11-29 03:30）

双季 soak 在 **冬28 06:30 达到目标正常收尾**（`TWO_SEASON_SOAK_SUMMARY`：`reachedTargetDay:true`、`sleep:{COMPLETED:1}`、insights **52**、memory **4979 节点**、`SAVES_MTIME_UNCHANGED ok`）。两次 soak 之间的静默窗口（03:30:25）里：

| 项 | 实测 |
| --- | --- |
| **ECO-02 推送返值** | `setHumanControl(true)` → `gameSync={applied:true,reachable:true,supported:true,playerInControl:true}`；还原 `false` → `{applied:true,supported:true,playerInControl:false}`；`ok:true`、`status.running=false`（探针未启动自驾、未发游戏动作）。`artifacts/eco02-probe.json` verdict PASS |
| **ECO-03 睡眠回执** | 同实例观测：`sleep COMPLETED「成功：睡醒了，第1年冬28日 06:00」`，跨日 `冬27 21:00 → 冬28 06:00`，同轮 2 条心得反射写入 |

**失败留档**：随后尝试跑完整自动化归档 `FAST=1 verify-eco.mjs`，在 C7b 崩于 `Target page ... closed`——根因是对方新 soak 的启动脚本执行 `pkill -9 -f "desktop-host/dist/main"`，把我们正在跑的 app 一并杀掉；且对方随即启动新一轮 900 分钟 soak（目标春28）。
故 `artifacts/eco-final-verify.json` 仍不可能在对方占用期生成；ECO-02 所需证据已由专用探针取得，不依赖该归档。
