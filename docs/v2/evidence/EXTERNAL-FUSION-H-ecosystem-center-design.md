# EXTERNAL-FUSION H · 生态与能力中心：契约与技术设计

> 日期：2026-11-28 · 鲸屿基准：`ab2fa22`（审计执行时；入库时主干已到 `eee5ba5`，写作期间继续到 `566c7d2`）· 性质：**设计文档，`[DOC-ONLY]`**。所有字段名为设计意图，最终以 `packages/shared-protocol` 落地的 Zod 为准。
> 输入：G 差距矩阵。配套：F 总账 · I 原子工单 · `design/tidepaper/ecosystem.html` 高保真原型。
> 参考与口径：cc-switch 的「写引擎 + Guarded 冲突拒绝」、tmodloader-mcp 的「心跳四态诊断」、stardew-ai-coop 的「观察过期」、awesome-codex-pet 的「三件套 + install-manifest」——**全部只借鉴思想，自写实现**。

---

## 1. 一句话定义

**生态与能力中心是一个跨类型的只读目录层 + 一个安装编排器。** 它把 PluginKit / SkillRegistry / MCP Bridge / ModManager / AssetRegistry / 四类 Provider 各自的权威状态投影成统一的组件身份，让用户在一个地方看见「我有什么、它从哪来、现在能不能用、能不能拿来公开用」，并在这个入口发起安装、更新、停用、回滚。

它**不是**：新的运行时、新的插件系统、新的资产数据库、新的游戏控制协议、新的权限引擎。

---

## 2. 不夺权的三条边界

| 边界 | 规则 | 落地方式 |
| --- | --- | --- |
| **状态只读** | 目录层不持有任何领域的运行状态。每次 `list()` 都向各域权威**实时取**（或订阅其事件后缓存，TTL 内标 `staleAt`） | `EcosystemCatalog` 的每个 source 适配器只实现 `snapshot(): ComponentProjection[]`，不暴露写接口 |
| **动作转发** | 启用/停用/安装/卸载/回滚一律**调用各域权威已有的方法**，目录层只做前置检查与结果记录 | `PluginLifecycle`、`SkillRegistry.setScope`、`ModManager.setModEnabled`、`AssetRegistryV2.rollbackAsset` … |
| **身份只编不造** | `componentId` 由 `(componentType, namespace, name)` 确定性派生；各域原有 id 保持不变，目录层只做映射 | `componentId = "${type}:${ns}:${name}"`，例如 `plugin:builtin:pet-stage`、`mod:stardew:BlindWhaleFarmer` |

**退路**：目录层是纯投影，任何时刻删掉它，各域照常运行。

---

## 3. 组件身份契约

### 3.1 `EcosystemComponentType`（8 类 + 2 组合）

```
'native'      内置能力（CharacterCore / LifeRuntime / MemoryGraph / ControlLease …）
'plugin'      插件
'mcp-server'  MCP 服务端（对外提供或对内接入）
'skill'       Agent Skill
'game-mod'    游戏 Mod（SMAPI / tModLoader / DST）
'provider'    模型 / 语音 / 生图 / 3D / 浏览器 / Harness / 直播平台 / 设备
'adapter'     游戏 / 平台 / 设备适配器
'asset-pack'  资产包（动作 / 立绘 / 音效 / 字体 / 场景 / 知识）
'capability-pack'  能力包（组合清单，见 §6）
'workflow'    可复用工作流（首批为空，预留）
```

### 3.2 `EcosystemComponent`（目录条目）

按「身份 / 来源 / 许可 / 兼容 / 关系 / 状态」六组组织。★ 标记的是**现有任何 manifest 都没有、必须新增**的字段；其余从各域投影。

**身份**

