# V2-P2-11H — 手动导入视频管线（Manual Provider）证据

> 工单：`V2-P2-11H`（`V2-P2-11` 的子切片，owner 2026-11-28 指示「免费媒体生成 + 手动导入生产路线」，首期优先 Manual Provider）
> 状态：`IMPLEMENTED_UNVERIFIED`（**处理段**已在真机跑通并经 Chromium 像素级实测；**闭环其余环节未接线**，真实外部平台产物未跑过）
> 分支：`feat/whale-isle-v2`
> 本文件与代码注释、`docs/REFERENCE-dsh-pet.md` 复评表三处口径一致：**移植 dsh-pet 的方法结构 ≠ 鲸屿自研实现**，本切片**未移植任何 dsh-pet 源码**。

---

## §1 决策声明（开工前）

- **本次采用什么**
  1. **契约先行**（AGENTS.md 第一层铁笼）：新数据结构一律先落 `packages/shared-protocol/src/media.ts` 的 Zod Schema，登记 `registry.ts` 后跑 `pnpm gen:contracts`。
  2. **纯函数与执行段严格分离**：几何/抠像/转码参数/像素统计全部是**可单测的纯函数**；ffmpeg / ffprobe / Chromium 只出现在执行段。
  3. **复用仓内既有能力，不重复建设**：归一化几何与 `apps/desktop-host/src/main/image-pipeline.ts` 的 `planNormalize` + `planBlit` **同参同义**（内容高 90%、脚底线 0.97、水平居中、超界裁剪 + 补透明边）；候选落盘与人工审核**复用** `MediaGenerationGateway` 既有 `MediaCandidateItem` / `reviewCandidate` / `promoteApprovedCandidates` 链路，**不另造第二套资产审核流程**。
  4. **手动 Provider 的诚实口径**：`supportsVideoGen` 恒 `false`（本 Provider 自己不生成视频），新增 `supportsManualVideoImport` 表达「本仓能接收并处理用户带回来的产物」；`protocol: 'manual'` = **不发起任何生成调用**。
  5. **alpha 真值两级实测 + 如实标注证据等级**：`alphaSource ∈ {chromium-frame, intermediate-frame, none}`。

- **本次不采用什么（为什么）**
  - **不把「产物带 `ALPHA_MODE` 标签」当成像素透明证据**：实测证明 ffmpeg 的 matroska 解复用器**不暴露** VP9 的 alpha 轨（详见 §4）。
  - **不做自动绿幕抠像为主路线**：dsh-pet 生产上全部走人工 PR 路线（chromakey 会误抠蓝/白道具）；本仓 `keying.mode` 默认 `none`，`chroma` 只是显式可选路径，且每次使用都在报告里告警。
  - **不硬编码任何平台的免费额度/模型名**：Owner 指示「额度以账号实际页面为准」；契约要求平台/模型/参数**原样记录**，由用户填写。
  - **不把「免费生成权」等同于「商业使用权」**：`rights` 三个开关（`allowCommercial` / `allowLivestream` / `allowRedistribution`）独立记录并落进 `AssetProvenance.reviewNotes`。
  - **不引入第二套动画引擎/播放器**：本切片只产出资产，不碰渲染层。

- **验证路径**：单测（纯函数 + 真实 ffmpeg 端到端，缺 ffmpeg 自动 skip）+ **`[REAL-DEVICE]` Electron E2E**（真实 ffmpeg + 真实 Chromium 抽帧）+ `pnpm verify:gate` 四道门禁。

- **回退方案**：本切片为**增量**（新增文件 + 契约向后兼容扩展），回退只需 `git revert`；`MediaProviderCapabilitySchema.supportsManualVideoImport` 有默认值、`MediaJobSubmitRequestSchema.protocol` 新增值向后兼容，既有行为逐位不变。

---

## §2 契约层（`packages/shared-protocol/src/media.ts`）

| 变更 | 内容 | 兼容性 |
| --- | --- | --- |
| `MediaProviderKindSchema` | 增 `manual-import` / `online-video-api` / `local-video-local` | 纯增量 |
| `MediaProviderCapabilitySchema` | 增 `supportsManualVideoImport`（默认 `false`） | 默认值 → 既有解析结果不变 |
| `MediaVideoProbeSchema`（新） | 容器/编码/像素格式/宽高/帧率/时长/大小/`hasAlphaTrack`/sha256/告警 | 新契约 |
| `MediaVideoKeyingModeSchema`（新） | `none` / `chroma` / `manual-matte` | 新契约 |
| `MediaManualImportRequestSchema`（新） | 角色/动作/源文件 + 平台三元组 + 权利声明 + 抠像参数 + 期望规格 | 新契约 |
| `MediaVideoProcessReportSchema`（新） | 输入探测 + 产出质检（复用 `WebmClipInspectionSchema`）+ 抠像方式 + `alphaSource` + 输出路径/哈希 | 新契约 |
| `MediaCandidateItemSchema` | 增可选 `videoProcess?` | 可选 → 既有候选逐位不变 |
| `MediaJobSubmitRequestSchema.protocol` | 增 `'manual'` | 纯增量 |

