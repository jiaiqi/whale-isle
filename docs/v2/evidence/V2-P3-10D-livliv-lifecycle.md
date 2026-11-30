# V2-P3-10D — LivLiveRenderer 生命周期硬化：旧画面不拆 / 快速切换 / contextLost 重建 / 暂停恢复

- **状态**：`IMPLEMENTED_UNVERIFIED`（代码/单测/[E2E-HOST] 完成；`[REAL-DEVICE]`（透明边缘/双桌宠/真 GPU 驱动重置）未做，不得 DONE）
- **开发位置**：worktree `ai-vtuber-workbench-rt2d-audit`，分支 `feat/whale-isle-v2-p3-10b-rt2d-contracts`（10A/10B/10C/10D 叠交，未合回）
- **日期**：2026-11-30 ｜ **前置**：10C（`4eb320c`）
- **业务源码文件**：3（`pet-renderer/types.ts`、`pet-renderer/livliv-renderer.ts`、`pet-stage/main.ts`）+ 文档 3 + 测试 2

## 1. 开工前决策声明（AGENTS.md §2.1）

- **采用什么**：① `MeshRendererHost.mountCanvas` 改返回**每实例画布句柄** `{canvas, setVisible, detach}`——旧画布在新 renderReady 前不拆；新画布挂载时 `opacity:0`，load 成功才 `setVisible(true)` 上屏，切换窗口期旧画面继续可见且可被 alpha 探针采样（`activeMediaOf` 按 opacity 择优，天然选旧画布）。② contextLost **一次性自动重建**：死画布 `player.dispose({release:true})` 放弃上下文槽位（Chromium「40 进 1 留」）→ 新画布 + 新 Player + 重载同包；重建失败或第二次丢失 → `setDevBadge` 显式告知 + `renderReady=false`，严禁静默黑屏（宪章 §5.3）。③ `ParametricRenderer` 补 `pause/resume`（`idle=false` 定格 + 命令闸；`play()` 不闸——任何交互先退出省电），消费方 = 省电模式翻转。
- **不采用什么（为什么）**：不做恢复风暴重试（每实例上限 1 次，防驱动反复重置时死循环）；不把 pause 做成 `setAway(true)` 打盹（与 sleep_mute 动作语义冲突）；不改 `manifestLoadSeq` 既有次序（新 load 成功才 dispose 旧——REFERENCE-livliv-player.md :209 已确认语义同构，不动）；不在宿主 `applyLayout` 里只画当前画布（切换窗口期两块共存，全部同步尺寸）。
- **验证路径、预算边界与回退方案**：单测（句柄隔离/上屏时序/pause 命令闸/重建/重建失败/二次丢失）→ desktop-host build → **[E2E-HOST]**（丢上下文重建后新画布像素、pause 呼吸定格/resume 恢复、坏包保旧、快速双选最后者胜）→ `verify:gate`；预算 3 业务文件 ≤8；回退 = 摘句柄改回单槽、删 `recoverFromContextLost`/`pause`/`resume`，回 `4eb320c`（10C）。

## 2. 修复的核心缺陷（对照 ROADMAP「修 main.ts:668→:679」）

| 缺陷（10C 现状） | 10D 修复 | 实测 |
| --- | --- | --- |
| **单槽 `livlivCanvas`**：livliv→livliv 切换时 `mountCanvas` 先 `livlivCanvas?.remove()` 拆掉旧画布 → 旧模型在新 renderReady 前消失（违宪「旧模型在新 renderReady 前不拆」） | 每实例句柄；旧画布只被**自己的** `dispose()` 摘除；新画布 `opacity:0` 隐藏至 renderReady | 单测「句柄隔离」：第二次 mount 后 `detached=0`；E2E 快速双选后恰 1 块画布 |
| alpha 探针在切换窗口期会采到空白新画布 → 误判穿透 | 新画布 `opacity:0`（`activeMediaOf` 按 opacity 择优选旧画布） | 单测上屏时序 `vis:false→…→vis:true` |
| contextLost 仅 console.warn（「回落待 10D」） | 渲染器一次性自动重建（release 死槽位 → 新画布 → 新 Player → 重载）；失败/二次丢失 → 徽标显式告知 | E2E：loseContext → renderReady=false → 重建 → renderReady=true + **新画布节点**（无 preLost 标记）+ 真实像素 |
| 无暂停语义（省电模式下 livliv 持续跑 idle 呼吸/眨眼） | `pause/resume`（idle 停 + 命令闸），省电翻转接线 | E2E：pause 后 breath 定格 1.3s 不变；resume 后恢复变化 |

