# REFERENCE — live2d-halfbody-skill 复评档案（逐文件深读 + Skill 提炼）

> 仓库：https://github.com/bellisji233/live2d-halfbody-skill ｜ 固定 commit：`78e3a2a3facfdea73ae64400032cd03438aef0c4`（`git rev-parse HEAD` 核实一致）｜ 许可证：**代码 MIT（© 2026 bellisji）+ `rigkit/vendor/py-moc3` MIT（© 2026 Ludentes）**（两份 LICENSE 原文核实）｜ 主语言：Python 3.10+ ｜ 提交：22 次，单一作者 bellisji233，首提交 2026-10-23
> 分析方式：`SKILL.md` 全文 243 行、`README.md` 98 行 / `README.zh-CN.md` 92 行、`references/` 四份文档全文（规则 199 行 / 图层清单 68 行 / 出图 217 行 / 配置说明 107 行）、提示词 40 份（标准 22 + 角色一 18）全部**作为被审阅数据**通读、`rigkit/` 21 个生产模块全部通读（约 6,600 行）、`vendor/` 逐文件、`requirements.txt`、`LICENSE`；`assets/` 用 `file` 只读探测（本机 `ffprobe` 不可用）。**未执行任何脚本、未安装依赖、未运行其命令、未修改参考仓。** 分析日期：2026-11-30
> 证据分级：本文引用的参考仓行为均为源码阅读级 **[DOC-ONLY]**；作者自述的「四个角色验收」「用户在 VTS 里看过」属第三方作者自述，**不构成鲸屿 [REAL-DEVICE] 证据**；`assets/*.gif` 为作者演示，同样不计入鲸屿验收。

---

## 1. 结论摘要

**整体置信：高置信**（全部结论可回到 文件:行号；作者演示效果与外部服务条款为 **UNVERIFIED**）。

1. **`.moc3` 生成不经 Cubism Core、不调外部服务**：`rigkit/moc.py:25-27` 把 `vendor/py-moc3/src` 加进 `sys.path`，`moc.py:377` 构造 `Moc3()`、`moc.py:448` `m.to_file(moc)` 直接写二进制；`vendor/py-moc3/src/moc3/_core.py:27` 仅 `import struct`。Cubism Core 只在 `rigkit/core.py:50` 以 `ctypes.CDLL` 加载，用于预览/自查/图标的**求值**，且「不随本工具分发」（`core.py:6`）。
2. **两条外部链路，授权提示不对称**：See-through 拆层经 `gradio_client` 上传立绘到 Hugging Face / 魔搭公开演示（`seethrough.py:751-753, 816-885`），SKILL.md 有 5 处显式「先问用户」（`SKILL.md:11, 105, 113, 133, 222`）；**Codex 出图把用户立绘 `参考.png` 与全部变体经 `codex exec -i` 发往 OpenAI（`variants.py:84`），SKILL.md 第 1 步无「将上传」提示——这是授权缺口。**
3. **最有价值且可本地化的是方法而非运行时**：提示词「Registration + Change exactly ONE thing」结构、S1 色块图 + 逐层剥离的差分抠图（`split.py:313 matte`）、全画布对位（`split.py:141 align`）、素材四检（`check_art.py`）、翻折检测（`preview.py:219 flips`）、参数表与变形器树拟合（`rig.py:64`、`moc.py`）、VTS 非破坏安装（`vts.py:302`）——全部 OpenCV/numpy 本地，MIT。外部依赖只有「图像模型出图」与「See-through 语义拆层」两处。
4. **硬边界**：半身限定三处原文否定全身（`SKILL.md:32`、`README.zh-CN.md:22`、`README.md:22`）；`.moc3` 三处明说「不是 .cmo3，Editor 打不开」；**仓库内零自动化测试**；Windows 未验证（`SKILL.md:236`）。

---

## 2. 许可证与权利

### 2.1 逐项

| 组件 | 位置（相对参考仓根） | 许可 / 状态 | 依据 | 对鲸屿的含义 |
|---|---|---|---|---|
| 仓库主体：`SKILL.md`、`references/**`、`rigkit/*.py`、`assets/*` | 全仓 | **MIT，© 2026 bellisji** | `LICENSE:1-3` 原文；`README.zh-CN.md:92` | 可移植，保留版权头 + MIT 全文 |
| `rigkit/vendor/py-moc3/src/moc3/{__init__.py, _core.py, __main__.py}` | 23 + 787 + 119 行 | **MIT，© 2026 Ludentes** | `rigkit/vendor/py-moc3/LICENSE:1-3`；`README.zh-CN.md:92`「`rigkit/vendor/py-moc3` 为 MIT，许可随附」 | 可移植或 TS 重写，保留双版权头 |
| `rigkit/vendor/see-through-mac.patch` | 单文件 unified diff（改 `common/modules/layerdiffuse/vae.py`、`common/utils/inference_utils.py`） | 针对 **Apache-2.0** 项目 See-through（`shitagaki-lab/see-through` @ `df019de`）的 **MPS 适配补丁**，非源码副本 | `see-through-mac.patch:1-11` 头注释自述；`file` 探测「unified diff output text」 | 鲸屿不 vendor；若用户自装 See-through 由用户自行 `git apply` |
| **Cubism Core**（`libLive2DCubismCore*.dylib/.dll/.so`） | **不在仓库** | **需查 Live2D 官方许可，本仓不 vendor** | `core.py:6`「Core 由 Live2D 提供，不随本工具分发」；`SKILL.md:234`；`README.zh-CN.md:92`；`core.py:17-24` 候选路径全是用户机器上的 Editor / Native SDK | 鲸屿同样不得 vendor；用户自装并接受 Live2D 许可，或另寻求值方案 |
| **Cubism Web SDK / WebGL** | **不在仓库、未使用** | 同上 | `render.py:3`「不需要 Cubism SDK：几何来自原生 Core，三角形自己画」；`preview.py:1-2`「Native Core evaluates every frame」 | 本仓无 Web SDK 可参考 |
| See-through 模型权重：`layerdifforg/seethroughv0.0.2_layerdiff3d`、`24yearsold/seethroughv0.0.1_marigold` | 运行时从 Hugging Face **下载约 13 GB**（`出图.md:143`） | **未核实 / 需单独检查** | `seethrough_local.py:152, 157` 模型 ID | 接入前必须审权重许可 |
| Hugging Face Space `24yearsold/see-through-demo` | 外部服务 | **未核实**（本轮未读 Space 页） | `seethrough.py:752` | 需用户授权 + 服务条款核查 |
| 魔搭端点 `https://studio-ljsabc-see-through.api-inference.modelscope.net` | 外部服务 | **未核实** | `seethrough.py:751` | 同上 |
| OpenAI Codex CLI 出图（ChatGPT 账号） | 外部服务 | **未核实**；受 OpenAI 条款约束 | `variants.py:84`；`SKILL.md:228` | 鲸屿已有同源后端，走既有审批 |
| VTube Studio 自带样例 `akari_vts/akari.vtube.json` | 用户本机 Steam 安装 | VTS 自带资源；本仓**只读模板结构**，不随仓库分发 | `vts.py:256` | 仅复制 JSON 结构 |
| Python 依赖 `numpy / opencv-python / Pillow / gradio_client / psd-tools` | `requirements.txt:1-5` | 未在仓内 vendor，各自许可（BSD-3 / Apache-2.0 / HPND / Apache-2.0 / MIT）| `requirements.txt:1-5` | 移植时登记 `docs/THIRD_PARTY_NOTICES.md` |
| `assets/示例.jpg`（1600×857 JPEG）与 4 个 `demo-*.gif`（320×320） | `assets/` | 随仓库 MIT；画面为作者自建角色 | `README.zh-CN.md:7-11` 用途说明 | 仅作作者演示证据，不作鲸屿素材 |

