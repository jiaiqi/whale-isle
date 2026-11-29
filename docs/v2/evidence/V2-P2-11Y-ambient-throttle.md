# V2-P2-11Y · 花活真的会发生 —— 接通提示词 + 频率节流 + 修掉「预览被静默丢弃」

> 工单：`V2-P2-11Y`（V2-P2-11 的子切片，接在 11X 之后）
> 分支：`feat/whale-isle-v2-11y-ambient-throttle`（**独立 worktree** `ai-vtuber-workbench-ambient-throttle`，基线 `d5b88ea`）
> 状态：`IMPLEMENTED_UNVERIFIED`（代码 + 单测 + `[E2E-HOST]` 真实 app E2E 已完成；**真实 LLM 下模型是否真的会写标记仍未验**）

---

## 1. 开工前查证：11X 的提示词引导**接在死字段上**

本刀起因是 11X 留下的两个缺口。但开工前的第一件事是查「**11X 到底有没有真的接上模型**」——
查完发现：**没有**。

11X 把花活引导写进了 `packages/shared-protocol/fixtures/blue-whale-maid.json` 的 `systemPromptTemplate`。
但该字段**没有任何生产消费方**：

| 消费方 | 状态 |
| --- | --- |
| `packages/persona-brain/src/persona-engine.ts` 的 `buildSystemPrompt()` | 有实现 |
| `buildSystemPrompt()` 的**生产**调用方 | **不存在**（只有 `persona-engine.spec.ts` 在用） |
| `systemPromptTemplate` 在 `apps/desktop-host/src/**` 的引用 | **零** |

LLM 实际读的 persona 走的是另一条路：

```
llm-prompt.ts 的 system ← personaPrompt 参数
  ← autodrive-host.ts:375  personaPrompt: () => characterNow()?.personaPrompt ?? ''
    ← characterRegistry.selected().personaPrompt
      ← character-registry.ts 里 BUILTIN_CHARACTERS 的**硬编码字符串**
```

**结论**：模型从来没收到过花活引导 → 也就**没有任何理由**去写 `[花活:类别]` →
11X 的「模型表达表演意图」入口实际是**哑的**（解析与派发链是通的，但没人触发它）。

> ★ 这是 11X 自己写下的教训「**判断某能力有没有要看生产消费方，不能看函数存不存在**」
> 的**第三次实例**（前两次：`actionForEmotion` / `speakWithEmotion` 只有 spec 消费；
> 11X 自己的 persona 提示词引导）。11X 在证据 §4.2 写了这条教训，
> 却在同一刀的提示词落点上犯了同样的错。

---

## 2. 采用什么 / 不采用什么 / 为什么

### 采用

1. **把花活引导接到真正生效的 persona prompt** —— 在 `autodrive-host.ts` 的**惰性** `personaPrompt`
   取值处动态拼装（每次决策重新求值 → 「你刚做过什么」始终最新）。
   新增纯函数 `composePersonaPrompt(base, guidance)` 与 `buildAmbientGuidance(state, now, categories)`。
2. **把「桌宠刚做过什么」回喂给模型** —— 提示词里带动态状态（`你刚刚才让桌宠做过一次花活（30s 前）——
   这一轮**不要**再加花活标记`）。这是**治本**：模型自己知道刚做过，就不必靠程序硬拦。
3. **程序侧节流兜底**（治标）—— `throttleAmbientPerform`：花活两次派发之间最小间隔 **120s**；
   间隔是**上限**不是目标频率，该不该做仍由模型决定（D-103 合规：程序只做前置条件）。
4. **最近去重** —— `pickAmbientByCategory` 加可选 `excludeIds` → 连着两次不播同一条；
   该类别被排空时**回落全类别**（宁可重复也不因此不播）。
5. **只读诊断通道** `pet:ambient-runtime-status` —— 返回**真正传给 llm-planner 的那一份**
   persona prompt 与节流状态。**这是防「又写到死字段上」的机制**：以后谁都能直接读到模型实际收到什么。
