# V2-P2-11U · 手动预览某一条片段 —— 让 75 个 ambient_pool 片段可被明确触发

> 日期：2026-11-29 ｜ 状态：`IMPLEMENTED_UNVERIFIED` ｜ 工单：ROADMAP `V2-P2-11T` 的后续切片 `V2-P2-11U`
> 承接：V2-P2-11T 把小鲸随包清单的 `ambientPool` **75 个片段提升为正式动作槽位 `ambient_pool`**，并在证据 §5 留了一条诚实边界：「**`ambient_pool` 槽位不会被自动触发**……要等『手动播放某 clip』的入口」。**本切片就是补这一条。**

---

## 1. 背景：为什么不能直接用既有的 `pets:preview`

仓里**早就有**一条预览通路（`autodrive-host.ts` 的 `pets:preview` → 主进程广播 → `petStage.onPetPreview` → pet-stage 播放），但它**不满足「预览某一条片段」**：

| 既有问题 | 后果 |
| --- | --- |
| **`for (const wc of windows)` 全窗广播** | 多桌宠时**所有桌宠**都播，而播的是各自的同名片段（多数根本不是这一条） |
| **槽位命中时走 `renderer.play(slotAction)`** | 槽位内多片段按权重**随机挑** → 「Owner 点 A、桌宠播 B」→ **预览等于无效** |
| **`action-player.tsx` 已经在用这条路**（`petsPreview(slot, selected.clipId)`） | 点某条却播同槽位的另一条 —— 这是**既有缺陷**，不是 11U 引入的 |

所以本切片**新开一条精确通道**，不动既有 `pet:preview` 的语义（避免影响 sprite-sheet 体系与验收台）。

---

## 2. 采用什么 / 不采用什么 / 为什么

### 采用

1. **新增精确通道 `pet:preview-clip`**（主进程 → 目标角色的 pet-stage 窗）：入参 `{ characterId, clipId }`；**只发给那个角色的窗口**。
2. **`PetWindowManager.findByCharacterId(characterId)`**：按窗口偏好里的 `characterId` 精确命中窗口；**该角色的窗口没开就返回 null**，调用方**如实报错**（「请先在角色列表选中它再预览」），**不静默、不广播给别的窗口**。
3. **pet-stage 侧播「指定的那一条」**：先在**动作槽位**里找（含 11T 提升的 `ambient_pool` 75 条）→ 再到**氛围池**里找（不在任何槽位的）→ **两处都没有就不播也不假装**。命中后走 `renderer.playClip(clip, action?)`（webm 角色）或 `playPose`（pose-skin）。
4. **UI**：工坊「视频动作注册」页签的**每条已注册片段**加一个「预览」按钮（`data-action-clip-preview`），提示写明「播完约 6 秒回待机」。
5. **预览完回待机**：复用既有 `previewTimer`（`AMBIENT_PLAY_MS = 6000`）→ 与既有 preview 同一节奏，不改桌宠长期状态。
6. **视图契约用主进程本地 Zod**（同 11K/11T 口径：不出进程、不进 JSON Schema）。

### 不采用

- **不改既有 `pet:preview` 的语义**：它在 sprite-sheet 体系（`action-player`）与验收台里有既有调用方，改「播槽位 → 播指定 clip」会牵动一片；11U 用**新通道**精确解决，不扩大回归面。
- **不新增媒体服务器 / 不改渲染层装载**：素材路径仍走渲染层既有的 `assets/` → `./assets/` 改写（11T 的零复制前提）。
- **不在预览时自动切角色 / 自动开窗**：那是副作用；窗口没开就如实报错，让 Owner 先在角色列表选中该角色。
- **不把预览做成「动作剧本」**：预览是一次性播放，不进 `scripts` 通道。

---

## 3. 实测证据（数字与终端输出一致）

### 3.1 单测

| 文件 | 用例数 | 说明 |
| --- | --- | --- |
| `apps/desktop-host/src/main/pet-window-manager.spec.ts` | **18/18** | 11U 新增 1 例：`findByCharacterId` 只返回该角色的窗口、没打开返回 null、**窗口已销毁不得返回死窗口** |
| `apps/desktop-host/src/main/pet-action-host.spec.ts` | **4/4** | 通道数断言随本切片更新为 **8** 条（含 `pet:preview-clip`） |
| `apps/desktop-host/src/main/pet-action-registration.spec.ts` | **18/18** | 11T 既有，未回归 |
| `media.spec` + `platform-ledger-model.spec` + `shared-protocol/index.spec` | **53/53** | 11 系列其它单测，未回归 |

### 3.2 `[E2E-HOST]` 真实 app E2E

`apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **11/11 全绿**（11K/L 既有 7 + 11T 的 2 + **11U 新增 2**）：

**用例 1 · 手动预览：点哪条播哪条**（真实 Electron，读真实 DOM）：

- 从**副本角色的真实清单**里取前两条 `ambientPool` 片段（**不硬编码中文名**）
- 先断言 IPC **真派发**：`petPreviewClip` 返回 `ok=true` 且 `dispatched=true`（窗口确实找到、消息确实发出）
- 点第一条的「预览」→ 轮询桌宠舞台**真实 `<video>`** 的 `src` + `currentSrc` → **必须出现第一条的文件名**；且**此时不得出现第二条**（还没点它）
- 点第二条的「预览」→ 舞台上**必须出现第二条** → **反证「不是槽位内随机挑、也不是永远播第一条」**
- 预览走精确通道 → **桌宠窗口数量不变**（不会把别的桌宠拽进来）

**用例 2 · 预览找不到该角色的窗口时如实报错**：对没打开的角色调 `petPreviewClip` → `ok=false`、`dispatched=false`、错误信息含「**未打开**」→ **不静默、不误播别的角色**。

### 3.3 类型与边界

`pnpm typecheck` 零错误；`pnpm lint:deps` 零违规；`pnpm --filter @workbench/desktop-host build` 四入口打包通过；`pnpm verify:gate` **8 过 / 0 跳过 / 0 待接线**。

---

## 4. 本轮踩到的真问题

1. **★ 断言写错，差点误判功能失败**：我按 11J 的教训（中文名会被 `pathToFileURL` 百分号编码）去断言 `src` 里含 `encodeURIComponent(clipId)`，结果 **poll 30 秒超时**。加诊断后发现真相：渲染层把 `assets/...` 改写成 `./assets/...` 后，**`src` 属性是未编码的中文**，而**`currentSrc` 才是浏览器解析后的百分号编码绝对 URL** → **两种编码都得查**。顺带发现**预览其实一直是成功的**（`readyState=4`，真实解码完成）—— 是断言在骗人，不是功能在骗人。
2. **`patch(agentId, {characterId})` 不重载窗口**：切角色只改窗口偏好 + 发 `pet:character-changed`（pet-stage 据此重载清单 ✓），但**窗口 URL 里的 `characterId` 参数保持旧值**。→ 精确路由用的是 `preference.characterId`（窗口「自称」的角色），而窗口实际加载的清单由 pet-stage 的重载事件决定，**两者在切角色到重载完成之间短暂不同步**。这是**既有边缘缺陷**，本刀不扩大范围去改它。
3. **`PetWindowManager` 在 `registerPetActionIpc` 之后才 `new`**：注册宿主时窗口管理器还不存在 → options 传**取值函数** `() => petWindowManager` 而不是实例，让 IPC 在**调用时**求值，避开初始化顺序。
4. **既有 `pet:preview` 的槽位命中路径会随机挑片段**（`renderer.play(slot)`）—— 这正是不能直接复用它做「预览某一条」的原因，也是本刀新开精确通道的根据。

---

## 5. 诚实边界（本切片**没有**做到的事）

1. **窗口「自称角色」与实际加载清单可能短暂不同步**（见 §4-2）：预览路由按偏好里的 characterId 命中窗口；切角色后到 pet-stage 重载清单完成前，两者可能不一致。**正常使用时（切完角色再预览）是一致的。**
2. **该角色的桌宠窗口没开就预览不了**（如实报错，不自动开窗、不自动切角色）—— 这是有意的：**凭空开窗/切角色是副作用**。
3. **预览播完 6 秒回待机**（与既有 preview 同节奏）；预览**不进动作剧本**、**不写资产版本**、**不留日志**。
4. **`ambient_pool` 的 75 个片段现在「可被明确触发」**，但**仍不会被 persona-brain 自动触发**（它只发既有 11 个语义状态）—— 想让桌宠「自己」做某个花活，仍需另一个工单（把 category 映射到既有槽位，或加触发规则）。
5. **权利边界不变**：随包小鲸是 CC BY-NC-SA 4.0 → 副本继承 `DEV_ONLY_NON_COMMERCIAL`，三开关恒 **false**，**不得进入商业发行包**。
6. **页面人眼观感未验收**：只验功能与状态，**没人眼看**这屏好不好用（新增的「预览」按钮与错误提示）。
7. **动画观感未评**：E2E 证明的是**真实 `<video>` 在播指定的那一条**（`readyState=4` = 真实解码完成），**不是**「看起来好不好看」。
8. **Gemini 娘线仍冻结**（Owner 2026-11-29 决定），本刀零改动。
