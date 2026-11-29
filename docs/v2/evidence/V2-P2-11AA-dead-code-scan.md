# V2-P2-11AA · 死代码扫描器 + Gate 1 死代码检查接线

> 切片：`V2-P2-11AA`（V2-P2-11 的子切片，接在 11Z 之后）
> 分支：`feat/whale-isle-v2-11aa-dead-code`（独立 Git Worktree `ai-vtuber-workbench-deadcode`，基线 `2d8570e`）
> 日期：2026-11-29
> 状态：`IMPLEMENTED_UNVERIFIED`（工具类切片，无真机依赖）

## 1. 一句话结论

AGENTS.md §3.3 把「死代码检查」写进了 **Gate 1** 的职责，但 `verify-gate.mjs` 的 Gate 1 实际只做了 `tsc -b` + `dependency-cruiser` + Python `ruff/mypy` + `desktop-host build` —— **死代码检查从来没接线**。本切片补上这个洞：新增**零新依赖**的 `tools/scripts/dead-code-scan.mjs`，接进 Gate 1（**存量出报告 + 新增即阻断**），并把首扫出的 **20 处「疑似死导出」逐个核实、清理干净**（拆成 11AB / 11AC / 11AD 三刀，见 §6）。

## 2. 背景：为什么这道门禁非接不可

11X 与 11Y 连续两次查出「**只有 spec 消费、无生产消费方**」的函数（`actionForEmotion` / `speakWithEmotion` / 11X 的花活入口）。11X 那次差点把「函数存在」当成「能力已通电」——**判断某能力有没有，要看生产消费方，不能看函数存不存在**。而这类腐化（导出在、调用方不在）**当前的任何一道门禁都抓不到**：

| 现有门禁 | 能抓「导出但全仓无人引用」吗 |
| --- | --- |
| `tsc -b`（`strict` + `noUncheckedIndexedAccess`） | ❌ 只管**类型**，不管可达性；导出符号的类型合法即通过 |
| `noUnusedLocals` | ❌ 只管**文件内**未用；导出到文件外就管不到 |
| `dependency-cruiser` | ❌ 只管**分层方向**，不管有没有人用 |
| `vitest` 覆盖率 ≥ 90% | ❌ 覆盖率算的是**被调用到的行**，死导出反而贡献 0 行覆盖率、不拉低分 |

## 3. 采用 / 不采用

### 3.1 采用

1. **零新依赖、纯 node** 的 `tools/scripts/dead-code-scan.mjs`（不引 knip / ts-morph / eslint-plugin-unused）；
2. **口径刻意保守**（宁可漏报不可误报）：
   - 只看**运行时**导出（`function` / `const` / `class` / `enum`），**排除 `type` / `interface`** —— 它们是编译期契约（尤其 shared-protocol 的 Zod 推导类型），运行时无引用是**正常**的；
   - 计数口径 = **全仓标识符出现次数 ≤ 1**（只有定义处 = 无人引用）；
   - **测试文件里的导出不算死代码**（测试本身可能就是唯一消费者）。
3. **基线机制**：`--baseline <file>` 只报「不在基线里的」→ **存量出报告 + 新增即阻断**（阻断阈值 0）。基线每一条都对应一个已知历史遗留，清理一条少登记一条，最终为空 = 仓库无存量死导出。
4. **接入点**：Gate 1 新增第 4 项「**Gate 1 死代码检查**」，用 `--json` 解析出 `total` / `reported` / `exempted` 三个数分别汇报。

### 3.2 不采用

| 不采用的方案 | 为什么不采用 |
| --- | --- |
| 引第三方死代码检测（knip / ts-morph / eslint-plugin-unused） | 新依赖要过 Gate 2 许可证 + 漏洞扫描；更关键的是口径变黑盒后，**无法向 Owner 解释「它凭什么说这是死代码」**，与本仓库「每条结论都要有据可查」的纪律冲突 |
| 靠 `tsc` 的 `noUnusedLocals` | 只管文件内未用，**管不到「导出到全仓没人用」**——本切片清掉的 20 处一个都抓不到 |
| 20 处直接删光、不要基线 | 一旦误判会连带删掉契约面；而且**没有「阻断新增」的机制**，下次照样腐化 |
| 在扫描里做「是否对外 API」的跨包判断 | 判不准（`export *` 链 + 字符串动态取值），宁可漏报不可误报 |
| 把死代码检查塞进 Gate 3（单测） | AGENTS.md §3.3 明写它属 **Gate 1**（静态类型 / 跨模块边界 / **死代码检查**） |

## 4. 20 处候选的核实方法（**不盲删**）

不是「扫出来就删」，每一处都过了三道核实：

1. **全仓全文件类型引用检索**（不只 `.ts/.tsx`，还包括 `.md` / `.json` / `.mjs` / `.py`）：命中次数 **≤1** = 全仓（含文档）无人引用；
2. **`export *` re-export 链核对**：`voice-runtime/src/index.ts:5` 有 `export * from './providers'` —— 逐个确认候选是否通过 star-export 对外暴露、以及是否有包按名字 import（按名字 import 会被计数抓到）；
3. **对外暴露面核对**：全仓 **16 个包全部 `private: true`**（`shared-protocol`、`voice-runtime`、`desktop-host` …）→ **不存在 npm 发布面** → 「这是对外契约不能删」这个顾虑在本仓不成立。

> 结论：20 处**全部**确为真死导出，无一例外误判。

## 5. 验证（真实终端输出摘要）

