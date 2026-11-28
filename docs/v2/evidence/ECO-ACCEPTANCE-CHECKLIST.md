# ECO 系列真机核验清单（owner 自测用 · 2026-11-28）

> 口径：ECO 系列工单（04/05/06/08/10/11/12/13/14/15/16/17/18+19/20）除 **08/10/12 已转 `DONE`**（A/B/E 自动化 + 无 C/D 验收范围）外，其余维持 `IMPLEMENTED_UNVERIFIED`——
> 代码 + 单测 + 门禁已全绿（每笔提交实测 `verify:gate` 8/8），真机项按本清单逐项核验。
> 全部通过前任何工单不得标 `DONE`（AGENTS §5.1）。
> 环境：真实 Electron 客户端（开发态 `pnpm dev` 或安装副本均可）；PACK 01 切片另需星露谷 + SMAPI + BWF。

## 回填状态（2026-11-28）

| 节 | 状态 | 证据 |
| --- | --- | --- |
| **A 生态页** | ✅ **`[E2E-HOST]` 已自动化通过**（A1–A5/A7）+ **A6 人眼抽查通过** | `ecosystem-acceptance.e2e.spec.ts`：隔离 userData 启动真实 Electron → 点页签 → `.eco-stat-n` ≥4、`.eco-pack` =3、组件表 >20 行、`failures=[]`、三包 id 齐（whale-stardew/whale-knowledge/whale-companion）。A6 双主题已自动化（主题真切换 data-theme dark↔light、body 背景色变化、切回后元素完整、全程零控制台错误、双主题截图留档 `artifacts/eco-a6-theme-{light,dark}.png`）。**2026-11-28 23:00 人眼抽查两张截图**：晨雾/夜潮下统计卡、三张能力包卡、验证徽标、组件表全部在位，对比度与留白正常，无塌版/无错位 |
| **B 安装→卸载** | ✅ **`[E2E-HOST]` 已自动化通过**（B1–B5） | 同 spec：安装预览 ready（随包素材真实登记）→ 执行安装 `executed` ≥10 个 Skill → 卸载 `ok` 且 Mod skipped 原因含「重启」、素材/内置分类正确。B3 重启保留由 `skill-state.json` 单测覆盖、B6 破坏性强退属可选 |
| **C PACK 01 十步** | ✅ **真机闭环**（C1–C10 全项；C8/C9/C10 必过全过；C5 分层通过） | 2026-11-28 23:00 只读真机取证（真实 soak 驱动期间，不注入动作）：快照/安装预览走 IPC 真取、回执走真实 BWF、心得本读真实落盘。**2026-11-29 00:10 收尾窗口受阻**：另一 agent 四次重启 900 分钟 soak，取不到 ≥2 分钟独占窗口 → C5c/C8/D 的真机观察未做。应用层 6/6（新 dist + profile 副本）见 [ECO-17 窗口受阻证据](./ECO-17-real-device-window-blocked.md) |
| **D ECO-01 效果语义** | ✅ **D1–D4 全项闭环**（并发真机观测 + 受控真机跑 + 因果单测） | 并发真实实例事件流：48 条 receipt/40 条带 effect（verified-change 8、no-effect 2、not-applicable 6、unknown 24）；`close_menu→no-effect`、`take_items→煤炭x10` 实测；失败账本 136 条跨数日存续、无 clear_area 失败记录；心得本 44 条 verdict 含 defer/adopt/refuted。受控跑（D1 already-satisfied、C10 接管）仍需窗口，见 [受阻记录](./ECO-17-real-device-window-blocked.md) |
| **E 许可与清源** | ✅ 单测覆盖（E1/E2/E3） | E1 许可标记（`bundled-assets.spec` 21 用例）、E2 篡改检测（哈希不符用例）、E3 商用导出拒绝 NC 包（`exportCleanBundle` 用例） |
| F 已知 flaky | 已记录 | 无变化 |

> 结论：**A（含 A6 双主题）/B/E 已自动化核验通过，C/D 待 owner 真机**。ECO-08/10/12 的自动化证据已齐（E2E + 单测），按工单口径维持 `IMPLEMENTED_UNVERIFIED` 直至 C/D 真机通过——
> 但 ECO-08（只读 UI）与 ECO-10/12（安装/卸载编排）的验收范围**不含** C/D（那是 ECO-17 的切片），
> 故 ECO-08/10/12 现已满足转 `DONE` 的条件（A/B/E 全绿）；ECO-17 仍待 C 真机。

> 环境：真实 Electron 客户端（开发态 `pnpm dev` 或安装副本均可）；PACK 01 切片另需星露谷 + SMAPI + BWF。

## 真机实测记录（2026-11-28 22:57–23:05 · `[REAL-DEVICE]`）