## 3. 实测证据（全部真实执行）

| 项 | 结果 |
| --- | --- |
| `livliv-renderer.spec.ts` | **14/14**（新增 4 例：句柄隔离+上屏时序、pause/resume 命令闸、contextLost 一次性重建含二次丢失上限、重建失败徽标告知不重试） |
| **[E2E-HOST] `livliv-renderer.e2e.spec.ts`** | **1/1（17.1s）**。10C 原有断言全保留（真实像素/呼吸/眨眼/视线/表情像素差/动作包络/NaN 冒烟/探针翻转）+ 新增：**contextLost 重建**（renderReady=false → 新画布 `dataset.preLost` 缺失 → renderReady=true → 回读像素 >5%）、**pause/resume**（breath 定格→恢复）、**坏包保旧**（`livliv-broken`（packagePath 不存在）select 后：画布数仍 1、renderReady 仍 true、`petCharacterId` 未被改写）、**快速双选**（同 tick select poc2→poc → 世代号保证 `petCharacterId==='livliv-poc'` + 恰 1 画布 + renderReady + 像素） |
| `pnpm typecheck` / `pnpm --filter @workbench/desktop-host build` | 零错误 / ✓ |
| `pnpm verify:gate` | 9 过 / 0 跳过 / 0 待接线（提交钩子复核） |

## 4. 与 RT2D-G 设计的偏离（如实）

1. **`MeshRendererHost` 接口变更**：`mountCanvas` 返回 `MeshCanvasHandle`（新增 `setVisible`），删除 `detachCanvas`——RT2D-G §4 草案只写了 mount/detach 二元；10C 已因无 DOM lib 偏离过一次（`unknown`），10D 按实测需要再收窄一次。回退承诺不变（摘接口即回 10C）。
2. **pause = idle 停，非帧循环暂停**：SDK 0.6.1 无帧循环暂停 API（`renderWhenHidden` 只管可见性）——pause 后画面定格**持续渲染**，CPU 只省下 idle 参数评估与眨眼/动作驱动。真帧暂停需 SDK 支持或 10G 换 `renderPose` 回放模式，已记入 OPEN-SOURCE 复评触发器。
3. **坏包测试用「packagePath 不存在」**而非恶意包（smoke.mjs 的 10 类恶意包矩阵）——恶意包校验属 10B `meshModel` 契约层（sha256/formatVersion）+ 主进程 manifest 校验，10D 只验生命周期；全量恶意包矩阵归 10G E2E 验收脚本。

## 5. 诚实边界（上限 IMPLEMENTED_UNVERIFIED 的原因）

1. `[REAL-DEVICE]` 未做：真 GPU 驱动重置（非 `WEBGL_lose_context` 人工注入）、双桌宠上下文竞争、透明边缘在重建后是否闪黑帧、省电模式下 livliv CPU 实测降幅。
2. 重建期间的**用户可见过渡**：重建窗口期（默认 1.2s 延迟 + 加载）角色消失——dev badge 有「正在重建…」提示，但无过渡帧（SDK 语义：旧画布上下文已死不可恢复）。是否可接受由 owner 目测定夺。
3. pause 的省电收益未量化（真机 CPU 采样归 [REAL-DEVICE]）。

## 6. 回退方案

摘 `MeshCanvasHandle`/`pause`/`resume`（types.ts）、删 `recoverFromContextLost`+recovery 字段、宿主改回单槽 `livlivCanvas`、删省电接线与 `livlivPause` 探针 → 即回 `4eb320c`（10C）。无数据迁移、无契约残留（10B 契约零改动）。
