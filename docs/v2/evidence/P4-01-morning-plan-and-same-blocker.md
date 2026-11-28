# P4-01 晨间计划看不到失败账本 / 同一门槛换着工具撞 / clear_area 空清理

日期：2026-11-28 18:55（本地）
工单：V2-P4-01
状态：**IMPLEMENTED_UNVERIFIED**

## 1. 三处真机现象（秋15）

### ① 晨间计划每天重排一件做不到的事

```
[PLAN 秋14] 去AnimalShop捡紫色短裤并交还刘易斯(in_progress) | ...
[PLAN 秋15] 去AnimalShop捡紫色短裤交刘易斯(pending) | ...
[PLAN 秋13] 去玛妮牧场捡紫色短裤并找花椰菜素材(in_progress) | ...
```

连续三天第一条都是它，而 09:40 的回执写得很清楚：

```
move_to(13,9) → 失败：找不到通往(13,9)的路（要穿过玛妮的房门，得先和玛妮有 2 心好感才能进）
```

根因：`buildMorningPlanMessages` 的输入里**没有失败账本**（只有「决策阶段」才注入），所以每天早上重新规划都看不到「这条路已证明走不通」。

### ② 同一门槛被换着工具/坐标撞（动作级防护抓不到）

09:40 一分钟内 5 次失败，工具与参数全不同：

```
interact(13,7)   → 走不到(13,7) 旁边（路上的杂草石头清掉了也过不去）
move_to(13,9)    → 要穿过玛妮的房门，得先和玛妮有 2 心好感才能进
move_to(13,8)    → 同上
give_gift(幸运紫色短裤) → 背包里没有可以送人的“幸运紫色短裤”
interact(13,7)   → 走不到(13,7) 旁边
```

`repeat-guard` 判的是「同参数 + 同状态」，这里每次都不同，所以拦不住。但它们撞的是**同一个前置条件**。

### ③ clear_area 空清理连发 3 次

```
10:30 clear_area({radius:8,include_trees:true}) → 成功：区域内没有可以清理的东西
10:30 clear_area({radius:8,include_trees:true}) → 成功：区域内没有可以清理的东西
10:50 clear_area({radius:8,include_trees:true}) → 成功：区域内没有可以清理的东西
```

而 13:50 的 `forage` 回执早就说明它真正想处理的是 `(6,10)` 的**「扭动的蚯蚓」远古斑点**——那是要用锄头挖的点，`clear_area` 永远清不出来。原提示只说「空区域清理出现 N 次」，不够具体。

## 2. 改动

| 文件 | 改动 |
|---|---|
| `llm-prompt.ts` | ① `buildMorningPlanMessages` 新增可选 `failedActionLedgerText`，以「## 已反复失败的目标（真实回执事实，排计划时请先核对这些限制是否仍然存在）」注入；② 空清理分支单独给更具体的事实（明确「确实没有可清理的杂物，换半径/加 include_trees/换坐标结果一样」，并点明「扭动的蚯蚓/远古斑点要用锄头挖，clear_area 清不出来」） |
| `failed-action-ledger-wiring.ts` | 新增 `morningPlanLedgerParams(text)`，把「空串不注入」的拼装逻辑放在接线层，保持 `llm-planner.ts` ≤500 行硬门禁 |
| `llm-planner.ts` | 晨间计划调用处注入账本文本（用上面的 wiring 函数） |
| `same-blocker.ts`（新） | 按回执措辞识别三类硬前置门槛（好感门槛 / 房间不可达 / 物品不在背包），同一门槛在最近 12 条回执里被 ≥2 次（不论换什么工具、换哪个相邻坐标）就生成事实段：「换工具、换相邻坐标都不会让这个门槛消失——它是要满足某个前置条件才会开」 |
| `llm-prompt.ts` | 失败记忆段追加 `buildSameBlockerSection(recentReceipts)` |

## 3. 验证

- `same-blocker.spec.ts`（新，7 条）：三类门槛识别与 key 提取；普通失败（材料不够、箱子没东西）**不**算门槛；真机秋15 那 5 条原文 → 只报「好感门槛 玛妮」不报只出现 1 次的「物品不在背包」；门槛不同（玛妮 vs 艾利欧特）不被并成一条；次数不足阈值不出提示。
- `llm-planner.spec.ts`：空清理提示断言改为「clear_area + 确实没有可清理的杂物 + 锄头」。
- `llm-planner.spec.ts` 文件预算门禁：`llm-planner.ts` 500 行内（把拼装逻辑挪到 wiring）。
- `vitest run llm-planner same-blocker failed-action-ledger`：**65/65 通过**。
- `pnpm verify:gate`：8 道全过（见提交记录）。

## 4. 仍未验证

- 秋16 起的晨间计划是否还会把「玛妮牧场紫色短裤」排第一条（该门槛要 2 心好感，短期内不会自己消失）；
- `same-blocker` 提示是否真能让模型停止换工具撞同一门槛；
- `clear_area` 空清理是否停止（秋15 已计入 `emptyClear=3`）。
