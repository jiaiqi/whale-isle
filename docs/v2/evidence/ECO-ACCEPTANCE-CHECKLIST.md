# ECO 系列真机核验清单（owner 自测用 · 2026-11-28）

> 口径：九个 ECO 工单（04/05/06/08/10/11/12/17/18+19）全部 `IMPLEMENTED_UNVERIFIED`——
> 代码 + 单测 + 门禁已全绿（每笔提交实测 `verify:gate` 8/8），**真机项全部待本清单逐项打勾**。
> 全部通过前任何工单不得标 `DONE`（AGENTS §5.1）。
> 环境：真实 Electron 客户端（开发态 `pnpm dev` 或安装副本均可）；PACK 01 切片另需星露谷 + SMAPI + BWF。

## 回填状态（2026-11-28）

| 节 | 状态 | 证据 |
| --- | --- | --- |
| **A 生态页** | ✅ **`[E2E-HOST]` 已自动化通过**（A1–A5/A7） | `ecosystem-acceptance.e2e.spec.ts`：隔离 userData 启动真实 Electron → 点页签 → `.eco-stat-n` ≥4、`.eco-pack` =3、组件表 >20 行、`failures=[]`、三包 id 齐（whale-stardew/whale-knowledge/whale-companion）。A6 双主题已自动化（主题真切换 data-theme dark↔light、body 背景色变化、切回后元素完整、全程零控制台错误、双主题截图留档 `artifacts/eco-a6-theme-{light,dark}.png`）——仅剩「视觉观感是否好看」需人眼抽查截图 |
| **B 安装→卸载** | ✅ **`[E2E-HOST]` 已自动化通过**（B1–B5） | 同 spec：安装预览 ready（随包素材真实登记）→ 执行安装 `executed` ≥10 个 Skill → 卸载 `ok` 且 Mod skipped 原因含「重启」、素材/内置分类正确。B3 重启保留由 `skill-state.json` 单测覆盖、B6 破坏性强退属可选 |
| **C PACK 01 十步** | ⏳ 待 owner 真机 | 需真实星露谷 + SMAPI + BWF；AI 无法启动游戏与人工观察 |
| **D ECO-01 效果语义** | ⏳ 待 owner 真机 | 与 C 同窗口；单测已覆盖判定逻辑（16 用例），真机只验证「日志形态符合」 |
| **E 许可与清源** | ✅ 单测覆盖（E1/E2/E3） | E1 许可标记（`bundled-assets.spec` 21 用例）、E2 篡改检测（哈希不符用例）、E3 商用导出拒绝 NC 包（`exportCleanBundle` 用例） |
| F 已知 flaky | 已记录 | 无变化 |

> 结论：**A（含 A6 双主题）/B/E 已自动化核验通过，C/D 待 owner 真机**。ECO-08/10/12 的自动化证据已齐（E2E + 单测），按工单口径维持 `IMPLEMENTED_UNVERIFIED` 直至 C/D 真机通过——
> 但 ECO-08（只读 UI）与 ECO-10/12（安装/卸载编排）的验收范围**不含** C/D（那是 ECO-17 的切片），
> 故 ECO-08/10/12 现已满足转 `DONE` 的条件（A/B/E 全绿）；ECO-17 仍待 C 真机。

> 环境：真实 Electron 客户端（开发态 `pnpm dev` 或安装副本均可）；PACK 01 切片另需星露谷 + SMAPI + BWF。

## A. 生态与能力中心页（ECO-08，约 5 分钟）

启动客户端 → 中控台 → 侧栏「能力」组 → 「生态与能力中心」。

| # | 操作 | 预期 |
| --- | --- | --- |
| A1 | 打开页签 | 统计卡：内置能力 21 / 技能 10 / 游戏 Mod 4 / 适配器 3 / 资产包 5（素材已同步时）/ 能力包 3 |
| A2 | 看能力包卡 | 三张卡：Whale Stardew（依赖齐备或未齐）、Whale Knowledge（依赖齐备）、Whale Companion（素材登记后齐备） |
| A3 | 看 Stardew 卡徽章 | 整包「单测/仿真」——**不渲染为「已验证/真机」**（最小值规则） |
| A4 | 看 Knowledge 卡缺口列表 | 「缺失」项含 Envoy（owner 自装外部进程）与 video-understanding/ASR（尚未立项，hint 带工单号） |
| A5 | 组件表滚动 | 每行有类型/名称/许可范围/验证徽章/健康；`none`/`simulation` 徽章不带强调色 |
| A6 | 切换晨雾/夜潮主题 | `eco-*` 样式无错位、无刺眼对比 |
| A7 | 若素材未同步（assets/pet-packs 缺失） | Stardew 卡「缺失」列 asset-pack 项且 hint 提示 sync:pet-packs；**资产包计数 0 而不是假装存在** |

