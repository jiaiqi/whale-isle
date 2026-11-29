# V2-P2-11AC · 死代码清理 B 组（渲染层 / 协议 / 运行时 · 纯删除）

> 切片：`V2-P2-11AC`（V2-P2-11 的子切片，接在 11AB 之后）
> 分支：`feat/whale-isle-v2-11aa-dead-code`（独立 Git Worktree `ai-vtuber-workbench-deadcode`，基线 `2d8570e`）
> 日期：2026-11-29
> 状态：`IMPLEMENTED_UNVERIFIED`
> 规模：**8 个业务源码文件**，**9 处**死导出（其中 **2 处是整文件删除，711 行**），**纯删除**

## 1. 一句话结论

本刀清掉剩余 9 处中的 **9 处**（渲染层 3 个文件、协议包 1 个、语音运行时 2 个、主进程 2 个），其中最有分量的是**两个已被新标签页体系取代的旧语音面板 UI（共 711 行）** —— 它们在代码里完整、能编译、但**早就不在任何导航路径上**。

## 2. 逐处核实结论与处置

| # | 符号 | 位置 | 核实结论 | 处置 |
| --- | --- | --- | --- | --- |
| 1 | `MAX_REFERENCE_WAV_BYTES` | `main/voice-workshop.ts` | 仅定义处 1 次；同文件用 `estimateDataUriBase64Bytes` 走**另一条**判据 | 删常量 |
| 2 | `sha256OfFile()` | `main/xiaoxing-prompt-export.ts` | 仅定义处 1 次；连带 `createHash` / `readFileSync` 两个 import 变未用 | 删函数 + 删 import |
| 3 | `PageShell` | `renderer/director/shell/page-head.tsx` | 仅定义处 1 次；同文件的 `PageHead` **是活的**（6 个面板在用）→ **只能删导出，不能删文件** | 删导出（保留 `PageHead` 与 `PageHeadProps`） |
| 4 | `VoiceDesignLab` | `renderer/director/voice-design-lab.tsx` | 仅定义处 1 次；**整个文件（344 行）** 已被告警中的新标签页体系取代 → 新的 `voice-center-panel.tsx`（489 行，已接入 `App.tsx:1059`）里的 `voice-design-tab` 承接同一职责 | **删整个文件** |
| 5 | `VoiceWorkshopPanel` | `renderer/director/voice-workshop-panel.tsx` | 仅定义处 1 次；**整个文件（367 行）** 同上 → `voice-center-panel.tsx` 的 `voice-workshop-tab` 承接 | **删整个文件** |
| 6 | `MATERIAL_LICENSE_LABELS_ZH` | `packages/shared-protocol/src/knowledge-evidence.ts` | 仅定义处 1 次；注释说「UI 与日志共用」，但**没有任何 UI 或日志引用它** | 删常量（`MaterialLicenseScope` 类型与 Zod schema 保留，仍是契约面） |
| 7 | `MIMO_TTS_STREAMING_FORMAT` | `packages/voice-runtime/src/providers.ts` | 仅定义处 1 次；**注意 `voice-runtime/src/index.ts:5` 有 `export * from './providers'`** → 属对外 re-export 面，但该包 `private: true` **不发布** | 删常量 + 在原证据文档写「复评记录」 |
| 8 | `SONG_CONSOLE_FIRST_SLICE_MS` | `packages/voice-runtime/src/song-console.ts` | 仅定义处 1 次；注释说「SPEC §3.4 规定的前 25 秒首切片」，但**代码里没有一处读它** | 删常量 |
| 9 | `SONG_CONSOLE_STAGE_ORDER` | 同上 | 仅定义处 1 次；注释说「供 UI 画进度条」，但 UI 的 `song-console-panel.tsx` 用的是**自己的中文标签表**（`prebuffer_ready: '首切片就绪'`），**不是**这个顺序常量 | 删常量 + 删随之未用的 `type SongConsoleStage` import |

## 3. 采用 / 不采用

- **采用**：删到**不留孤儿 import**；同文件的**活符号一律保留**（`page-head.tsx` 的 `PageHead`、`knowledge-evidence.ts` 的 `MaterialLicenseScope`）。
- **不采用**：
  - **不采用「把两个旧语音面板改成薄壳转发到新标签页」** —— 它们**没有任何调用方**，转发壳同样是死代码，只是把 711 行换成 711 行；
  - **不采用「把 `MATERIAL_LICENSE_LABELS_ZH` 接到某个 UI 上」** —— 那是**新功能**（外部知识源的许可徽章展示），属于另立工单的事；本刀只清死代码，**不夹带功能**；
  - **不采用「保留 `MIMO_TTS_STREAMING_FORMAT` 当占位」** —— 它是个**陷阱常量**：名字暗示「流式已支持」，而适配器明写 `supportsStreaming` 恒 `false`；真要实现流式时再加，且必须同时实现流式代码（**不许在没写流式代码时宣称支持**）。

## 4. 验证

| 项 | 结果 |
| --- | --- |
| 死代码复扫（9AA 口径） | 本刀 9 处全部消失；全仓剩 **2 处**（= 20 − 9 − 9，都是 11AD 要「接线收口」的） |
| `pnpm typecheck` | 零错误 |
| 受影响单测 | 22 文件 / 271 例全绿（含 `shared-protocol` / `voice-runtime` 全包） |
| `pnpm verify:gate` | **9 / 9 全绿** |

## 5. 本轮踩到的真问题

1. **★ 「同文件里一部分死、一部分活」是最容易误删的情况** —— `shell/page-head.tsx` 里 `PageHead` 被 6 个面板使用、`PageShell` 零使用；扫到 `PageShell` 时若顺手把整个文件删了，**当场编译失败**。同理 `knowledge-evidence.ts` 删的是标签表、留的是契约 schema。
2. **★ 「注释说的」和「代码做的」经常不一致** —— `MATERIAL_LICENSE_LABELS_ZH` 注释写「UI 与日志共用」、`SONG_CONSOLE_STAGE_ORDER` 注释写「供 UI 画进度条」、`defaultSingingMaterialsDir` 注释写「测试与文档共用」—— **三处的注释都在描述一个不存在的使用方**。**注释不能当证据，引用计数才是。**

## 6. 诚实边界

- 本刀**只删无消费方的导出与两个无调用方的整文件**，**不改任何运行时行为**。
- 两个旧语音面板删除后，**「旧版音色设计/工坊」在新标签页里的对应入口由 `voice-center-panel.tsx` 承接**（`voice-design-tab` / `voice-workshop-tab`）—— 11Y/11Z 已在同一 `[E2E-HOST]` E2E 里跑过新标签页；**但「删掉旧面板后新标签页的对应功能是否逐项等价」未做专项 E2E**（原两个面板本就无调用方 → 无用户可达路径 → 无行为差异面）。**未做真机人工验收**。
- `MATERIAL_LICENSE_LABELS_ZH` 删除后，**外部知识源的许可徽章人话文案在仓库内已无来源**（若将来要展示，须在新工单里重新定义，不能凭空另写一份）。
- **未触及**「有消费方但消费方本身是死路」的情形。
