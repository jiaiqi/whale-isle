# V2-P2-11K · 工坊「视频动作注册」页签 —— 手动生产闭环在软件里跑通

- **工单**：`V2-P2-11K`（`V2-P2-11` 子切片，接在 11H 处理段 / 11I 提示词导出 / 11J 注册与回滚之后）
- **状态**：`IMPLEMENTED_UNVERIFIED`（代码 + 单测 + **`[E2E-HOST]` 真实 app E2E** 已完成；**人眼观感与真实外部平台产物未验**）
- **分支**：`feat/whale-isle-v2`
- **本轮改动文件（6 个业务源码 + 3 个测试 + 1 个 CI）**：
  | 文件 | 性质 | 说明 |
  | --- | --- | --- |
  | `apps/desktop-host/src/main/pet-action-host.ts` | 新增 | IPC 宿主：清单目录 / 片段列表 / 注册 / 注销 / 回滚 / 文件选择器 |
  | `apps/desktop-host/src/main/pet-action-host.spec.ts` | 新增 | 单测 4 例 |
  | `apps/desktop-host/src/renderer/director/pet-studio/action-clip-panel.tsx` | 新增 | 面板 UI |
  | `apps/desktop-host/src/main/index.ts` | 修改（+7 行） | 注册宿主 |
  | `apps/desktop-host/src/preload/index.ts` | 修改（+6 行） | 桥方法 |
  | `apps/desktop-host/src/renderer/director/bridge.ts` | 修改（+11 行） | 桥类型 |
  | `apps/desktop-host/src/renderer/director/pet-studio/index.tsx` | 修改（+10 行） | 第 5 个页签 |
  | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` | 新增 | `[E2E-HOST]` E2E 1 例 |
  | `.github/workflows/ci.yml` | 修改 | 接入 11J / 11K 两个 E2E |

---

## 1. 背景：11H/11I/11J 都只到「模块与 CLI」

V2-P2-11 的手动生产路线到 11J 为止已经齐了三段：

```
导出提示词(11I) → 外部平台生成(人工) → 导回处理(11H) → 注册动作片段(11J) → 桌宠真的会播(11J E2E)
```

但**用户要用起来，还得手动拼路径、手动改 JSON**：
注册只有 `pet-action-registration.ts` 的模块 API，**没有 UI 入口**，也没有 IPC —— 软件里点不到。

本切片把最后这段接上：工坊里新增「视频动作注册」页签，软件内走通
「选素材 → 选动作 → 选归属 → 注册 → 桌宠清单里真的多了一条」。

## 2. 决策声明

### 2.1 采用什么

| 决策 | 理由 |
| --- | --- |
| **新增 IPC 宿主模块**（不塞进 `index.ts`） | 仓内既有范式（`pet-packs.ts` / `custom-character-host.ts` / `voice-workshop.ts` 都是独立宿主 + `register*Ipc`）。也让本轮能测。 |
| **视图契约放主进程宿主模块，不上 shared-protocol** | 这些 IPC 载荷只在「本仓 Electron 主进程 ↔ 中控台渲染层」之间流动，**不出进程、不进 JSON Schema、不给 Python/C# 用**。仓内既有先例（`plugin-host.ts` / `cdp-browser-engine.ts` 的本地 Zod 视图契约）即如此。**若日后要跨语言，再上提并登记 `registry.ts`。** |
| **渲染层用 `import type` 引主进程的视图类型** | 只有类型、没有运行时耦合（该模块 import electron，渲染层绝不能真去 import 它）。好处是**视图形状只有一份**，不会两边漂移。 |
| **语义槽位取自契约**（`PetActionStateSchema.options` 由主进程下发） | 渲染层不硬编码 12 个槽位名；清单里的槽位名**必须过真实契约**，非法值在主进程就被丢弃。 |
| **内置角色明确挡住注册** | 内置/随包角色的清单**随包只读**（同名随包清单优先于 userData 版本）→ 注册了也不会被播。界面直接禁用提交按钮并说明原因，**不做一个看起来能用、实际不生效的按钮**。 |
| **系统文件选择器走主进程 `dialog`** | 渲染层（contextIsolation）拿不到本地路径，必须主进程弹窗；同时保留**路径输入框**（可粘贴，方便复现与自动化）。 |
| **权利开关在界面上不可放开** | 素材一律按**非商用**登记；商用 / 直播 / 再分发三开关默认 false，**界面不提供放开入口**（需权利人授权 + 商标审查，是人工决策）。 |
| **清单状态如实上屏** | 114 项清单当前是 `DRAFT_AWAITING_OWNER_RATIFICATION`（**未冻结**），面板挂状态徽标，而不是装作已是基线。 |

### 2.2 不采用什么

| 不采用 | 理由 |
| --- | --- |
| 在 UI 里做「一键生成」 | 视频生成 Provider **未指定**，账号只有 Owner 有；UI 里放生成入口等于诱导消耗付费额度。 |
| 自动推断「已产出 / 已审核」 | 11I 纪律：文件存在 ≠ 已产出。注册是人工选定后的动作。 |
| 放开权利三开关的 UI 开关 | 同上：授权与商标审查不是 UI 能放的事。 |
| 把 11H 的处理段也搬进这一屏 | 处理段要 ffmpeg + Chromium 抽帧，链路长且需要独立报告；本切片只接**注册**，处理段仍走 11H/11I 的 CLI（后续切片再合流）。 |
| 角色级批量回滚 | 本轮回滚只覆盖单片段（11J 的边界），批量回滚需要另立工单。 |

## 3. 实现要点

### 3.1 IPC 通道（6 条）

| 通道 | 作用 |
| --- | --- |
| `pet:action-catalog` | 114 项动作清单目录 + 语义槽位全集 + 清单状态 |
| `pet:action-clips` | 该角色已注册片段（含权重/类别/版本数/当前激活版本） |
| `pet:action-clip-import` | 注册一个片段（校验后落盘 + 资产版本登记并激活） |
| `pet:action-clip-unregister` | 从清单移除（**磁盘素材保留**） |
| `pet:action-clip-rollback` | 回滚单片段到上一版 |
| `pet:action-pick-video` | 系统文件选择器（WebM 过滤） |

### 3.2 面板能力

- 左侧「注册动作片段」：搜索 → 选动作（选完**自动带出**归属/语义槽位/类别/权重）→ 素材路径（选择或粘贴）→ 注册；
- 右侧「已注册片段」：按语义槽位 / 氛围池分组，每条显示 kind / 类别 / 权重 / **版本数与当前激活版本**，可**回滚**与**注销**；
- 顶部挂**清单状态徽标**（未冻结就说未冻结）。

## 4. 验证

| 项 | 结果 |
| --- | --- |
| 单测 `pet-action-host.spec.ts` | **4 / 4 通过**（清单缺失/损坏如实报错、状态透传、非法槽位丢弃、六个通道注册齐） |
| 单测 `pet-action-registration.spec.ts`（11J，本轮顺带扩充） | **11 / 11 通过** |
| `[E2E-HOST]` `pet-action-studio.e2e.spec.ts` | **1 / 1 通过** |
| `pnpm typecheck` / `pnpm lint:deps` | 零错误 / 零违规 |

### 4.1 真机 E2E 断言（真实 app，不是模拟）

1. **动作清单目录**：`pet:action-catalog` 返回 **114 项**、语义槽位 ≥ 11、状态 `DRAFT_AWAITING_OWNER_RATIFICATION`；
2. **内置角色挡住注册**：默认选中内置小鲸时，`[data-action-clip-builtin-hint]` 出现且提交按钮 `disabled`；
3. **选中自定义角色后面板可注册**：`[data-character-chip="e2e-xiaoxing"]` 存在 → 点它 → 提交按钮解除禁用；
4. **注册成功**：选动作「待机呼吸休闲」→ 填素材路径 → 提交 → 面板出现
   `[data-action-clip-item="待机呼吸休闲"]`，版本区显示「1 版」；
5. **面板不是假数据**：同一时刻从主进程 `pet:action-clips` 读回 →
   `placement='slot'`、`versionCount=1`、`activeVersionId='v1'`。

### 4.2 本轮踩到的两个真问题

1. **Chromium 的 `--user-data-dir` 在 Electron 里不生效**：
   `app.getPath('userData')` 仍指向真实目录（实测落在 `~/Library/Application Support/Whale Isle/e2e-profile`），
   测试角色会**污染 Owner 的真实角色库**。改用应用自带的 `WHALE_USER_DATA_DIR` 覆盖（`main/index.ts:166`）才真正隔离。
2. **`custom:clone` 克隆不出「带 WebM 清单」的角色**：它只允许克隆随包 CrossPet **姿态**角色（`crosspet-*`），
   而动作片段要注册进去的是**清单型**角色容器。E2E 改为在隔离 userData 里按角色注册表认得的真实磁盘格式预置。

## 5. 诚实边界

1. **未用真实外部平台产物**（豆包/Flow/即梦/PixVerse 账号仅 Owner 有）——E2E 用 ffmpeg 合成素材；
2. **人眼观感未评**：本轮验的是「面板能走通、清单真的有」，**没人眼看**桌宠播出来的小星好不好看；
3. **内置角色仍不能注册动作**（清单随包只读是设计如此）——要注册得先克隆/创建自定义角色，这一步本轮**没做 UI**（走的是既有创作中心）；
4. **处理段（11H）仍在软件外**：UI 只接注册，「探测→抠像→归一化→转码→像素级 alpha 实测」仍要跑 CLI；
5. **回滚只覆盖单片段**，角色级批量回滚未做；
6. **`.scripts` 仍为空**：注册不写动作剧本，剧本编排另有工单；
7. **面板的视觉与交互未做人类验收**：Tidepaper 设计规范下这屏只求「能用、说人话」，样式细节待人类看。

## 6. 🔴 仍阻塞

1. **114 项动作清单待 Owner 逐项确认**（19 项改名/角色专属替换未冻结）；
2. **视频生成 Provider 未指定**（API 与 Local 模式零适配器；未指定前不得批量消耗付费额度）；
3. **权利人授权未取得** → 商用 / 直播 / 再分发三开关一律 `false`，本切片**刻意不给 UI 放开入口**；
4. **Gemini 名称商标与授权审查未做**。

## 7. 下一切片建议

- **把 11H 处理段也搬进 UI**（探测→抠像→归一化→转码→像素级 alpha 实测→直接入候选）；
- **候选库 → 人工审核 → 注册** 的连贯界面（11H 的候选还没接审核 UI）；
- **免费额度台账 / 平台授权台账**；
- **本地生成实验**（mlx-video / Wan 2.2 / LTX-Video）。

---

*生成于 2026-11-29 · 实测记录见本文件 §4*