| 字段 | 类型 | 来源 |
| --- | --- | --- |
| `componentId` ★ | `string`（确定性派生） | 目录层 |
| `componentType` | `EcosystemComponentType` | 各域 |
| `name` / `displayName` | `string` | 各域 |
| `namespace` | `'whale' \| 'builtin' \| 'community' \| 'user' \| <反域>` | 各域或派生 |
| `version` | `string`（展示用原文） | 各域 |
| `description` | `string` | 各域 |

**来源**（回答「它从哪来」）

| 字段 | 类型 | 来源 |
| --- | --- | --- |
| `sourceType` ★ | `'bundled' \| 'built-in' \| 'local-dir' \| 'local-archive' \| 'git-release' \| 'git-commit' \| 'user-provided' \| 'external-engine' \| 'development'` | 新增 |
| `sourceRepository` | `string?`（`owner/repo`） | `AssetProvenance.repoOrUrl` / `AgentSkillManifest.source` / 新增 |
| `sourceCommit` ★ | `string?`（完整 SHA） | 新增（`SYNC-MANIFEST.json` 目前只有 `branch`） |
| `sourceRelease` | `string?`（tag / 版本） | 新增 |
| `sourceFiles` | `string[]`（仓库内相对路径） | `SYNC-MANIFEST` |
| `publisher` | `string` | 各域 `author` |
| `contentHash` | `string?`（SHA-256；`asset` 来自 `AssetVersionRecord`，其余新增） | 各域 |

**许可**（回答「能不能公开用」）

| 字段 | 类型 | 来源 |
| --- | --- | --- |
| `license` | `string`（SPDX 或原文标识） | 各域 |
| `licenseScope` ★ | 统一枚举（见 §3.3） | 新增；从现有五套枚举**映射**而非替换 |
| `licenseScopeSource` ★ | `'declared' \| 'inferred' \| 'unknown'` | 新增（区分「作者声明」与「我们从目录推的」） |
| `attribution` | `string?` | 各域 |
| `derivatives` ★ | `{ of: string[]; allowed: boolean }?` | 新增（生成式素材必须登记输入资产） |

**兼容**（回答「在这台机器上能不能用」）

| 字段 | 类型 | 来源 |
| --- | --- | --- |
| `hostCompatibility` ★ | `{ minHostVersion?: string; maxHostVersion?: string; manifestSchemaVersion?: string }` | 新增 |
| `platformCompatibility` | `{ darwin-arm64: 'yes' \| 'no' \| 'unverified'; darwin-x64: …; win32-x64: … }` | 新增；初始全部 `unverified`，逐项真机后置 `yes` |
| `runtimeRequirements` | `Array<{ kind: 'node' \| 'python' \| 'dotnet' \| 'smapi' \| 'tmodloader' \| 'dst' \| 'stardew' \| 'ffmpeg' \| 'external-engine'; id: string; versionRange?: string; satisfied: boolean; detail?: string }>` | 新增；由各域 `probe()` 填 `satisfied` |
| `gameVersionRange` | `string?` | Mod |

**关系**（回答「它和谁有关」）

| 字段 | 类型 | 来源 |
| --- | --- | --- |
| `dependencies` | `Array<{ componentId?: string; name: string; versionRange?: string; kind: 'required' \| 'optional'; resolved: boolean }>` | Skill 的字符串数组升级；其余新增 |
| `conflicts` ★ | `string[]`（`componentId`） | 新增 |
| `providedCapabilities` | `Array<{ kind: 'tool' \| 'extension' \| 'mcp-tool' \| 'action' \| 'asset-kind'; id: string; riskTier?: ToolRiskTier }>` | 插件 `extensions` + `tools`、MCP `tools/list`、Mod 动作 |
| `requiredPermissions` | `Array<{ resource: string; policy: PolicyLevel; riskTier?: ToolRiskTier }>` | 插件 `permissions`、Skill `declaredPermissions`、MCP scope |
| `supportedCharacters` ★ | `string[]`（`char_xiaojing` 等；空 = 全部） | 新增 |

