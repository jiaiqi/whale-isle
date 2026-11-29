# REFERENCE — LivLiv Player 复评档案（逐文件深读）

> 仓库：https://github.com/livliv-dev/player ｜ 固定 commit `fe01f781a12c3b64dd26aea5819fb9835bb6f051` ｜ 版本 `@livliv-dev/player@0.6.1` ｜ 许可证：**代码 Apache-2.0**（LICENSE 原文 + NOTICE + `package.json` "license" 核实）；**characters/ 23 个角色另行许可**（`characters/LICENSE.md` v1.1「LivLiv 精选角色许可」+ `CREDITS.md` 三个第三方角色）｜ 主语言：TypeScript（ESM，自写 GLSL）
> 分析方式：**只读逐文件深读**（任务书 §4 必读清单全部读完：src/ 28 个文件全部、FORMAT.md、FORMAT-v3.md、API.md、schema/ 2 个、test/ 全部 24 个文件、example/ 全部、characters/ LICENSE+CRECITS+index.json 全文 + 23 个 model.json 用 `node -e` 解析、NOTICE、package.json、CHANGELOG.md、SECURITY.md、CONTRIBUTING.md、tsconfig*.json、vite.config.ts、.github/workflows、scripts/）；**未安装、未构建、未运行其任何脚本或测试**；鲸屿侧对应文件按共享上下文第 6 条定位。分析日期：2026-11-30 ｜ 工单：V2-P3-10A（feat/whale-isle-v2-p3-10a-rt2d-gap-audit，基线 fa38009）
> 证据口径：参考仓自带测试一律标「上游 [E2E-HOST]（headless Chromium + SwiftShader 软渲染）」，**鲸屿未复跑，不等于鲸屿真机验收**；README/API 声明标 [DOC-ONLY]。

## 1. 结论摘要

**整体置信：高置信**（渲染/格式/许可/依赖四条主线全部回到一手代码与许可证原文；产品价值判断为基于代码的有依据推断）。

1. **渲染路径是真的，而且很"薄"**：核心 `Puppet` 是**裸 WebGL2 + 自写 GLSL `#version 300 es`**（`src/runtime/puppet.ts:308-321`，上下文参数 `puppet.ts:701`），**不用 Three.js**；网格是全模型单一规则格点（lattice）按 alpha 占用切三角形（`puppet.ts:1022-1041`），**顶点变形在 CPU**（`deform()` `puppet.ts:1757` → 每层 `bufferSubData` `puppet.ts:1926-1930`）；遮罩用 **stencil buffer + 遮罩纹理**双机制（`puppet.ts:1960-1969`、`2177-2208`、片元着色器 `uMode` 1/2 `puppet.ts:313-321`）；链式物理是 **Verlet 绳 + 段长约束 + 根加速度投掷**（`puppet.ts:1326-1363`），物理子步 1/120 s（`puppet.ts:1747`）。three / three-vrm / mediapipe **只在可选子入口**（`src/vrm.ts:9,92,219`；`src/runtime/tracking.ts:42`）。
2. **口型不是音素识别**：TTS 走 `speech.ts` 解码后 **150–1500 Hz 带通 RMS 包络**（`speech.ts:352-355`）+ **两段频带比对数**得元音 cue（`vowel.ts:10-14,23`，-1 圆唇/+1 展唇/0 其他）；麦克风走 `voice.ts` 的 Web Audio 实时 analyser（`voice.ts:46-48,75-93`）。嘴型只有 5 帧（closed/half/open/round/wide）。
3. **依赖真相**：`package.json` dependencies 为空；三个 peer 全部 `optional: true`，src 运行时真正 import 它们的只有 `vrm.ts`（three/three-vrm，动态 `import()`）与 `tracking.ts`（mediapipe，动态 `import()`）。**核心 `Player` 零运行时依赖**，ESM-only（`exports` 只有 `import` 条件），Electron 渲染进程可直接用（esbuild 可打入 IIFE）。**vrm.ts 与 mediapipe 都是可选，不是核心。**
4. **测试是真的在 WebGL 里读像素**：`test/smoke.mjs` 用 playwright-core 拉起 Chromium（`--use-angle=swiftshader` `smoke.mjs:166`），页内 `drawImage(canvas)` → `getImageData` 统计 alpha>0 占比 > 0.05、`gl.getError()===0`、帧间差 > 8/255 的占比（`smoke.html:17-43`；`smoke.mjs:184`），**不是 Playwright 截图**（`grep screenshot test/smoke.mjs` 为 0）。但它是软渲染、上游自家机器，对鲸屿只能算 [E2E-HOST] 级参照。
5. **许可证**：代码 Apache-2.0 可用（需保留 LICENSE + NOTICE + 署名）；**23 个样本角色无一是"商用无顾虑"的**：20 个「精选角色许可 v1.1」（测试/研究/开源项目免费、个人商用可、**公司/组织商用须邮件许可、禁 AI 训练、禁单独出售、禁止随非 LivLiv 仓库分发**），Kujira/Kujira Q 为 **CC BY-NC-SA 4.0**（且与 dsh-pet「大肥鱼」**同源**：溟月 @上善无形 + 女仆设计 @ZipZipPipe），Pen **无任何授权**。首期测试模型只能作 `DEV_ONLY_NON_COMMERCIAL` 本地使用，**不得进鲸屿仓库或随包分发**；需 Owner 决定三项（§2.5）。
6. **最大的结构性缺口不在运行时而在生产端**：`.livliv` 的**唯一生产者是闭源 SaaS livliv.ai**（FORMAT.md §1、§3 `LicenseRef-LivLiv-Terms`）；仓库里没有任何编辑器/导出器/拆层/绑定工具，`characters/*.livliv` 也不入库（`.gitignore`），只有文件夹。鲸屿"自动拆层、补绘、骨架与网格绑定"十条重点中的第 1、2、8 条，LivLiv Player **不解决**。

## 2. 许可证与权利

### 2.1 代码：Apache-2.0（确定）

| 证据 | 位置 | 原文摘录 |
| --- | --- | --- |
| 许可证全文 | `LICENSE`（1-202 行） | 标准 Apache License 2.0 原文；附录模板 `Copyright [yyyy] [name of copyright owner]` **未填写** |
| NOTICE | `NOTICE`（1-7 行） | "LivLiv Player / Copyright 2026 LivLiv / This product includes software developed by LivLiv (https://livliv.ai). / The featured characters in characters/ are not licensed under the Apache License 2.0. Their own terms are in characters/LICENSE.md and characters/CREDITS.md. Three of them (Kujira, Kujira Q, Pen) come from other people's work." |
| 包元数据 | `package.json` → `"license": "Apache-2.0"`、`"files"` 含 `LICENSE`、`NOTICE`、`schema`、`FORMAT.md`、`FORMAT-v3.md`、`API.md` | npm 包随附 LICENSE 与 NOTICE |
| 源码头 | `grep -rn "Copyright\|SPDX\|Licensed under" src/` → **0 命中** | src/ 28 个文件**无任何许可证头**；许可只存在于仓库根 |
| README 声明 | `README.md:192-193` | "The code is under the Apache License 2.0 (LICENSE) (see also NOTICE). … You may keep the LivLiv name and logo in your own versions, as long as they don't claim to be the official one." |

**对宿主（鲸屿）的义务**（Apache-2.0 §4，结合上表）：
- 再分发（随鲸屿安装包/仓库分发 `@livliv-dev/player` 或其 dist）必须：① 附许可证副本（`LICENSE`）；② **保留 `NOTICE` 文件内所有署名声明**（即 "Copyright 2026 LivLiv … This product includes software developed by LivLiv"），NOTICE 第 5-7 行对 characters/ 的排除声明也应原样保留；③ 修改过的文件要带显著更改说明；④ 衍生作品若含其 NOTICE，须随分发携带。
- 落地建议：在 `docs/THIRD_PARTY_NOTICES.md`（Gate 2 校验对象）新增 `@livliv-dev/player@0.6.1` 条目，登记来源 commit、许可证、NOTICE 原文、用途（实时二维渲染后端）。
- **商标/名称**：README 明确允许保留 LivLiv 名称与 logo 但不得自称官方（`README.md:193`）；鲸屿应在 UI 与文档中以"第三方 SDK"表述，不用其 logo 作品牌。
- **水印义务**：每个样本 `model.json` 的 `meta.watermark` 为 `{"kind":"livliv","center":false}`（23/23），SDK 会**在画布内绘制 LivLiv 角标**且"has no switch to hide it"（API.md「The mark」节）。使用 SDK 即合规；若绕开 SDK 自绘则违反许可。

### 2.2 `characters/LICENSE.md`（LivLiv 精选角色许可 v1.1，2026-11-16）逐条归纳

> 适用范围（LICENSE.md:5）：**除 Kujira(p01)、Kujira Q(p02)、Pen(p03) 外**的精选角色；由 LivLiv 团队"借助 AI 制作"；LivLiv 保留未授出的权利；代码另有许可。

