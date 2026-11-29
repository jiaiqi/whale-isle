# V2-P2-11W · 修「点 A 播 B」——预览必须播 Owner 点的那一条

> **状态**：`IMPLEMENTED_UNVERIFIED`（本刀只改预览路径；`pet:preview` 的广播语义与「播槽位」语义**逐位未变**）
> **Owner 决定**（2026-11-29）：「开刀修，复用共享纯函数」
> **前置**：V2-P2-11U（手动预览某一条）、V2-P2-11V（空闲链真的播氛围片段）

---

## 1. 背景：11U 与 11V 两次明确留下、但一直没修的同一个缺陷

既有 `pet:preview` 通道（中控台「推到桌面桌宠试播」走的就是它）**拿到了 `clipId`，却不用它** ——
它只用来「反查这属于哪个槽位」，然后播**整个槽位**：

```ts
// 修复前（apps/desktop-host/src/renderer/pet-stage/main.ts · onPetPreview）
const slotAction = previewActionFor(detail.clipId);      // clipId → 槽位
const slotClip = manifest?.actions.flatMap((a) => a.clips).find((c) => c.clipId === detail.clipId);
if (slotAction && slotClip) {
  void renderer.play(slotAction).catch(() => undefined);   // ★ 明明拿到了 slotClip，却播整个槽位
}
```

而渲染器的 `play(action)` 内部是**按权重在槽位里随机挑**：

| 渲染器 | `play(action)` 的实现 | 位置 |
| --- | --- | --- |
| `WebmVideoRenderer` | `const clip = this.pickClip(entry.clips);` | `packages/pet-renderer/src/webm-renderer.ts` |
| `SpritesheetRenderer` | `const clip = pickClip(entry.clips, this.rng);` | `packages/pet-renderer/src/spritesheet-renderer.ts` |

→ **Owner 在动作库里点 A，桌宠播 B**（槽位内多片段时按权重随机挑中另一条）。
→ 11U 的证据 §「为什么不能直接用既有的 `pets:preview`」把它列为**既有缺陷**；
→ 11V 的证据 §5 第 1 条也写着「既有 `pet:preview` 的同源缺陷**仍未修**（点 A 可能播 B）」。

**受害路径（真实链路）**：

```
中控台「推到桌面桌宠试播」按钮（action-player.tsx · data-push-preview）
  → window.directorBridge.petsPreview(slot, selected.clipId)
  → ipcMain.handle('pets:preview')（全窗广播，autodrive-host.ts）
  → 桌宠窗收到 'pet:preview' { action, clipId }
  → ★ 缺陷点：拿到 clipId 却播整个槽位 → 槽位内随机挑
```

## 2. 采用什么 / 不采用什么 / 为什么

### 采用

1. **新增可单测的纯函数 `findManifestClip(manifest, clipId)`**（`packages/pet-renderer/src/manifest-clip-lookup.ts`）
   —— 「在清单里精确定位这一条」：① 先查动作槽位 `actions[].clips[]`（命中则带上它的 `actionState`）；
   ② 再查氛围池 `ambientPool[]`（命中则用**共享的** `toPlayableAmbientClip` 补齐）；③ 两处都没有 → 返回 `null`（**不猜**）。
2. **新增渲染器分派函数 `playManifestClipHit(hit)`**（`pet-stage/main.ts`）——
   `PoseSkinRenderer` → `playPose(clipId)`；`WebmVideoRenderer` → `playClip(clip, action)`；
   `SpritesheetRenderer` → `playClip(clip)`。
3. **`onPetPreview` 的 `clipId` 分支改为「先精确定位 → 播那一条」**；
   清单里没有这一条 → **回落既有语义**（播 `detail.action` 槽位），**不猜**。
4. **11U 的 `onPreviewClip` 改为复用同一条查找规则**（消除两份「找 clip」实现，避免漂移）。
5. **`__random__` 分支改用共享的 `toPlayableAmbientClip`**（与 11V 空闲链同一份补齐规则；权重 0..100→0..1 换算修正）。
6. **删除失去调用方的 `previewActionFor`**（查找与播放统一走 `findManifestClip` + `playManifestClipHit`）。