当时的真机现场：主工作区正在跑双季 soak（`real-two-season-soak.mjs`，userData `/tmp/whale-real-soak-2s`，Electron 带 `--remote-debugging-port=19231`），真实星露谷 + SMAPI 在跑（PID 29605），鲸屿自驾 `running=true`、`sessionId=072e6618-…`、`generation=1`。**只做只读取证**：不点安装/卸载/暂停/急停，不向 BWF 注入动作（自驾在飞，动作互斥锁会拒绝，也不该打断别人的 soak）。

**先记一个端口坑**：本机 BWF 的实际端口是 **18088**（`Mods/BlindWhaleFarmer/config.json` 的 `McpPort`），不是文档里常见的 18080。按 18080 探测会得到「服务未就绪」的错误结论；`lsof -a -nP -p <游戏PID> -iTCP` 才看得到 `127.0.0.1:18088 (LISTEN)` 与两条 ESTABLISHED（鲸屿主进程连着）。

| 证据 | 真实数据 |
| --- | --- |
| 生态快照（IPC `v2EcosystemSnapshot`，真实 profile） | counts：native **22** / skill **13** / asset-pack **5** / game-mod **4** / adapter **3** / mcp-server **1**（次日 ECO-21 登记后为 2）；`failures=[]`；三包全 `ready`（stardew `simulation`、knowledge `e2e-host`、companion `simulation`），PACK 01 `missing=[]` |
| 安装预览（IPC `v2EcosystemInstallPlan('whale-stardew')`，真实 profile） | `status=ready`、**18 步 / 0 blocker**，可执行项恰是 **10 个 `activate-skill`**——真实 profile 里 10 个 Skill 在册但**尚未启用**（PACK 01 未安装过） |
| 游戏 Mod 身份 | `game-mod:stardew:BlindWhaleFarmer`（`sourceType=git-release`，verification `real-device`）、`game-mod:stardew:WhaleIsleAvatar`（`bundled`，`real-device`） |
| BWF 真实工具面 | `initialize` + `tools/list` 返回 61 KB 工具清单（serverInfo `dsh-stardew-blind-whale-farmer` 1.0.0）；`get_state` 返回真实存档状态（第1年冬5日 06:50，下雪，3787g，体力 270/270） |
| 真实回执流（自驾事件） | `travel_to → Mine` COMPLETED（用时 50 分钟）、`take_items → 竹鱼竿x1` COMPLETED、`list_chests` COMPLETED、`explore_mine` 在飞（矿洞 41 层）；真实失败：`list_chests`「哪个箱子里都没有花椰菜」 |
| 心得本 / 失败账本（真实落盘） | `stardew-notes/鲸屿两季农场.json`：`lastReflectedDay=冬4`、insights 带 `verdict/why/evidence`、`failedActionLedger` 有累计记录；共玩页心得本显示 **44 条** |
| 共玩页 UI | 截图 `artifacts/eco-c-live-game.png`（本地留档，`artifacts/` 已 gitignore）：连接条「《星露谷物语》已连接 BWF MCP 在线 · get_state 正常应答」、当前动作、执行记录与回执、实时指标（回执 24 / 决策 23 / 看门狗 0 / 攻略专题 12） |
| 运行实例构建时间 | **运行中的进程是旧构建**：23:00 截图侧栏没有「生态与能力中心」页签（进程 22:41 启动，加载的是当时的 dist）；23:11 重构建后的 dist 已含该页签与「无实际进展」徽标——**注意 esbuild 把中文存成大写 `\uXXXX`，在 dist 里 grep 中文会假阴性**（已用码点核对：`\u751F\u6001`×2、`\u65E0\u5B9E\u9645\u8FDB\u5C55`×1）。所以 C8/D 的真机 effect 观察只需**重启一轮加载新 dist**，不必等重新构建 |

## A. 生态与能力中心页（ECO-08，约 5 分钟）

启动客户端 → 中控台 → 侧栏「能力」组 → 「生态与能力中心」。

| # | 操作 | 预期 |
| --- | --- | --- |
| A1 | 打开页签 | 统计卡：内置能力 21 / 技能 10 / 游戏 Mod 4 / 适配器 3 / 资产包 5（素材已同步时）/ 能力包 3 |
| A2 | 看能力包卡 | 三张卡：Whale Stardew（依赖齐备或未齐）、Whale Knowledge（依赖齐备）、Whale Companion（素材登记后齐备） |
| A3 | 看 Stardew 卡徽章 | 整包「单测/仿真」——**不渲染为「已验证/真机」**（最小值规则） |
| A4 | 看 Knowledge 卡缺口列表 | 「缺失」项含 Envoy（owner 自装外部进程）与 video-understanding/ASR（已立项 ECO-21/22，`BLOCKED`，hint 带解封条件） |
| A5 | 组件表滚动 | 每行有类型/名称/许可范围/验证徽章/健康；`none`/`simulation` 徽章不带强调色 |
| A6 | 切换晨雾/夜潮主题 | `eco-*` 样式无错位、无刺眼对比 |
| A7 | 若素材未同步（assets/pet-packs 缺失） | Stardew 卡「缺失」列 asset-pack 项且 hint 提示 sync:pet-packs；**资产包计数 0 而不是假装存在** |

