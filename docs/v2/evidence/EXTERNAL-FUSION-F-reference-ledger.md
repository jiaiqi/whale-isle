# EXTERNAL-FUSION F · 全量参考项目总账（42 克隆 + 文档级）

> 日期：2026-11-28 · 鲸屿基准：`ab2fa22`（审计执行时的 HEAD）。**入库时主干已前移至 `eee5ba5`（+9 提交），并在本文件写作期间继续前移至 `566c7d2`（再 +4 提交）**；这 13 个提交均为 `V2-P4-01` 的提示层 / 渲染层修复与验收归档，未改变本文对参考项目的任何结论，但改变了 §5 的「验收进度」与 §0.1 的提交计数——已在对应位置按最新事实更新。
> 性质：**只读审计，`[DOC-ONLY]`**。未修改任何产品代码、未运行任何参考仓脚本、未触碰运行中的客户端与 SMAPI。
> 参考仓根目录：`/Users/jiaqi/Documents/vibe/reference-clones/`（42 个，全部 `--depth 1`；仅 `dsh-stardew-blind-whale-farmer` 有 2 处本地未提交补丁，未触碰）。
> owner 口径（2026-11-28）：**借鉴不看许可证门槛；所有产物完全自写，一行代码、一个素材都不搬。** 本文的「许可」列只作事实登记。
> 前序：`REF-CLONES-31-REPO-AUDIT.md`（31 仓源码事实）、`EXTERNAL-FUSION-A~E`（九仓，Envoy 切片已落 `V2-P4-04A–D`）、`P3-04J-dsh-ecosystem-review.md`。
> 配套：G 差距矩阵 · H 生态中心契约设计 · I 原子工单 · `design/tidepaper/ecosystem.html` 高保真原型。

---

## 0. 怎么读这张总账

### 0.1 去重后的项目身份

- **42 个本地克隆**见 §1。其中 `AAAjzx111/dsh-douyin-agent` 与 `dsh-douyin-agent`（LockyBee）不是 GitHub fork 关系，是 `LockyBee → dafeiyu1314520 → AAAjzx111` 三级链，**按两个身份计**（演化方向相反，结论互斥）。
- `ValleyServer/Mods/ValleyWhale` 是 `dsh-stardew-blind-whale-farmer` 的二开分支（v1.1.1，上游 1.1.27），**不单列身份**，在 BWF 行内备注。
- `Envoy/integrations/dsh/envoy-dsh` 是 Envoy 的子集成，不单列。
- `dsh-fish-soul` 内 vendor 的 `douyin-bridge` 与 `pcmxiao/dsh-douyin-bridge` 同源（`selectors.mjs` 字节一致），不单列。
- **另有一批只在文档里出现、无本地克隆的项目**见 §2，按「仅文档级」处置。

### 0.2 转化状态（沿用现有 7 态工单状态机，不另建状态）

| 转化状态 | 含义 | 与工单状态的关系 |
| --- | --- | --- |
| `已存在于鲸屿` | 能力已实现且有调用方 | 对应工单 `DONE` 或 `IMPLEMENTED_UNVERIFIED` |
| `已实现待验证` | 代码已落，缺真实验证 | `IMPLEMENTED_UNVERIFIED` |
| `需独立实现` | 已确定要做，尚未开工 | 对应 `PENDING` 工单 |
| `原型阶段` | 有库/契约但无生产调用方 | 不计入 `DONE` |
| `不采用` | 评估后放弃 | 无工单 |
| `许可阻塞` / `外部环境阻塞` | 受第三方权利或外部条件限制 | `BLOCKED` |
| `延期` | 有价值但排在后面 | `PENDING`（排期靠后） |

### 0.3 六类提取的记法

每行给 **A 功能 / B 实现 / C 设计 / D 资源 / E 工具协议 / F 反面** 六项的要点，然后是**最终形态**与**生态中心落点**。「生态中心落点」是必填项：用户在生态中心的哪里能找到并使用它。

---

## 1. 42 个克隆仓库总账

### 1.1 桌宠、角色形象与交互（9）