| 维度 | 条款（LICENSE.md 行号） | 归纳 |
| --- | --- | --- |
| **可以** | 9-14 行 | ① 在 LivLiv Stage/Player **或其他软件**里免费使用：个人直播、视频、演示、学习、**测试、研究、开源项目**；② **以个人身份商用**：平台收入（广告分成/打赏/会员）、商单带货、付费内容、放进自己出售的游戏/应用里作为作品一部分发布；③ 为自己使用而修改（换色、调参）；④ **仅**随 LivLiv Stage/Player 仓库或其分支**原样分发**并附本许可 |
| **署名** | 16 行 | "使用时请署名，比如在简介或画面上写「角色：LivLiv（livliv.ai）」；**商用时必须署名**" |
| **不可以** | 20-24 行 | ① 直接卖角色素材：出售/单独分发精选角色或其贴图（含修改版）、做周边出售；② **公司或组织商用**：广告、推广产品、收费应用/服务——"需要的话请先写邮件取得同意"（admin@livliv.ai）；③ 注册为商标或声称独有；④ **拿精选角色去训练或微调 AI 模型，或用来生成别的角色**；⑤ 色情、暴力、歧视、诈骗、政治宣传内容 |
| **吉祥物附加** | 28-33 行 | Nana（d03、d03ft）是 LivLiv 吉祥物：不得当作自己/其他产品/服务/品牌的形象或吉祥物；不得暗示 LivLiv 认可/赞助 |
| **其他** | 37 行 | 按"现状"提供无保证；**违反即自动终止**；LivLiv、角色名字与形象不在任何开源许可范围内；可发布新版许可，已获角色可按原版或之后任一版使用 |

**对鲸屿的直接含义**（有依据的判断）：
- "测试、研究、开源项目"明确允许 → **首期 PoC 本地加载测试不违约**。
- "放进你自己出售的游戏或应用里一起发布"仅限**个人身份**商用；鲸屿若以**公司/组织**身份商业化则须邮件许可——鲸屿当前主体身份仓库内**未见明示**（GitHub 个人账号 jiaiqi），**需 Owner 确认**。
- 分发条款只允许"随 LivLiv 仓库/分支原样分发" → **鲸屿不是其分支，不能把 characters/ 放进鲸屿仓库或随包分发**；测试模型应放在 gitignore 的本地目录或 E2E 夹具目录外。
- "拿来生成别的角色"被禁 → **不得用样本角色做小星的图像输入/垫图/风格参考生成**（与 `docs/REFERENCE-dsh-pet.md` 对大肥鱼素材的结论同构）。

### 2.3 `characters/CREDITS.md`：三个第三方角色的来源与条款

| 角色 | 来源（CREDITS.md 行号） | 条款 | `model.json` 核实 |
| --- | --- | --- | --- |
| **Kujira (p01)**、**Kujira Q (p02)** | 基于社区角色「鲸鱼娘」：原创角色**溟月，作者上善无形**（bilibili opus 1231977657712771073）；**女仆设计，作者 ZipZipPipe**（BV1tE9XBbErS）（CREDITS.md:7-15）。LivLiv 借助 AI 根据两张现成图片做成分层绑定模型 | **CC BY-NC-SA 4.0**，"不适用于 LivLiv 精选角色许可"（CREDITS.md:13）；署名格式「Kujira：上善无形、ZipZipPipe（CC BY-NC-SA 4.0）；模型：LivLiv」（CREDITS.md:15）；"非官方社区角色，与 DeepSeek 无关" | `p01/model.json` `meta.license.id = "CC-BY-NC-SA-4.0"`，`meta.author.name = "上善无形, ZipZipPipe"`；p02 同 |
| **Pen (p03)** | 基于粉丝角色「咕咕嘎嘎」(Gugu Gaga penguin)，由**贱兔死顺盖**根据《明日方舟：终末地》（**鹰角网络**）里的管理员创作；另参考一张标 "GUGA" 的手办照片，**制作者不明**（CREDITS.md:19-23） | **"Apache 许可和 LivLiv 精选角色许可都不适用于 Pen。LivLiv 对这个角色不持有任何权利，也不授予任何权利。"**（CREDITS.md:23）；持权者可邮件要求署名或移除 | `p03/model.json` `meta.license.id = "LicenseRef-Third-Party-Character"`，`text`："Not under the Apache License or the LivLiv Featured Characters License. LivLiv holds no rights in this character and grants none" |

**★ 跨档案对照**：Kujira/Kujira Q 的角色血缘与 dsh-pet 的「大肥鱼（DeepSeek 鲸鱼娘）」**完全同源**——`docs/REFERENCE-dsh-pet.md` §1 记"原型溟月 @上善无形，DeepSeek 女仆版设计 @ZipZipPipe，CC BY-NC-SA 4.0"。鲸屿对该形象的全部 NC 结论直接适用；且 `index.json:54-59` 把 p01/p02 的 `credit` 字段写死，smoke 测试断言其 license id 必须是 `CC-BY-NC-SA-4.0`（`smoke.mjs:184`），上游自己也把它们与其他样本隔离。

### 2.4 23 个样本角色清单（`node -e` 解析全部 `model.json`，2026-11-30）

| 分组 | id | 许可 id | 备注 |
| --- | --- | --- | --- |
| 精选（半身 1024×1536） | char06 Aoi、char07 Sora、d01 Yui、d02 Leo、k01 Sena、k02 Elio、s01 Hana、v01 Aster、v03 Mira、v04 Kai、v05 Lilith、v06 Usa、v07 Stella、w01 Max（**14 个**） | `LicenseRef-LivLiv-Samples` | k02 有 2 条 chains，其余 0 |
| 精选 · **Nana 吉祥物** | d03（23 层，0 链）、**d03ft（47 层、22 条链、全仓唯一 keyforms.json 3.1 MB）** | `LicenseRef-LivLiv-Samples` | 受 §2.2「吉祥物」附加限制；d03ft 是测试 keyform+链物理的**唯一样本** |
| 精选 · 全身（1536×3072，`requires:["full_body"]`，`rig.lattice:12`） | f05 Tsubaki、f06 Neve、f07 Juno、f08 Viola（4 个） | `LicenseRef-LivLiv-Samples` | `anchors.body` 全 13 点 + `ground_y`≈3000 + `hem_y`（f05/f06） |
| 第三方 | p01 Kujira、p02 Kujira Q | `CC-BY-NC-SA-4.0` | 同「大肥鱼」血缘 |
| 第三方 | p03 Pen | `LicenseRef-Third-Party-Character` | **无授权** |

### 2.5 判定：首期测试模型在鲸屿红线（AGENTS.md §2.2）下

| 候选 | 判定 | 依据 |
| --- | --- | --- |
| 14 个普通精选（半身）+ 4 个全身（f05–f08） | **可用（仅本地测试）**：登记 `licenseScope: "DEV_ONLY_NON_COMMERCIAL"`，不进仓库、不随包、不做出图输入、不用于产品品牌形象 | LICENSE.md:9（"测试、研究、开源项目"免费）；`docs/v2/OPEN-SOURCE.md` §四.3（非商用测试素材仅限本地开发测试）；AGENTS.md §2.2「素材须标 DEV_ONLY_NON_COMMERCIAL」 |
| d03 / d03ft（Nana） | **可用（仅本地测试），但禁止作为鲸屿形象/吉祥物** | LICENSE.md:28-33 |
| p01 / p02（Kujira） | **可用（仅本地测试）**，与 dsh-pet 大肥鱼同等 NC 对待；署名「上善无形、ZipZipPipe (CC BY-NC-SA 4.0)」 | CREDITS.md:13-15；`REFERENCE-dsh-pet.md` §1 |
| p03（Pen） | **不可用**：无任何授权 + 衍生自鹰角网络 IP；建议 E2E 夹具显式排除 | CREDITS.md:23；p03 `model.json` license text |
| 任何样本 | **不可**进鲸屿 Git 仓库 / 安装包 / 公开直播画面 | LICENSE.md:14（分发仅限 LivLiv 仓库或其分支）；任务书 §13「不得放宽 NC 角色公开直播限制」 |
| 从 livliv.ai 自导出的小星模型（`LicenseRef-LivLiv-Terms`） | **需 Owner 决定**：条款在 livliv.ai/terms（本轮未抓取，UNVERIFIED）；免费计划带 LivLiv 水印（FORMAT.md §3） | FORMAT.md §3 |

**需 Owner 决定（一次性打包）**：① 鲸屿商业化主体是个人还是公司/组织（决定样本与未来导出模型能否商用，LICENSE.md:21）；② 是否接受"测试模型本地使用、不随包"的边界，或改为向 LivLiv 申请书面许可；③ 小星生产路线是否走 livliv.ai 导出（`LicenseRef-LivLiv-Terms`，需读 terms）还是自研/其他路线（任务书 §17 冻结中，本轮只登记不执行）。

## 3. 实际实现机制（逐能力表）

> 证据等级：**一手代码** = 本轮读到的 src 实现；**上游测试** = test/ 自带（headless SwiftShader，鲸屿未复跑）；**[DOC-ONLY]** = 仅 README/API/注释声明。