### 2.2 vendor 逐文件结论（★）

- `vendor/py-moc3/LICENSE`：MIT 全文 21 行，`Copyright (c) 2026 Ludentes`。
- `vendor/py-moc3/src/moc3/__init__.py`：23 行，导出 `Moc3 / SECTION_LAYOUT / MocVersion` 等，`__version__ = "0.1.0"`（`:13`）。
- `vendor/py-moc3/src/moc3/_core.py`：787 行；`:27` 仅 `import struct`（+ `dataclasses / enum / pathlib`）；`:47-52` `MocVersion` 枚举 `V3_00=1 … V5_00=5`；`:4-13` 二进制布局注释（64 字节头 + 160×uint32 段表 + 计数表 + 64 字节对齐体）。**grep 证实无 `ctypes / cffi / subprocess / requests / urllib / socket`**——纯 Python，无原生库、无网络。
- `vendor/py-moc3/src/moc3/__main__.py`：119 行 CLI（`info / params / meshes` 子命令）。
- `vendor/see-through-mac.patch`：两处 diff，把 See-through 改为 `cuda / mps / cpu` 自适应、bf16 载入、透明解码逐层（补丁头 `:1-11` 自述）。
- **结论：vendor 内没有 Cubism Core 的任何二进制（`.dll / .so / .dylib / .js`），没有第三方 Python 包源码副本，没有模型权重。** `find … -exec file` 全部为文本。

### 2.3 外部服务与模型权重许可

- 外部服务（HF Space、魔搭端点、OpenAI Codex）：**未核实 / 需单独检查**（本轮只读代码，未访问服务条款页）。
- 模型权重（两个 HF repo）：**未核实 / 需单独检查**。
- 作者自己在规则中记录的令牌隔离做法值得移植：`规则.md:95`（#59）「只把 token 发给它自己的网站：gradio_client 默认把本机存的 Hugging Face token 附在所有请求里，魔搭会因此拒绝请求，token 也外泄了」→ 实现 `seethrough.py:855` 对魔搭用 `token=False` + 显式 `Authorization: Bearer`。

---

## 3. 实际实现机制（任务书 §6 十四方法定位表）

