# REFERENCE — RuiC-2D 逐文件深读 + 格式兼容矩阵

> 仓库：https://github.com/HRuiCcc/RuiC-2D ｜ 固定 commit：`951f4a51ac7e90b2450a52c169ec6f603aca2a3e`（2026-11-24，公开历史共 18 个提交，起点 `bcfe748` 2026-11-06「开源发布」）｜ 许可证：**代码 MIT（© 2026 HRuiCcc）**，详见 §2
> 分析方式：只读逐文件深读（必读清单全部文件 + `git log/show` + `grep` + `node -e` 解析 JSON + `unzip -l/-p` 只读探测 `.livliv` 包）；**未执行任何安装、构建、启动或脚本**。分析日期：2026-11-30
> 证据等级口径：[CODE] 一手源码 ｜ [TEST] 仓库自带测试断言 ｜ [DOC-ONLY] 仅文档/自述 ｜ [ARTIFACT] 仓库内产物文件 ｜ UNVERIFIED 本轮无法验证。所有行号相对参考仓根 `reference-clones/ruic-2d/`；鲸屿行号相对 worktree 根。

---

## 1. 结论摘要

**整体置信：高置信（代码级）/ 运行时像素与生图链路 UNVERIFIED（按纪律未运行）。**

RuiC-2D 是一个 **Node 原生 HTTP + Python(OpenCV/Pillow) 图像流水线 + 浏览器 WebGL2 运行时** 的本地单图→可动形象编辑器。它的真正价值不在"编辑器 UI"，而在三段可独立移植的 **MIT 算法/机制**：① 纯 `struct` 手写的 PSD 分层读取器（无 psd-tools 依赖，`tools/psd_import.py`）；② 以 3 个锚点（左眼/右眼/嘴）纯几何推导整份 rig + MediaPipe 关键点覆盖眼轮廓（`tools/pipeline.py:18-42`）；③ 生成差分图导入时的 **ECC 平移配准 + 目标蒙版外像素强制回填**（`tools/art.py:26-38`）。格式上，`.yxavatar`（工程 zip）→ `.mavatar`（Mesh Avatar 兼容包）**有损单向**（精细层合并回底图、配音丢弃），`.livliv` 与两者之间 **代码中未找到任何转换路径**（RuiC 只是用 vendored LivLiv Player 播放它）。

两条红线必须说清：**(a)** 生图链路用 `codex exec --skip-git-repo-check --approve-for-me`（`art-service.mjs:19`）以仓库根为 cwd 执行——这正是任务书禁止复制的"Codex 自动批准/未授权进程执行"机制，且 HTTP 面无 token（`server.mjs:40` 仅在有 Origin 头时校验）；**(b)** 已删除的 AI 对话功能在公开 git 历史中**没有删除提交**（TEST-REPORT.md:3 自述开源前已移除），残留物是 `projects/*/ai-history/*` 与 `qa-evidence/ai-parameter-plans.json`，内容为 Codex 输出结构化 rig 修改操作，**不移植**。测试面只有 6 个 Node 用例（子进程/服务存活 + 自造 PSD），`qa-evidence/` 是自述 JSON 而非断言输出；`imagegen-proof.json` 只对 1/8 个素材声明"CLI 实际执行"，其余 7 个为作者会话内生图 [DOC-ONLY]。

对鲸屿最重要的建议：**不要搬编辑器，搬"导入三件套"**——PSD 读取器（纯 TS 重写）、三点锚点→rig 草案、配准+蒙版守恒导入报告——分别落 3 张 ≤8 文件工单；实时预览/跨进程同步走既有 LivLiv PoC 与 `webui-server.ts` 鉴权通道，**不引入 BroadcastChannel**。

---

## 2. 许可证与权利

| 组件 | 许可 | 证据（文件:行号） | 对鲸屿的结论 |
| --- | --- | --- | --- |
| RuiC-2D 自有代码（server.mjs / lib / tools / public/app.js 等） | **MIT**，© 2026 HRuiCcc | `LICENSE:1-3`「MIT License / Copyright (c) 2026 HRuiCcc」；`README.md:235-236`「代码是 MIT」 | 可移植，保留版权头与许可文本 |
| `public/vendor/mesh-avatar.js`（4464 行运行时） | **MIT**，© 2026 Yuki Shindo | `public/vendor/mesh-avatar.js:1`「YOUXING_EDITOR_EXTENSION — additive local editor API; upstream © 2026 Yuki Shindo, MIT」；`public/vendor/LICENSE-mesh-avatar.txt:1-3` | 上游为 **`shinshin86/mesh-avatar-studio`**（Yuki Shindo / AITuber OnAir；GitHub 页面「License」节：代码 MIT，示例角色 Miko 不在 MIT 内）[web, 2026-11-30 访问]。**注意 README.md:246 写"参考"，实际是 vendored 的改版构建**：`tools/extend-runtime.py:1-36` 用字符串替换就地给运行时加编辑器 API（detail layers / setEditorMesh / setLayerVisible / getViewport）→ 这是 MIT 衍生作品，须保留版权与许可；升级上游须重打补丁（维护风险，见 §6.5） |
| `tools/upstream-build-layers.py`（切层算法） | MIT（同上，来自上游 `tools/build-layers.py`） | `tools/upstream-build-layers.py:1-6` 英文 docstring「Run with: uv run … tools/build-layers.py」 | 可移植（眼球 24 列曲线、unblend 线稿分离、fill_skin 膜方程、Lab k-means 发mask） |
| `public/vendor/livliv/`（LivLiv Player 运行时构建） | **Apache-2.0**，© 2026 LivLiv | `public/vendor/livliv/LICENSE:1-2`；`public/vendor/livliv/NOTICE:1-5`「Copyright 2026 LivLiv … featured characters … are not licensed under the Apache License 2.0」 | 可用；须随分发保留 LICENSE + NOTICE。细节归 livliv-player 子任务 |
| `characters/*.livliv`（21 位精选角色） | **LivLiv 精选角色许可 v1.0（2026-11-06）——非商业口径** | `characters/LICENSE.md:3`「版本 1.0」；`:9`「用于非商业用途」；`:10`「个人创作者…平台收入…也算非商业」；`:19`「商业用途：公司或组织…需要先取得同意」；`:18`「禁止单独分发」；`:20`「禁止训练 AI」；包内 `d01.livliv!model.json` `meta.license.text`：「LivLiv Featured Characters License 1.0: free for non-commercial use with credit…」 | **不得作为鲸屿可用资产入库**；仅可 `DEV_ONLY_NON_COMMERCIAL` 参考。对比 livliv-player 仓（`fe01f78`）`characters/LICENSE.md:3` 已是 **v1.1（2026-11-16）**：`diff` 结果——v1.1 新增「以个人身份商用」（平台收入/商单/带货/付费内容/放进自己出售的游戏）允许、商用必须署名、禁止注册商标/独占声明、公司组织商用仍需许可、"1.0 副本可按之后任何版本使用"（`livliv-player/characters/LICENSE.md:9-20,33`；提交 `6c267e4`「individuals may use them commercially」）。**RuiC 随仓分发的是 v1.0 文本与 v1.0 的 model.json**，鲸屿若要引用 v1.1 口径须另附 livliv-player 仓的文本，不能默认放宽 |
| `characters/p01,p02`（Kujira / Kujira Q） | **CC BY-NC-SA 4.0**（原型溟月 @上善无形、女仆设计 @ZipZipPipe） | `characters/CREDITS.md:5-14` | 与 dsh-pet「大肥鱼」同源 NC 角色；禁商用 |
| `characters/p03`（Pen） | **无任何授权**（基于《明日方舟：终末地》粉丝角色） | `characters/CREDITS.md:16-20`「LivLiv 对这个角色不持有任何权利，也不授予任何权利」 | **连开发用途都不应使用** |
| `characters/d03,d03ft`（Nana） | 精选许可 + 吉祥物附加限制 | `characters/LICENSE.md:23-28` | 不得作品牌/形象 |
| `public/mediapipe/`（face_landmarker.task 3.7MB、selfie_multiclass.tflite 16.4MB、tasks-vision 0.10.21 WASM/JS） | **Apache-2.0**，© The MediaPipe Authors | `public/mediapipe/LICENSE:1-2`；`README.md:3-8`（face_landmarker 版本 1、SHA-256、下载 2026-10-05）；`:22-29`（selfie_multiclass 256×256 float32，下载 2026-10-30，类别 0 背景/1 头发/2 身体皮肤/3 面部皮肤/4 服装/5 其他前景） | 可用。**文档失真**：`README.md:10-13` 声称版本"pinned in package.json and package-lock.json… Vite serves"——本仓 `package.json:1-15` 无任何依赖、无 package-lock.json、无 Vite（该 README 系从上游复制）；selfie_multiclass 未给 SHA |
| `public/vendor/HarmonyOS.ttf`（8.2MB） | HarmonyOS Sans Fonts License（华为自定义） | `public/vendor/LICENSE-HarmonyOS-Sans.txt:17-21`：可随软件分发、**不得修改字体、不得单独再分发、须显著声明并保留版权与协议** | 可用但无必要（鲸屿不需要 8MB 界面字体）；编辑器时间轴用 `font: '9px Harmony'`（`public/app.js:95`） |
| `projects/da-fei-yu-1*`（示例角色「大肥鱼1号」立绘/差分/配音） | **作者保留**；角色本体为 CC BY-NC-SA 4.0（同 dsh-pet 档案 `docs/REFERENCE-dsh-pet.md:8`） | `README.md:236,249`「立绘、差分和配音由作者保留…商用或再分发请先取得授权」；配音为剪映「曼波讲故事」音色（`README.md:185`） | 仅 `DEV_ONLY_NON_COMMERCIAL`，不得进入任何分发 |
| Codex CLI 生图路线 | 依赖用户本机 `codex login`（ChatGPT 订阅额度）；仓库内**无任何 API Key** | `art-service.mjs:8`（`codex features list` / `codex login status`）；`README.md:81`「没有配置任何 API Key」；全仓 grep `api[_-]?key|Authorization|Bearer|sk-` 在自有代码中 **0 命中**；仅有的环境变量是 `YOUXING_PYTHON`（`lib/python.mjs:15`）与 `YOUXING_PORT`（`server.mjs:13`） | 生成物权利依 OpenAI 条款，UNVERIFIED；鲸屿已有等价实现 `codex-image-backend.ts:184`（见 §5.4） |
| FFmpeg（配音导入） | 外部二进制，未 vendored | `server.mjs:75` `spawn('ffmpeg', …)` | 鲸屿已有 FFmpeg 探测链（`video-pipeline.ts:14`） |

