# EXTERNAL-FUSION G · 鲸屿能力差距矩阵（对照全量参考）

> 日期：2026-11-28 · 鲸屿基准：`ab2fa22`（审计执行时）；**入库时主干已到 `eee5ba5`，写作期间继续到 `566c7d2`**（+13 提交，均为 `V2-P4-01` 的提示层/渲染层修复与两季验收归档，未改变本矩阵的判断）。性质：**只读审计，`[DOC-ONLY]`**
> 输入：F 总账（42 克隆 + 文档级）、六份只读审计（P4-01 执行链路 / 静态资源 / 生态管理层 / 31 仓 / 11 仓）。
> 本文只回答一个问题：**每个能力域，鲸屿现在在哪、离「可被小鲸真实使用并被用户在生态中心管理」还差什么。** 方案在 H，工单在 I。

---

## 0. 先看总图

鲸屿的问题不是功能少。P0–P3 已经落了 31 个 `DONE` 工单、28 个 `IMPLEMENTED_UNVERIFIED`。问题是三层「没接上」：

| 层 | 现象 | 后果 |
| --- | --- | --- |
| **能力 → 产品** | `SkillRegistry`、对外 `WhaleMcpServer`、7 个插件扩展点：有完整库与单测，**生产路径零调用** | 生态中心若只做「统一界面」，里面一半会是空的 |
| **执行 → 效果** | 回执层只有「传输状态 + isError + 文本正则」，从未接触游戏状态；空结果一律 `COMPLETED` | 提示层持续打补丁（`ab2fa22` 之后 13 个提交里 10 个是提示层 / 渲染层修复，只有 3 个动到回执与计划层，且 `adapter.ts:119` 的空结果兜底始终未被触碰） |
| **资产 → 登记** | `AssetRegistryV2` 实现完整、分支覆盖 90%+，**本机登记 0 条**；2GB 随包素材全在它管辖外 | 「每个文件都有版本、Hash、来源与许可」目前是原型里的话，不是产品里的事 |

下面按 11 个能力域展开。

---

## 1. 逐域差距

### 1.1 生态目录与组件身份

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 已实现 | 各领域各自有 manifest：插件（9 字段）、Skill（16 字段）、MCP server（7 字段）、Mod（10 字段）、资产（含版本/哈希/溯源）、四类 Provider 预设 | 见审计 C 节 |
| 只有契约/UI | `AgentSkillManifestSchema`、`McpServerConfigSchema`、`HarnessProtocolTypeSchema` 未进 `CONTRACT_SCHEMAS`（未生成 JSON Schema / Pydantic） | `shared-protocol/src/registry.ts` |
| 真实缺口 | **没有任何 manifest 同时声明** `trustLevel`、`hostCompatibility`、`contentHash`、`lifecycleState`、`verificationLevel`、`rollbackReference` | 全仓 grep |
| 重复定义 | `licenseScope` **五套枚举**并存；`trustLevel` 只在运行期 health；版本有 9 种写法；启停状态有 7 处独立存储；凭据两套实现；同一个 Codex 三个 id | `index.ts:96,170,651,673,726,1063`、`voice.ts:234,502,885`、`media.ts:74-88,314`、`character.ts:279,307`、`knowledge-evidence.ts:22` |
| 判断 | 缺的不是「再加一套 manifest」，是**一个跨类型的只读目录层**，把各领域权威的状态投影成统一身份，不复制数据 | — |

### 1.2 插件运行时与隔离

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 已实现 | 发现（`<userData>/plugins/<id>/`）、Zod 校验、Worker 启停、`PolicyBroker` P0–P5、`pet:control` Broker、崩溃标 `crashed` | `plugin-host.ts`、`v2-sandbox-skills.ts` |
| 验证等级 | `[SIMULATION]` + `[E2E-HOST]`（单测只断言 `process.env` 不泄漏） | `v2-sandbox-skills.spec.ts:76-135` |
| **与 DONE 口径不符** | `REQ-SEC-01` 验收条「不可信插件无法…随意写文件」；源码里插件在 Worker 内可 `import 'node:fs'`、`'node:child_process'`、`'node:net'`、`process.dlopen` | `TRACEABILITY.md:42` vs `SANDBOX_BOOTSTRAP_CODE` |
| 真实缺口 | ① 无 Node 权限模型、无进程边界、无网络隔离；② 扩展点只校验不消费（7 个全未挂载）；③ 审计只在 500 条内存环形缓冲，`auditLog()` 零调用方；④ 崩溃不自动重启；⑤ 停用任一插件清空全部审批；句柄 `invoke` 绕过审批；⑥ UI 的扩展点表与契约不一致；`trustLevel / sandboxStatus / restarts` 下发了但不显示 | `plugin-host.ts:227-231,287,330`、`plugins-panel.tsx:45,52-60` |
| 判断 | 不信任第三方插件的执行，**当前不具备承接条件**。要么加强为真进程边界，要么生态中心如实标「仅内置可信」 | — |