6. **★ 修掉 `playClip` 的静默丢弃**（本刀最重要的修复，见 §3）。

### 不采用

| 不采用的方案 | 为什么 |
| --- | --- |
| 改 `llm-planner.ts` 的决策 JSON | 该文件已 **498/500 行硬门禁**，且并发会话正在改 `game-bridge-mcp` → 标记法零改动它 |
| 改 `character-core` 的 `DEFAULT_XIAOJING_BASE_PROMPT` | domain 层不该知道「花活」概念；且对自定义角色不生效 |
| 改 `character-registry.ts` 的硬编码 `personaPrompt` | 静态引导**带不了动态状态**（「刚做过什么」是运行时事实）；且与 runtime 引导重复 |
| 继续往 `blue-whale-maid.json` 的 `systemPromptTemplate` 写引导 | **该字段无生产消费方** → 本刀**恢复原样**，引导只放唯一生效处 |
| 跨侧 DOM 诊断通道（主进程 → 渲染层 dataset） | 诊断 IPC 已够 E2E 断言 → 省一条通道 |
| 改「角色切换后 manifest 未就绪」的**产品侧**同步语义 | 修它要改主进程 `characterSelect` 的 IPC 契约（牵动多条既有路径）→ **超出本刀范围**，本刀只做「测试不再依赖脆弱时序」+ 加可观测位 |

---

## 3. ★★ 本刀查出的真凶：预览请求被**静默丢弃**

### 3.1 现象

11X 时代 E2E「首跑偶发失败 2 例」，当时归因为「空闲链插播打断预览」并修掉了 `lastEventAt` 刷新。
但 11Y 加了两个用例后，**11W 的「点哪条播哪条」用例又偶发失败**（修复前实测 **2/4 次失败**，30s poll 超时）。

### 3.2 排查过程（不按 flake 放过）

1. 先猜「切角色后 manifest 未就绪」→ 加了可观测位 `dataset.petCharacterId` + 用例等就绪 → **仍偶发（2/4）** → 猜错了。
2. 加临时诊断（失败时打印 `petCharacterId` / `ambientGate` / video 列表）→ **偶发消失**（3/3 绿）——
   诊断代码本身改变了时序，正是「测不准」的经典陷阱。
3. 改为**读实现**而不是猜 → 在 `packages/pet-renderer/src/webm-renderer.ts` 里找到：

```ts
async playClip(clip, action?) {
  if (this.switching) return; // ★ 预览不因并发切换抛错（**静默让位**）
  this.switching = true;
  ...await standby.play(...) // 切视频要等 video 加载
}
```

**「上一条还没切完就来的请求」被无声吞掉**——不报错、不播、不留痕。
Owner 连点两条预览，若第一条的 webm 加载偏慢，第二条就撞进切换窗口 → **桌宠停在第一条**。

### 3.3 修法

**串行化排队**，一个请求都不丢：

```ts
private clipQueue: Promise<unknown> = Promise.resolve();

async playClip(clip, action?) {
  const task = this.clipQueue.then(() => this.playClipNow(clip, action));
  this.clipQueue = task.then(() => undefined, () => undefined); // 前一个失败也不卡队列
  return task;
}
```

`playClipNow` 里保留一条：队列已保证串行 → 此刻 `switching` 为 true 只可能是**残留**
（清单在切换途中被重载 → epoch 失效 → `finally` 没复位 `switching`，只有 `dispose` 会复位）→ **接管并复位**。

### 3.4 为什么 11X 归因错了

11X 的「预览不刷新空闲时钟」是**真缺陷**（已修，本刀保留）。但它只解释了**一半**：
空闲链插播会让 video 数量变化（11U 用例的 `afterSecond.length === afterFirst.length` 断言会炸），
却解释不了「11W 用例的第一条**根本不出现**」。后者是静默丢弃。