| # | 项目 @ HEAD | A 功能 | B 实现提取 | C 设计提取 | D 资源 | E 工具/协议 | F 反面经验 | 最终形态 | 转化状态 | 生态中心落点 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `PC2005-cloud/dsh-pet` @ `fb38ce6` | 透明桌宠窗、拖抛物理、睡眠安静模式、余额分档动画、工作/游戏状态反应 | 双 `<video>` 交叉淡入防黑帧；多屏矩形并集与 DPI 夹紧；宠物占用锁（TTL 2min/上限 30min）；manifest 三层合并；`config.jsonc` 的 `animations` 按 **池 + 权重** 组织（idle/turn/drag/clicks/moves/分类/event/sleep/baifan 共 16 类） | 动作按「池」而非「槽位」组织，每池带权重与 `noMirror` 等标志 | **webm 114**（全 640×360、alpha、24fps，与池一一对应）；png 49；gif 109；字体 1 | — | 仓库内无任何素材例外声明，「禁商用」全靠下游转述；`preview/` gif 用拼音名与 webm 中文名不对应 | 代码思想已吸收；**动作池模型需独立实现** | 已存在于鲸屿（渲染/物理）；**动作池 → 需独立实现** | 化身 · 桌宠工坊 · 动作库；资产库 · 小鲸动作包 |
| 2 | `hunmer/aboutme-pets` @ `df864c0` | 桌宠素材商店；精灵图↔webm 双向转换；音画同步播放器 | spritesheet + meta JSON + m4a 三件套；`moving` 位移数据；`Transparent-Video-Maker/`（yuva420p alpha） | 商店卡片按角色包组织，装/卸一键 | **webp 1,050 / m4a 480**；9 包 **1,040 动作 / 135,392 帧**；帧数 ≠ 动作数 | — | `LICENSE-assets.txt` 是 MIT 全文但 NOTICE 写「禁止商用」，文本自相矛盾；NOTICE 写的动作数（dsh 105）与 `actions.json`（101）不符 | 角色包解析已吸收；**Sprite/WebM 转换工具需独立实现** | 已存在于鲸屿（解析/渲染）；**转换工具 → 需独立实现** | 化身 · 桌宠工坊 · 角色包商店；创作工坊 · 转换工具 |
| 3 | `lokicorvus/crosspet` @ `5069143` | 跨 AI CLI 状态桌宠；状态→姿势→台词池映射；好感度与每日小本子 | `character.json` 的 `lines{pose:[台词池]}`；`correctedPose` 打断反应；`longThink` 思考态；`BIG_JOB_TOOLS=8` 判大活；SVG SMIL 静态特效 | 单文件 `character.json` 即一个角色，皮肤用 `skinOf` 挂靠 | **34 目录 = 9 基础 + 8 皮肤 + 17 彩蛋**；立绘 1,059；17 个主/皮肤目录共有 pose 38、并集 89；生图提示词 107 文件 | — | 彩蛋包每套仅 4–5 张图，全靠回退；`skinOf` 无版本号 | 导入已吸收；**Agent 活动监控需独立实现**；**角色包模板需独立实现** | 已存在于鲸屿（导入/友谊）；**活动监控、模板 → 需独立实现** | 化身 · 桌宠工坊 · 角色包；创作工坊 · 角色模板 |
| 4 | `HoppoChan0721/dsh-desktop-petbox` @ `14980d3` | Live2D 桌宠舞台 | `engine.js` **参数单出口**（854 行，所有状态写入汇聚到一处）；`mood.js` 纯函数；`gaze.js` 注射手感；`interact.js` alpha 剪影分区命中；HTTP 表演控制口；RMS 驱动口型 | 专业工具式参数面板 | 无角色素材入库 | HTTP 表演控制 | Cubism Core 专有许可不随包；作者自陈未完成真机验收 | **Live2D/2D 舞台渲染适配需独立实现**（ADR-005 兼容方向） | 需独立实现（排在 VRM 之后） | 角色 · 声音与表演 · 舞台 |
| 5 | `xiangking/agent-pet` @ `de49036` | 监控 Coding Agent 工作事件驱动的像素桌宠 | JSONL 事件 → 语义 → 动画的**双层映射**；9 态状态机；`codex_monitor` 1410 行 | — | 12 张 `spritesheet.webp`（各配 `pet.json`） | — | 素材无许可声明；Tauri/Rust 技术栈与鲸屿不符；把第三方 Harness 私有日志格式当唯一接口 | **Coding Agent 活动适配器需独立实现** | 需独立实现 | 能力 · 生态中心 · Providers（Agent 活动源） |
| 6 | `legeling/awesome-codex-pet` @ `7aa474b1` | 桌宠资源导航与分发 | `imagegen-jobs.json` **作业依赖图**（base → idle/running-right → 其余行 → 四向锚点 → 16 方向）；确定性拼图；QA 闸门；`quarantine/` 隔离损坏图集 | `submission.json` 三件套 + `install-manifest.json{schemaVersion,repository,ref,pets}` | 386 只 pet（webp 392）；图集 v1（8×9）/ v2（8×11，16 环视方向） | `canonical_key` 去重 | 生成图存进 rollout 不可回收；损坏图集曾被公开分发 | **动作行契约 + 图集 QA 需独立实现** | 需独立实现 | 化身 · 桌宠工坊 · 动作库（图集规范） |
| 7 | `ssamurias/dsh-fish` @ `c5aea79` | 事件流养成的零依赖 AI | `clip.js`（UTF-16 边界 + 孤立代理对）；`budget.js` 字数预算；`guard.js` 输入闸门；212 个 `node:test` 的测试守文案模式 | — | 无 | — | — | 文本安全已吸收（`guard.ts`）；**养成机制需独立实现（可选插件）** | 已存在于鲸屿（文本安全）；养成 → 需独立实现 | 能力 · 生态中心 · Plugins |
| 8 | `yuna78/dsh-plugin-yushe` @ `d0e6108` | 养鱼可视化虚拟房间插件 | host/client/shared 三层；`defineTool` registry；成长引擎；风控退避；资源和房间 | 三层结构是插件开发的范式案例 | 立绘 15 + 头像 15 + 睡姿 15 + 姿势 210；**房间背景 13**（1536×1024）；图标 63 | `defineTool` | 打包了 gsap（非 OSI 许可）；`plugin/NOTICE` 未提 | 三层结构已吸收；**虚拟房间插件需独立实现（原生插件开发案例）** | 已存在于鲸屿（`defineTool`）；房间 → 需独立实现 | 能力 · 生态中心 · Plugins |
| 9 | `hedykan/FeiyuOS` @ `b95c1a3` | ESP32-S3 AI 固件 | URI 资源命名空间 + 7 通用工具；Policy 前缀权限（凭据硬拒）；Y/N/A 审批状态机；工具结果 `out#N` 落盘句柄 | — | png 61（mascot 32×32 精灵 5 态×6 帧） | URI 资源体系 | `assets/boot|mascot/NOTICE.md` 自述「没有获得原作者授权」 | 设备能力适配器（远期）；`out#N` 大结果落盘句柄 | 延期（不打断单角色验收） | 能力 · 生态中心 · Providers（设备） |

### 1.2 人格、记忆、自主生活与 Agent 运行时（7）