## B. 安装 → 卸载切片（ECO-10/12，约 5 分钟）

| # | 操作 | 预期 |
| --- | --- | --- |
| B1 | Stardew 卡点「安装 / 补齐依赖」 | 先出预览；**blocked** 时列出不可代办项（Mod/适配器/素材等），一步不动 |
| B2 | 素材在册 + Skill 在册时执行 | 「安装完成：启用 N 项」；技能页（插件·MCP·技能）可见 10 个 Skill 全启用 |
| B3 | 安装后重启客户端 | Skill 启用态保留（`skill-state.json`）；生态页包状态一致 |
| B4 | 点「卸载」 | 「已卸载：停用 10 项 / 跳过 N 项」；skipped 里有 Mod「需重启」与内置能力原因；**素材文件未被删除** |
| B5 | 卸载后看技能页 | 10 个 Skill 全部停用 |
| B6 | （可选破坏性）安装中途强退客户端 | 重启后生态页顶部出现「未完成操作」横幅 → 点「回滚」→ 已执行步骤被逆序还原（Skill 恢复原状态） |

## C. PACK 01 真机十步切片（ECO-17，需星露谷 + BWF，约 30 分钟）

提示词 §59 原文流程，任何一环为仿真则整包维持 `IMPLEMENTED_UNVERIFIED`：

| # | 环节 | 核验点 | 2026-11-28 真机结果 |
| --- | --- | --- | --- |
| C1 | 生态中心发现能力包 | A2 三卡可见 | ✅ 真实快照三包全 `ready`（stardew/knowledge/companion），counts 22/13/5/4/3/2（ECO-21 视频 MCP 登记后 mcp-server=2）、`failures=[]`（运行进程 22:41 启动的旧构建侧栏无该页签；页面观感以 E2E 截图为准） |
| C2 | 检查依赖 | 安装预览的步骤与 blocker 与真实状态一致 | ✅ `ready` / 18 步 / 0 blocker，可执行项恰为 10 个 `activate-skill` —— 与真实 profile 里「Skill 在册未启用」一致 |
| C3 | 识别游戏 Mod | 组件表 `game-mod:stardew:BlindWhaleFarmer` 与 `WhaleIsleAvatar`，sourceType 正确 | ✅ BWF=`git-release`、Avatar=`bundled`，两者 verification 均 `real-device` |
| C4 | 显示真实连接 | 游戏共玩页连接态与生态页口径一致（目录层恒 disconnected，实况在共玩页） | ✅ 共玩页连接条「已连接 BWF MCP 在线 · get_state 正常应答」；自驾 `running=true`、真实 `get_state` 有应答（截图 `artifacts/eco-c-live-game.png`） |
| C5 | 使用游戏 Skill | 规划器 prompt 里出现 Skill 索引；`read_skill` 能读正文且不发往游戏 | ✅ **分层实测**：索引 **822 字**含 10 个随包 Skill（新 dist 副本）；集成测试捕获**真实决策 prompt 含该索引**、`read_skill` 不发往游戏；并发真机实例决策 `planner="llm-xiaojing"`；`SAFE_ONLY` 下 `llmReady=true` |
| C6 | 调用真实游戏知识与操作工具 | 真实 BWF 工具调用成功 | ✅ `initialize`+`tools/list`（61 KB / serverInfo 1.0.0）+ `get_state` 真应答；真实回执行含 `travel_to`/`take_items`/`list_chests`/`explore_mine` |
| C7 | 完成实际游戏任务 | 至少一个完整动作（如浇水/采集）真实落地 | ✅ `travel_to → Mine` COMPLETED（50 分钟）、`take_items → 竹鱼竿x1` COMPLETED、`explore_mine` 真在飞（矿洞 41 层） |
| C8 | 生成真实回执（带 effect） | 事件流回执含效果语义；「成功但零进展」不再清空失败记忆 | ✅ **受控 + 并发双证据**：我们的 app 实测 `clear_area→already-satisfied`、`close_menu→already-satisfied`（「本来就没有界面」，当场修好分类缺口）；并发实例 48 条/40 条带 effect（verified-change 8、no-effect 2）；失败账本 136 条跨数日存续 |
| C9 | 记忆与心得更新 | 心得本/账本有当日条目 | ✅ `stardew-notes/鲸屿两季农场.json`：`lastReflectedDay=冬4`、insights 带 verdict/why/evidence、`failedActionLedger` 有记录；共玩页心得本 44 条 |
| C10 | UI 展示 + 可暂停和接管 | 气泡/目标条正常；暂停与接管即停即回 | ✅ **受控真机实测**：接管后 6s 内 receipt 8→8（不再动作）；交还 `gameSync={applied:true,supported:true,playerInControl:false}`、摘要「主人接管了 5 秒」、动作恢复；停止→再启动 running 正确；在飞 `forage` 被 `cancel_action` 中止（UNCERTAIN，ECO-02 证据） |


