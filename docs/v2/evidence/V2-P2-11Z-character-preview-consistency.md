# V2-P2-11Z · 切角色后立刻预览不能播旧角色 —— 预览请求的角色一致性判定

> 工单：`V2-P2-11Z`（V2-P2-11 的子切片，接在 11Y 之后）
> 分支：`feat/whale-isle-v2-11z-character-ready`（**独立 worktree** `ai-vtuber-workbench-char-ready`，基线 `7942dd9`）
> 状态：`IMPLEMENTED_UNVERIFIED`（代码 + 单测 + `[E2E-HOST]` 真实 app E2E 已完成；**原缺陷在 E2E 中无法稳定复现** → 见 §4.3）

---

## 1. 本刀的由来：Owner 拍板「另立工单修产品侧」

11Y 的诚实边界里留了一条：**「角色切换后 manifest 未就绪」的产品侧缺陷未修**（只做了可观测位 + 测试加固）。
Owner 2026-11-29 拍板：「**都按照你的建议来**」→ 本刀就是那个工单。

同时另一项（花活节流阈值）Owner 也按建议走：**120s 暂定保留**，等真实 LLM 实测后再调（见 §7）。

---

## 2. 缺陷（代码层面确凿）

### 2.1 链路

```
主进程 pet:character-select
  → switchDefaultCharacter()
    → petWindowManager.sendAgent('default', 'pet:character-changed', …)   ← 渲染层收到后
                                                                      void loadCharacterManifest(id)  ← **异步重载**
                                                                      （不阻塞调用方）
主进程 pets:preview  → wc.send('pet:preview', { action, clipId })     ← **全窗广播**
渲染层 onPetPreview  → const manifest = renderer.manifest             ← 这刻还是**旧角色**的清单
                   → findManifestClip(旧清单, 新角色的 clipId)        ← **落空**
                   → 回落 renderer.play(action)                       ← **播旧角色的槽位**
```

### 2.2 后果

Owner 切到新角色后**立刻**点预览 → 桌宠播的是**旧角色**的动作。

| 情形 | 是否受害 |
| --- | --- |
| 新旧角色**共享 clipId**（如 11T 的 fork 副本 ↔ 小鲸，素材零复制） | **不受害** —— 旧清单里也有这条 clipId → 精确定位照样命中 |
| 新旧角色 clipId **不同**（自定义角色 ↔ 内置角色） | **受害** → 落空 → 播旧角色 |
| `pet:preview-clip`（11U 的**精确**通道） | **不受害** —— 主进程按 `findByCharacterId` 精确路由，且渲染层「找不到就不播也不假装」 |

★ **11Y 的诚实边界表述需要一处修正**：11Y 写的是「真实场景下 Owner 切完角色立刻预览仍可能播到旧角色片段」——
**结论正确，但危害面被高估了**：受害只在「clipId 不同」时成立，且窗口期只有**数十毫秒**（见 §4.2）。
它更主要的影响是**测试脆弱**（11U/11W 用例偶发失败的另一半原因）。本刀一并修正该表述。

---

## 3. 采用什么 / 不采用什么 / 为什么

### 采用

1. **主进程广播带 `characterId`**（**可选新增字段**，向后兼容）：`pets:preview` 广播时带上
   `characterRegistry.selected().id`。既有另一个发送方（`pet-control-host` 的「让某个桌宠做某个动作」）
   **不带** → 渲染层不校验 → 行为逐位不变。
2. **渲染层做角色一致性判定**（新增纯函数 `preview-target.ts`）：
   - 请求的角色 == 当前**已加载清单**归属的角色 → **直接播**；
   - 不一致（角色还没切过来）→ **挂起**，等清单就绪后**重放**。
   ★ 宁可晚一点播，也**不能拿旧角色的清单去播新角色的片段**。
3. **区分两个时刻**（关键）：`currentCharacterId` 在 `loadCharacterManifest` **入口**就改（= 目标是谁），
   新增 `manifestReadyCharacterId` 在清单**真正加载完成**后才改（= 现在手里拿的是谁的清单）。
   **判定必须用后者** —— 拿「目标」当「现状」会把还没切过来的角色误判成就绪。
4. **挂起队列有上限 + 会剪枝**：`MAX_PENDING_PREVIEWS = 4`；角色又切走时旧请求被剪掉（不会在很久之后莫名播出来）。
5. **抽出 `playPreviewRequest`**：「收到请求」与「清单就绪后重放」**共用同一份播放逻辑**
   （★ 重放时不能走 `petStageBridge.onPetPreview` —— 那是**注册函数**不是 handler；更不能抄两份）。

### 不采用