`packages/shared-protocol/src/registry.ts` 登记 3 条（`MediaVideoProbe` / `MediaManualImportRequest` / `MediaVideoProcessReport`）。

> **仓内既有缺口（如实标注）**：`media.ts` 的契约此前**从未进过登记表**。本切片只补登新增的 3 条，其余 media 契约的补登留待单独切片（避免一次性改动面过大）。

`pnpm gen:contracts` → **133 契约 / 133 $defs** + `protocol_models.py` 重生成。

---

## §3 处理管线（`apps/desktop-host/src/main/video-pipeline.ts`）

纯函数区（全部可单测）：

| 函数 | 职责 |
| --- | --- |
| `parseRationalRate` | ffprobe `r_frame_rate`（`24/1` → 24） |
| `parseFfprobeJson` | ffprobe JSON → `MediaVideoProbe`（**实测**） |
| `planKeying` | 抠像计划（chroma → `colorkey`；manual-matte → `alphamerge` + 附加输入） |
| `planVideoNormalize` | **归一化几何**（内容高 90%、脚底线 0.97、水平居中、超界裁剪） |
| `planNormalizeFilters` | 滤镜链：`scale → crop → pad(透明) → format=yuva420p` |
| `buildTranscodeArgs` | 转码参数（`libvpx-vp9` + `yuva420p` + 24fps + `-an`） |
| `parseBlackDetect` | ffmpeg `blackdetect` 输出 → 黑帧占比 |
| `analyzeRawAlpha` | **像素级** alpha 统计（透明/不透明/半透明占比 + 内容包围盒 + sha256） |
| `rescaleFrameStatsToSource` | 降采样抽帧的包围盒换算回源像素坐标 |
| `isSeamlessLoop` | 首尾帧 sha256 一致 = 无缝循环 |
| `buildWebmInspection` | 组装 `WebmClipInspection`（复用既有验收基线） |

### 归一化几何推导（与 `image-pipeline.planNormalize` 同参同义）

设舞台 640×360、`heightRatio=0.9`、`footlineRatio=0.97`：

```
contentHeight = 360 × 0.9   = 324        // 角色内容高度固定，切动作不跳变
scale        = 324 / bbox.height
offsetX      = round(320 − centerX × scale)   // 缩放后整帧在舞台上的左上角（可为负）
offsetY      = round(349.2 − bottom  × scale)  // 349.2 = 360 × 0.97（脚底线）
cropX        = max(0, −offsetX)   // 缩放后坐标系里的裁切原点
cropWidth    = min(scaledFrameW, 640 − offsetX) − cropX
padX         = cropX + offsetX    // 裁切块在舞台中的落点
```

实测样例（源 640×360，中央 200×200 红方块，色键抠像后包围盒 = 方块）：
`scale = 324/200 = 1.62` → 内容落点 **x ∈ [158.4, 480.8]**、**y ∈ [25.4, 349.4]**（脚底线 349.2 ✓、水平居中 ✓）。

### 时长策略（如实截断，不冻帧填充）

`转码时长 = min(期望规格, 舞台标准 10042ms, **源实测时长**)`。
源短于期望时**按源时长截断并告警**（「源视频时长（Xms）短于期望规格（Yms）」）——若硬拉到 10.042s，ffmpeg 会用**冻帧**填满，产出物与真实动作不符。

---

## §4 ★ 关键实测发现：alpha 真值只能由 Chromium 给出

本轮在真实文件上逐条实测（`/tmp/vp-test`）：

| 方法 | 对「真 alpha 的 VP9-Alpha WebM」的结果 | 结论 |
| --- | --- | --- |
| `ffprobe` 报 `pix_fmt` | **`yuv420p`**（不是 `yuva420p`） | matroska **不暴露** alpha 轨 → `pixFmt` **不能**用来判 alpha |
| `ALPHA_MODE=1` 标签 | 存在 | 只代表「带轨标记」，**≠ 像素透明** |
| `ffmpeg -pix_fmt rgba` 抽帧 | 存量真资产与自产资产**都**返回**全不透明** | 验证方法本身失效（假阴性） |
| `ffmpeg -i x.webm` 直接解码 | 丢 alpha | 同上 |
| **Chromium 抽帧**（隐藏 BrowserWindow → `drawImage` → `getImageData`） | **透明 190833 / 不透明 37704**（存量 `待机呼吸休闲.webm`） | ✅ **唯一可信路径** |

