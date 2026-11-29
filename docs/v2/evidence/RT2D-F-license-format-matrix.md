# RT2D-F · 许可证与格式兼容矩阵（实时二维角色 / 自动建模 / 直播表现专项）

- **基线**：`feat/whale-isle-v2` @ `fa38009e7c23c1ee661638db7a6a481905bffe47`（worktree `ai-vtuber-workbench-rt2d-audit`，分支 `feat/whale-isle-v2-p3-10a-rt2d-gap-audit`）· **工单** `V2-P3-10A` · **日期** 2026-11-30 · **性质** `[DOC-ONLY]` 文档审计，不改任何产品代码。
- **参考仓（任务书固定 commit，本地只读克隆于 `<worktree>/reference-clones/`）**：
  1. `livliv-dev/player` @ `fe01f781a12c3b64dd26aea5819fb9835bb6f051`（`@livliv-dev/player@0.6.1`）
  2. `HRuiCcc/RuiC-2D` @ `951f4a51ac7e90b2450a52c169ec6f603aca2a3e`
  3. `bellisji233/live2d-halfbody-skill` @ `78e3a2a3facfdea73ae64400032cd03438aef0c4`
  4. `tsunehimatoi/psd2live` @ `75ff3edcb3a283e63141ebc87d2643b5ef7d1875`
- **方法**：本文是**汇总矩阵**。逐仓逐文件的许可证据、行号与机制细节见四份档案：[REFERENCE-livliv-player.md](../../REFERENCE-livliv-player.md) §2、[REFERENCE-ruic-2d.md](../../REFERENCE-ruic-2d.md) §2 + §4、[REFERENCE-live2d-halfbody-skill.md](../../REFERENCE-live2d-halfbody-skill.md) §2、[REFERENCE-psd2live.md](../../REFERENCE-psd2live.md) §2；鲸屿侧治理现状见 [RT2D-A2](./RT2D-A2-whale-gap-audit-live-game-assets-eco.md) §5。本文所有「一手核实」= 本会话直接读取 LICENSE / NOTICE / package.json / README 原文；其余行号均转引自上述档案。**未执行任何参考仓的安装、构建或运行。**
- **纪律**：本文只归纳许可证文本与代码事实，**不作法律结论**；需要判断的点全部收进 §6 交 owner / 法务。

---

## 0. 一页结论

| # | 结论 | 对鲸屿的直接含义 |
| --- | --- | --- |
| 1 | **LivLiv Player 代码 Apache-2.0，可作固定版本 SDK 依赖接入**（保留 LICENSE + NOTICE + 署名；核心零运行时依赖、ESM-only，详见档案 §4.3） | `V2-P3-10C` 以 `"@livliv-dev/player": "0.6.1"` 精确锁版接入，**不 fork**；登记 `docs/THIRD_PARTY_NOTICES.md` |
| 2 | **四仓随附的全部角色素材没有一个是「商用无顾虑」的**：LivLiv 23 位 = 20 位精选许可（v1.1 允许个人商用、禁公司商用、禁 AI 训练、禁随非 LivLiv 仓库分发）+ Kujira/Kujira Q CC BY-NC-SA 4.0（与 dsh-pet「大肥鱼」同源）+ **Pen 无任何授权**（衍生自鹰角网络 IP）；RuiC 随仓是 **v1.0 非商业口径**且未带 v1.1；RuiC 示例「大肥鱼」NC | 首期 PoC 测试模型**只能本地 `DEV_ONLY_NON_COMMERCIAL`，不进仓库、不随包、不做生图输入、不上公开直播**；Pen **一律不用**（§3） |
| 3 | **`.livliv` 运行时格式开放（Apache-2.0 schema），但唯一生产者是闭源 SaaS livliv.ai**（`LicenseRef-LivLiv-Terms`，条款本轮未抓取） | LivLiv 解决「实时表现」不解决「自动建模」；小星 `.livliv` 生产路线在 §17 解冻前**不评估** |
| 4 | **RuiC-2D 代码 MIT + vendored Mesh Avatar 运行时 MIT（是改版构建，不是「参考」）+ LivLiv 运行时 Apache-2.0**；无明文密钥 | 可移植「导入三件套」（PSD 读取 / 三点锚点 rig / 配准+蒙版守恒导入）；**`codex exec --approve-for-me` + 无 token `/draw` 端点不得复制**（鲸屿 `codex-image-backend.ts:184` 已是无批准标志口径） |
| 5 | **Halfbody Skill 代码 MIT + `vendor/py-moc3` MIT，vendor 内无任何 Core 二进制/第三方源码/权重**（`file` 逐项证实） | `.moc3` 可用纯 Python 序列化器写出、**不需 Cubism Core**；但 Codex 出图路径**缺「将上传」提示**，鲸屿内置 Skill 必须补授权门 |
| 6 | **psd2live 整体 GPL-3.0；Gradle 依赖层 MIT/GPL 切分成立**（14 个 MIT 声明模块 **0 处 import `org.umamo`**），**但**：(a) `algorithm-api` / `algorithm-worker` / `algorithms:physics` / `algorithms:motion` 四个模块**无任何许可声明**（默认受根 GPL 覆盖）；(b) **`.p2lrt` 的生产链 `RigIrCompiler` 在 GPL 根项目**——MIT 侧只能 IR→p2lrt，不能 PSD→IR | 鲸屿**禁止 vendor** GPL 模块与 4 个无声明模块；p2lrt 只能走「外部 GPL 应用产 `.p2lrt` + 鲸屿 MIT 运行时播放」的**进程外**路线，且**进程隔离不自动解决许可问题**（§6 L2/L3） |
| 7 | **Cubism：四仓均不分发 Core 二进制**；psd2live 的 `licenses/CubismSdkForNative-5-r.5/LICENSE.md` 只是官方 EULA 的路由文件（年营收 > 1000 万日元为「业务用户」须 Release License；Core 适用 Live2D Proprietary Software License）；`.moc3/.cmo3` 输出物条款**仓库内无原文** | 鲸屿不嵌入 Cubism SDK；`.moc3` 播放若走 Cubism 路线须读 EULA 原文（§6 L4/L5） |
| 8 | **三格式不能无损互换**：`.yxavatar`→`.mavatar` **有损单向**（精细层合并回底图、配音丢弃）；`.livliv` 与前两者**零互通**（RuiC 只是用 vendored Player 播放它） | 鲸屿**不另造格式**；运行时模型候选 = `.livliv` v4（Apache schema）或 `.p2lrt`（MIT 运行时）；源工程 = `layered-2d-pack`（已有契约）/ 外部 `.psd2live`（§5.4） |
| 9 | **鲸屿自身治理已落地但有洞**：生态层 8 值 `LicenseScope` + 资产层 `allowCommercial/allowLivestream/allowRedistribution` + Gate 2 扫描（台账存在 / 密钥规则 / 3 禁源 / GPL 传染源）；**但 NC 角色公开直播限制只在导出层**（`LiveRuntimeV2.startSession()` 不读 `licenseScope`），`THIRD_PARTY_NOTICES` 只校验存在不校验对应 | 接入前先补两处（建议进 `V2-P3-10L`）；**`V2-P3-08C` 的 Cubism 路线保留，与本系列不合并**（§5.4） |