**结论一行**：代码与运行时全部 MIT/Apache 可用；**角色素材（21 位 LivLiv v1.0 NC + Kujira NC-SA + Pen 无授权 + 大肥鱼 NC）一律不得进入鲸屿分发链**。

---

## 3. 实际实现机制（任务书 §5 的 14 个复用点 + 导出）

> 必读清单覆盖：tools/pipeline.py、psd_import.py、art.py、upstream-build-layers.py、extend-runtime.py、art-service.mjs、lib/python.mjs、server.mjs、validation.mjs、public/{app,part-motion,parameters,player,livliv,clock-worker,detect-worker,art-ui,guides}.js、public/mediapipe/tracking-worker.js、public/vendor/mesh-avatar.js（关键段）、public/vendor/livliv/*（来源与格式入口）、TEST-REPORT.md、requirements.txt、imagegen-proof.json、projects/da-fei-yu-1（全目录）、qa-evidence/（3 份全读）、docs/（仅 2 张截图）、demo/、scripts/setup.mjs、tests/、characters/LICENSE.md。

### 3.1 总表

| # | 复用点 | 实现位置（文件:行号） | 一句话机制 | 证据等级 |
| --- | --- | --- | --- | --- |
| 1 | PSD 导入 | `tools/psd_import.py:117-235`（读）、`:76-93`（解压）、`tools/pipeline.py:54-86`（建工程） | 纯 `struct` 手写解析 8 位 RGB/灰度 PSD，RAW/RLE；蒙版/混合模式/剪贴/样式全部跳过；坐标=PSD 画布像素，>2048 时逐层 LANCZOS 缩放 | [CODE]+[TEST] |
| 2 | 自动关键点 | `public/detect-worker.js:6-7,15`（FaceLandmarker）→ `public/app.js:150`（索引→3 锚点+眼轮廓）→ `tools/pipeline.py:18-42`（几何 rig） | MediaPipe 478 点中取 32 个眼环点 + 4 个嘴点；rig 全部几何量由双眼距离推导 | [CODE] |
| 3 | 原始图像配准 | `tools/art.py:16-38` | `cv2.findTransformECC` 纯平移模型，保护=不透明像素−目标蒙版，>8px 拒收，羽化合成 | [CODE]+[ARTIFACT] |
| 4 | 目标蒙版局部生图 | `tools/art.py:89-95`（提示词+蒙版 PNG）→ `art-service.mjs:19`（`codex exec … --approve-for-me`）→ `art.py:20-56`（导入） | 不是 masked-inpaint API；是"整帧生成 + 蒙版 PNG 交给 agent + 事后按蒙版裁入" | [CODE]+[DOC-ONLY] |
| 5 | 表情差分 | `tools/art.py:8,58-88`（本地绘制）/ `:20-56`（AI 导入）→ `tools/pipeline.py:153-173`（裁切为精灵）→ `public/vendor/mesh-avatar.js:1513-1538`（选精灵） | 6 种差分（闭眼/半闭/A/半A/I/O）存为整帧 `variants/*.png`，再按眼 ROI/嘴椭圆裁成 `built/sprites/*` | [CODE] |
| 6 | 独立部件切分 | 语义：`public/detect-worker.js:10-12` + `tools/pipeline.py:99-106,115-122`；手绘：`public/app.js:194-196` + `tools/pipeline.py:131-152`；眼部：`tools/upstream-build-layers.py:183-226` | 三类：MediaPipe 多类分割 / 用户多边形 / 眼球-睫毛-下眼睑-眼褶线稿分离 | [CODE] |
| 7 | 动作参数 | `public/vendor/mesh-avatar.js:334-353`（19 参数）→ `public/parameters.js:14`（7 个滑杆）→ `public/part-motion.js:2`（部件摆动模型） | 连续参数（角度/开合/口型/视线/眉毛/腮红/手）+ 每部件周期摆动；**无 Live2D 参数映射表** | [CODE] |
| 8 | 时间轴 | `public/app.js:93`（线性插值）、`:94-100`（4 轨绘制）、`:257`（双击加脉冲） | `{channel,time,value}` 关键帧，仅 3 通道可编辑，线性插值，**导出播放器不消费** | [CODE] |
| 9 | 自动补绘 | `tools/art.py:67,69,75`；`tools/upstream-build-layers.py:73-77,148-180,600-601` | 仅 `cv2.inpaint` TELEA + 膜方程补皮；无 AI 补绘 API | [CODE] |
| 10 | 候选绑定 | `tools/pipeline.py:18-28`（单一自动 rig）→ `public/app.js:247-262`（拖点修正） | **无多候选机制**；只有"自动 1 份 + 手工修 + 恢复打开时参数" | [CODE] |
| 11 | 实时预览 | `public/app.js:30-33`（双 MeshAvatar 实例）→ `public/vendor/mesh-avatar.js:1135`（WebGL2） | 自写预览走 vendored Mesh Avatar 运行时（WebGL2 网格形变），**不是嵌 livliv.js**；LivLiv 是独立"角色库"页 | [CODE] |
| 12 | 透明 WebM 录制 | `public/app.js:127-136` → `server.mjs:76` | 1080² 离屏 2D canvas `captureStream(30)` + `MediaRecorder`（VP9 优先）+ 麦克风/音频元素音轨 | [CODE]+[DOC-ONLY] |
| 13 | 工程撤销 | `public/app.js:8,20,212` | 内存快照栈（上限 40），**有撤销无重做** | [CODE] |
| 14 | 重建失败恢复 | `server.mjs:66-73`；校验 `server.mjs:20`→`validation.mjs:4-5` | 重建前备份 3 个 json + `built/` 目录，失败原样回写 | [CODE]+[DOC-ONLY] |
| 15 | 导出（§5「导出」） | `tools/pipeline.py:195-213`（写）/`:214-232`（读） | `.yxavatar`=工程全量 zip+独立播放器；`.mavatar`=合并精细层的兼容包 | [CODE] |

### 3.2 逐点细节

**1. PSD 导入（`tools/psd_import.py`）**
- 依赖：`requirements.txt:1-3` 仅 `Pillow>=10.4 / numpy>=2 / opencv-python-headless>=4.10`；PSD 读取**不用 psd-tools**，`psd_import.py:1` 自述"只依赖 Pillow + numpy"。
- 读取字段：头（`8BPS`、version=1、channels、h、w、depth=8、color_mode∈{1 灰度,3 RGB}，`:125-144`）；图层记录 `top/left/bottom/right`、通道列表、`8BIM` + **混合模式 key（`:166` 读后丢弃）**、`opacity`（`:167`）、**clipping（`:168` 丢弃）**、`flags` 位 1 = 隐藏（`:169`）、extra 里的 **mask data（`:174-175` seek 跳过）**、**blending ranges（`:176-177` 跳过）**、Pascal 名（mac_roman）与 `luni` Unicode 名（`:95-114`）。
- 通道解压：0=RAW，1=RLE PackBits（`:53-73`），2/3=ZIP → 明确报错（`:87-91`）。不透明度 <255 时乘进 alpha（`:222-223`）。文字层无像素 → 跳过（`:198-200`），全无则报"文字层需要先栅格化"（`:236`）。
- **坐标系统一**：图层 bounds 即 PSD 画布像素坐标；`working_size()`（`:238-241`）把最长边压到 `MAX_WORK=2048`（`:16`），`composite()`（`:252-267`）逐层 `LANCZOS` 缩放并 `round(left*scale), round(top*scale)`——**有损点**：每层独立取整，>2048 的 PSD 可能出现 1px 接缝（无代码补偿）。
- 建工程（`tools/pipeline.py:54-86`）：合成图为 `source.png`；每个可见图层的 alpha 通道铺到工作画布 → `masks/psd-*.png` + 矩形区域；覆盖 >92% 画布的图层并入底图并计数（`:77`）；>60 个可切分图层直接报错（`:71`）；父节点按图层名关键词（`HEAD_WORDS`，`:43-44`）分 head/body。**不支持**：PSB、16/32 位、CMYK、ZIP、图层组、图层样式、混合模式、剪贴蒙版、图层蒙版（`psd_import.py:4`）。

**2. 自动关键点**
- 检测在 **`public/detect-worker.js`**（浏览器 Worker，CPU）：`FaceLandmarker`（IMAGE 模式，`numFaces:1`，`:6`）+ `ImageSegmenter`（`selfie_multiclass.tflite`，`outputCategoryMask:true`，`:10`），返回 `{landmarks, mask}`（`:15`）。
- 锚点提取 `public/app.js:150` `landmarksToAnchors`：右眼环索引 `[33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7]`、左眼环 `[362,398,…,382]` 各取质心，嘴取 `[13,14,61,291]` 质心 → `anchors=[左眼,右眼,嘴]`，`eyeContours=[右眼环,左眼环]`。
- `tools/pipeline.py:18-28` `make_rig`：以 `dist=|左眼−右眼|` 推导一切——头椭圆 `1.25×1.35·dist`、`shiftX=.08·dist`、下巴/脖子、鼻子/嘴/眉/下颌/耳影响区全部是固定比例椭圆（`:24-25`），两束默认发丝（`:27`），网格间距（`:26`）。`apply_landmarks`（`:37-42`）仅覆盖 `eyes[].opening/roi`（ROI 放大 1.48/1.7 倍）。**眉/鼻/下颌不从关键点取**。识别失败 → 手动三点（`public/app.js:183-184`）。

**3. 原始图像配准（`tools/art.py:20-38` `import_assets`）**
- 用途：AI 生成的差分是**整帧图**，与原图可能有位移；配准后**只取目标蒙版内像素**，其余保持原图。
- 算法：`normalized()`（`:16-19`）先校验长宽比偏差 ≤1.5% 再缩放到原图尺寸；`protected=(alpha>220)−目标蒙版`（`:28`）；`cv2.findTransformECC(灰度原图, 灰度生成图, warp, MOTION_TRANSLATION, 60 次/eps 1e-5, protected, 3)`（`:30`）；`max|shift|>8px` → 拒收"需要重新生成"（`:32`）；`warpAffine(WARP_INVERSE_MAP)`（`:33`）；`feather=GaussianBlur(蒙版,7×7,σ1.1)`，`composed=source*(1-feather)+image*feather`，**`composed[m==0]=source[m==0]` 强制回填**（`:35-37`）。
- 报告：`alignmentShift` 与 `outsideMaskChangedPixels`（`:38`）。**注意后者恒为 0**（上一行已强制），不是测量值。
- 产物佐证：`projects/da-fei-yu-1-generation-test/workspace.json` `artReport` 6 个眼/嘴素材 `alignmentShift≈[0.12~0.22, 0.05~0.20]`（非整数 → ECC 确实运行过），`tail/body` 无位移项。[ARTIFACT]

**4. 目标蒙版局部生图（`tools/art.py:89-95` + `art-service.mjs`）**
- ★ **调用了什么服务**：不调用任何图像 API。检测 `codex features list` 正则 `image_generation\s+\S+\s+true` 且 `codex login status` 成功（`art-service.mjs:8`）→ 启动 **`codex exec --skip-git-repo-check --approve-for-me --json -C <仓库根> -`**（`:19`），提示词经 stdin 送入，20 分钟超时，JSONL 事件流落 `generated/codex-generation.jsonl`，输出目录 `generated/ai-output/<uuid>/`。
- ★ **密钥从哪读**：**不读任何密钥、无 env 变量**；凭据是用户本机 Codex CLI 登录态。全仓自有代码 grep `api[_-]?key|Authorization|Bearer|sk-` 为 0 命中 → **未发现明文密钥**。
- 蒙版交付方式：`art.py:92-93` 写出 `<target>-mask.png`，`rgba_mask[...,3]=255−m`（可编辑区=透明、保护区=不透明，"matching the reference workflow"）；提示词 `:94` 明文要求"眼睛差分只改双眼；嘴型只改 mouth.area；保护蒙版在 …；不要调用外部 API，不要读取 API Key；没有图像工具就输出 `IMAGE_GENERATION_UNAVAILABLE`"。
- 导入：找到目标 PNG 则 `python art.py import`（`art-service.mjs:21`），缺失目标自动本地绘制补齐（`:22`），来源标记 `imagegen / local-drawing / mixed`。手工导入入口 `POST /api/projects/:id/art-import`（`server.mjs:44`，base64 PNG）。

**5. 表情差分**
- 目标集 `TARGETS=['eyes_closed','eyes_half','mouth_a','mouth_a_half','mouth_i','mouth_o']`（`art.py:8`），另有 `tail.png/body.png`（`:41-51`，尾巴取最大连通域 `:45`，身体按尾巴轮廓外扩 15px 替换 `:49-50`）。
- 本地绘制 `local_draw`（`:58-88`）：`cv2.inpaint` 抹掉原眼/嘴，再用 `ImageDraw` 画弧线眼睑与椭圆/矩形嘴。
- 存储：整帧 `variants/<name>.png`（`:37`）→ `tools/pipeline.py:153-173` `recrop_sprites`：眼睛按 `eyes[i].roi` 多边形膨胀 5px、`GaussianBlur(5×5,σ1)` 羽化裁成 `built/sprites/<variant>_<eyeIndex>.png`；嘴按 `mouth.area` 椭圆 +4px 裁成 `built/sprites/mouth_*.png`；`sprites.json` 记录矩形与几何哈希（`:172`）。
- 运行时选用（`public/vendor/mesh-avatar.js`）：`MOUTH_SHAPES` a/aHalf/i/e/o/u → 精灵（`:1513-1519`），`mouthForm` 分区 i<-0.55 / e / a / o / u（`:1522-1532`）；眼睛 `open<0.3`→closed、`<0.75`→half（`:1534-1538`）。运行时支持 `eyes_smile/eyes_surprise/sad` 等更多精灵，但 RuiC **只生成 6 种**。编辑器"表情"按钮只是参数预设（`public/app.js:47`）。

**6. 独立部件切分**
- (a) 语义切分：浏览器端 selfie_multiclass 类别掩码 → `categoryMask` base64 → `tools/pipeline.py:99-106` 最近邻放大；`:115-122` 按 5 类（1 头发→head，3 面部皮肤→head，2 身体皮肤→body，4 服装→body，5 其他前景→body）写 `masks/semantic-N.png` 与矩形区域。无掩码时只有"头部切片"一个区域（`:121`）。
- (b) 用户多边形：`public/app.js:194-196`（沿轮廓点击 ≥3 点）→ `regions[].points` → `tools/pipeline.py:131-152` `split_regions`：逆序处理（新切优先）、`fillPoly` ∩ 可选 `mask` ∩ `remaining`，从 `base.png` 切出 `built/detail_<id>.png`，`base.png` 扣除剩余；**示例专用硬编码**：`kind=='sample'` 且 id 为 5 个发丝时叠加"蓝色头发"颜色阈值 `(b>r*1.07)&(b>g*.95)`（`:138-141`）。
- (c) 眼部线稿分离（`tools/upstream-build-layers.py`）：`eye_classes`（`:183-226`）分 ball/lash/low/crease；`unblend`（`:111-125`）把线稿从肤色中反解为独立 RGBA；`fill_skin`（`:148-180`）600 次 3×3 均值迭代做膜方程补皮；`hair_mask`（`:245-356`）Lab 空间 k-means 8 簇 + 距离阈值 + 种子连通域。
- (d) 独立尾巴：`rig.appendages[].layer='appendage_xxx'` 时以 `parts/body.png` 为底图源（`:504-511`），`parts/appendage_*.png` 作为整幅图层（`:514-521`）。

**7. 动作参数（`public/parameters.js` / `public/part-motion.js`）**
- 参数模型 = vendored 运行时 `PARAMS`（`public/vendor/mesh-avatar.js:334-353`，19 个）：`angleX/Y/Z(-30..30°)`、`bodyAngleX/Z(-10..10)`、`breath(0..1)`、`eyeLOpen/ROpen(0..1.25)`、`eyeSmile`、`gazeX/Y(-1..1)`、`browY/browAngle(-1..1)`、`mouthOpen(0..1)`、`mouthForm(-1..1, i→o)`、`blush`、`armAngle/handAngle/fingerTap`。
- RuiC UI 只驱动其中 **7 个**（`public/parameters.js:14` `posePanel`：angleX/Y/Z、bodyAngleZ、mouthOpen、eyeLOpen/ROpen）+ 表情预设写 `eyeSmile`（`public/app.js:108`）；手动嘴型按钮把 `mouthForm` 设为 i=−1 / o=+1（`:107`），与运行时 `MOUTH_SHAPES` 分区一致。**`gazeX/gazeY/browY/browAngle/blush/armAngle/handAngle/fingerTap` 在 RuiC 自有代码中无任何驱动源**（grep 仅出现在 `neutral()`，`app.js:35`）→ "视线驱动"在 RuiC 里是参数位，不是功能。
- 与 Live2D 标准参数的映射：**代码中未找到映射表**。按语义对照（本档案推断，非 RuiC 代码）：`angleX≈ParamAngleX`、`angleY≈ParamAngleY`、`angleZ≈ParamAngleZ`、`bodyAngleX/Z≈ParamBodyAngleX/Z`、`eyeLOpen/ROpen≈ParamEyeLOpen/ROpen`（注意 RuiC `eyeL`=角色左眼=画面右眼：`public/part-motion.js:7` 用 `part.id.includes('1')?'eyeLOpen':'eyeROpen'`，而 `app.js:36` 把 index 1 命名为"画面右眼"，与 Cubism 的"角色左"约定一致）、`eyeSmile≈ParamEyeLSmile+ParamEyeRSmile`（RuiC 单参数双眼）、`gazeX/Y≈ParamEyeBallX/Y`、`mouthOpen≈ParamMouthOpenY`、**`mouthForm≠ParamMouthForm` 语义不同**（RuiC：−1=横口 i，+1=圆口 o；Cubism：±=嘴角上扬/下垂）、`breath≈ParamBreath`。
- 部件摆动模型 `public/part-motion.js:2` `defaultMotion` → `{enabled:false, amplitude:5(°), period:3(s), kind:'rotate', pivot:[cx,minY], tip:[cx,maxY]}`；运行时 `setPartMotion`（`mesh-avatar.js:2975`）按 pivot→tip 轴做正弦旋转（`:2910` `localPartMotion`）。尾巴/耳饰模型在 rig：`{amplitude(rad,|·|≤π/3), period, duration, phase, feather, lag(0..3s), layer}`，校验 `mesh-avatar.js:241-259`，物理 `deformAppendageLayer`（`:309-321`，正弦 + 滞后相位）。
- 运行时自带 **kana→mora 口型**（`speakKana`，`:2369-2374`；`speechMouth` `:2393-2432`，含相对峰谷的音节检测），**RuiC 编辑器未使用**，改为自己算 RMS（见 §3.2-8/12）。

**8. 时间轴（`public/app.js`）**
- 数据：`workspace.json.keyframes=[{channel,time,value}]`；通道仅 `eyeLOpen / bodyAngleZ / tail`（`:257`）；旧数据 `angleZ→bodyAngleZ` 迁移（`:26`）。
- 插值：`keyValue()`（`:93`）按时间排序后**线性** `a.value+(b.value-a.value)*u`，区间外取端值；**无缓动、无贝塞尔**。
- 交互：时间轴双击某轨 → 自动加 3 帧脉冲 `{base,peak,base}`（眨眼 span 0.12s、身体/尾巴 0.35s，`:257-258`）；单轨点击=seek。
- 导出：关键帧随 `workspace.json` 进入 `.yxavatar`/`.mavatar`（`tools/pipeline.py:211-212`），但 **`public/player.js` 全文无 `keyframes`**（grep 0 命中）→ 导出包的"独立播放器"**不会播放时间轴**，只镜像编辑器 BroadcastChannel 或待机动作（`player.js:9`）。

**9. 自动补绘** — 见 §3.1 第 9 行；无 AI inpaint。AI 路线本质是"整帧重生成 + 蒙版裁入"。

**10. 候选绑定** — `make_rig` 只给 1 份；用户拖控制点（`public/app.js:247-262`：眼 opening/roi、部件多边形、发丝节点、椭圆把手）后点"更新分层与绑定"重建；"恢复本次打开时的参数"用 `state.originalRig`（声明 `:26`，使用 `:224`）。**多候选/自动打分：代码中未找到。**

**11. 实时预览** — 编辑器主画布 `#avatar` + 右上 `#mini-avatar` 两个 `MeshAvatar.createMeshAvatar` 实例（`public/app.js:30-33`），`manual:true`、`setAutoIdle(false)`、每帧 `setParameters(params); advance(dt,60)`（`:113`）；WebGL2 上下文 `{premultipliedAlpha:true, antialias:true, alpha:true, preserveDrawingBuffer:true}`（`mesh-avatar.js:1135`，`preserveDrawingBuffer` 使 `toDataURL` PNG 导出可行，`app.js:263`）。网格为**程序化**（`buildGrid`，`mesh-avatar.js:1093`，按 `rig.mesh.*Cell` 间距），不是显式顶点数据。LivLive 角色走 `public/livliv.js:3` 的 `Player`，是独立页面（`livliv.html`），与编辑器不共用画布。

**12. 透明 WebM 录制（`public/app.js:127-136`）**
- 离屏 `1080×1080` 2D canvas，`captureStream(30)`（`:128`）；每帧 `ctx.clearRect` 后 `ctx.drawImage(#avatar WebGL canvas)`（`:134`）——背景为 `checker` 时不填色 → **alpha 靠 canvas 透明 + Chrome 的 VP8/VP9 alpha 编码保留**；无代码级 alpha 校验。
- `MediaRecorder` mime 依次 `video/webm;codecs=vp9,opus` → `vp8,opus` → `webm`（`:131`），7 Mbps、1s timeslice（`:133`）；音轨：麦克风轨 clone 或 `<audio>` 经 `MediaStreamDestination`（`:129-130`）；录制时关闭循环、播完经 `pause()` 自动停（`:102`、`:137`）；后台标签页由 Worker 时钟触发 `recordCapture`（`:114`、`:271`）。产物 POST `/api/projects/:id/record`（`server.mjs:76`）。
- TEST-REPORT.md:60 自述"浏览器播放、Alpha 和音频检查通过；FFmpeg 曾提示 Opus 包头警告" [DOC-ONLY]。

**13. 工程撤销** — `state.history/future`（`app.js:8`）；`checkpoint()`（`:20`）快照 `{rig,regions,settings,keyframes,name,layerVisibility,motions}`，>40 丢弃最早，清空 `future`；`#undo`（`:212`）弹栈 `Object.assign` 并标记需重建；滑杆用 `WeakSet` 合并为一次快照（`:219`）。**`state.future` 只有 push 与清空、无任何重做处理器**（grep `future` 仅 `:8,:20,:212`）→ 重做未实现。无服务端撤销。

**14. 重建失败恢复** — `server.mjs:66-73`：`build` 时备份 `rig.json/workspace.json/avatar.json` 字节并 `fs.cp(built → .cache/rebuild-<uuid>)`，置 `__backupReady`；任何异常 → 回写 3 文件、`rm -rf built`、把备份目录 `rename` 回去；`finally` 清备份与锁。保存前双重校验：客户端 `MeshAvatar.validateRig`（`app.js:73`）、服务端 `validation.mjs:4-5` 在 `node:vm` 里跑 `mesh-avatar.js` 取 `validateRig`（`server.mjs:20`）。TEST-REPORT.md:31 自述通过 [DOC-ONLY]，tests/ 无此路径用例。

**15. 导出/导入（`tools/pipeline.py`）**
- `.yxavatar`（`:195-201`）：工程目录内所有 `.png/.json/.wav` + `player/{player.html,player.js,vendor/mesh-avatar.js,vendor/LICENSE-mesh-avatar.txt}` + `README.txt`。
- `.mavatar`（`:203-212`）：`customLayers` 逐个 `alpha_composite` 回 `base.png`（`:205-206`），`layers.json` 去掉 `customLayers` 与 `detail_*`（`:207`），排除 `built/detail_*`、`base.png`、`layers.json`、`workspace.json`、`rig.draft.json` 后打包，再写入新 `built/base.png`、`built/layers.json`、`workspace.json`。**只打包 png/json → `voice.wav` 不进 `.mavatar`**。
- 导入（`:214-232`）：≤180MB、≤500 项、深度 ≤4、拒绝绝对路径/`..`/反斜杠，仅解出 png/json/wav；必须含 `rig.json/avatar.json/built/layers.json/built/base.png`（`:225-226`）；无 `customLayers` 则清空 `regions`（`:229`）。

---

## 4. ★ 格式兼容矩阵

### 4.1 读取器 / 写出器 / 校验器定位

| 格式 | 读取器（文件:行号） | 写出器（文件:行号） | 校验器 | 识别特征 |
| --- | --- | --- | --- | --- |
| `.yxavatar` | `tools/pipeline.py:214-232` `import_project`（经 `server.mjs:64` `/api/import`）；前端 `public/index.html:48` `accept=".yxavatar,.mavatar,.zip"` | `tools/pipeline.py:195-201` `export()` | 导入时检查 4 个必需文件（`:225-226`） | 无 magic；= ZIP，内含 `avatar.json{format:"mesh-avatar",version:1}`（`tools/pipeline.py:118`） |
| `.mavatar` | ① 同上 `import_project`；② vendored 运行时 `public/vendor/mesh-avatar.js:4390-4441` `openAvatar`（`.mavatar` URL / Blob / 目录）→ `fromArchive`（`:4366-4389`） | `tools/pipeline.py:203-212`（Python zipfile）；运行时另有 `packAvatar`（`mesh-avatar.js:4300-4334`，RuiC 自有代码**未调用**） | `validateAvatarFiles`（`mesh-avatar.js:3121-3247`）：`avatar.json` format/version、`rig.json` version 1、`built/base.png`、`built/hairmask.png`、`built/layers.json{version,build,size,layers,eyes[2]}`、每层 `built/<name>.png`、可选 `sprites/sprites.json` | ZIP 首项 `avatar.json`（`packAvatar` 保证，`:4300-4334`）；`avatar.json.format=="mesh-avatar"`（`:3088`） |
| `.livliv` | **仅** vendored LivLiv Player：`public/vendor/livliv/index.js:15`（`/\.(livliv\|zip)$/i` → 拒绝 glTF magic 1179937895 → 必须是 ZIP → 解析 `model.json`，`:11`）；RuiC 入口 `public/livliv.js:102` `player.load('../characters/<id>.livliv')` | **代码中未找到** | 运行时内部（`version!==1||…`、`version:o.version??3`，`index.js` 多处） | `model.json{format:"livliv-model",version:4}`（`characters/d01.livliv!model.json:2-3`）；MIME `application/vnd.livliv.model+zip`（`server.mjs:14`） |

### 4.2 承载字段类别

| 字段类别 | `.yxavatar`（工程 zip） | `.mavatar`（Mesh Avatar 包） | `.livliv`（v4，以 `d01.livliv` 为样本） |
| --- | --- | --- | --- |
| 图层/纹理 | `built/base.png, hairmask.png, eye{0,1}_{ball,lash,low,crease}.png, hand/accessory/appendage_*.png, detail_*.png`，矩形表 `built/layers.json.layers`（`tools/upstream-build-layers.py:595,618-628`，`tools/pipeline.py:152`） | 同左但**无 `detail_*`**（`pipeline.py:207,211`） | `layers[23]{id,texture,x,y,w,h,group,depth}` + `textures/*.webp`（`d01.livliv!model.json` `layers`；`unzip -l`） |
| 原图/差分整帧 | `source.png, variants/*.png, parts/*.png, reference-original.png, previews/*.png`（全部 png 入包） | `source.png`、`variants/*.png`、`parts/*.png`、`previews/*.png`、`reference-original.png` 均为 png → 全部入包（仅排除 `built/detail_*`，`pipeline.py:211`） | 无（纹理即拆分结果） |
| 网格 | **无显式网格**；只有间距参数 `rig.mesh{baseCell, fine{cell}, handCell, tasselCell, eyeBallCell, eyeCell, spriteCell}`（`mesh-avatar.js:192-201`），运行时程序化 `buildGrid`（`:1093`） | 同左 | 无显式网格；程序化参数 `model.json.rig{yaw,pitch,roll,bulge,hair{front,back},hair_limit,wind,breath,sway,brow,body{…},neck,jaw}` |
| 参数 | 连续 19 参数定义在**运行时**而非包内；`avatar.json.lipSync{granularity,openness,closeSpeed,preset}`（`projects/da-fei-yu-1/avatar.json`） | 同左 | 包内无标准参数表；表情 `expressions[{id,label,hotkey}]`（smile/shy/angry/sad） |
| 绑定 | `rig.json` v1：`image, head, body, face{nose,mouth,eyeA,eyeB,earL,earR,brow,jaw}, eyes[2]{opening,roi,x0,x1,top[24],bot[24]}, mouth{cx,cy,angle,halfLen,bow,area,opening}, cheeks, strands[], appendages[], [hand,buns,accessories], mesh, view`（schema `mesh-avatar.js:92-208`）；无顶点权重 | 同左 | `anchors{head,face,neck_y,top_y,bottom_y,hair_root_y,eyes[2],brows[2],brow_lines…}`、`canvas[1024,1536]`、`profile{id:"anime_half",facing}`；无权重 |
| 物理 | `strands[]{nodes,sigma,k,max}` 弹簧（`mesh-avatar.js:145`，`Physics` 类 `:1352-1502`）；`appendages[]{amplitude,period,phase,lag,feather}` | 同左 | `rig.hair.front/back` 与 `hair_limit/wind` 程序化摆动参数 |
| 动作 | `workspace.json.keyframes[]`（3 通道）、`motions{<regionId>: {amplitude,period,enabled,pivot,tip}}`、`settings{sway,talkGain,mouthGain,idle,blink,loop}` | `workspace.json` 原样写入（`pipeline.py:212`）但 `regions` 在再导入时被清空（`:229`）→ `motions` 变孤儿 | 无用户关键帧；预设动作 `nod/shake/tilt/hop/shy`（`public/livliv.js:160`，由运行时实现） |
| 时间轴 | 编辑器内 `keyframes`（**导出播放器不消费**，`player.js` 无 `keyframes`） | 同左 | 无 |
| 音频 | `voice.wav`（24kHz 单声道，`server.mjs:75`） | **无**（只打包 png/json，`pipeline.py:211`） | 无 |
| 元数据 | `avatar.json{name,author?,license?,thumbnail?,source,studio{version},lipSync}`（`parseManifest` `mesh-avatar.js:3082-3112`）；`workspace.json{name,kind,origin,ready,updated,artReport,layerVisibility}`；`rig.draft.json` | `avatar.json` 同左；`workspace.json`；**无 `rig.draft.json`** | `model.json{name, meta{generator,created,license{id,url,text},watermark{kind,center}}, requires[], files{avatar}}` |
| 播放器 | `player/player.html, player.js, vendor/mesh-avatar.js, LICENSE` | 无 | 由 LivLiv Player 运行时播放（RuiC 侧 vendored） |

### 4.3 实际存在的转换路径与有损点

| 方向 | 存在？ | 证据 | 有损点（文件:行号） |
| --- | --- | --- | --- |
| 工程目录 → `.yxavatar` | ✅ | `tools/pipeline.py:195-201` | 非 png/json/wav 文件丢弃（如 `generated/codex-generation.jsonl` 日志，`:197`）；包体含中间产物（示例 `projects/da-fei-yu-1` 约 19MB：`variants` 9.3M、`built` 2.6M、`generated` 1.7M、`parts` 1.7M、`reference-original` 1.6M） |
| 工程目录 → `.mavatar` | ✅ | `tools/pipeline.py:203-212` | ① 精细层 `detail_*` 合并回底图（`:205-207`）→ **独立部件摆动丢失**；② `voice.wav` 不入包（`:211` 仅 png/json）；③ `rig.draft.json` 丢弃（`:211`）；④ `player/` 不入包；⑤ `mavatar` 内 `workspace.json.motions` 保留但无对应图层（再导入时 `regions` 清空，`:229`） |
| `.yxavatar` → 工程目录 | ✅ | `tools/pipeline.py:214-232`（`server.mjs:64`） | `player/*.html/*.js` 与 `.jsonl` 被丢弃（只解 png/json/wav，`:222`）；`regions/motions/keyframes/voice` 保留 |
| `.mavatar`（RuiC 导出）→ 工程目录 | ✅（同一入口） | 同上 | `regions` 清空（`:229`），无配音 |
| 上游 Mesh Avatar Studio `.mavatar` → RuiC | 代码路径存在，**无测试** | 需含 `rig.json/avatar.json/built/layers.json/built/base.png`（`:225-226`）；编辑器从目录加载，`validateAvatarFiles` 要求的 `built/hairmask.png` 由上游包自带 | UNVERIFIED；`hand/buns/accessories` 字段 RuiC UI 可显示（`public/parameters.js:1`）但无样本验证 |
| RuiC `.mavatar` → 上游 Mesh Avatar Studio | 声称兼容，**无测试** | `README.md:131`；`TEST-REPORT.md:35` 只测了"重新导入 RuiC"；`validateAvatarFiles`（`mesh-avatar.js:3121-3247`）要求的 `layers.json.version/build/size/eyes` 均由 `upstream-build-layers.py:595,618-628` 产出 | UNVERIFIED |
| `.livliv` → `.yxavatar`/`.mavatar`/工程 | ❌ **代码中未找到** | 全仓 grep `livliv` 仅 `server.mjs:14`（MIME）、`public/livliv.js:102`（播放）、`public/vendor/livliv/*`（运行时） | — |
| `.yxavatar`/`.mavatar` → `.livliv` | ❌ **代码中未找到** | 同上；LivLiv 官方 `.livliv` 写出器不在本仓（归 livliv-player 子任务核实 `src/zip.ts`/`src/format.ts`） | — |
| `.yxavatar` ⇄ `.mavatar` | **单向有损**：yxavatar→(工程)→mavatar 有；mavatar→(工程)→yxavatar 形式上有但精细层已不可恢复 | `pipeline.py:203-212, 229` | 见上两行 |

**结论**：三种格式**不能无损互换**。`.yxavatar` 是 RuiC 工程真相源；`.mavatar` 是"给其他 Mesh Avatar 播放器"的降级兼容包；`.livliv` 与前两者零互通。

---

## 5. 红线证据

### 5.1 历史 AI 对话功能

| 项 | 事实 | 证据 |
| --- | --- | --- |
| 删除提交 | **公开 git 历史中不存在**。`git log --all` 共 18 个提交（`bcfe748` 2026-11-06 开源发布 → `951f4a5` 2026-11-24），`--name-status` 无任何 `D`（删除）AI 对话相关文件；首个提交的 `server.mjs`/`public/app.js` 中 grep `chat|/api/ai|transcri|mosi|openai|anthropic|api[_-]?key` 为 0 命中 | `git log --all --name-status`；`git show bcfe748:server.mjs` / `:public/app.js` |
| 自述 | "按用户要求移除 AI 对话页面、入口及其专用接口，仅保留编辑器…下方涉及两界面、AI 对话及语音转写的内容是此前版本的测试记录" | `TEST-REPORT.md:3` |
| 残留物（数据，不是指令） | `projects/da-fei-yu-1-generation-test/ai-history/<uuid>/{before.json,result.json,schema.json,events.jsonl}`、`projects/da-fei-yu-1-local-test/ai-history/*`、`ai-last-backup.json`、`qa-evidence/ai-parameter-plans.json`、`projects/*/generated/{prompts,presenter-prompts}.json` | `git log bcfe748 --name-status` 列出；grep 显示这些文件**无任何代码消费者**（`prompts.json|ai-history|ai-last-backup` 在 .py/.mjs/.js 中 0 命中） |
| 被删功能的形态（从残留推断） | Codex 驱动的"AI 调整"：模型输出 JSON `{reply, operations:[{kind: rig|setting|pose|motion|expression, path, value}]}`（`schema.json`），每次请求存 `before.json`/`result.json`，`ai-last-backup.json` 供"AI 撤销"；`events.jsonl` 显示模型 `gpt-6.1-sol`、单次约 148k 输入 token | `projects/da-fei-yu-1-local-test/ai-history/b88da2bc-*/{schema.json,result.json,events.jsonl}` |
| 处置 | **不移植**。`generated/prompts.json` 中的生图提示词（"precise-object-edit… Image 2 is a region map: ONLY the two RED regions…"）是早期"区域图"生图流程的提示词，可作为**提示词写法参考**（数据），但其消费代码已不存在 | `projects/da-fei-yu-1/generated/prompts.json` |

### 5.2 现存进程执行点（全部为 `spawn`/`spawnSync` 参数数组；**无 `child_process.exec` 字符串 shell**；grep `--yolo|full-auto|dangerously` 0 命中）

| # | 文件:行号 | 执行什么 | 触发路径 | 需不需要用户确认 |
| --- | --- | --- | --- | --- |
| 1 | `art-service.mjs:7-8` | `capture('codex',['features','list'])`、`capture('codex',['login','status'])`（12s 超时） | `GET /api/capabilities`（`server.mjs:41`，打开"绘制"弹窗即调，`public/art-ui.js:5`）+ 每个绘制任务开头（`art-service.mjs:15`） | 否（只读探测） |
| 2 | `art-service.mjs:19` | ★ **`codex exec --skip-git-repo-check --approve-for-me --json -C <仓库根> -`**，提示词经 stdin，cwd=仓库根，20 分钟超时 | `POST /api/projects/:id/draw`（`server.mjs:45`）← UI 按钮"优先 AI，自动补齐差分"（`public/art-ui.js:8,11`） | **UI 需点击，但 Codex 内部所有工具调用被 `--approve-for-me` 自动批准**，且 `-C` 仓库根意味着 agent 可写整个仓库（提示词 `art.py:94` 仅"请勿"约束，非沙箱）。**红线：不得复制** |
| 3 | `server.mjs:75` | `ffmpeg -v error -y -i voice.input -t 1800 -ac 1 -ar 24000 voice.wav` | `POST /api/projects/:id/audio`（用户上传配音） | 用户上传即触发；参数固定，无注入面 |
| 4 | `lib/python.mjs:81` | `spawn(python候选, [..., tools/pipeline.py|art.py, ...])`，JSON 经 stdin；候选 `.venv/bin/python → python3 → python`（Windows `python → py -3`），可被 `YOUXING_PYTHON`（`:15`）指向任意可执行文件 | `/api/create`、`/api/create-psd`、`/api/psd-inspect`、`/api/projects/:id/{save,build,export,art-request,art-import,draw}`（`server.mjs:43-46,54,63-64,77`） | 否（HTTP 调用即执行） |
| 5 | `scripts/setup.mjs:16,27,65` | `spawnSync(python -m venv …)`、`pip install -r requirements.txt`、版本探测 | `npm run setup` / `启动RuiC-2D.command:6-11` 首次启动自动补装 | 用户启动脚本即视为同意 |
| 6 | `tests/server.test.mjs:26` | `spawn(process.execPath, [server.mjs])` | `npm test` | 测试 |
| 7 | `启动RuiC-2D.command:13,17` | `curl` 探测端口、`node server.mjs` | 双击启动 | 用户主动 |

### 5.3 HTTP 面无鉴权

`server.mjs:40` 仅在请求**带 `Origin` 头**且非本机来源时返回 403；无 token、无会话。`server.mjs:99` 只绑 `127.0.0.1`。→ 本机任意进程可无 `Origin` 头直接 `POST /api/projects/<id>/draw` 触发第 2 项（Codex 全自动批准执行）。这是"未经授权的进程执行"向量，仅靠"需知道工程 id（`avatar-` + 8 位 hex）与同机"缓解。

### 5.4 鲸屿现状对照（供"不直接复制"口径）

鲸屿已有 Codex 出图后端 `apps/desktop-host/src/main/codex-image-backend.ts`：`codex-imagegen` 走 `edit --image <ref> --out <png>`（`:171-176`），官方 `codex` 兜底为 **`['exec', instruction]`，无任何批准标志**（`:184`），`execFile` 参数数组（`:11`）。→ 鲸屿现行实现**未使用** `--approve-for-me`/`--yolo`，RuiC 的做法不得引入。

---

## 6. 测试与证据真相

### 6.1 TEST-REPORT.md 声称 vs 可核证据

| 声称（TEST-REPORT.md 行） | 仓库内可核证据 | 等级 |
| --- | --- | --- |
| AI 生图"网页实际调用 Codex 生成闭眼，自动配准导入"（:22）；"从原图重新生成八项素材，眼睛与嘴型蒙版外改动为 0"（:23） | `imagegen-proof.json:16-20`：`cliExecuted:true` 但 `cliValidatedTargets:["eyes_closed"]`（1/8）；`qa-evidence/cli-imagegen-import.json` 仅 1 条；"蒙版外改动为 0"由 `art.py:37` 强制回填保证（恒真） | [DOC-ONLY]+[ARTIFACT] |
| "AI 调整 / AI 撤销"（:24-25） | 对应功能已删除（:3 自述）；残留 `qa-evidence/ai-parameter-plans.json` | 过期 [DOC-ONLY] |
| "保存撤销…重新载入"（:18）、"重建保护…恢复原绑定与图层"（:31） | 代码存在（`app.js:212`、`server.mjs:66-73`）；**tests/ 无对应用例**；重做功能缺失 | [CODE] 行为 UNVERIFIED |
| "录制 1080 方形 WebM、Alpha 标记、实际音频和浏览器回放"（:28,60） | 代码存在（`app.js:127-136`）；无自动化断言；"其他剪辑软件尚未逐一验证"（:60） | [DOC-ONLY] |
| "实时驱动：虚拟摄像头…麦克风连接、正面校准"（:29,56） | 代码存在（`app.js:123-125`、`tracking-worker.js`）；作者自述用虚拟设备，"实际硬件…需要本人确认"（:56） | [DOC-ONLY] |
| "`npm test`：6 项通过"（:77） | `tests/psd.test.mjs`（1 项）+ `tests/server.test.mjs`（5 项）= 6，与声明一致；本轮未运行 | [TEST]（存在性） |
| "Windows 实机未复测"（:82） | 如实 | — |

### 6.2 tests/ 实际断言

| 文件:行号 | 断言 | 覆盖 |
| --- | --- | --- |
| `tests/psd.test.mjs:9-13` | `runPython(tools/test_psd.py)` 返回 `ok===true`、`layers===3`（自造 RAW/RLE/隐藏图层 PSD，`tools/test_psd.py:1-4,36-60`） | PSD 解析器最小回路 |
| `tests/server.test.mjs:67-74` | 子进程秒退 + 8MB stdin → `rejects`，进程不崩 | 子进程容错 |
| `:76-91` | `pythonCandidates()[0].cmd === .venv python` | 解释器优先级 |
| `:93-104` | `YOUXING_PYTHON` 指向不存在路径 → `/api/create` 400 且 error 匹配 `/未找到 Python|npm run setup/`，服务存活 | 错误提示 |
| `:106-119` | 客户端中途断开 → 服务 200 存活 | 连接容错 |
| `:121-130` | `POST /api/psd-inspect` 非 PSD → 400 匹配 `/PSD|PSD 文件/`，服务存活 | 输入校验 |

**未覆盖**：渲染像素、rig 几何正确性、配准、蒙版守恒、格式转换（yxavatar/mavatar 往返）、撤销/重建恢复、录制 alpha、BroadcastChannel 同步、LivLive 页面。

### 6.3 qa-evidence/ 三份

| 文件 | 内容 | 性质 |
| --- | --- | --- |
| `editor-flow-results.json:1-58` | 14 条 `{name, status:"pass"}`，无时间戳、无断言、无截图；第 1 条"两界面切换和共享工程"指向已删除的 AI 对话界面 | 自述汇总 [DOC-ONLY]，部分过期 |
| `cli-imagegen-import.json:1-10` | `eyes_closed` 一条：`alignmentShift:[0,0]`、`outsideMaskChangedPixels:0` | 即 `art.py:38` 的报告；`[0,0]` **无法区分"真实零位移"与"`art.py:34` 吞掉 ECC 失败后未配准"** |
| `ai-parameter-plans.json:1-26` | 两条"计划将尾巴周期设为 7 秒…" + `operations` | 已删 AI 功能的输出样本 |

### 6.4 imagegen-proof.json 证明了什么

- 声明 `provider:"Codex built-in imagegen"`、`project:"da-fei-yu-1-generation-test"`、8 个素材、`cliExecuted:true`、`cliValidatedTargets:["eyes_closed"]`（`imagegen-proof.json:2-20`）。
- 产物佐证：该工程 `variants/`、`parts/body.png`、`parts/appendage_aquatic_tail.png`、`generated/new-run/*.png` 存在；`workspace.json.artReport` 6 个眼/嘴素材 `source:"imagegen"` 且 `alignmentShift` 为非整数小量（ECC 实际运行）。
- 结论：**生图确实发生过**（文件与配准数值是真实产物），但 **"CLI 自动链路"只对 1 张有记录**；其余 7 张来自作者会话内交互式 Codex（`art-service.mjs:21` 自己也写"会话内生图成功与 CLI 实际执行结果分别记录"）。整体 [DOC-ONLY]+[ARTIFACT]，鲸屿不采信为"链路可用"证据。

### 6.5 已知缺陷

- **TODO/FIXME**：自有代码 grep 0 命中（仅 `psd_import.py:89,127` 的"暂不支持"报错文案）。
- **README 自述限制**：人像分割非遮挡理解（`README.md:110`）；单图补不出侧/背面（`:214`）；WebM 其他剪辑软件未验证（`:133`）；Windows 实机未复测（`TEST-REPORT.md:82`）。
- **最可疑的 3 处吞错**：
  1. `tools/art.py:34` `except cv2.error:pass` — ECC 失败时**静默使用未配准的生成图**，报告仍写 `alignmentShift:[0,0]`（看起来像成功）。
  2. `server.mjs:62` `GET /api/projects` 内 `catch{}` — `workspace.json` 损坏的工程**从切换器里静默消失**（用户以为工程丢了）。
  3. `public/vendor/mesh-avatar.js:2857-2859` `catch → console.warn("eye / mouth sprites not loaded")` — 精灵加载失败静默退化为纯网格眨眼，UI 仍显示差分按钮（图片 `onerror` 隐藏，`app.js:56`）。
  （`lib/python.mjs:48-52` `guardStreams` 吞掉全部流错误是有意为之且有注释与测试，不列为缺陷。）
- **其他结构性缺陷**：① 重做未实现（`app.js` `future` 无消费者）；② 时间轴仅线性、仅 3 通道，导出播放器不消费关键帧与配音（`player.js` 无 `audio/keyframes`）；③ `mouthForm` 用 `sin(t*6)*0.5` 伪元音（`app.js:105`）→ I/O 嘴型靠时间摆动或手动按钮，不是音素驱动；④ `gazeX/Y、brow*、blush、hand*` 无驱动；⑤ 导出包含 `variants/generated/previews/reference-original` 等中间产物（示例 ~19MB）；⑥ PSD >2048 逐层取整可能 1px 接缝（`psd_import.py:252-267`）；⑦ 示例专用"蓝发阈值"（`pipeline.py:138-141`）对非蓝色角色无效；⑧ `tools/extend-runtime.py` 以字符串替换修补 vendored 运行时，上游升级即失配；⑨ `public/mediapipe/README.md:10-13` 声称的 package-lock/Vite 不存在；⑩ LivLive 页面的面部追踪默认从 `cdn.jsdelivr.net` 拉 tasks-vision WASM（`public/vendor/livliv/tracking.js` 默认 `wasm` URL；RuiC 只传 `modelUrl`，`livliv.js:194-195`）——与"全部本地"口径有出入（README.md:145 只说"首次需联网下载约 8 MB 运行时"）；⑪ HTTP 无 token（§5.3）。

---

## 7. 鲸屿对应能力与重复建设风险

| RuiC 机制 | 鲸屿现有对应（worktree 文件:行号） | 缺口 | 复用方式 |
| --- | --- | --- | --- |
| PSD 分层导入 | **无**（全仓 grep `psd` 0 命中）。最近的是 `apps/desktop-host/src/main/character-studio-v2.ts:472-530` 对 `layered-2d-pack` 的质检：读 `layers.json{layers:[{name,role,file}]}` + 图片魔数 + 核心层齐全度；契约 `packages/shared-protocol/src/media.ts:479-491` `Asset2dStudioPackage.kind∈{live2d,layered-2d,sprite-2d,crosspet-import}` | 没有 PSD 读取、没有"图层→区域/部件"的建工程步骤 | 候选 RuiC-01：纯 TS 重写 `psd_import.py` 的读取子集，产出 `layered-2d` 包 + 草案 rig |
| 自动关键点 → rig 草案 | 无面捕/关键点；`packages/pet-renderer/src/stage-runtime.ts:193-257` `Live2dStageAdapter` 是**纯参数状态**（无模型加载、无 WebGL）；`:63-80` `visemeToLive2dParams` 已有 viseme→Cubism 口型映射 | 没有从立绘得到锚点/rig 的能力 | 候选 RuiC-02（依赖实时渲染 PoC 落地后再做，避免"类型无消费方"） |
| 生成图配准 + 蒙版守恒导入 | `apps/desktop-host/src/main/media-gateway.ts:104-121` 仅做图片魔数/尺寸校验；`image-gen-client.ts:219-247` 有在线 Images API `edits` 端点但 `MediaJobSubmitRequestSchema`（`media.ts:296-305`）**无 mask 字段** | 无配准、无"蒙版外像素不变"的硬约束与报告 | 候选 RuiC-03：配准+守恒导入 + 契约 `VariantImportReport` |
| 表情差分精灵 | `packages/pet-renderer/src/spritesheet-renderer.ts`（aboutme-pets 导入的 WebP 精灵）与 `pose-skin.ts`（静态姿势图）能播放已有差分；`stage-runtime.ts:63` 有 viseme 分类 | 不能从一张立绘**生成**差分，也没有"按 ROI 裁切 + 元音→精灵"的映射 | 候选 RuiC-04（与 RuiC-03 共用导入路径） |
| 独立部件切分 | `character-studio-v2.ts:306` 仅按文件名 `detectLayerRole` | 无多边形/语义切分、无眼部线稿分离 | 随 RuiC-01/02；`unblend/eye_curves/fill_skin` 算法（MIT）可移植 |
| 动作参数 | `packages/pet-renderer/src/types.ts:61-82` `PetAvatarRenderer.play(PetActionState)` 为**离散动作槽**；`stage-runtime.ts:115-126` `StageEmbodimentAdapter` 定义了参数接口但 Live2D 适配器是参数占位；契约 `PetRendererTypeSchema` 含 `'live2d'` 占位（`shared-protocol/src/index.ts:15`） | 无连续参数模型、无 Cubism/LivLiv 参数映射表 | 归 LivLiv Renderer PoC（任务书 §9/§10），不单开 RuiC 工单；RuiC 的 PARAMS 范围（角度 ±30°、眼 0..1.25）可作契约默认值参考 |
| 时间轴 | `packages/pet-renderer/src/action-runtime.ts:160-200`（`ScriptCue`/`decideScriptCue`）是**片段接力**，无关键帧插值；契约 `animation.ts:157-234` | 无数值关键帧轨道（任务书 §10 要求 LLM 只出高层语义、运行时做确定性插值——关键帧模型正是"确定性插值"的载体） | 候选（低优先）RuiC-08：契约层 `KeyframeTrack` + 纯函数插值（含缓动），禁止线性-only |
| 自动补绘 | 无本地 inpaint；只有在线/CLI 整图编辑 | 无离线兜底 | RuiC-03 可选子项（OpenCV.js 或 Python sidecar，需许可证核查） |
| 候选绑定 | 无 | RuiC 也没有 | 不做 |
| 实时预览（WebGL2 网格运行时） | `apps/desktop-host/src/renderer/pet-stage/main.ts:638-660` 按 `manifest.renderer` 选 webm/sprite/pose 三种；无 WebGL 后端 | 鲸屿首选 LivLiv SDK（任务书 §4）；Mesh Avatar 运行时（MIT）是**备选**后端，非主线 | 不 vendored；若 LivLiv PoC 失败再评估 |
| 透明 WebM 录制 | 无 `MediaRecorder/captureStream`（grep 0）；烘焙走 FFmpeg（`video-pipeline.ts:14` "一切以实测为准"，`:114` 读 `ALPHA_MODE`） | 无浏览器内轻量录制 | 候选 RuiC-05（任务书 §16 允许作轻量方案，但必须接既有 alpha 实测） |
| 工程撤销/重建回滚 | `asset-registry-v2.ts:346` 资产版本不可变快照 + 一键回滚（资产级）；无编辑器级撤销栈、无"重建失败回滚" | 缺编辑器级 undo/redo 与构建回滚 | 候选 RuiC-06 |
| OBS/跨进程同步 | `apps/desktop-host/src/main/webui-server.ts:5-8`（回环 18780、随机 device token、所有路由 `authorize` 401，`:853-855`；`/ws?token=`，`:1023`）；`/obs` 只读页（`:417-422`）；载荷 `LiveObsStagePayload`（`shared-protocol/src/live.ts:146-163`：`sessionId, characterId, expression, lyrics…`，**无 seq/单调时钟/模型版本/世代**）。全仓**无 BroadcastChannel** | 表演参数快照、序列号、陈旧失效、重连恢复 | 候选 RuiC-07（见 §8） |

**BroadcastChannel 使用点（RuiC）**：`public/app.js:13` `new BroadcastChannel('youxing-live')`；每帧 `postMessage({type:'frame', id, params, expression, settings, partMotions, visibility, isolated, suppressSway, tailGain})`（`:115`）；消费者 `public/player.js:6`（OBS 页，`data.id===id`，700ms 无信号回退待机 `:9`）与 `demo/demo.js:3,160-170`（静态演示页驱动 iframe）。后台由 `public/clock-worker.js:2` 30Hz `setInterval` 驱动 `frame()`（`app.js:271`）。**它同步的是"编辑器每帧参数快照"**，同源页面间、无鉴权、无序列号。

---

## 8. 复用方式

**采用（按价值排序）**
1. **PSD 读取子集 → 纯 TS**：只读 8 位 RGB/灰度、RAW/RLE、`luni` 名、opacity、visible、bounds；显式拒绝 PSB/16-32 位/CMYK/ZIP/蒙版/混合模式并给中文提示（沿用 `psd_import.py:87-91,125-144` 的报错语义）。坐标系：统一到 ≤2048 工作画布时**改为"先合成再整体缩放"或"统一仿射后再取整"**，避免逐层取整接缝。
2. **三点锚点 → rig 草案**：移植 `make_rig` 的比例推导（`pipeline.py:18-28`）为纯函数 + MediaPipe 478 点→锚点索引表（`app.js:150`），输出鲸屿契约里的 rig 草案（需先有消费方）。
3. **配准 + 蒙版守恒导入**：移植 `art.py:20-38` 流程；**修正两点**——ECC 失败必须显式失败并进报告（不吞）；`outsideMaskChangedPixels` 改为**回填前测量**（否则恒 0）。
4. **差分裁切 + 元音映射**：`recrop_sprites`（`pipeline.py:153-173`）与 `MOUTH_SHAPES/classifyVowel`（`mesh-avatar.js:1513-1532`）的思想，接到鲸屿 `LipSyncViseme`（`lip-sync.ts:46-53`：closed/teeth/open/wide/round）→ a/a_half/i/o 精灵。
5. **重建回滚骨架**：`server.mjs:66-73` 的"备份→执行→失败原样回写"模式用于 RuiC-01 的建工程步骤。
6. **轻量录制器**：`app.js:127-136` 的离屏 canvas + `captureStream` + VP9 优先，产物必须过 `video-pipeline.ts` 的 alpha 实测。

**不采用（及原因）**
- `codex exec --approve-for-me` 全自动批准与无 token 的 `/draw` 端点（§5.2-5.3）——鲸屿保持 `codex-image-backend.ts:184` 的无批准标志 + `execFile` 数组。
- 已删除的 AI 对话式 rig 修改（§5.1）。
- **BroadcastChannel 作为跨进程同步主线**（任务书 §13）：同源页面限定、无鉴权、无序列、无重连语义。**鲸屿替代口径**：在 `webui-server.ts` 的 `/ws`（token 鉴权）上新增表演状态快照消息——`{sessionId, characterId, embodimentInstanceId, assetVersion, generation, seq(单调), monotonicMs, params 快照, motionChannel, weight, priority, fadeIn/fadeOut, interruptibility, staleAfterMs}`；订阅方（OBS `/obs` 页、编辑预览实例）按 `sessionId+generation` 丢弃陈旧帧、按 `staleAfterMs` 回退待机、重连后先拉 `/api/state` 快照再续订。桌面/直播/编辑预览用 `motionChannel` 与实例角色分离，不共享写权限。
- vendored Mesh Avatar 运行时整体、LivLive 21 位角色素材、HarmonyOS 字体、示例"大肥鱼"任何素材、`extend-runtime.py` 式就地补丁。

---

## 9. 产品价值十问（对应 Owner §1「重点解决」的 10 条）

| # | Owner 目标 | RuiC-2D 贡献 | 价值判定 |
| --- | --- | --- | --- |
| 1 | 仅靠生图/图像编辑模型做高质量桌宠 | 提供"整帧生成 → 配准 → 蒙版裁入"的可验证闭环（`art.py`）；但依赖 Codex 全批准执行，且 7/8 素材无 CLI 记录 | **方法可用，执行机制不可用**；鲸屿用自有 Codex 后端 + RuiC-03 |
| 2 | 原创角色自动拆层、补绘、骨架与网格绑定 | PSD 读取 + 三点锚点 rig + 语义/多边形/眼部三类切分 + 本地 inpaint 兜底；无多候选 | **高**：RuiC-01/02/03 直接补鲸屿空白 |
| 3 | 实时呼吸、眨眼、表情、口型、视线、物理 | 呼吸/眨眼/眨眼精灵/尾巴与发丝弹簧可运行（vendored MIT 运行时）；**口型仅 RMS、视线无驱动、眉/腮红无驱动** | 中：机制参考；渲染后端归 LivLiv PoC |
| 4 | 丰富且可组合的动作 | 每部件周期摆动 + 3 通道脉冲关键帧；无动作库、无组合语义 | 低：鲸屿 action-runtime 已更强 |
| 5 | 自主玩游戏时的真实事件表现 | 无 | 无 |
| 6 | AI 自主直播与 OBS 输出 | BroadcastChannel→player.html 透明页 + `chrome=0` LivLive 页；无鉴权、无序列 | 低：只取"只读 OBS 页"形态，通道换 RuiC-07 |
| 7 | 同一角色多种身体表现 | 无（单 rig） | 无 |
| 8 | 可编辑角色源工程 | `.yxavatar` 全量可逆（含 draft）；但 `.mavatar` 有损、`.livliv` 零互通；导出播放器不播关键帧/配音 | 中：**格式矩阵本身**是鲸屿设计资产包的前车之鉴 |
| 9 | 实时动作烘焙为 WebM/Sprite | 浏览器内 `MediaRecorder` 录制器（VP9 优先）；无 alpha 自检、无 FFmpeg 路径 | 中：RuiC-05 轻量方案 |
| 10 | 降低对批量 AI 视频生成的依赖 | 6 种差分 + 网格形变替代视频；但 AI 差分生成本身仍依赖生图模型 | 中：与鲸屿路线一致 |

---

## 10. 验收方法（按鲸屿证据分级）

| 能力 | 验收 | 等级 |
| --- | --- | --- |
| PSD 读取 | 自造夹具（RAW/RLE/隐藏层/opacity<255/灰度/luni 中文名）往返断言；4096×4096 → 2048 缩放后相邻层接缝像素 = 0（抽行扫描）；PSB/16 位/ZIP/CMYK 各返回明确中文错误且服务存活 | [SIMULATION]（夹具）→ 真实 PSD 样本 [E2E-HOST] |
| 锚点→rig 草案 | 固定测试图 → 锚点与人工标注误差 ≤2px；`make_rig` 比例常量与 RuiC 一致的快照测试；草案通过 Zod 校验 | [SIMULATION] |
| 配准+守恒导入 | 对已知 (dx,dy)∈[-6,6]px 的合成位移图，ECC 回收误差 ≤0.1px；>8px 必须拒绝；**回填前**测得的蒙版外差异像素 = 0；ECC 异常路径必须进报告 `status:"failed"` | [SIMULATION] |
| 差分裁切 | 裁切矩形 ⊂ ROI 膨胀区；羽化边缘 alpha 单调；viseme→精灵映射表快照 | [SIMULATION] |
| 录制器 | 录 2s → `ffprobe` 流/帧率/音轨；抽帧角落 alpha=0、中心 alpha>0（接 `video-pipeline.ts` 实测）；后台标签页不掉帧统计 | [E2E-HOST] |
| 撤销/重做/回滚 | 随机操作序列后 undo/redo 栈一致；注入构建异常 → `built/` 与 3 个 json 字节级还原 | [SIMULATION] |
| 表演快照通道 | 无 token 401；旧 `generation` 帧被丢弃；超 `staleAfterMs` 回退待机；断线重连后首帧来自 `/api/state` 快照 | [E2E-HOST] → OBS CEF 真机 [REAL-DEVICE] |
| 整体 | 任何沙盒结果不得写成真机验收；Windows 11 实机另测（RuiC 自己也未复测 Windows，`TEST-REPORT.md:82`） | — |

---

## 11. 建议工单（编号占位，由主控分配）

| 候选 | 范围 | 业务文件估算 | 依赖 / 风险 |
| --- | --- | --- | --- |
| **RuiC-01 分层 PSD 导入器（纯 TS）** | `apps/desktop-host/src/main/psd-import.ts`（读取子集 + 中文报错）+ `psd-import.spec.ts`（含夹具生成器，移植 `tools/test_psd.py` 思路）+ `character-studio-v2.ts` 接 `layered-2d` 包（每可见图层→纹理条目，铺满层并入底图）+ 契约 `media.ts` 增 `psdImport?` 元信息（图层名/opacity/bounds）+ `docs/v2` 同步 | 5–6 | 无外部依赖；需决定"先合成再缩放"策略；Gate 3 覆盖率 ≥90% |
| **RuiC-03 差分配准与蒙版守恒导入** | `apps/desktop-host/src/main/variant-import.ts`（ECC 平移 + 羽化合成 + 回填前测量）+ spec + `media-gateway.ts` 接线 + 契约 `VariantImportReportSchema` + `character-studio-v2.ts` 展示报告 | 5–6 | 需要 OpenCV 能力：`@techstark/opencv-js`（Apache-2.0，需核实）或 Python sidecar（新增 cv2 依赖）——工单内先做许可证与体积决策 |
| **RuiC-04 差分裁切 + viseme→精灵映射** | `packages/pet-renderer/src/variant-sprites.ts`（ROI 裁切 + 羽化）+ spec + `stage-runtime.ts` 增 `visemeToVariantSprite` + 契约 `PetAvatarClip.spriteVariant?` | 4–5 | 依赖 RuiC-03 的产物；避免与 spritesheet-renderer 重复 |
| **RuiC-07 表演状态快照通道（替代 BroadcastChannel）** | `shared-protocol/src/live.ts`（或新 `performance.ts`）增 `PerformanceStateSnapshotSchema` + `webui-server.ts` `/ws` 广播 + `live-runtime.ts` 产出快照（seq/单调时钟/generation）+ `/obs` 页消费 + spec | 6 | 契约先行；消费方必须真实存在（OBS 页）；不放宽 NC 角色公开直播限制 |
| **RuiC-06 编辑器撤销/重做 + 构建回滚** | `character-studio-v2.ts` 撤销栈（含 redo）+ 构建备份/回滚（移植 `server.mjs:66-73` 模式）+ spec | 4–5 | 与 RuiC-01 共建工程步骤时合并实施更省 |
| **RuiC-05 轻量透明录制器（可选）** | `apps/desktop-host/src/renderer/...` 离屏 canvas 录制 + 主进程保存 + 接 `video-pipeline.ts` alpha 实测 | 4–5 | 任务书 §16 首选固定步长 + FFmpeg；本单仅作轻量补充 |
| **RuiC-02 关键点→锚点→rig 草案（暂缓）** | 渲染进程 Worker（FaceLandmarker IMAGE）+ 索引表 + rig 草案纯函数 + 契约 | 5–6 | **阻塞于 LivLiv Renderer PoC**：没有消费方就不建类型（AGENTS.md §5.1 / 任务书 §20） |
| **RuiC-08 关键帧轨道契约（低优先）** | 契约 `KeyframeTrack` + 纯函数插值（含缓动）+ spec | 3–4 | 需先确认 LLM 高层语义→关键帧的运行时归属（任务书 §10） |

---

## 12. 复评记录表

| 日期 | 工单 | 结论变化 | 原因 |
| --- | --- | --- | --- |
| 2026-11-30 | 子任务 C（RuiC-2D 逐文件深读 + 格式兼容矩阵） | 初版档案建立。许可证：代码 MIT + 运行时 MIT（Mesh Avatar Studio，**vendored 改版**而非 README 所称"参考"）+ LivLiv 运行时 Apache-2.0 + 角色素材 **LivLiv v1.0 非商业 / Kujira CC BY-NC-SA / Pen 无授权 / 大肥鱼 NC**。14 复用点全部定位到文件:行号；格式矩阵：`.yxavatar→.mavatar` 有损单向，`.livliv` 零互通。红线：`codex exec --approve-for-me`（`art-service.mjs:19`）+ 无 token HTTP（`server.mjs:40`）；AI 对话功能无公开删除提交（`TEST-REPORT.md:3` 自述）。证据面：6 个 Node 用例，`qa-evidence/` 为自述 JSON，`imagegen-proof.json` 仅 1/8 CLI 验证 | 只读逐文件阅读 + git 历史 + grep + `unzip -l/-p` 探测 `.livliv`；未运行任何脚本 |
| （待填） | RuiC-01/03/04/07 实施 | — | 实施后按 `docs/VERIFY.md` 分栏记录 Mock 与真机项 |
