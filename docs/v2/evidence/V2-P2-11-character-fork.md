# V2-P2-11T · 内置角色 fork 为可写副本 —— 用小鲸真实资产走通注册链

> 日期：2026-11-29 ｜ 状态：`IMPLEMENTED_UNVERIFIED` ｜ 工单：ROADMAP `V2-P2-11T`
> **Owner 路线决定（2026-11-29）**：「先用小鲸这一个角色走通再说」→ Gemini 娘线**冻结保留**、标「已实现·暂缓」、移出活跃清单；本切片是小鲸路线下的第一刀。

---

## 1. 为什么是这一刀（背景）

两条诚实的边界卡着整条链：

- **11J 的诚实边界①**：「**未用小星真实资产**（E2E 用 ffmpeg 合成素材，小星 114 份 WebM 仍未产出）」
- **11K 的诚实边界**：「内置角色仍不能注册动作（需先在创作中心克隆/创建自定义角色）」

根因是同一条：**内置角色的清单随包只读**（`character-registry.ts` 里同名随包清单优先于 userData 版本）→ 往内置角色注册的动作**不会被播**；而仓内其实**已经有 114 份真实 WebM** —— 随包小鲸（dsh-pet 大肥鱼形象，CC BY-NC-SA 4.0）：

| 项 | 小鲸（随包） | 小星（Astral Gemini） |
| --- | --- | --- |
| 真实素材 | **磁盘已有 114 份 WebM**（VP9-Alpha 640×360/24fps） | **0 份**，全靠外部平台生成 |
| manifest | 11 个 actionState / 39 个 clip + `ambientPool` **75 个** | 114 项动作清单（`DRAFT_AWAITING_OWNER_RATIFICATION`） |
| 授权 | CC BY-NC-SA 4.0 → `DEV_ONLY_NON_COMMERCIAL`（禁商用） | 权利人授权未取得 + Gemini 名称商标未审 |
| 消耗额度 | **零** | 需豆包/即梦账号 + 额度 + 成本 |

两边的「114」是巧合但来源不同（小鲸 = 114 份**已存在的视频**；小星 = 114 项**待生成清单**）。11F 起草小星清单时，「114」这个数字本身就取自 dsh-pet 的这 114 份存量资产。

**于是本切片的目标很明确**：用**真实随包资产**把「复制 → 清单可写 → 注册 → 桌宠真的在播」这条链走一遍，**不生成、不烧任何平台额度、不需要权利授权**。

---

## 2. 采用什么 / 不采用什么 / 为什么 / 回退方案

### 采用

1. **新增 `forkBuiltinCharacter` 纯函数**（`pet-action-registration.ts`）：把内置角色的清单复制到 userData 下的新角色 → `userData/pet-characters/<newId>/manifest.json` + `userData/pet-characters/<newId>.json`（`PetCharacterSchema`，`builtin: false`）。
2. **★ 素材零复制**：副本清单里的 `webmPath` **保持 `assets/...` 前缀**。渲染层 `pet-stage/main.ts:610` 会把 `assets/` 前缀改写成 `./assets/...`（相对 `pet-stage.html`），指向的仍是**随包素材** → **114 份 WebM 一个字节都不复制**：不占磁盘、不复制一份许可面、不产生两份素材真值。
3. **氛围池提升为正式动作位**：随包清单的 `ambientPool` 里 75 个 clip **磁盘上有真素材却没有正式动作位**（只能被空闲随机链抽到）。fork 时把它们提升成一个正式槽位 `ambient_pool` → 可被**明确寻址**（`listRegisteredActionClips` 可见、按 clipId 可反查 actionState、剧本可引用）。**既有 11 个槽位的语义与挑选概率完全不变**（只新增，不改既有）。
4. **契约新增一个槽位值**：`PetActionStateSchema` 增 `'ambient_pool'`（**向后兼容**：既有 11 个值语义与概率逐位不变；仓内无对该枚举的穷举 `switch`，扩展无涟漪）。
5. **IPC 三处接线**：主进程 `pet:character-fork` + preload 通道 + bridge 类型 + 工坊「视频动作注册」页签的**「克隆为可写副本」区块**（只在内置角色下出现）。
6. **本地 Zod 视图契约**（不上 shared-protocol）：与 11K 同口径 —— 该载荷只在「本仓 Electron 主进程 ↔ 中控台渲染层」之间流动，不出进程、不进 JSON Schema。**真正跨语言的事实源是角色清单本身**（`PetAvatarManifestSchema`，写在 shared-protocol），fork 产物会用它**校验后再落盘**。