| # | 方法 | rigkit 模块:行号（参考仓根相对） | 机制摘要 | 证据等级 |
|---|---|---|---|---|
| 1 | **统一身份锚点** | 提示词 `references/提示词/标准/A0-base.txt:3`（「The attached image is a STYLE AND IDENTITY reference only. Adapt this character, do NOT copy the reference.」+「Deliberately DIFFERENT from the reference:」）；`角色一/A0-base.txt:3-4`（「Keep recognisably: …」）；`variants.py:65-77`（A0 附 `参考.*` 作 `-i`）；`SKILL.md:65-76` 第 1 步用户确认立绘 | **文字级**身份锚（外貌/发色/眼/服装逐项写进提示词）+ **用户确认门**；**没有图像级身份校验**（无 face embedding、无 CLIP 相似度） | [DOC-ONLY] |
| 2 | **整张图一次只改一处** | `规则.md:14`（#2「只派整图编辑、改一处」）；`SKILL.md:88`「依次生成 13～17 张“整张图改一处”的变体…偏移 4 px 以内、改动只在该改的地方算合格」；`SKILL.md:221`；`出图.md:32, 193-194`；每份变体提示词 `:3`「Registration: … Identical camera, identical crop, identical character scale, identical pixel position … do not redraw anything that is not part of the change」+ `:5`「Change exactly ONE thing」；事后检查 `variants.py:94-118`（`cv2.phaseCorrelate` 对位、差异热图、`report.json` 记 `drift_px`） | 约束落在**提示词文本** + **事后量化**；代码**不阻断**超 4 px 的图（只记录，由 Agent/人删图重出，`SKILL.md:88`「不合格删掉重出，同一张最多三次」）。例外：`角色一/D9-brows-clear.txt:5`「Change exactly TWO things」是作者自己的历史例外 | [DOC-ONLY] |
| 3 | **差分与蒙版提取** | `split.py:313 matte()`（`with = a·F + (1−a)·without`，投影求 alpha，`hi=60 lo=10`）；`split.py:234 change_mask()`（差 >40、3×3 开、闭 15、补洞、≥400 px）；`split.py:466 find_features()`（V3−V5 五官）；`split.py:533 split_eye()`（V6 拆睫毛/双眼皮/下睫毛）；`split.py:275 label_map()`（S1/V4 色块）；`split.py:339 faint_crease()`；`split.py:367 tidy()`；`规则.md:23`（#8 同一张底先拿掉再加回） | 纯 OpenCV / numpy 本地 | [DOC-ONLY] |
| 4 | **被遮挡区域补绘（inpaint）** | **本地 OpenCV + 代码延伸，无外部 inpaint 服务**：`seethrough.py:615-616, 687-688` `cv2.inpaint(…, cv2.INPAINT_TELEA)`（镜框下脸皮、脸皮小洞）；`split.py:1004` `INPAINT_TELEA`（身上杂发）；`split.py:669 extend_rows()`（按列延伸脖子到下巴后/领口后、后发）；`split.py:691 hair_behind()`（发色沿列延伸、长发镜像）；`规则.md:20`（#5 补画只用在原来看不见的位置，正面可见像素必须是原画） | 本地 | [DOC-ONLY] |
| 5 | **图层统一坐标** | `图层清单.md:7`「每个图层是一张和画布同尺寸的 RGBA PNG，彼此对齐」；`split.py:141 align()`（`cv2.phaseCorrelate` 全局平移，`:147`）；`split.py:154 colour_fit()`（逐通道增益/偏移校色）；`split.py:400 Stack.finish()`（静止可见像素反解回底图，合成逐像素等于底图）；`split.py:432-441 Stack.save()`（全画布 PNG + `layout.json`）；`seethrough.py:76 st_layer()`（LANCZOS 缩放 + `pad_top` 白边）；`extras.py:139 edit()`（变体对位到 `R0-rest`） | 本地 | [DOC-ONLY] |
| 6 | **See-through 语义拆层** | `seethrough.py:816 fetch()`：`gradio_client.Client(HUGGINGFACE)`（`:752` `'24yearsold/see-through-demo'`）/ `Client(MODELSCOPE)`（`:751`），`:867` `connect().predict(handle_file(str(image)), r, seed, True, api_name='/inference')` → PSD；`:888 unpack()`（`psd_tools` 逐层全画布 PNG）；`:327 plan_as_drawn()` 合成（`:54-57` `ST_PARTS` 映射、`:63-66` `FEATURES/LASHES`、`:69` `EXPRESSIONS`）；本机路径 `:781 fetch_local()` → subprocess 调 See-through 自己 venv 跑 `seethrough_local.py`（`:152, 157` 模型 ID）；`seethrough.py` 与 `seethrough_local.py` 差异见 §3.1 | 外部 / 本机两路 | [DOC-ONLY] |
| 7 | **面部/眼睛/嘴型/长发/饰品分层** | `图层清单.md:14-42` 头部层表（`Hair_Back :18`、`Hair_Tail_L/R :19`、`Ear :20`、`Face_Skin :21`、`Eye_White :23`、`Iris :24`、`Eye_Open :25`、`Eye_Lower :26`、`Eye_Crease :27`、`Eye_Closed :28`、`Eye_Smile :29`、`Brow_Neutral :30`、`Brow_Angry/Troubled :31`、`Nose :32`、`Mouth_Closed :33`、`Mouth_Open :34`、`Mouth_O/Line/Frown :35`、`Hair_Side :36`、`Hair_Bang :37`、`Hair_Bun :38`、`Glasses :39`、`Hat :40`）；`:44-48` Neck；`:50-52` 身体；`:54-56` Dangle；`:58-60` Pose；`图层清单.md:3`「名字就是绑定规则」；`split.py:754 plan()` 产出；`config.py:95 infer_role()`（名字→角色）；`config.py:138 default_warp()` | 本地 | [DOC-ONLY] |
| 8 | **参数自动绑定** | `rig.py:64-89 _params()`：`ParamAngleX/Y/Z [-30,0,30]`、`ParamBodyAngleZ [-10,0,10]`、`ParamBreath [0,1]`、`ParamEyeLOpen/ROpen`、`ParamEyeSmile`、`ParamEyeBallX/Y`、`ParamBrowForm`、`ParamMouthOpenY`、`ParamMouthVariant`、每缕头发 `ParamHair*`、`ParamHairPitch`、手势开关 `ParamPose*`（`SWITCH_KEYS :33`）、`ParamBodyAngleX/Y`、发梢/中段 `tip/mid`、`ParamMouthForm`、`ParamCheek`、挂件参数；`rig.py:91 _axes()` 按层角色分配轴；`rig.py:135 apply()` 单一事实源；`moc.py:167 write()` 在关键值采样为变形器树；`vts.py:57 MAPPINGS` 摄像头→参数 | 本地 | [DOC-ONLY] |
| 9 | **纹理图集** | `prepare.py:39 ATLAS = 4096`；`prepare.py:65-80 pack()`「Shelf packing by height」、`PAD = 4` edge 填充；`prepare.py:46 dilate_color()` 透明区扩色防双线性渗色；`prepare.py:222` 写 `texture_00.png`；`moc.py:408` `texture_indices = [0]*n`；`moc.py:471` model3 只列一张；`prepare.py:75` 图集满直接报错（**单图集、无自动分页/缩放**） | 本地 | [DOC-ONLY] |
| 10 | **三角形翻折检测** | `preview.py:219 flips(n=600)`：随机全参数组合（排除 `ParamPose*`，`:233`），Core 求值后有向面积符号 vs 静止（`:239`），返回总数与按部件统计；`SKILL.md:166`「翻折三角形应为 0」；`规则.md:40`（#22 等距网格防翻折）、`规则.md:60`（#36 取连续值）；`estimate.py:22 BODY_CELLS=40`、`:202` 等距线；`moc.py` `fit_grid/fit_group`（`TOL=.35` px） | 本地，**依赖 Core 求值** | [DOC-ONLY] |
| 11 | **原画合成对比** | `check_art.py:132-149`「原画对照」：静止叠图 vs `reference.image`（支持 `shift_y`），`:139` `lines = (d > 40) & inside`，输出 `原画对照.png` 红线；`出图.md:64`「平均差应在 0.1 以下」；`seethrough.py:743-744`「静止与原画（人物范围）平均差…按设计不追原画」；像素来源 `render.py:69 render()` | 本地 | [DOC-ONLY] |
| 12 | **露底检查** | `check_art.py:95-129`「露底」：每层按 `MOVES`（`:40-42`，侧发 30/8 px 等，按脸宽缩放）四向平移，`:118` `hole |= inside & (_over(moved) < .5) & (A[n] > .5)`，3×3 开运算，`:120` `hole.sum() > 20` 记录，品红标在 `露底.png`；`:151-189`「透出背景」（`CYAN :29`；静止 `hole > 20`、手势 `gone > 20`）；`:193-199`「夹带」 | 本地 | [DOC-ONLY] |
| 13 | **动态预览及人眼验收** | `preview.py:1-2`「Native Core evaluates every frame」→ `render.py:69 render()`（Core 几何 + numpy 软光栅；`render.py:3`「不需要 Cubism SDK」；**不是 WebGL、不是 Cubism Web SDK**）；`preview.py:70 sheet()`（11 姿势 `POSES :25-51`、固定检查区 3× `boxes() :53-67`、差异热图）；`preview.py:203 clip()`（`ffmpeg libx264 :213`，弹簧模拟头发 `SPRINGS :126`，`END = 21.` 秒固定时间轴 `:124`）；`SKILL.md:166`；`SKILL.md:178` 用户在 VTS 回复「通过 / 不通过：<现象>」 | 本地 + 人眼 | [DOC-ONLY] |
| 14 | **VTube Studio 配置及非破坏性安装** | `vts.py:22-29 vts_models_dir()`（`VTS_MODELS` env 或 Steam 默认路径）；`vts.py:233 package()`（moc3 / texture / cdi3 / physics3 / exp3 / model3 / vtube.json + icon，模板读 VTS 自带 `akari.vtube.json :256`）；`vts.py:302 install()`：目标已存在且 VTS 运行中 → 拒绝（`:307`）；已存在 `vtube.json` → 备份 `.json.bak`（`:317`）；`vts.py:272 merge_settings()` 只补缺失快捷键与映射；`规则.md:73`（#43） | 本地 | [DOC-ONLY] |

### 3.1 `seethrough.py` vs `seethrough_local.py` 差异（★）

| 维度 | `seethrough.py`（933 行） | `seethrough_local.py`（160 行） |
|---|---|---|
| 调用外部服务？ | **是**：`fetch()` 走 `gradio_client` 到 HF Space / 魔搭端点（`:751-752, 816-885`）；`--site local` 时转交 `fetch_local()`（`:781`） | **否**：本机 `subprocess` 用 See-through 自己的 venv 跑推理（`seethrough.py:793-804` 拼命令） |
| 端点从哪读 | 硬编码常量 `:751-753`（`MODELSCOPE` URL、`HUGGINGFACE='24yearsold/see-through-demo'`、`MAX_RES`） | 无端点；`SEETHROUGH_DIR` / `SEETHROUGH_PYTHON` 环境变量（`seethrough.py:785-789`） |
| 鉴权从哪读 | `HF_TOKEN` env（`:838`）→ 回退 `huggingface_hub.get_token()`（`:841-842`）；`MODELSCOPE_API_TOKEN` env 或 `~/.cache/modelscope/token`（`:756-759`）；魔搭请求头 `Authorization: Bearer`（`:855`） | 无鉴权；首次运行从 HF **匿名下载**约 13 GB 权重（`出图.md:143`「不用账号」） |
| 模型 | 远端演示（同模型，分辨率 1280 / 1536） | `layerdifforg/seethroughv0.0.2_layerdiff3d`（`:152`）、`24yearsold/seethroughv0.0.1_marigold`（`:157`） |
| 额外职责 | `plan_as_drawn()`（`:327`）合成规则、`restore_back()`（`:260`）、`expression_lashes()`（`:290`） | 仅 MPS 适配：`F.scaled_dot_product_attention / F.group_norm` 运行时替换（`:70-71`）、`patch_pipeline()`（`:74`）、fp32 文本编码 |
| 导入 | 依赖 `gradio_client`、`psd_tools`、`httpx`、`huggingface_hub`（可选） | `import torch`，并从 See-through 仓导入 `modules.layerdiffuse…`、`utils.inference_utils`（`:129-133`）——**不在本仓内** |

---

## 4. `.moc3` 生成真相与 Cubism Core 处置

### 4.1 写出路径（★ 一手代码）