### 不采用

| 方案 | 为什么不用 |
| --- | --- |
| 改 `pet:preview` 的 IPC 形状（`{action, clipId}`） | 既有 4 处调用方（`index.ts` ×4、`pet-control-host.ts`、`autodrive-host.ts`、`action-player.tsx`）**零改动**即可受益 → 不动契约 |
| 把「全窗广播」改成定向发送 | 全窗广播是 `pets:preview` 的**设计意图**（「让所有桌宠做同一个动作」，autodrive / 验收台依赖它）。**缺陷是「点 A 播 B」，不是广播** → 动广播语义会扩大回归面 |
| 改 `renderer.play(action)` 的槽位随机语义 | 「播一个动作 = 该动作下随机挑一条」是**正确语义**（动作 = 一类片段）。**只有预览需要精确到条** |
| 在渲染层加「指定 clipId」的 `play` 重载 | 会把「预览」语义塞进渲染层 → 渲染层要开始理解 clipId 寻址，属越层 |
| 改 `pet:preview-clip`（11U 精确通道）的对外语义 | 只让它**内部**复用同一条查找规则，对外一字不变 |
| 动 sprite 角色的 fps 取值差异（`playAmbientClip` 用 `sprite?.sampleFps ?? 12` vs `toPlayableAmbientClip` 硬编码 24） | 属**另一议题**（sprite 专用路径），本刀不扩大范围 → 如实记录 |

## 3. 实测证据（数字与终端输出一致）

### 3.1 单测（`[SIMULATION]`）

| 文件 | 用例数 | 说明 |
| --- | --- | --- |
| `packages/pet-renderer/src/manifest-clip-lookup.spec.ts` | **7/7**（新建） | ① 槽位命中 → 返回那一条 + 归属槽位；② **★ 槽位内有多条 clip → 精确返回被点的那一条**（不是另一条）；③ 氛围池命中 → 返回补齐后的片段、**不带** action、权重已换算；④ 清单里没有 → `null`（不猜）；⑤ 槽位优先于氛围池；⑥ 氛围池为空时边界；⑦ **真实随包小鲸清单 39 条槽位片段逐条命中且槽位正确 + 75 条氛围片段逐条命中且无槽位** |
| `packages/pet-renderer/src/`（全包 16 个 spec） | **202/202** | 11W 新增 7 例（195 → 202），其余未回归 |

### 3.2 `[E2E-HOST]` 真实 app E2E

`apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` **13/13 全绿**（11K/L 既有 7 + 11T 的 2 + 11U 的 2 + 11V 的 1 + **11W 新增 1**）：

**用例 · 动作试播：点哪条播哪条（同槽位连续两条，第二条必须替换第一条）**（真实 Electron，读真实 DOM）：

- 切回**内置小鲸**（真实 webm 素材、随包入库）
- 从**真实清单**里挑一个「槽位内有多条 clip」的槽位（`eat_rice` / `sing_stage` 各 6 条），取**前两条**（不硬编码中文名）
- 走**既有 `pet:preview` 通道**（`petsPreview(slot, clipId)`，与中控台按钮同一条路）
- ① 预览第一条 → 断言舞台 `<video>` 的 src 出现**这一条**
- ② 预览**同一槽位**的第二条 → 断言 src 出现**第二条**且**第一条已消失**

### 3.3 ★ 反向对照（证明断言非空）

把修复**临时回退**成旧行为（`renderer.play(槽位)`）并重建 → 新用例**失败**：

```
× 动作试播：点哪条播哪条（同槽位连续两条，第二条必须替换第一条） 30048ms
AssertionError: expected false to be true
Caused by: Error: Matcher did not succeed in time.
```

→ 还原修复后复跑 **13/13 全绿**。**该用例确实能抓住这个缺陷**，不是空断言。

### 3.4 为什么这个反证是**确定性**的（不是概率）