### 不采用

- **不改 `cloneBuiltinCharacter`**（`custom-character.ts`）：它属于**另一套角色体系**（CrossPet 图片姿态，`pet-characters/<id>/character.json`），与 webm-alpha 角色无关；改它会污染两条体系。
- **不复制 114 份 WebM 到 userData**：副本要的是「**清单可写**」，不是「素材独立」；复制会引入重复资产、双份许可面与磁盘占用。
- **不把氛围 clip 塞进既有槽位**：氛围 category（玩 15 / 小动作 25 / 吃 19 / 余额 6 / 时节 10）与既有槽位语义不匹配，硬塞会**稀释既有槽位的挑选概率**（例如「吃」19 个塞进 `eat_rice` 会把原 6 个挤到 24%）。
- **不擅自给提升的 clip 加片段级禁镜像**：镜像策略由**角色级一票否决**决定（AND 语义，11B）。随包小鲸顶层**没有** `mirrorAllowed`（大肥鱼不是异色瞳角色，镜像不违反它的身份锁）→ fork 不改变这一事实。
- **不自动切换角色**：切换是 Owner 的明确动作，fork 后只提示「请在角色列表切换到该副本」。

### 回退方案

fork 产物**全在 userData**，随包素材与随包 manifest **零改动**。回退 = 删掉 `userData/pet-characters/<newId>/` 与 `userData/pet-characters/<newId>.json` 两处即可；代码侧回退 = 撤掉本切片的 7 个业务源码文件改动（`PetActionStateSchema` 多出的枚举值向后兼容，不撤也不影响既有行为）。

---

## 3. 实测证据（数字与终端输出一致）

### 3.1 单测

| 文件 | 用例数 | 说明 |
| --- | --- | --- |
| `apps/desktop-host/src/main/pet-action-registration.spec.ts` | **18/18** | 11J 原有 11 + **11T 新增 7** |
| `apps/desktop-host/src/main/pet-action-host.spec.ts` | **4/4** | 11K 既有，未回归（通道数断言已随本切片更新为 7 条） |
| `media.spec` + `platform-ledger-model.spec` + `shared-protocol/index.spec` | **53/53** | 11 系列其它单测，未回归 |

11T 新增 7 例覆盖的不变量：

1. **用真实随包小鲸清单 fork** → 12 个动作槽位（11 既有 + `ambient_pool`）/ 75 个提升片段 / **114 份唯一素材**；既有 11 槽位原样继承；`ambientPool` 仍保留 75 条（空闲随机播行为不变）
2. **素材零复制** → 全部 114 份的 `webmPath` 仍以 `assets/blue-whale-maid/` 开头；userData 下**不产生** `assets/` 目录
3. **读取列表去重** → `listRegisteredActionClips` 返回 **114 条**（唯一 clipId 114 个）；提升的 75 条以 `placement='slot'` 列出
4. **提升时补齐契约缺省字段** → `loop=false` / `kind='ONE_SHOT'` / 权重落在 0..1；**片段级 `mirrorAllowed` 保持 undefined**（镜像策略交给角色级）；**权重线性换算**逐条核对（氛围权重 W → 槽位权重 W/100）
5. **角色元数据** → `builtin=false` / `manifestPath` 为绝对路径 / `licenseScope` 继承 `DEV_ONLY_NON_COMMERCIAL` / 副本清单**过真实契约**
6. **不覆盖已有角色** → 同 id 再 fork 报错，且**已有清单逐字节不变**
7. **非法输入如实报错** → 非法 id / 与内置同名 / 非内置角色 / 素材根不存在；且**失败不留半成品**（清单与元数据都不落盘）