- 入口：`build.py:24` `moc.write(rig, meshes, runtime, …)`。
- 序列化器：`moc.py:25` `sys.path.insert(0, …/vendor/py-moc3/src)`；`moc.py:26-27` `from moc3 import Moc3, SECTION_LAYOUT` / `from moc3._core import ElemType, ADDITIONAL_V303`。
- 构造：`moc.py:377` `m = Moc3(); m.header.version = 2  # V3_03`；按 `SECTION_LAYOUT` 填 ~100 个 typed array（`moc.py:380-441`）。
- 写出：`moc.py:448` `m.to_file(moc)`；`moc.py:461 manifests()` 写 `.cdi3.json` / `.model3.json`（`:471` `Textures: ["texture_00.png"]`；`:476-477` `EyeBlink` / `LipSync` 参数组）。
- 写出前断言：`moc.py:443-446`（绑定带索引在表内、关键形数 = 键数之积、坐标不越界）；`规则.md:67`（#40）「越界读到的是运行时指针…一次加载成功不算数」。
- `py-moc3` 本质：`_core.py:27` 仅 `import struct`；`:4-13` 文档化二进制布局；`:47-52` 支持写 `V3_00 … V5_00` 版本号。

**结论：`.moc3` 由纯 Python 序列化器直接写出，不经 Cubism Core「编译」，不调用任何外部服务，生成阶段不需要用户接受 Live2D 许可。** 证据等级 [DOC-ONLY]，置信：确定。

### 4.2 Cubism Core 的真实角色

- 加载：`core.py:50` `ctypes.CDLL(_find_core())`；`core.py:54-69` 声明 `csmReviveMocInPlace / csmInitializeModelInPlace / csmUpdateModel / csmGetDrawable*` 等——**只做加载求值 + 读几何**。
- 消费方：`render.py:12` `from .core import Model`（预览/短片/对比图/VTS 图标 `vts.py:259-260`（用 `render()` 出图再裁 `_head_box`））；`preview.py:221` `Model(...)` 在 `flips()` 里求值做翻折统计；`doctor.py:61-66` 把 Core 列为 ✗ 阻断项。
- 来源：`core.py:17-24` 候选路径（`/Applications/Live2D Cubism 5.x/res/libLive2DCubismCoreJNI.dylib` 或 `~/CubismSdkForNative*/Core/dll/...`）；`core.py:28-29` `CUBISM_CORE` env 优先；`core.py:38-39` 找不到即报错。
- 许可：`core.py:6`、`SKILL.md:234`、`README.zh-CN.md:92` 三处一致「不随本 skill 分发，按 Live2D 的许可使用」。仓库内**无** Core 许可文本。

### 4.3 「`.moc3` 当作可编辑 `.cmo3`」核查（★ 如实指出）