`play(action)` 有**同动作短路**：`if (action === this.activeAction && !opts?.force) return;` ——
旧行为连续预览**同一槽位**的两条时，第二步会因短路**根本不播** →
「第二条必须出现、第一条必须消失」**必失败**（无论第一步随机挑中哪一条）。
修复后走 `playClip(clip, action)`，**不受同动作短路影响** → 第二步照播。

### 3.5 类型与边界

`pnpm typecheck` 零错误；`pnpm lint:deps` 零违规；`pnpm --filter @workbench/pet-renderer build` +
`pnpm --filter @workbench/desktop-host build` 四入口打包通过；`pnpm verify:gate` **8 过 / 0 跳过 / 0 待接线**。

## 4. 本轮踩到的真问题

1. **★ 同一个缺陷藏了三层，换一层就看不见**：
   - 第 1 层（11U 看到的）：`pets:preview` **全窗广播** → 多桌宠时全都播；
   - 第 2 层（本刀修的）：`clipId` 被**降级成槽位查询** → 播整个槽位 → 槽位内随机挑；
   - 第 3 层（为什么能做成确定性反证）：`play(action)` 的**同动作短路** → 连续预览第二条根本不播。
   只修第 1 层（11U 的做法：新开精确通道）能解决「精确通道」这一路，**但既有通道的缺陷原样留着** ——
   于是 Owner 会遇到「两条预览入口，一个准一个不准」。
2. **★ `slugOf` 让内置小鲸够不到动作库按钮**：`slugOf('blue-whale-maid')` 返回 `''`（内置小鲸没有随包 slug）→
   `hasOwnPack === false` → `canPushToDesktop === false` → 「推到桌面桌宠试播」按钮**恒灰**。
   → 本刀的 E2E 因此**从 `petsPreview` bridge 直接发起**（与按钮同一条 IPC 通路），**没有点那个按钮**（如实记录）。
3. **★ 反向对照必须做**：新用例第一次就通过并不能证明它能抓住缺陷 ——
   临时回退修复后它**确实失败**，这条证据才让「13/13 全绿」有意义。
4. **契约不允许空 `actions`**（schema 要求 ≥1 项）→ 第一版「空清单」用例**直接 parse 失败**；
   改用「氛围池为空」这个**真实可能**的边界（清单只登记语义槽位）。
5. **`pickAmbient` 返回的是精简形状**（`{clipId, webmPath, category}`，**没有** `weight`）→
   `__random__` 分支必须回 `ambientPool` 里 `find` 回完整条目才能补齐；否则权重无从换算。

## 5. 诚实边界（本切片**没有**做到的事）

1. **★ aboutme 精灵图路径未在 E2E 验**：修复对 `SpritesheetRenderer` **同样生效**（`playManifestClipHit` 的 else 分支），
   但**随包精灵图素材未入库**（`packages/pet-renderer/assets/aboutme-pets/pets/` 在干净 checkout 下为空）→
   **无法在真机验精灵图角色的「点哪条播哪条」**。这是**本刀最大的未验面**。
2. **★ E2E 没点 UI 按钮**：因上一条（内置小鲸按钮恒灰），走的是 `petsPreview` bridge 直接发起 ——
   **与按钮同一条 IPC 通路**，但**按钮本身的可点性未验**。
3. **`pet:preview` 仍是全窗广播**：`pets:preview` 会发给**所有**桌宠窗（设计意图：让所有桌宠做同一个动作）→
   多桌宠时**每个桌宠都会播自己那条**（各角色清单不同 → 各播各的同 clipId）。**本刀未改广播语义**。
4. **播「槽位」的语义逐位未变**：`clipId === null` 时仍走 `renderer.play(detail.action)` → 槽位内随机挑。
   这是**正确语义**（播一个动作 = 该动作下随机一条），**本刀不动**。
5. **sprite 专用路径的 fps 差异未动**：`playAmbientClip` 用 `sprite?.sampleFps ?? 12`，
   `toPlayableAmbientClip` 硬编码 `fps: 24` → 对 sprite 角色的氛围片段，帧率可能不对。**属另一议题**。