---

## 1. 四仓许可证总表

| 维度 | LivLiv Player | RuiC-2D | Halfbody Skill | PSD2Live |
| --- | --- | --- | --- | --- |
| **代码许可** | Apache-2.0（`LICENSE` 202 行；`NOTICE` 7 行；`package.json "license": "Apache-2.0"`） | MIT（© 2026 HRuiCcc，`LICENSE:1-3`） | MIT（© 2026 bellisji，`LICENSE:1-3`） | **GPL-3.0**（根 `LICENSE` 674 行）+ **12 个模块目录 MIT**（字节级同一文本，`md5 cc28c31b…`）+ **4 个模块无声明** |
| **署名义务** | 再分发须附 LICENSE + **保留 NOTICE 全部声明**；修改文件须标注；LivLiv 名称可用但不得自称官方（`README.md:193`） | 保留版权头与许可文本 | 保留版权头；`vendor/py-moc3` 另保留 © 2026 Ludentes | GPL 部分不可 vendor；MIT 部分（`format-model`/`format-compile`/`format-eval`/`targets:{runtime,web,raster,spine,gltf,unity,dragonbones}`/`runtime/`/`runtime/godot/`）保留 MIT 头 |
| **vendored 第三方** | 无（`dependencies` 字段不存在；three/three-vrm/mediapipe 全为 **optional peer + 动态 import 子入口**） | `public/vendor/mesh-avatar.js`（MIT © Yuki Shindo，上游 `shinshin86/mesh-avatar-studio`，**经 `tools/extend-runtime.py` 字符串替换改版**）；`public/vendor/livliv/`（Apache-2.0）；`public/mediapipe/`（Apache-2.0）；`HarmonyOS.ttf`（华为自定义许可：可随软件分发、不得修改/单独分发） | `rigkit/vendor/py-moc3`（MIT）；`file` 逐项确认**无二进制、无第三方包源码、无模型权重** | Umamo（GPL-3，`:umamo` 模块是其移植）；Stretchy Studio（MIT，仅思想）；MCP Kotlin SDK/Ktor（Apache/MIT）；`miniz_oxide`/`ruzstd`（MIT/Zlib/Apache）；aircompressor（Apache）；**FFmpeg GPL-3 仅 Windows `-ffmpeg` 包**；MHR v1.0.1（Apache-2.0，`licenses/MHR.txt`）；JNA 5.18（Apache OR LGPL）；示例素材 **CC0**（独立仓库，未下载核实） |
| **角色/示例素材** | `characters/LICENSE.md` **精选角色许可 v1.1**（20 位）；Kujira/Kujira Q **CC BY-NC-SA 4.0**；Pen **无授权**（`CREDITS.md:23`） | `characters/LICENSE.md` **v1.0 非商业口径**（21 位）；Kujira NC-SA；Pen 无授权；示例「大肥鱼1号」立绘/差分/配音作者保留（角色 CC BY-NC-SA 4.0）；`assets/示例.jpg` + 4 gif 为演示 | `assets/示例.jpg` + 4 个 demo gif（演示用途，许可未单独声明，按仓库 MIT 覆盖代码但不等于立绘权利） | 示例 `tml / ds / star_lan` **CC0 1.0**（`examples/readme.md:34`，独立仓库） |
| **外部服务** | livliv.ai（模型生产，闭源 SaaS）；`/tracking` 子入口 MediaPipe 向 Google 发统计（API.md） | Codex CLI 生图（用户本机 `codex login`，无 API Key）；`public/vendor/livliv/tracking.js` 默认从 `cdn.jsdelivr.net` 拉 tasks-vision WASM | HF Space / 魔搭端点（See-through）、OpenAI Codex（出图）、两个 See-through 权重——**均 UNVERIFIED** | 无（纯本地）；MCP 默认 `127.0.0.1:23871` Bearer token |
| **专有 SDK** | 无 | 无 | **Cubism Core 不随仓分发**，`core.py:50` 仅 ctypes 求值（用户自备） | **Cubism SDK 不含二进制**（`git ls-files` 唯一二进制为 gradle-wrapper.jar）；`native/live2d_renderer/` 为可选包装，需用户自备 SDK，`--include-local-cubism` 产物 **must not be redistributed publicly** |
| **鲸屿红线判定** | ✅ 可 vendor（SDK 依赖）；⚠️ 样本角色仅本地测试 | ✅ 可移植代码；❌ 不复制 `--approve-for-me` 与无 token 端点；❌ 素材不入库 | ✅ 可移植代码与方法；⚠️ 外部上传须用户授权门；⚠️ Core 许可另查 | ❌ **禁止 vendor** GPL 与 4 个无声明模块；✅ MIT 运行时可独立评估（进程外路线）；⚠️ 法务清单 §6 |