- **未发现**任何把 `.moc3` 说成可在 Cubism Editor 编辑的说法。三处原文相反：`SKILL.md:32`「产出是 VTS 直接用的 `.moc3`，不是 Cubism Editor 的工程文件（`.cmo3`），Editor 打不开。精修级的效果…要把 `layers-st/` 的图层导进 Cubism Editor 重新绑定」；`README.zh-CN.md:22`；`README.md:24`。
- `规则.md:13`（#1）「直接生成模型文件（工具：rigkit 直接写 .moc3）」——措辞是「生成」，不是「编辑」。
- **需要如实补一句细微点**：`py-moc3` 自身是 reader/**writer**（`_core.py:18-22` 用法示例 `moc["art_mesh.texture_indices"][0] = 1; moc.to_file("model_modified.moc3")`），即 `.moc3` 的**二进制字段**可被程序改写。这是「字段级补丁」，**不是** Cubism 工程级可编辑（无网格/变形器编辑语义、Editor 打不开），作者也未在 SKILL/规则中如此宣称。鲸屿若移植 py-moc3，文档口径应写「可程序读写的运行时模型」，不得写「可编辑工程」。

### 4.4 对鲸屿的 Cubism Core 处置建议

- 鲸屿现状：仓库内**无** Core、**无** Cubism Web SDK、**无** Live2D 渲染器（`grep -r "moc3|pixi-live2d|live2dcubismcore|CubismSdkForWeb"` 仅命中 `apps/desktop-host/src/main/character-studio-v2.ts` 的只读质检）；`docs/v2/ARCHITECTURE.md:251, 267` 把 Live2D 定位为「后续阶段」。
- 写 `.moc3` **不需要** Core（可移植 py-moc3 或 TS 重写）。
- 预览 / 翻折 / 图标需要「求值」，三选一：(a) 与参考仓同口径——用户自装 Editor 或 Native SDK 并接受 Live2D 许可，鲸屿不分发；(b) 用 LivLiv 类 MIT 运行时或 Cubism Web SDK 求值（**Web SDK 许可需单独审**）；(c) 自写变形器求值（`moc.py:49-67 warp_weights/warp_apply` 与 `render.py:15-66 _raster` 是公开数学，MIT）。
- **红线不变：Core 本体不得 vendor。**

---

## 5. 外部上传点与授权缺口

| # | 外呼点 | 文件:行号 | 目标 | 上传内容 | 鉴权读取 | SKILL.md 是否提示用户「将上传」 |
|---|---|---|---|---|---|---|
| U1 | See-through / Hugging Face | `seethrough.py:752, 816-885`（`Client :849/851`，`predict :867`） | gradio Space `24yearsold/see-through-demo` | 立绘 `A0-base.png` / `D5` / `D6` 整张 PNG（`handle_file`） | `HF_TOKEN`（`:838`）或 `huggingface_hub.get_token()`（`:841-842`） | ✅ `SKILL.md:11, 105, 113, 133, 222, 230`；`出图.md:11, 93, 125`；`规则.md:92`（#56） |
| U2 | See-through / 魔搭 | `seethrough.py:751, 855` | `https://studio-ljsabc-see-through.api-inference.modelscope.net` | 同上 | `MODELSCOPE_API_TOKEN` 或 `~/.cache/modelscope/token`（`:756-759`）；`Authorization: Bearer`（`:855`） | ✅ `SKILL.md:231` |
| U3 | See-through / 本机 | `seethrough.py:781-812`；`seethrough_local.py:152, 157` | 本机 subprocess；首次从 HF **下载** ~13 GB 权重（`出图.md:143`） | **不上传图** | 无（匿名下载） | ✅ `SKILL.md:120`「`--site local`：不传图，不占额度」 |
| U4 | **Codex 出图 — A0 从参考图** | `variants.py:65-77`（`images = ['-i', str(ref)]`）、`:84`（`codex exec -s workspace-write … -i 参考.png`） | OpenAI（ChatGPT 账号，`SKILL.md:228`） | **用户提供的立绘 `参考.png`** | Codex 自身登录态（`doctor.py:37` `codex login status`） | ❌ **无显式提示**。`SKILL.md:70` 只说「有立绘：存为 `参考.png`，生成时作为参考图附上」；通则 `SKILL.md:222`「传图到外部服务前先问用户」**未落到第 1 步** |
| U5 | **Codex 出图 — 变体** | `variants.py:84`（`-i 底图.png`） | OpenAI | A0 及全部变体（含 See-through 合成后的 `R0-rest` / `R0-rest-key`，`extras.py:98 write_key_rest`） | 同上 | ❌ 同上 |
| U6 | 令牌处理 | `doctor.py:4-5, 52-53` | — | — | 令牌文件**只查存在、不读出**；无明文硬编码（grep 证实） | ✅ `SKILL.md:222`「不在对话里复述 token」 |
| U7 | 令牌隔离 | `seethrough.py:853-855`；`规则.md:95`（#59） | — | — | 魔搭请求 `token=False`，避免 gradio_client 把 HF token 外泄给魔搭 | ✅（实现层正确做法，值得移植） |

**缺口结论**

1. **See-through 路径满足**任务书「外部上传立绘必须获得用户授权」：SKILL.md 五处显式同意 + `出图.md`/`规则.md` 同口径。
2. **Codex / OpenAI 路径是缺口**：用户立绘与所有变体经 `codex exec` 发往 OpenAI，SKILL.md 逐步骤中无「将上传」提示，仅环境说明（`:228`）与通则（`:222`）。鲸屿 `apps/desktop-host/src/main/codex-image-backend.ts:171-184` 同样没有「外部上传」标记字段——建议在 `MediaProviderCapabilitySchema` / `AgentSkillManifestSchema.declaredPermissions` 层补 `network:upload` 并在候选区提交前弹确认。
3. 本机 See-through 不上传，但**首次下载 13 GB**（`出图.md:143`），需在鲸屿网络/资产策略登记。
4. `seethrough.py:853-855` 的「token 只发给自己网站」是正确工程做法，移植时保留。

---

## 6. 半身范围依据

| 位置 | 原文（节选） | 性质 |
|---|---|---|
| `SKILL.md:3` | description「做出能在 VTube Studio 里直播用的**半身** Live2D 皮套…Builds a **half-body** Live2D avatar」 | 范围声明 |
| `SKILL.md:6` | 「# 半身皮套：从一张立绘到 VTube Studio」 | 标题 |
| `SKILL.md:8` | 「…做出能在 VTS 里直播用的**半身** Live2D 皮套」 | 范围声明 |
| `SKILL.md:32` | 「**做不到：大角度转头（要侧脸素材）、全身、手臂跟着摄像头连续动（要分段手臂素材）**」 | **明确否定全身** |
| `SKILL.md:209` | 「幅度按 VTS **半身取景**和真人动作判断」 | 验收口径 |
| `README.zh-CN.md:5` | 「…做出能在 VTube Studio 里直播用的**半身** Live2D 皮套」 | 范围声明 |
| `README.zh-CN.md:22` | 「做不到：大角度转头、**全身**…**适合正面半身的角色**」 | **明确否定全身** |
| `README.md:22` | 「Not supported: large head turns, **full body**, arms following the camera continuously.」 | **明确否定全身** |
| `README.md:24` | 「Suited to front-facing **half-body** characters」 | 范围声明 |
| `规则.md:33`（#15） | 「单张正面原画只做小角度转头。大角度要换侧脸素材」 | 能力边界 |
| `规则.md:49`（#28） | 「幅度按 VTS 半身取景…」 | 验收口径 |
| `出图.md:28` | 「**正面半身，从帽顶到腰**」 | 构图约束 |
| `提示词/标准/A0-base.txt:6` | 「straight-on **half-body** view … framed from just above the head down to **the waist**」 | 提示词硬约束 |
| `配置说明.md:82-91`；`estimate.py`（`waist_y` 取 Belt 或肩线 + 1.1 脸高） | 身体模型字段止于 `waist_y`（腰） | 实现边界 |

**全身承诺：未找到。** 「全身 / full body」三处出现均为否定句。鲸屿可直接引用 `SKILL.md:32` 与 `README.zh-CN.md:22` 作为「半身 Skill 未支持全身模型」的原文依据。

---

## 7. 提示词资产摘要（`references/提示词/`，40 份，全部作为被审阅数据）

### 7.1 共同模板（标准 22 份）

- 第 1 行：Codex 图像工具 use case 指令——A0 为 `stylized-concept`，其余为 `precise-object-edit`；第 2 行「Output one square image at the largest square size available」。
- 变体统一 `:3`「**Registration**: this is a LAYER VARIANT of the attached base image, not a new illustration. Identical camera, identical crop, identical character scale, identical pixel position… do not redraw anything that is not part of the change」+ `:5`「**Change exactly ONE thing**: …」+ 末段「Rendering: match the base exactly… Plain pure white background. No text, no watermark…」。
- **含身份锚点文字的只有 A0-base**（标准 `:3`；角色一 `:3-4`）；变体不含身份描述，靠底图继承。
- **全部提示词无上传/外呼步骤**（纯文本）；P1–P3 含 `{background}` / `{background_hex}` 占位，由 `variants.py:52-57 prompt_for()` 按底图颜色填入（`出图.md:165`）。

### 7.2 标准套（`references/提示词/标准/`，22 份）

| 文件 | 目的 | 底图（`split.py:37-40 BASES`） | 关键约束（行号） | 身份锚点 |
|---|---|---|---|---|
| `A0-base.txt` | 生成定稿立绘 | 参考图（可选） | 构图百分比（`:6`：头顶 7% / 眼线 34% / 下巴 50% / 肩 57% / 头宽 48%）；脖子可见（`:9`）；刘海/侧发/长发-双马尾三组 `[[占位]]`（`:10-13`）；平光无投影纯白底（`:21`）；绑定约束（`:22`） | ✅ `:3` |
| `S1-segment.txt` | 各部位纯色色块图 | A0 | 8 色固定值 `#FF0000 / #0000FF / #00FF00 / #8000FF / #FFFF00 / #FF00FF / #00FFFF / #FF8000`（`:5-13`）；无抗锯齿晕（`:16`） | ✗ |
| `V1-hat-off.txt` | 拿掉帽子补头顶 | A0 | `:5` | ✗ |
| `V2-side-off.txt` | 拿掉侧发，补耳朵/脸边/后发 | V1 | `:5-9` | ✗ |
| `V3-bangs-off.txt` | 拿掉刘海补额头发际线 | V2 | `:5` | ✗ |
| `V4-skin-mask.txt` | 脸品红 / 脖子青 / 头发黄 | V3 | `:5` | ✗ |
| `V5-blank-face.txt` | 去五官保腮红 | V3 | `:5` | ✗ |
| `V6-no-iris.txt` | 去虹膜留眼白 | A0 | `:5` | ✗ |
| `D1-mouth-open.txt` | 张嘴「ah」 | A0 | `:5` 约 1.5 倍宽、同中心 | ✗ |
| `D2-mouth-o.txt` | O 型嘴 | A0 | `:5` | ✗ |
| `D3-mouth-line.txt` | 一字嘴 | A0 | `:5` | ✗ |
| `D4-mouth-frown.txt` | 撇嘴 | A0 | `:5` | ✗ |
| `D5-eyes-closed.txt` | 闭眼 | A0 | `:5` 眼角像素对齐、无虹膜眼白 | ✗ |
| `D6-eyes-smile.txt` | 笑眼「^」 | A0 | `:5` | ✗ |
| `D7-brows-angry.txt` | 生气眉 | V3 | `:5` 内端下移约眉长 1/3；`:6`「this image has no bangs; do not add any」 | ✗ |
| `D8-brows-troubled.txt` | 困扰眉 | V3 | `:5` | ✗ |
| `F1-blush.txt` | 腮红加深 | R0-rest | `:5` | ✗ |
| `P1-wave.txt` | 招手 | R0-rest-key | `:5` 手离开头发留 `{background}` 缝；`:7` 衣服响应；`:9` 手长 ≤ 下巴到眼线；`:11` 背景色 `{background_hex}` | ✗ |
| `P2-explain.txt` | 摊手 | R0-rest-key | 同上 | ✗ |
| `P3-point.txt` | 指向 | R0-rest-key | 同上 | ✗ |
| `V8-head-off.txt` | 去脸/耳/脖，补后发内侧 | V3 | `:5` | ✗ |
| `V9-dangles-off.txt` | 拿掉吊坠补衣服 | A0 | `:5` 三处 `[[占位]]` | ✗ |

### 7.3 角色一套（`references/提示词/角色一/`，18 份，历史参考）

`A0-base.txt`（`:3-4` 身份段**写死了具体角色**「chibi-proportioned girl… teal-green irises」→ **不可复用**）、`A1-no-top` / `A2-hair-back` / `A3-arms-away`（换吊带 / 头发后梳 / 手臂平举，为完整肩颈）、`B1-B3`（旧版手势，use case 仍为 `stylized-concept`）、`D1-D6` / `D9-D11`（旧版表情；`D9-brows-clear.txt:5`「Change exactly TWO things」）、`H1-side-locks-off.txt`（**双输入**：第一张底图 + 第二张品红轮廓标注图，`:3`）、`H4-bun-off`。`出图.md:199`：「`提示词/角色一/` 是第一个角色用过的另一套变体…角色有发髻或需要完整肩颈时参考」。

### 7.4 作为鲸屿「标准提示词」来源的评估

- **标准 22 份可直接作为 Expression Variant Skill 的结构蓝本**（MIT 文字可移植；`[[…]]` 占位换角色；`{background}` 机制保留）。
- 角色一 18 份**不采用**（身份锁绑定他人角色）。
- 缺失项：标准套**没有**「侧脸/背面」变体（与半身/小角度一致）；**没有**针对动物耳/尾巴/辫子的变体（`README.zh-CN.md:38` 明说「清单之外的发型和饰物…可以让 Agent 在这个 skill 上扩展」）——对小星（猫耳/猫尾/双丸子头）需自补 V 变体与拆层规则。

---

## 8. 三张 Skill 映射表（步骤 → rigkit → 鲸屿落点 → 缺口 → 复用方式）

鲸屿落点均为本轮 `grep` 核实存在的文件（worktree 根 `ai-vtuber-workbench-rt2d-audit`，基线 `fa38009`）：
`apps/desktop-host/src/main/media-gateway.ts`（`compileBiblePrompt :42`、`submitImageJob :292`、`promoteApprovedCandidates :533`、候选区审批 `:5-10`）、`apps/desktop-host/src/main/codex-image-backend.ts`（`detectCodexCli`、`supportsImageEdit`、`exec :177-184`）、`apps/desktop-host/src/main/character-studio-v2.ts`（`inspectLive2dOrLayered2d :308`、`CharacterBibleStore :136`、`approveReference :222`）、`packages/shared-protocol/src/media.ts`（`Live2dLayerRoleSchema :423-435`、`Live2dAssetInspectionSchema :437-457`、`Asset2dStudioPackageSchema :478-491`、`AssetProvenanceSchema :101-116`、`AssetRegistryCategorySchema :619-631`）、`packages/shared-protocol/src/ecosystem.ts`（`AgentSkillManifestSchema :39-57`）、`apps/desktop-host/src/main/skill-host.ts`（`SkillHost` 包 `SkillRegistry :46-52`）、`packages/ecosystem-catalog/src/validate.ts`（skill 安全扫描 `:63-69`）、`tools/capability-sdk/src/scaffold.ts`（`kind: 'skill' :192`）、`apps/desktop-host/src/main/asset-registry-v2.ts`、`packages/shared-protocol/src/character.ts`（`EmbodimentKindSchema :289-295` 含 `'live2d'`）。
> 任务书写的 `docs/v2/CAPABILITY-SKILL.md` 在仓库中不存在，实际为 `docs/v2/CAPABILITY-SDK.md`（skill 行 `:14`、校验规则 `:48`）。

### 8.1 Character Layer Skill（一张立绘 → 分层包）

| 步骤 | rigkit 模块:行号 | 鲸屿落点 | 缺口 | 复用方式 | 外部依赖 |
|---|---|---|---|---|---|
| L1 立绘定稿 + 用户确认 | `variants.py:65-77`；`SKILL.md:65-76` | `CharacterBibleStore.approveReference`（`character-studio-v2.ts:222`）；`MediaGenerationGateway.submitImageJob`（`media-gateway.ts:292`） | 已有审批流；缺「上传告知」字段 | 复用 | ✅ Codex/OpenAI（需授权提示） |
| L2 生成 S1/V*/D* 变体 | `variants.py:84, 94-118` | `media-gateway.ts:292` + `codex-image-backend.ts:171-184` | **无对位检查 / 色差校正**（`split.align / colour_fit`） | 移植后处理（MIT） | ✅ Codex/OpenAI |
| L3 自拆（色块 + 剥离差分） | `split.py:754 plan`、`:313 matte`、`:234 change_mask`、`:275 label_map`、`:466 find_features`、`:533 split_eye` | 无 | 全缺 | 移植（MIT 保留版权头） | 本地 |
| L4 See-through 语义拆层 | `seethrough.py:816 fetch` / `:781 fetch_local` / `:888 unpack` | 无 | 全缺；需用户授权门 + 权重许可审查 | 思想重写（provider 可替换），**不 vendor 模型** | ✅ HF/魔搭 或 本机 13 GB |
| L5 合成（See-through 原样 + 自拆修正） | `seethrough.py:327 plan_as_drawn`、`:54-69` 映射表 | 无 | 全缺 | 移植规则（MIT） | 本地 |
| L6 补绘（inpaint / 延伸） | `seethrough.py:615, 687`；`split.py:669, 691, 1004` | 无 | 全缺 | 移植（OpenCV） | 本地 |
| L7 全画布对齐输出 `layout.json + parts/` | `split.py:141 align`、`:400 finish`、`:432 save` | `inspectLive2dOrLayered2d` 的 `layered-2d-pack` 分支（`character-studio-v2.ts:308`）；`Live2dLayerRoleSchema`（`media.ts:423`） | 鲸屿只「检查」不「生成」；角色枚举 10 值 vs 图层清单 30+ 名 | **契约扩展**（新增角色枚举 + 映射表） | 本地 |
| L8 素材检查四项 | `check_art.py:95-199` | `inspectImageAsset` 只查 MIME/尺寸（`media-gateway.ts:104`） | 全缺 | 移植（MIT） | 本地 |
| L9 手势 / 脸红层 | `extras.py:308 run`、`:165 pose_layer`、`:260 flush_layers`、`:98 write_key_rest` | 无 | 全缺 | 移植 | ✅ Codex（P1–P3）+ 本地合成 |