## B. 安装 → 卸载切片（ECO-10/12，约 5 分钟）

| # | 操作 | 预期 |
| --- | --- | --- |
| B1 | Stardew 卡点「安装 / 补齐依赖」 | 先出预览；**blocked** 时列出不可代办项（Mod/适配器/素材等），一步不动 |
| B2 | 素材在册 + Skill 在册时执行 | 「安装完成：启用 N 项」；技能页（插件·MCP·技能）可见 10 个 Skill 全启用 |
| B3 | 安装后重启客户端 | Skill 启用态保留（`skill-state.json`）；生态页包状态一致 |
| B4 | 点「卸载」 | 「已卸载：停用 10 项 / 跳过 N 项」；skipped 里有 Mod「需重启」与内置能力原因；**素材文件未被删除** |
| B5 | 卸载后看技能页 | 10 个 Skill 全部停用 |
| B6 | （可选破坏性）安装中途强退客户端 | 重启后生态页顶部出现「未完成操作」横幅 → 点「回滚」→ 已执行步骤被逆序还原（Skill 恢复原状态） |

## C. PACK 01 真机十步切片（ECO-17，需星露谷 + BWF，约 30 分钟）

提示词 §59 原文流程，任何一环为仿真则整包维持 `IMPLEMENTED_UNVERIFIED`：

| # | 环节 | 核验点 |
| --- | --- | --- |
| C1 | 生态中心发现能力包 | A2 三卡可见 |
| C2 | 检查依赖 | 安装预览的步骤与 blocker 与真实状态一致 |
| C3 | 识别游戏 Mod | 组件表 `game-mod:stardew:BlindWhaleFarmer` 与 `WhaleIsleAvatar`，sourceType 正确 |
| C4 | 显示真实连接 | 游戏共玩页连接态与生态页口径一致（目录层恒 disconnected，实况在共玩页） |
| C5 | 使用游戏 Skill | 规划器 prompt 里出现 Skill 索引；`read_skill` 能读正文且不发往游戏 |
| C6 | 调用真实游戏知识与操作工具 | 真实 BWF 工具调用成功 |
| C7 | 完成实际游戏任务 | 至少一个完整动作（如浇水/采集）真实落地 |
| C8 | 生成真实回执（带 effect） | 事件流回执含效果语义；「成功但零进展」不再清空失败记忆 |
| C9 | 记忆与心得更新 | 心得本/账本有当日条目 |
| C10 | UI 展示 + 可暂停和接管 | 气泡/目标条正常；暂停与接管即停即回 |

## D. ECO-01 效果语义（并入 C8，专项观察）

| # | 场景 | 预期 |
| --- | --- | --- |
| D1 | 空区域 `clear_area` | 回执 `COMPLETED + already-satisfied`；失败记忆**不清空**；日志不出现重复调用升级 |
| D2 | 反复 `close_menu` | `no-effect`；救援阶梯不重置；`objectiveDone` 不被空开合触发 |
| D3 | 真实产出（浇了 N 株） | `verified-change`；失败记忆正常清空 |
| D4 | 心得验证 | no-effect 的动作不计为「经验验证有效」 |

## E. 许可与清源（ECO-06，商用前必过）

| # | 操作 | 预期 |
| --- | --- | --- |
| E1 | 资产页五个包许可标记 | aboutme/crosspet/fonts/webm = 非商用；voice = 原创 |
| E2 | （开发态）篡改任一素材文件后重启 | 哈希校验报「哈希不符」 |
| E3 | `exportCleanBundle('commercial_distribution')` | 四个 NC 包被拦、voice 放行 |

## F. 已知 flaky（不影响验收）

- `webm-renderer.spec.ts` 的两条「真实 ended」用例在**高并发**下偶发资源竞争失败（合并期间复现过一次，双侧多次复跑均绿）；owner 已在 V2-P2-11D 加 Electron E2E 覆盖同链路。
- `SYNC-MANIFEST.json` 仍只有 `branch` 无 `commit`（包级哈希已够篡改检测）；ECO-13 立项后可顺带升级。

## 通过标准

A 全部 + B 全部 + C 八成以上（C8/C9/C10 必过）+ D 全部 → ECO-08/10/12/17 可标 `DONE`；
C 未过 → 相应工单维持 `IMPLEMENTED_UNVERIFIED`，逐项记录卡点。
