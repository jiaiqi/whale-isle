# REFERENCE — PSD2Live 逐文件深读 + GPL/MIT 切分核实档案

> 仓库：https://github.com/tsunehimatoi/psd2live ｜ 固定 commit：`75ff3edcb3a283e63141ebc87d2643b5ef7d1875`（2026-11-28 23:53:39 +0800，共 2181 提交，2026-09-01 起）｜ 版本：CHANGELOG 头部 v3.8.5（2026-11-26）｜ 主语言：Kotlin（主应用约 22.1 万行）+ Rust（runtime 约 1.1 万行）+ JS（p2l.js 876 行）
> 许可证：**根 LICENSE = GPL-3.0；12 个模块目录下的 LICENSE 为字节级相同的 MIT（md5 `cc28c31b…`）**；另有 4 个模块**无任何许可声明**（见 §2.1 ★）。
> 分析方式：只读。settings/build.gradle.kts 依赖图 + `grep import io.github.psd2live / umamo` 核实隔离 + 任务书 §7 必读文件逐个读取 + 348 个测试文件按内容检索 + docs/zh 规格与实测文档全文。未执行任何安装/构建/运行。分析日期：2026-11-30
> 路径约定：`文件:行号` 均相对参考仓根；鲸屿侧路径相对 `<worktree>` 根（`feat/whale-isle-v2-p3-10a-rt2d-gap-audit` @ `fa38009`）。

## 1. 结论摘要

**整体置信：高置信**（许可切分与机制均由一手代码/构建文件/规格核实；作者自述的实测数据已单独降级标注）。

1. **许可切分在 Gradle 依赖层成立**：README §许可（`README.md:276-277`）的「umamo / Cubism / PSD 导出目标 = GPL-3.0；format-model / format-compile / 其余导出目标 / runtime = MIT」与 `settings.gradle.kts:19-40` 的 22 个子模块一一对应；所有 MIT 模块的源码 **0 处 import `org.umamo`**，且其 build 文件均写明「Must not depend on any GPL module」。**但有两个必须如实标出的缺口**：(a) `algorithm-api` / `algorithm-worker` / `algorithms:physics` / `algorithms:motion` 四个模块**没有任何许可声明**（无 LICENSE、无 build 注释、无文件头、README/EXPORT_TARGETS 均未提及），依赖链虽不碰 GPL，但按仓库默认受根 GPL-3.0 覆盖——鲸屿若想复用其中的摆锤物理模型（`PhysicsGroups`）必须先向作者确认或按 GPL 对待；(b) 「.p2lrt 的生产链在 GPL 侧」——`RigIrCompiler`（预览模型→IR）位于根项目（`EXPORT_TARGETS.md:25`），MIT 侧只能写 IR→.p2lrt（`:targets:runtime`），**不能从 PSD 生成 IR**。
2. **最值钱的三条机制**：① 中立 IR + 能力档案 + 损失条目的导出框架（`format-compile/Export.kt:22-58,139-141`）——每个导出目标声明能力、每条损失带 `BAKED/APPROXIMATED/DROPPED` 与说明，报告随文件原子发布；② 状态令牌 + 幂等键 + 候选文档链的原子编辑（`WorkspaceHost.kt:142-165`、`WorkspaceRequestExecutor.kt:18-21,37-50`）；③ 按链种类参数化的悬挂部件绑定（`ChainMotion.kt:24-36`：11 种链各带 swing/segments/bounce/length/mobility/delay/acceleration）。
3. **最严重的三条缺口**：① **腿在运行时不蒙皮**——「腿在站姿 Warp 中弯折，骨架没有为腿骨生成旋转框架」（`P2LRT_V2.md:471`），全身骨架只服务编辑器摆姿势与烘焙；② **无披肩/斗篷类绑定**——`SemanticTag` 31 种标签（`Model.kt:9-39`）与 `ChainKind` 11 种链均无 cape/披肩，小星的「星图披肩」拿不到专用链物理；③ **Agent 实测自述质量低**——「头发拆分与遮挡补全」**不可用**、「挥手动作」**未测**、「尾巴」勉强（`STATUS.md:13-30`），且作者自认「少量成功样本不代表在其他素材上同样稳定」（`STATUS.md:36`）。
4. **对鲸屿最重要的建议**：MIT 运行时（Rust `p2l-runtime` + `p2l.js` WebGL1 播放器）**可作为「第二个实时二维渲染后端」的候选**，但它的输入只能是 `.p2lrt`，而鲸屿没有 MIT 的 PSD→IR 生产链——这是「运行时 MIT、生产链 GPL」的结构性约束（§8.2）。首期应以「外部 GPL 应用产 .p2lrt + 鲸屿 MIT 运行时播放」的**进程外路线**做 PoC，并先把 §2.4 的法务判断清单交 owner/法务。

---

## 2. 许可证与权利

### 2.1 ★ GPL / MIT 文件级切分表

依据：`settings.gradle.kts:17-40`（根项目 `psd2live` + 22 个子模块）；各模块 `build.gradle.kts` 首行许可注释与 `dependencies` 块；`find -iname 'LICENSE*'` 全仓清单；`md5` 比对。