### 1.3 MCP（双向）

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 已实现 | `WhaleMcpClient`（Streamable HTTP + STDIO，`initialize/listTools/callTool/listResources/readResource/listPrompts/getPrompt/close`）；Envoy 只读适配（`envoy_read` 白名单、realpath 授权目录、进程组回收） | `mcp-bridge.ts:52-190`、`mcp-envoy.ts` |
| 只有契约 | `WhaleMcpServer`：token + scope 鉴权、递归脱敏、`TOOL_SCOPES` 6 工具——**从未被实例化**，无 stdio/HTTP 监听入口 | `mcp-bridge.ts:212-332`；grep `new WhaleMcpServer(` 为空 |
| 真实缺口 | ① Client 无工具级权限与审计，任何工具可 `callTool`；② `McpServerConfig` 无持久化、无 UI，唯一实例是 Envoy 写死配置；③ Server 未接线 = 鲸屿无法把能力提供给外部 Harness（Blueprint 04 §2「MCP Server」整节未落）；④ 无版本协商记录、无超时/取消的统一口径 | — |
| 判断 | Blueprint 04 的「MCP 双向」目前是 **1.2 向**：Client 通了但无治理，Server 为零 | — |

### 1.4 Skills

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 已实现 | `parseSkillMarkdown`（frontmatter 7 字段）、`scanSkillSafety`、`SkillRegistry`（discover/list/search/enable/disable/setScope/uninstall） | `v2-sandbox-skills.ts:498-642` |
| **生产路径为零** | 全仓无 `skills/` 目录、无任何 `SKILL.md`；`SkillRegistry` / `parseSkillMarkdown` / `scanSkillSafety` **零调用方**（无 IPC、无 UI） | grep 全仓为空 |
| 真实缺口 | ① 安全扫描只两条正则、只扫 `SKILL.md` 正文，**不扫 `scripts/` 内容**；② scope 写死 `'global'`、只改内存不落盘；无任何代码按 scope 过滤；③ 无「按需加载」机制（Blueprint 04 §3 的 Registry 能力：安装/卸载/更新/版本锁定/搜索/依赖检查/兼容性——全部未落）；④ LLM 规划器读不到任何 Skill | — |
| 判断 | Skill 是**从零起**。好在它是纯文档 + 扫描 + 注册，不涉及运行时隔离，是最快能看到产品价值的切入面 | — |

### 1.5 Harness 与任务编排

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 已实现 | 7 个预设（2 个 `real-device-verified`、5 个 `adapter-only`）；ACP 握手；`session/request_permission` Y/A/N 审批 | `providers.ts:20-91`、`acp-client.ts:110,231-236`、`harness.ts:89` |
| 真实缺口 | ① `startPreset` 对所有预设一律 `new AcpAgent` → 4 个 `cli-exec` 预设点「启动」走错通道；② `executeHarnessTask`、`probeCommand` 零调用方；③ 线程只有 `session/new`，无 list/load；**无 checkpoint、无回放、无委派**（ROADMAP:89 写了）；④ 每个 preset 单实例、固定用最后一个 session；⑤ `verifiedStatus / protocol / integrationLevel` IPC 不下发，UI 看不到验证等级；⑥ **专业 Worker 编排（研究/知识/创作/开发）为零** | `harness.ts:40-64`、`agent-host.ts:25` |
| 判断 | Harness 现在是「能连、能聊、能批」，离「把工作交给外部 Agent 并收回产物」还差任务模型 | — |

