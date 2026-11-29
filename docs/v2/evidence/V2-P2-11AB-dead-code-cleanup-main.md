# V2-P2-11AB · 死代码清理 A 组（desktop-host 主进程 · 纯删除）

> 切片：`V2-P2-11AB`（V2-P2-11 的子切片，接在 11AA 之后）
> 分支：`feat/whale-isle-v2-11aa-dead-code`（独立 Git Worktree `ai-vtuber-workbench-deadcode`，基线 `2d8570e`）
> 日期：2026-11-29
> 状态：`IMPLEMENTED_UNVERIFIED`
> 规模：**8 个业务源码文件**，**9 处**死导出，**纯删除**（不改任何运行时行为）

## 1. 一句话结论

11AA 的死代码扫描首扫出 20 处疑似死导出。本刀清掉其中 **9 处**（全部在 desktop-host 主进程），**每一处都先核实「真的没有生产消费方」再删**，且**不改动任何运行时行为**。

## 2. 逐处核实结论与处置

| # | 符号 | 位置 | 核实结论 | 处置 |
| --- | --- | --- | --- | --- |
| 1 | `currentPersonaConfig()` | `main/character-persona.ts` | 全仓（含 `.md`/`.json`/`.mjs`）**仅定义处 1 次**；同文件已有活着的同类入口 `currentPersonaReflex()` | 删函数 |
| 1b | `let currentPersona` | 同上 | 删掉上者后**变成只写不读**（`setCurrentPersonaCharacter` / `setCurrentPersonaConfig` 各写一次，无人读）；而它与 `personaFor(currentCharacterId)` **是同一份状态的两份存法** | 一并删掉冗余变量与两处赋值（`personaFor` 本来就惰性建缓存，删除不改变任何读取结果） |
| 2 | `poseFileStat()` | `main/custom-character.ts` | 仅定义处 1 次；连带 `statSync` import 变未用 | 删函数 + 删 import |
| 3 | `petPacksRootPresent()` | `main/ecosystem-host.ts` | 仅定义处 1 次；注释说「供启动诊断」，但**没有任何启动诊断调用它** | 删函数 |
| 4 | `bundledManifestOf()` | `main/pet-packs.ts` | 仅定义处 1 次；`character-registry` 走的是 `readBundledAboutmePacks` 整包路径 | 删函数 |
| 5 | `LEGACY_SPRITE_SHEET_W = 64` | `main/pixel-sprite-pipeline.ts` | 仅定义处 1 次；注释说「兼容早期细长画格」，但**兼容分支根本不存在**（该常量无人读） | 删常量 |
| 6 | `defaultSingingMaterialsDir()` | `main/singing-materials.ts` | 仅定义处 1 次；注释说「测试与文档共用同一路径约定」，但**测试与文档都没引用它**（注释本身在说谎） | 删函数 |
| 7 | `STARDEW_LAUNCH_STATE_LABEL` | `main/stardew-launcher.ts` | 仅定义处 1 次；连带 `type StardewLaunchState` import 变未用 | 删常量 + 删 import |
| 8 | `createFfmpegFrameMeasurer()` | `main/video-frame-measurer.ts` | 仅定义处 1 次；**同名不同物陷阱**：生产侧导入的是 `ChromiumFrameMeasurer` **类**，不是这个 ffmpeg 工厂 | 删工厂 + 删 `extractFrameRGBA` import |
| 9 | `createChromiumFrameMeasurer()` | 同上 | 仅定义处 1 次；证据文档把它当**反面例子**引用（「不能改成它，那会立即建窗」）—— 它是个会**立即建窗**的工厂，从未被使用 | 删工厂 + 在原证据文档写「复评记录」留痕 |

## 3. 采用 / 不采用

- **采用**：逐处核实 → 纯删除 → **顺带清掉因此变未用的 import**（不留「删了函数留个孤儿 import」的半吊子）。
- **不采用**：
  - **不采用「把死导出改成非导出（去 `export` 关键字）」** —— 那只是把同一个问题藏进文件内部，扫描器就看不见了，等于关掉检测器；
  - **不采用「给每个死导出补一个假的调用方」** —— 那是把死代码变成「看起来在用」的死代码；
  - **不采用「一次性删光 20 处」** —— 超过 AGENTS.md 单工单 ≤ 8 业务源码文件的硬限，且失去「一刀一刀可回退」的粒度。

## 4. 验证

| 项 | 结果 |
| --- | --- |
| 死代码复扫（9AA 口径） | 本刀清掉的 9 处**全部消失**；全仓剩 11 处（= 20 − 9） |
| `pnpm typecheck` | 零错误（**一次报错**并修正，见 §5 第 1 条） |
| 受影响单测 | 22 文件 / 271 例全绿 |
| `pnpm verify:gate` | **9 / 9 全绿** |

## 5. 本轮踩到的真问题

1. **★ 删 `createFfmpegFrameMeasurer` 时把 `type VideoFrameMeasurer` import 一起删了 → `tsc -b` 报 `TS2304: Cannot find name 'VideoFrameMeasurer'`** —— 因为 `ChromiumFrameMeasurer implements VideoFrameMeasurer`，**这个类型名在类声明里还要用**。**是编译器拦下的，不是我预判到的**。教训：「删导出」类改动必须让 `tsc` 过一遍，不能只看扫描报告说「这个符号没人用」。
2. **★ `currentPersona` 是「删掉公开读出口后才显形」的二阶死代码** —— 第一遍扫描只报了 `currentPersonaConfig`，删掉它之后 `currentPersona` 变成只写不读的变量。**死代码会分两层暴露**，第一层删完要再看一眼有没有二阶的。

## 6. 诚实边界

- 本刀**只删无消费方的导出**，**不改任何运行时行为**（无行为变更 → 无真机回归面）。
- `currentPersona` 的删除是**等价重构**（`personaFor(currentCharacterId)` 与它是同一份状态）：删除后角色切换时**不再预热 persona 缓存**，改为首次使用时惰性构建 —— **读取结果逐位相同**，只是构建时机推后。**未做真机人工验收**。
- **反向对照**：本刀的 9 处删除**不需要反向对照**（删除的是「无人调用」的东西，加回来不会改变任何行为）；真正需要反向对照的是 11AA 的**门禁接线**（见 11AA §5）与 11AD 的**两处接线收口**（见 11AD §4）。
- 「死代码」≠「架构腐化」：本刀清的是**导出但无消费方**，没有触及「有消费方但消费方本身是死路」的情形。