| 能力 | 文件:行号 | 机制 | 测试/证据等级 | 已知缺陷 |
| --- | --- | --- | --- | --- |
| **渲染路径** | `src/runtime/puppet.ts:308-321`（VS/FS）、`:701`（`getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true, preserveDrawingBuffer: true, stencil: true })`）、`:519`（`class Puppet`） | **裸 WebGL2，自写 GLSL 300 es**，无 Three.js；VS 仅做 `uView` 仿射；FS 三模式（0 普通层 / 1 把眼白 alpha 写入遮罩纹理 / 2 虹膜 × 遮罩 `texelFetch`）。`Mark`（水印）有独立微型程序 `src/mark.ts:10-14` | 一手代码；上游 smoke `gl.getError()===0`（`smoke.mjs:184`） | `preserveDrawingBuffer:true` 有性能代价（未量化）；无 Three.js 意味着无现成 3D/后期链 |
| **网格构建** | `puppet.ts:1022-1023`（"every layer's vertices sit on ONE global lattice" `cell = latticeOf(model)`）、`:1026`（`alphaGrid` 占用）、`:1040-1041`（`idx.push(a, b, d, b, e, d)` 每格 2 三角）、`:1180-1191`（VAO + position DYNAMIC + uv STATIC + index Uint32）；`format.ts:53-56`（`latticeCell = max(6, round(max(w,h)/128))`，`rig.lattice` 6–256 可覆盖） | **全模型一张格点**，每层按包围盒取格、按 alpha 占用决定是否生成三角形；UV 归一化到层框，越界采透明 pad；每顶点预算权重（头/物理 1/2/摆动/贴合/眉/下颌/颈/扭转，`puppet.ts:1044-1052`）在 build 时一次算好 | 一手代码；`fuzz.test.ts:164-174`（顶点预算计数）、`smoke runWideFace` | 格点是规则网格，不是轮廓自适应网格（psd2live 的 AdaptiveMesh 那类）；`LIMITS.vertices = 2^21`（`format.ts:44`） |
| **顶点变形（CPU/GPU）** | `puppet.ts:1757`（`private deform()`）、`:1739-1753`（`update(dt)` 末尾 `if (mesh) this.deform()`）、`:1926-1930`（`drawLayer` 每帧 `gl.bufferSubData(ARRAY_BUFFER, 0, L.out)`，`uploaded` 标记只上传一次/帧） | **CPU**：JS 逐顶点写入 `Float32Array out`，再上传 GPU；GPU 只做仿射 + 采样 | 一手代码；上游 smoke 帧间差断言（`smoke.html:32-43`） | 大模型 CPU 变形成本随顶点数线性增长（LIMITS 注释称"最重模型 46 000/40 000 顶点" `format.ts:42`）；无 GPU 蒙皮 |
| **遮罩（mask）** | stencil：`puppet.ts:1960-1969`（虹膜：眼白 `stencilFunc(ALWAYS,1)` `stencilOp(REPLACE)` 后 `drawLayer(eye, eye.mask, 1, undefined, 0.5)`，再 `stencilFunc(EQUAL,1)` 画虹膜）、`:2177-2208`（普通层带 `mask` 与父层 `stencilRef`）；遮罩纹理：FS `uMode==1/2`（`:313-321`），`uSoft` 软边、`uMaskOff/uMaskSel` 多眼复用一张纹理 | **双机制**：① stencil 裁剪（硬边 0.5 cut）；② 把眼白 alpha 渲进遮罩纹理，虹膜片元乘以对应纹素（软边、多通道打包） | 一手代码；上游 smoke「loaded while canvas has no size」修复用例（CHANGELOG 0.6.1） | 0.6.1 刚修的缺陷：画布无尺寸时遮罩建为 0 尺寸导致虹膜消失（CHANGELOG.md 0.6.1 "Fixed"） |
| **链式物理（chain/pendulum）** | `puppet.ts:1324-1363`（`stepChains`：**Verlet**，`nx = p + (p - q) * damp + f*dt²`，根钉死，段长约束 `C.len[j]`，`limit` 约束，根加速度 `C.acc` 投掷 `d.drive`，风 `sin(wt)+0.4sin(1.7wt)`，表情 `bias`）；头发两段弹簧 `rig.hair.front/back = [k1,c1,gain,k2,c2]`（`d03ft` 样本 `[140,11,0.022,70,7]`）；长发摆 `SWAY` 钟摆 `:390-419`、`stepSway :400,1680`；子步 `:1747` `Math.ceil(dt/(1/120))` | 三个层次：rig 级两段弹簧（ bangs/long hair）→ 绳链（`rig.chains`，d03ft 22 条：双马尾、呆毛、刘海 7 段等）→ 长发整体钟摆。全部在 `update()` 内按 1/120 s 子步推进 | 一手代码；`sway.test.ts`（纯函数 20 例）、`motion.test.ts`、smoke `runSway` | 无 GPU 并行；链数上限 64（`format.ts:37`） |
| **参数系统** | `src/runtime/params.ts:4-11`（**15 个固定参数**：angleX/Y/Z ±30、eyeLOpen/ROpen 0–1、eyeBallX/Y ±1、browLY/RY ±1、mouthOpen 0–1、smile 0–1、vowel ±1、bodyX/Z ±10、breath 0–1）、`:13-17`（默认）、`:19-24`（`PARAM_RANGES`）；叠加：`base.ts:77-96`（`Frame.add(offsets)` 带 clamp）、`base.ts:98-104`（`Driver.order` 排序，面捕 -10 / 自定义 0 / 口型 10）、`follow.ts:10`（`IDLE_KEYS`：闲时**覆盖**这些键，smile 取 max）；响应曲线 `src/profile.ts:49-80`（`TrackingFilter.apply`：input→output 线性/幂曲线、指数平滑，在一切之后作用于最终姿态）；嘴帧阈值 `puppet.ts:328-333`（`MOUTH_AT=[0.12,0.5]`，迟滞 0.04，最短保持 55 ms，`VOWEL_IN/OUT=0.65/0.35`） | **无 id 动态注册**——参数集是编译期常量，不是 Live2D 式可扩展参数表；绑定全在渲染器内按 group/role/anchors 计算；`tuning` 13 项为全局增益（`setTuning` `base.ts:346`） | 一手代码；`model.test.ts:9-23`（范围/默认）、`profile.test.ts`、`blink.test.ts`、`tuning.test.ts` | 参数 id 固定 → 鲸屿契约若需 gaze/priority/weight 等语义须在**契约层**而非 SDK 层表达 |
| **全身锚点** | `src/runtime/fullbody.ts:18-27`（`BodyAnchors`：hip_l/r、ankle_l/r 必需，knee/shoulder/elbow/wrist/neck 可选，`ground_y`，`hem_y/hem_x`）、`:29-31`（`BODY_POINTS`/`BODY_NEEDS=4`）、`:36-56`（常量：`FB_ANKLE=0.5` 踝部侧摆、`FB_GAIN=0.7`、`FB_WAIST=0.5` 腰带、`FB_HIP_*` 臀部弹簧、`FB_HEM_*` 裙摆弹簧）、`:69-80`（`fullBody()` 求髋中点/踝高/脸宽）、`:86-98`（`Fit='frame'|'whole'|'knee'`、`fitBox`）；执行 `puppet.ts:1633`（`setMove(x, s, talkHop, actY, camY)`：脚不离地、下蹲、说话点头的上身 dip） | 上半身在腰带以上整体转动，整身绕踝摆动，臀经弹簧跟随并自重偏移，裙摆滞后；**无膝盖弯曲、无身体捕捉**（文件头注释 1-8 行） | 一手代码；`format.test.ts:63-107`、smoke `runFullBody`（feet stay、shots、pose、replayed exactly） | 腿是直线；手臂"按高度跟随身体"；f07/f08 无 `hem_y` |
| **注视目标（tracking.ts）** | 面捕：`src/runtime/tracking.ts:92-243`（`FaceTracker`：MediaPipe Face Landmarker `detectForVideo :227`，4×4 矩阵 → yaw/pitch/roll `:265-275`，blendshapes → 眼/嘴/视线/眉/笑 `:279-320`，**9 个 OneEuro 滤波器** `:151-153`，自动校准 `setZero` 中位数，localStorage 记忆 `:335-345`，`LOST_AFTER=0.4 s`）；驱动 `src/tracking.ts:96-131`（`startFaceTracking` 返回 `Driver{order:-10}`，0.3 s 淡入/0.5 s 淡出，`follow` 把位移变成 move）；指针注视：`follow.ts:66-88`（`pointer`/`lookAt`，`held` 时忽略指针）、`idle.ts:145`（`pointAt`：眼睛领先、头最多 ~13°、静止 1.2 s 微笑）；虹膜位移 = `eyeBallX/Y × layer.range`，被眼白 stencil 裁剪 | 两套注视源：摄像头面捕（可选子入口）与鼠标指针（核心） | 一手代码；`tracking.test.ts`（矩阵→角度数值回归）、`motion.test.ts:96-120`（指针）、`profile.test.ts` | MediaPipe 向 Google 发统计（API.md「With no third party」）；主线程推理 14–16 ms/次（tracking.ts:116-118 注释 [DOC-ONLY]） |
| **自然呼吸（idle）** | `src/runtime/idle.ts:36-41`（值噪声 + fbm，非正弦）、`:7`（呼吸不均匀：吸 40% 呼 48% 停顿，周期 3.2–4.6 s）、`:8`（1/6 双眨）、`:60-95`（`IDLE_MOVES`：glance/lookAround/sway/think/lookDown 多轨关键帧）、`:99-121`（`IdleStyle`/`IDLE_STYLE`，`prefers-reduced-motion` 时 `moves=0` `follow.ts:30`）、`:154-158`（`LivelyIdle`：`nextBlink`、`blinkRate`、`blinkHold`）；接线 `follow.ts:20-92`（`Idle.apply` 每帧覆盖 `IDLE_KEYS`，`resume` 0.4 s 缓入，`shown` 回写头位）；眨眼交接 `params.ts:34-50`（`eyeFade` 在 0.06→0.03 处阶跃、`BLINK_HOLD=35 ms`、`blinkOpen` 75/120 ms） | 头/身目标在值噪声上漫游 + 阻尼弹簧跟随；10–20 s 无事时插一个小动作；呼吸独立轨道 | 一手代码；`blink.test.ts`（无 GPU 曲线）、`idle-start.test.ts`、`motion.test.ts:66-78`；smoke `runBlinkSwitch` | 闲时覆盖 12 个键 → 宿主直接写 `params.angleX` 等在 idle 开启时无效（API.md 明示） |
| **短动作（actions）** | `src/runtime/actions.ts:8`（`ActionId = 'nod'|'shake'|'tilt'|'hop'|'shy'|'away'`）、`:12`（时长 nod .95/shake 1.05/tilt 1.8/hop .65/shy 2.4 s）、`:13`（包络：0.18 s 平滑进、末 0.22 s 出）、`:17-36`（`curve()` **解析正弦曲线**，`grounded` 时 hop 落地有 dip）、`:38`（`AWAY` 姿态）、`:41-80`（`ActionPlayer`：`play()` 同 id 再按 → 旧实例 `out=0` 0.15 s 淡出；`update()` **偏移相加** `o[k] += v*f`，`y` 累加；`awayW` 以 2.2/4 速率缓动）；`base.ts:462-468`（`act('away')` 抛 TypeError → `setAway`） | **动作定义格式 = 代码内硬编码曲线**，无 JSON 动作库、无关键帧文件；叠加规则 = 参数偏移线性求和 × strength（0–1），重按不跳变 | 一手代码；`motion.test.ts:24-63`（scale/ends/away） | 仅 5 个动作；不可扩展（加动作需改 SDK 源码）；无优先级/中断语义（鲸屿 §10 契约需自建） |
| **语音口型** | **TTS 路径** `src/runtime/speech.ts`：`:88`（`enqueue` URL/Response/Blob）、`:274`（`decodeAudioData`）或 `:280`（流式 WAV PCM 解析，保留原采样率 CHANGELOG 0.4 #6）、`:202-203`（分块 `envelope`）、`:352-355`（**一阶低通 1500 Hz − 低通 150 Hz = 语音带 RMS**）、`vowel.ts:86-105`（`vowelTrack`：Blackman 窗 ~21 ms FFT `:52`，逐帧 `VowelCue.push`）、`:147`（`heardTime` 按 `AudioContext.currentTime` 对齐"听到"时刻）、`:123-126`（`read()`/`vowel()` 每帧读）、`:25,192-197`（`ClipHooks onStart/onEnd/onFail`，`stop()` 对未完句子触发 `onFail :108-119`）；**元音 cue** `vowel.ts:10-14`（`back = dB(300–900/1800–3500)`，`close = dB(250–650/650–1300)`，相对说话人自身基线 `PRIOR=15 dB`，35 ms 平滑）；**实时路径** `src/runtime/voice.ts:46-48`（带通 650 Hz Q .55 + 全谱 analyser fftSize 1024）、`:75-93`（RMS、噪声底 `floor` 快降慢升、`gate=floor×2.2`、`peak` 衰减、起 30/s 落 14/s、同一 `VowelCue`）；嘴帧选择 `puppet.ts:328-333`；说话身体动作 `src/runtime/talk.ts:15,59-120`（音节起检测 RISE/ONSET/FALL、点头弹簧、眉挑、停顿眨眼、可选 bounce） | **RMS 包络 + 两频带比值元音 cue**，不是音素/ viseme 分类；TTS 是"解码后离线算包络、按播放时钟读"，麦克风是"实时 analyser" | 一手代码；`motion.test.ts:139-158`（包络闭/开、元音在静音为 0）；smoke `runSpeechRate`、`runStagePlayback`（streamed hooks、取消） | "50 个合成元音、10 个 ja/zh 嗓音"的准确率声明**仅注释**（vowel.ts:6）[DOC-ONLY]，仓库无数据/无测试；辅音（s/sh/f）只靠带通压低；无声母/韵母区分 |
| **姿态快照** | `src/base.ts:54-70`（`PlaybackPose = { params, move:{x,y,s}, expr: Record<id,weight>, view }`，全身另有 `crouch/dip/talk`）、`:518`（`getPose()` 上一帧最终姿态副本）、`:216,552,621`（`onFrame` 每帧回调）、`:527-550`（`renderPose(pose, dt=0, size?)`：暂停态按给定尺寸重绘，**不跑 idle/driver/action/profile**，`dt` 推进弹簧）、`:511`（`snapshot()` PNG data URL，`puppet.ts:2302`） | 序列化 = 普通可 JSON 对象（API.md "safe to keep or send as JSON"）；**无会话 id / 序列号 / 模型版本 / 时钟字段** | 一手代码；`playback.test.ts`（无 GPU 契约）、smoke `runStagePlayback`（640×960、pixel[1]>200） | 用于 OBS 投影时鲸屿必须在外层契约补 sessionId/seq/单调时钟/assetVersion/generation（任务书 §13） |
| **模型格式** | `FORMAT.md`（v4.2 全文）+ `schema/livliv-model-v4.json`（Draft 2020-12，`additionalProperties:false` + `^x-` 扩展位；required `format, version, name, meta, canvas, anchors, layers`；`$defs` 18 个；`anchors` 必需 `head, face, neck_y, top_y, bottom_y, hair_root_y`；`layer.group` 六值枚举、`role` 正则枚举、`rig.chains` ≤64、`rig.lattice` 6–256、`tuning` 13 项 0–10）+ `schema/livliv-keyforms-v1.json`（`keys[]` 每键按组给 base64 int16 位移场，`interp:"hermite"`）；读取 `format.ts:66-88`（v3 `livemaker-puppet`/无 format → 原样读；v4 → 降级到运行时 `ModelDef`；`newer-format`/`missing-feature` 拒绝）、`:90-215`（`LIMITS` 校验，顶点/蒙皮预算在 build 前按包围盒计数 `:209-211`）；ZIP `zip.ts:12`（`ZIP_LIMITS` 2048 项/256 MB/model.json 4 MB/keyforms 32 MB）、`:37-101`（手写 central directory 解析，stored + deflate-raw，拒加密/ZIP64/越界路径/重复名）；`files.ts:44`（`modelFiles` 便携导出） | 包 = 文件夹或 `.livliv` ZIP（`model.json` + `textures/*.webp` + 可选 `keyforms.json`/`avatar`/`cover`/`preview`）；**v3→v4 差异**见 `FORMAT-v3.md` 表：改 format 名、`meta/files/requires` 新增、`watermark` 从字符串变对象、`keyforms` 顶层字段移入 `files`、`profile.class.input` 展平、`tuning` 驼峰→蛇形、`expressions[].label` 字符串→多语言、`texture` 真实路径（v3 `.png` + `webp:true` 双写）、`param`→`expression`、`visemes` 必填；**v3 玩家不读的字段**（`params`、`tex`、`rig_preset`、`rig_template`、`hair_motion`、`rig.front_depth/back_depth/bust`、`anchors.chin_y`、`expressions[].instruction/preview`、`profile.class` 其余、手绑层 `pin/field/root/band`）——这些是 **v3→v4 迁移的损失项**（玩家本来也不读） | 一手代码；`format.test.ts`（182 行）、`fuzz.test.ts`（2000 变异 + 600 损坏包）、`zip.test.ts`（含 macOS ditto）、`characters.test.ts`（23 包完整性）；smoke v3 vs v4 像素差 < 0.0005（`smoke.mjs:197`） | **格式开放，生产端闭源**：无导出器/编辑器；`.livliv` 不入库（`.gitignore`）；`FORMAT.md §8` 对未知 `group` 拒绝但对未知 `role` 当普通层 |
| **资源释放（dispose/destroy）** | `puppet.ts:975-1021`（`dispose()`：删纹理/缓冲/VAO/程序，清 model）；`base.ts:560-563`（`dispose({release})`）、`:566-577`（`stop()`：置 `disposed`、中止进行中 load（`AbortError`）、移除监听、`drivers.splice(0).dispose()`、`onFrame=undefined`）；`index.ts:212`（`puppet.dispose(); mark.dispose(); gl.deleteProgram`）；`release.ts:15-28`（`releaseCanvas`：下一任务 `WEBGL_lose_context.loseContext()`，避免 React StrictMode 同任务 unmount/mount 误杀）、`:30-34`（`claimCanvas`：已释放画布再建 Player 抛 `released`）；上下文丢失 `base.ts:281`（`webglcontextlost`）、`:214`（`onContextLost` 回调一次 `:636`）、`:325`（`contextLost` getter）、`:391`（load 拒绝 `context-lost`）；**失败保旧**：`index.ts:128-170`（新 load 失败或被替换 → 旧模型原样保留） | 两段式：`dispose()` 释放 GPU 资源但画布保留上下文可复用；`dispose({release:true})` 彻底放弃上下文（画布作废） | 一手代码；smoke `runLifecycle`（`freed >= made` `smoke.mjs:389`、3 次 load 后 GPU 残留 ≤0）、`runContext`（lost 告知一次、release 下一任务生效、40 进 1 留）、react.html StrictMode | Safari 拿不回已释放上下文（API.md「Canvases and contexts」[DOC-ONLY]）；鲸屿快速切角色需复用画布而非 release |

