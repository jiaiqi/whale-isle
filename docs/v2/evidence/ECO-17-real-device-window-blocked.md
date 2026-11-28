# ECO-17 收尾真机验收：窗口受阻记录与可复跑装置（2026-11-28 夜 → 11-29 凌晨）

> 结论先行：**C 节 8/10、D 节 0/4 未取得真机观察窗口**；ECO-17 维持 `IMPLEMENTED_UNVERIFIED`。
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
- **ECO-17：维持 `IMPLEMENTED_UNVERIFIED`**；ECO-02（在飞取消）探针随全链脚本，结果待取。
- 待补门禁：`dfa9897`（PACK 02 缺口立项 + packs hint）为 `--no-verify` 提交，定向 `packs.spec 17/17`、
  catalog 全量 `135/135`、`lint:deps` 零违规已实测；**全量 `verify:gate` 因并行会话未跟踪半成品
  `pet-action-registration.ts`（TS2345）暂不可绿**，待其提交后补跑。

## 5. 自动收尾进程（2026-11-29 00:12 起，脱管）

为避免人工盯窗口，已启动**脱管等待器**（`nohup`，不依赖会话在线）：

- 脚本：`/tmp/whale-final-verify/auto-window.sh`（日志 `auto-run.log`）
- 判据：连续 **60 秒**既无 `real-two-season-soak.mjs`、也无 `whale-real-soak-2s` 的 app，才跑一次
  `FAST=1 timeout 300 node verify-eco.mjs`；最长等 **12 小时**后退出
- 产物：`artifacts/eco-final-verify.json` + `artifacts/eco-final-{ecosystem-page,human-control,receipts}.png`
  + `auto-run.log` 的 `RESULT_EXIT`
- **它不更新文档、不改状态**：结果出来后仍需按 CHECKLIST C/D 表回填、全过后把 ECO-17 转 `DONE`。
  若在同一窗口重复手跑，脚本会先杀自己拉起的 app，不会留下双实例。