**状态**（回答「现在怎么样」）——九个维度**分开存**，绝不合并成一个「启用」

| 字段 | 类型 | 来源 |
| --- | --- | --- |
| `catalogState` ★ | `'discovered' \| 'reviewed' \| 'rejected'` | 目录层 |
| `installState` ★ | `'not-installed' \| 'installing' \| 'installed' \| 'install-failed' \| 'uninstalling'` | 目录层（持久化到 SQLite） |
| `enabledScope` | `'global' \| 'character' \| 'task' \| 'disabled'` + `characterIds?: string[]` | 各域（插件 `plugin-settings.json`、Skill scope、Mod 文件名、`McpEndpoint.enabled`） |
| `processState` | `'not-running' \| 'starting' \| 'running' \| 'degraded' \| 'crashed' \| 'stopped'` | 各域 health |
| `connectionState` | `'disconnected' \| 'connecting' \| 'connected' \| 'auth-required' \| 'unreachable'` | MCP / Harness / 游戏桥 |
| `verification` ★ | `{ level: 'none' \| 'simulation' \| 'e2e-host' \| 'real-device' \| 'real-platform'; at?: string; note?: string }` | **新增**——证据分级首次进代码 |
| `permissionState` | `'none-declared' \| 'granted' \| 'partially-granted' \| 'denied' \| 'revoked'` | `PolicyBroker` |
| `assetLicenseState` | `'not-applicable' \| 'commercial-ok' \| 'attribution' \| 'dev-only' \| 'user-private' \| 'needs-authorization' \| 'unknown' \| 'prohibited'` | 从 `licenseScope` + 渠道派生 |
| `health` | `{ status: 'ok' \| 'warn' \| 'error' \| 'unknown'; summary?: string; lastProbeAt?: string; restarts?: number }` | 各域 |

### 3.3 许可范围：一套枚举，映射五套旧值

现有五套枚举**不删不改**（避免破坏 90%+ 覆盖的既有单测与跨语言生成）。目录层新增一个派生枚举，由各域适配器做映射：

| 目录层 `licenseScope` | 含义 | 映射自 |
| --- | --- | --- |
| `original-owned` | 鲸屿原创或已受让 | `SongLicenseScope.original_owned`、`sourceType: 'built-in'` 且无外部来源 |
| `commercial-ok` | 可商用、可再分发（MIT / Apache-2.0 / OFL / CC0 / CC-BY） | `COMMERCIAL_READY`、`COMMERCIAL_ALLOWED`、`licensed_commercial` |
| `redistribution-with-attribution` | 可再分发但须署名或同方式共享 | CC BY / CC BY-SA；`attribution` 非空 |
| `dev-only-non-commercial` | 仅本地开发测试 | `DEV_ONLY_NON_COMMERCIAL`、`dev_only_non_commercial`、`UNREGISTERED_DEV_ONLY` |
| `user-private` | 用户私人资产，不随软件分发 | `sourceType: 'user-provided'` |
| `needs-authorization` | 需额外授权才能进公开链路 | `REVIEW_REQUIRED`、`licensed_livestream` |
| `unknown` | 未声明 | `license === 'UNKNOWN'`、缺省 |
| `prohibited` | 禁止使用 | `unlicensed`、NOTICES ⛔ 行 |

### 3.4 验证等级进代码

证据分级目前只在文档里（`[SIMULATION]` / `[E2E-HOST]` / `[REAL-DEVICE]` / `[REAL-PLATFORM]`），代码零命中。生态中心的「UI 不伪造状态」要求它成为契约：

```
verification.level:
  'none'           未验证
  'simulation'     单测 / mock-harness
  'e2e-host'       真实 Electron，仿真外部服务
  'real-device'    真实游戏 / 硬件 / 本机 CLI
  'real-platform'  真实平台（抖音 / B 站 / OBS 开播）
```