### 8.2 Expression Variant Skill（表情 / 手势差分）

| 步骤 | rigkit 模块:行号 | 鲸屿落点 | 缺口 | 复用方式 | 外部依赖 |
|---|---|---|---|---|---|
| E1 以合成静止图 `R0-rest` 作底 | `extras.py:98 write_key_rest`；`出图.md:151-153`「底图不是立绘，是最终图层的静止合成」 | `MediaGenerationGateway` 候选区（`media-gateway.ts:292`） | 无「合成静止图作底」概念 | 思想 | 本地 |
| E2 变体提示词 | `references/提示词/标准/D*, F1, P*`；`variants.py:52 prompt_for` | `compileBiblePrompt`（`media-gateway.ts:42`）可拼装 | 无 Registration 段、无 `{background}` 占位 | 移植提示词结构（MIT 文字，换角色） | ✅ Codex |
| E3 对位 + 色差校正 | `split.py:141 align`、`:154 colour_fit`；`variants.py:94 check` | 无 | 全缺 | 移植 | 本地 |
| E4 抠出差分层 | `split.py:313 matte`、`:339 faint_crease`、`:367 tidy`；`seethrough.py:290 expression_lashes` | 无 | 全缺 | 移植 | 本地（或 ✅ See-through 拆 D5/D6） |
| E5 快闭眼换图 | `rig.py:208 _eye`（`closed_swap`）；`estimate.py` `eyes.closed_swap`；`规则.md:142`（#95） | 无参数化眼睛 | 全缺 | 思想 | 本地 |

