# V2-P2-11V · 空闲链真的播氛围片段 —— 修掉「这 75 条从来没被播过」

> 日期：2026-11-29 ｜ 状态：`IMPLEMENTED_UNVERIFIED` ｜ 工单：ROADMAP `V2-P2-11V`
> **Owner 拍板（2026-11-29）**：「由空闲链触发 `ambient_pool` 片段，**不改变既有 11 个语义槽位的权重**」→ 因此**不做**「把氛围 clip 按 category 塞进既有槽位」那条路（那会稀释既有槽位的挑选概率）。

---

## 1. 背景：空闲链一直在跑，但氛围片段从来没被播过

> **★ 本轮发现了两个独立的根因**（原以为只有一个）：
> - **根因 A（第一层）**：挑中了具体一条，却用「播整个槽位」来播 → 回落成播 `idle`。
> - **根因 B（第二层，更深）**：**门被「省电模式」这道否决永久挡死** → 空闲链在真实使用中**根本走不到**挑选逻辑。
>
> 根因 B 是本轮 E2E **连续失败两次**才暴露的 —— 第一版实现「只修 A」在单跑时能过、全量时能过，
> 但**复验时又失败**。反复复现才逼出真因：**不是 flake，是产品缺陷**。
> 若只按「重试通过」收工，就会把一个「这 75 条从来没被播过」的功能**当成已修好**交付出去。

空闲链（`pet-stage/main.ts` 的 `ambientLoop`，`setInterval(5s)` + 空闲阈值 `AMBIENT_IDLE_MS = 30s`）的门 `gateAmbientAction` 判定通过后，会从 `manifest.ambientPool` 里按权重挑一条氛围片段。**旧代码是这么播的**：

```ts
const clipId = picked.item.clipId;
if (!picked.item.webmPath) return;
void renderer.play(previewActionFor(clipId) ?? 'idle').catch(() => undefined);   // ★ 问题在这
```

**它挑中了具体的一条，却用「播整个槽位」来播** —— 两种后果都坏：

| 场景 | `previewActionFor(clipId)` | 实际播出 | 后果 |
| --- | --- | --- | --- |
| **内置小鲸**（75 条只在 `ambientPool` 里，没有 `ambient_pool` 槽位） | `null` | **回落播 `idle`** | 这 75 条氛围片段**从来没被真正播过** —— 空闲链只是「触发了一次待机」 |
| **V2-P2-11T 的副本**（75 条被提升进 `ambient_pool` 槽位） | `'ambient_pool'` | `renderer.play('ambient_pool')` → **槽位内按权重随机挑另一条** | 「挑 A 播 B」 |

这与 V2-P2-11U 在既有 `pet:preview` 上发现的**是同一个根因**（挑中一条却播槽位）。11U 当时明确「不改既有 `pet:preview` 语义」以控制回归面；**本刀只修空闲链这一处**。

---

## 2. 采用什么 / 不采用什么 / 为什么

### 采用

