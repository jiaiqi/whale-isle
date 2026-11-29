# V2-P2-11AG · 把「构建纪律」从口头约定变成脚本

> 切片：`V2-P2-11AG`（V2-P2-11 的子切片，接在 11AF 之后）
> 分支：`feat/whale-isle-v2-11af-ambient-contract`（独立 Git Worktree `ai-vtuber-workbench-ambient-contract`，基线 `f7c29f8`）
> 日期：2026-11-29
> 状态：`IMPLEMENTED_UNVERIFIED`
> 规模：**1 个工具文件**（新建 `tools/scripts/rebuild-affected.mjs`）+ 0 个业务源码文件

## 1. 一句话结论

11V 的证据 §5 第 12 条诚实边界写着一句没兑现的话：「**★ 构建纪律仍未固化**：改完 `packages/pet-renderer` 必须单独重建再重建 `desktop-host`」。本刀把它**变成脚本**：`node tools/scripts/rebuild-affected.mjs` → 自动算出受影响包**及其下游** → **强制重新类型检查** + **按拓扑序重建并刷新 bundle**。

## 2. 为什么值得单独做（两类**不同**的旧产物陷阱）

11V 实测踩到的不是一个坑，是**两个**，对策也不同：

| 类型 | 现象 | 对策 |
| --- | --- | --- |
| **11V 型：bundle 用旧 dist** | 源码改了、`packages/pet-renderer/dist` **已是新的**，但 `apps/desktop-host/dist/renderer/pet-stage/main.js` **仍是旧判定** —— desktop-host 的 build 没重跑，esbuild 又按旧入口打包 → **E2E 仍失败一次** | **必须重跑 desktop-host 的 build** |
| **11T 型：类型不一致被增量掩盖** | 11T 给 `PetActionStateSchema` 加了枚举值，但下游 `pet-renderer` 的 `SLOT_LABELS` 没同步 → **11T 当时门禁 8/8 全绿**，直到改了 pet-renderer 触发该项目重建才暴露（TS2741） | **对受影响子树强制重新类型检查**（不给增量缓存任何机会） |

只做第一件事（重建下游）解决不了第二件；只做 `--force` 也不解决 bundle 陈旧。**两段缺一不可。**

## 3. 采用 / 不采用

- **采用**：**两段式**——
  1. `tsc -b --force <受影响项目>`：强制重新检查受影响包**及其下游**的类型（堵 11T 型）；
  2. `pnpm --filter <受影响包>,… build`：按**拓扑序**重建受影响包**及其下游**，desktop-host 的 esbuild bundle 一并刷新（堵 11V 型）。
- **不采用**：
  - **不采用「只做 `pnpm -r build` 全量重建」** —— 慢且吵，且**不解决「类型不一致被掩盖」**（`tsc -b` 仍会跳过未变更项目）；
  - **不采用「只重建点名的那一个包」** —— 那等于把 11V 的坑原样留着（改 pet-renderer 不重建 desktop-host → bundle 还是旧的）。**本刀第一版就犯了这个错**（`--pkg` 模式没带下游），靠自测时发现，已修（见 §5）；
  - **不采用「把 `--force` 写进 `pnpm verify:gate`」** —— 全量 `--force` 会让每道门禁都慢一大截，而门禁要的是**判对错**不是**每次全量重建**；本脚本是**开发期工具**，两件事分开。

## 4. 用法与验证

```
node tools/scripts/rebuild-affected.mjs                # 按「工作区 vs HEAD」算受影响包
node tools/scripts/rebuild-affected.mjs --since <ref>  # 算 <ref>..HEAD 的已提交改动（并含工作区）
node tools/scripts/rebuild-affected.mjs --pkg @workbench/pet-renderer   # 直接点名（自动带下游）
node tools/scripts/rebuild-affected.mjs --dry-run      # 只打印计划，不执行
```

| 项 | 实测 |
| --- | --- |
| 依赖图推导 | 改 `packages/game-bridge-mcp` → 自动带出下游 `apps/desktop-host` ✓ |
| 下游闭包 | `--pkg @workbench/pet-renderer` → 带出 `@workbench/desktop-host` ✓ |
| 实跑 | 2 个包 → `tsc -b --force` 通过 + `pnpm --filter … build` 通过 → 「✅ 强制重建完成」 |
| 新依赖 | **0**（纯 node，`node:child_process` + `node:fs` + `node:path`） |

## 5. 本轮踩到的真问题

1. **★ 脚本自己的第一版就犯了它要治的病** —— `--pkg` 模式只重建点名的包、**不带下游** → 「改完 pet-renderer 不重建 desktop-host」这条坑**原样留在脚本里**。是自测时对比输出发现的 → 已改为**两种入口都走同一个下游闭包**。
2. **★ 「纪律」不写下来就等于不存在** —— 这条纪律在 11V 证据里躺了整整一个版本（11V → 11W → 11X → 11Y → 11Z → 11AA~AD），期间又发生过一次「门禁全绿但 E2E 仍失败」。

## 6. 诚实边界

- 本刀**不改任何运行时行为**，只加了一个**开发期工具**；**没有**接进 `pnpm verify:gate`（理由见 §3）。
- **未做**：`--since` 模式只算 `<ref>...HEAD`（三点 = 共同祖先）+ 工作区，**不含** `<ref>` 本身的提交内容；多分支并行时可能漏算。
- **未做**：脚本**不检查**构建产物是否真的被刷新（例如比对 mtime）—— 它保证「重建命令跑了且成功」，**不保证「产物语义正确」**；后者靠 E2E。
- **未做真机人工验收**（工具类切片，无真机依赖）。