---

## 2. 逐仓许可要点与鲸屿红线判定

### 2.1 LivLiv Player（Apache-2.0 + 角色另行许可）

- **代码**：`src/` 28 个文件**无许可证头**，许可只存在于仓库根（档案 §2.1）。npm 包 `files` 含 `LICENSE`/`NOTICE`/`schema`/`FORMAT.md`/`API.md` → 鲸屿随包分发时须把 LICENSE + NOTICE 原文登记进 `docs/THIRD_PARTY_NOTICES.md`（Gate 2 校验对象）。
- **水印义务**：每个样本 `model.json` 的 `meta.watermark = {"kind":"livliv"}`（23/23），SDK 在画布内绘制 LivLiv 角标且「has no switch to hide it」（API.md「The mark」）。**使用 SDK 即合规；绕开 SDK 自绘即违约**。鲸屿 `DEV_ONLY_NON_COMMERCIAL` 台账与 dev badge **不能替代**该角标，两者并存。
- **精选角色许可 v1.1**（`characters/LICENSE.md`，2026-11-16）逐条：可以——测试/研究/开源项目免费、**个人身份**商用（平台收入/商单/放进自己出售的游戏）、自用修改、**仅**随 LivLiv 仓库或其分支原样分发；署名——使用请署名，商用必须；不可以——单独出售素材、**公司/组织商用须邮件许可**、注册商标、**AI 训练/生成别的角色**、有害内容；Nana（d03/d03ft）吉祥物附加限制。
- **CREDITS.md 三个第三方角色**：Kujira/Kujira Q = 溟月（上善无形）+ 女仆设计（ZipZipPipe），**CC BY-NC-SA 4.0**——与 `docs/REFERENCE-dsh-pet.md` §1 的「大肥鱼」血缘**完全同源**，鲸屿对该形象的全部 NC 结论直接适用；Pen = 基于鹰角网络 IP 的粉丝角色，**LivLiv 不持有任何权利、不授予任何权利**。
- **对鲸屿的判定**：鲸屿当前主体为个人（GitHub 个人账号），样本「测试、研究、开源项目」免费 → **首期 PoC 本地加载不违约**；但分发条款只允许随 LivLiv 仓库/分支 → **鲸屿不是其分支，样本不得进鲸屿仓库或随包**；「拿来生成别的角色」被禁 → **不得用样本做小星的垫图/风格参考**。

### 2.2 RuiC-2D（MIT + vendored + 红线证据）

- 代码 MIT；`public/vendor/mesh-avatar.js` 是 MIT 衍生作品（`tools/extend-runtime.py:1-36` 用字符串替换就地加编辑器 API）→ 移植须同时保留上游 © Yuki Shindo 与许可文本；README.md:246 写「参考」与事实不符。
- **红线证据（不得复制）**：
  - `art-service.mjs:19` **`codex exec --skip-git-repo-check --approve-for-me --json -C <仓库根> -`**——Codex 内部所有工具调用自动批准，cwd = 仓库根，agent 可写整个仓库；
  - `server.mjs:40` HTTP 面仅校验带 `Origin` 头的跨源请求，**无 token**；本机任意进程可无 `Origin` 头直接 `POST /api/projects/<id>/draw` 触发上述执行。
  - 鲸屿现行 `apps/desktop-host/src/main/codex-image-backend.ts:184` 官方 `codex` 兜底为 `['exec', instruction]`，**无任何批准标志**，`execFile` 参数数组（`:11`）→ **保持现状，不引入 RuiC 做法**。
- 已删除的 AI 对话功能：公开 git 历史（18 提交）**无删除提交**（`TEST-REPORT.md:3` 自述开源前已移除）；残留 `projects/*/ai-history/*`、`qa-evidence/ai-parameter-plans.json` 为数据无消费者 → **不移植**。
- 素材：21 位 LivLiv 角色随仓为 **v1.0 非商业口径**（`characters/LICENSE.md:3,9-10,19`），livliv-player 仓已更新为 v1.1（提交 `6c267e4`「individuals may use them commercially」）；**鲸屿若引用 v1.1 须另附 livliv-player 仓文本，不能默认放宽**。

### 2.3 Live2D Halfbody Skill（MIT + py-moc3 MIT + 外部上传缺口）