**教训**：「偶发失败」的归因不能只看**最先看到的那条线索**——
本刀若停在「加了等待后仍偶发」，就会把它记成「无法复现的 flake」交出去。

---

## 4. 实测证据（数字与终端输出一致）

### 4.1 单测（`[SIMULATION]`）

| 文件 | 用例数 | 说明 |
| --- | --- | --- |
| `apps/desktop-host/src/main/ambient-runtime.spec.ts` | **15/15**（新建） | 节流门（放行/拒绝/阈值可注入/**时钟回拨仍拒**）/ 记录派发（去重 + 只留 3 条 + **不修改旧状态**）/ 引导文本（**怎么写 + 有哪些类别 + 不要加** + **刚做过 → 明确叫停** + 隔很久 → 只陈述事实 + 从未做过 → **不编造**）/ persona 拼装（两段都在 / 引导空 → 原样 / base 空 → 只留引导） |
| `apps/desktop-host/src/main/ambient-intent.spec.ts` | **15/15**（11X 的 12 + 本刀 3） | 去重：排除最近 clipId → 挑到别的 / **该类别被排空 → 回落全类别** / 排除项不影响别的类别 |
| `packages/pet-renderer/src/webm-renderer.spec.ts` | **39/39**（原 37 + 本刀 2） | ★ **改既有语义**（原「switching 中静默让位（不抛错）」→ 改为「**接管并播**」）/ ★ 新增「连着两次 `playClip`（不等前一个）→ **两条都播**，一个请求都不丢」 |
| `packages/pet-renderer/src/`（全包） | **203/203**（11W 的 202 + 本刀 1） | 未回归 |
| `apps/desktop-host/src/main/`（全目录） | **884 passed + 7 skipped / 891** | 未回归 |

### 4.2 `[E2E-HOST]` 真实 app E2E

`apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **16/16 全绿**（11K/L 既有 7 + 11T 的 2 + 11U 的 2 + 11V 的 1 + 11W 的 1 + 11X 的 1 + **11Y 的 2**）：

**用例 · 花活频率节流**：切回内置小鲸 → 等桌宠窗清单就绪 → 第一次 `petAmbientPerform` 必须 `ok=true`/`dispatched=true`；
**第二次（立刻）必须被拦**：`ok=false` / `dispatched=false` / `clipId=''` / `error` 含「**最小间隔**」（不许静默）。

**用例 · 花活引导真的进了生效的 persona prompt**：

- 诊断通道返回的 persona prompt 必须含 `[花活:类别]` / `intent` / 「不要加」/ **五个类别全在**；
- 且必须**含角色自己的 persona**（「你是」）→ 证明拼接没把 base 吃掉；
- 触发一次花活后：状态里 `lastPerformAt > 0` / `lastCategory` 非空 / `recentClipIds` 非空，
  且 persona prompt 里出现**动态的「你上一次…/你刚刚…」** → 证明引导是**活的**，不是静态文案。

### 4.3 ★ 稳定性与反向对照

| 项目 | 结果 |
| --- | --- |
| 修复**前**（静默丢弃） | E2E **2/4 次失败**（11W 用例，30s poll 超时） |
| 修复**后** | E2E **连跑 4 次 16/16 全绿** |
| ★ 反向对照①（拆掉引导拼装） | E2E 引导用例**失败**（`expected '你是「小鲸」…' to contain '[花活:类别]'`）→ 证明断言非空。**该失败信息同时实证了「11X 的引导从未进过 prompt」** |
| ★ 反向对照②（节流阈值设 0） | E2E 节流用例**失败**（`expected false to be true`）→ 证明断言非空 |
| ★ 反向对照③（**完全还原** `playClip` 到 11Y 之前） | 单测 **2 个新用例失败**；E2E 11W 用例**复现偶发失败（1/3）** → 证明「队列」是真修复、且 11W 偶发的真凶就是静默丢弃 |
| `pnpm typecheck` | 零错误 |
| `pnpm lint:deps` | 零违规（1324 modules / 3270 dependencies） |

### 4.4 本刀顺手加的可观测位

- **渲染层** `document.documentElement.dataset.petCharacterId` —— **当前窗口已加载的清单属于哪个角色**
  （清单加载完成才写）。用途：角色切换是异步重载，切完立刻预览会读到**旧清单** →
  「精确定位」落空 → **回落播槽位**（播的是旧角色的片段）。这是 11U 证据已记的既有缺陷。
  **本刀不修产品侧**（修它要改 `characterSelect` 的 IPC 契约），只让**测试不再依赖这段脆弱时序**。
- **主进程** `pet:ambient-runtime-status`（只读）—— 返回**真正传给 llm-planner 的那一份** persona prompt。

---

## 5. 本轮踩到的真问题

1. **★★ 「让桌宠自己做花活」的入口此前是哑的** —— 11X 的提示词写在一个**没有生产消费方**的字段上。
   教训第三次生效：**判断某能力有没有，要看生产消费方**（函数存在 ≠ 被调用）。
2. **★★ 预览请求被静默丢弃** —— `playClip` 的 `if (this.switching) return;` 让连点两条时第二条无声消失。
   这是 11W/11X 偶发失败的真凶；11X 当时归因给空闲链插播，**只对了一半**。
3. **★ 「加了等待仍偶发」不等于「猜对了」** —— 我先猜「manifest 未就绪」，加了等待仍偶发；
   加诊断后偶发**消失**（诊断改变了时序）→ 说明「用诊断抓现场」这条路在这个场景下走不通，
   **只能读实现**。
4. **★ 反向对照必须针对真正的修复点** —— 第一次反向对照只改了「残留复位」却没拆「队列」→ 3/3 全绿，
   差点得出「修复无效」的错误结论。
5. **worktree 依赖包未 build** —— `@workbench/plugin-kit` → `@workbench/ecosystem-catalog` → `desktop-host`
   逐级报错（并发会话新代码引入的依赖，与本刀无关）。
6. **JS 模板字符串里的反引号嵌套** —— 写 `ambient-runtime.ts` 时 `\`[花活:类别]\`` 被外层模板字符串吃掉转义 →
   解析错误。改用单引号拼接解决。
7. **JS 里的 `\n` 会被外层模板字符串吃成真换行** —— 传给 bash 的 python 脚本因此语法错误 →
   改用 `tools.write` 写脚本文件再执行。

---

## 6. 诚实边界（本切片**没有**做到的事）

1. **★★ 「模型是否真的会写 `[花活:类别]`」仍未验** —— 本刀把引导**接到了生效路径**并可观测，
   但「模型在真实 LLM 下会不会照做」需要**真实 LLM + 真实游戏回合**才能观察。
   **本刀只把「哑入口」变成了「通电的入口」，不等于「已观察到模型写字」。**
2. **★ 「角色切换后 manifest 未就绪」的产品侧缺陷未修** —— 只做了可观测位 + 测试加固。
   真实场景下 Owner 切完角色**立刻**预览，仍可能播到旧角色的片段（概率性）。
   → **建议另立工单**修 `characterSelect` 的同步语义。
3. **★ 节流阈值 120s 是我定的默认值** —— 参照既有口径（空闲窗 30s、同动作冷却 60s）取更保守值。
   **真实手感未经 Owner 评估**；阈值改一个常量即可（回退成本 = 1 行）。
4. **★ 引导文案的措辞未经真实 LLM 验证** —— 「你刚刚才让桌宠做过一次花活…这一轮不要再加」
   是否真能抑制模型乱写，**未验**。
5. **花活仍只在模型回合发生** —— 桌宠没有独立主脑；「没人说话时」由 11V 空闲链覆盖（两者互补）。
6. **「模型回合之外主动花活」未另立工单** —— 查证后判定**已由 11V 空闲链覆盖**
   （宿主侧定时器播氛围片段），再另开一刀会与空闲链语义重复。
7. **主人强制命令（`planner='remote'`）仍不触发** —— 那是主人的指令，不是模型的自主表达。
8. **未做真机人工验收** —— E2E 证明的是「真实 `<video>` 在播被挑中的那一条」，**不是**「好不好看」。
9. **权利边界不变** —— 随包小鲸 CC BY-NC-SA 4.0 → 三开关恒 **false**，**不得进商业发行包**。
10. **Gemini 娘线仍冻结**，本刀零改动。

---

## 7. 入库经过

本刀在**独立 worktree** `ai-vtuber-workbench-ambient-throttle`（分支 `feat/whale-isle-v2-11y-ambient-throttle`，
基线 `d5b88ea`）开发，**不触碰主工作区**；验证通过后再合回 `feat/whale-isle-v2`。

**业务源码 7 个**（≤8 ✓）：`ambient-runtime.ts`（新）/ `ambient-intent.ts` / `autodrive-host.ts` /
`preload/index.ts` / `renderer/director/bridge.ts` / `renderer/pet-stage/main.ts` /
`packages/pet-renderer/src/webm-renderer.ts` / `blue-whale-maid.json`。

**回退成本**：删 `ambient-runtime.ts` + 还原 `autodrive-host.ts` 的接线 + 还原 `webm-renderer.ts` 的 `playClip`
（队列）+ 还原 pet-stage 的 dataset 一行 + 还原 `blue-whale-maid.json`（本刀已恢复原样）。
**不动 shared-protocol 契约、不动 `llm-planner.ts`、不动 `game-bridge-mcp` 包。**

**★ 归属说明（诚实性）**：dsh-pet 的「分类随机链」既不精确到条、也没有「模型表达表演意图」这层；
「模型自主表达 + 程序按类别挑素材 + 提示词回喂状态 + 频率节流」**全部是鲸屿自研**，不是移植 dsh-pet 的行为。

---

## 8. ★ Owner 决策落档（2026-11-29）

Owner 原话：「**都按照你的建议继续，权利人授权 + Gemini 名称商标审查不需要，我这个不商用，
本地生成路线不立项，暂时先只用小鲸的角色和素材**」。

这一条决策**同时关掉三件事**，本刀已在下列原证据文档写「Owner 决策记录」小节：

| 项 | 原状态 | Owner 决策后的状态 |
| --- | --- | --- |
| 权利人授权 | ⏳ 未取得 | **不再需要**（Owner 明确不商用）→ **已决策关闭**（不再是「待办未完成」） |
| Gemini 名称商标审查 | ⏳ 未做 | **不再需要**（同上）→ **已决策关闭** |
| 本地生成路线（MLX / ComfyUI） | 未立项 | **不立项**（Owner 决策） |
| 视频生成 Provider + 首期预算 | 🔴 BLOCKED | **暂缓**（随「只用小鲸现有素材」一并暂缓） |
| Gemini 娘线（11F/11I/11M/11N/11O/11P/11Q/11R） | 已实现·暂缓 | **维持暂缓**（Owner 确认「暂时先只用小鲸」） |

★ **必须说清的一件事**：三开关（`allowCommercial` / `allowLivestream` / `allowRedistribution`）
**仍然恒为 `false`** —— 但依据变了：

- 以前是「**权利人授权未取得** → 暂时 false」（待办未完成）；
- 现在是「**Owner 明确决定不商用** → false 是**正确且终局**的状态」（已决策关闭）。

**素材本身的 CC BY-NC-SA 4.0（禁商用）没有因为这次决策而改变** ——
Owner 不商用 = 该约束**恰好被接受**，而不是该约束**消失了**。
**任何进入商业发行包的动作仍被素材许可挡住。**