### 1.6 Provider

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 已实现 | LLM 13 预设 + 自定义；语音 11 类（每类 `probe()` + `synthesize()`）；生图描述符；Agent 7 预设；额度探针 4 家 | 各包 `presets.ts` / `providers.ts` |
| 真实缺口 | ① **无统一注册表**，四类各管各的；② `VoiceProviderKind` 里的 `mcode-cli` 无实现类；③ 生图描述符由渲染层每次上送、无持久化目录；④ TTS 凭据在 LLM 预设里只有 `local-gpt-sovits` 一条，MiniMax/MiMo TTS 无对应 vault 条目；⑤ 额度探针只有 4 家（cc-switch 的路由表覆盖 16 家）；⑥ 凭据两套（`provider-vault.json` + runtime-core `SecretVaultPort`）；⑦ 四协议流式工具调用互译未落（magpie 的核心价值） | — |
| 判断 | Provider 是**最成熟**的一域，缺的是「统一视图 + 补齐探针 + 一套凭据」 | — |

### 1.7 游戏 Mod 管理

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 已实现 | `scanModsDir / setModEnabled / installModFromDirectory`；联机双端 Mod 兼容预检；Avatar Mod 一键装/升/卸 | `stardew-mods/src/`、`coop-runtime.ts:46`、`stardew-avatar-host.ts:344-372` |
| 真实缺口 | ① **无 uninstall、update、rollback**（通用 Mod）；② `StardewModInfo` 无来源、commit、哈希、许可证、依赖、冲突；③ `enabled` 只表示文件名状态，实际加载靠 `/settings` 探测，UI 不区分「已启用」与「已加载」；④ BWF 三份补丁基于上游 1.1.27，**版本钉死与补丁指纹校验所在工单 `T-M6-66` 为 `SKIPPED`**；⑤ Avatar 升级判定 = 版本字符串不等，`cpSync` 直接覆盖，无备份无回滚；⑥ `mods/stardew-mcp-mod/` 只有 README「未开工」；⑦ `services/dst-bridge-sidecar` 无 `build` 脚本但 UI 提示用户运行它；⑧ Terraria/DST 安装是手工的，只有探测 | `ROADMAP.md:245`、`coop-panel.tsx:643`、`stardew-mcp-mod/README.md:3` |
| 判断 | Mod 管理目前是「扫描 + 开关 + ZIP 安装」，离「安装编排 / 版本锁定 / 回滚」差完整的一层 | — |

### 1.8 资产与动作库

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 已实现 | `AssetRegistryV2`（不可变快照 + SHA-256 + 回滚 + 清源导出，9 类资产、十态流水线）；三种渲染器（WebM / Spritesheet / PoseSkin）；11 个语义槽位 | `asset-registry-v2.ts`、`pet-renderer/src/` |
| **登记为 0** | 本机 `registry.json` 不存在、`snapshots/` 为空；`registerVersion` 唯一非测试调用方是 IPC `v2:asset-register`，**渲染层无任何 UI 调用点**；回滚/核验/导出在 UI 里无入口 | `v2-kernel-host.ts:2129-2172`、`bridge.ts:1070` |
| 2GB 素材在管辖外 | aboutme 1.99 GB + crosspet 91 MB 由 `pet-packs.ts` 运行时直接生成 manifest，不落快照、不在 `exportCleanBundle` 拦截范围；Gate 2 扫描器**整树跳过 `assets/pet-packs`** | `license-scanner.mjs:30` |
| **114 个动作只有约 37 个会播** | 75 条氛围动作在 webm 渲染器下恒回落 idle（`previewActionFor` 只查 `manifest.actions`，而氛围池按定义不在槽位里）；`睡觉-开始/起来` 权重 0；`walk` 无自动触发器；`sing_stage` 无自动触发 | `pet-stage/main.ts:1993-1995,2006-2013`、`manifest.json:712-723` |
| 其他缺口 | aboutme 9 包 `sleep_mute` 全空（`SLOT_RULES` 无 `/睡觉/`）；480 条 m4a 中 170 条无 `audio` 引用；4 包缺 `facing/moving`；两套键集不一致的 `EMOTION_ACTION_MAP`（一套无调用方）；口型用 `game_focus` 冒充；manifest 无触发条件、无时长字段；`live2d` 只在枚举里 | `aboutme-pets.ts:108-120,254,269`、`tts-router.ts:21-27` vs `emotion-map.ts:19-25`、`main.ts:1075` |
| 台账问题 | NOTICES 4 个登记落点路径不存在；版本过期（zod/electron）；漏登记 3 个依赖；scope 用词 3 个非源码枚举值；`assets/pet-packs/README.md:18` 仍写 aboutme「MIT」 | — |
| 判断 | 资产域**实现最重、落地最轻**。最紧迫的不是做新功能，是把已有 2GB 素材纳入登记、把 75 条已付费（随包）的动作放出来 | — |