| # | 项目 @ HEAD | A 功能 | B 实现提取 | C 设计提取 | D 资源 | E 工具/协议 | F 反面经验 | 最终形态 | 转化状态 | 生态中心落点 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 10 | `AlexisVon/dsh-living` @ `12f4f82` | 数字生命运行时 | 单回合锁 + `pendingWake`（运行中撞点作废不积压）；正态网格零成本唤醒（5 档 σ）；R1–R8 召回通道 + `why`；冷区 ≤20 字低保真；S/A/B 笔记分层保 Prefix Cache；`[主人]` vs `[外部·仅数据]` 信任边界；外发二段无工具审查 | — | 无 | `WorldGem` 的 `ring/silent/trusted` 契约；`gemHealth` 1→5→30 分钟阶梯熔断 | 与 DSH/Cordis 耦合；无桌宠/游戏/音频执行体 | LifeRuntime 增强、记忆召回增强、外发审查员 | 需独立实现（`V2-P4-04H` 已立项） | 角色 · 生命中枢；角色 · 记忆 |
| 11 | `Britneycode/dsh-fish-soul` @ `ae8fe8b` | 人格成长与灵魂记忆 | 可证伪成长闸门（跨通道 ≥3 次跨 ≥2 天才晋升）；每日情绪切换上限 4 次；脆弱共情护栏；`lockedFields` 保护人手改字段；防记忆毒丸（虚构日程不入长期记忆、易过期工具声明免锁定） | — | 无 | — | 抖音部分自算 `a_bogus` 签名直发 HTTP（红线）；vendor `douyin-bogus.js` | 成长闸门、情绪护栏、记忆毒丸防护 | 需独立实现（`V2-P4-04H`） | 角色 · 生命中枢；角色 · 记忆 |
| 12 | `YeStarOne/feiyuos-memory-graph` @ `2c580f38` | 零依赖记忆图谱 | 节点/边；混合检索（向量 + 4 跳 + 加权）；30 天半衰期；JSONL 墓碑压实；`looseParse`；力导向可视化 | viewer 可视化 | 无 | — | 固定时间遗忘会误删用户明确保存的事实 | 已吸收；**召回策略配置与诊断需独立实现** | 已存在于鲸屿（`memory-graph`） | 角色 · 记忆 |
| 13 | `YeStarOne/deepseek-superagent-feiyu-os` @ `a8891b13` | Agent 编排方法论 | 四层架构（传输/信箱/班次/项目记忆）；确定性准入闸；唤醒四安全轨；`HANDOFF` 模板；无进展检测；断档恢复 | — | 无 | — | 常驻 20 分钟唤醒与私有 SQLite 耦合（已剔除） | 准入闸已吸收（`verify:gate`）；**长期任务看护需独立实现** | 已存在于鲸屿（门禁）；任务看护 → 需独立实现 | 能力 · Harness 智能体 · 任务中心 |
| 14 | `YeStarOne/feiyuos-pc-body` @ `ed02187f` | PC 身体胶水层 | 鱼鳍安全模板（灾难黑名单/审计 JSONL/急刹/信号量）；看门狗自愈；`pet_say` 双投递 | — | 无 | — | — | 已被 `ComputerUseLease` 吸收替代 | 已存在于鲸屿 | 治理 · 设备与租约 |
| 15 | `alexbu512/milancat-bot` @ `83aa77ac` | 多员工 AI 组织看板 | 路径写越界检查 `insideDir`；出网命令启发式分类闸 `egressSend`；按天分片 JSONL 工具调用轨；`describeArgs()` 参数摘要 | — | 无 | — | 组织模型（多员工+飞书群）与单角色正交；记忆卡仅 120 条远弱于鲸屿 | 会话复用/审批/取消的工程技巧；**专业 Worker 编排需独立实现** | 需独立实现 | 能力 · Harness 智能体 · Worker |
| 16 | `regrevia/Envoy` @ `332638bb` | 证据化知识引擎 | 知识四态 `candidate→verified→promoted→archived`；每条绑 `material_id + evidence_id + locator + 64 位 source_revision`；原文修改自动回退 `candidate`；`skill_compiler.py` 按 DAG 编译 SKILL；`netpolicy` Fake-IP `198.18.0.0/15` 放行 | 来源定位（`VideoTimestampRange / PdfLocator / ImageRegionLocator`） | 无 | MCP `envoy_read` | Python 传递依赖未逐项审计；本地材料不支持 Markdown | Evidence Pack 已落（`04A–D`）；**知识页 UI 未做** | 已实现待验证（04A–D）；知识页 → 需独立实现（04E） | 能力 · 生态中心 · 知识 |

### 1.3 Agent Harness、模型网关与专业协作（4）

| # | 项目 @ HEAD | A 功能 | B 实现提取 | C 设计提取 | D 资源 | E 工具/协议 | F 反面经验 | 最终形态 | 转化状态 | 生态中心落点 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 17 | `deepseek-ai/deepseek-harness` @ `4b399c39` | Agent harness（`dsh` CLI） | 事件化 agent-loop；`SessionEvent` JSONL 事件溯源；compaction 三事件 + 崩溃锁；subagent 6 后端；system-prompt 分节；capability seam；478 份 ADR | UI 设计规范文档 | png 143；字体 3 | ACP | Cordis 插件规范是手写 JSON Schema + 手写校验器，与鲸屿 Zod 单点事实源正交 | `defineTool` 已吸收；事件溯源、上下文整理 → 需独立实现 | 已存在于鲸屿（部分）；其余需独立实现 | 能力 · Harness 智能体 |
| 18 | `pingdotgg/t3code` @ `1425613b9` | Coding agents 开源控制平面 | ACP v1/v2 统一接入；Provider 实例模型（Registry/本地命令/凭据自管）；线程/中途换 agent/checkpoint/任务委派；桌面↔手机远程审批 | 专业工具式会话队列与审批卡 | png 365；字体 7 | ACP | 引入第二套宿主；要求所有 CLI 随包分发 | **ACP Provider 注册、任务中心、远程审批需独立实现** | 需独立实现 | 能力 · Harness 智能体 · 任务中心 |
| 19 | `yetone/magpie` @ `203dd653` | 本地多供应商网关 | 四协议互译（Chat/Responses/Anthropic/Gemini 流式含工具）；tier + 临期 failover；`agentOf()` 识别；`masking` 掩码回填；agentenv 原子改写 | 单屏多角色绑定、干饭套餐切换 | png 1,108（多站点图） | — | — | 粘性路由/脱敏已吸收；**四协议流式工具调用互译需独立实现** | 已存在于鲸屿（部分）；协议互译 → 需独立实现 | 能力 · 模型与饭碗 |
| 20 | `farion1231/cc-switch` @ `ff0a51a3` | 供应商切换桌面应用 | 预设 `family / planKey / regionKey` 三维分组；写引擎 `plan → stage → 首写备份 → 重读比对 hash → rename`；`Guarded` 写前 hash 校验、外部改过即 `Conflict`；按 host 识别供应商的余额/Coding Plan 路由表（前后端测试互校）；`apiFormat` 四值 | 两步式预设 + Region/Plan 胶囊 | 无 | — | **凭据明文无加密无钥匙串**；本地代理可绑非回环；deeplink 可导入可执行内容 | Provider 预设结构、原子写/备份、额度查询路由表 | 需独立实现 | 能力 · 模型与饭碗；生态中心 · Providers |