补充坑位：
- **必须 seek 之后再 `drawImage`**：未播放直接 `drawImage` 得到的是**空帧**。
- **Chromium 侧要 `-loop 1` 的等价处理**：测量页 HTML 写在**被测视频同目录**，保证 `file://` 同源；窗口 `webSecurity:false` 仅作跨目录兜底。

**因此本仓的 alpha 证据分两级，且在报告里如实标注**：

| 等级 | 来源 | 能证明什么 | 不能证明什么 |
| --- | --- | --- | --- |
| `chromium-frame` | 应用真实解码器抽帧产出物 | 产出物**像素级**透明占比、不透明占比、内容包围盒、脚底偏差、首尾是否一致 | — |
| `intermediate-frame` | 抠像**中间帧**（ffmpeg `-pix_fmt rgba` 可读到 alpha） | 抠像确实产出了 alpha | **产出物**的像素级 alpha（未经真实解码器验证） |
| `none` | 无 | — | 一切 |

---

## §5 手动导入编排（`apps/desktop-host/src/main/manual-media-host.ts`）

流程：**探测 → 抠像 → 定位轮廓 → 归一化 → 转码 → 实测质检 → 处理报告**。

- **定位角色轮廓**（决定归一化）：抠像模式下用 L1（ffmpeg 抠像后中间帧）读 alpha 取包围盒；不抠像模式需 Chromium 读源 alpha，否则**按整帧处理并告警**（「角色实际尺寸可能偏小」）。
- **多采样点取并集**：首/中/尾三帧的包围盒求并集，避免裁掉角色。
- **产出物质检**：ffprobe 实测（编码/尺寸/帧率/时长/`ALPHA_MODE`）+ `blackdetect` 实测黑帧占比 + Chromium 实测 alpha 与首尾一致性 + **脚底偏差**（复用 `WebmClipInspection.footlineDeviationPx`，正数表示高于标称脚底线）。
- **权利留档**：`buildManualImportProvenance()` 把平台/模型/参数原样写进 `AssetProvenance.reviewNotes`，并显式记录「免费生成权限与商业使用权限分离记录：商用=…／直播=…／再分发=…」。

## §6 网关接线（`apps/desktop-host/src/main/media-gateway.ts`）

- `probeProviders()` 新增 **Manual Provider** 能力位：`kind:'manual-import'`、`protocol:'manual'`、`supportsVideoGen:false`、`supportsManualVideoImport:true`、`requiresOnlineBilling:false`。
- 新增 `submitManualImport()`：**不发起任何生成调用**，建一个「等用户投喂产物」的任务 → 调 `ManualMediaHost` 处理 → 产物落成 `MediaCandidateItem`（带 `videoProcess`）→ 复用既有 `reviewCandidate` / `promoteApprovedCandidates` 人工审核链路。
- `submitImageJob()` 显式拒绝 `protocol:'manual'`（报明确错误而非静默走错路径）。

---

## §7 验证结果

### 单测（`apps/desktop-host/src/main/`）

- `video-pipeline.spec.ts`：**29 例**（帧率解析、探测三态、抠像三态 + 缺 matte 报错、归一化四例、滤镜链、转码三例、blackdetect、alpha 统计、无缝循环、包围盒换算、质检构造六例）。
- `manual-media-host.spec.ts`：**8 例**（权利/溯源分离记录、采样、包围盒并集、**真实 ffmpeg 端到端 4 例**、源缺失报错）。无 ffmpeg 的机器整体 `skipIf`。
- 合计 **37 例全绿**；desktop-host 既有 `media-gateway.spec.ts` **未回归**。

### `[REAL-DEVICE]` E2E（`apps/desktop-host/e2e/manual-video-import.e2e.spec.ts`）

真实 Electron（Playwright `_electron.launch`）+ 真实 ffmpeg + 真实 Chromium 抽帧，**3/3 全绿**：

| 用例 | 断言 | 实测 |
| --- | --- | --- |
| 色键抠像产出真实透明的 VP9-Alpha WebM | `alphaSource==='chromium-frame'`、`codec==='vp9'`、640×360、24fps、`hasAlpha`、**透明占比 > 0.3** | 透明 **0.544**／不透明 **0.456**（= 324×324 / 640×360，证明**按角色内容**归一化） |
| 归一化脚底落在 0.97 脚底线 | `footlineDeviationPx` ≈ 0 | 实测落在容差内 |
| **反向对照**：不抠像时绿幕仍实心 | `alphaOpaqueRatio > 0.70` | ≈ **0.81**（= 576×324 / 640×360） |

**反向对照为什么必要**：最初的对照设计（同一方形源，断言「不抠像 → 透明占比 ≈ 0」）**是错的**——舞台补边本来就透明，两条路径的透明占比完全相同，断言恒真。改为**非方形源（640×360）**后，抠像路径按**内容**（200×200 方块）归一化 → 不透明 0.456，不抠像路径按**整帧**归一化 → 不透明 0.81，两者才真正可区分。

