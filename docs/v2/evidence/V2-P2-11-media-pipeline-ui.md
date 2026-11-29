# V2-P2-11L · 工坊「外部产物处理 + 候选审核」——手动生产闭环最后一公里搬进软件

- **工单**：`V2-P2-11L`（`V2-P2-11` 子切片，接在 11H 处理段 / 11I 导出 CLI / 11J 注册回滚 / 11K 注册页签之后）
- **状态**：`IMPLEMENTED_UNVERIFIED`（代码 + 单测 + **`[E2E-HOST]` 真实 app E2E** 已完成；**真实外部平台产物与人眼观感未验**）
- **分支**：`feat/whale-isle-v2`
- **本轮改动文件（8 个业务源码 + 2 个测试）**：
  | 文件 | 性质 | 说明 |
  | --- | --- | --- |
  | `apps/desktop-host/src/renderer/director/pet-studio/media-candidate-panel.tsx` | 新增（504 行） | 处理段表单 + 候选池 + 人工审核 + 一键注册 |
  | `apps/desktop-host/src/main/v2-kernel-host.ts` | 修改 | 媒体网关注入**惰性** Chromium 抽帧器；新增 `v2:media-manual-import` IPC |
  | `apps/desktop-host/src/main/manual-media-host.ts` | 修改 | 抽帧失败 → **诚实降级到 L1 + 告警**，不整单失败 |
  | `apps/desktop-host/src/main/manual-media-host.spec.ts` | 修改 | 新增「抽帧器失败时诚实降级」用例 |
  | `apps/desktop-host/src/main/pet-action-host.ts` | 修改 | `actionState` 收紧为契约类型 `PetActionState` |
  | `apps/desktop-host/src/preload/index.ts` | 修改 | 桥方法 `v2MediaManualImport` |
  | `apps/desktop-host/src/renderer/director/bridge.ts` | 修改 | 桥类型 |
  | `apps/desktop-host/src/renderer/director/pet-studio/action-clip-panel.tsx` | 修改 | 改为接收 catalog/slots/reloadToken props（清单只拉一份） |
  | `apps/desktop-host/src/renderer/director/pet-studio/index.tsx` | 修改 | 统一拉 114 项清单并挂载两个面板 |
  | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` | 修改（1 → 3 例） | 新增「外部 mp4 → 处理段 → 审核 → 注册」全链路 |

---

## 1. 背景：11K 的诚实边界里写着「处理段仍在软件外」

11K 的证据文档第 5 条明确写着：

> **处理段（11H）仍在软件外**：UI 只接注册，「探测→抠像→归一化→转码→像素级 alpha 实测」仍要跑 CLI。

也就是说 11K 交付后，用户的实际动作是：终端跑 `pnpm import:xiaoxing` → 复制一段 JSON 报告 → 打开软件 → 粘贴路径注册。
**闭环还差最后这一公里**，且「复制报告」这一步天然会丢字段（alpha 证据等级、脚底偏差、告警）。

本切片把处理段搬进软件，并且**接上 11K 的注册通道**，让「外部产物 → 桌宠真的会播」在一个界面里走完。

## 2. 决策声明

### 2.1 采用什么

| 决策 | 理由 |
| --- | --- |
| **给媒体网关配 Chromium 抽帧器**（`manualMeasurer`） | 11H 的处理段在 CLI 里跑时**拿不到像素级 alpha 证据**（ffmpeg 的 matroska 解复用器不暴露 VP9 的 alpha 轨）→ 报告只能标 `intermediate-frame`。装进 Electron 主进程后，产出物的 alpha 真值由**应用真实解码器**实测 → `alphaSource=chromium-frame`。 |
| **抽帧器必须惰性** | `ChromiumFrameMeasurer` 构造是惰性的（隐藏窗口在第一次真正测量时才创建），故每次启动**不增加窗口开销**；不能改成 `createChromiumFrameMeasurer`（那会**立即**建窗）。 |
| **抽帧失败 → 诚实降级到 L1 + 告警，不整单失败** | 抽帧器是**证据增强器**不是产线依赖。Chromium 窗口创建失败不该让整张单子作废——产出物照常落地，但 `alphaSource` 必须降级、失败原因必须进告警。**降级不降级，报告自己说了算。** |
| **复用既有 `reviewCandidate` 审核链路** | 11H 的 `submitManualImport` 已经把产物落成既有 `MediaCandidateItem` → 候选审核 UI 直接复用 `v2:media-review`，**不造第二套审核流程**。 |
| **候选通过后一键注册，复用 11K 注册通道** | `pet:action-clip-import` 一条通道；路径即候选产出物。**注册一次，桌宠清单里真的多一条。** |
| **114 项清单只拉一份** | 注册面板与候选池面板都需要清单归属（槽位/类别/权重）→ 由 `pet-studio/index.tsx` 统一拉取，两个面板吃 props。避免同一屏两次 IPC。 |
| **`actionState` 收紧为契约类型** | `PetActionCatalogItem.actionState` 原为 `string`；收紧为 `PetActionState`（SSOT 在 shared-protocol），非法值在主进程读取清单时即被丢弃。 |
| **权利三开关界面上不可放开** | 沿用 11K 口径：商用/直播/再分发默认全 `false`，**不提供放开入口**（需权利人授权 + 商标审查，是人工决策）。 |
| **候选面板显示 alpha 证据等级** | 三值如实映射：`chromium-frame`=真实解码器实测 / `intermediate-frame`=中间帧推断（未实测）/ `none`=未实测。**标签不冒充像素证据。** |

### 2.2 不采用什么

| 不采用 | 理由 |
| --- | --- |
| 在 UI 里做「一键生成」 | 视频生成 Provider **未指定**，账号只有 Owner 有；UI 里放生成入口等于诱导消耗付费额度。 |
| 把 11H 的处理段重写成另一套 | 处理段是 11H 的既有能力，本切片只是**给它接上真实抽帧器**并搬进 UI。**不重写、不另建。** |
| 为候选审核另做一套状态机 | 既有 `reviewCandidate` 已够用；另做一套就是两套事实源。 |
| 自动批准候选 | 审核是**人工环节**；11I 纪律：文件存在 ≠ 已产出，自动 QA 通过 ≠ 人眼通过。 |
| 处理失败时静默吞掉 | 降级必须**带告警上屏**，否则用户以为拿到的是 chromium-frame 级证据。 |

## 3. 实现要点

### 3.1 三段接线

```
渲染层表单（media-candidate-panel.tsx）
   ↓ window.directorBridge.v2MediaManualImport