### 3.2 `[E2E-HOST]` 真实 app E2E

`apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **9/9 全绿**（11K/L 既有 7 + **11T 新增 2**）：

**用例 1 · 内置角色 fork 为可写副本**（真实 Electron，读真实 DOM 与真实主进程状态）：

- 打开工坊 → 视频动作注册页签 → 选中内置角色「小鲸」→ 出现「克隆为可写副本」区块 → 填 id `e2e-whale-fork` → 提交 → 结果行显示「**12 个动作槽位 / 114 个片段 / 75 个氛围片段**」
- `characterList()` 里出现该副本且 **`builtin=false`**
- `characterManifest(副本)` → `petId = e2e-whale-fork`；**12** 个 actionState；`ambient_pool` 槽位 **75** 个 clip；**唯一 clipId 114 个**；**每一条** `webmPath` 都以 `assets/blue-whale-maid/` 开头（= 零复制）
- `characterSelect(副本)` 成功 → 桌宠窗口的**真实 `<video>`** 元素 `readyState >= 2` 且 `src` 含 `assets/blue-whale-maid/`（**真实随包素材真的在播**，不是内部状态冒充）

**用例 2 · 副本清单可写**：在副本上走 11K 既有注册链注册一条新动作 → 主进程清单里该条**真的存在**且 `placement='slot'`、`webmPath` 以 **`file://`** 开头（与随包相对路径**不同** → 证明写的是副本而不是随包）；其余 113 条随包素材**仍保持相对路径未被改动**。

### 3.3 类型与边界

`pnpm typecheck` 零错误（`tsc -b`）；`pnpm lint:deps` 零违规；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；`pnpm verify:gate` **8 过 / 0 跳过 / 0 待接线**。

---

## 4. 本轮踩到的真问题（全部如实记录）

1. **`PetActionState` 是枚举不是自由字符串** —— 一开始打算用 `ambient_pool` 这个新槽位，`tsc` 直接报 TS2322 并列出 11 个合法值。**这暴露了「氛围 clip 塞进既有槽位」的方案不可行**（会稀释既有槽位概率）→ 改为**契约新增一个枚举值**（向后兼容，仓内无穷举 `switch`）。
2. **随包小鲸顶层没有 `mirrorAllowed`** —— 我原本假设「大肥鱼也是禁镜像的」，单测直接打脸：大肥鱼不是异色瞳角色，镜像不违反它的身份锁。→ 改为**不擅自加片段级禁镜像**，镜像策略完全交给角色级一票否决（AND 语义）。**这是「如实继承」而不是「一刀切禁镜像」的典型。**
3. **提升的 clip 在槽位与氛围池各有一份引用 → 计数翻倍（189 vs 114）** —— 这是**真实设计缺陷**不是笔误。处置：**保留两份引用**（否则会改变小鲸「空闲随机播」的行为，副本不该比内置差），但**读取列表去重**（同一 clipId 只列一次，placement 以 slot 为准）+ **计数按唯一 clipId 统计**。副作用：清单里有 189 条引用指向 114 份素材 —— 属「同一素材的两个用途」，**不是新旧双写状态**。
4. **`characterManifest` 原本只在 `petStage` 分组** —— 中控台（director）调不到 → 给 `directorBridge` 补了同名通道（读的是同一个 `pet:character-manifest` IPC，**不新增主进程通道**）。
5. **fork 后副本角色没出现在角色条上** —— 副本**已经在**主进程角色注册表里（`characterList()` 断言通过），但渲染层的角色列表是 App 启动时拉的 → fork 成功后必须派发 `pet:characters-changed` 事件让上层重拉（与 `creator-center` 的 `onReloaded` 同一机制）。
6. **`cloneBuiltinCharacter` 克隆不出带 WebM 清单的角色** —— 这是 11K 就记录过的老坑，本轮**再次确认了根因**（硬编码 `/^crosspet-(.+)$/` 白名单 + 只复制图片与 `character.json`）→ 本切片**另开一条 webm 角色的 fork 路径**，不去污染 CrossPet 那套。