### 1.4 星露谷与游戏智能（11）

| # | 项目 @ HEAD | A 功能 | B 实现提取 | C 设计提取 | D 资源 | E 工具/协议 | F 反面经验 | 最终形态 | 转化状态 | 生态中心落点 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 21 | `Darianliu23/dsh-stardew-blind-whale-farmer` @ `e2c53d32`（**dirty=2**） | SMAPI Mod，纯文本状态 + LLM 玩家 | Observer 状态树 + ASCII 地图；A*（maxNodes 60000）+ BFS 兜底；游戏原生 API 执行；F7 接管；游玩预算；攻略分层 | — | guide 8 文件 | HTTP MCP 41 工具 | 本地克隆有未提交补丁（鲸屿 BWF 补丁的在改现场） | **当前游戏执行主线**；补丁栈需版本钉死与指纹校验 | 已存在于鲸屿（主线）；`T-M6-66` 版本钉死 `SKIPPED` → 需独立实现 | 生活 · 游戏共玩；生态中心 · Mods |
| 22 | `Lixeer/ValleyServer` @ `0b0a7bff`（含 `ValleyWhale` = BWF 二开 v1.1.1） | 无头服务器 + BWF 衍生 | **`Sleep` 等 `DaysPlayed` 变化且 `!newDay && !fadeToBlack && IsWorldReady` 才返回**；`RecoverStuckEvent`（事件卡死 300 帧 → `eventFinished()`）；`EstimateMinutesToBed`（曼哈顿 ×1.3 + 切图 +2 分钟，向上取整到 10 分钟）；38 符号 ASCII 地图；`MainThread.CancelCurrent` 按 TCS 身份不误杀；MCP SSE keep-alive、断开即取消 | 季节 Todo UI | 无 | Streamable HTTP `/mcp`（协议 2025-06-18）+ Origin 防 rebinding | 直接写 `Player.Position`；ALOS `warpFarmer` 上床 + 直接改 `timeOfDay`；`CommandWebUI` 绑 `+:port` 无鉴权；vendored 反编译 DLL；无头服务端农业/季节/NPC 全未实现 | **睡眠回执核验、回家预警、事件卡死恢复、游戏线程取消 → 需独立实现** | 需独立实现 | 生活 · 游戏共玩；Whale Stardew Pack |
| 23 | `Ayndpa/stardew-valley-assistant` @ `9fa7b622` | 游戏数据工具箱 | **数据全来自游戏原始 Data XNB + 本地化字符串表**；XNB 自解包（LZX、7-bit 长度、type reader 跳过器）；运行时 `DataLoader` 导出双源，**装了 Mod 时优先导出**；缓存键 `content_dir\|lang\|export_fingerprint` | 季节 Todo；跨平台工具箱 | — | — | Windows 远程线程注入；CORS Any；`cheat_*` 端点；每帧 `gameTimeInterval=0` 冻时；Tauri 第二宿主 | **Whale Stardew Knowledge MCP 的 schema 与来源策略** | 需独立实现 | 生活 · 游戏共玩 · 游戏知识；生态中心 · MCP |
| 24 | `mlkgrnt/Junimo-MCP` @ `717218b0` | OCaml 星露谷 MCP 桥 | **mock 与真机同源测试**（157 项免游戏断言，仅换 `STARDEW_API_URL`）；效果核验式动作（`/use` 后回读地块终态）；逐格三态计分；`SaveGameInfo` mtime 回读；长动作停滞哨兵/分段兜底；`live_soak` 长时压测 | — | 无 | 41 工具 | 强制引入 OCaml | **后置条件回读、同源测试纪律、逐格三态 → 需独立实现** | 需独立实现 | 生活 · 游戏共玩；生态中心 · Skills |
| 25 | `mlkgrnt/junimo-bridge` @ `8e1f438d` | F# SMAPI 桥 | `Frame`/`Ops` 主线程永不 sleep 的跨帧操作引擎，`abort` 必须结账；动作 = 操作 + 生效帧 + 回读目标格；钓鱼反馈控制（`predicted = center + lookahead*barVel`）；回执 `won/delivered/directCatch` 三层，**只有 delivered 算成果**；通用菜单探针（反射摊标量 + 控件 bounds） | — | 无 | HTTP `localhost:7850` | **本地端点无鉴权**且含 `/position` 瞬移、`/debug/give`、`/buy` 售价×2；每帧钉 `_isActive=true`；`sleep` 手工置 `isInBed`；全 Win32 | **游戏线程协程、回读校验、钓鱼控制、菜单探针 → 需独立实现** | 需独立实现 | 生活 · 游戏共玩；Whale Stardew Pack |
| 26 | `mlkgrnt/dsh-junimo` @ `6c9f1656` | 星露谷 Skills + doctor | 文档分层（`tools/list` → 常驻纪律 ~1KB → 按需长文档 → 一页 skill）；`junimo_doctor` 只读链路诊断（平台/端口/Mod 状态/`worldReady`/SMAPI 日志按级别筛 ERROR 排除已知噪声）；十条铁律含「『没有需浇水作物』不是错误」 | — | 无 | `mcp__junimo__*` 41 工具 + 4 原生 | 坐标硬编码 1280×720；`SetForegroundWindow`；附录推荐 `/position` 瞬移；仅 Windows | **Whale Stardew Skills（9 个）+ 连接诊断工具** | 需独立实现 | 生态中心 · Skills；生活 · 游戏共玩 · 诊断 |
| 27 | `KotokaYuzu/stardew-ai-coop` @ `2a475e2e` | 独立实例联机 AI 队友 | **`MenuToken = SHA256(SessionId:runtimeHash:菜单语义文本)[:24]`**，所有菜单操作必须回传同 token；**`agent_ground_reply`** 以 `confirmed` 回执替换未证实的完成宣称；state 年龄 `[-2s,10s)` 过期；命令 5s 过期；`test_vision` 识图门禁；fingerprint/epoch/revision 三层作废 | — | 无 | 文件协议 + HTTP | **`gameEdits.enabled: true` 默认开**；`warpFarmer` 绕门；Harmony 拦截伤害/时钟；仅 Windows；分屏 owner 暂缓 | **菜单令牌、完成宣称落地、观察过期 → 需独立实现**；人机共玩 → 延期 | 需独立实现（菜单/回执）；人机共玩延期 | 生活 · 游戏共玩；生活 · 联机协作 |
| 28 | `YeStarOne/feiyuos-stardew-ai-farmer` @ `e58e70c7` | 星露谷 AI 农场（外置脚本 + HTTP 桥） | 173 端点动作库；63 地标表；守护脚本群（卡死哨兵/换日总控/强制睡觉）；`fish-eye` 翻译层；CheatBridge（游戏线程队列 + 审计快照） | — | png 3（皮肤，582–867 B）；docs 57 篇（含 11 篇 wiki 摘编） | HTTP | CheatBridge 直接改游戏状态；皮肤无声明 | 背包救援灵感已吸收；**游戏任务 Supervisor 需独立实现**；Cheat → 不采用（调试能力与正常游玩隔离，默认关） | 已存在于鲸屿（部分）；Supervisor → 需独立实现 | 生活 · 游戏共玩 |
| 29 | `Reisenbug/TerraBlind` @ `fac39c76` | tModLoader 泰拉瑞亚 AI | `accepted→status→outcome` 且 outcome **读世界事实**；`nav_to` 完成后二次校验距离 ≤6 格否则 `stopped_short`；`Halt.All` 自上而下 + `AxisLock` 跨帧轴锁 + ticket/resetGeneration；反向 Dijkstra 势场 + 物理仿真边 + 陷坑升级链 + 30 帧四信号卡死哨兵；`SurvivalReflex` 每帧、需先拿 Jump 轴 | — | 无 | HTTP 17878（约 150 路由）；Agent 层 73 工具 | **无鉴权本地 HTTP 含 `/teleport` `/press`**；`Concessions` 静态改 `tileRangeX/Y`；`Impassable=int.MaxValue` 溢出 | 已吸收（鲸屿 `terraria-bridge` 已有效果语义先例）；**寻路增强、二次校验、卡死哨兵 → 需独立实现** | 已存在于鲸屿（桥接）；增强 → 需独立实现 | 生活 · 游戏共玩 · 泰拉瑞亚；Whale Terraria Pack |
| 30 | `musharna/tmodloader-mcp` @ `a7ddaa3a` | 泰拉瑞亚 MCP | **触发文件协议**（原子写 `.trigger` 独占声明、`#r-<hex>` 请求 id 回显防迟到串线、按玩家 token / 专服 port 寻址）；`REFUSED` 与 `ERROR` 分离；心跳四态诊断；`wait_until(field, op, value)` 谓词等待；写命令需 Mod 源码级 opt-in | — | 无 | MCP 18 工具 | 单一安装验证；WSL2 强依赖；`stop` 强杀不存档 | **桥接协议设计、谓词等待、心跳诊断 → 需独立实现** | 需独立实现 | Whale Terraria Pack；生态中心 · 诊断 |
| 31 | `fruitstarzero/Don-t-Starve-Together-AI-Companion` @ `6280f9bd` | DST 服务器侧 AI | 回环 + `Host` 校验 + 无 `Origin` + `timingSafeEqual` 64-hex 令牌（`instanceId=sha256(token)[:16]` 防误杀）；`session/revision/expires/taskGuard/decisionContext(≤45 游戏秒)` 多层过期；**接受 ≠ 完成**（只认 `builditem/transfer_success` 回调与库存/到达实际值）；游戏时钟 vs 真实时钟分离 + 回滚检测；任务账本状态机 | — | 无 | HTTP 3131 tick | Windows 启动链；原型曾「模型说 complete 就跳过」 | 已吸收（思想）；**sidecar 鉴权、过期判定、任务连续性 → 需独立实现** | 已存在于鲸屿（桥接）；增强 → 需独立实现 | 生活 · 游戏共玩 · 饥荒；Whale DST Pack |