| 不采用的方案 | 为什么 |
| --- | --- |
| 改 `pet:character-select` 的语义（等清单就绪才返回 ok） | 要把 IPC handler 改成异步等待 + 加超时 + 牵动 3 处调用方；且**并不能覆盖「预览先于切换完成」这一乱序**（Owner 可以在切换途中点预览） |
| 改 `pet:preview` 的既有形状（加必填字段） | **加可选字段**即可；既有 2 个发送方零改动 |
| 渲染层「角色没切过来就不播」 | 语义不如「挂起重放」—— Owner 的预览最终会播，而不是「点了没反应」 |
| 让桌宠侧去拉主进程的角色状态 | 渲染层已经知道自己持的是谁的清单（新增一个变量即可），不必再加一次 IPC |
| 在渲染层加测试专用分支（人为延迟清单加载） | 11X 明确反对「测试专用分支」；且缺陷在 E2E 里本就难稳定复现 |

---

## 4. 实测证据（数字与终端输出一致）

### 4.1 单测（`[SIMULATION]`）

| 文件 | 用例数 | 说明 |
| --- | --- | --- |
| `apps/desktop-host/src/renderer/pet-stage/preview-target.spec.ts` | **8/8**（新建） | 未指定角色 → 直接播（**既有调用方行为逐位不变**）/ 角色已就绪 → 直接播 / ★★ **角色还没切过来 → 挂起**（reason 含新旧两个角色 id）/ 清单还没加载过 → 一律挂起 / ★ **判定与「播哪一条」正交**（不越权做选择）/ 剪枝：丢掉「角色又切走」的请求 + 未指定角色的请求永远保留 + 队列上限存在 |
| `apps/desktop-host/src/main/`（全目录） | **884 passed + 7 skipped / 891** | 未回归 |

### 4.2 `[E2E-HOST]` 真实 app E2E

`apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **17/17 全绿**（11X/11Y 的 16 + **11Z 新增 1**），**连跑 3 次 17/17**。

11Z 新增用例「切角色后立刻预览：桌宠必须播「新角色」的片段，不能播旧角色的」：

- 切到**自定义角色**（clipId「占位待机」，与小鲸完全不同 → **落空必然发生**）并等就绪；
- 从**真实清单**取小鲸的一条片段（不硬编码 clipId）；
- **在同一个 `page.evaluate` 内**连发「切回小鲸 → 立刻预览小鲸那条」；
- 断言：① 桌宠播的是**小鲸**那条；② ★★ **旧角色（自定义角色）的素材 `idle-clip.webm` 不得出现**
  （★ 这条才是能抓住缺陷的断言 —— 只断言「小鲸 fileName 出现」是**弱断言**，桌宠窗里可能残留着
  之前预览过的小鲸 video → **断言在骗人**，11U 的老教训）。

### 4.3 ★★ 关于证据强度的**如实说明**

**该 E2E 用例在修复前同样通过** —— 即它**没有证伪力**。查因：

1. **窗口期只有数十毫秒**：主进程处理 `characterManifest` 是**同步**的（`readFileSync` + Zod 解析），
   响应很快 → 渲染层拿到清单后还要再过两次 IPC（`customPoseConfig` 等）→ 这段才是真正的窗口。
2. **主进程是串行处理 IPC 的**：渲染层发 #A(characterManifest) 后再发 #B(petsPreview)，
   主进程按序处理 → 广播往往落在渲染层拿到清单之后。
3. 为此试过三种复现手法**均未稳定命中**：① 切到**小角色**（1 个 clip）→ 加载太快；
   ② 切到**大角色**（小鲸 114 clip）→ 仍不够慢；③ **同一个 evaluate 内连发**切角色与预览 → 最接近，仍偶尔错过。

★ **因此本刀的修复效果主要由「纯函数单测 + 反向对照」证明，E2E 仅作不回归防线。** 如实记录，不假装 E2E 抓住了它。

| 反向对照 | 结果 |
| --- | --- |
| 把 `resolvePreviewTarget` 的「角色没切过来」分支临时改成「照播」（= 旧行为） | 单测 **1 例失败**（`★★ 角色还没切过来 → 挂起`）→ **证明断言非空**；还原后 8/8 全绿 |

### 4.4 类型与边界

`pnpm typecheck` 零错误；`pnpm lint:deps` 零违规（1330 modules / 3274 dependencies）；
desktop-host 四入口打包通过；**`pnpm verify:gate` 8 过 / 0 跳过 / 0 待接线**。

---

## 5. 本轮踩到的真问题

1. **★ 「缺陷存在」不等于「能在 E2E 里复现」** —— 本刀花了几轮尝试才确认：**窗口期太窄**。
   若当时草率地「测不出来 → 缺陷不存在」，就会把一个真实缺陷放过去；
   若草率地「E2E 绿 → 缺陷已修」，就会交出一个没证据的结论。两条路都不走 —— **改用纯函数做证据**。
2. **★ 断言写弱了会「假通过」** —— 第一版只断言「小鲸 fileName 出现」，结果桌宠窗里**残留**的旧 video
   让它恒真 → 用例全绿但什么也没证明。补上「旧角色素材**不得出现**」才是有效断言。
3. **★ 「目标」≠「现状」** —— `currentCharacterId` 在加载**入口**就变（目标），
   判定却需要「现在手里是谁的清单」（现状）→ 必须另立 `manifestReadyCharacterId`。
4. **★ 重放不能走 `petStageBridge.onPetPreview`** —— 那是**注册函数**不是 handler（调用它等于再注册一次）。
   必须把播放逻辑抽成 `playPreviewRequest` 供两处共用。
5. **复现方向一开始是反的** —— 先试「小角色→预览大角色」测不出（clipId 相同不落空）；
   必须「clipId **不同**」的角色对才能复现。
6. **E2E 文件的插入位置** —— 用脚本找 `});` 定位 describe 闭合点会**找错**（文件里有多个 `});`），
   结果把既有用例挪出了 describe（`Calling the test function inside another test function`）。
   改用「唯一锚点文本 + 精确替换」才稳。

---

## 6. 诚实边界（本切片**没有**做到的事）

1. **★★ 原缺陷在 E2E 里无法稳定复现** → 修复效果由**纯函数单测 + 反向对照**证明，
   E2E 只是不回归防线。**真机上的实际发生概率仍未量化**（窗口期数十毫秒，理论上低）。
2. **★ 联机桌宠窗口（多桌宠）未验** —— 角色快切只作用于 default 主桌宠；
   其它联机窗的角色由 URL / 窗口 prefs 固定 → 本刀改动对它们**无影响**（未逐窗验证）。
3. **★ 挂起队列的边界未穷举** —— 队列上限 4 条 + 剪枝已单测覆盖，但「角色在挂起期间又切走、再切回来」
   的连续切换场景**未做 E2E**。
4. **★ 未做真机人工验收** —— E2E 证明的是「真实 `<video>` 在播正确的 src」，**不是**「好不好看」。
5. **`pet:preview` 的「全窗广播」语义未改** —— 多个桌宠时每个桌宠各播各的同 clipId（11W 已记录，**按设计如此**）。
6. **`pet-control-host` 的「让某个桌宠做某个动作」路径未带 characterId** ——
   刻意如此：它是「对某个 agent 下指令」，不是「预览某角色的某条片段」→ 不做角色校验（**行为逐位不变**）。
7. **权利边界不变** —— 随包小鲸 CC BY-NC-SA 4.0 → 三开关恒 **false**。
8. **Gemini 娘线仍冻结**，本刀零改动。

---

## 7. Owner 拍板的两件事（落档）

| 项 | Owner 决定 | 本刀如何落档 |
| --- | --- | --- |
| **花活节流阈值** | 「按你的建议」 → **120s 暂定保留**，等真实 LLM 实测后再调 | 本刀**不改代码**；口径写入 11Y 证据 §6.3（「120s 是我定的默认值…真实手感未经 Owner 评估；阈值改一个常量即可」）→ **下次任何人看到这个数字，都知道它是暂定值** |
| **角色切换后 manifest 未就绪** | 「按你的建议」 → **另立工单修产品侧** | **本刀（11Z）就是这个工单** → 见 §1 |

---

## 8. 入库经过

本刀在**独立 worktree** `ai-vtuber-workbench-char-ready`（分支 `feat/whale-isle-v2-11z-character-ready`，
基线 `7942dd9`）开发，**不触碰主工作区**；验证通过后再合回 `feat/whale-isle-v2`。

**业务源码 4 个**（≤8 ✓）：`apps/desktop-host/src/main/autodrive-host.ts`（广播带 characterId）、
`apps/desktop-host/src/renderer/pet-stage/main.ts`（就绪状态 + 挂起重放 + 抽出 `playPreviewRequest`）、
`apps/desktop-host/src/renderer/pet-stage/preview-target.ts`（新，纯函数）、
`apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts`（E2E 新增 1 例）。

**回退成本**：删 `preview-target.ts` + 还原 `autodrive-host.ts` 的广播 payload + 还原 `pet-stage/main.ts` 的
挂起/重放与 `playPreviewRequest` 抽取（还原成 11Y 状态）。**不动 IPC 形状的必填性、不动 shared-protocol 契约。**

**★ 归属说明（诚实性）**：dsh-pet 没有「切角色期间预览要等就绪」这一层；
「角色一致性判定 + 挂起重放」是**鲸屿自研**。