1. **空闲链改播「挑中的那一条」**：`renderer.playClip(toPlayableAmbientClip(picked.item))` → 真正播到。
2. **★ 不改变既有 11 个语义槽位的权重**：这里**只播单条**，**不往任何既有槽位里加片段**。既有槽位的语义与挑选概率**逐位不变**（这正是 Owner 拍板的方向）。
3. **`activeScriptId = null`**：氛围片段不是剧本片段 → 播完不得触发剧本续播（沿用 `playAmbientClip` 的既有纪律）。
4. **抽出共享纯函数 `toPlayableAmbientClip`**（`packages/pet-renderer/src/webm-renderer.ts`）：氛围池片段 → 可播放片段（补齐 `loop=false` / `playbackRate=1` / `fps=24` / `kind='ONE_SHOT'`，权重 **0..100 → 0..1** 线性换算）。**11U 的手动预览与 11V 的空闲链共用这一份** —— 不各写一遍，避免两条补齐规则漂移。
5. **★ 门的判定可观测**：把 `gateAmbientAction` 的结果挂到 `document.documentElement.dataset.ambientGate`（`allowed` 或拒绝原因）。**门的 `reason` 原本被直接丢弃** → 「氛围链为什么不播」在排障时完全看不见。挂到 DOM 后 E2E 直接读、开发者看一眼就懂，不依赖抓 console。
6. **补齐 V2-P2-11T 遗留的类型缺口**：`emotion-map.ts` 的 `SLOT_LABELS: Record<PetActionState, string>` 少了 `ambient_pool` → 补 `'氛围动作'`（见 §4-1，这条更重要）。
7. **★ 根因 B 的修复：省电不再一票否决氛围链**（`packages/pet-renderer/src/ambient-gate.ts`）。
   「省电」与「空闲窗」是**两道用不同基准时钟的门**，却用了**同一个 30s 阈值**：

   | 门 | 判据 | 基准时钟 | 宿主侧数据源 |
   | --- | --- | --- | --- |
   | 省电 | `powerSaver` | `lastActivityAt` | 鼠标 / 窗口活动（mouseenter、点击、拖拽、自驾事件） |
   | 空闲窗 | `msSinceLastEvent` | `lastEventAt` | 外部事件（弹幕、游戏回执、语音、状态、气泡） |

   两者**不是同一个时钟** → 在「主人离开工位、鼠标不动、也没新弹幕」这一最典型的空闲场景里，
   `lastActivityAt` 更早陈旧 → **省电先到期** → 而省电排在空闲窗**之前**（首拒即返）→
   **门根本走不到空闲窗判定** → **氛围链永远不触发**。

   修法：**删掉省电这一条否决**（`powerSaver` 字段与入参形状**保留**，向后兼容）。
   理由：① 省电的真实语义是「**降帧**省电」，不该掐掉**内容**；
   ② 省电唯一的渲染效果（`CanvasSpriteSurface` 帧率节流）**只对 sprite-sheet 角色生效**，
   而随包小鲸是 `webm-alpha` → 对它而言这道否决**零省电收益**，纯掐死功能；
   ③ 该否决**不是 ECO-15 引入的**（ECO-15 之前散装写法就同样先判省电、同样互斥）——
   它是一条**从未被验证过**的既有规则（webm 角色的氛围链历史上从未通过）。
   ⇒ 属**对既有决策的复评**，已按 AGENTS.md §2.4 在
   [ECO-15-ambient-gate.md](./ECO-15-ambient-gate.md) 留档「复评记录」小节。

### 不采用

- **不把氛围 clip 按 category 塞进既有槽位**（Owner 拍板排除）：「吃」19 条塞进 `eat_rice` 会把原 6 个挤到 24% —— **稀释既有槽位的挑选概率**。
- **不改既有 `pet:preview` 的语义**：与 11U 的决策保持一致（sprite-sheet 体系与验收台有既有调用方），**留待后续单独一刀**，本刀只修空闲链。
- **不改空闲链的门**（`gateAmbientAction` 的判定规则逐位不变）：睡时/省电/剧本独占/预览中/非空闲/冷却中 —— 全部照旧。
- **不改 `pickWeightedDistinct` 的挑选逻辑与 60s 冷却**：只改「挑中之后播什么」。
- **不改 `playAmbientClip`**：它只服务 sprite-sheet 角色（`if (!(renderer instanceof SpritesheetRenderer)) return false`），webm 角色走的是空闲链的另一分支。
- **★ 不改空闲窗的基准时钟**（把「鼠标活动」也算进 `lastEventAt`）：那会把语义拧成「距上次事件」包含鼠标——
  用户在动鼠标时氛围链反而永远不播，比现状更糟；且鼠标 `mouseenter` 会刷新 `lastActivityAt` → 空闲链几乎死透。
- **★ 不把省电门槛从 30s 调大**（如 5min）：治标不治本，仍可能在两阈值之间恰好撞车，且改的是用户可见的省电语义。
- **★ 不放弃「省电」这个开关本身**：省电的**降帧效果一字未动**（`CanvasSpriteSurface` 节流、`showGlyphs` 省电关闭均保留）——
  本次只去掉「省电否决内容」这一条，**不是**去掉省电。

---

## 3. 实测证据（数字与终端输出一致）

### 3.1 单测

| 文件 | 用例数 | 说明 |
| --- | --- | --- |
| `packages/pet-renderer/src/`（全包 15 个 spec） | **195/195** | 其中 **11V 新增 5 例**（`webm-renderer.spec.ts` 34 → **38**；`ambient-gate.spec.ts` 14 → **15**）：① 补齐契约缺的播放字段（`loop=false` / `playbackRate=1` / `fps=24` / `kind='ONE_SHOT'`）；② 权重线性换算 0..100 → 0..1（含越界裁剪）；③ **不擅自设片段级 `mirrorAllowed`**（镜像策略归角色级一票否决，AND 语义）；④ **真实随包小鲸清单 75 条逐条核对**换算结果，且氛围 clipId 与正式槽位**不重名** |
| `apps/desktop-host/src/main/`（注册 + IPC 宿主 + 窗口管理器 3 个 spec） | **40/40** | 11T/11U 既有，未回归 |
| `packages/pet-renderer/src/ambient-gate.spec.ts` | **15/15** | 11V 改判定的门单测：**1** 例「省电不再否决」+ **1** 例反向断言（省电为 true 时，空闲窗/冷却/池空/睡眠/剧本/预览**仍各自拒**）→ 证明这是「去掉一条否决」而非「放行一切」 |