- 代码 MIT；`rigkit/vendor/py-moc3` MIT（© 2026 Ludentes）；vendor 内**无 Core 二进制、无第三方 Python 包源码、无模型权重**。
- `.moc3` 由 `rigkit/moc.py:25-27,377,448` 纯 Python 序列化器直接写出，**不经 Core、不调外部服务**；Core 仅 `core.py:50` ctypes 求值供预览/翻折检测（用户自备，仓库无其许可文本）→ 鲸屿移植 `.moc3` 写出**不需 Core**；Core 求值与渲染留给 Cubism 路线（`V2-P3-08C`）或 LivLiv PoC 决策。
- **外部上传授权缺口**：用户立绘 `参考.png` 与全部变体经 `codex exec -i` 发往 OpenAI（`variants.py:84`），SKILL.md 第 1 步**无「将上传」提示**（`SKILL.md:70`）；只有 See-through 路径有 5 处显式同意（`SKILL.md:11,105,113,133,222`）。本机模式首跑下载 13 GB（`出图.md:143`）；HF Space / 魔搭端点 / 两个 See-through 权重许可 **UNVERIFIED**。
- **半身限定**三处原文否定全身（`SKILL.md:32`、`README.zh-CN.md:22`、`README.md:22`）→ 鲸屿内置 Skill **不得宣称支持全身**。
- **`.moc3` ≠ 可编辑 `.cmo3`**：SKILL.md/规则.md 未把 `.moc3` 说成可编辑（档案 §4 核实）；鲸屿文档沿用此口径。

### 2.4 PSD2Live（GPL-3.0 应用 + MIT 模块切分到 Gradle 文件级）

- **切分成立**：`settings.gradle.kts:17-40` 22 个子模块；14 个 MIT 声明模块的 `src/` `grep -ril umamo` **全部 0 命中**，`build.gradle.kts` 均写明「Must not depend on any GPL module」；`EXPORT_TARGETS.md:8-27` 官方表与之一致。一手核实：`runtime/LICENSE`、`targets/runtime/LICENSE`、`targets/web/LICENSE`、`format-model/LICENSE` 均为 MIT 原文（© 2026 PSD2Live contributors）；`README.md:272-281` §许可表明写「可单独复用」。
- **两个必须如实标出的缺口**：
  - (a) **4 个模块无任何许可声明**：`algorithm-api`、`algorithm-worker`、`algorithms:physics`、`algorithms:motion`（无 LICENSE、无 build 注释、无文件头；README/EXPORT_TARGETS 均未列）。依赖链不碰 GPL，但**法律上无授权文本**，默认受根 GPL-3.0 覆盖。鲸屿若想复用其摆锤物理模型（`PhysicsGroups`）须先向作者确认或按 GPL 对待。
  - (b) **`.p2lrt` 生产链在 GPL 侧**：`RigIrCompiler`（预览模型→IR）位于根项目（`EXPORT_TARGETS.md:25`）；MIT 侧只能 IR→`.p2lrt`（`:targets:runtime`），**不能从 PSD 生成 IR**。鲸屿没有 MIT 的 PSD→IR 工具链；自研等于重写 GPL 核心。
- **Cubism**：仓库不含 SDK 二进制；`licenses/CubismSdkForNative-5-r.5/LICENSE.md`（67 行）与 `CubismSdkForJava-5-r.5/LICENSE.md` 只是官方 EULA 路由文件——「*All business* users must obtain a Cubism SDK Release License（年营收 > 10,000,000 JPY）」、Core 适用 Live2D Proprietary Software License、8 个示例模型 Free Material License。**`.moc3/.cmo3` 输出物的分发/商用条款仓库内无原文**。
- **FFmpeg GPL-3 仅在 Windows `-ffmpeg` 包**（Gyan.dev essentials），其他包不含；鲸屿烘焙流水线若内置 FFmpeg 须单独审查（§6 L6）。
- **`tools/mcp_proxy.py`、`native/live2d_renderer/`** 无文件头 → 默认根 GPL-3.0。

### 2.5 Cubism（Live2D）条款要点——只归纳仓库内文本，不作法律结论

| 要点 | 来源 | 备注 |
| --- | --- | --- |
| Core 适用 Live2D Proprietary Software License | `licenses/CubismSdkForNative-5-r.5/LICENSE.md:34-36`；`Core/LICENSE.md:1-3` | 专有；不分发二进制 |
| Framework 适用 Live2D Open Software License | 同上 `:25-27` | 开源部分 |
| 年营收 > 1000 万日元为「业务用户」，须 Release License | 同上 `:11-13` | 鲸屿若不嵌入 SDK 不适用，需确认 |
| `.moc3/.cmo3` 输出物条款 | **仓库内无原文** | 法务读 EULA（§6 L4） |
| `--include-local-cubism` 产物不得公开再分发 | `native/README.md:50` | 可选包装层 |

---

## 3. 角色素材可用性白名单（首期 PoC 测试模型政策）

