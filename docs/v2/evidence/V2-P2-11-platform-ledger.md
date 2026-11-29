# V2-P2-11M · 平台授权台账 + 免费额度台账 —— 把「能不能用、还剩多少」变成可留档的人工事实

- **工单**：`V2-P2-11M`（`V2-P2-11` 子切片，接在 11H 处理段 / 11I 导出 CLI / 11J 注册回滚 / 11K 注册页签 / 11L 处理段并入 UI 之后）
- **状态**：`IMPLEMENTED_UNVERIFIED`（代码 + 单测 + **`[E2E-HOST]` 真实 app E2E** 已完成；**真实平台条款与额度未人工核对**）
- **分支**：`feat/whale-isle-v2`
- **本轮改动文件（6 个业务源码 + 2 个测试 + 契约生成物）**：
  | 文件 | 性质 | 说明 |
  | --- | --- | --- |
  | `packages/shared-protocol/src/media.ts` | 修改 | 新增 3 条契约：平台授权结论 / 额度快照 / 台账条目 |
  | `packages/shared-protocol/src/registry.ts` | 修改 | 登记 3 条契约（`pnpm gen:contracts` → **133 → 136 契约 / 136 $defs**） |
  | `apps/desktop-host/src/renderer/director/pet-studio/platform-ledger-model.ts` | 新增 | 纯函数模型（决策与 UI 分离） |
  | `apps/desktop-host/src/renderer/director/pet-studio/platform-ledger-panel.tsx` | 新增 | 台账面板 UI |
  | `apps/desktop-host/src/renderer/director/pet-studio/index.tsx` | 修改 | 工坊第 6 页签「平台台账」+ 台账读/写 |
  | `apps/desktop-host/src/renderer/director/pet-studio/media-candidate-panel.tsx` | 修改 | 导入面板接入台账**旁证** |
  | `packages/shared-protocol/src/media.spec.ts` | 修改 | 契约单测 +5 例 |
  | `apps/desktop-host/src/renderer/director/pet-studio/platform-ledger-model.spec.ts` | 新增 | 模型单测 9 例 |
  | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` | 修改（3 → 4 例） | 新增台账 E2E（留档 + 重载持久化 + 旁证） |
  | `packages/shared-protocol/schema/*.json`、`services/audio-ai-worker/protocol_models.py` | 生成物 | 契约跨语言导出（已核验只含本切片 3 条契约） |

---

## 1. 背景：额度与授权此前**既不查也不记**

手动生产路线要反复消耗外部平台的免费额度，也要反复面对「这平台到底能不能商用/直播」。
但本仓此前对这两件事**零留档**：

- 额度无处可查——每次都得回平台页面重新看，看完就忘；
- 授权结论无处可查——`AssetProvenance` 只逐条记录**素材**的权利，**没有平台级**的「豆包的用户协议到底允许什么」；
- 更危险的是：本仓**既没有这些平台的授权查询接口**，而「批量注册账号 / 绕过限流 / 验证码 / 非授权接口」是明文红线——
  **任何「一键查额度」的实现都会踩红线**。

所以本切片的定位不是「让软件去查额度」，而是**把人工观察变成可留档、可追溯的事实**。

## 2. 决策声明

### 2.1 采用什么

| 决策 | 理由 |
| --- | --- |
| **额度只能人工观察后录入**，`source` 恒为 `manual_observation` | 本仓没有授权查询接口；额度**以账号实际页面为准**。契约层用 `z.literal` 把「冒充成 API 查询结果」直接判为非法。 |
| **额度契约复用 REQ-MOD-01 的既有形状**（`QuotaWindowMetric` / `QuotaBalanceMetric` / `QuotaAuthState`） | 仓内已有「四级诚实额度矩阵」的成熟形状，**不另造第二套额度契约**；也**不去改** `QuotaSourceTierSchema` 枚举（改了会涟漪到模型网关的额度矩阵 UI，收益不抵成本）。 |
| **台账存渲染层 Dexie（IndexedDB），不新开 SQLite 表、不加 IPC** | 平台台账是**中控台配置**（Owner 在中控台编辑），符合 AGENTS.md 的存储分工；省下 5 个文件、零跨进程耦合。 |
| **授权三开关默认全 false，且不提供一键放开入口** | 沿用 11K/11L 口径：放开需**权利人授权 + Gemini 名称商标审查**，是人工决策，不是 UI 能放的事。★ **Owner 决策（2026-11-29）：本项目不商用 → 权利人授权与 Gemini 名称商标审查均不再需要**；三开关**保持恒 `false`**（依据从「审批未做」换成「Owner 决定不商用」），且**不提供任何放开入口**。 |
| **缺授权 = 未核对**（契约层默认） | `MediaPlatformLedgerEntrySchema.authorization` 缺省即为「三开关全 false + 状态 pending」——新增平台不会因为漏填就变成「允许」。 |
| **未确认的额度快照不可作为决策依据** | `confirmed=false` 的快照在面板上标红（`额度未确认` 徽标）。 |
| **`pending` 状态下摘要必须说「未核对」** | 纯函数 `summarizeAuthorization` 在 pending 时只返回「条款尚未核对（不得当作允许）」，**不输出任何开关结论**。 |
| **台账在导入面板作旁证，不自动改写权利三开关** | 权利判断是人工环节；台账只提供「这个平台条款怎么写的」这一条参考信息。 |
| **契约先行** | 先在 `packages/shared-protocol/src/media.ts` 定义 → 登记 `registry.ts` → `pnpm gen:contracts`。 |

### 2.2 不采用什么

| 不采用 | 理由 |
| --- | --- |
| 提供「一键查额度」按钮 | 会走非授权接口 / 验证码 / 批量注册——**明文红线**。 |
| 为视频平台另造一套额度契约 | 仓内既有额度形状够用；另造就是两套事实源。 |
| 改 `QuotaSourceTierSchema` 增枚举值 | 会涟漪到模型网关额度矩阵 UI（模型侧 tier 的展示与判定）；用 `z.literal` 在 media 域内解决即可。 |
| 新开 SQLite 表 + 一整套 IPC | 台账是中控台配置，Dexie 足够；省下的预算留给真正缺能力的环节。 |
| 把「台账里有这一行」当成「已核对」 | 状态（pending/reviewed/restricted）与 `confirmed` 标记如实区分。 |
| 预填任何额度数字 | 「以账号实际页面为准」；单测断言种子台账序列化后**不含** `usedRequests`/`remainingRequests`/`windows`/`balance`。 |

## 3. 实现要点

### 3.1 契约（shared-protocol，跨语言可校验）

```
MediaPlatformAuthorizationSchema   // 人工审核的授权结论（三开关默认 false / status 三态 / reviewed 必带时刻）
MediaPlatformQuotaSnapshotSchema   // 人工观察的额度快照（source 恒为 manual_observation / confirmed 标记）
MediaPlatformLedgerEntrySchema     // 台账条目 = 平台身份 + 授权结论 + 额度快照（可空 = 尚未观察）
```

- **跨字段不变式**：`status='reviewed'` 必须带 `reviewedAt`，否则契约直接拒绝——不许出现「已核对但没时间」的条目；
- **额度窗口**沿用 `QuotaWindowKind`（daily/weekly/monthly/total），百分比与 Token 口径**留空不推算**（本仓没有实测来源）。

### 3.2 存储与读写

```
渲染层 Dexie（IndexedDB，库名沿用 ai-vtuber-director）
  key = 'mediaPlatformLedger'  →  MediaPlatformLedgerEntry[]

工坊页签（index.tsx）：useEffect 读一次 → 有则用、无则 seedPlatformLedger() 铺空壳
                onChange → setState + store.setConfig() 落盘
```

- **种子只给平台身份**（豆包 / Google Flow / 即梦 / PixVerse——需求书点名的平台，**不是探测结果**），授权全 false、状态 pending、额度 null；
- `WHALE_USER_DATA_DIR` 会在 `app ready` 前改写 `userData` 路径，**IndexedDB 一并隔离**——E2E 的台账不会污染 Owner 的真实数据。

### 3.3 面板能力

- **每个平台一张卡**：平台名（可改）/ 平台标识 / 授权状态徽标（未核对·已核对·受限）/ 额度未确认徽标；
- **授权区**：商用·直播·再分发·需 AI 标识 四个开关 + 审核状态 + 条款摘要（人工摘录，原样记录）；
- **额度区**：每日/每周/每月/总额四个窗口的「已用 / 剩余 / 重置时间」+「我已在平台页面核对过这组数字」+「留档额度快照」；
- **导入面板旁证**：选中平台后显示「台账旁证（人工核对）：商用=不允许 · 直播=允许 …」与额度观察时刻，并明写「权利三开关仍以人工填写的『权利声明』为准，台账只作旁证」。

## 4. 验证

| 项 | 结果 |
| --- | --- |
| 契约单测 `packages/shared-protocol/src/media.spec.ts` | **7 / 7 通过**（新增 5 例：三开关默认 false / reviewed 必带时刻 / source 恒为人工观察 / 额度可空 / 窗口复用既有形状） |
| 模型单测 `platform-ledger-model.spec.ts` | **9 / 9 通过**（窗口状态推导 / 窗口落契约形状 / 种子不预填额度 / 授权摘要不美化） |
| 11J/11K/11L 既有单测 | **11 + 4 + 9 = 24 / 24 通过**（未回归） |
| `[E2E-HOST]` `pet-action-studio.e2e.spec.ts` | **4 / 4 通过**（新增台账一例） |
| `pnpm typecheck` / `pnpm lint:deps` | 零错误 / 零违规（1275 modules / 3097 dependencies） |
| `pnpm --filter @workbench/desktop-host build` | 通过（四入口） |
| `pnpm verify:gate` | **8 过 / 0 跳过 / 0 待接线** |
| `pnpm gen:contracts` | **136 契约 / 136 $defs**（+3），已核验 schema 变更**只含本切片 3 条** |

### 4.1 真机 E2E 断言（真实 app，不是模拟）

1. **种子平台如实标「未核对」**：徽标文案为「未核对」，且四个额度窗口的「已用 / 剩余」输入框**全部为空**——**不预填任何额度数字**；
2. **人工核对结论可落盘**：勾选「允许直播」+ 状态改「已核对条款」→ 摘要如实变成「直播=允许 / 商用=不允许」；
3. **★ 留档真的落盘**：**重载中控台页面** → 再进「平台台账」→ 开关仍是勾选态、摘要仍是「直播=允许」——证明落在 IndexedDB 而非内存假象；
4. **旁证接通**：切到「视频动作注册」页、填平台标识 `doubao` → 候选面板出现「台账旁证（人工核对）：…直播=允许…」并写明「权利三开关仍以人工填写的『权利声明』为准」。

### 4.2 本轮踩到的问题

1. **`authorization` 一开始是必填** → 新增平台若漏填就写不进台账。改为契约层**带默认值**（三开关全 false + pending），「缺授权」在语义上就等于「未核对」；
2. **`drafts` 索引类型写错**（`Record<string, EditableWindow>` 应为 `Record<string, EditableWindow[]>`）→ `noUncheckedIndexedAccess` 下直接报 TS7053；同时补了 `blank` 兜底，避免 `draft[i]` 可能为 undefined 时展开出可选属性；
3. **单测断言写得过严**：「条款尚未核对（不得当作允许）」这句里含「允许」二字 → 断言改为「不得出现任何开关结论（商用= / 直播= / 再分发=）」，比原来的字符串包含更贴切；
4. **纯函数与 UI 混在一个 .tsx 里** → 拆出 `platform-ledger-model.ts`（决策与执行分离，仓内 `ended.ts` / `ambient-gate.ts` 同款先例），单测不必加载 React 组件。

## 5. 诚实边界

1. **本仓从未查过任何平台的免费额度**：台账里的每个数字都来自**人工录入**；E2E 断言的是「不预填」「如实标注未核对」，**不是**真实额度；
2. **平台条款尚未人工核对**：四个平台的授权状态都停在 `pending`，三开关全 false——**这是默认值，不是结论**；
3. **台账只作旁证**，不自动改写导入请求里的权利三开关（权利判断是人工环节）；
4. **台账存在渲染层 IndexedDB** → 主进程与 CLI **读不到**它。若日后要接批量生成器（生成前先查额度/授权），需另立工单把它迁到主进程 SQLite；
5. **平台清单是需求书点名的四个平台，不是探测结果**——本仓没有、也不会去探测这些平台的接口；
6. **未做真人机**：没有人真的打开平台页面核对过额度并录进来；
7. **面板的视觉与交互未做人类验收**：Tidepaper 设计规范下这屏只求「能用、说人话」。

## 6. 🔴 仍阻塞

1. **114 项动作清单待 Owner 逐项确认**（19 项改名/角色专属替换未冻结，`DRAFT_AWAITING_OWNER_RATINATION`）；
2. **视频生成 Provider 未指定**（API 与 Local 模式零适配器；未指定前不得批量消耗付费额度）；
3. **权利人授权未取得** → 商用 / 直播 / 再分发三开关一律 `false`，**刻意不给 UI 放开入口**；
4. **Gemini 名称商标与授权审查未做**；
5. **平台条款与额度待人工核对**（本切片提供的是留档工具，不是核对结论）。

## 7. 下一切片建议

- **本地生成实验**（mlx-video / Wan 2.2 / LTX-Video）——本仓**零调用**的第三条生成路线；
- **提示词导出也搬进工坊**（11I 的 CLI → 面板，与处理段同屏成链）；
- **台账迁到主进程 SQLite**（若要接批量生成器前查额度/授权）。

---

*生成于 2026-11-29 · 实测记录见本文件 §4*
---

## ★ Owner 决策记录（2026-11-29 · V2-P2-11Y 落档）

Owner 原话：「**都按照你的建议继续，权利人授权 + Gemini 名称商标审查不需要，我这个不商用，
本地生成路线不立项，暂时先只用小鲸的角色和素材**」。

| 项 | 原状态 | 决策后 |
| --- | --- | --- |
| 权利人授权 | ⏳ 未取得 | **不再需要**（不商用）→ **已决策关闭** |
| Gemini 名称商标审查 | ⏳ 未做 | **不再需要**（不商用）→ **已决策关闭** |
| 本地生成路线（MLX / ComfyUI） | 未立项 | **不立项** |
| 视频生成 Provider + 首期预算上限 | 🔴 BLOCKED / 未指定 | **暂缓**（本期不生成新素材，只用小鲸现有 114 份 WebM） |
| Gemini 娘线（11F/11I/11M/11N/11O/11P/11Q/11R） | 已实现·暂缓 | **维持暂缓**（Owner 确认「暂时先只用小鲸」） |

★ **三开关仍恒为 `false`** —— 但**依据变了**：以前是「审批未做所以 false」（待办未完成），
现在是「**Owner 明确决定不商用，所以 false 是正确且终局的状态**」（已决策关闭）。

★ **素材许可没有变**：随包小鲸是 **CC BY-NC-SA 4.0（禁商用）**。
Owner 不商用 = 该约束**恰好被接受**，**不是该约束消失了**。
**任何进入商业发行包的动作仍被素材许可挡住。**

**留痕与回退**：本小节是「改既有决策」的留档（AGENTS.md §2.4）。
**回退成本**：若 Owner 将来决定商用/公开发布 → 需**重新**取得权利人授权 + 做 Gemini 名称商标审查 +
重新指定视频 Provider 与预算上限；台账的三开关仍需**人工**在 UI 上逐项填写（契约层默认全 false、不提供一键放开）。