规则：① 只升不降，由工单完工时写入；② UI 必须显示 `level` 与 `at`，`none` 与 `simulation` 不得渲染为「已验证」；③ 存量组件初始值由 I 文档的 ECO-03 工单按证据文档逐个回填。

---

## 4. 目录层架构

```
┌──────────────────────── renderer（Tidepaper v3.1）────────────────────────┐
│  能力 › 生态与能力中心：总览 / 能力库 / 已安装 / 资产 / 权限与审计 / 更新与恢复 │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ IPC（preload 白名单）
┌───────────────────────────────┴───────────────────────────────────────────┐
│ main: ecosystem-host.ts（薄）                                               │
│   EcosystemCatalog ── 聚合 ──▶ ComponentProjection[]                        │
│     ├ NativeSource        读 NAV_GROUPS / 内置能力清单（代码常量）            │
│     ├ PluginSource        读 createPluginHost().list() + PolicyBroker        │
│     ├ SkillSource         读 SkillRegistry.list()（需先接线，见 I）          │
│     ├ McpSource           读 WhaleMcpClient 已连接端 + McpServerConfig 表    │
│     ├ ModSource           读 modsHost.state() + /settings 探测               │
│     ├ ProviderSource      读四类预设 + probe() 结果                           │
│     ├ AdapterSource       读 GameAdapterRegistry + 已登记平台适配器          │
│     ├ AssetSource         读 AssetRegistryV2.listAssets() + 随包素材清单     │
│     └ PackSource          读 capability_packs 表                             │
│   InstallPlanner ── 依赖规划 / 版本锁定 / 冲突检测 ──▶ InstallPlan            │
│   InstallJournal ── 写 local-store（见 §7）                                  │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ 只读投影 + 动作转发
   PluginKit │ SkillRegistry │ MCP Bridge │ ModManager │ AssetRegistryV2 │ Providers
```

**落点**：`apps/desktop-host/src/main/ecosystem-host.ts`（宿主编排，薄）；领域逻辑进 `packages/shared-protocol/src/ecosystem.ts`（契约）与新建 `packages/ecosystem-catalog/`（纯函数：派生 id、合并投影、依赖规划、版本比较——可单测、无 Electron 依赖）。

**为什么不是塞进 `v2-kernel-host.ts`**：那个文件已 2300+ 行，且各域权威散落在 `index.ts` / `v2-kernel-host.ts` / `plugin-host.ts` 三处。目录层需要一个能拿到全量的装配点，单独成文件最干净，也让 `WhaleKernel` 不再膨胀（AGENTS §5.4）。

---

## 5. 各域投影规则（现状 → 目标）

| 域 | 现有权威 | 投影时要补的 | 不动什么 |
| --- | --- | --- | --- |
| native | `NAV_GROUPS`、各域实例 | 一份**代码内的内置能力清单**常量（id / 名称 / 提供的能力 / 权限 / 对应工单与验证等级） | 不新建运行时 |
| plugin | `createPluginHost()`、`PolicyBroker` | `trustLevel / sandboxStatus / restarts / lastError` 透传到 UI；`licenseScope`、`sourceType`、`contentHash` 需扩 `PluginManifestSchema`（**全部可选字段，带默认值**） | Worker、Broker、扩展点枚举 |
| skill | `SkillRegistry` | 先接线（当前零调用）：`<userData>/skills/` + 随包 `skills/` 两处 `discover()`；scope 落盘；`CONTRACT_SCHEMAS` 登记 | 扫描规则、`AgentSkillManifestSchema` |
| mcp | `WhaleMcpClient`、`WhaleMcpServer` | `McpServerConfig` 持久化到 SQLite；工具级授权表（发现 ≠ 授权）；Server 接线单独立项 | 传输、鉴权、脱敏 |
| mod | `modsHost`、`@workbench/stardew-mods` | `StardewModInfo` 扩 `sourceRepository / sourceCommit / contentHash / license`（可选）；区分 `enabled`（文件名）与 `loaded`（`/settings` 探测）；BWF 补丁栈指纹 | 扫描、改名启停、ZIP 安装 |
| provider | 四类预设 + `probe()` | 统一只读视图；`verifiedStatus` 统一为 §3.4 的 `verification`；补齐额度探针路由表 | 各自的 `probe()` / `synthesize()` |
| adapter | `GameAdapterRegistry` | 把三个已注册适配器投影出来；平台适配器（抖音 CDP 等）同样登记 | 注册机制 |
| asset | `AssetRegistryV2`、`pet-packs.ts` | **随包素材清单进登记**（当前 2GB 在管辖外）；`asset-pack` 类型把 `SYNC-MANIFEST.json` 的 `branch` 升级为 `commit` + 每包 `contentHash` | 快照、哈希、回滚 |
| pack | 新表 `capability_packs` | 见 §6 | — |