| 候选 | 判定 | 依据 | 登记方式 |
| --- | --- | --- | --- |
| LivLiv 14 位普通精选（半身）+ 4 位全身（f05–f08） | **可用（仅本地测试）** | `LICENSE.md:9`「测试、研究、开源项目」免费；`docs/v2/OPEN-SOURCE.md` §四.3；AGENTS.md §2.2 | `licenseScope: "DEV_ONLY_NON_COMMERCIAL"`；放 gitignore 本地目录；E2E 夹具显式排除出仓库 |
| d03 / d03ft（Nana 吉祥物） | 可用（仅本地测试），**禁止作为鲸屿形象/吉祥物** | `LICENSE.md:28-33` | 同上 + 备注 |
| p01 / p02（Kujira / Kujira Q） | 可用（仅本地测试），NC 同 dsh-pet 大肥鱼；署名「上善无形、ZipZipPipe (CC BY-NC-SA 4.0)」 | `CREDITS.md:13-15`；`REFERENCE-dsh-pet.md` §1 | 同上 |
| **p03（Pen）** | **不可用**（无任何授权 + 衍生自鹰角网络 IP） | `CREDITS.md:23`；p03 `model.json` license text | E2E 夹具黑名单 |
| 任何 LivLiv 样本 | **不可**进鲸屿 Git 仓库 / 安装包 / 公开直播画面 / 生图输入 | `LICENSE.md:14`（分发仅限 LivLiv 仓库或其分支）；`:20-24`（禁 AI 训练/生成别的角色）；任务书 §13 | — |
| RuiC 示例「大肥鱼1号」任何素材 | **不可用**（NC + 配音为剪映音色） | `README.md:236,249,185` | — |
| psd2live 示例 `star_lan / tml / ds` | **可用（CC0 1.0）**，但文件在独立仓库需 `tools/examples/fetch.py` 下载，**本轮未核实** | `examples/readme.md:5,34` | PoC 前由执行者核实（§6 L8） |
| 从 livliv.ai 自导出的小星模型 | **需 Owner 决定**：条款在 livliv.ai/terms（本轮未抓取，UNVERIFIED）；免费计划带 LivLiv 水印 | `FORMAT.md §3` | §17 解冻后再评估 |
| 鲸屿自有「gemini-astral-proto」（在途 12A） | 研究用途 / 三开关恒 false | 12A proto §3、§6.7（未复验） | 不随包 |

---

## 4. 鲸屿侧治理落点与缺口（基线 `fa38009`，引 [RT2D-A2](./RT2D-A2-whale-gap-audit-live-game-assets-eco.md) §5）

| 机制 | 位置 | 现状 | 缺口 |
| --- | --- | --- | --- |
| 生态层许可枚举 | `packages/shared-protocol/src/ecosystem.ts`（`LicenseScope` 8 值） | 已落地 | 无 `LicenseRef-LivLiv-Samples` / `CC-BY-NC-SA-4.0` / `LicenseRef-Third-Party-Character` 的映射（LivLiv 档案 §6） |
| 资产层三旗标 | `allowCommercial / allowLivestream / allowRedistribution` | 已落地 | `.livliv` / `.p2lrt` 格式无探测与许可映射（`character-studio-v2.ts` 质检加 `model.json.format==='livliv-model'`） |
| Gate 2 扫描 | `tools/scripts/`（台账存在性 / 密钥规则 / 3 个禁源标记 / GPL 传染源） | 已落地 | `THIRD_PARTY_NOTICES` 只校验文件存在，不校验与实际依赖一一对应 |
| **NC 公开直播限制** | `LiveRuntimeV2.startSession()` 不读 `licenseScope`；舞台层只打水印 | **只在导出层** | 任务书 §13「不得放宽 NC 角色公开直播限制」→ 开播层须读 `licenseScope`（建议进 `V2-P3-10L`） |
| 生态组件类型 | `EcosystemComponentTypeSchema`（`ecosystem.ts:125`）取值 `native/plugin/mcp-server/skill/game-mod/provider/adapter/asset-pack/capability-pack/workflow` | 已落地 | **无 `renderer` 类别**（§18「Renderer」当前无契约位）；11 个逻辑资产类别中 **7 类无独立声明契约**（Rig Source Project 完全缺） |
| MCP Bridge | `packages/agent-harness/src/mcp-bridge.ts:46-50,168-170` | `WhaleMcpClient.callTool` 裸透传；生产零 `tools/call` 路径；`WhaleMcpServer` 零消费方 | 无 revision / 锁 / dry-run / 审批钩子（§15 前置） |
| 水印 | pet-stage `setDevBadge` **永远 `display:none`**（D5 豁免，`main.ts:280-285`）；台账数据完整 | UI 不可见 | 公开/商用前须恢复（注释已标） |

---

## 5. ★ 格式兼容矩阵

### 5.1 格式清单与读取 / 写出器定位