### 1.9 游戏执行可靠性（P4-01 当前主线）

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| **回执无效果语义** | `classifyStardewReceipt` 五条分支，空文本直接 `COMPLETED`；`ReceiptClassification` 只有 `{status, summary}`；summary 是文本前 300 字 | `adapter.ts:101-120,21-24` |
| **COMPLETED 清空失败记忆** | 任何 `COMPLETED` → `lastFailSignature=null` | `llm-planner.ts:167` |
| **自治循环不回读** | `AutodriveRunner.loop`：`lock.execute → classifyReceipt → observeReceipt → 发事件`，动作后无 `get_state` 比对 | `autodrive.ts:610-632` |
| 唯一效果核验在旁路 | `KnowledgeHost.execute` 前后各读一次 `get_state`，`suspicious = COMPLETED && !stateChanged` → 降 `UNCERTAIN`；但只放行 4 个工具、只走一条 IPC | `knowledge-host.ts:20,186-188` |
| 批量操作无结构 | 无「本次完成 / 之前已满足 / 失败 / 待核查 / 尚未处理」 | 全仓零命中 |
| 取消 | `ActionLock.cancel` 发一次 `cancel_action` 后清锁；三份 BWF 补丁均不涉及 cancel/token/generation；`emergencyStop`/`pauseAi` **不推送 `playerInControl`**；世代校验只拦入站指令不拦在飞动作；星露谷是三游戏中唯一无游戏线程侧取消协议的 | `action-lock.ts:65-81`、`autodrive.ts:210-224`、对照 `terraria-bridge/ActionController.cs:132-149` |
| 控制语义 | 13 项 `parseControlCommand` 生产代码零调用者 | `control-lease.ts:256` |
| 保存 | 源码零 `SaveGameInfo`/`DaysPlayed`；睡眠成功只靠下一轮文本日键变化；`DayPlanStore` 不持久化、重启即失 | `llm-planner.ts:232-237`、`day-plan.ts` |
| 卡死 | 运行时哨兵仅按时钟；`COMPLETED` 空结果不进任何计数；验收期 `StuckDetector` 只统计 `FAILED/ERROR/TIMEOUT` | `action-lock.ts:87-113`、`autodrive.ts:636-660`、`stuck-detector.ts:84` |
| **自家先例未复用** | `mods/terraria-bridge/ActionController.cs:297`「无世界变更可断言 → 如实 UNCERTAIN 而非假报 COMPLETED」；取消记 `UNCERTAIN/CANCELLED_BY_HOST`；局部卡死哨兵 | — |
| 判断 | 这是**整个融合工程里投入产出比最高的一处**：效果语义的先例仓库里已有，把它搬到星露谷链路即可止住提示层补丁 | — |

### 1.10 游戏知识

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 已实现 | 12 篇 Markdown（Stardew Wiki 抓取，frontmatter 含 source + contentSha1）；`GuideLibrary` 按 `##`/`###` 切节；版本/Mod 兼容降权；按需索引 ≤800 字 + 伪工具 `read_guide`（每轮 ≤2 次）；`GameKnowledgeItem` 四态生命周期（04A–D） | `guide-library.ts`、`knowledge-evidence.ts` |
| 真实缺口 | ① **无结构化 schema**：作物/价格/生长周期/季节/鱼/地点/NPC/生日/节日/收集包/动物/加工/营业时间全部是散文；② 营业时间**硬编码**在 `state-hints.ts:40-41`；③ 无「当前存档事实优先于原版数据」的代码级机制，只有提示词声明；④ 无地图/出口的结构化查询（只有运行时 `get_state` 的「本地出口」段）；⑤ 采集器注释写「7 专题」实际 12 篇 | — |
| 外部先例 | `stardew-valley-assistant`：数据全来自游戏原始 Data XNB + 本地化字符串表，装了 Mod 时优先导出；作物 15 字段、鱼含季节/时间段/天气/离岸距离、NPC 含生日/喜好 | `crates/sdv-game-data/src/*.rs` |
| 判断 | 知识是 **Stardew Pack 里最独立、风险最低**的一块：不碰游戏控制、不碰 LLM，纯数据 + MCP | — |

