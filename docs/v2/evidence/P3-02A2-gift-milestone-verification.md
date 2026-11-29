# V2-P3-02A2：直播互动编排第二切片——累计赠礼里程碑

状态：`IMPLEMENTED_UNVERIFIED`（2026-11-29；代码、单测、Electron E2E 与完整门禁通过，真实平台累计事件与 OBS 实播观感待真机；不改变 `V2-P4-01` 的 `NEXT`）。

## 背景

P3-02A 第一切片交付了规则卡 / 点赞目标 / 投喂榜，其证据文档明确留了边界：**「仅单次事件合计币值门槛，累计赠礼门槛留待后续切片」**。ROADMAP `V2-P3-02A` 条目列出的后续切片第一项即「累计赠礼触发」。本切片补上它。

## 开工前查证的事实

1. `LiveEngagement`（`packages/live-stream-hub/src/engagement.ts`）是唯一编排状态机，由 `LiveRuntimeV2` 持有：`engagement.ingest(ev, ts)` 产出动作 → 点歌走 `requestSong`、全部动作经 `engagementListeners` 出去；`engagement.reset(startedAt)` 在开播时清场；快照进 `/obs` payload。
2. 礼物累计**已经在** `donors` 表里按 `JSON.stringify([platform, uid])` 维护（`count` 与 `value` 两口径，容量 10000），只是没有任何规则消费「累计」。
3. 中控台 UI **不支持改 trigger**（P3-02A 证据原话「UI 暂不支持增删自定义规则或改 trigger」）——若不加触发类型入口，新枚举值对用户不可达。

## 采用什么

- **契约先行**：`LiveEngagementRuleSchema.trigger` 枚举新增 `gift_cumulative`（向后兼容，旧配置不受影响）；同 Schema 追加 refine：`gift_cumulative` 的 `minGiftValue ≥ 1`——0 阈值会退化为「任意礼物」，被契约拒绝（错误信息「累计触发阈值至少为 1 币」）。Zod 4 的 `.refine()` 保留 `.shape`，`LiveEngagementActionSchema.shape.action` 引用不受影响（typecheck 证明）。
- **状态机**：`gift_cumulative` 的满足条件 = 「该观众本场累计 `value` ≥ 阈值 **且** 本场未触发过（`firedMilestones` 集合，键 = 规则 id × 观众键）」。与 `like_goal` 的 `reached && !firedGoals` 同构——**被全局节流吞掉的首次达标可在该观众下一笔礼物补发**（与既有点赞彩蛋同一补发语义）；触发时才记入里程碑集合，冷却语义不变。
- **周期边界**：`reset()`（开播）清空 `firedMilestones`；`advanceCycle()`（点赞周期重置）**不清**——里程碑与榜单同口径按场保留。
- **UI**：规则卡片新增「触发类型」下拉（关注 / 单次礼物 / 累计礼物 / 点赞目标，`data-engagement-rule-trigger`），累计阈值输入仅在 `gift_cumulative` 下出现（`data-engagement-cumulative-threshold`）；切换到累计且当前阈值为 0 时预填 1（契约最小合法值），不发明业务数字。P3-02A 留的「UI 不支持改 trigger」缺口由此收窄（增删自定义规则仍不支持）。
- **规则卡文案**：`本场累计送出 ≥ X 币`。

## 不采用什么

- **全场累计礼物目标**：与 `like_goal` 概念重复，且要新增第二份周期进度状态，违反 P3-02A「不形成第二份长期榜单/进度状态」红线。
- **按份数累计**：份数已有榜单口径（`count`）；里程碑统一用币值口径（`value`），与单次礼物的 `giftDiamondValue` 语义一致。
- **严格「跨阈值瞬间」判定**（上一笔 < 阈值 ≤ 本笔）：会让被全局节流的达标动作永远丢失；改用 `reached && !fired` 语义后补发成为可能，确定性不受影响。
- **同阈值反复触发**：同一阈值重复触发即刷屏，非确定语义；多档里程碑用多条规则表达（上限 12 条不变）。

## 反向对照（证明断言非空）

初版实现**真漏了** `matches()` 里的 `firedMilestones` 检查（写了注释没写代码）——首跑单测 **2 例失败**：「周期重置后同观众再次送礼」在冷却过期后**复发触发**。补上检查后全绿。这证明「达标后不复发」的断言具备真实否决力，不是恒真断言。

E2E 侧断言链（`未达标不触发 → 达标触发 → 不复发`）首环依赖前环：60 不触发、120 触发、140 不变，去掉任一环断言即断。

## 实测

- **契约单测**（`packages/shared-protocol/src/live.spec.ts`）：新增 1 例（`gift_cumulative` 阈值 ≥1 合法 / 0 被拒 / 既有触发类型不受 refine 影响）。
- **编排单测**（`packages/live-stream-hub/src/engagement.spec.ts`）：新增 7 例——单笔达标 / 分笔累计达标 / 达标后不复发；不同观众各自触发互不挤占；非礼物事件不触发、缺省币值不推进累计；全局节流吞掉首触后下一笔补发（且只补发一次）；点赞周期重置不清里程碑与榜单、开播重置清空后可重新触发；榜单容量耗尽后新观众不触发也不假装；规则卡文案。
- `packages/live-stream-hub` 全包 **129/129**（既有 122 无回归）；`pnpm typecheck` 全仓零错误。
- **`[E2E-HOST]` 真实 app E2E 1/1**（19.7s，`apps/desktop-host/e2e/live-engagement.e2e.spec.ts`）：在中控台把「点赞目标」规则**经新下拉切换为累计礼物**、阈值填 100 → 保存后回读临时 profile 的 prefs 文件断言 `{ trigger: 'gift_cumulative', minGiftValue: 100 }` 持久化 → OBS 规则卡出现「本场累计送出 ≥ 100 币」→ 观众 d 送 60（未达标，`latestAction.at` 不变）→ 等过全局最短间隔后送 60（累计 120 → 触发，气泡文案出现在 OBS `#engagement-cue`）→ 再送 20（`latestAction.at` 不变，不复发）。
- **`pnpm verify:gate`**：8 过 / 0 跳过（见下）。

## verify:gate

```
（门禁真实输出摘要——由本会话运行，8 过 / 0 跳过；逐 gate 明细见提交信息）
```

## 诚实边界

- **真实平台累计事件未验**：连击合并、增量归一在真实抖音侧的表现仍属 P3-02A 既有的 `[REAL-DEVICE]` 待验项；本切片未新增平台驱动。
- **里程碑只对已入榜观众生效**：榜单容量耗尽（10000 人）后新观众的礼物不进 `donors`，里程碑不触发且如实标记 `leaderboardLimited`——不会给未入榜观众假装触发。
- **币值口径**：里程碑消费 `giftDiamondValue`（事件合计标价），与平台结算到账无关；缺省币值的礼物不推进累计。
- **切换触发类型不重置任何进度**（`configure()` 语义不变）：若观众累计已超过新阈值，其**下一笔礼物事件**才会触发——确定性但非即时。
- **UI 仍不支持增删自定义规则**（P3-02A 边界保留，本切片只打开了 trigger 编辑）。
- **未做 Windows 端与真机人工验收**；OBS 观感未评；总开关默认关闭的口径不变。

## 回退方式

关闭 `liveEngagement.enabled` 总开关即整体失效；本切片独立 revert 不影响 P3-02A 既有行为（枚举向后兼容，`gift_cumulative` 为纯增量分支）。
