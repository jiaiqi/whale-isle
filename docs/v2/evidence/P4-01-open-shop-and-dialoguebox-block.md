# P4-01 open_shop 连试 8 次与 DialogueBox 打断 26 次

日期：2026-11-28 18:39（本地）
工单：V2-P4-01
状态：**IMPLEMENTED_UNVERIFIED**（提示事实已改且有单测；真机行为改变待新构建观察）

## 1. `open_shop` 秋11 连试 8 次

### 真机时序（BWF transcript 20261128-174207）

```
09:10 travel_to SeedShop → 成功，位置 (6,29)
09:20 open_shop({}) → 成功：已打开商店（SeedShop）
09:20 buy×2 → 成功
09:20 close_menu({}) → 成功，界面：无
09:20 buy(土豆种子) → 失败：没有打开商店，先用 open_shop
09:20 interact(皮埃尔) → 成功：打开对话框
09:20 dialogue×2 → 成功（关掉对话）
09:20 open_shop({}) → 失败：SeedShop没开：对着柜台 (4,18) 按了动作键，没弹出商店
09:20 interact(4,18) → 失败：(4,18) 没有可以交互的东西
09:20 open_shop({}) → 失败（同上）
09:20 interact(5,18) → 失败（同上）
… 直到 11:30 才再次 open_shop 成功，12:30 interact(4,18) 也成功
```

### 结论（对得上号的真实原因）

失败紧跟在**与皮埃尔交谈之后**：原版设定里店主聊完天会离开柜台走动一小段，此时对着柜台按动作键不会弹商店（`OpenShop` 判定「店主不在柜台」）。十一半之后他回到柜台，同一坐标就又能开了。**这不是参数错，也不是营业时间问题**——回执里同时列出了「皮埃尔(4,17)、地图动作 Buy(5,18)、BuyBackpack(7,18)」，说明坐标本身没错。

### 改动

`failed-action-ledger.ts` 的 `concreteHintForFailure` 新增一条（按回执真实措辞，不新增玩法规则）：

> 店主此刻不在柜台（刚聊过天/送过礼，或他正在店里走动）：过一阵他回到柜台才开得了，先做别的事，别原地连试

顺序上放在「没有打开商店 → 先 open_shop」之后，因为前者是「压根没开」，这一条是「按了键没弹出来」。

## 2. `interact` 被 DialogueBox 打断累计 26 次

### 真机原文（多条历史 transcript）

```
失败：移动被打断：有界面打开了（DialogueBox），请先处理界面。当前界面： 对话框：你收到了 15 颗防风草种子！…（用 dialogue 不带参数继续/关闭对话）
失败：清理了 9/60 处…；移动被打断：有界面打开了（DialogueBox）…
```

模型在被打断后仍然继续 `move_to` / `travel_to` / 用工具，下一轮又被同一个对话框拦住。

### 改动

`state-hints.ts` 原先这条只给「先 get_state 确认真实界面」（偏软、且不指出「移动类动作必然再被打断」），改为 urgent 级的事实陈述：

> 当前有对话框（DialogueBox）挡着：move_to / travel_to / 用工具都会被它打断，先用 dialogue({}) 或 close_menu({}) 把对话处理完再移动

依据是 BWF 源码 `CloseMenu()` 对 `DialogueBox` 直接走 `Dialogue(null)`（即 `close_menu` 与 `dialogue` 等价可用），所以两个出口都写上。

## 3. 验证

- `failed-action-ledger.spec.ts` 新增 1 条（店主不在柜台 → 提示含「不在柜台」）。
- `state-hints.spec.ts` 普通对话打断的断言从「先 get_state 确认真实界面」改为「DialogueBox + close_menu」，并保留「不得误报好感门槛」的反断言。
- `vitest run state-hints.spec.ts failed-action-ledger.spec.ts`：**37/37 通过**。
- `pnpm verify:gate`：8 道全过（见提交记录）。

## 4. 仍未验证

两条都是「提示层把真实事实说清楚」，模型是否因此停止原地连试，需要在真机上再撞到同类场景时观察；`open_shop` 若在新构建上仍连试，则说明仅靠提示不够，需要在编排层按「店主不在柜台」做时间冷却（届时另立证据）。