### 本轮踩到并修掉的三个真问题

1. **ffprobe 的 `pix_fmt` 误报**：原质检把「`pixFmt !== 'yuva420p'`」当告警条件 → 对**所有**真 alpha WebM 都会误报。改为只校验「是否 4:2:0 家族」，alpha 真值一律以抽帧为准（并把该陷阱写进契约注释）。
2. **短源被冻帧填充**：原实现 `-t 10.042` 对 1 秒源会拉出 10 秒冻帧。改为按源实测时长截断 + 如实告警。
3. **人工抠像路径的单测不稳定**：512×512 源 → 包围盒 200×200 → `scale=1.62` → 放大到 **829×829** 再编码 240 帧，单测偶发超时/产物缺失。修法（按源时长截断）落地后连续 4 次复跑全绿。

---

## §8 诚实边界（本切片**没有**证明什么）

1. **未用真实外部平台产物跑通**：E2E 用的是 ffmpeg 合成的「绿幕 + 红方块」。豆包 / Google Flow / 即梦 / PixVerse 的真实产物（编码、分辨率、时长、是否带 alpha、是否有平台水印）**一律未实测**——外部账号只有 Owner 有。**这正是 Manual Provider 的价值**：用户自带产物，平台差异由用户规避。
2. **闭环其余环节未接线**（本切片只做**处理段**）：工坊 UI 面板（`CharacterStudioV2` 无视频导入面板）、提示词/参考图导出 CLI、**免费额度台账**、**平台授权台账**（ToS / 商用权 / AI 标识）、**资产注册与版本回滚**（`AssetRegistryEntrySchema` 仍只有契约无实现）、IPC 注册（`v2-kernel-host.ts` 由并发会话在飞，本切片**刻意不碰**）。
3. **API / Local 两种生成模式仍阻塞**：`online-video-api` / `local-video-local` 两个 Provider 类型只有契约占位，**没有任何适配器**；Owner 未指定已授权 API 与预算上限前不得批量消耗付费额度。
4. **色键抠像只对纯色背景有效**，本仓**默认不用**；每用一次都在报告里告警「蓝/白道具可能被误抠」。dsh-pet 生产上全部走人工 PR 路线。
5. **Chromium 抽帧是「抽帧」不是「逐帧」**：只测首帧与末帧（及轮廓定位的三个采样点），**未做全片逐帧扫描**；中途某帧异常不会被发现。
6. **产出物首尾一致性判据是 sha256 相等**（严格相等），抗压缩噪声能力弱于感知哈希；对「循环段首尾应完全一致」的场景够用，对「近似循环」会判不通过。
7. **Chromium 抽帧窗口的取舍**：测量页 `webSecurity:false`（跨目录兜底）+ HTML 写在被测视频同目录（同源主路径）；窗口隐藏、不访问网络，但**确实放宽了该窗口的同源策略**——只用于本地文件测量。
8. **🔴 仍阻塞**：① **小星 114 项动作清单 V2.0 仍待 Owner 逐项确认**（现为 `DRAFT_AWAITING_OWNER_RATIFICATION`，19 项改名/角色专属替换未冻结）；② **视频生成 Provider 未指定**；③ **权利人授权未取得**，商用三开关一律 `false`；④ **Gemini 名称商标与授权审查未做**。

---

## §9 后续切片（Owner 选定）

1. **工坊 UI 接线**：`CharacterStudioV2` 增视频导入面板（选动作 → 填平台/模型/参数/权利 → 选源文件 → 一键处理 → 看实测报告 → 批准入候选）。
2. **提示词 / 参考图导出 CLI**：把 114 项清单里的分镜提示词 + 已批准参考图导出成「可直接贴进外部平台」的产物包（这是 Manual Provider 的**上游**，缺它用户只能手工拼提示词）。
3. **免费额度台账**：每日已用额度 / 实际生成数量 / 合格率 / 待生成动作（**额度由用户按账号实际页面手填，不硬编码**）。
4. **平台授权台账**：各平台适用 ToS / 生成内容授权 / AI 标识要求（与 `AssetProvenance.rights` 联动；未经权利审核的素材不得进商业发行包）。
5. **资产注册与版本回滚**：实现 `AssetRegistryEntrySchema`（`activeVersionId` / `previousActiveVersionId` / `versions`），让「注册动作 Manifest → 实际桌宠播放 → 回滚」闭环成立。
6. **本地生成实验**：Mac mini M4 32GB 上评估 mlx-video / Wan 2.2 TI2V 5B 量化版 / LTX-Video（先做真实内存、速度、质量与兼容性验证）；Windows RX6600XT 作为可选媒体处理节点。