### 8.3 Halfbody Rig Skill（分层包 → `.moc3` + VTS）

| 步骤 | rigkit 模块:行号 | 鲸屿落点 | 缺口 | 复用方式 | 外部依赖 |
|---|---|---|---|---|---|
| R1 估算 `character.json` | `estimate.py:85 estimate`、`:335` draft 不覆盖 | 无 | 全缺 | 移植 | 本地 |
| R2 网格 + 图集 | `prepare.py:166 prepare`、`:65 pack`、`:93 lattice_mesh`、`:227 _lid_mesh`、`:241 _mouth_mesh` | 无 | 全缺 | 移植 | 本地 |
| R3 参数表 / 变形 | `rig.py:64 _params`、`:91 _axes`、`:135 apply`、`:397 _head`、`:415 _turn`、`:460 body_field`；`surface.py:18 Surface`；`context.py:31 Context`、`:214 Lattice` | 无 | 全缺；鲸屿 `animation.ts` 无 Live2D 参数契约 | 移植（MIT） | 本地 |
| R4 写 `.moc3` + manifests | `moc.py:167 write`、`:377`、`:448`、`:461`；`vendor/py-moc3` | 无 | 全缺 | 移植 py-moc3（MIT，Ludentes 版权头）或 TS 重写 | 本地，**不需 Core** |
| R5 翻折检测 | `preview.py:219 flips` | 无 | 依赖 Core 求值 | 移植算法 | 本地（需 Core 或替代求值） |
| R6 预览 / 短片 / 放大图 | `preview.py:70 sheet`、`:203 clip`；`render.py:69` | `packages/pet-renderer/src/*`（WebM / Pose / Spritesheet，**无 Live2D**） | 无 Live2D 渲染后端（`ARCHITECTURE.md:251` 后续阶段） | 思想；渲染走 LivLivRenderer PoC（另子任务） | 本地（需 Core） |
| R7 VTS 非破坏安装 | `vts.py:233 package`、`:302 install`、`:272 merge_settings` | `AssetRegistryCategorySchema` `'live2d'`（`media.ts:623`）；`Asset2dStudioPackage.kind 'live2d'`（`:481`）；`EmbodimentBinding.kind 'live2d'`（`character.ts:291`） | 有登记位、无安装器；鲸屿目标是自有舞台而非 VTS | 思想（备份 + 只补缺失）→ 改为 `AssetRegistryV2` 发布 + 可选 VTS 导出 | 本地 |

**★ 外部依赖汇总**：需用户授权的步骤 = L1、L2、L4、L9、E2（Codex/OpenAI 与 See-through）；可本地化（OpenCV / psd-tools / numpy）= L3、L5、L6、L7、L8、E1、E3、E4、E5、R1–R4、R7；需 Core 的 = R5、R6（Core 不分发）。

---

## 9. 鲸屿对应能力与重复建设风险

**已有（本轮 grep 核实）**
- Character Bible + 参考图审批：`character-studio-v2.ts:136-270`（`approveReference :222`、`compilePrompt :270`）。
- 统一媒体生成网关 + 候选区 + 审批 + provenance：`media-gateway.ts:1-10, 292, 533`；Codex 后端 `codex-image-backend.ts`（`supportsImageEdit`、`exec :177-184`）。
- Live2D / 分层资产**质检**契约与实现：`media.ts:423-491`；`character-studio-v2.ts:308 inspectLive2dOrLayered2d`（读 `model3.json`、检查 `.moc3`、纹理魔数、LipSync/眨眼/头参数）。
- 资产登记位：`AssetRegistryCategorySchema` 含 `'live2d'`（`media.ts:623`）；`EmbodimentKindSchema` 含 `'live2d'`（`character.ts:291`）；`AssetProvenanceSchema`（`media.ts:101-116`）。
- Skill 注册 / 安全扫描 / 脚手架：`ecosystem.ts:39-57`、`skill-host.ts:46-52`、`ecosystem-catalog/validate.ts:63-69`、`capability-sdk/scaffold.ts:192`。

**没有**
- 任何拆层 / 补绘 / 对位 / 绑定 / 网格 / 图集 / `.moc3` 写出 / Live2D 渲染 / 翻折检测 / 露底检查代码（`grep -r "moc3|pixi-live2d|live2dcubismcore|CubismSdkForWeb"` 仅命中 `character-studio-v2.ts` 质检）。

**重复建设风险**
1. **不要再造第二套图像生成入口**：`variants.py` 的 Codex 调用等价于鲸屿 `codex-image-backend.ts`，应复用 `MediaGenerationGateway`，只新增「对位检查 / 色差校正」后处理。
2. **不要把 rigkit 的 `layout.json` 当新契约**：鲸屿已有 `Live2dLayerRoleSchema`（10 值）与 `Asset2dStudioPackageSchema`，应**扩展映射**而非并行 JSON（任务书 §18「不能在现有系统未支持某类别时生成没有消费方的裸 JSON」）。
3. **Skill 形态要过安全扫描**：参考仓 `SKILL.md:1-4` frontmatter 仅 `name / description`，无 permissions；鲸屿 `AgentSkillManifestSchema.declaredPermissions`（`ecosystem.ts:48`）必须声明网络上传类权限，否则 `validate.ts:63` 可能阻断或漏标。
4. **Live2D 渲染器**：LivLivRenderer PoC 是另一子任务；Halfbody Rig Skill 的 `.moc3` 产物 LivLiv 能否加载需在 LivLiv 任务中核实，本档不下结论。

---

## 10. 复用方式

| 对象 | 方式 | 条件 / 备注 |
|---|---|---|
| `rigkit/*.py`（MIT bellisji） | **移植**，保留版权头「Copyright (c) 2026 bellisji」+ MIT 全文 | 登记 `docs/THIRD_PARTY_NOTICES.md` |
| `rigkit/vendor/py-moc3`（MIT Ludentes） | **移植**或 TS 重写序列化器；保留双版权头 | 写 `.moc3` 不需 Core |
| `vendor/see-through-mac.patch` | **不 vendor**；用户自装 See-through 时由用户自行 `git apply` | Apache-2.0 衍生需保留 NOTICE |
| `references/提示词/标准/` 22 份 | **移植文字结构**，`[[…]]` 角色占位重写 | MIT |
| `references/提示词/角色一/` 18 份 | **不采用** | 他人角色身份锁 |
| See-through 服务调用流程 | **思想重写**（provider 可替换；端点配置化；本机模式保留） | 必须用户授权；权重许可单独审 |
| Cubism Core | **不 vendor**；用户自装并接受 Live2D 许可；或替代求值 | — |
| VTS 安装 | **思想**（备份 + 只补缺失），目标改为 `AssetRegistryV2` 发布 + 可选 VTS 导出 | — |
| `规则.md` 120 条 | 作为 Character Layer Skill「规则库」蓝本（MIT 文字），逐条标注适用范围（通用 / 特定情况） | 作者已按「问题 / 何时 / 怎么解 / 范围」四项写（`规则.md:5-9`） |

---

## 11. 产品价值十问

