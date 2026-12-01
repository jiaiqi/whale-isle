# V2-P4-01Q4：LLM 瞬时错误重试 + 体力 0 耗体动作硬拦

- **日期**：2026-12-01
- **状态**：`IMPLEMENTED_UNVERIFIED`（代码/单测/门禁通过；无中断 7 日真机复验未做）
- **上游**：`V2-P4-01Q3` 7 日窗口（7.69% 失败率门槛通过；7 次 LLM/预算 watchdog、春7 体力 0）

---

## 1. 为什么做 Q4

Q3 的 7 日窗口失败率 7.69% 已达标，但严格 SLO 还有两类问题：

1. **7 次 watchdog 全是 LLM 网关限流/超时/网络**，不是游戏卡死；规划器连续 3–4 次失败后安全暂停，看起来像「游戏不动」。
2. **春7 下午体力 0**（13:30–16:50），仍去 SeedShop/Saloon；低体力护栏只拦 clear_area/explore_mine/hoe/axe/pickaxe，没覆盖 fish 等耗体动作。

Q4 只处理这两类，不改游戏策略。

## 2. LLM 瞬时错误重试（`apps/desktop-host/src/main/chat-retry.ts`）

- `isTransientGatewayError`：只把以下视为可重试——`HTTP_429`、`HTTP_5xx`、`NETWORK_ERROR`、`PARSE_ERROR`、`timeout/限流/超时/网络`。
- **不重试**：`400`、`401`、`402`、`KEY_MISSING`、`ROUTE_UNBOUND`、`BAD_BINDING`、`GROUP_MISSING`、`PROVIDER_MISSING`、`饭碗空了`。
- `chatWithRetry`：默认额外重试 2 次，退避 700ms / 1400ms；重试耗尽抛最后一次错误。
- 接入 `autodrive-host` 四条路径：星露谷主规划器、主脑聊天、Coop 规划器、`chatViaGateway`。
- 预算硬闸仍在每次调用前执行；饭碗空不会被重试。

## 3. 体力 0 硬拦（`action-preconditions.ts`）

- 体力 **0** 时拒绝所有耗体动作：`fish`、`water_crops`、`use_tool`、`clear_area`、`explore_mine`、`fight`；走路/对话/买卖/吃仍允许。
- 体力 **≤10%** 时拒绝 `fish`，避免把体力钓到 0。
- 既有 ≤25% 规则不变：clear_area/explore_mine/hoe/axe/pickaxe。
- 拒绝理由明确「先 eat 或回家 sleep」，不替模型决定吃什么/何时睡。

## 4. 验证

- `chat-retry.spec`：429/5xx/网络/解析可重试；400/401/402/饭碗空/未绑定不重试；退避 700/1400；重试耗尽抛最后错误。
- `action-preconditions.spec` 新增：体力 0 拦截 6 类耗体动作、走路/吃/买卖放行；体力 ≤10% 拦 fish、>10% 放行。
- 定向 **106/106**、`typecheck` 零错误、`verify:gate` **9 过 / 0 跳过**。

## 5. 诚实边界

- **重试会增加延迟与成本**：最坏 3 次调用、额外 ~2.1s 退避；若错误不是瞬时，仍会抛出并触发安全暂停。
- **没有备用模型**：同一槽位只有一个候选，重试不解决「该模型持续 429/不可用」；需要下次再评估 fallback。
- **体力 0 只拦耗体动作**：不能强制模型去 eat/sleep；模型仍可能在 0 体力走路/逛店（春7 就是）。
- **无中断 7 日未验**：必须用 400 万预算从春1 跑到春9，中途不重启，才能把 Q1 判 PASS/DONE。
- 未做人类手操对照、Windows、真实主播环境。

## 6. 下一步

1. 新隔离存档 + M2.5 + `WHALE_RICE_BUDGET=4000000`，从春1 跑到春9，中途不重启。
2. 观察：watchdog 是否减少（LLM 重试生效）、春7/春8 是否还出现体力 0、7 日聚合是否 ≤10%。
3. 若 7 日无中断仍 ≤10% 且无体力 0，再把 Q1 判 PASS/DONE；否则按新 Top 失败继续。
