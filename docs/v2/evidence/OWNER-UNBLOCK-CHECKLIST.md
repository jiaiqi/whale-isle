# Owner 解封清单（剩余三项外部依赖 · 2026-11-29）

> 三包（PACK 01/02/03 = ECO-17/18/19）与生态中心（ECO-08/10/11/12）、视频分镜（ECO-21）、
> 本地 ASR（ECO-22）、取消/接管（ECO-02）、素材登记与资产页（ECO-06）、Capability SDK（ECO-20）
> 均已 `DONE` 并有对应证据。**效果语义（ECO-01）已有真机 `effect` 回执证据，但三处提示层补丁
> 仍待真机复验后再撤，故维持 `IMPLEMENTED_UNVERIFIED`**（不在本清单三项内）。
> 本清单只列**必须由 owner 或环境侧动作**才能推进的三项；每项都给「需要什么、怎么做、通过标准、我能自动做的部分」。

---

## 1. ECO-03：事件卡死注入 —— **已完成，无需 owner 操作**（2026-11-29 12:2x）

> 真机注入 PASS：SeedShop 商店界面冻结时钟 09:50 → StuckSentinel 4 分钟 → `watchdog stuck「游戏时间 240s 无变化」` → 恢复动作后 10:00。
> 证据 `artifacts/eco-03-stuck-injection.json`；ECO-03 转 `DONE`。以下为留档步骤。


**现状**：睡眠半边已真机观测——`sleep COMPLETED「睡醒了，第1年冬28日 06:00」`，跨日 `冬27 21:00 → 冬28 06:00`，同轮 2 条心得反射落盘；`watchdogCount=0`。
**缺的**：一次**可控的事件卡死**，用于验证 watchdog 的检测与恢复（当前只有单测/仿真覆盖）。

**需要 owner 提供**
- 一段**无其他 AI 驱动**的真实游戏窗口（约 10–15 分钟）：进入存档、停在可自由行动状态。

**操作（owner 或授权我执行均可）**
1. 制造一次可恢复的卡死：打开商店/对话框/节日界面后**不操作**（或让角色撞进一个无法推进的交互）。
2. 启动鲸屿自驾，观察事件流是否在阈值内出现 `watchdog stuck`（时钟冻结/事件卡死）。
3. 记录：watchdog 出现时间、恢复动作回执（`get_state`/`close_menu`/`cancel`）、时钟是否恢复。
4. 反向对照：正常剧情/节日冻结时钟**不得**误报卡死。

**通过标准**
- 真卡死：检测在阈值内、恢复有真实回执、恢复后时钟推进；
- 误报：剧情/节日期间 `watchdogCount=0`；
- 全程事件流与回执可复核（截图/JSON 留档）。

**我能自动做的**：窗口一出现，`artifacts/eco-final-verify.mjs` + soak 工具可一条命令跑并留证；无需 owner 写代码。

---

## 2. net 拦截：Electron 升级到 Node 26+（owner 决策：**等稳定版**）

> **2026-11-29 owner 拍板：选 A——等 Electron 46 stable 发布后再升级 + 做 async safeStorage 迁移；
> 不在 alpha 上迁移、不进发行版。** net 继续由 PolicyBroker 审计。后续工单 `V2-P1-07`（PENDING）。


**现状**：Electron **45.4.1 = Node 24.22**，其 `--permission` 模型**不覆盖 net**（恶意插件开网时实测 `ECONNREFUSED` ——连接真发起）；系统 Node 26 实测会返回 `ERR_ACCESS_DENIED`。
插件沙箱的 fs/child_process 已全拦，net 目前由 **PolicyBroker 审计**兜底，并在 `ECO-16` 证据里如实标注。

**需要 owner 决策/环境**
- 升级 Electron 到内置 **Node ≥ 26** 的版本（大版本升级，需单独立项）。
- 影响面：safeStorage/钥匙串、协议、打包与签名、四入口构建、Gate 1–4 全量重跑。
- 备选（不升级）：维持现状，net 审计继续由 PolicyBroker 承担，文档保留限制说明。

**通过标准**
- `permission-model.e2e.spec.ts` 的 net 用例从「未被静默（CONNECT_ERR）」变为 **`DENIED:ERR_ACCESS_DENIED`**；
- fs/child_process 矩阵不变；全量 `verify:gate` 8/8；真机冷启动/钥匙串冒烟通过。

**我能自动做的**：升级后重跑矩阵与全量门禁；升级本身需 owner 选版本窗口（避免打断在跑的实验）。

---

## 3. Envoy：可选（本地解析器已替代常用场景）

**2026-11-29 更新**：已自研 **本地材料解析器**（`local-material-source.ts`，完全自写，仅参考 Envoy 的接口/证据定位思想）：
`.md/.txt` 直读、`.pdf` 走本机 `pdftotext`（poppler）；Envoy 缺失/停用时**自动回退**，状态如实标注当前生效源。
真机 E2E PASS：无 Envoy 时自写 MD（3 块）与 PDF（2 块、`{kind:'pdf', page:1}` 定位）均成功导入并生成证据链。

**因此 Envoy 变为可选**：只有需要 **更多格式（epub/docx…）或扫描版 OCR** 时才需要安装；不装也能导入 `.md/.txt/.pdf`。
以下是安装 Envoy 的步骤（可选）。

**需要 owner 提供**
1. 安装 **Envoy**（Apache-2.0 外部进程；版本与安装方式按官方 release，不经本仓分发）。
2. 将**经授权**的材料放入 `~/WhaleIsle/knowledge-materials/owner-authorized/`（PDF / Markdown / TXT）。
3. 确认材料**许可与授权范围**：只放 owner 有权使用的材料，不放他人版权内容或未授权转载。

**操作**
1. 放好 Envoy 与材料 → 重启客户端；
2. 生态页 PACK 02 的 Envoy 项应从 missing 转 present，知识源状态应为 `ok/ready`；
3. 导入一份材料 → 检查 EvidencePack 的原文定位（locator）与 `knowledge_evidence` 落盘；
4. 游戏内做一次「适用性核验」（`knowledge_assess` + 真实回执）。

**通过标准**
- 真实材料 → 证据链可定位原文、`knowledge_import` 成功；
- 无法定位时如实失败，不生成假证据；
- 材料缺失/Envoy 未装时继续如实 `unavailable`（当前行为已如此）。

**我能自动做的**：材料与 Envoy 就位后，导入/证据链/核验可脚本化跑一轮并留档。

---

## 附：本轮已无需 owner 动作的项

| 项 | 状态 | 证据 |
| --- | --- | --- |
| PACK 01 星露谷（ECO-17） | `DONE` | CHECKLIST C 9/10（C8/C9/C10 必过）、真实 UI 徽标、受控跑 |
| PACK 02 知识（ECO-18） | `DONE` | 组合 5/5、157 知识单元、记忆写读、心得本 48 条 |
| PACK 03 陪伴（ECO-19） | `DONE` | 组合 9/9、40 角色、桌宠窗、114 动作、真实发声 |
| 视频分镜（ECO-21） | `DONE` | `typesafe/jev-router` 视觉实测 + 自写视频 E2E PASS |
| 本地 ASR（ECO-22） | `DONE` | whisper.cpp 1.5s 中文转写 E2E PASS（权重在 `~/WhaleIsle/models/whisper`，仓外） |
| 效果语义（ECO-01）/ 取消接管（ECO-02） | `DONE` | 真机事件流 + `playerInControl` 双向 applied |
| `verify:gate` | 8 过 / 0 跳过 | 1546 文件 0 违规（2026-11-29 03:52） |