| 格式 | 归属 / 许可 | 读取器 | 写出器 | 校验器 | 识别特征 |
| --- | --- | --- | --- | --- | --- |
| **`.livliv`**（v3 `livemaker-puppet` / v4 `livliv-model`） | LivLiv；格式规范 + JSON Schema 为 Apache-2.0 代码一部分；**生产端闭源 livliv.ai** | LivLiv Player `src/format.ts:66-88`（v3 原样读、v4 降级到运行时 `ModelDef`、`newer-format`/`missing-feature` 拒绝）；`src/zip.ts`（手写 ZIP：stored + deflate-raw，拒加密/ZIP64/越界/重复名） | **仓库内无导出器**（`.livliv` 不入库，`.gitignore`） | `schema/livliv-model-v4.json`（Draft 2020-12，`additionalProperties:false` + `^x-` 扩展位）+ `schema/livliv-keyforms-v1.json`；`format.ts:90-215` `LIMITS` | ZIP 内 `model.json{format:"livliv-model",version:4}` + `textures/*.webp` + 可选 `keyforms.json`/`avatar`/`cover`/`preview` |
| **`.yxavatar`**（RuiC 工程 zip） | RuiC-2D；MIT | `tools/pipeline.py:214-232` `import_project` | `tools/pipeline.py:195-201` | 导入时检查 4 必需文件 | 无 magic；ZIP 内 `avatar.json{format:"mesh-avatar",version:1}` |
| **`.mavatar`**（Mesh Avatar 包） | 上游 `shinshin86/mesh-avatar-studio`；MIT | RuiC `import_project` + vendored 运行时 `mesh-avatar.js:4390-4441 openAvatar` → `fromArchive` | RuiC `tools/pipeline.py:203-212`（Python zipfile）；运行时另有 `packAvatar`（RuiC 未调用） | `validateAvatarFiles`（`mesh-avatar.js:3121-3247`） | ZIP 首项 `avatar.json`，`format=="mesh-avatar"` |
| **`.moc3` / `.cmo3`**（Cubism） | Live2D Inc.；**Core 专有** | Cubism Core（专有，需许可）；Halfbody `core.py:50` ctypes 求值 | `.moc3`：Halfbody `rigkit/moc.py`（py-moc3，**MIT，不需 Core**）；psd2live `:targets:cubism`（GPL-3，经官方 Core `csmHasMocConsistency`）；`.cmo3`：Cubism Editor（专有） | Cubism Core | 二进制 |
| **`.model3.json`**（Cubism 模型描述） | Live2D | Cubism Framework | Cubism Editor | — | JSON，引用 `.moc3`/贴图/物理/动作 |
| **`.psd2live`**（工程） / **`.p2lrt`**（运行时） | psd2live；工程层 GPL-3.0；`.p2lrt` 写出 `:targets:runtime` **MIT**；运行时 `runtime/`（Rust）/`p2l.js` **MIT** | `.psd2live`：psd2live 应用（GPL）；`.p2lrt`：`runtime/`（Rust，C ABI）、`format-eval/P2lRuntime.kt`（JNA）、`targets/web` `p2l.js`（WebGL1） | **`.p2lrt` 的 IR 生产 `RigIrCompiler` 在 GPL 根项目**；MIT 侧只能 IR→p2lrt | `p2lrt-conformance.rs`；`P2LRT_V2.md`（32 字节头 + TOC + 16 字节对齐块 + CRC） | `.psd2live` = 未加密 ZIP v2（`manifest.json` + `history/` + `document/` + `rig/`）；`.p2lrt` 二进制容器 |
| **`layered-2d-pack`**（鲸屿既有） | 鲸屿；`Asset2dStudioPackage.kind ∈ {live2d, layered-2d, sprite-2d, crosspet-import}`（`media.ts:479-491`） | `character-studio-v2.ts:472-530` 质检（读 `layers.json{layers:[{name,role,file}]}` + 图片魔数 + 核心层齐全度） | 无（当前只能导入现成包） | `Live2dLayerRoleSchema`（`media.ts:423`） | 目录/包 + `layers.json` |
| **PSD**（源） | Adobe 格式；读取器 RuiC `tools/psd_import.py`（MIT，纯 `struct`，无 psd-tools） / Halfbody `psd-tools`（依赖） | — | — | — | `8BPS`；**鲸屿全仓零 PSD 读取** |

### 5.2 承载字段类别 × 格式

| 字段类别 | `.livliv` v4 | `.yxavatar` | `.mavatar` | `.psd2live` / `.p2lrt` | `.moc3` + `.model3.json` | `layered-2d-pack`（鲸屿） |
| --- | --- | --- | --- | --- | --- | --- |
| 图层 / 纹理 | `layers[≤?]{id,texture,x,y,w,h,group,depth}` + `textures/*.webp`（d01 为 23 层） | `built/base.png, hairmask.png, eye{0,1}_{ball,lash,low,crease}.png, hand/accessory/appendage_*.png, detail_*.png` + `built/layers.json.layers` | 同左但**无 `detail_*`** | 中立 IR `RigIR`（`format-model/RigIR.kt:14-44`）：parts / renderTree / textures(`TileArt`/`TexturePage`)；`.p2lrt` = 编译后 IR 紧凑表示 | 贴图 PNG + `.model3.json` 引用 | `layers.json` + 图片 |
| 原图 / 差分整帧 | 无 | `source.png, variants/*.png, parts/*.png, reference-original.png, previews/*.png` 全入包 | 同左（排除 `detail_*`） | `source/original.psd\|cmo3` 入工程 | Editor 工程 | 无 |
| 网格 | **全模型单一规则格点**（`puppet.ts:1022-1041`，`latticeCell = max(6, round(max(w,h)/128))`，`rig.lattice` 6–256） | 无显式网格；程序化 `buildGrid`（`mesh-avatar.js:1093`） | 同左 | `MeshGeometry(positions, uvs, indices)`（MIT IR）；编辑器 `AdaptiveMeshGenerator`（轮廓约束 + 分级内部，GPL） | Cubism 编辑器网格 | 无 |
| 参数 | **15 个固定参数**（`params.ts:4-11`，编译期常量，无动态注册） | 19 参数定义在**运行时**（`mesh-avatar.js:334-353`） | 同左 | `Parameter` + `ParameterLink` + `ParameterNode` 树 + `ParameterRole`（EyeBlink/LipSync）（MIT IR） | Cubism 标准参数 `Param*` | 无 |
| 绑定 / 变形器 | `anchors{head,face,neck_y,top_y,bottom_y,hair_root_y,eyes,brows…}` + `rig{yaw,pitch,roll,bulge,hair,wind,breath,sway,brow,body,neck,jaw}`；无顶点权重 | `rig.json` v1（`image, head, body, face{…}, eyes[2]{opening,roi,top[24],bot[24]}, mouth{…}, strands[], appendages[], mesh, view`） | 同左 | `Deformer.Warp / Rotation`、`Keyforms`（`KeyGrid`/`BlendBinding`）、`Glue`（MIT IR）；修改器栈 **GPL 侧** | Cubism 变形器 | 无（`role` 枚举） |
| 物理 | rig 级两段弹簧 + `rig.chains`（Verlet 绳，≤64）+ 长发钟摆 | `strands[]{nodes,sigma,k,max}` + `appendages[]{amplitude,period,phase,lag,feather}` | 同左 | `Physics(groups, fps)` / `PhysicsSegment`（Cubism physics3 模型，MIT IR）+ `SimulationIR` XPBD（仅 p2lrt/web） | Cubism 物理 | 无 |
| 动作 / 时间轴 | 5 个硬编码短动作（nod/shake/tilt/hop/shy/away）+ 表情；**无动作库/时间轴** | `workspace.json.keyframes[]`（3 通道，线性）+ `motions{}`；**导出播放器不消费** | 同左（`motions` 变孤儿） | `Clip / ClipEvent / Curve / CurveSegment`（MIT IR）+ `runtime/src/clip.rs` | Cubism 动作 | 无 |
| 音频 | 无 | `voice.wav` | **无** | 无 | 无 | 无 |
| 元数据 / 许可 | `meta{generator,created,license{id,url,text},watermark}`；`requires[]` | `avatar.json{name,author?,license?,studio{version},lipSync}` | 同左 | 工程清单；`.p2lrt` 无许可字段 | — | 包级许可旗标 |
| 编辑可逆 | **不可编辑**（数据包；编辑在 livliv.ai） | **可逆**（含 `rig.draft.json`） | 不可逆回 yxavatar | `.psd2live` 可逆（含源 PSD/CMO3 + 历史树）；`.p2lrt` 不可编辑 | `.cmo3` 可编辑；`.moc3` 不可 | 可导入，无编辑 |