---

## 5. 诚实边界（本切片**没有**做到的事）

1. **副本不是素材快照**：清单里的 `webmPath` 指向随包 assets → 随包素材升级后副本会跟着变。这与 11J「注册进来的片段是快照语义」（绝对 `file://` URL + AssetRegistryV2 版本快照）是**两条不同语义**，各自成立，不要混为一谈。
2. **副本不是完整独立角色**：只复制了清单与元数据，**没有**复制 114 份 WebM、没有复制人设/音色绑定之外的运行时状态。
3. **`ambient_pool` 槽位不会被自动触发**：persona-brain 的动作意图只发既有的 11 个状态，**不会**发 `ambient_pool` → 这些片段现在是「**可寻址**」但要等「手动播放某个 clip」的入口（下一刀）才能被明确触发。**空闲随机播仍然照常**（走原 `ambientPool`）。
4. **权利边界不变**：随包小鲸是 CC BY-NC-SA 4.0 → 副本继承 `DEV_ONLY_NON_COMMERCIAL`，商用/直播/再分发三开关仍 **false**，UI **不提供**放开入口。**不得进入商业发行包。**
5. **页面人眼观感未验收**：本轮只验功能与状态，**没人眼看**这屏好不好用。
6. **Gemini 娘线本轮零改动**：11F/11I/11M/11N/11O/11P/11Q/11R 的代码与文档**原样保留**，状态改为「已实现·暂缓」（见 §6）。**19 项动作清单仍未决**（`DRAFT_AWAITING_OWNER_RATIFICATION` 不变）—— 冻结 ≠ 放弃，重启条件写在 §6。
7. **本仓仍从未查过任何平台的免费额度**，视频生成 Provider 仍未指定，权利人授权仍未取得，Gemini 名称商标审查仍未做。

---

## 6. Gemini 娘线的冻结口径（Owner 2026-11-29 决定）

**决定**：「先用小鲸这一个角色走通再说」→ Gemini 娘线**冻结保留**，标「已实现·暂缓」，**移出活跃清单**。

| 项 | 冻结后的状态 | 重启条件 |
| --- | --- | --- |
| 11F 小星 114 项清单 | 已实现·暂缓（`status` 仍为 `DRAFT_AWAITING_OWNER_RATIFICATION`，**未假装冻结**） | Owner 重新决定做 Gemini 娘 |
| 11I 提示词导出 CLI | 已实现·暂缓（114 条 / 5 批次 / 6 参考图，可随时重跑） | 同上 |
| 11M 平台授权/额度台账 | 已实现·暂缓（四平台仍 `pending`） | Owner 核对平台条款与额度 |
| 11N 按动作出提示词面板 | 已实现·暂缓 | 同 11I |
| 11O 19 项确认稿 | 已实现·暂缓（**19 项仍全部未决**） | Owner 逐项拍板 |
| 11P/11Q/11R 闸门·作业单·文件名匹配 | 已实现·暂缓（工具链完好，小鲸路线暂不触发） | Owner 指定 Provider 后重启 |
| 视频生成 Provider | **未指定**（API/Local 仍零适配器） | Owner 指定 + 授权 + 首期预算 |
| 权利人授权 + Gemini 名称商标审查 | **未取得**（三开关恒 false） | 权利人授权到位 |
| 本地生成路线 | **未立项**（MLX/ComfyUI 未装、权重未下） | Owner 拍板承担成本 |

**冻结的含义**：代码、契约、文档、测试**一律保留**，不删不注释不假装完成；只是**不再把它列为当前活跃工单**，也不再往这条线追加投入。**未完成的事不会被标成完成。**