### 3.2 `[E2E-HOST]` 真实 app E2E

`apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **12/12 全绿**（11K/L 既有 7 + 11T 的 2 + 11U 的 2 + **11V 新增 1**）：

**用例 · 空闲链真的播氛围片段：不再回落成播 idle**（真实 Electron，读真实 DOM）：

- 切回**内置小鲸**（**不是副本** —— 它的 75 条**只在** `ambientPool` 里、**没有** `ambient_pool` 槽位 → 最能证明修复）
- 从主进程读回内置小鲸清单 → `ambientPool` **75** 条的素材路径 + `idle` 槽位的素材路径
- 等空闲链触发（空闲 30s + 每 5s 检查），轮询桌宠舞台**真实 `<video>`** 的 `src`
- **断言：某个 src 落在「氛围池」里且不在 `idle` 槽位里** → 这就是「空闲链真的播了氛围片段」
  - **反向对照天然成立**：旧行为回落播 `idle` → src 落在 `idlePaths` 里 → 断言必失败

**稳定性说明（如实记录）**：该用例**首次随全量跑失败过一次**（150 秒轮询超时），随后**单独跑通过**、再**全量跑通过**、再**全量复验通过**。**失败未能完全解释**（疑似当时机器负载高导致 Electron 启动与定时器延迟，空闲阈值实际达成时间被推迟）。**不把「重试通过」当成「从没失败过」。**

### 3.3 稳定性与失败史（如实记录，不掩盖）

修复后 **12/12 全绿连续 3 次**：单跑 → 复跑 → 再复跑，
其中首跑耗时 **37.7s**（**比修复前的 42.8s 更快** —— 因为不再空等省电到期）。

**★ 本用例在修复前连续失败两次**（190 秒轮询超时）：
- 第一次被当成「疑似机器负载高的 flake」（当时门判定不可观测，只能靠猜）；
- 第二次**复现**才逼出真因 —— **`dataset.ambientGate` 直接吐出「省电模式：暂停氛围链」**。

> **教训（本轮最值的一条）**：**「重试通过」不等于「没问题」**。
> 若按第一次的判断收工（「负载高、flake、重试通过」），就会把一个
> 「这 75 条从来没被播过」的功能**当成已修好**交付出去 —— 而它其实一次都没通过过。
> 把门的判定挂到 DOM 上（`dataset.ambientGate`）这一个决定，直接把「猜」变成了「看见」。

### 3.3 类型与边界

`pnpm typecheck` 零错误；`pnpm lint:deps` 零违规；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；`pnpm verify:gate` **8 过 / 0 跳过 / 0 待接线**。

---

## 4. 本轮踩到的真问题

1. **★★★ 本轮最值的一条：E2E 连续失败两次才逼出真因，而第一次差点被当成 flake 放过**
   - 第一次失败（190s 超时）当时只能归因为「机器负载高」—— 因为**门的判定不可观测**，
     「为什么氛围链不播」完全看不见，只能猜。
   - 第二次复现时，靠 11V 新增的 `dataset.ambientGate` **一眼看到**「省电模式：暂停氛围链」。
   - **教训**：诊断可观测性不是「调试便利」，而是**能不能发现真因**的分水岭。
     若只靠重试通过收工，就会交付一个「其实一次都没通过过」的功能。
2. **★★ `desktop-host build` 的 `tsc -b` 增量构建会复用旧产物 → 修复后 E2E 仍失败一次**
   - 现象：源码改了、`packages/pet-renderer/dist/ambient-gate.js` 也已是新的，
     但 `apps/desktop-host/dist/renderer/pet-stage/main.js` 里**仍是旧判定**。
   - 根因：`desktop-host` 的 build 是 `tsc -b && node scripts/build.mjs`；
     `tsc -b` 对**未变更项目**跳过重新检查，而 esbuild 又按 `packages/pet-renderer/dist/*.js`
     打包 → 复用了上一次的 dist 产物。
   - **排查时被 esbuild 的 `\uXXXX` 中文转义骗了一次**：直接 grep「省电模式」在 bundle 里**搜不到**，
     一度误判成「bundle 里根本没有这个模块」。改用 `grep -o` 看函数实体才发现转义。
   - **对策**：改完 `pet-renderer` 的源码后，必须**单独重建 pet-renderer**
     （`pnpm --filter @workbench/pet-renderer build`）再重建 desktop-host。
     这与「E2E 前必须重新 build」「gen:contracts 后要跟一次 typecheck」是同一类纪律的变体。
3. **★★ 11T 遗留的类型缺口被 `tsc -b` 的增量构建掩盖了** —— 11T 给 `PetActionStateSchema` 加了 `'ambient_pool'` 枚举值，但 `packages/pet-renderer/src/emotion-map.ts` 的 `SLOT_LABELS: Record<PetActionState, string>` **没有同步** → 11T 当时**门禁 8/8 全绿**、却存在真实的类型不一致；直到本刀改了 `pet-renderer` 触发该项目**重建**才暴露（TS2741）。
   **教训（比 11S 那条更隐蔽）**：11S 是「契约加字段 → 三处**运行时构造点**必须同步」，一次暴露为三个 TS 报错；这次是「契约加**枚举值** → 下游**类型穷举点**必须同步」，而 **`tsc -b` 增量构建会跳过未变更项目的重新检查** → **门禁全绿 ≠ 类型面一致**。本刀已补齐该穷举点（全仓仅此一处 `Record<PetActionState, …>`）。
4. **门的 `reason` 被直接丢弃** → 「氛围链为什么不播」在排障时完全不可见，只能靠猜（本刀第一版 E2E 失败时正是如此）。本刀把判定挂到 `dataset.ambientGate`（长期可观测）。
5. **首次全量跑该用例失败**（见 §3.3 稳定性与失败史）—— **现已完全解释**：根因 B（门被省电挡死），非负载问题。
6. **`ambientPool[].webmPath` 没被装载时的路径改写覆盖**：`loadCharacterManifest` 只改写 `actions[].clips[]`（`assets/` → `./assets/`），**不改 `ambientPool[]`**。两种写法在 `file://` 页面里恰好都解析到同一目录（都能播），但**写法不一致**。本刀**未改**（不在范围、不影响功能），如实记录。
7. **`playAmbientClip` 只服务 sprite-sheet 角色**（`if (!(renderer instanceof SpritesheetRenderer)) return false`）—— webm 角色走空闲链的另一分支，所以本刀修的是**那一支**，不是这个函数。

---

## 5. 诚实边界（本切片**没有**做到的事）

1. **既有 `pet:preview` 的同源缺陷仍未修**：它也是「挑中一条却播槽位」→ 点 A 可能播 B（11U 已明确不改它以控制回归面）。**本刀只修了空闲链这一处**，两处**同源但未一并修**。
2. **空闲链的触发条件逐位未变**：仍需**空闲 30 秒**、不睡、不省电、无剧本占用、无预览占用、单条冷却 60s。→ 桌宠「自己」做花活的频率仍由这些既有规则决定，本刀**只保证它一旦决定播，就播的是对的那条**。
3. **`ambient_pool` 仍不是 persona-brain 的动作意图来源**：persona-brain 只会发既有 11 个语义状态；空闲链是**独立于模型决策**的宿主侧行为。→ 「桌宠自己会做某个特定花活」仍需另立工单（触发规则或 category → 槽位映射）。
4. **权利边界不变**：随包小鲸是 CC BY-NC-SA 4.0 → 三开关恒 **false**，**不得进入商业发行包**。
5. **页面与动画观感未验收**：E2E 证明的是「真实 `<video>` 在播落在氛围池里的 src」，**不是**「好不好看」；**人眼观感未评**。
6. **首次全量跑失败未能完全解释**（§3.2）—— 不掩盖。
7. **Gemini 娘线仍冻结**（Owner 2026-11-29 决定），本刀零改动。
8. **★ 本刀改了 ECO-15 的一条既有否决**（省电不再否决氛围链）—— 这是**对既有决策的复评**，
   已按 AGENTS.md §2.4 在 [ECO-15-ambient-gate.md](./ECO-15-ambient-gate.md) 留档「复评记录」小节，
   并如实说明理由与未做项。**Owner 若认为该保留否决，本刀可回退**（回退成本：恢复 1 处 `if`）。
9. **★ 省电与氛围链的「降频」联动未做**：更理想的做法是省电期间**降低**氛围链频率而非完全放行；
   本次只做「不再否决」，**未做频率联动**（属另一刀，未立项）。
10. **省电的降帧效果一字未动**：`CanvasSpriteSurface` 的 30fps 节流与 `showGlyphs` 的省电关闭均保留 ——
    本次去掉的只是「省电否决内容」，**不是**去掉省电。
11. **未做真机验收**：E2E 证明的是「真实 Electron 里真实 `<video>` 在播落在氛围池里的 src」，
    **不是**「好不好看」；**页面人眼观感与动画观感均未评**。