### 1.5 知识学习、视频理解与数字生活（9）

| # | 项目 @ HEAD | A 功能 | B 实现提取 | C 设计提取 | D 资源 | E 工具/协议 | F 反面经验 | 最终形态 | 转化状态 | 生态中心落点 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 32 | `SAOS-3624/dsh-video-storyboard` @ `fa4477c7` | 视频分镜/切片 | 五阶段切点链（HSV 差分）；300MB LRU media-store；宫格分镜（运动 p90 / 切点吸附 / 拉普拉斯最锐）；ASR 分片缓存；evidence.json；dryRun 报价 | 清晰度选择与 token 预算 UI | png 3 | — | `docs/` 配图不在 Apache 授权内 | **Whale Video Understanding MCP 的切点与拼图算法 → 需独立实现** | 需独立实现 | 能力 · 生态中心 · MCP；创作工坊 |
| 33 | `LockyBee/dsh-douyin-agent` @ `9c498330` | 抖音浏览器 agent v1.4.7 | 点击前 `receipt-baseline`（fsync 落 `operationId + videoId + knownIds + textSha256 + digest`）；隐私有向图 `memory-policy`（私聊衍生内容多跳传染锁定）；`conv:<sha256>` + `identityVersion` 稳定联系人身份；`usage-ledger` 未返回用量计 `unknown` 不当零；`wx` 排他锁 + 错误脱敏 | 「看到了什么」证据面 | 无 | — | 写操作全线（评论/分享/私信） | 观察版本已落（04G 设计）；**收据基线、隐私传染、用量账本 → 需独立实现** | 部分已实现待验证；其余需独立实现 | 生活 · 数字生活；治理 · 安全与授权 |
| 34 | `AAAjzx111/dsh-douyin-agent` @ `0c6a9a99` | LockyBee 的个人定制分支（经 `dafeiyu1314520`） | 仅两个概念：Canvas 浏览器内拼图 `frame-composite`（带 `labelHeight` 与右侧裁剪）；分段断点录制 `capture-session`（被插队 `hold()` 只切段不丢帧） | — | 无 | — | 删光上游全部测试/隐私图/收据锁；硬编码 `D:\Deep\diary\`；主打自动评论与主动私信 | 两个概念并入视频理解；整仓不采用 | 不采用（整仓）；两个概念 → 需独立实现 | （并入 32） |
| 35 | `pcmxiao/dsh-douyin-bridge` @ `6e4bb7fb` | 抖音 CDP 桥 | 防后台节流三件套；`Page.navigate` 后 `location.href` 校验；`?modal_id=` 直达；`data-e2e` 多级选择器回退表；叶节点 `fontSize` + `y` 坐标分离 `@` 与昵称 | — | svg 1 | — | **`relayPending` 在 `sendDM` 之前推进游标，失败不回滚 → 消息丢失**；私信不在 ADR-006 授权范围 | 四项 CDP 补强已做（04G）；**渠道桥接 → 延期（等授权）** | 部分已实现待验证；桥接延期 | 生活 · 数字生活 |
| 36 | `dbbdbdhdbxb-design/dsh-douyin-studio` @ `43531b6c` | 抖音创作者自动化 | **物理文件闸 `KILL`**（只断写操作、只读永远放行）；指数风控冷却 30→60→120→360 分钟；低成本 4 道前筛（时长/`is_ad`/关键词/已看）；`frames:false` 诚实口径 | — | png 2；webm 6 | — | 全套发布/私信；自动运营 | **KILL 闸、风控冷却、前筛 → 需独立实现**；平台运营行为 → 不采用 | 需独立实现 | 治理 · 安全与授权；生活 · 数字生活 |
| 37 | `kdcadmin/dsh_douyin_tools` @ `5c3a644d` | 抖音工具聚合 | `.need-captcha` 切有头人手过码；虚拟列表序号漂移去重 `occ:` 指纹；一级评论数真值口径 | — | png 17 | MCP + HTTP | `--disable-blink-features=AutomationControlled` + 硬编码假 UA + 接管用户日常 Chrome Profile + 直调未公开 XHR | 三个小技巧 → 需独立实现；其余不采用 | 部分需独立实现；其余不采用 | 生活 · 数字生活 |
| 38 | `ymstar/dyhub` @ `dc887cc3` | 抖音直播弹幕中台 | 双采集内核同一事件协议；`DanmakuEvent` 归一（`chat/gift{repeatCount,comboCount,groupId}/member/like/follow/room/roomStatus`）+ `msgId` 10 万滑动去重；WS / SSE / Webhook(HMAC) 三通道；多账号 cookie 隔离 | — | 无 | WS + SSE + Webhook | **浏览器内核禁用 `AutomationControlled` + 抹 `navigator.webdriver`；轻量内核依赖逆向签名 `a_bogus`/X-Bogus（AGPL 第三方）**；默认 `0.0.0.0`；Webhook 失败静默；无测试 | **事件归一与分发协议 → 需独立实现；采集内核 → 不采用**（与 `P3-04J` §6 R3/R4 冲突） | 需独立实现（协议）；不采用（采集内核） | 生活 · 直播与 OBS；Whale Live Pack |
| 39 | `luckui/dsh-livestream` @ `6c2f405b` | B 站直播全栈 | 三级注意力调度公式；事件中枢（去重/合并/批量 flush）；点单簿；下播提炼 + 注入过滤；模拟观众彩排；ducking | 直播导演台 | **webm 13**（11 个 496×864 带 alpha；`transitions.json`） | — | 素材 CC BY-NC-SA；作者自陈未做真机验收 | 已吸收（`live-stream-hub`）；**彩排器、常客记忆、谢幕结算 → 需独立实现** | 已存在于鲸屿（部分）；其余需独立实现 | 生活 · 直播与 OBS |
| 40 | `XiaoZheBrother/dsh-live-studio` @ `8483163c` | 弹幕→TTS→Live2D | SQLite 账本（`tid` 防 COMBO 双计）；`uid` 同人合并 ≤5 条；Live2D `catalog/perform/status` 三工具 + 30s 过期；回环 + 同源 + 令牌 | — | 无 | HTTP | 作者未完成真机验收 | 已吸收；**表演 MCP 工具、互动账本 → 需独立实现** | 已存在于鲸屿（部分）；其余需独立实现 | 角色 · 声音与表演；生活 · 直播与 OBS |

### 1.6 直播推流、仅思想项目（2）

| # | 项目 @ HEAD | A 功能 | B 实现提取 | C 设计提取 | D 资源 | E 工具/协议 | F 反面经验 | 最终形态 | 转化状态 | 生态中心落点 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 41 | `newbeejmc/Dsh_douyin` @ `7cda9821` | 抖音直播间（读小说/健身房） | 仅思想：点歌真播放（无源不假装）、TTS 分段预取 + `speakToken` 防叠音、四级 TTS 降级、AI 503 三层兜底 | — | **webm 25**（640×360 alpha） | — | vendor `cortico-world-douyin-live` GPL 仅 README 声明、无许可文本；`webmssdk.js` 是抖音网页脚本提取物 | 仅思想；**speakToken、分段预取、多级降级 → 需独立实现** | 需独立实现 | 角色 · 声音与表演；生活 · 直播与 OBS |
| 42 | `fore-vip/dsh-live` @ `627a12cd` | ffmpeg 推流 | 仅思想：平台 RTMP 端点模板表；ffmpeg 自动安装；MediaMTX 本地端到端验证法 | — | 无 | — | **「模拟引擎」码率/观看/时长为模拟值**（已证实）；推流内容是测试彩条未闭环 | 仅思想；**推流诊断、本地推流测试 → 需独立实现**；假指标 → 不采用 | 需独立实现 | 生活 · 直播与 OBS · 推流诊断 |

---

## 2. 仅文档级项目（无本地克隆）

| 项目 | 出处 | 已知事实 | 处置 |
| --- | --- | --- | --- |
| `qinming99/dst-admin`、`mathielo/dst-dedicated-server` | `REFERENCE-dst-ai-companion.md` | GitHub 元数据：均 MIT，分别 2024-03 / 2022-11 后未更新 | 专用服部署运维参考；**DST 游戏实例管理需独立实现**（Whale DST Pack） |
| Letta / Mem0 / Graphiti | Blueprint 12 | GitHub 元数据：均 Apache-2.0 | 记忆架构研究；**不引入外部记忆数据库**（鲸屿保持 `node:sqlite` + JSONL 单权威）；可选 Memory Provider Adapter → 延期 |
| `OpenHands/OpenHands`（已从 `All-Hands-AI` 迁移） | Blueprint 12 | GitHub 元数据：MIT | Evolution Engine 隔离研发任务参考；已在 `agent-harness` 预设中（`openhands-cli`，`adapter-only`） |
| Playwright / Browser Use / Stagehand / Browser MCP | Blueprint 12 | Playwright Apache-2.0；Browser Use、Stagehand 均 MIT | 确定性自动化已用 `playwright-core`；**浏览器 MCP → 需独立实现**（复用 Profile/租约/PolicyBroker） |
| `comfyanonymous/ComfyUI`（已迁 `Comfy-Org/ComfyUI`） | Blueprint 12 | GitHub 元数据：**GPL-3.0** | 可选外部引擎，不随包、不 vendor；**图片生成 Provider 适配 → 需独立实现** |
| `Hunyuan3D`、Blender + VRM Add-on | Blueprint 12、ADR-005 | Hunyuan3D-2 `NOASSERTION`；Blender GPL（仅作制作工具） | 已落（`V2-P2-04`，`IMPLEMENTED_UNVERIFIED`）；属创作 Pack |
| CosyVoice（已迁 `QwenAudio/CosyVoice`）、MOSS-TTS、GPT-SoVITS（主仓 `bilibili`） | Blueprint 12、速评证据 | CosyVoice Apache-2.0；GPT-SoVITS MIT | 说话已定 MiMo 主线、放弃自托管；**仅保留参考结论，不恢复** |
| RVC / DiffSinger / OpenUtau / Demucs / UVR / FFmpeg | ADR-005、`O5-svs-svc-*` | RVC MIT（底模仅限研究）；DiffSinger Apache-2.0；OpenUtau MIT | SVC/SVS Provider → 等 owner 授权素材（`BLOCKED`） |
| Agent-Reach / Bilibili MCP / xiaohongshu-mcp / Douyin Skills / Postiz | Blueprint 12 | 未逐项核实 | 官方开放平台优先；社区逆向工具不作生产依赖；**Social Research MCP → 延期** |
| `Im-Chuyu/Journey-Together` | `REFERENCE-dst-ai-companion.md` | 无 LICENSE | 仅思想；38 动作权限校验可参考 |
| TShock / TSAPI / HEROsMod / TerraNoneBridge / dst-admin-go | `THIRD_PARTY_NOTICES.md` | GPL-3.0 | 不采用 |
| SMAPI / Content Patcher / tModLoader / DST Mod SDK | 游戏工具链 | SMAPI MIT；Content Patcher MIT；tModLoader MIT | **Game Adapter SDK 与游戏版本兼容检测 → 需独立实现** |
| **MutantPilot** | `REFERENCES.md:31`、`AGENTS.md §4` | **11 个新克隆仓内零命中，无法定位仓库** | **需 owner 提供出处**，否则按「无此参考」移出清单 |

---

## 3. 跨项目统计

| 维度 | 数量 |
| --- | --- |
| 本地克隆 | 42 |
| 仅文档级 | 约 24（含 8 个工具链） |
| 顶层无 LICENSE 文件 | 4（`Dsh_douyin`、`dsh-live`、`dsh-fish-soul`、`aboutme-pets`） |
| 代码与素材许可不同 / 素材不明确 | 9 |
| 带静态素材 | 14 |
| **已存在于鲸屿**（能力有调用方） | 18 个项目的能力 |
| **需独立实现**（有明确产出物） | 33 个项目 |
| **不采用** | 2 整仓（`AAAjzx111`、dyhub 采集内核）+ 若干局部 |
| **延期** | 4（人机共玩、渠道桥接、设备、社交研究） |

### 转化后的产出物清单（去重）

| 产出类型 | 数量 | 明细 |
| --- | --- | --- |
| 原生增强 | 14 | LifeRuntime 单回合/唤醒、记忆召回 `why`、成长闸门、情绪护栏、外发审查员、睡眠回执核验、回家预警、事件卡死恢复、游戏线程取消、菜单令牌、完成宣称落地、观察过期、模型能力探针、任务看护 |
| MCP | 6 | Stardew Knowledge、Video Understanding、Knowledge（已部分落）、Performance、Browser、Task |
| 插件 | 4 | 虚拟房间、角色养成、直播互动、Agent 工作监控 |
| Mod 增强 | 3 | BWF 补丁栈版本钉死 + 取消协议、terraria-bridge 寻路与二次校准、dst-bridge sidecar 鉴权与过期 |
| Skill | 13 | stardew 9 个 + evidence-research、video-understanding、task-recovery、memory-consolidation（首批） |
| Provider / Adapter | 7 | ACP Provider 注册、图片生成（ComfyUI 外部引擎）、语音 SVC、SVS、Coding Agent 活动源、记忆（延期）、设备（延期） |
| 工具 | 5 | Sprite/WebM 转换、图集 QA、游戏连接诊断、推流诊断、Stream KILL 闸 |
| 资产规格 | 3 | 动作池契约、角色包模板、图集规范 |
| Capability Pack | 15（首批 3） | Stardew / Knowledge / Companion |

---

## 4. 与既有文档冲突（需修正）

| # | 文档位置 | 文档说法 | 实读事实 |
| --- | --- | --- | --- |
| C1 | `REFERENCES.md:27` | dyhub「冻结决策：抖音弹幕事件流主线方案」 | dyhub 浏览器内核做 stealth（禁 `AutomationControlled`、抹 `webdriver`），轻量内核依赖逆向签名（AGPL）——与 `P3-04J` §6 R3/R4 冲突。事件协议可借鉴自写，采集内核不能作生产依赖 |
| C2 | `REFERENCES.md:36`、`REFERENCE-stardew-ai-coop.md` | `stardew-ai-coop` ✅ MIT | LICENSE 是 MIT + 附加限制段（GitHub 判 `NOASSERTION`） |
| C3 | `REFERENCE-stardew-valley-assistant.md:35` | 「吸收 `FrameLoop` 帧队防竞态、Pipe/UDS 对称抽象、`SharedFarmHost`」 | 实读核心价值是 **XNB 解包 + 运行时导出双源的结构化数据 schema**；文档漏记了这块最有价值的部分 |
| C4 | `REFERENCE-valleyserver.md:34` | 「24 符号 ASCII 地图」 | 实为 **38 个符号**，窗口 29×19 |
| C5 | `THIRD_PARTY_NOTICES.md:72` | crosspet「8 基础 + 7 皮肤 + 15 彩蛋」 | **9 + 8 + 17 = 34** |
| C6 | `THIRD_PARTY_NOTICES.md`（`REF-CLONES-31` 表） | yushe「348 张鱼类立绘 + 10 房间」 | 鱼相关 255 张（立绘 15 + 头像 15 + 睡姿 15 + 姿势 210）；房间背景 **13** |
| C7 | `REFERENCES.md:29` | Magpie「待补充（用户未提供仓库）」 | 克隆目录里有 `magpie@203dd65`，且已在 31 仓审计中深读 |
| C8 | `REFERENCES.md:27-30` | dyhub / CC Switch / Magpie / awesome-codex-pet「待补充」 | 四个仓库本次已全部定位并克隆 |
| C9 | `ROADMAP.md:89` | Harness「线程/中途换 agent/checkpoint 回放」 | 代码里没有；`startPreset` 对所有预设一律走 ACP |
| C10 | `TRACEABILITY.md:42` | `REQ-SEC-01` DONE，「不可信插件无法…随意写文件」 | Worker 内可 `import 'node:fs'` / `'node:child_process'`；单测只断言 env 不泄漏 |

---

## 5. 诚实声明

- **未运行**任何参考仓脚本、测试或构建；全部为静态源码阅读。所有「机制」描述来自读代码，未验证其在作者机器上的真实行为。
- **未核实**：`MutantPilot` 出处；§2 中 Agent-Reach 等社交平台项目的许可证；Python/Rust 项目的传递依赖许可。
- **未纳入审计**：`ab2fa22` 之后的 13 个提交（截至 `566c7d2`）。其中 10 个是提示层 / 渲染层修复，3 个动了回执与计划层：`20edbc8`（`adapter.ts` 节日无主活动不再误判 UNCERTAIN）、`52d20e8`（宿主失败回执保留 220 字）、`cc6c80d`（新增 `today-schedule.ts`）。**`adapter.ts:119` 的空结果 `COMPLETED` 兜底未被触碰**，本文 §1.9 的判断仍然成立。
- **两季验收已达成**（2026-11-28 14:02，`5703066`）：真实到达第 1 年**秋 1 日 06:50**，56 个游戏日、3075 次真实动作、`reachedTargetDay=true`、`targetDayActions=3`、真实存档 mtime 零变化。本文写作时（审计执行于 13:40 前后）该目标尚未达成，§1.9 与 G §1.9 中「推进到夏 27」的表述已按最新证据更新。
- 本文每行的「生态中心落点」指向 **H 文档设计的目录结构**，当前产品里尚不存在该界面；落点名称以 H 与原型为准。