### 5.3 转换路径与有损点（**代码中实际存在的才算**）

| 方向 | 存在？ | 证据 | 有损点 |
| --- | --- | --- | --- |
| RuiC 工程 → `.yxavatar` | ✅ | `pipeline.py:195-201` | 非 png/json/wav 丢弃；含中间产物（示例约 19 MB） |
| RuiC 工程 → `.mavatar` | ✅ | `pipeline.py:203-212` | ① `detail_*` 合并回底图 → **独立部件摆动丢失**；② `voice.wav` 不入包；③ `rig.draft.json` 丢弃；④ `player/` 不入包；⑤ `motions` 孤儿 |
| `.yxavatar` / `.mavatar` → RuiC 工程 | ✅ | `pipeline.py:214-232` | `regions` 清空、无配音；上游 `.mavatar`→RuiC 与 RuiC→上游 **均无测试** |
| `.livliv` v3 → v4 | ✅（LivLiv 内） | `format.ts:66-88`；`FORMAT-v3.md` 迁移表 | v3 玩家不读的字段（`params/tex/rig_preset/hair_motion/front_depth/bust/chin_y/expressions[].instruction/profile.class 其余/手绑层 pin/field/root/band`）为损失项；smoke 像素差 < 0.0005（`smoke.mjs:197`） |
| `.livliv` ⇄ `.yxavatar` / `.mavatar` | ❌ **代码中未找到** | RuiC 全仓 `livliv` 仅 MIME（`server.mjs:14`）、播放（`livliv.js:102`）、vendored 运行时 | — |
| RuiC `.mavatar` ⇄ 上游 Mesh Avatar Studio | 声称兼容，**无测试** | `README.md:131`；`TEST-REPORT.md:35` 只测「重新导入 RuiC」 | UNVERIFIED |
| PSD → `.psd2live` → `.p2lrt` → Cubism `.moc3` | ✅（psd2live，**GPL 侧**） | `PSD2LivePipeline.kt`、`ExportService.kt:34-45`（10 目标）；`ExportTargetsScenario` CMO3 经官方 Core `csmHasMocConsistency==1` | 每目标 `LossEntry(BAKED\|APPROXIMATED\|DROPPED)` 报告 `<base>.<target>.report.json`；**腿运行时不蒙皮**（`P2LRT_V2.md:471`）、**无披肩绑定** |
| PSD → Halfbody `.moc3` | ✅（Halfbody，MIT + 外部服务） | `rigkit/moc.py`（py-moc3） | 半身限定；See-through 硬依赖；零自动化测试 |
| PSD → 鲸屿 `layered-2d-pack` | ❌ **鲸屿无 PSD 读取** | 全仓 `psd` 0 命中（RuiC 档案 §7） | 候选 `V2-P3-10K`（RuiC-01 移植） |
| 任何 → `.livliv` | ❌ **仅 livliv.ai** | `FORMAT.md §1/§3` | 生产端闭源 |

**结论**：三种 RuiC/LivLiv 格式**不能无损互换**；`.livliv` 是「运行时数据」而非「可编辑源工程」；`.p2lrt` 同理（「编译后 IR 的紧凑表示」，`RUNTIME.md:29`，非可编辑工程格式 `P2LRT_V2.md:18`）。

### 5.4 鲸屿格式策略建议（设计项，随 `V2-P3-10B` 契约落地）

1. **不另造第四种运行时格式**。运行时模型候选两类：`.livliv` v4（Apache-2.0 schema，LivLivRenderer 消费）与 `.p2lrt`（MIT 运行时，进程外生产）。两者在 `PetAvatarManifest.meshModel` 以 `kind: 'livliv' | 'p2lrt'` 判别联合表达，**各自保留原生包**，不做跨格式转换。
2. **源工程不进鲸屿**：`.yxavatar`（RuiC）与 `.psd2live`（GPL 应用）都留在外部工具；鲸屿只登记指针 + 权利来源（`Rig Source Project` 逻辑类别，§18）。
3. **`.moc3` 不等于可编辑**：若 `V2-P3-08C` Cubism 路线启动，`.moc3` 播放须读 EULA（§6 L4/L5）；`.moc3` 写出可用 py-moc3（MIT）思想，但**不宣称可编辑 `.cmo3`**。
4. **`layered-2d-pack` 是鲸屿唯一的自有源格式**：保留并扩展（`psdImport?` 元信息、`variantImportReport`），作为 Halfbody/RuiC 方法本地化的落点。
5. **`V2-P3-08C`（Cubism Live2D）与本系列（非 Cubism 实时网格）并存不合并**：两者是不同渲染后端，验收口径独立（ADR-005 §2.5 口径同样适用）；若 owner 拍板 LivLiv 路线优先，`08C` 排期由 ADR-007 决定。