## 4. SDK 消费面与依赖真相

### 4.1 宿主最少要调的 API（从 `src/index.ts` 导出 + `example/index.html:12-26` 归纳）

| 步骤 | API | 出处 |
| --- | --- | --- |
| ① 能力探测 | `Player.isSupported(): boolean` | `src/index.ts:63` |
| ② 构造 | `new Player(canvas, { idle, followPointer, maxPixelRatio, autoplay, renderWhenHidden, parameterProfile, lang })` | `index.ts:56,69`；选项 `src/base.ts:24-43` |
| ③ 加载 | `await player.load(source: string\|URL\|Blob\|FileList\|Iterable<File>\|Map<string,Blob>\|Record<string,Blob>, { signal, onProgress, continueMotion, poster }): Promise<ModelInfo>`（新 load 替换旧 load，被替换者 `AbortError`；失败保旧） | `index.ts:28,128-170`；`base.ts:121-137` |
| ④ 逐帧驱动 | `player.params.mouthOpen / vowel / smile`（宿主专属三键，API.md「params」）；`setExpression(id\|null, weight)`、`act(id, strength)`、`setAway(bool)`、`lookAt(x,y\|null)`、`blink()` | `base.ts:453,462,468,472,477` |
| ⑤ 扩展 | `player.use({ order, update(frame, host), dispose }) → remove()`（`frame.params/dt/time/tracked/add()/move/talk/grounded`） | `base.ts:77-114,481-487` |
| ⑥ 录制/投影 | `getPose()`、`onFrame`、`renderPose(pose, dt, size)`、`snapshot()` | `base.ts:216,511,518,527` |
| ⑦ 释放 | `dispose({ release?: boolean })` | `base.ts:560` |
| 可选子入口 | `@livliv-dev/player/voice`：`createSpeech(player)`、`startLipSync(player, source)`；`/tracking`：`startFaceTracking(player, opts)`、`preloadFaceModel`；`/body` + `/png` + `/vrm`：`BodyPlayer`、`PngBody`、`VrmBody`；`/runtime`：`Puppet` 等（**明示不在兼容承诺内，须锁死版本**） | `src/voice.ts:80,91`；`src/tracking.ts:71,96`；`src/body.ts:72`；`src/png.ts:20`；`src/vrm.ts:51`；`src/runtime.ts:1-7` |