### 1.11 管理 UI

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 已实现 | Tidepaper v3.1 六组 IA；插件页（外部插件 + 内置目录开关）；Mod 页（名称/版本/类型/启停/ZIP 安装）；Harness 页（预设卡/对话流/审批卡）；Provider 页（Master-Detail/凭据/余额）；角色包商店 | `sidebar.tsx:27-67`、各 panel |
| 真实缺口 | ① 「治理」分组为空；无「生态」「能力中心」概念；② Mod 与 Terraria/DST 藏在「游戏共玩」子页签；③ `plugins-panel` 的 `PLUGIN_CATALOG` 把内置页面叫「插件」，开关只控制侧栏可见性；④ **回滚无任何 UI**；许可证只有角色包商店一句固定文案；来源只有 Provider 的 env/keychain；⑤ `trustLevel / sandboxStatus / restarts / verifiedStatus / protocol / integrationLevel` 都不下发或不显示；⑥ 资产库页在原型里有（`assets.html`），运行态无入口 | — |
| 判断 | IA 不需要重排。生态中心 = 把「能力」组三个页面收拢为一个带页签的入口 + 把治理组填上 | — |

---

## 2. 差距汇总表

| # | 能力域 | 鲸屿现状 | 最高证据等级 | 缺口性质 | 阻塞首个垂直切片？ |
| --- | --- | --- | --- | --- | --- |
| 1 | 生态目录与组件身份 | 各域独立 manifest，五套许可枚举 | `[SIMULATION]` | 缺统一只读目录层 | **是** |
| 2 | 插件运行时与隔离 | Worker + Broker，无 OS 边界 | `[E2E-HOST]` | 安全边界 + 扩展点未消费 | 否（切片内只登记内置） |
| 3 | MCP | Client 通、Server 零 | `[SIMULATION]` | Server 接线 + 工具级治理 | **是**（知识 MCP 要走 Server） |
| 4 | Skills | 库在、目录为零、调用为零 | `[SIMULATION]` | 从零起 | **是** |
| 5 | Harness 与任务编排 | 能连能批，无任务模型 | `[REAL-DEVICE]`（2/7） | 任务/线程/checkpoint/Worker | 否 |
| 6 | Provider | 四类各管各的，最成熟 | `[REAL-DEVICE]`（部分） | 统一视图 + 探针补齐 | 否 |
| 7 | 游戏 Mod 管理 | 扫描 + 开关 + ZIP | `[REAL-DEVICE]` | 版本锁定 / 回滚 / 加载状态 | **是**（BWF 补丁栈） |
| 8 | 资产与动作库 | 实现重、登记 0、114→37 | `[E2E-HOST]` | 登记接线 + 氛围动作放行 | 否（Companion Pack） |
| 9 | 游戏执行可靠性 | 回执无效果语义（两季验收已于 2026-11-28 14:02 达成：秋 1 日 06:50、56 游戏日、3075 次动作） | `[REAL-DEVICE]`（夏 26 / 夏 27 现场） | **执行层根因** | **是**（最高优先） |
| 10 | 游戏知识 | 12 篇散文 | `[SIMULATION]` | 结构化数据 + MCP | **是** |
| 11 | 管理 UI | 六组 IA，治理空 | `[E2E-HOST]` | 入口收拢 + 状态如实展示 | **是** |

---

## 3. 哪些差距不该现在补

| 不该现在做 | 原因 |
| --- | --- |
| 公开在线市场 / 外部仓库 | 核心能力尚未真实稳定；先把本地目录与受信任来源做实 |
| 不信任第三方插件的执行 | 当前 Worker 无 OS 边界；先如实标「仅内置可信」，加强隔离单独立项 |
| 多游戏全面解冻（Terraria / DST 真机） | owner 决策「先把一个桌宠走通」；两条线只做契约与诊断，不抢 P4-01 |
| 人机共玩 / 分屏 | owner 暂缓 |
| 外部渠道桥接（私信等） | 不在 ADR-006 授权范围 |
| dyhub 采集内核接入 | 与 `P3-04J` §6 R3/R4 冲突，需 owner 决策 |
| 记忆 Provider（Letta/Mem0/Graphiti） | 默认不引入竞争性记忆数据库 |
| Live2D 渲染 | ADR-005：排在 VRM 之后，不阻塞 |