preload 桥（v2MediaManualImport）
   ↓ IPC v2:media-manual-import
主进程（v2-kernel-host.ts）→ MediaGenerationGateway.submitManualImport
   ↓ ManualMediaHost.importVideo（探测→抠像→归一化→转码→实测质检）
   ↓ Chromium 抽帧器（惰性）→ alphaSource=chromium-frame
候选资产 MediaCandidateItem（带 videoProcess 实测报告）
   ↓ v2:media-review（复用既有审核链路）
approved
   ↓ pet:action-clip-import（复用 11K 注册通道）
桌宠清单里真的多了一条
```

### 3.2 面板能力

- **① 外部产物处理段**：源文件（选择/粘贴）→ 对应动作（下拉 114 项）→ 平台标识 + 模型名 → 生成参数 → 期望时长/帧率 → 抠像方式（`none` / `chroma` / `manual-matte`）+ 色键颜色 → 权利声明 → 「处理并入库」；
- **② 候选池**：每条显示动作名、状态、**alpha 证据等级徽标**、编码规格（codec / 尺寸 / fps）、**透明占比与脚底偏差**、模型名、QA 告警列表；可「通过 / 否决」；
- **③ 一键注册为动作**：**未通过时按钮 disabled**（标题提示「需先人工通过」）→ 通过后点击 → 复用 11K 注册通道 → 桌宠清单多一条。

## 4. 验证

| 项 | 结果 |
| --- | --- |
| 单测 `manual-media-host.spec.ts` | **9 / 9 通过**（含**真实 ffmpeg 端到端 4 例**，缺 ffmpeg 自动 skip；含新增的「抽帧器失败时诚实降级」例） |
| 单测 `pet-action-host.spec.ts`（11K） | **4 / 4 通过** |
| 单测 `pet-action-registration.spec.ts`（11J） | **11 / 11 通过** |
| `[E2E-HOST]` `pet-action-studio.e2e.spec.ts` | **3 / 3 通过** |
| `pnpm typecheck` | 零错误（`tsc -b`，`strict` + `noUncheckedIndexedAccess`） |
| `pnpm lint:deps` | 零违规（1268 modules / 3084 dependencies cruised） |
| `pnpm --filter @workbench/desktop-host build` | 通过（main / preload / pet-stage / director 四入口） |
| `pnpm verify:gate` | **8 过 / 0 跳过 / 0 待接线** |

### 4.1 真机 E2E 断言（真实 app，不是模拟）

1. **动作清单目录**：`pet:action-catalog` 返回 **114 项**、语义槽位 ≥ 11、状态如实为 `DRAFT_AWAITING_OWNER_RATIFICATION`；内置角色时提交按钮**确实 disabled**；
2. **直接注册通道**：填已处理好的 WebM → 面板出现该片段且显示「1 版」→ **从主进程读回** `placement='slot'`、`versionCount=1`、`activeVersionId='v1'`（面板不是假数据）；
3. **★ 处理段全链路（新增）**：喂**外部 mp4**（绿幕 + 中央红方块）→ 选动作「螃蟹走路」→ 填平台/模型/参数 → 抠像选 `chroma` → 「处理并入库」→ 候选入库，
   - 候选的 **alpha 证据等级 = `chromium-frame`**（徽标显示「真实解码器实测」）；
   - **实测透明占比 > 0.3**（绿幕抠像后确有透明像素，**不是标签推断**）；
   - 未审核时「注册为动作」按钮 **disabled** → 点「通过」→ 状态变 `approved` → 点「注册为动作」→ 桌宠清单出现「螃蟹走路」，主进程读回 `versionCount=1`/`activeVersionId='v1'`。

**★ 为什么必须上真 Electron**：这条链路跨**进程边界**（渲染层表单 → preload 桥 → 主进程处理段 → 候选区 → 审核 → 注册 → userData 清单），任何一环没接上，面板都只会「看起来能用」。

### 4.2 本轮踩到的问题

1. **构建一度被并发会话的气泡改动阻塞**：`pnpm --filter @workbench/desktop-host build` 报 `bubble-airbubble.fuzz.spec.ts` 的 `voiceManaged` 不存在——**该文件属并发会话**，非 11L 改动；并发会话补完后重跑即通过。**未改动他人文件**。
2. **抽帧器失败原本会让整单作废**：`measurer.measure()` 抛错时异常直穿 `importVideo` → 用户白填一遍表单。改为两处 try/catch（产出物实测 + 源轮廓定位）→ **产出物照常落地，证据等级降级，失败原因进告警**。

## 5. 诚实边界

1. **未用真实外部平台产物**：豆包/Flow/即梦/PixVerse 账号仅 Owner 有；E2E 用 ffmpeg 合成的 mp4（绿幕 + 红方块）。平台产物的编码、分辨率、时长、是否带 alpha、有无水印差异**一律未实测**；
2. **人眼观感未评**：本轮验的是「链路能走通、清单真的有」，**没人眼看**桌宠播出来的小星好不好看；
3. **alpha 抽帧只覆盖首/末帧与轮廓采样三点**，**非全片逐帧**；
4. **首尾一致判据是 sha256 严格相等**，近似循环会判不通过（11H 遗留口径未变）；
5. **色键抠像仅对纯色背景有效**，默认 `none`，每次选 `chroma` 都带告警；
6. **候选池的 `qaWarnings` 来自 11H 报告**，本轮未新增机检项；
7. **回滚只覆盖单片段**，角色级批量回滚未做；
8. **内置角色仍不能注册动作**（清单随包只读是设计如此）——本轮沿用 11K 的挡住逻辑；
9. **导出 CLI（11I）与本面板并存**：11I 的导出包仍走终端路线；面板侧只处理「已经拿回来的产物」，**不含提示词导出**；
10. **面板的视觉与交互未做人类验收**：Tidepaper 设计规范下这屏只求「能用、说人话」。

## 6. 🔴 仍阻塞

1. **114 项动作清单待 Owner 逐项确认**（19 项改名/角色专属替换未冻结，`DRAFT_AWAITING_OWNER_RATIFICATION`）；
2. **视频生成 Provider 未指定**（API 与 Local 模式零适配器；未指定前不得批量消耗付费额度）；
3. **权利人授权未取得** → 商用 / 直播 / 再分发三开关一律 `false`，本切片**刻意不给 UI 放开入口**；
4. **Gemini 名称商标与授权审查未做**。

## 7. 下一切片建议

- **免费额度台账 / 平台授权台账**（额度以账号实际页面为准，不硬编码）；
- **本地生成实验**（mlx-video / Wan 2.2 / LTX-Video）；
- **提示词导出也搬进工坊**（11I 的 CLI → 面板，与处理段同屏成链）。

---

*生成于 2026-11-29 · 实测记录见本文件 §4*

---

## ★ 复评记录（2026-11-29 · V2-P2-11AB）

11AB 的死代码清理扫到了本文件 §「抽帧器必须惰性」那条决策里点名的 `createChromiumFrameMeasurer`。**改既有决策按 AGENTS.md §2.4 在此留痕。**

| 项 | 内容 |
| --- | --- |
| **查证结论** | `createChromiumFrameMeasurer` **全仓（含文档）仅定义处 1 次** → 从未被调用；生产侧用的是 `ChromiumFrameMeasurer` **类**（`v2-kernel-host.ts:103`），走的是**惰性构造**路径 |
| **本条的语义要求** | 「抽帧器必须惰性」这条**决策本身完全正确、继续有效** —— 11L 选 `new ChromiumFrameMeasurer()`（惰性）就是对的 |
| **改的既有语义** | **无**。本刀只删掉那个**从未被使用的反面示例函数**，决策的约束对象从「某个具体函数名」变为「**不许写成构造即建窗**」 |
| **回退成本** | 还原该函数（约 14 行）即可；但它一旦还原就重新变成一个「会立即建窗」的可用入口 —— **不建议回退** |
| **Owner 追认** | ⏳ **待 Owner 追认**（本刀为清理死代码而改动历史文档表述；决策本身未被推翻）