**最小集 = 4 个调用**：`isSupported → new Player → load → dispose`，其余按需。`example/index.html` 全文 26 行即为该最小集 + 点击切表情。

### 4.2 运行时依赖逐项核实（`grep` src/）

| 包 | package.json 位置 | src/ 真实 import 位置 | 结论 |
| --- | --- | --- | --- |
| `three` | devDependencies `0.186.0`；peerDependencies `>=0.170.0`（optional） | **仅** `src/vrm.ts:9`（`import type * as T`，类型）、`:92`（`await import('three')`，运行时动态）、`:219`（`new THREE.WebGLRenderer`） | **可选**。核心 `index.ts` 的 import 图（`index.ts:5-13 → base.ts:8-16 → puppet.ts:19-24 / follow.ts:5-7 / files.ts:1-5 / mark.ts:5`）**不触及 three** |
| `@pixiv/three-vrm` | dev `3.5.5`；peer `^3.5.5`（optional） | **仅** `src/vrm.ts:92,280`（动态 `import`） | **可选**，仅 `/vrm` 入口 |
| `@mediapipe/tasks-vision` | dev `1.1.1`；peer `1.1.1`（optional，**精确版**） | **仅** `src/runtime/tracking.ts:6-7`（类型）、`:42`（`await import('@mediapipe/tasks-vision')`）；该文件被 `src/tracking.ts`（`/tracking` 入口）与 `src/runtime.ts` 引用 | **可选**，仅 `/tracking` 与 `/runtime` 入口；运行时 `V='1.1.1'` 与 wasm URL 绑定（`tracking.ts:13`） |
| `playwright-core` | dev `^1.64.1` | **仅** `test/smoke.mjs:14` | 测试专用 |
| `vite` / `typescript` / `@types/three` | dev | 构建专用 | — |
| `dependencies` | **不存在该字段** | — | 核心**零运行时依赖**（README.md:17、API.md:5 声明与 grep 一致） |

**vrm.ts 与 mediapipe 是核心还是可选？→ 都是可选**：`vite.config.ts:13-14` 把 7 个入口分开打包（`index / tracking / voice / body / png / vrm / runtime`），`:18` 把三者全部 `external`；不 import 对应子入口就不会加载。

### 4.3 作为 `@livliv-dev/player@0.6.1` 依赖接入的可行性（★ 任务书 §4「优先使用固定版本 SDK」）

| 检查项 | 事实 | 对鲸屿的含义 |
| --- | --- | --- |
| 包名/版本 | `"name": "@livliv-dev/player"`、`"version": "0.6.1"`、`VERSION='0.6.1'`（`index.ts:23`） | 锁死 `"@livliv-dev/player": "0.6.1"`（API.md 对 `/runtime` 入口明示"pin the exact version"） |
| 模块格式 | `"type": "module"`；`"main"/"module": "./dist/index.js"`；`"types": "./dist/types/src/index.d.ts"`；`exports` 仅 `import` + `types` 条件，**无 `require`**；vite `formats: ['es']`（`vite.config.ts:14`）、`target: 'es2022'`（`:11`） | **纯 ESM**。鲸屿渲染层由 esbuild 打成 **IIFE**（`apps/desktop-host/scripts/build.mjs:42-43` `platform:'browser', format:'iife'`），esbuild 可把 ESM npm 包静态打入 IIFE；动态 `import()` 仅出现在 vrm/tracking 子入口，核心不用 → 可行 |
| 宿主自带 three？ | peer `optional: true`；核心不 import | **不需要**（VRM 路线由鲸屿 ADR-005 自己的 V2-P3-07C 引入 three，与 LivLiv 无关） |
| 类型 | `tsconfig.build.json` `declaration + emitDeclarationOnly + stripInternal`，`rootDir: "."`；消费者在 `strict:true` + `skipLibCheck:false` 下以 node16/nodenext/bundler 三种 resolution 编译通过（`test/types.mjs:79-85`，CI `ci.yml:23`） | 鲸屿 `strict: true` 可直接消费；注意上游自身 `tsconfig.json` **未开 `strict`**（事实），类型面靠消费者测试兜底 |
| 目标浏览器 | Electron `^45.4.1`（`apps/desktop-host/package.json` devDependencies）→ Chromium 支持 WebGL2 与 ES2023；上游要求 "WebGL2 and ES2023"（API.md「Browser support」） | 兼容；上游**未在 Electron/WebView 测过**（API.md "not yet on phones or in in-app WebViews"）→ 鲸屿必须 [E2E-HOST] 实测 |
| 透明窗口 | `alpha:true, premultipliedAlpha:true, antialias:true`（`puppet.ts:701`） | 画布透明可行，但需配合 Electron `transparent: true` BrowserWindow 与现有 alpha 探针（`pet-stage/main.ts:1316-1319`）实测边缘（任务书 §19「透明边缘」） |
| 体积 | API.md:5 "~110 KB minified, ~44 KB gzipped" vs README.md:17 "about 30 KB gzipped" **两处文档自相矛盾** [DOC-ONLY，未构建核实] | 以实际 `npm pack` 产物为准 |
| 构建要求 | 上游 CI Node 24（`ci.yml:18`），测试需 Node ≥22.18（README.md:178） | 鲸屿只消费 dist，不受影响 |
| 许可 | Apache-2.0 + NOTICE（§2.1） | 登记进 `THIRD_PARTY_NOTICES.md` |

**可行性结论（高置信）**：`@livliv-dev/player@0.6.1` **是**一个可被 Electron 渲染进程 import 的库（ESM、带 d.ts、核心零依赖、无 three 要求）；接入方式 = pnpm 依赖 + esbuild IIFE 打包 + 新建 `LivLivRenderer`。**不可行/未证的部分**：真实 GPU 像素、透明窗口边缘、context lost 恢复、双桌宠性能——全部待鲸屿 E2E/真机。

## 5. 测试与证据

### 5.1 Node 单测（`npm test`：`node --test test/*.test.ts`，`test/ts.mjs` 用 Node 22.18+ 类型剥离直接跑 TS；**全部无 GPU**）