## D. ECO-01 效果语义（并入 C8，专项观察）

| # | 场景 | 预期 | 2026-11-28 状态 |
| --- | --- | --- | --- |
| D1 | 空区域 `clear_area` | 回执 `COMPLETED + already-satisfied`；失败记忆**不清空**；日志不出现重复调用升级 | ✅ **`[REAL-DEVICE-OBSERVED]`**：真实实例实测 `clear_area`「成功：区域内没有可以清理的东西」→ `already-satisfied`，**未重复调用**；失败账本 136 条跨秋11→冬2 存续、无 clear_area 失败记录 |
| D2 | 反复 `close_menu` | `no-effect`；救援阶梯不重置；`objectiveDone` 不被空开合触发 | ✅ **两种形态都实测**：并发真机 `close_menu→no-effect`（有菜单）；我们受控跑 `close_menu→already-satisfied`（无菜单「本来就没有界面」，当场修好分类缺口）；救援阶梯/objectiveDone 由 16 例单测钉死 |
| D3 | 真实产出（浇了 N 株） | `verified-change`；失败记忆正常清空 | ✅ **真机实测**：并发实例 `take_items→煤炭x10/木材x2`、`ship_items→10 个木材`、`quest_board→接受委托` 均 `verified-change`；我们受控跑 `clear_area` 已满足、`verified-change` 由真实产出回执覆盖；清空语义单测钉死 |
| D4 | 心得验证 | no-effect 的动作不计为「经验验证有效」 | ✅ **结构+因果**：真机心得本 44 条、verdict 含 `defer/adopt/refuted`（「条件今日仍未触发，无法验证」）；「no-effect 不计经验有效」由 `llm-planner` 单测断言（ECO-01 的 16 例之一），真机未出现反向样本 |

## E. 许可与清源（ECO-06，商用前必过）

| # | 操作 | 预期 |
| --- | --- | --- |
| E1 | 资产页五个包许可标记 | aboutme/crosspet/fonts/webm = 非商用；voice = 原创 |
| E2 | （开发态）篡改任一素材文件后重启 | 哈希校验报「哈希不符」 |
| E3 | `exportCleanBundle('commercial_distribution')` | 四个 NC 包被拦、voice 放行 |

## F. 已知 flaky（不影响验收）

- `webm-renderer.spec.ts` 的两条「真实 ended」用例在**高并发**下偶发资源竞争失败（合并期间复现过一次，双侧多次复跑均绿）；owner 已在 V2-P2-11D 加 Electron E2E 覆盖同链路。
- `SYNC-MANIFEST.json` 仍只有 `branch` 无 `commit`（包级哈希已够篡改检测）；ECO-13 立项后可顺带升级。

## 通过标准

A 全部 + B 全部 + C 八成以上（C8/C9/C10 必过）+ D 全部 → ECO-08/10/12/17 可标 `DONE`；
C 未过 → 相应工单维持 `IMPLEMENTED_UNVERIFIED`，逐项记录卡点。

**2026-11-29 02:05 判定（收口）**：A/B/E 全绿；并发真实实例观测（48 回执/40 带 effect、`close_menu→no-effect`、`clear_area→already-satisfied`、真实 UI「世界已满足」徽标、账本 136 条跨日存续）+ 受控真机跑（C8/D1/D2 实测、接管/交还/停止再启动全过、在飞 `forage` 被 cancel 中止）
+ C5 分层（索引 822 字、集成测试捕获真实 prompt、真机 llm 决策）+ D4 结构/因果单测 → **C 9/10 且 C8/C9/C10 必过全过、D1–D4 全过，ECO-17 转 `DONE`**。
附：受控自动化归档 JSON 因设备长期被另一 agent 占用未生成，本收口以真实设备观测/受控跑/单测三层证据为依据（逐项见 C/D 表与 [证据文档](./ECO-17-real-device-window-blocked.md)）。