| 模块 | LICENSE 文件 | 许可证 | 许可证据 | Gradle 依赖（build.gradle.kts 行号） | import `org.umamo` |
| --- | --- | --- | --- | --- | --- |
| **根项目**（主应用 `src/`，含 `core/`、`application/`、`agent/`、`render/`） | `LICENSE`（674 行，GPL-3.0 原文） | **GPL-3.0** | `build.gradle.kts:535` `copyright = "© 2026 PSD2Live. Licensed under GPL-3.0."`；`:517` mainClass `io.github.psd2live.MainKt` | 依赖全部 22 子模块（`:69-92`） | 是 |
| `:umamo` | 无（继承根） | **GPL-3** | `umamo/build.gradle.kts:1-2` 「Engine ported from Umamo (GPL-3)… must not depend on the PSD2Live product code」 | — | 本体 |
| `:umamo-ir-bridge` | 无 | **GPL-3.0** | `umamo-ir-bridge/build.gradle.kts:1` | `:umamo`、`:format-model`（`:13-14`） | 是 |
| `:format-model` | `LICENSE`（MIT） | **MIT** | `format-model/build.gradle.kts:1` 「Neutral rig IR… MIT: it must not depend on any GPL module」 | 无项目依赖 | **否**（grep 0） |
| `:format-compile` | `LICENSE`（MIT） | **MIT** | `:1` 「Export framework (MIT)」 | `:format-model`（`:13`） | **否** |
| `:format-eval` | `LICENSE`（MIT） | **MIT** | `:1-2` 「runtime bindings (MIT)… Must not depend on any GPL module」 | `:format-compile`、`:targets:runtime`、JNA（`:13-14`） | **否** |
| `:algorithm-api` | **无** | **未声明**（默认 GPL-3） | build 文件无许可注释（`:1-6` 仅 plugins 块）；源文件 0 个许可头 | `:format-model`（`:14`） | 否 |
| `:algorithm-worker` | **无** | **未声明** | 同上 | `:algorithm-api`、`:format-compile`（`:10-11`） | 否 |
| `:algorithms:physics` | **无** | **未声明** | 同上 | `:algorithm-api`、`:algorithm-worker`（`:15-16`） | 否 |
| `:algorithms:motion` | **无** | **未声明** | 同上 | `:algorithm-api`、`:algorithm-worker`（`:15-16`） | 否 |
| `:algorithms:swing` | 无 | **GPL** | `:1` 「GPL algorithm: uses Umamo; not part of the MIT format/API modules」 | `:umamo`、`:umamo-ir-bridge`、`:algorithms:physics`…（`:16-20`） | 是 |
| `:algorithms:simulation` | 无 | **GPL** | `:4` 「GPL simulation adapter using Umamo」 | `:umamo`、`:algorithms:swing`…（`:11-17`） | 是 |
| `:algorithms:shadow` | 无 | **GPL** | `:1` 同 swing | `:umamo`、`:umamo-ir-bridge`（`:17-20`） | 是 |
| `:algorithms:binding` | 无 | **GPL** | `:4` 「Binding kernels use the GPL engine; they are separate from the MIT API/format modules」 | `:umamo`、`:umamo-ir-bridge`…（`:17-22`） | 是 |
| `:targets:cubism` | 无 | **GPL-3** | `:1` 「Cubism export target (GPL-3)」 | `:umamo-ir-bridge`（`:16`） | 是 |
| `:targets:psd` | 无 | **GPL-3** | `:1` 「Layered PSD target (GPL-3, uses the engine's PSD writer)」 | `:umamo`（`:16`） | 是 |
| `:targets:runtime` | `LICENSE`（MIT） | **MIT** | `:1-2` 「runtime target (MIT)… Must not depend on any GPL module」 | `:format-compile`（`:13`）+ aircompressor | **否** |
| `:targets:web` | `LICENSE`（MIT） | **MIT** | `:1-2` 同上 | `:format-compile`、`:targets:runtime`（`:13-14`） | **否** |
| `:targets:raster` | `LICENSE`（MIT） | **MIT** | `:1-2` 同上 | `:format-compile`（`:13`） | **否** |
| `:targets:spine` / `:gltf` / `:unity` / `:dragonbones` | 各自 `LICENSE`（MIT） | **MIT** | `EXPORT_TARGETS.md:15-20` | `:format-compile` | **否** |
| `runtime/`（Rust crate `p2l-runtime`） | `runtime/LICENSE`（MIT） | **MIT** | `runtime/Cargo.toml:7` `license = "MIT"`；`include/p2l_runtime.h:2` 「MIT License」 | `miniz_oxide 0.8`、`ruzstd 0.8`（`:23-24`） | 否 |
| `runtime/godot/`（GDExtension） | `runtime/godot/LICENSE`（MIT） | **MIT** | `Cargo.toml:5` | `p2l-runtime`、`godot 0.5.5` | 否 |
| `plugin-sdk/`（未入 settings） | 无 LICENSE 文件 | MIT（crate 自述） | `plugin-sdk/rust/psd2live_plugin_sdk/Cargo.toml:5` `license = "MIT"` | — | 否 |
| `plugins/native-core/`（未入 settings） | 无 LICENSE 文件 | MIT（crate 自述） | `plugins/native-core/Cargo.toml` `license = "MIT"` | plugin-sdk | 否 |
| `tools/mcp_proxy.py` | 无文件头 | **默认 GPL-3**（根 LICENSE） | `tools/mcp_proxy.py:1-7` 仅 docstring，无许可声明 | — | — |
| `native/live2d_renderer/` | 无 | **默认 GPL-3**；需用户自备 SDK | `CMakeLists.txt:26-36` | — | — |

**隔离核实方法与结果**：对 14 个 MIT 声明/未声明模块的 `src/` 执行 `grep -ril umamo` → **全部 0 命中**；`grep -rhoE '^import io\.github\.psd2live\.'` 显示 `algorithm-worker`/`algorithms:physics`/`algorithms:motion` 只 import `format.model`、`format.compile`、`core.modifier.*`——而 `package io.github.psd2live.core.modifier` 的 11 个文件位于 `algorithm-api/src/main/kotlin/io/github/psd2live/core/modifier/`（`ModifierAlgorithmPlugin.kt` 等），**不是**主应用的同名包。`core.RigPhysicsEdit`/`PhysicsSourceType` 定义在 `algorithms/physics/src/main/kotlin/io/github/psd2live/core/RigPhysics.kt`。结论：Gradle 依赖与 import 两层都干净。

**与官方表的一致性**：`EXPORT_TARGETS.md:8-27` 的模块许可表与上表一致，`:27` 明示「MIT 模块不依赖任何 GPL 模块，由 Gradle 依赖关系在编译期保证」。**但该表与 README §许可都漏掉了 `algorithm-api`/`algorithm-worker`/`algorithms:*` 共 8 个模块**。

**★ 对「可单独复用」的判定**：
- 成立：`format-model`、`format-compile`、`format-eval`、`targets:{runtime,web,raster,spine,gltf,unity,dragonbones}`、`runtime/`、`runtime/godot/`——依赖链与 import 均不含 GPL。
- **不成立/待确认**：`algorithm-api`、`algorithm-worker`、`algorithms:physics`、`algorithms:motion`——技术上可独立编译，**法律上无授权文本**。`STATUS.md`「2026-11-14 架构优化验收」段自述物理/动作算法包「安装包不含应用、UI、工程或 Umamo 类」，说明作者意图是可独立分发，但未落为许可证文件。

### 2.2 第三方组件逐项（`THIRD_PARTY_NOTICES.md` 全文 + `licenses/` 逐项）

| 组件 | 声明位置 | 许可 | 对鲸屿的意义 |
| --- | --- | --- | --- |
| Umamo（format/runtime/interop/render/edit core 模块） | `THIRD_PARTY_NOTICES.md:7-9` | GPL-3 | 整个 `:umamo` 模块是它的移植（`umamo/build.gradle.kts:1`），**禁止 vendor** |
| Stretchy Studio（概念启发，不含其 UI） | `:12-16` | MIT | 仅思想借鉴来源，无代码 |
| MCP Kotlin SDK + Ktor | `:18-20` | Apache-2.0 / MIT | 鲸屿走自己的 MCP Bridge，不引入 |
| `miniz_oxide` 0.8（+ `adler2` 2.0.1） | `:22-24`；`runtime/Cargo.lock` | MIT / Zlib / Apache-2.0；adler2 0BSD/MIT/Apache-2.0 | wasm 运行时解压依赖，宽松 |
| `ruzstd` 0.8（+ `twox-hash` 2.1.5） | 同上 | MIT；twox-hash MIT | 同上 |
| aircompressor（`:targets:runtime` 写 zstd） | `:26-28` | Apache-2.0 | 仅导出侧 |
| **FFmpeg**（Windows `-ffmpeg` 包内置 `ffmpeg.exe`，Gyan.dev essentials） | `:30-32`；`build.gradle.kts:36` | **GPL-3** | 以独立进程调用；「其他包不含」。鲸屿若走同样方式须单独审查 |
| MHR v1.0.1 关节参考笼（`src/main/resources/skinning/mhr-joints.tsv`） | `:34-41`；`licenses/MHR.txt`（Apache-2.0 原文 202 行） | Apache-2.0 | 「原始模型不随 PSD2Live 分发」，只是采样后的膝/肘局部变形参考 |
| Live2D Cubism | `:43-51`；`licenses/CubismSdkForNative-5-r.5/*`、`licenses/CubismSdkForJava-5-r.5/*` | 见 §2.3 | **仓库不含 SDK 二进制**（已核实：`src/main/resources/cubism` 不存在；`git ls-files` 中唯一二进制为 `gradle/wrapper/gradle-wrapper.jar`） |
| JNA 5.18.0 | `licenses/JNA-5.18.0/LICENSE:1` | Apache-2.0 OR LGPL-2.1-or-later | 未列入 NOTICES 正文，但有许可副本；选 Apache-2.0 即可 |
| **未列入 NOTICES 的运行时依赖**（根 `build.gradle.kts:94-100` 等） | — | LWJGL 3.4.2（BSD-3）、Compose/kotlinx（Apache-2.0）、Ktor、jdom、okio、slf4j 等 | 作者未逐项列出；鲸屿不引入主应用，无直接影响 |
| Godot 绑定 `godot` crate 0.5.5 | `runtime/godot/Cargo.toml:16` | MIT（crate 自述） | 仅 Godot 路线 |
| 示例素材（tml / ds / star_lan） | `examples/readme.md:34` | **CC0 1.0** | 可作 PoC 测试素材，但素材在独立仓库，需 `tools/examples/fetch.py` 下载（本轮未执行） |

### 2.3 Cubism 条款要点（**只归纳仓库内文本，不作法律结论**）

仓库内 `licenses/CubismSdkForNative-5-r.5/LICENSE.md`（67 行）与 `CubismSdkForJava-5-r.5/LICENSE.md`（65 行，与 Native 版仅差 Samples 路径与空行，`diff` 已核）**只是官方 SDK 的路由文件**——内容是指向 Live2D 官网 EULA 的链接，**不含 EULA 正文**。要点：

- `LICENSE.md:11-13`：「*All business* users must obtain a Cubism SDK Release License. "Business" means an entity with the annual gross revenue more than ten million (10,000,000) JPY」。
- `:25-27`：Cubism Components（Framework）适用 **Live2D Open Software License**。
- `:34-36` 与 `Core/LICENSE.md:1-3`：**Cubism Core 适用 Live2D Proprietary Software License**。
- `:43-62`：列出的 8 个示例模型适用 Free Material License，并需逐模型同意条款。
- `Framework/NOTICE.md` 与根 `NOTICE.md` 是官方的构建注意事项（VS2017/Metal/CMake 4.0/iOS/Cocos2d-x 等），**非许可条款**。
- **关于「分发」与「输出物 .moc3/.cmo3」的具体条款，仓库内没有原文**——`THIRD_PARTY_NOTICES.md:45` 只是项目方自述「strictly complies with the Live2D Proprietary Software License: does not embed, include, or redistribute official proprietary Live2D Cubism SDK binaries, headers, or shader sources」。
- `native/README.md:50`：用 `--include-local-cubism` 打出的包含专有二进制，**must not be redistributed publicly**。
- `native/live2d_renderer/CMakeLists.txt:26-36`：未设 `CUBISM_SDK_ROOT` 时打印提示并跳过目标（可选包装层，源码在仓库，Core/Framework 需用户自备）。

→ 列入 §2.4 待法务判断：`.moc3`（Cubism Core 输出）与 `.cmo3`（编辑器工程）的分发/商用条件必须读 EULA 原文（`https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html` 等），本档案无法从仓库内核实。

### 2.4 ★ 需 owner / 法务判断的清单（不下法律结论）

| # | 事项 | 事实依据 | 需要谁决定 |
| --- | --- | --- | --- |
| L1 | 4 个无许可声明模块（`algorithm-api`/`algorithm-worker`/`algorithms:physics`/`algorithms:motion`）能否按 MIT 复用 | §2.1；`EXPORT_TARGETS.md:8-27` 未列 | owner 向上游作者确认，或法务按「无显式授权 = 根 GPL-3.0」处理 |
| L2 | 「外部 GPL 应用产 .p2lrt + 鲸屿 MIT 运行时播放」的进程外路线是否被 AGENTS.md §2.2「严禁 vendor GPL-3.0」允许 | 任务书 §7「PSD2Live 编辑器及 GPL 模块作为外部独立工具使用」「不将进程隔离视为自动解决所有许可问题」 | owner + 法务：进程隔离是否足够、是否需要在 UI/文档中声明 |
| L3 | 用 GPL 应用生成的 `.p2lrt` 模型文件本身是否受 GPL 约束（输出物条款） | `.p2lrt` 格式规格 `P2LRT_V2.md` 未声明输出物许可 | 法务 |
| L4 | `.moc3`/`.cmo3` 的分发与商用条件 | §2.3：仓库内无 EULA 原文 | 法务读 Live2D EULA |
| L5 | 「业务用户」（年营收 > 1000 万日元）是否触发 Cubism SDK Release License | `licenses/CubismSdkForNative-5-r.5/LICENSE.md:11-13` | owner + 法务（鲸屿若不嵌入 Cubism SDK 则不适用，但需确认） |
| L6 | FFmpeg（GPL-3）在 Windows 包内的做法是否可被鲸屿采用 | `THIRD_PARTY_NOTICES.md:30-32`；`build.gradle.kts:36` | owner：鲸屿烘焙流水线（任务书 §16）若内置 FFmpeg 需单独审查 |
| L7 | MHR 关节参考笼（Apache-2.0）若移植需保留 NOTICE | `THIRD_PARTY_NOTICES.md:34-41` | 工程约定（Apache-2.0 合规），非法务 |
| L8 | 示例素材 CC0 的实际文件在独立仓库，本轮未下载核实 | `examples/readme.md:5,34` | PoC 前由执行者核实 |

---

## 3. 实际实现机制（逐项表）

| 层 | 实际机制（文件:行号） | 许可侧 | 备注 |
| --- | --- | --- | --- |
| **管线** | `PSD2LivePipeline.kt`：`inspect(psd)`（`:62`）→ `readPsd` 走 umamo `PsdReader`（`:65`）→ `buildPreview`（`:72/80/106`）→ `buildOrdinaryPreview`（`:113`）→ `generatedBase`（`:291`）→ `export`（`:721`）/ `buildRuntimeBundle`（`:808`）/ `validateBundle`（`:846`，Rig 形状校验）；另有修改器栈路径 `RigModifierPipeline` | GPL | 根项目 |
| **网格** | `AdaptiveMeshGenerator.kt:45` 「Silhouette-constrained mesh: optional contour row bands around a Bezier guide, graded interior」；填充策略 `Candidates`/`Poisson`/`StructuredMeshFill`（`:70-76`），每层 `spacing`/`unit` 可调 | GPL | 根项目 |
| **自动骨架** | `SkeletonAutoBuilder.kt`：`build(analysis, rig)`（`:73`）、`build(model)`（`:77`）、内部 `build(…)`（`:231`）；骨名 `arm_upper_$s`/`arm_fore_$s`/`hand_$s`（`:319-323`）、`leg_upper_$s`/`leg_lower_$s`/`foot_$s`（`:395-413`）、`tail_$i` + 分叉叶 `tail_f${k}_$j`（`:479-492`）、`wing_$s[_$i]`/`wing_${s}_f${k+1}`（`:520-529`）；import `org.umamo.render.eval.CpuDeformationEvaluator`/`PuppetModel`（`:5-6`） | GPL | 根项目 |
| **骨架数据模型** | `Skeleton.kt:36-48` `enum class BoneRole(anchor, minAngle, maxAngle)`：`UPPER_BODY(-30,30)`、`LOWER_BODY(-20,20)`、`HEAD(anchor)`、`UPPER_ARM(-90,150)`、`FOREARM(-150,150)`、`HAND(-90,90)`、`THIGH(-60,120)`、`SHIN(-120,120)`、`FOOT(-60,60)`、`TAIL(-90,90)`、`WING(-60,120)`、`CUSTOM(±120)`；`SkeletonBone`（`:61-104`）含 `ik: SkeletonIkSettings`（`:91`）、`flex`（`:97`）、`drawnBend`（`:103`）；`SkeletonSpec.enabled`（`:255`） | GPL | |
| **IK** | `SkeletonIk.kt:11` 「Planar kinematics shared by the skeleton bake and the pose tool」；`twoBone`（`:47`，两骨解析解，`bend` 选镜像）、`ccd`（`:77`，循环坐标下降，32 次迭代、容差 0.05） | GPL | **烘焙/摆姿势阶段的 IK，非运行时求解器** |
| **骨架解剖** | `SkeletonAnatomy.kt`：`headHeight`（`:43-44`）、`crownY/eyeY/groundY`（`:46-49`）、`chibi`（`:58-62`，`= ((6 - tall)/3).coerceIn(0,1)`，`:88-90`）、舒适区间 `UPPER_ARM_COMFORT -30..115`/`FOREARM_COMFORT -110..185`/`WRIST_COMFORT 35`（`:108-118`） | GPL | `chibi` 的消费者**仅** `MotionSynth.kt` |
| **算法插件框架** | `algorithm-api/.../core/modifier/`：`ModifierAlgorithmPlugin.kt`、`RigModifierInstance.kt`、`ModifierModelChanges.kt`、`ModifierEvaluationInput.kt` 等 11 文件；`ReadingModifierAlgorithmPlugin`/`ChangingModifierAlgorithmPlugin` 两种基类 | 未声明 | 见 §2.1 ★ |
| **悬挂链绑定** | `ChainMotion.kt:24-36` `enum class ChainKind(word, swing, segments, bounce, length, mobility, delay, acceleration, prefix)`：`FRONT(0.22,2,0.05,7,…)`、`SIDE(0.3,3,0.06,10,…)`、`BACK(0.2,3,0.05,14,…)`、`AHOGE(0.45,2,0.1,5,…)`、`TAIL`(发尾)、`SKIRT(0.12,2,0.12,12,…,ParamCloth)`、`RIBBON`、`PENDANT`、`EAR(0.3,2,0.06,5,…,ParamPart)`、`ANIMAL_TAIL(0.4,3,0.05,14,…)`、`WING(0.15,2,0.08,12,…)`；晶格 `ROWS = 8`、`COLUMNS = 6`（`:149-150`）；`plan(...)`（`:174`）、`shapes(...)`（`:126`，每段 ±1 加法形状）、`physics(...)`（`:199` 起） | GPL（binding） | |
| **动物耳/尾/翅** | `CreatureAlgorithm.kt:17` 「Binds animal ears, tails and wings using their native roots, lattice motion and pendulum inputs」；耳根取 `bottom - 15%`、其他取 `top + 10%`（`:41-44`）；生成 `Deformer.Warp` 晶格（`:140-157`）；物理组 `physics(...)`（`:159-189`）；`TYPE = "outfit.creature"`、`VERSION = 2`（`:192-193`） | GPL | |
| **长发** | `HairChainsAlgorithm.kt:12-13` 「Builds the chain lattice and pendulums from source geometry and the preceding hair planes」；import `org.umamo.edit.withDeformerDeleted`（`:9`）；`HairChainsPhysics.kt:19-54` 按链生成摆锤组并处理表情输入脉冲 | GPL | |
| **手臂动作** | `ArmSwingAlgorithm.kt:10-11` 「Adds arm swing to the existing hanging-arm lattices. Body pose grids remain upstream」；要求 scaffold v2 与同 scaffold 的 body/face（`:23-33`） | GPL | |
| **身体站姿** | `algorithms/binding/.../BodyStance.kt:135` 「At full chibi proportions: the head larger, the chest wider, the torso and arms shorter, the legs shorter」 | GPL | |
| **IR** | `format-model/RigIR.kt:14-44` `RigIR(canvas, parameters, parameterLinks, parameterTree, parameterRoles, parts, rootChildren, rootPart, deformers, meshes, glues, renderRoot, textures, physics, clips, restPose, authoring, advanced, hitAreas)`；`:3-13` 文档：「The flat, evaluated rig every exporter consumes… with every generator already applied」 | MIT | 详见 §3.1 |
| **物理** | `format-model/Assets.kt:47-77` `Physics(groups, fps)` / `PhysicsGroup` / `PhysicsInput(parameter, weight, source, reflect)` / `PhysicsSegment(length, mobility, delay, acceleration)` / `PhysicsNormalization`——Cubism physics3.json 模型；运行时 `runtime/src/physics.rs`（333 行）「按 Cubism 运行时读取 physics3.json 的方式实现」（`RUNTIME.md:60`） | MIT | 摆锤模型 |
| **模拟** | `format-model/Advanced.kt:48-95` `SimulationIR` / `SimParticles` / `SimStretch` / `SimTriangles` / `SimBends` / `SimWelds` / `SimLongRange` / `SimStatic`；`ColliderIR`（`:97`）——XPBD 布料/头发 | MIT | 只在 p2lrt/web 目标携带（`ExportService.kt:78-79` `advanced = target.id == "p2lrt" \|\| "web"`） |
| **时间轴** | `Assets.kt:79-132` `Clip` / `ClipEvent(time, value)` / `Curve` / `CurveTarget`（`PartOpacity`/`ModelOpacity`/`EyeBlink`/`LipSync`）/ `CurveSegment`（`Linear`/`Bezier`/`Stepped`/`InverseStepped`） | MIT | |
| **修改器栈** | **不在 MIT IR 里**：IR 是「已求值、所有生成器已应用」（`RigIR.kt:4-6`）；栈本身在 GPL 侧 `src/main/.../core/modifier/RigModifierStack.kt`、`RigModifierPipeline.kt`、`RigModifierEvaluator.kt` 等（`find` 列出 60+ 文件）；MCP `modifier_stack`/`modifier_add`/`modifier_apply` 等（`MCP_AUTHORING.md:77-82`）；文档 `docs/zh/spec/MODIFIER_AUTHORING_AND_APPLY.md` | GPL | |
| **工程** | `.psd2live` = 未加密 ZIP v2（`PROJECT_FORMAT.md:8-10`）；布局 `:34-54`（`manifest.json`、`source/original.psd|cmo3`、`history/HEAD.json`、`history/nodes/`、`history/revisions/<key>.json`、`document/nodes/<类型>/<sha256>.json`、`document/clips/`、`document/bakes/`、`assets/`、`rig/objects/<sha256>.bin`、`rig/revisions/`、`thumbnail.png`）；「保存后的工程包含继续编辑所需的源素材与历史，不依赖原 PSD 路径」（`:8`）；作者态 Rig 用 `RigIrBinary`（MIT）编码（`:70-73`）；固化点 `rig_checkpoint`（`:58-62`）；扩展名判断 `ProjectFormatV2.kt:476`、`WorkspaceModelLoader.kt:11` | GPL（工程层）/ MIT（`RigIrBinary.kt`） | |
| **导出** | `ExportService.kt:34-45` 注册 10 目标 + `RasterTargets`；实验性目标 `spine/dragonbones/gltf` 不进编辑器菜单（`:32`）；`export(...)` 先写临时目录 `.export-*`，成功后 `ExportPublication.commit` 原子移入（`:60-71`）；`writeStaged`：`RigIdCheck` → `RigIrCompiler.compile(preview, tileArt = cmo3, simulations = advanced)` → `Compiler.export` → 附加 `InteriorLifecycle.losses`（`:74-90`）；报告名 `<base>.<target>.report.json`（`:57-58,92`） | GPL（Service）/ MIT（Compiler） | |
| **导出框架** | `format-compile/Export.kt`：`CapabilityProfile`（`:22-41`）、`enum Feature`（`:44-47`：STRUCTURE/BONES/SKINNING/WARP_LATTICE/PARAMETER_GRID/BLEND_SHAPES/BLEND_MODE/MASK/KEYED_DRAW_ORDER/GLUE/PHYSICS/TIMELINE/TEXTURE_SIZE/PARAMETERS）、`LossEntry(objectId, feature, handling: BAKED\|APPROXIMATED\|DROPPED, error, note)`（`:56-58`）、`ExportReport(target, compiler, files, losses)` + `toJson`（`:139-154`） | MIT | |
| **运行时（Rust）** | `runtime/Cargo.toml`（MIT，crate `p2l-runtime`，`cdylib`+`staticlib`）；`lib.rs:1-4` 「[`Rig::read`] loads a rig; [`Evaluator::evaluate`] deforms it… The C ABI in [ffi] wraps both」；模块 `advanced/behavior/clip/container/eval/expression/ffi/host/physics/png/pose/render/rig/sim/warp`（`:6-20`）；C 头 `include/p2l_runtime.h`（ABI 1.4，`:68-71`；`p2l_render` 软件光栅器 `:383`）；`.p2lrt` v2 容器（`P2LRT_V2.md:20-48`：32 字节头 + TOC + 16 字节对齐块 + CRC） | MIT | |
| **运行时（JVM 绑定）** | `format-eval/P2lRuntime.kt:14-19` 「loaded through JNA. [locate] finds it from the `psd2live.runtime.library` system property, the `PSD2LIVE_RUNTIME` environment variable…」；`load(bytes)`（`:76`）、`loadModel(bytes)`（`:86`）、`Native.load(…, Bindings)`（`:326`）、ABI 主次版本校验（`:327-332`） | MIT | |
| **运行时（编辑器预览）** | `P2lrtPreviewSession.kt:18-25` 「Previews the rig as the exported `.p2lrt` plays… The rig compiles on a thread of its own」；`load(model)`（`:75`）→ 后台 `compile`：`P2lrt.write(RigIrCompiler.compile(model, simulations = …))` → `runtime.loadModel(bytes)`（`:133-134`）→ `P2lrtGlRenderer.setRig`/`draw`（`P2lrtGlRenderer.kt:109,146`，LWJGL） | GPL（根项目 `render/`） | 编辑器侧真 GL 绘制，但属 GPL |
| **运行时（Web）** | `targets/web/WebTarget.kt:8-11` 「`index.html`, the player script `p2l.js`, the PSD2Live runtime as WebAssembly and the compiled `.p2lrt`. Served over http, it draws with WebGL (every color and alpha blend mode, masks and isolated groups), plays clips, blinks, breathes, follows the pointer and opens the mouth with a slider」；能力 `physics = PARAMETER_PENDULUM`（`:18`）；写出 4 文件（`:51-54`）；`p2l.js:2` 「MIT License」；`P2LPlayer`（`:184`）→ `WebAssembly.instantiate`（`:191`）→ `getContext("webgl", { stencil: true, alpha: true, premultipliedAlpha: true })`（`:411`，**WebGL 1**）；内置行为位 `BLINK=1, BREATH=2, LOOK=4, LIP_SYNC=8`（`:18`） | MIT | |
| **MCP** | `HeadlessMcp.kt:26` `java.awt.headless=true`；参数 `--port/--token/--store/--profile`（`:28`）；默认 store `~/psd2live-mcp`（`:31`，与编辑器历史隔离 `:20`）；默认 profile `CORE`（`:33`）；打印 `endpoint/token/profile/store/capabilities` 到 stdout（`:41-46`）。`AgentMcpController.kt:76` host `127.0.0.1`，Bearer 存 Java Preferences。`AgentMcpService.kt:48` `DEFAULT_MCP_PORT = 23871`；常量时间比较（`:154-158`） | GPL | 详见 §5 |

### 3.1 中立模型 IR（`format-model`）——鲸屿「实时表演契约」可对标结构

| IR 结构 | 数据类（文件:行号） | 对应鲸屿契约（路径存在，内部行为未在本子任务审计） |
| --- | --- | --- |
| 画布 | `Canvas(width, height, originX, originY, pixelsPerUnit)`（`RigIR.kt:54-58`） | `packages/shared-protocol/src/media.ts` / `character.ts` |
| 参数 | `Parameter`（`:60`）、`ParameterLink(horizontal, vertical)`（`:71`，XY 关联/摇杆）、`ParameterNode` 树 `Param`/`Group`（`:73-85`）、`ParameterRole(role, parameters)`（`:88`，如 `EyeBlink`/`LipSync`，`:19-20` 注释） | `animation.ts`（parameterRange / expression / gaze / lipSync 等任务书 §10 字段） |
| 部件 | `Part`（`:110`）、`ChildRef`（`PartRef`/`MeshRef`，`:90-92`）、`GroupMode`（`:96`）、`Composite`（`:99`） | `character.ts`（embodiment / parts） |
| 变形器 | `sealed interface Deformer`（`:120`）：`Warp`（`:134`，晶格）、`Rotation`（`:144`，枢轴/角度/缩放） | 鲸屿 `pose-skin.ts` 为静态姿势皮肤，无网格变形器概念 |
| 网格 | `MeshGeometry(positions, uvs, indices)`（`:159`）、`Mesh`（`:161`） | — |
| 关键形 | `KeyAxis`/`KeyCell`/`KeyGrid<F>`（`Keyforms.kt:4-14`）、`MeshOffsets`/`LatticePoints`/`Pivot`（`:20-26`）、`Channel` 枚举与 `Scalar/Color/Flag`（`:29-35`）、`MeshShape`/`PartShape`/`LatticeShape`/`PivotShape`（`:42-53`）、`BlendLimit`（`:59-61`）、`BlendBinding<S>`（`:64-67`「additive shape keyed on one parameter」） | — |
| 粘连/绘制树 | `GluePair`/`Glue`（`RigIR.kt:187-189`）、`RenderNode`/`RenderMesh`/`RenderGroup`（`:194-199`），`DEFAULT_DRAW_ORDER = 500`（`:46`） | — |
| 贴图 | `Textures`/`TileArt`/`TexturePage`/`PageSize`/`TilePlacement`/`TextureTile`/`SourceRef`（`Assets.kt:11-44`） | `asset-registry-v2.ts`（资产登记） |
| 物理 | `Physics`/`PhysicsSource`/`PhysicsInput`/`PhysicsOutput`/`PhysicsSegment`/`PhysicsNormalization`/`PhysicsGroup`（`Assets.kt:47-77`） | `animation.ts`（motionChannel 含「头发和尾部物理」通道） |
| 动作时间轴 | `Clip`/`ClipEvent`/`Curve`/`CurveTarget`/`TargetCurve`/`CurveSegment`（`Assets.kt:79-132`） | `action-runtime.ts` / `animation.ts`（motionId / fadeIn / fadeOut / interruptibility） |
| 高级（仅 p2lrt/web） | `AdvancedIR(virtualBones, simulations, colliders, expressions, hitAreas, pose)`（`Advanced.kt:9-26`）；`virtualBones: List<Deformer.Rotation>`「Skeleton bones the rig folded into its meshes' keyforms (no mesh hangs from them), as rotations the runtime evaluates only to skin those meshes」（`:10-14`）；`PoseIR`/`PoseEntry`（`:29-31`）；`ExpressionIR`/`ExpressionBlend`/`ExpressionParameter`（`:34-38`）；`HitAreaIR(id, name, meshes)`（`:41`）；`SimulationIR` 系列（`:48-95`）；`ColliderIR`（`:97`） | `animation.ts`（expression / lipSync / gaze / capabilities / renderReady） |
| 编辑器附带 | `Authoring`（`Assets.kt:139`）、`SourceFile`/`SourceLayer`（`:147-153`）、`PathPoint`/`DeformPath`（`:161-163`）、`VertexGroup(name, mesh, kind, weights)`（`:169`） | `character-studio-v2.ts`（角色工坊） |
| 值类型 | `Floats`/`Ints`/`Bytes`（`Values.kt:4-57`，私有数组包装）、`Rgb`（`:66`）、`ColorBlend`/`AlphaBlend` 枚举（`:74,81`） | — |

**FK / IK 在哪**：FK = `Deformer.Rotation` 父子链 + 每骨参数（编辑器骨架 `SkeletonBone.parentId`，`Skeleton.kt:63`；烘焙进 IR 后成为旋转变形器与参数关键形）。IK = 编辑器/烘焙期 `SkeletonIk.twoBone/ccd`（`SkeletonIk.kt:47,77`）。**运行时无 IK 求解**：Rust `advanced.rs` 只做「两骨线性混合」蒙皮（`RUNTIME.md:52`）。
**修改器栈在哪**：GPL 侧（§3 表「修改器栈」行）；MIT IR 中**不存在**栈，只有求值结果。
**动作时间轴在哪**：IR `clips: List<Clip>`（`RigIR.kt:30`）+ `ClipEvent`/`Curve`；运行时 `runtime/src/clip.rs`（357 行）。

---

## 4. 任务书 §7 九项重点验证结果

| # | 验证项 | 结论 | 证据（文件:行号） | 证据等级 | 置信 |
| --- | --- | --- | --- | --- | --- |
| 1 | 自动生成完整全身骨架 | **部分成立**：编辑器有上半身/下半身/头锚 + 双侧上臂/前臂/手 + 大腿/小腿/脚 + 尾链 + 翅膀；**但运行时腿不蒙皮**（腿挂在站姿 Warp 上、烘焙进关键形），虚拟骨骼只在高级模式为「有网格挂接的骨」做蒙皮 | `Skeleton.kt:36-48`；`SkeletonAutoBuilder.kt:319-323,395-413,479-529`；`Advanced.kt:10-14`；`P2LRT_V2.md:305,471`「挂在站姿 Warp 上的网格（腿）：保持烘焙。腿在站姿 Warp 中弯折，骨架没有为腿骨生成旋转框架，蒙皮无从取帧」 | 一手代码 + 规格 | 高 |
| 2 | Q 版角色腿部比例 | **未找到专项拟合规则**。臂比例固定 `UPPER_ARM 1.0 / FOREARM 0.85 / HAND 0.55`（`:47-49`）；腿「大腿≈小腿，膝盖取髋-膝 = 膝-踝」（`:386`）；肩 `0.55–1.45 × 半宽`（`:545`）、髋 `0.15–0.95 × 肩半宽`（`:551`）。`chibi` 因子存在但**只影响动作幅度**；运行时「大小变」参数在全 Q 版时头 +15%、胸 +8%、躯干臂 −6%、腿裙 −10% | `SkeletonAutoBuilder.kt:47-49,386,545,551`；`SkeletonAnatomy.kt:58-62,88-90`（消费者仅 `MotionSynth.kt`，`grep -rl` 核实）；`RigTuning.kt:194-201`；`SKELETON.md:25,57`；**无测试断言腿比例**（`SkeletonAutoScenario.kt` 仅 2 测试：`:21` 臂沿袖、`:35` 空模板不长尾/翅） | 一手代码 + 测试 | 高（确定「无专项」） |
| 3 | 动物耳朵及尾巴绑定 | **成立（GPL）**：`CreatureAlgorithm` 绑耳/尾/翅；`ChainKind.EAR` 2 节、`ANIMAL_TAIL` 3 节、`WING` 2 节；8×6 Warp 晶格 + ±1 加法形状 + 摆锤物理；骨架侧 `tail_1..n` 与分叉叶 | `CreatureAlgorithm.kt:17,41-44,140-157,159-189`；`ChainMotion.kt:34-36,149-150`；`SkeletonAutoBuilder.kt:479-492`；`Model.kt:20,36-37`（`EARS`/`TAIL`/`WINGS` 标签）；STATUS 自述尾巴「勉强／效果一般」（`STATUS.md:24`） | 一手代码 + 第三方自述 | 高（存在）；效果低置信 |
| 4 | 长发与披肩物理 | **长发成立（GPL）**：前/侧/后发 + 呆毛 + 发尾链，可叠加 XPBD 模拟（`SimulationIR`）；**披肩：未找到**（`cape|披肩|cloak|shawl|mantle` 在 src/algorithms/docs 0 命中；`SemanticTag` 31 种与 `ChainKind` 11 种均无） | `HairChainsAlgorithm.kt:9,12-13`；`HairChainsPhysics.kt:19-54`；`ChainMotion.kt:26-30`；`Advanced.kt:48-95`；`Model.kt:9-39` | 一手代码 + grep | 高 |
| 5 | 手臂动作 | **成立（GPL，编辑器侧）**：`ArmSwingAlgorithm` 在悬挂臂晶格上加摆动；骨架 `UPPER_ARM/FOREARM/HAND` + `SkeletonIk`；预设手势（挥手、双臂收放、抬手等，`SKELETON.md:55-57`）。**Agent 实测「挥手动作」未测** | `ArmSwingAlgorithm.kt:10-11,23-33`；`Skeleton.kt:40-42`；`SkeletonIk.kt:47,77`；`SKELETON.md:55-71`；`STATUS.md:21` | 一手代码 + 第三方自述 | 高（存在） |
| 6 | 编辑操作原子性 | **成立**：1..128 条编辑同一候选文档链、全成功才提交一个历史节点；`editMutex` 串行 → `state` CAS（不符抛 `WorkspaceConflict`）→ 分析/生成中抛 `WorkspaceBusy` → `result.applied` 才发布；`(project_id, request_id)` 幂等；几何检查在正式 CAS 前执行 | `WorkspaceDocumentBatch.kt:71,77`；`WorkspaceHost.kt:142-165`（`:147` 冲突、`:149` busy、`:157-160` 发布）；`WorkspaceRequestExecutor.kt:18-21,37-50,64-65`；`WorkspaceDocumentEdits.kt:9-10`「pure candidate edits… new WorkspaceDocument」；`MCP_AUTHORING.md:294,298`；测试 `HeadlessHostScenario.kt:64-85` | 一手代码 + 测试 | 高 |
| 7 | 工程保存及重开 | **成立**：`.psd2live` ZIP v2，内容寻址文档节点 + 完整历史树 + 原始 PSD/CMO3 + 作者态 Rig（`RigIrBinary`）；保存后不依赖原 PSD；固化点每 32 条写出；无窗口模式下保存→重开 revision 一致有测试 | `PROJECT_FORMAT.md:8,10,30,34-54,56,60,73`；`ProjectFormatV2.kt:476`；`WorkspaceModelLoader.kt:11`；`HeadlessHostScenario.kt:79-80,85` | 一手代码 + 规格 + 测试 | 高 |
| 8 | 模型导出损失报告 | **成立**：每个目标声明 `CapabilityProfile`；`CapabilityScan` 产出 `LossEntry(objectId, feature, BAKED\|APPROXIMATED\|DROPPED, error, note)`；报告 `<base>.<target>.report.json` 随文件 staged 后原子发布；另有内部造型损失附加 | `Export.kt:22-58,139-154`；`ExportService.kt:57-71,89,92`；`WebTarget.kt:49`（`CapabilityScan.scan(ir, capabilities, options)`）；`EXPORT_TARGETS.md:150`「损失报告」 | 一手代码 | 高 |
| 9 | 运行时真实加载 | **部分成立**：编辑器 `P2lrtPreviewSession` → `P2lrt.write(RigIrCompiler.compile)` → JNA `loadModel` → LWJGL 真绘制（GPL 侧）；Web `P2LPlayer` → wasm → WebGL1 真绘制（MIT）。**验证口径**：数值一致性（顶点 < 0.02 px / 透明度 < 1e-4 / 绘制顺序 < 1e-3）；Rust `p2l_render` vs Kotlin `SoftwareRasterizer` 像素差 ≤ 1（两个软件光栅器之间）；WebGL 像素比对为**人工开发工具**。**未找到自动化「PSD → .p2lrt → GPU 真实像素」测试** | `P2lrtPreviewSession.kt:133-134`；`P2lrtGlRenderer.kt:109,146`；`p2l.js:184-191,411`；`p2lrt-conformance.rs:153-156,502`；`SoftwareRenderParityTest.kt:126,139,149,158-159`；`WebPlayerCheckTool.kt:27-28,274,291`；`RUNTIME.md:46`（绘制顺序「未与原生渲染逐帧比对」）、`:56`（`--sim-rig` 0.21/0.22 px，作者自述） | 一手代码 + 作者测试 + 作者自述 | 中（代码存在=高；真实 GPU 像素=未验证） |

---

## 5. MCP Authoring 真相（任务书 §15 第一批五操作）

| 项 | 事实 | 证据 |
| --- | --- | --- |
| 传输与鉴权 | Streamable HTTP（`/mcp`）+ **Bearer token**（32–256 个 `[A-Za-z0-9_-]`，可重生成）；不建议用已废弃的 `/sse`；仅 stdio 的宿主用 `tools/mcp_proxy.py`（读 `PSD2LIVE_MCP_ENDPOINT`/`PSD2LIVE_MCP_TOKEN`，Windows 下可读应用保存值） | `MCP_AUTHORING.md:14-15`；`AgentMcpClientConfigs.kt`（stdio 代理配置）；`AgentMcpService.kt:154-158`（SHA-256 摘要常量时间比较） |
| 回环绑定 | **是**，host `127.0.0.1` | `AgentMcpController.kt:76` |
| 默认端口 | **23871**（可设 1024–65535） | `AgentMcpService.kt:48`；`MCP_AUTHORING.md:18` |
| 令牌存储 | 用户偏好（Java Preferences `agent_mcp_bearer_token`）；「令牌允许编辑当前工作区，应保留在本机宿主配置中」 | `AgentMcpController.kt`；`MCP_AUTHORING.md:18,20` |
| **无 GUI 入口** | **是**：`psd2live mcp [--port N] [--token T] [--store DIR] [--profile core\|full]`，`java.awt.headless=true`，独立 store `~/psd2live-mcp`（与编辑器历史隔离），默认 profile `CORE`；启动时把 **endpoint 与 token 打印到 stdout** | `HeadlessMcp.kt:20,26,28,31,33,41-46`；`CHANGELOG.md:239`「无窗口 MCP」 |
| 工具集 | `CORE`（精简）与 `FULL`；族工具 `{op, request, wait_ms}` 调 `<族>_<op>` | `MCP_AUTHORING.md:22-34`；`AgentToolCatalog.kt`（从 `WorkspaceOperationRegistry.definitions()` 动态生成） |
| `workspace_overview` | 意图工具之一，定义在 `WorkspaceIntentOperations.kt` | `MCP_AUTHORING.md:37,46`；`src/main/.../application/WorkspaceIntentOperations.kt` |
| `workspace_inspect` | `request.scope ∈ project/settings/preview/generation/objects/layers/parameters/physics/swings/paths/simulations/interiors/vertex_groups`；返回 `project_id`、`state`、`quality.*` 观察报告（覆盖冲突、再生成合并、骨架绑定失效等） | `MCP_AUTHORING.md:16,57` |
| `workspace_list_operations` | 列出注册表公开操作与 schema（本文未单独展开，`AgentToolCatalog.kt` 为发布层） | `AgentToolCatalog.kt`；`MCP_AUTHORING.md:48` 起「公开工具速查」 |
| `workspace_preview_edits` | **dry-run**：`state` + 1–128 条 `edits`；与正式提交相同的有序候选准备、重建、几何检查，**不调用投影或 CAS**；返回 `dry_run:true, revision, candidate_revision, would_change, would_commit, changed, diagnostics`；不发布文档/姿态/历史/资源 | `WorkspaceDocumentBatch.kt:89`；`WorkspaceHost.kt:132-136`；`MCP_AUTHORING.md:55,300` |
| `workspace_apply_edits` | `state` + 1–128 条；全成功后提交**一个**历史节点；返回任务句柄（`project_id, state, history_node_id, revision, applied, edit_count, changed, geometry_diagnostics, atlas_fit, notices`） | `WorkspaceDocumentBatch.kt:71,77,119-125`；`WorkspaceHost.kt:142-165` |
| revision / 锁定 / 冲突 | `state` = 不透明令牌，「Includes load generation and durable version; history node IDs are not state tokens」；不符 → `state_conflict`（带 `expected_state/actual_state`）；`project_id` 不符 → `project_conflict`；分析/生成中 → `workspace_busy`；同 `request_id` 不同参数 → `request_id_reused`。**无显式「锁定工程」API**——锁 = 进程内 `editMutex` + `state` CAS + `project_id` 绑定 | `WorkspaceRequestExecutor.kt:15-21,96-98`；`MCP_AUTHORING.md:280-284`；`AGENT_DESIGN.md:26`「state 用于乐观并发控制」 |
| **用户批准** | **代码层不存在**。dry-run 只是 Agent 可选调用的工具；`apply_edits` 直接提交。`AgentMcpService` 的 instructions 明说「A write updates the model and creates history; it is not an uncommitted preview」。「建模者决定…最终验收」是**角色分工描述**，不是闸门 | `AgentMcpService.kt`（instructions 段）；`AGENT_DESIGN.md:14-18,38-41` |
| 与任务书 §15 的差距 | 「读取实际工程 revision」✅（`state`/`revision`）；「编辑前锁定目标工程」⚠️ 只有 CAS 等价物；「先 dry-run」⚠️ 需鲸屿 Bridge 强制先调 preview；「由用户批准正式变更」❌ **必须由鲸屿侧实现**（PSD2Live 不提供）；「Token 不进日志」⚠️ HeadlessMcp 把 token 打到 stdout，鲸屿接入时须捕获而不记录 | 本表各行 |

---

## 6. 测试与证据

### 6.1 与 pipeline / skeleton / export / mcp / batch 相关的测试

| 测试 | 断言 | 文件:行号 | 默认套件是否执行 |
| --- | --- | --- | --- |
| `SkeletonAutoScenario.armsRunAlongTheirSleeves` | 合成立绘上每侧臂关节 y 在 134 ± 9 px、关节沿袖向外、手距中线 118–134 px | `src/test/kotlin/io/github/psd2live/scenario/SkeletonAutoScenario.kt:21-31` | 是 |
| `SkeletonAutoScenario.emptyTemplateLayersGrowNoTailOrWings` | 几像素的占位层不长尾/翅，但保留四肢 | `:35-40` | 是 |
| `HeadlessHostScenario.anAgentBuildsAProjectWithoutAWindow` | 无窗口下经 MCP CORE 建→布局→生成→渲染（`referenceDifference` 非空）→保存（无 unsaved、路径一致）→**重开 revision 一致**→导出 | `scenario/HeadlessHostScenario.kt:64-87` | 是 |
| `AgentReadBackScenario` / `EditorAndAgentScenario` | 引用 `workspace_apply_edits`/`preview_edits` 的读写回读与编辑器/Agent 并发编辑 | `scenario/AgentReadBackScenario.kt`（188 行）、`EditorAndAgentScenario.kt`（753 行） | 是（内容未逐行审读） |
| `AgentMcpSessionTest` | 仅诊断事件计数/关闭原因，**不测工具行为** | `agent/AgentMcpSessionTest.kt:7-28` | 是 |
| `ExportTargetsScenario.anAuthoredCharacterThroughEveryTarget` | 全目标导出字节级可复现；VTS 包只引用自己写的文件；**p2lrt 数值 `worst < 0.5 px`**；sprite 非空；CMO3 经官方 Core `csmHasMocConsistency == 1` | `tools/ExportTargetsScenario.kt:29,36,54,66,79,93,113` | **否**（`PSD2LIVE_TOOLS=1`） |
| `RuntimeConformanceTool` | 生成随机 rig + 样例的 `rig.p2lrt / poses.bin / expected.bin` 供 Rust 对拍 | `tools/RuntimeConformanceTool.kt:19-26` | **否** |
| `WebPlayerCheckTool.check` | 合成 rig 覆盖全部颜色×透明混合模式、隔离组、蒙版；导出 web 文件夹 + `check.html`，**人工**起 http 并在浏览器比对 `gl.readPixels` 与 `reference.rgba`，结果写 `#result` | `tools/WebPlayerCheckTool.kt:18-29,274,291` | **否 + 人工** |
| `SoftwareRenderParityTest.theRuntimesRendererDrawsAsTheReferenceRasterizer` | Rust `p2l_render` vs Kotlin `SoftwareRasterizer` 逐像素，`worst <= 1` 通道差，`drawn > w*h/4` | `format-eval/src/test/.../SoftwareRenderParityTest.kt:126,139,149,158-159` | 是，但无原生库时 `assumeTrue` 跳过（`NativeRuntimeFixture.kt:7-13`；CI 用 `PSD2LIVE_NATIVE_REQUIRED=1` 强制） |
| Rust 内嵌测试 | `tests.rs` 11、`format_tests.rs` 15、`advanced_tests.rs` 8、`ffi_tests.rs` 25、`clip.rs` 3、`png.rs` 3、`render.rs` 2 等（`#[test]` 计数） | `runtime/src/*.rs` | `cargo test`（本轮未运行） |
| MIT 模块测试规模 | `format-model` **0**、`targets/runtime` **0**、`targets/raster` **0**、`format-compile` 4 文件、`format-eval` 4 文件、`targets/web` 1（`WebTargetTest.kt` 29 行）；文档提到的 `P2lrtTest.kt` **仓库未找到** | `find` 核实 | — |

### 6.2 端到端「PSD → p2lrt → 真实渲染像素」

**未找到自动化版本**。最接近的三件：(a) `ExportTargetsScenario`（全管线 + 数值 0.5 px，开发工具门控）；(b) `SoftwareRenderParityTest`（像素级，但对象是两个软件光栅器，且不经过 PSD）；(c) `WebPlayerCheckTool`（真 WebGL 像素，但人工开浏览器读结果）。

### 6.3 docs 里的 Agent 实测报告（`STATUS.md`，鲸屿口径：**[DOC-ONLY] 第三方自述**）

- 实测表 `STATUS.md:13-30`：添加小装饰与开关（已验证/可用/3 样本/gemini3.8f）、参数调整（已验证/很好/**环境与样本待补**）、表情与动作差分（少量验证/勉强/2 样本）、**头发拆分与遮挡补全（已验证/不可用/3 样本/gpt6-astra）**、尾巴变形与物理（已验证/勉强/「容易完成，但效果一般」）；表情/姿势/动作 Event、简单图层切分、口腔拆分、**挥手动作**、循环动作、关键形多键、网格手工修正、绘画会话、点击区域、物体复制粘贴等 **13 项「未测」**。
- `:36`「少量成功样本不代表在其他素材上同样稳定」。
- 「2026-11-14 架构优化验收」段：作者自述全量 `test --rerun` 1,344 项、1,200 通过 / 144 开发工具跳过、零失败；性能环境 i9-14900HX / 64 GiB / RTX 4080 Laptop；离屏正确帧 180 样本、真实编辑至窗口正确帧 70 帧 2,520 像素——**均为作者环境，鲸屿未复现**。
- 验收口径（`AGENT_DESIGN.md:36-41`）：前置 state 检查 → 批量试运行再提交 → **保存并重开一致** → 预览截图与 `.psd2live.json` 损失报告。`STATUS.md`「如何提交新记录」明说「仅有参考图、工具成功返回或单张截图，不足以证明任务完成」。

---

## 7. 鲸屿对应能力与重复建设风险

（鲸屿路径均已在 worktree `fa38009` 确认存在；**内部行为由差距审计主任务负责，本表只做能力定位**。）

| PSD2Live 能力 | 鲸屿现有落点 | 重复建设风险 | 建议 |
| --- | --- | --- | --- |
| 中立 IR（参数/部件/变形器/网格/物理/动作/表情/点击区域） | `packages/shared-protocol/src/animation.ts`、`character.ts`（契约先行） | 中：若为 p2lrt 另造一套 IR 会双写 | 以 `animation.ts` 的参数驱动字段为主，p2lrt 参数经映射进入，不复制 RigIR |
| 实时网格变形 + WebGL 绘制 | `packages/pet-renderer/src/{webm-renderer,pose-skin,spritesheet-renderer}.ts`（视频/静态姿势/序列帧，**无网格变形**） | **无重复**——这是鲸屿空白 | 任务书 §9 的 LivLivRenderer PoC 是首选；p2lrt 作第二候选（§8） |
| 参数驱动呼吸/眨眼/视线/口型 | `voice-runtime/src/lip-sync.ts`、`pet-renderer/src/ambient-gate.ts`（程序化闲时） | 低 | p2lrt 的 `parameterRoles`（EyeBlink/LipSync）可直接接 `LipSyncFrame` |
| 动作时间轴 / 动作编排 | `pet-renderer/src/action-runtime.ts`、`ended.ts`、`squash.ts` | 中 | p2lrt `Clip/ClipEvent` 与 `action-runtime` 的 motionId/ended 语义对齐即可，不引入其编辑器时间轴 |
| 可编辑角色源工程 | `apps/desktop-host/src/main/character-studio-v2.ts`（角色工坊） | **无重复**——鲸屿无 rig 源工程 | 不自研；`.psd2live` 留在外部 GPL 应用 |
| 资产登记（贴图页/图块/来源） | `asset-registry-v2.ts`、`media-gateway.ts` | 低 | 只登记 `.p2lrt` + 贴图页 + 权利来源 |
| 导出损失报告 | 无对应 | 低 | 作为「QA Report」逻辑资产类别登记（任务书 §18） |
| MCP 编辑服务 | 现有 MCP Bridge + Capability SDK | **禁止重复**：不要再写一个 MCP 客户端 | 通过既有 Bridge 接 PSD2Live 独立应用；批准门在鲸屿侧实现 |
| 原子批量编辑 / 历史树 | 鲸屿无对应（资产为生成式，非编辑式） | 无重复 | 仅思想借鉴（CAS + 幂等键 + 候选链） |

---

## 8. 复用方式

### 8.1 可直接复用（MIT，保留版权头）

| 组件 | 用途 | 条件 |
| --- | --- | --- |
| `runtime/`（Rust `p2l-runtime`）+ `include/p2l_runtime.h` | 本地原生播放器 / 离屏烘焙求值 / 软件光栅器 `p2l_render` | 依赖仅 `miniz_oxide`/`ruzstd`（宽松）；保留 MIT 头 |
| `targets/web/.../p2l.js` + `p2l_runtime.wasm`（或自行 wasm-build） | Electron 内 WebGL1 播放器 | **WebGL 1**（非 WebGL 2）；需验证 Electron 透明窗口 + `premultipliedAlpha` |
| `format-model`（IR 数据类）+ `format-compile`（`ExportReport`/`LossEntry`/`CapabilityProfile`） | 若鲸屿未来有自己的 IR→p2lrt 写出器，或借鉴损失报告结构 | 纯 Kotlin；鲸屿是 TS，只能**借结构不借代码** |
| `targets/runtime`（`P2lrt.kt` 写出器） | IR → `.p2lrt` | 需要先有 IR（见 8.2 约束） |
| `runtime/bindings/csharp`、`unity`、Godot 节点 | 非鲸屿目标平台 | 不采用 |

### 8.2 ★ MIT 运行时路线的结构性约束：「运行时 MIT、生产链 GPL」

- `.p2lrt` 是「编译后 IR 的紧凑表示」（`RUNTIME.md:29`），**不是可编辑工程**（`P2LRT_V2.md:18` 非目标：可编辑工程格式）。
- IR 的生产者 `RigIrCompiler`（预览模型 → IR）在**根项目**（`EXPORT_TARGETS.md:25`），预览模型来自 GPL 的 PSD 读取、分析、`RigBuilder`、修改器栈（§3 表）。
- MIT 侧只能做 **IR → .p2lrt → 播放**。鲸屿**没有** MIT 的 PSD→IR 工具链；自己从 PSD 生成 IR 等于重写 PSD2Live 的 GPL 核心。

**可选路径**：

| 路径 | 做法 | 优点 | 代价 / 风险 |
| --- | --- | --- | --- |
| **① 外部 GPL 应用产 .p2lrt + 鲸屿 MIT 运行时播放**（**建议首期 PoC**） | 用户/Operator 在独立 PSD2Live 应用里导入 PSD → 生成/编辑 → 导出 `web` 目标（`index.html + p2l.js + p2l_runtime.wasm + model.p2lrt`）或 `p2lrt` 目标；鲸屿只消费 `.p2lrt` + 贴图页 | 零 GPL 代码进入鲸屿仓库；与任务书 §7「编辑器及 GPL 模块作为外部独立工具使用」一致 | **不自动解决许可问题**（任务书明令）：L2/L3 需 owner/法务判断；模型生产依赖人手操作外部应用；Agent 编辑需经 MCP Bridge（§5）且批准门由鲸屿补 |
| ② 仅思想借鉴自研 | 借 `ChainKind` 参数化链、`LossEntry` 报告结构、`state` CAS + 幂等键、`parameterRoles` 等思想，在鲸屿 TS 侧自研 | 许可最干净 | 工程量最大；短期无实时网格渲染能力 |
| ③ 放弃 | 不接 p2lrt；只用 LivLiv 路线（任务书 §4/§9） | 聚焦 | 失去「PSD→全身骨架→多目标导出」这条现成的素材生产链参考 |

**路线 ① 的技术前提（PoC 必须实测）**：Electron 渲染进程 WebGL1 可用性与 `premultipliedAlpha` 透明合成；`P2LPlayer` 在透明窗口的首帧真实像素；快速角色切换时旧 wasm 实例释放；WebGL context 丢失恢复；参数映射（`ParamAngleX/Y/Z`、`ParamEyeLOpen`、`ParamMouthOpenY` 等 Cubism 标准参数名 ← `LipSyncFrame`/gaze/blink）。

---

## 9. 产品价值十问

（任务书未列十问原文，以下为本文默认框架；每问附本文证据。）

| # | 问题 | 回答 | 证据 |
| --- | --- | --- | --- |
| 1 | 解决什么问题 | 把 PSD 立绘变成可实时驱动的二维角色（参数变形 + 摆锤/XPBD 物理 + 动作 + 表情），并导出到 Cubism/Spine/DragonBones/glTF/Unity/自家 p2lrt/web | §3 表 |
| 2 | 谁用 | 建模者（GUI）与外部 Agent（MCP） | `AGENT_DESIGN.md:14-18` |
| 3 | 用得多频繁 | 角色资产生产期一次性 + 编辑期反复；运行时每帧 | — |
| 4 | 现有替代 | Cubism Editor（专有）、Spine、Live2D Halfbody Skill（另一参考仓）、鲸屿现状（生图 + WebM/Sprite） | 任务书 §1 |
| 5 | 引入成本 | 路线①：外部应用 + 导出步骤 + 鲸屿播放器 PoC；路线②：自研 PSD 拆层/绑定/物理 | §8.2 |
| 6 | 风险 | GPL 生产链（L2/L3）；腿不蒙皮；无披肩；Agent 实测质量低；WebGL1 | §1、§2.4、§4 |
| 7 | 独特价值 | 中立 IR + 损失报告的多目标导出框架；Rust/wasm MIT 运行时；原子 MCP 编辑 | §3 |
| 8 | 可度量指标 | 模型加载耗时、首帧像素、P50/P95/P99 帧时间、参数端点像素差、导出损失条目数 | 任务书 §19 |
| 9 | 集成路径 | 能力中心登记 Renderer（p2lrt）+ Runtime Model（.p2lrt）+ Rig Source Project（.psd2live，外部）+ QA Report（损失报告） | 任务书 §18 |
| 10 | 结论 | **值得做路线 ① 的 PoC**，但先过 §2.4 法务清单；不建议路线 ② 短期投入 | 本文 |

---

## 10. 验收方法

| 对象 | 方法 | 通过标准 | 证据等级 |
| --- | --- | --- | --- |
| 许可切分 | 复跑 §2.1 的 `grep -ril umamo` 与 `md5` 比对；法务回执 §2.4 | 全部 MIT 模块 0 命中；L1–L6 有书面结论 | 文档 |
| `.p2lrt` 播放（Electron） | 加载由外部 PSD2Live 导出的样例（CC0 `star_lan` 或 tml），透明窗口截图 | 首帧有真实像素；与 PSD2Live web 播放器同参数截图像素差 ≤ 阈值（待定） | [E2E-HOST] → 真机 [REAL-DEVICE] |
| 参数驱动 | 脚本驱动 `ParamAngleX`/`ParamEyeLOpen`/`ParamMouthOpenY` 端点，逐帧截屏 | 端点像素可辨、无撕裂；与编辑器预览对比 | [REAL-DEVICE] |
| 口型/眨眼/视线 | 接 `LipSyncFrame` 与 gaze → p2lrt 参数 | 不以音量包络冒充音素；取消后嘴型复位 | [REAL-DEVICE] |
| 物理尾巴/头发 | 甩头后观察摆动衰减 | 无爆炸/穿模；与编辑器一致 | [REAL-DEVICE] |
| 快速切换 / context 丢失 / 资源释放 | 连续切换 10 次；`WEBGL_lose_context` 扩展触发 | 旧模型不覆盖新模型；无泄漏 | [E2E-HOST] |
| MCP 五操作 | 经鲸屿 MCP Bridge 对独立 HeadlessMcp 调用 overview → inspect → list → preview → （用户批准）→ apply | preview 返回 `dry_run:true`；apply 前有批准记录；state 冲突被正确拒绝 | [E2E-HOST] |
| 性能 | Mac mini M4 与 Windows/RX6600XT 各测单桌宠/双桌宠/OBS 并发 | 帧时间 P50/P95/P99、丢帧、GPU/内存记录 | [REAL-DEVICE] |

---

## 11. 建议工单（占位编号，每单业务源码 ≤ 8 文件；均以 `docs/v2/ROADMAP.md` 唯一 NEXT 为准）

| 占位编号 | 名称 | 文件预算 | 产出 |
| --- | --- | --- | --- |
| `RT2D-P2L-00` | 许可判断与路线决策（无法代码） | 0 | §2.4 L1–L6 的 owner/法务书面结论；决定 ①/②/③ |
| `RT2D-P2L-01` | p2lrt 播放器 PoC（Electron 内 WebGL1） | ≤ 6：`packages/pet-renderer/src/p2lrt-renderer.ts`、`p2lrt-renderer.spec.ts`、`index.ts`、`types.ts`、`apps/desktop-host/src/renderer/pet-stage/main.ts`、1 个样例加载器 | 首帧真实像素截图；参数端点截屏；性能基线 |
| `RT2D-P2L-02` | 实时表演契约 → p2lrt 参数映射 | ≤ 5：`shared-protocol/src/animation.ts`（若需扩字段）、`pet-renderer/src/p2lrt-param-map.ts`、spec、`voice-runtime/src/lip-sync.ts`（适配）、`action-runtime.ts` | 确定性映射表；LLM 只输出高层语义 |
| `RT2D-P2L-03` | 资产登记：Runtime Model / Rig Source Project / QA Report | ≤ 6：`asset-registry-v2.ts`、`character-studio-v2.ts`、`ecosystem-host.ts`、`shared-protocol/src/ecosystem.ts`、`registry.ts`、`media.ts` | 三类逻辑资产登记 + 权利来源字段 |
| `RT2D-P2L-04` | MCP Bridge 接 PSD2Live HeadlessMcp（五操作 + 批准门） | ≤ 8：MCP Bridge 客户端、`autodrive-host.ts`（权限：游戏/直播中拒绝）、凭据管理、批准 UI 状态、spec ×2、`v2-kernel-host.ts` | dry-run 强制先于 apply；批准记录；token 不进日志 |
| `RT2D-P2L-05` | 导出损失报告消费 | ≤ 4：QA Report 解析器、spec、`asset-registry-v2.ts`、UI 一处 | 解析 `<base>.<target>.report.json` 并展示 DROPPED 条目 |

---

## 12. 复评记录表

| 日期 | 工单 | 结论变化 | 原因 / 证据 |
| --- | --- | --- | --- |
| 2026-11-30 | 子任务 E（本档案） | 初版建立。**许可**：Gradle 层 MIT/GPL 切分成立（14 个模块 0 处 import umamo）；**新增两个缺口**——4 个模块无许可声明（`algorithm-api`/`algorithm-worker`/`algorithms:physics`/`algorithms:motion`）、「.p2lrt 生产链在 GPL 侧」。**机制**：IR/导出框架/原子编辑/骨架/链绑定逐文件定位；**腿运行时不蒙皮**（`P2LRT_V2.md:471`）、**无披肩绑定**、**无代码级用户批准门**。**测试**：未找到自动化「PSD→p2lrt→GPU 像素」测试；Agent 实测为 [DOC-ONLY] 自述且多项不可用/未测 | 固定 commit `75ff3ed` 只读深读：settings/build × 23、必读 5 核心文件、format-model 全部 5 文件、format-compile Export.kt、format-eval P2lRuntime.kt、runtime Cargo/lib/conformance/header、targets/web 全部、agent/ 4 文件、HeadlessMcp、WorkspaceDocumentBatch/Host/RequestExecutor、Skeleton*/ChainMotion/CreatureAlgorithm/ArmSwing/HairChainsPhysics、docs 12 篇、licenses 全部、THIRD_PARTY_NOTICES 全文、测试 348 文件按内容检索 |