| 文件 | 断言内容 | GPU? |
| --- | --- | --- |
| `anchors.test.ts`（39 行） | `projectedAnchor` 旋转/宽度按画布宽高比；`PngBody` 锚点跟随画面、`pixelated` 可热改 | 否 |
| `blink.test.ts`（98 行） | `eyeFade` 交接关=0.2→0.02、开=0.06→0.03；`blinkOpen` 旧曲线不变；`BLINK_HOLD` 下 60/30 fps 每次眨眼必有闭合帧；两个 idle 类默认不 hold | 否（头注释明言"What is drawn needs a GPU: not checked here"） |
| `characters.test.ts`（62 行） | 23 个角色均为完整 v4 包、带许可与 LivLiv 角标、表达式四语命名 | 否 |
| `files.test.ts`（88 行） | `modelFiles` 保留原 manifest/许可、拒缺失远端/越界路径、`x-*` 透传、abort 原因透传、`#?` 文件名 | 否 |
| `format.test.ts`（182 行） | v3 原样读、v4 降级、各类拒绝、全身 body/frame/lattice、13 项 tuning 透传、多语言标签 | 否 |
| `fuzz.test.ts`（214 行） | 2000 个随机变异 model.json 与 600 个损坏 ZIP 要么合法读要么抛 Error、不挂死；ZIP 炸弹、越界、ZIP64、加密拒绝；顶点/蒙皮/眉读取预算计数 | 否 |
| `idle-start.test.ts`（104 行） | idle 重开 0.4 s 缓入不跳；从未关闭则逐帧同旧；非数值输入不污染 | 否 |
| `model.test.ts`（67 行） | 15 参数范围含默认值、`defaultParams` 每次新对象、拒绝新格式/异格式、无 version 读作 v3、`rig.body.bust` 恒 0、`VERSION` 与 package.json 一致 | 否 |
| `motion.test.ts`（190 行） | 5 个动作缩放不改变时长且结束归零；away 缓入缓出；idle 眨眼/跟指针/在范围内；指针左右侧眼睛领先头 ≤13°；静止放手回看；`lookAt` 保持；说话静止/音节点头；包络静音闭合；元音静音为 0；OneEuro；合成面捕轨迹 24 s@30fps；角标每 5.5 s 眨、右下角 | 否 |
| `playback.test.ts`（100 行） | 用 `BodyPlayer` + 假 Body 验证 `renderPose` 精确尺寸、不重复跑 driver/action；`renderWhenHidden` 下持续出帧 | 否 |
| `profile.test.ts`（62 行） | 范围扩展/钳制/反转/带符号曲线中心；平滑随时间；序列化校验；运行中 tracker 换 profile 与 sample 暴露 | 否 |
| `rest.test.ts`（27 行） | `hairRestOf` 默认 1、0–1 钳制、非数取默认 | 否 |
| `sway.test.ts`（184 行） | 长发摆：滑块 0 恒 0、被投掷/限幅/自稳、强度线性、中途归零、24 与 60 fps 步进一致；按高度权重；身体覆盖场 blur/边缘/像素/框回退；悬挂单元跨发圈桥接；大脸有界；NaN 跳过 | 否 |
| `tracking.test.ts`（84 行） | MediaPipe 列主序矩阵 → roll/yaw/pitch 的数值回归（mirror 两态、校准中心、切换镜像） | 否 |
| `tuning.test.ts`（186 行） | `factor` 非数取 1；blink 率、mouth 增益、expr 增益逐帧读 host；`setTuning` 热改立即生效、undefined/null 回默认、错误调用不改；BodyPlayer 起点 1 且冻结副本 | 否 |
| `zip.test.ts`（112 行） | LivLiv 写法（stored 图 + deflated keyforms）、Finder 写法（包一层目录 + `__MACOSX`）、拒绝清单、macOS `ditto` 实包（若存在）、控制字符/`:` 路径 | 否 |
| `types.mjs`（150 行） | 消费者视角 d.ts 在三种 moduleResolution 下 strict 编译通过，`@ts-expect-error` 证明不是 `any` | 否 |

### 5.2 浏览器 smoke（`npm run test:browser`：`test/smoke.mjs` 689 行 + `smoke.html` 975 行 + `bodies.html` 473 行）

- **驱动**：playwright-core `chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', ...] })`（`smoke.mjs:166-167`）→ **headless Chromium 软件 WebGL2**；`test:engines` 另跑 firefox/webkit 小样本（`smoke.mjs:126-163`）。
- **像素断言方式（回答"有没有真的渲染出像素"）**：**有**，但不是 Playwright 截图（`grep screenshot test/smoke.mjs` → 0）。页内 `pixels()`：新建 2D 画布 `drawImage(canvas)` → `getImageData`（`smoke.html:17-22`，可行因 `preserveDrawingBuffer:true`）；`covered()` 统计 alpha>0 占比（`:24-29`）；`changed(a,b)` 统计 RGBA 任一通道差 > 8 的像素占比（`:32-43`）；另有 `gl.readPixels(100,100,1,1)`（`smoke.html:187`）、`bodies.html:439` 的单像素颜色断言。
- **关键断言**（`smoke.mjs`）：每个角色 `share > 0.05 && glError === 0 && watermark === 'LivLiv' && mark > 0.001 && outside < 0.0003 && noise < 0.0005` 且 license id 与 §2.4 一致（`:184`）；文件加载 share>0.05（`:189`）；`.livliv` 与文件夹像素差 < 0.0005 且 keyforms 数一致（`:193`）；v3 与 v4 像素差 < 0.0005（`:197`）；10 类恶意包被拒且旧角色保留（`:204-217`）；全身：三种 shot 头占比递减、脚底线像素 ±1、重放逐像素相同、离地 >3px（`:236-262`）；tuning/setTuning 像素级；`/runtime` 入口与 Player 同渲染器、`layersAt` 300+ 点、`meshes()`、`rgbaAt`（`:285-292`）；`continueMotion`；大脸 1 000 000 px；长发摆/贴合；隐藏加载 0×0 无 GL 错误；眨眼交接开关；构建中断旧角色逐值不变且 GPU 不变（`:326`）；150 个变异模型；连接中断一次/总是/404 的错误码；多 load 替换与进度单调；poster；context lost/release/40 进 1 留（`:371-386`）；dispose 时 `freed >= made`、驱动 disposed、麦克风 ended（`:389`）；PNGTuber 四图颜色与驱动；语音采样率；流式 hooks 与取消；VRM 微型夹具 0.x/1.0、Blender 导出、拒 Draco/大图/外链且**不发出外链请求**；示例页 cover→淡入、丢上下文提示、摄像头挂起提示、react StrictMode、`?model=` 外站拒绝、无 WebGL 时示例提示与 `new Player()` 抛错（`:660-688`）。
- **证据等级**：对 LivLiv 上游 = [E2E-HOST]（无头软渲染）；对鲸屿 = **参照实现**，须在 Electron + 真 GPU 重做（§9）。

### 5.3 example/ 能否在本机无 GPU 环境跑（只读判断）

| 页面 | 依赖 | 判断 |
| --- | --- | --- |
| `index.html` / `demo.html` / `gallery.html` | `../dist/index.js`（需先 `npm run build`）+ WebGL2 | 无 GPU 时 Chromium 可用 SwiftShader 跑（上游 CI 即如此）；需 Chromium 启动参数 `--use-angle=swiftshader --enable-unsafe-swiftshader`；无 WebGL 则页面提示（`loading.js:52-62 needWebGL`） |
| `camera.js`（被 demo/png/vrm 引） | `@mediapipe/tasks-vision` 子入口 + 摄像头或 `trace:'synth'` | 无摄像头可回退合成轨迹；无网络则 wasm/模型下载失败 |
| `vrm.html` | three + three-vrm 从 jsDelivr CDN（import map） | **无网络不可跑**（smoke 用本地 node_modules 路由替代，`smoke.mjs:598-601`） |
| `react.html` | React 19 从 esm.sh CDN | **无网络不可跑**（smoke 标 "skip"） |
| 共同 | `../characters/d03ft.livliv` 等 `.livliv` | **不在 git**（`.gitignore`），需 `npm run build` 的 `pack-characters.mjs` 生成；`loadWithFallback` 会回退到文件夹（`loading.js:82-89`） |

**结论**：无 GPU 可跑（软渲染），无网络只能跑 LivLiv 2D 页面且需先 build；**本轮均未执行**。

## 6. 鲸屿对应能力与重复建设风险

