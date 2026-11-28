# P4-01：晨间计划要看得见开店时间 + 计划只留一件「进行中」

> 证据等级：`[REAL-DEVICE]`（真机存档「鲸屿两季_455475850」，秋9–秋10）
> 记录时间：2026-11-28
> 起因：用户「继续帮我进行真机验收并修问题」

## 1. 真机暴露的两个缺陷

### 1.1 晨间计划把「去牧场」排在开门前

```
[DAY_START 1-秋9] clock="第1年秋9日 06:00"
[PLAN 秋9] 先读邮箱… | 去AnimalShop捡紫色短裤交刘易斯 | 带花椰菜给乔迪…
[RECEIPT FAILED @ 第1年秋9日 07:40] travel_to: 失败：玛妮的牧场（AnimalShop）还没开门（营业 09:00-18:00，现在 07:40），还要 80 分钟才开…

[DAY_START 1-秋10] clock="第1年秋10日 06:00"
[PLAN 秋10] 先去动物商店捡刘易斯的紫色短裤并交给镇长(in_progress) | …
[RECEIPT FAILED @ 第1年秋10日 06:00] travel_to: 失败：玛妮的牧场（AnimalShop）还没开门（营业 09:00-18:00，现在 06:00），还要 180 分钟才开…
```

回执本身已经把营业时间和「还要多少分钟」写清楚了，但**那是出发以后才知道**。
晨间拟定计划时上下文里没有营业时间，于是连续两天把同一件事排在 06:00–07:40，
每次都白跑一趟、白推一次时钟。

### 1.2 计划同时挂 3 条「进行中」导致折返

秋9 trace 里 `planUpdate` 之后出现：

```
['回农场翻箱取花椰菜、木材，腾出背包格', '去种子店买土豆种子并腾格']            (2 条 in_progress)
['回农场翻箱取花椰菜…', '去种子店买土豆种子并腾格', '进种子店买土豆种子顺手找乔迪搭话']  (3 条)
```

随后 14 次 `travel_to` 里出现 5 次折返（`travelPingPong=5`），
Farm → Town → SeedShop → Town → Farm → Town 来回。多条「进行中」在结构上就是
「三个目标都还没开始」，模型每轮在它们之间重挑一次，往返被当成了进度。

## 2. 修复（只加事实，不加玩法规则）

| 位置 | 改动 |
| --- | --- |
| `today-schedule.ts` | 新增 `SHOP_HOURS` + `shopHoursLine()`：皮埃尔 09:00-17:00（周三休）、玛妮牧场 09:00-18:00、铁匠 09:00-16:00、鱼店 09:00-17:00、木匠 09:00-17:00、酒吧 12:00-00:00 |
| `llm-prompt.ts` | 晨间计划 prompt 常驻注入 `shopHoursLine()`（与节日/生日/天气同段） |
| `state-hints.ts` | 09:00 前的提示从「鱼店和皮埃尔」扩到含「玛妮牧场（AnimalShop）」 |
| `llm-prompt.ts` | 单人存档不再把 `set_mode` 摆进候选工具（真机秋9 06:00 调它必失败：「只有联机时才有联机模式」） |
| `day-plan.ts` | `setMorningPlan` / `applyUpdate` 之后统一收束：同一时刻只有 1 条 `in_progress`（update 点名了留点名的第一件，否则留列表最靠前的一件），其余降回 `pending` |

`shopHoursLine()` 放进 prompt 而不是塞进 `buildTodayScheduleFacts()`，
因为后者约定「无事实时返回空串」，塞进去会破坏既有契约（单测已覆盖该约定）。

## 3. 验证

```
npx vitest run today-schedule.spec.ts llm-planner.spec.ts state-hints.spec.ts
→ Test Files 3 passed (3) / Tests 71 passed (71)
```

新增用例：
- `晨间计划 prompt 带上常去店铺营业时间（真机秋9/秋10 提前去牧场的教训）`
  —— 断言 `AnimalShop 09:00-18:00`、`SeedShop 09:00-17:00`、`周三休息`、`Saloon 12:00-00:00`
- `llm-planner.spec` 单人 `set_mode` 不在候选、联机时在候选
- `day-plan.spec` 晨间 3 条 in_progress → 只留第一条；`update.inProgress` 点名两条 → 留点名的那条

## 4. 待真机复核（未完成，不得写成已通过）

- [ ] 秋10 晨间计划是否把 AnimalShop 排在 09:00 之后（新构建需重启验收实例）
- [ ] `travelPingPong` 是否从 5/14 降到 ≤2/14
- [ ] `planUpdate.remove` 是否在折返提示后真的被使用（当前 trace 里 0 次）

## 5. 空泡探测口径修正（同日附带）

验收脚本原来判断空泡用 `textContent.trim() === ''`，而 JS `trim()` **不移除**
U+200B/U+200F/U+FEFF 等零宽字符——即渲染层修好之前那种「有码位无墨迹」的气泡
探测器抓不到，之前几小时的 `emptyShell=0` 有一半是探测瞎了。
现已把探测改为与渲染层 `hasVisibleGlyph` 同口径（Unicode 属性 `\p{Cf}` / `\p{Mn}` / 空白
全部剔除后判空），并额外记录原始码位，后续复现可定位到具体字符。