6. **`11U` 的 `pet:preview-clip` 对外语义一字未变**（只内部改为复用共享查找）。
7. **权重换算的修正不改变本次行为**：单条 `playClip` 时权重不参与挑选 → 只影响数据正确性。
8. **未做真机人工验收**：E2E 证明的是「真实 `<video>` 在播被点的那一条」，**不是**「好不好看」；
   **动画观感未评**。
9. **权利边界不变**：随包小鲸 CC BY-NC-SA 4.0 → 三开关恒 **false**，**不得进商业发行包**。
10. **Gemini 娘线仍冻结**，本刀零改动。

---

## 6. 入库经过

本刀的代码与文档随本工单的提交一并入库（提交信息载明采用 / 不采用 / 根因 / 回退成本）。

**回退成本**：改动集中在 `apps/desktop-host/src/renderer/pet-stage/main.ts` 的两个 handler + 一个模块级函数，
加上 `packages/pet-renderer/src/manifest-clip-lookup.ts`（新增）与 `index.ts`（一行导出）——
**不改任何 IPC 契约、不改任何渲染器**。回退 = 恢复 `onPetPreview` 的原三个分支（1 段）。

**★ 归属说明（诚实性）**：dsh-pet 的「分类随机链」**不精确到条**（带文字的分类不参与随机链，见
[REFERENCE-dsh-pet.md](../../REFERENCE-dsh-pet.md)）→ **「预览要精确到条」是鲸屿自研增强，不是移植 dsh-pet 的行为**。

---

## ★ 复评记录（2026-11-29 · V2-P2-11Y）

11Y 在补 11X 的缺口时，**复现出本证据里的 E2E 偶发失败**（实测 **2/4 次失败**，30s poll 超时），
逐条查因后定位到**本刀的语义缺口**：

| 项 | 内容 |
| --- | --- |
| **缺陷** | `packages/pet-renderer/src/webm-renderer.ts` 的 `playClip` 开头是 `if (this.switching) return;` —— 「上一条还没切完就到的请求」被**静默丢弃**（不报错、不播、不留痕）。Owner 连点两条预览，若第一条 webm 加载偏慢，第二条就撞进切换窗口 → **桌宠停在第一条** |
| **本刀的语义要求** | 「点哪条播哪条」的**第二条必须替换第一条**（本证据的验收标准）→ 请求**不许丢** |
| **改法** | 改为**串行化排队**（`clipQueue`）：后一条排到前一条之后执行，一个请求都不丢；队列内若 `switching` 为 true 则视为**残留**（清单重载致 epoch 失效，`finally` 未复位）→ 接管并复位 |
| **改的既有语义** | 原单测「switching 中静默让位（不抛错）」→ 改为「**接管并播**」。**改既有决策按 §2.4 在此留痕** |
| **反向对照** | 完全还原 `playClip` 到 11Y 之前 → 单测 **2 个新用例失败**、E2E **11W 用例复现偶发失败（1/3）** → 证明「队列」是真修复、且本证据里的偶发真凶就是静默丢弃 |
| **11X 的归因纠正** | 11X 把偶发失败归因为「空闲链插播打断预览」（**该缺陷真实存在且已修**），但它只解释了**一半** —— 解释不了「第一条**根本不出现**」。后者是静默丢弃 |
| **回退成本** | 还原 `playClip` 为「`if (this.switching) return;`」+ 删 `clipQueue` 与 `playClipNow`；**同时必须把单测改回原语义**（否则单测会红） |
| **Owner 追认** | ⏳ **待 Owner 追认**（本刀为修既有缺陷而改既有语义，理由已摊开；回退通道保留） |

★ **产品影响（不只测试）**：修复前，Owner 在中控台连点两条「预览」时，**第二条可能被无声吞掉** ——
桌宠毫无反应且不报错。这是**真实的用户可见缺陷**，不只是测试问题。