| LivLiv 机制 | 鲸屿现有对应（文件:行号） | 缺口 | 复用方式 |
| --- | --- | --- | --- |
| 实时网格变形渲染器（`puppet.ts:519`） | `packages/pet-renderer/src/types.ts:54-79`（`PetAvatarRenderer`：`load(manifest)/play(action)/onEnded/dispose`，**片段驱动**）；实现 `webm-renderer.ts`（双 `<video>`）、`spritesheet-renderer.ts`（canvas 2D）、`pose-skin.ts`（`<img>`）；`apps/desktop-host/src/renderer/pet-stage/main.ts:298,644-660`（按 `manifest.renderer` 三选一） | **鲸屿没有任何 WebGL 渲染器**；`stage-runtime.ts:193`（`Live2dStageAdapter`）、`:259`（`Vrm3dStageAdapter`）**只更新参数 Record，不渲染**，`realDeviceRenderVerified: false` 硬编码（`stage-runtime.ts:487`）——正是任务书 §8 警告的"参数状态实现 ≠ 真实渲染" | 新建 `LivLivRenderer`，但**不要硬套 `PetAvatarRenderer.play(action)`**（LivLiv 是连续参数流）；先立"实时表演契约"（任务书 §10）再实现；**禁止**把它注册成第 4 个 param-only StageAdapter 充数 |
| 15 参数系统（`params.ts:4-24`） | 契约只有 `LipSyncFrame{viseme, amplitude, rmsDb}`（`shared-protocol/src/voice.ts:141-151`）与 `EmbodimentKind`（`character.ts:289-296`）；`stage-runtime.ts:42-86` 已有 viseme→VRM/Live2D 映射 | 无 gaze/brow/angle/body/weight/priority/fadeIn-out/interruptibility 参数契约 | 契约先行：在 `shared-protocol` 新增实时参数驱动 schema，附 LivLive PARAM_RANGES ↔ Cubism Param* ↔ VRM BlendShape 三方映射表 |
| 语音口型（`speech.ts`/`voice.ts`/`vowel.ts`） | `packages/voice-runtime/src/lip-sync.ts:47-51`（`classifyViseme`：**预分析 WAV 的 RMS + 过零率** → 5 值 viseme）、`:124-134`；`performance.ts:535,718-720`（`lipFrames` 时间轴，停止归零） | 鲸屿是离线包络 + ZCR，LivLiv 是实时带通 + 频带比值元音；**两者都不是音素级** | 用 `player.use(driver)` 把 `LipSyncFrame` 映射为 `mouthOpen=amplitude`、`vowel: wide→+1 / round→−1 / 其他→0`；**不采用 LivLiv 的 `SpeechPlayer`**（鲸屿已有 TTS 播放 + AudioLease，双播放违反任务书 §12） |
| 自然呼吸/眨眼/视线（`idle.ts`、`follow.ts`） | `ambient-gate.ts:1-14`（纯函数放行门）、`webm-renderer.ts` 的 `pickAmbient`（`index.ts:5`）；全部是**片段级**闲时 | 无连续参数级闲时；无视线 | 开启 LivLive idle（`idle:true, followPointer:'page'`）；**闲时呼吸/眨眼不得计入 LLM 花活**（任务书 §11），在 `ambient-gate` 语义上保持"自然行为 ≠ 花活" |
| 短动作（`actions.ts:41-80`） | `action-runtime.ts:184,324,468`（`decideScriptCue/createScriptPlayer/handleScriptEnded`）、`ended.ts:1-11`（三条 ended 纪律） | 鲸屿是剧本/片段链；LivLive 是 5 个硬编码参数曲线 | `PetActionState` 子集 → `act(id, strength)`；表情 → `setExpression`（标准 id smile/shy/angry/sad）；`ended` 机制 LivLive 无对应（动作有固定时长 `DUR`，需鲸屿侧定时或 `onFrame` 观察 `busy`） |
| 全身锚点（`fullbody.ts`） | `shared-protocol/src/media.ts:422-457`（`Live2dAssetInspection`，`format: 'cubism-model3'\|'layered-2d-pack'\|'unknown'`）；`apps/desktop-host/src/main/character-studio-v2.ts:304-305,644`（质检） | 契约无身体锚点；**鲸屿没有 `.livliv` 生产者** | 若走 LivLive 路线，`anchors.body/frame/hair_bottom_y` 只能来自 livliv.ai 导出；自研 exporter 需实现姿态估计（OpenPose 式 13 点）+ 网格 + 道具链——属 RuiC-2D/psd2live 审计范围 |
| 链式物理（`puppet.ts:1326`） | `squash.ts:1-7`（阻尼振荡 Q 弹）、`pose-effects.ts:8`（SVG 动效） | 无头发/饰品物理 | 直接用 LivLive（d03ft 22 链为参照样本） |
| 注视/指针（`follow.ts:66-88`） | `pet-stage/main.ts:1937-1960`（`applyPatrolFlip` 镜像闸门）、`:1153-1196`（generation 事件过滤） | 无视线 | LivLive `lookAt(x,y)` 可接真实游戏事件目标（任务书 §14：表情/视线不能代替游戏结果） |
| 姿态快照（`base.ts:54-70`） | `packages/live-stream-hub/src/live-runtime.ts:501-519`（`updateStageOverlay` → `LiveObsStagePayload{sessionId,...}`） | LivLive pose **无 seq/时钟/模型版本** | 鲸屿侧包装：`{sessionId, characterId, seq, monotonicMs, assetVersion, generation, pose}`，陈旧丢弃（任务书 §13） |
| 资源释放/世代号（`base.ts:560-577`、`release.ts`） | `pet-stage/main.ts:641-669`（`manifestLoadSeq` 过期即 dispose，旧 renderer 在新 load 成功后才 dispose）、`ended.ts`（世代号丢弃迟到事件）、`webm-renderer.ts:127,151`（`devWatermark` 按 `licenseScope`） | 语义同构，LivLive 的"失败保旧 + replace-in-flight"与鲸屿一致 | 直接采用 LivLive 语义；NC 测试模型仍走鲸屿 `DEV_ONLY_NON_COMMERCIAL` 台账 + dev badge，**LivLive 自带角标不能替代鲸屿台账** |
| 模型格式/资产登记（`format.ts:66`、`zip.ts`） | `apps/desktop-host/src/main/asset-registry-v2.ts:9,392,742`（`evaluateAssetDistributionPolicy`、`registerVersion`、商用清源导出）；`media.ts:466-490`（`LicenseDistributionCheck{licenseScope: DEV_ONLY\|COMMERCIAL_READY\|REVIEW_REQUIRED, attributionRequired}`、`Asset2dStudioPackage.kind` 枚举） | 无 `livliv-model` 格式探测；无 `LicenseRef-LivLiv-Samples`/`CC-BY-NC-SA-4.0`/`LicenseRef-Third-Party-Character` 许可映射 | `character-studio-v2.ts` 质检加 `model.json.format==='livliv-model'` 探测（可复用 LivLive `readModel` 校验）；许可映射：Samples→`DEV_ONLY_NON_COMMERCIAL`+`attributionRequired`、CC-BY-NC-SA→`DEV_ONLY_NON_COMMERCIAL`、Third-Party→拒绝登记 |
| 能力中心登记 | `packages/ecosystem-catalog/src/native-registry.ts:131,139`（`webm-renderer`/`spritesheet-renderer` 原生组件）、`packs.ts:166-167` | 无实时 2D 渲染器组件 | 新增 `native:whale:livliv-renderer` 组件，`minVerification: 'e2e-host'`，许可字段 Apache-2.0 + NOTICE |

**重复建设风险（明确）**：① 把 LivLive 接成 `StageRuntime` 的 param-only adapter 会重蹈 `Live2dStageAdapter` 覆辙（有状态无像素）；② 自研 `.livliv` 导出器等于重做 livliv.ai 闭源端，且与 RuiC-2D/psd2live 审计重叠——本轮不做判断，待四份档案齐后统一决策；③ 口型若同时接 LivLive `createSpeech` 与鲸屿 VoiceRuntime 会**重复播放**同一段语音（任务书 §12 明禁）。

## 7. 复用方式（采用 / 不采用 / 为什么）

**采用**
- `@livliv-dev/player@0.6.1` 作为**固定版本依赖**接入新增 `LivLivRenderer`（可行性 §4.3：高置信），**不 fork 核心源码**（任务书 §4）。只 import 主入口（`Player`），不 import `/vrm`、`/tracking`、`/runtime`。
- 采用其**机制**（读源码学方法，不复制代码）：① 全模型单一格点保证重叠层不撕裂（`puppet.ts:1022-1023`）；② Driver `order` 排序与 `Frame.add` 钳制（`base.ts:77-104`）；③ "失败保旧 + 新 load 替换旧 load + `AbortError` 静默"（`index.ts:128-170`）与鲸屿 `manifestLoadSeq` 语义一致，可直接对齐；④ `dispose` vs `dispose({release})` 两段式释放与 `claimCanvas` 守卫（`release.ts`）；⑤ `PlaybackPose` 离线重绘思路用于烘焙（`renderPose(pose, dt, size)`）。
- 采用其**格式规范**（`FORMAT.md` v4.2 + JSON Schema）作为鲸屿"运行时模型"资产的**候选格式之一**——schema 是 Apache-2.0 代码的一部分，可登记复用。

**不采用（及原因）**
- LivLive `SpeechPlayer`/`VoiceMeter`/`TalkMotion`：鲸屿有 VoiceRuntime + AudioLease 单端语音锁 + 真实播放回执；LivLive 的 TTS 播放器会与之**双播**；`TalkMotion` 的随机点头/挑眉属表现层可借鉴数值但不引代码。
- LivLive `/tracking` 摄像头面捕：AI 自主角色不依赖真人面捕（任务书 §12）；且 MediaPipe 向 Google 发统计，与鲸屿隐私脱敏取向冲突。
- LivLive `VrmBody`：仅头到臀、无手无全身（API.md 明示），不满足 ADR-005 VRM 1.0 路线（V2-P3-07C 自研 three + three-vrm）。
- LivLive `PngBody`：鲸屿 `PoseSkinRenderer` 已覆盖静态姿势图。
- 任何 LivLive **样本角色进仓库/随包/出图输入/公开直播**（§2.5）。
- 绕开 SDK 自绘或关掉水印（违反 `meta.license` 与 FORMAT.md §3）。

**待定（不在本轮决定）**
- 小星 `.livliv` 生产路线（livliv.ai 导出 vs 自研 exporter vs 其他两仓路线）——任务书 §17 冻结；本轮只登记"运行时开放、生产端闭源"这一结构性事实。

## 8. 产品价值十问（Owner §1 十个重点）

| # | Owner 重点 | 判定 | 一行理由（带出处） |
| --- | --- | --- | --- |
| 1 | 仅依靠生图与图像编辑模型制作高质量桌宠 | **不解决** | Player 是运行时；生图→拆层→补绘→锚点→绑定全在闭源 livliv.ai（FORMAT.md §1、§3 `generator: livliv.ai`） |
| 2 | 原创角色自动拆层、补绘、骨架与网格绑定 | **不解决**（可借鉴一小块） | 仓库无拆层/补绘/绑定工具；唯一可借鉴的是**规则格点网格 + alpha 占用**算法（`puppet.ts:1022-1041`）与 `anchors` 规格（FORMAT.md §5） |
| 3 | 实时自然呼吸、眨眼、表情、口型、视线和物理 | **直接解决**（运行时层） | `idle.ts`（噪声+弹簧+不均匀呼吸）、`params.ts:34-50`（眨眼交接）、`expressions`（标准 id）、`speech.ts/vowel.ts`、`follow.ts`、`puppet.ts:1326`（链物理） |
| 4 | 丰富且可组合的角色动作 | **部分解决** | 仅 5 个硬编码短动作（`actions.ts:8`）+ 表情 + 15 参数驱动；组合 = 偏移相加；无动作库/时间轴/优先级 |
| 5 | 桌宠自主玩游戏时的真实事件表现 | **不解决**（可承接） | 表现层能 `act/setExpression/lookAt`，但"真实"来自鲸屿 ActionReceipt（任务书 §14），LivLive 不涉及 |
| 6 | AI 自主直播和 OBS 输出 | **部分解决** | `renderWhenHidden` + `getPose/renderPose` 支持第二窗口投影（`base.ts:216,527`）；无会话/序列号/鉴权/重连 |
| 7 | 同一角色多种身体表现 | **部分解决** | 半身/全身/PNGTuber/VRM 同一 API（`BodyPlayer`）；但全身是同一立绘的骨骼式变形（`fullbody.ts:1-8`），不是真正多形态 |
| 8 | 可编辑角色源工程 | **不解决** | 包是数据，无编辑器；唯一编辑面是 `setTuning` 13 项增益热改（`base.ts:346`） |
| 9 | 将实时模型动作烘焙为 WebM / Sprite | **部分解决** | `renderPose(pose, dt, size)` 可离线逐帧渲染 PNG 序列 + `snapshot()`（`base.ts:511,527`）；无内置录制/编码/透明通道检测 |
| 10 | 降低对批量 AI 视频生成的依赖 | **直接解决** | 一次生成 → 实时参数化（取代 dsh-pet 式 114 条 webm 素材）；但**前提是拿到 `.livliv` 模型**（生产端闭源） |