---

## 6. Capability Pack

### 6.1 定位

**可声明依赖的组合清单，不执行代码，不扩大权限。** 一个 pack 只做三件事：① 列出它需要的组件（带版本范围）；② 声明哪些是必须、哪些可选；③ 给出安装顺序。安装时 `InstallPlanner` 把它展开成对各个域权威的一串调用。

### 6.2 契约

```
CapabilityPackManifest {
  id: string                  // 'whale-stardew'
  name: string
  version: string
  description: string
  publisher: 'whale' | ...
  license: string
  requires: Array<{           // 必须；缺一则 pack 不可用
    componentType: EcosystemComponentType
    name: string
    versionRange?: string
    minVerification?: verification.level   // 例：知识 MCP 至少 'simulation'
  }>
  optional: Array<{ ...同上 }>
  conflicts: string[]
  entrypoints: {              // 装好后用户从哪进
    navTab?: string           // 'stardew'
    panel?: string
    skillIds?: string[]
  }
  verification: { level; at?; note? }   // pack 整体验证等级 = min(requires)
}
```

### 6.3 依赖与卸载规则

- **复用不复制**：pack 的 `requires` 指向 `componentId`；已存在的组件直接引用，不再装一份。
- **引用计数**：`capability_pack_refs(packId, componentId)`。卸载 pack 只解引用；`refCount === 0` 的组件才进入「可清理」候选，且需用户二次确认。
- **共享版本**：两个 pack 依赖同一组件但版本范围不相交 → `InstallPlanner` 报 `version-conflict`，不自动选。
- **权限不扩大**：pack 安装完成 ≠ 组件权限授予。每个组件的权限仍走各域自己的授予流程（插件 `PolicyBroker`、MCP 工具级授权表）。

### 6.4 首批三个 pack 的内容（只登记已存在的，缺的明说）

| pack | requires（已存在） | requires（缺口） | optional |
| --- | --- | --- | --- |
| **Whale Stardew Pack** | `adapter:whale:stardew`、`game-mod:stardew:BlindWhaleFarmer`（含三份补丁）、`game-mod:stardew:WhaleIsleAvatar`、`native:whale:llm-planner`、`native:whale:action-lock`、`native:whale:guide-library`、`asset-pack:whale:pixel-avatar` | **效果语义回执**（§1.9）、**取消协议**、**Stardew Knowledge MCP**、**9 个 Skill**、**BWF 补丁版本钉死** | `native:whale:knowledge-host`（04A–D，`IMPLEMENTED_UNVERIFIED`） |
| **Whale Knowledge Pack** | `native:whale:knowledge-host`、`native:whale:knowledge-evidence`、`mcp-server:envoy`（外部进程） | **知识页 UI**（04E）、**Video Understanding MCP**、3 个 Skill | `adapter:envoy` |
| **Whale Companion Pack** | `asset-pack:whale:blue-whale-maid`（114 webm）、`native:whale:webm-renderer`、`native:whale:pose-resolver`、`provider:whale:mimo-tts*`（3） | **动作池契约**、**氛围动作放行**（75 条）、**Agent 活动监控**、**Sprite/WebM 转换工具** | `asset-pack:aboutme:*`、`asset-pack:crosspet:*`（均 `dev-only-non-commercial`） |