| 项 | 结果 |
| --- | --- |
| 首扫 | 674 个源文件 / 2048 个运行时导出定义 / **20 处**疑似死导出 |
| 清理后复扫 | 672 个源文件 / 2030 个运行时导出定义 / **0 处** |
| **反向对照** | 故意注入 `export const __DEAD_PROBE_11AA__ = 1;` → 扫描报「新增 1 处」→ **exit 1**；还原后 → exit 0 → **断言非空** |
| `pnpm typecheck` | 零错误 |
| 受影响模块单测 | **22 个测试文件 / 271 例全绿**（时段边界、shared-protocol、voice-runtime） |
| `pnpm verify:gate` | **9 / 9 全绿**（此前 8 / 8；新增「Gate 1 死代码检查」PASS） |

## 6. 三刀拆分（AGENTS.md「单工单 ≤ 8 个业务源码文件」）

20 处候选横跨 **18 个业务源码文件**，**超过** AGENTS.md §2 / §3.4 的硬限（单工单 ≤ 8 个业务源码文件，测试文件不计入）→ 按宪章**拆成 3 个子切片**，而不是硬塞进一刀：

| 子切片 | 内容 | 业务源码文件数 |
| --- | --- | --- |
| **11AA** | 扫描器 + Gate 1 接线 + 基线（**0** 个业务源码文件，纯工具） | 0 |
| **11AB** | 清理 A 组：desktop-host 主进程 **纯删除** | 8 |
| **11AC** | 清理 B 组：渲染层 / 协议 / 运行时 **纯删除** | 8 |
| **11AD** | **接线收口**：2 处「重复数据源」合并 | 2 |

## 7. 本轮踩到的真问题

1. **★ `tsc` 的 `noUncheckedIndexedAccess` 之外，`noUnusedLocals` 没开** → 删掉 `createFfmpegFrameMeasurer` 时连同 `extractFrameRGBA` / `VideoFrameMeasurer` 两个 import 一起删了，**但 `VideoFrameMeasurer` 是 `ChromiumFrameMeasurer` 的 `implements` 目标** → `tsc -b` 报 `TS2304: Cannot find name 'VideoFrameMeasurer'` → 补回该 type import 才过。**这是 typecheck 抓到的，不是我预判到的** → 说明「删导出」类改动必须让编译器过一遍，不能只看扫描报告。
2. **★ 反向对照用 `git checkout -- <file>` 还原，把该文件的全部清理编辑一起还原了**（不止探针）→ 事后重新补删了一遍 `LEGACY_SPRITE_SHEET_W`，并用 `git diff --stat` 逐文件核对才确认 18 个文件的清理都还在。**教训：反向对照必须改唯一锚点，还原后必须逐文件核对 diff**（否则会以为自己验证过、其实没验证）。
3. **★ 「导出即契约」在本仓不成立**：`shared-protocol` 有 `exports` 字段、看着像对外契约包，但全仓包都是 `private: true` → **不发布到 npm** → 契约面不构成删除阻碍。**判断依据要看 `private` 字段，不是看有没有 `exports`**。

## 8. 诚实边界

- **★ 口径保守 → 会漏报**：注释 / 字符串里出现的同名字符串会被计为「有引用」（例：某导出在注释里被提过，就不再被判定死代码）；`export *` 链本身不可见（只有按名字 import 才计得到）。
- **★ 可能误报**：**CLI 入口文件**（`tools/*/src/cli.ts` 一类）的导出若只被进程自身使用，会被判成死导出。当前扫描 0 处、**未触发**，但未来新增 CLI 入口时需留意（届时走基线登记，不要放宽口径）。
- 扫描只覆盖 **`.ts` / `.tsx`**；`.py` / `.cs` / `.lua` 不在范围内。
- 本切片清的是「**导出但无消费方**」；**没有**触及「有消费方、但消费方本身是死路」的情形（那要靠覆盖率与调用图，另议）。
- 两处**接线收口**（`timeSlotFor` / `OFFLINE_TIER_COST_TEXT`）**逐位等价**（文案逐字节比对通过、时段边界逐点核对通过），但**未做真机人工验收**。
- **本切片不删任何有生产消费方的代码，不改任何运行时行为**。
- 工具类切片，**无真机依赖**；「新增即阻断」只在 CI 与本地 `pnpm verify:gate` 生效（pre-commit hook 已自动复跑）。

## 9. 回退成本

- **只回退门禁接线**：删 `tools/scripts/dead-code-scan.mjs` + `tools/scripts/dead-code-baseline.json`，还原 `tools/scripts/verify-gate.mjs` 的接线段 → 恢复成 8 道门禁（**代价：死代码检查回到「从未接线」的状态**）。
- **连代码清理一起回退**：`git revert` 11AB / 11AC / 11AD 三个提交 → 827 行以「已知死代码」形式回归，基线恢复 20 条。**代价：仓库重新带上 20 处无消费方的导出与两个被取代的旧语音面板（711 行）**。

## 10. 证据

- 扫描器：`tools/scripts/dead-code-scan.mjs`；基线：`tools/scripts/dead-code-baseline.json`
- 清理证据：见 [V2-P2-11AB-dead-code-cleanup-main.md](./V2-P2-11AB-dead-code-cleanup-main.md) / [V2-P2-11AC-dead-code-cleanup-ui-protocol.md](./V2-P2-11AC-dead-code-cleanup-ui-protocol.md) / [V2-P2-11AD-duplicate-source-consolidation.md](./V2-P2-11AD-duplicate-source-consolidation.md)
- 门禁接线：`tools/scripts/verify-gate.mjs`（Gate 1 死代码检查段）