1. **解决什么用户问题**：无建模技能的用户从一张立绘得到可在 VTube Studio 直播的半身 Live2D（`SKILL.md:8`「给不想手动建模、不想调网格的人」）。
2. **对应鲸屿哪条需求**：任务书 §17「Halfbody Skill 直播半身路线」；§1「原创角色自动拆层、补绘、骨架与网格绑定」。
3. **产出物**：`<model_id>.moc3` + `.model3.json / .cdi3.json` + `texture_00.png`（`moc.py:461-478`）；VTS 包另含 `physics3.json / *.exp3.json / *.vtube.json / icon.png`（`vts.py:233-270`）；中间产物 `layers-st/` 分层 PNG 与 `layout.json`。
4. **真实效果证据**：作者 4 个角色（贝雷帽 / 毛线帽 / 眼镜 / 双马尾）+ 4 个 320×320 gif + 1 张 1600×857 jpg（`README.zh-CN.md:7-11`）；**零自动化测试、零量化报告**；「用户在 VTS 里看过」为作者自述（`规则.md:142, 151`）。
5. **耗时 / 成本**：一角色约 1 小时，18～22 张出图 + 1 次 See-through（`README.zh-CN.md:66, 74-86`）；HF 免费额度约 1～2 次/天（`SKILL.md:230`）；本机 See-through 整张约 21 分钟（`出图.md:143-144`）。
6. **质量边界**：静止比原画软（`SKILL.md:241`）；大角度转头 / 全身 / 连续手臂不支持（`SKILL.md:32`）；Windows 未验证（`SKILL.md:236`）；摄像头手势不稳定（`SKILL.md:240`）。
7. **外部依赖**：Codex（OpenAI 账号）、See-through（HF / 魔搭 / 本机 13 GB）、VTS、Cubism Core、ffmpeg。
8. **对鲸屿的可替代性**：拆层 / 绑定 / 检查 / 写出全可本地化（OpenCV + Python/TS）；仅「出图」与「See-through 语义拆层」需外部模型——前者鲸屿已有，后者需新增 provider 并走授权。
9. **风险**：Core 许可（不分发则可控）；See-through 权重许可未核实；OpenAI 内容政策；作者单项目 22 提交无测试，代码质量靠作者自验；Python 工具链与鲸屿 TS 栈异构。
10. **值不值得做**：**值得吸收方法、规则库与提示词结构**（高价值、低风险、MIT）；**不值得整体移植为运行时依赖**（依赖 VTS / Core / Python，无测试）；建议作为「创作工坊离线工具链」而非桌宠运行时。

---

## 12. 验收方法（人眼验收 → 可复核证据）

| 检查项 | 参考仓做法（文件:行） | 可复核证据 | 鲸屿落法 / 口径 |
|---|---|---|---|
| 变体对位 | `variants.py:94-118` `check()` → `check/<name>.png`（底图 \| 变体 \| 差异）+ `report.json` `drift_px`；阈值 ≤ 4 px（`SKILL.md:88`） | 三联图 + JSON | [SIMULATION]；每变体入 `docs/v2/evidence/` |
| 露底 | `check_art.py:95-129` `露底.png` 品红；`hole.sum() > 20` 逐条列出 | PNG + `报告.md` | 目标 0 或逐条解释 |
| 原画对照 | `check_art.py:132-149` `原画对照.png` 红线（`d > 40`） | PNG | 成线红线 = 0 |
| 透出背景 | `check_art.py:151-189` `青底.png`；`hole > 20` / `gone > 20` | PNG + 报告 | 青色缺口 = 0 |
| 夹带 | `check_art.py:193-199` | 报告 | 离主体碎块 = 0 |
| 翻折 | `preview.py:219 flips` → `folded triangles N`；`SKILL.md:166`「应为 0」 | 终端输出 | N = 0 |
| 动态短片 | `preview.py:203 clip` → `动作.mp4`（21 s 固定时间轴 `:148-150`） | mp4 | 人工看 + 固定检查区 3× 放大图（`:56-67`） |
| 并排对比 | `preview.py:70 sheet` → `对比-<姿势>.png` + `放大-<姿势>.png` + 差异热图 | PNG | 新旧版并排 |
| VTS 验收 | `SKILL.md:178` 用户回复「通过 / 不通过：<现象>」 | 对话记录 | **只有此步是 [REAL-DEVICE]**，须鲸屿 owner 在鲸屿机器复现；**作者 gif 不计入** |

---

## 13. 建议工单（占位编号，每单 ≤ 8 业务文件）

| 编号 | 名称 | 文件数 | 内容 | 依赖 / 阻塞 |
|---|---|---|---|---|
| `RT2D-HB-01` | Character Layer 契约扩展 | 2 | `Live2dLayerRoleSchema` 增 `eye_open / eye_closed / eye_lower / eye_crease / iris / mouth_* / neck / hair_side / hair_bang / hair_tail / pose / cheek / dangle`；`registry.ts` 导出 | 契约先行；先跑 `pnpm typecheck` |
| `RT2D-HB-02` | 变体对位与色差校正后处理 | ≤ 4 | 移植 `split.align / colour_fit` + `variants.check` 到 TS（新 `image-align.ts` + `media-gateway.ts` 挂钩 + spec） | 依赖 HB-01 无关；依赖既有候选区 |
| `RT2D-HB-03` | 素材检查四项移植 | ≤ 5 | `check_art` 露底 / 原画对照 / 透出背景 / 夹带 → 接入 `inspectLayered2dDirectory` | 依赖 HB-01 |
| `RT2D-HB-04` | 标准提示词库 + Skill 打包 | ≤ 3 | 22 份结构 + 角色占位 + `AgentSkillManifest`（`declaredPermissions` 含上传）+ `capability-sdk new skill` | 依赖 HB-02 产出的检查口径 |
| `RT2D-HB-05` | See-through provider 接入 | ≤ 5 | provider 接口 + 用户授权门（候选区确认）+ 端点配置 + 本机模式 | **阻塞：权重许可审查**；HF/魔搭条款 |
| `RT2D-HB-06` | `.moc3` 写出（py-moc3 TS 移植） | ≤ 4 | 序列化器 + manifests + 断言 | 不需 Core |
| `RT2D-HB-07` | 参数表 / 变形 / 翻折 / 预览 | ≤ 6 | `rig.py / surface.py / context.py / moc.py` 拟合 + `flips` + 软光栅 | **阻塞：Core 求值策略决策**（用户自装 / 替代求值） |
| `RT2D-HB-08` | 发布到 AssetRegistryV2 + 可选 VTS 导出 | ≤ 4 | `Asset2dStudioPackage.kind 'live2d'` 落盘 + 非破坏导出（备份 `.bak` + 只补缺失） | 依赖 HB-06/07 |

---

## 14. 复评记录表

| 日期 | 工单 | 结论变化 | 原因 / 证据来源 |
|---|---|---|---|
| 2026-11-30 | RT2D 审计 · 子任务 D | **初版档案建立**。逐文件深读 commit `78e3a2a`：许可证 MIT×2（bellisji / Ludentes）；`.moc3` 由纯 Python `py-moc3` 直接写出、不经 Core；Core 仅 ctypes 求值且不分发；外部上传两处（See-through 有 5 处授权提示；Codex 路径**无**显式提示→缺口）；半身限定三处原文否定全身；`.moc3` 三处明说非 `.cmo3`；40 份提示词全部为纯文本无外呼；**零自动化测试**；Windows 未验证 | 本地只读克隆 + `file` 探测 + 鲸屿 worktree `fa38009` grep；未执行参考仓任何脚本 |