---

## 7. 安装、更新与回滚

### 7.1 流程（13 步，每步落 journal）

```
发现清单 → 验证来源 → 解包隔离区 → 文件校验 → 许可登记 → 兼容性检查
→ 依赖规划 → 展示权限 → 用户确认 → 安装 → 运行前安全检查 → 实际健康探针 → 启用 → 记录结果
```

硬规则：

| # | 规则 | 来源 |
| --- | --- | --- |
| R1 | 第三方组件在发现、下载、解压阶段**不执行**任何脚本 | Blueprint 11 |
| R2 | 不从 `main`/`master` 自动拉取并运行；Git 来源必须钉到 commit SHA 或 release tag | 提示词 §18 |
| R3 | GitHub 星数、下载量**不进入** `trustLevel` 计算 | 提示词 §18 |
| R4 | 写引擎：`plan → stage（同目录临时文件，create_new）→ 首写字节备份 → 重读比对 hash → rename`；写前 hash 校验，文件被外部改过即 `conflict` 拒绝 | cc-switch 思想 |
| R5 | 涉及**新增执行权限**的升级必须重新获得授权（权限差非空 → 走完整审批） | 提示词 §18 |
| R6 | 不能热卸载的组件（游戏 Mod）明确提示需重启，并在重启后探测**实际加载结果**再置 `loaded` | 提示词 §42 |
| R7 | 安装失败回滚：journal 记录每步的逆操作；失败时按逆序执行，逆操作本身失败则标 `needs-manual-recovery` 并给出人话 | — |
| R8 | 卸载时「保留或清理用户数据」是两个显式选项，默认保留 | 提示词 §18 |

### 7.2 存储（`local-store`，`node:sqlite`，单权威）

新增四张表（沿用现有迁移机制，失败不留半表）：

| 表 | 用途 | 关键列 |
| --- | --- | --- |
| `ecosystem_install_journal` | 每次 install / update / uninstall / rollback 的逐步记录 | `operationId, componentId, kind, step, status, inverseJson, startedAt, finishedAt, error` |
| `ecosystem_component_state` | 目录层的持久部分 | `componentId PK, installState, catalogState, pinnedVersion, contentHash, verificationLevel, verificationAt, note, updatedAt` |
| `ecosystem_mcp_servers` | `McpServerConfig` 持久化 + 工具级授权 | `id PK, configJson, grantedToolsJson, verifiedAt` |
| `capability_packs` / `capability_pack_refs` | pack 清单与引用计数 | `packId PK, manifestJson, installedAt` / `packId, componentId, required, PK(packId, componentId)` |

### 7.3 健康探针（统一四态）

借鉴 tmodloader-mcp 的心跳四态，但语义换成鲸屿的：

```
'absent'    组件声明会运行，但没有进程 / 端点 / 文件
'stale'     有，但心跳超过阈值（MCP 30s、Harness 60s、游戏桥 15s）
'loading'   有且在握手 / 启动中（标题画面、Mod 加载、CLI 登录）
'armed'     就绪，可承接请求
```

每个 `Source` 适配器自己定义阈值与探测方式，目录层只消费 `probe(): Promise<HealthProbe>`。

---

## 8. 安全边界（如实版）