## 9. 验收方法：如何证明「真实 WebGL 像素」（可在 Electron E2E 落地的 3 条断言）

> 原则：LivLive 已证的只是上游无头软渲染；鲸屿须在 **Electron 45 + 真 GPU**（Mac mini M4 / Win11 RX6600XT）上重做，并按 `[E2E-HOST]` / `[REAL-DEVICE]` 分栏记入 `docs/VERIFY.md`。

1. **像素非空且非纯色（首帧提交证据）**：加载完成后在同一任务内 `const c2 = document.createElement('canvas'); c2.getContext('2d').drawImage(stageCanvas, 0, 0)` → `getImageData`（依赖 `preserveDrawingBuffer:true` `puppet.ts:701`），断言 ① alpha>0 占比 > 0.05（镜像 `smoke.html:24-29`、`smoke.mjs:184`）；② 非透明像素的 RGB 方差 > 阈值（排除纯色矩形）；③ 与加载前的空帧 `changed()` > 0.01（镜像 `smoke.html:32-43`）。记录为 `[E2E-HOST]`；真机再用 Electron `desktopCapturer`/系统截图核对透明边缘（任务书 §19）。
2. **参数 → 像素因果（证明是变形而非贴图）**：`new Player(canvas, { idle:false, autoplay:false, followPointer:false })`，同一 `renderPose` 两次 `changed()===0`（确定性）；`angleX=-30` vs `+30`、`eyeLOpen=0` vs `1`、`mouthOpen=0` vs `1` 两两 `changed()` 均大于阈值；`getAnchor('head')` 非空且 `x` 随 `angleX` 变化；全身样本 `view.fit='whole'` 下脚底行像素位置 ±1（镜像 `smoke.mjs:236-262`）。记录为 `[E2E-HOST]`。
3. **WebGL context 丢失与资源释放**：`canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()` → 断言 `onContextLost` 恰好 1 次、`player.contextLost===true`、后续 `load` 以 `code==='context-lost'` 拒绝、帧循环不再调用 `onFrame`（镜像 `smoke.mjs:371-386`、`:548`）；`dispose({release:true})` 后下一宏任务 `isContextLost()===true` 且新 `Player` 抛 `released`；3 次 load+dispose 后用 `gl.isTexture/isBuffer` 轮询旧句柄均为 false 或镜像 `freed >= made`（`smoke.mjs:389`）。Electron 真机额外记录 `app.getGPUFeatureStatus()` 与 `webglcontextrestored` 是否触发。记录为 `[E2E-HOST]`，真机 `[REAL-DEVICE]`。

补充断言（任务书 §9 其余项）：快速角色切换用 `manifestLoadSeq` 过期请求不得覆盖新角色（镜像 `smoke.mjs` `runLoads`：最后者胜、被替换者 `AbortError`、无人捕获不产生未处理拒绝）；旧模型在新模型未就绪时继续显示（镜像 `runKeep`：构建中断旧帧逐像素不变）。

## 10. 建议工单（候选编号 V2-P3-10B 起；均 `PENDING`；**不抢 V2-P4-01 的唯一 NEXT**）

| 编号 | 名称 | 内容 | 业务文件（≤8） | 依赖 | 验收/状态上限 |
| --- | --- | --- | --- | --- | --- |
| **V2-P3-10B** | 实时表演契约（契约先行） | `packages/shared-protocol` 新增 `RealtimePerformanceSchema`（characterId/petInstanceId/embodimentInstanceId/assetVersion/generation/motionId/motionChannel/parameterRange/expression/gaze/lipSync/weight/priority/fadeIn/fadeOut/interruptibility/motionCompletion/renderReady/capabilities）+ LivLive 15 参数 ↔ Cubism ↔ VRM 映射表 | `voice.ts` 或新 `realtime-performance.ts`、`character.ts`、`media.ts`（`livliv-model` 格式探测与许可映射）+ 单测 | V2-P3-10A | `pnpm typecheck` + 单测；状态上限 `IMPLEMENTED_UNVERIFIED`（无消费方前不得标 DONE） |
| **V2-P3-10C** | LivLiveRenderer PoC（固定版本 SDK） | pnpm 锁 `"@livliv-dev/player": "0.6.1"`；新包 `packages/rt2d-renderer`（或 pet-renderer 子模块）实现 `load/play(params bridge)/dispose`；测试模型 = §2.5 白名单（本地目录，gitignore）；E2E 三条像素断言 | 新包 `index.ts/renderer.ts/types.ts`、`package.json`、esbuild 配置、`e2e/livliv-renderer.e2e.spec.ts`、`THIRD_PARTY_NOTICES.md` | V2-P3-10B | `[E2E-HOST]` 像素证据；状态上限 `IMPLEMENTED_UNVERIFIED` |
| **V2-P3-10D** | pet-stage 接线 + 世代号 + 快速切换 | `pet-stage/main.ts` 按 `manifest.renderer==='livliv'` 分支；复用 `manifestLoadSeq`；旧模型未就绪继续显示；`dispose({release})` 策略（复用画布）；透明窗口实测 | `pet-stage/main.ts`、`pet-renderer/index.ts`、`webm-renderer.ts`（`renderer` 类型扩展）、`shared-protocol/animation.ts` | V2-P3-10C | `[E2E-HOST]` + `[REAL-DEVICE]` 透明边缘/双桌宠 |
| **V2-P3-10E** | VoiceRuntime → LivLive 口型驱动 | `player.use(driver)`：`LipSyncFrame` → `mouthOpen/vowel`；语音取消归零；闲时不计花活（`ambient-gate` 语义保持） | `voice-runtime/performance.ts`、`lip-sync.ts`、`rt2d-renderer/lipsync-driver.ts`、`pet-renderer/ambient-gate.ts` | V2-P3-10C | `[E2E-HOST]` 嘴型像素变化；真机 TTS `[REAL-DEVICE]` |
| **V2-P3-10F** | 资产登记与许可门禁 | `asset-registry-v2` 许可映射（Samples→DEV_ONLY+署名 / CC-BY-NC-SA→DEV_ONLY / Third-Party→拒绝）；`ecosystem-catalog` 新增 `livliv-renderer` 组件；能力中心 UI 显示 | `asset-registry-v2.ts`、`character-studio-v2.ts`、`ecosystem-catalog/native-registry.ts`、`packs.ts`、`license-map.ts` | V2-P3-10B | `pnpm verify:gate` Gate 2；状态 `IMPLEMENTED_UNVERIFIED` |
| **V2-P3-10G** | Electron E2E 验收脚本 | §9 三条断言 + context lost + release + 快速切换 + 旧模型安全显示；输出真实终端摘要到 `docs/v2/evidence/` | `apps/desktop-host/e2e/livliv-renderer.e2e.spec.ts`、`docs/v2/evidence/V2-P3-10G-*.md`、`docs/VERIFY.md` | V2-P3-10D | `[E2E-HOST]`/`[REAL-DEVICE]` 分栏；不得冒充真机 |

**Owner 决策项（非工单，§2.5 三条）**：① 商业化主体身份；② 测试模型"本地使用不随包"边界 vs 申请书面许可；③ 小星 `.livliv` 生产路线（冻结中）。

## 11. 复评记录表

| 日期 | 工单 | 结论变化 | 原因 |
| --- | --- | --- | --- |
| 2026-11-30 | V2-P3-10A | **初版逐文件深读**。确立：① 渲染 = 裸 WebGL2 + 自写 GLSL，CPU 变形，stencil+遮罩纹理，Verlet 绳链；② 依赖真相 = 核心零依赖、three/mediapipe 仅可选子入口、ESM-only 可被 Electron 消费；③ 测试 = 上游真在无头 SwiftShader 读像素（非截图）；④ 许可 = 代码 Apache-2.0（NOTICE 义务），23 个角色 20 Samples/2 CC-BY-NC-SA（与大肥鱼同源）/1 无授权，首期仅本地 DEV_ONLY 测试，Pen 不可用，不随包分发；⑤ 最大缺口 = `.livliv` 生产端闭源（livliv.ai），仓库无导出器；⑥ 产品价值十问：直接解决 2（实时表现、降低视频依赖）、部分 4、不解决 4 | 只读深读 commit `fe01f78`（src 28 文件、FORMAT/FORMAT-v3/API、schema 2、test 24、example 全部、characters 23 包 `node -e` 解析、LICENSE/NOTICE/CHANGELOG/CONTRIBUTING/SECURITY、构建配置）+ 鲸屿侧 pet-renderer/shared-protocol/voice-runtime/live-hub/desktop-host/ecosystem-catalog 定位；未运行任何上游脚本或测试 |
| （待） | V2-P3-10B 起 | — | 待 Owner 决定 + 四份参考档案汇总后统一排期 |