---

## 6. ★ Owner / 法务决策清单（合并 LivLiv §2.5、psd2live §2.4 L1–L8、Halfbody 外部服务）

| # | 事项 | 事实依据 | 需要谁决定 | 阻塞的工单 |
| --- | --- | --- | --- | --- |
| D1 | **待拍板**。鲸屿商业化主体是**个人**还是**公司/组织**（决定 LivLiv 样本与未来导出模型能否商用；年营收 > 1000 万日元是否触发 Cubism Release License） | LivLiv `LICENSE.md:21`；psd2live `licenses/CubismSdkForNative-5-r.5/LICENSE.md:11-13` | **Owner** | 资产许可映射（10L） |
| D2 | **已拍板（2026-11-30 owner，会话内推荐项自动采录）**：接受「测试模型本地使用、不随包、不进仓库」边界；不采购、不生图；如后续要正式分发再申请书面许可 | LivLiv `LICENSE.md:14` | **Owner** | 10C 测试模型采购（已解锁） |
| D3 | 小星 `.livliv` 生产路线（livliv.ai 导出 `LicenseRef-LivLiv-Terms` vs 自研 vs 其他）——**§17 冻结中，本轮只登记** | `FORMAT.md §3` | **Owner** | 10M（BLOCKED） |
| D4 | `.moc3` / `.cmo3` 的分发与商用条件（读 Live2D EULA 原文） | psd2live `licenses/*` 只是路由文件，无正文 | **法务** | 08C（非本系列） |
| D5 | 「外部 GPL 应用产 `.p2lrt` + 鲸屿 MIT 运行时播放」的**进程外**路线是否被 AGENTS.md §2.2「严禁 vendor GPL-3.0」允许；是否需在 UI/文档声明 | 任务书 §7「不将进程隔离视为自动解决所有许可问题」 | **Owner + 法务** | 10I、p2lrt 候选 |
| D6 | 用 GPL 应用生成的 `.p2lrt` **输出物**本身是否受 GPL 约束 | `P2LRT_V2.md` 未声明输出物许可 | **法务** | 同上 |
| D7 | psd2live **4 个无许可声明模块**（`algorithm-api` / `algorithm-worker` / `algorithms:physics` / `algorithms:motion`）能否按 MIT 复用，或向上游作者确认 | psd2live 档案 §2.1 ★ | **Owner**（向上游确认）/ 法务（按根 GPL 对待） | p2lrt 物理复用 |
| D8 | FFmpeg（GPL-3）若随鲸屿 Windows 包分发（烘焙流水线 §16）须单独审查 | psd2live `THIRD_PARTY_NOTICES.md:30-32` 做法 | **Owner** | 10J |
| D9 | Halfbody 的外部服务（HF Space / 魔搭 / OpenAI Codex / See-through 权重）许可 **UNVERIFIED**；鲸屿内置 Skill **必须先过用户上传授权门** | Halfbody 档案 §2、§5 | **Owner** | 10K |
| D10 | **已拍板（2026-11-30 owner，会话内推荐项自动采录）**：采纳 ADR-007（状态已转 Accepted）——LivLiv SDK 优先 PoC、p2lrt 第二候选、Cubism 保留 08C、pose-live 定位回落、VRM 1.0 优先不变 | [ADR-007](../adr/ADR-007-realtime-2d-mesh-backend-route.md)（Accepted） | **Owner** | 10B 起全部（已解锁；当日 10B 契约落地） |
| D11 | **AGENTS.md §1.1 / §1.4 已过时**（实际 3 个渲染器、无 `Live2DRenderer`、OBS 端口 18780 非 18765、`/obs` 是文字卡）——是否修订 | [RT2D-A1](./RT2D-A1-whale-gap-audit-render-motion-voice.md) §0.1–0.3 | **Owner**（治理文件，本单不改） | — |

---

## 7. 证据与复评记录

| 日期 | 工单 | 结论 | 证据 |
| --- | --- | --- | --- |
| 2026-11-30 | `V2-P3-10A` | 初版权限矩阵建立。一手核实：四仓根 LICENSE / NOTICE / `package.json` / `psd2live README §许可` / `runtime/LICENSE` / `targets/runtime/LICENSE` / `targets/web/LICENSE` / `format-model/LICENSE` / `livliv characters/LICENSE.md` / `ruic characters/LICENSE.md` 与 `public/vendor/LICENSE-mesh-avatar.txt` / `psd2live THIRD_PARTY_NOTICES.md` 前 60 行；其余行号转引四份 REFERENCE 档案（各档案自行标注「一手代码 / [DOC-ONLY] / UNVERIFIED」） | 四仓固定 commit 只读克隆 + `head`/`wc`/`node -e` 解析 JSON；未运行任何参考仓脚本 |
| （待） | D1–D11 回执后 | 更新 §3 白名单与 §5.4 策略；若有结论变化同步 `docs/REFERENCE-*.md` 复评记录 | — |