| 组件类型 | 当前可承接的信任级别 | 依据 |
| --- | --- | --- |
| native / adapter / asset-pack / capability-pack | `builtin-trusted` | 代码内置 |
| skill | `builtin-trusted` + **扫描**（当前只扫 `SKILL.md` 正文；I 文单 ECO-14 扩到 `scripts/`） | 纯文档 |
| game-mod | `builtin-trusted`（鲸屿自研）或 `user-pinned`（上游钉版本 + 指纹校验） | 运行在游戏进程内，不受宿主隔离 |
| provider | `builtin-trusted`（预设）或 `user-configured` | 只持有凭据 |
| mcp-server | `external-process`（独立进程，回环 + 令牌） | 不共享内存 |
| **plugin（第三方）** | **当前不具备承接条件** | Worker 内可 `import 'node:fs'` / `'node:child_process'` / `'node:net'`；`REQ-SEC-01` 的 DONE 口径需复核 |

因此生态中心 UI 对第三方插件必须：

1. 首批只登记 `builtin-trusted` 与 `user-pinned`，第三方插件显示「仅发现，不可启用——隔离加强工单未完成」；
2. 把 `REQ-SEC-01` 从 `DONE` 复核回 `IMPLEMENTED_UNVERIFIED`（在 I 文档里作为 ECO-02 的一项，**需 owner 确认**）；
3. 加强方案单独立项（三个候选，按成本递增）：① Node `--permission` 模型 + Worker 内置模块白名单；② 独立子进程 + 最小 env + 回环 Broker；③ OS 级沙箱（macOS `sandbox-exec` / Windows AppContainer）。本文不替 owner 选。

Skill / MCP 工具描述 / 第三方文档 / 网页**不能提升权限**——`PolicyBroker` 只认 manifest 声明与用户授予，这一条现有实现已满足，目录层不新增任何权限来源。

---

## 9. UI 信息架构

不新增一级导航。改动集中在「能力」组与「治理」组：

| 组 | 现有 | 调整后 |
| --- | --- | --- |
| 能力 | 模型与饭碗 / 插件 · MCP · 技能 / Harness 智能体 | **生态与能力中心**（新，收拢插件页与 MCP/Skill 视图）/ 模型与饭碗 / Harness 智能体 |
| 治理 | （空） | 权限与审计 / 设备与租约（已有实现，补入口）/ 更新与恢复 |

生态中心内六个页签：**总览 / 能力库 / 已安装 / 资产 / 权限与审计 / 更新与恢复**。全部数字由 `EcosystemCatalog.list()` 实时计算，无数据时显示空态与原因，不显示占位值。组件详情抽屉的必填区见提示词 §42，逐项对应 §3.2 的字段。

高保真原型：`design/tidepaper/ecosystem.html`（复用 `tokens.css` + `shell.js`，夜潮/五强调色可用）。

---

## 10. 需 owner 决策的点

| # | 决策 | 选项 | 我的建议 |
| --- | --- | --- | --- |
| D1 | 生态中心入口名称与位置 | A「生态与能力中心」放「能力」组首位（建议）/ B 沿用「插件 · MCP · 技能」改名 / C 新增一级「生态」 | **A**。符合 DESIGN-SYSTEM §6.2「不新增互相重复的一级导航」，且原型 `plugins.html` 已在此位 |
| D2 | `REQ-SEC-01` 状态 | A 复核回 `IMPLEMENTED_UNVERIFIED`（建议）/ B 维持 DONE 但改验收条 / C 立即启动隔离加强 | **A + 另立加强工单**。验收条与源码不符必须先如实 |
| D3 | 第三方插件加强方案 | ① Node 权限模型 / ② 子进程 / ③ OS 沙箱 | 先做 ①（成本最低、可单测），真机证明不够再上 ② |
| D4 | dyhub 采集内核 | A 仅借鉴事件协议、自写采集 / B 接入 dyhub 采集内核 | **A**。B 与 `P3-04J` §6 R3/R4 冲突 |
| D5 | 随包 NC 素材 | A 维持随包但全部进登记 + 清源导出覆盖 / B 立即撤出 / C 维持现状 | **A**。owner 已定「商用清源推后」，但登记不能推后——否则生态中心的资产页是空的 |
| D6 | ` MutantPilot` | 提供出处 / 从清单移除 | 若无出处，移除 |
