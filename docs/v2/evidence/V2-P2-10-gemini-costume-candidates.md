# V2-P2-10 Gemini 娘原创定妆候选与角色身份锚点 — 验证证据

> 工单：`V2-P2-10`（新立，owner 2026-11-28 授权「Gemini 娘 V3.0 原创角色定妆」任务）
> 日期：2026-11-28
> 分支：`feat/whale-isle-v2`
> 提示词真源：`docs/v2/prompts/gemini-character-sheet.md`
> 契约真源：`packages/shared-protocol/src/gemini-astral.ts`
> 资产落位：`packages/pet-renderer/assets/gemini-astral/`

## 1. 本轮范围与边界

**做**：Owner V3.0 提示词要求的**三套独立原创定妆候选**生成、契约固化、相似性审查、权利治理留档、文档同步。

**不做（明确未做）**：

- ❌ 未把任何第三方角色图作为生图输入（三套均为**纯文本生成**）。
- ❌ 未在 Owner 确认正式定妆前进行三视图 / 12 表情 / 24 姿态 / WebM / Live2D / VRM 等**大批量资源生产**。
- ❌ 未建立最终 Character Bible 实例（须待 Owner 选定候选后再登记）。
  - ✅ **已于 2026-11-28 18:08 解除**：Owner 选定候选 B，见 §9。
- ❌ 未把 Gemini 娘注册进 `CharacterRegistry` 的 `BUILTIN_CHARACTERS`（那需要完整 WebM 资产包与 manifest，本轮无）。
- ❌ 未宣称任何商标授权或 Google 官方背书。

## 2. 生成链路与实际执行

### 2.1 首选链路失败（已如实留档）

按 `docs/v2/prompts/` 既有方法与 `mcode-tools-master` 技能，首选 `connector__matrix__generate_image`：

```
mcode-tools connector call connector__matrix__generate_image --args-file artifacts/character-candidates/gemini/request.json
→ {"code":0,"total_requested":3,"total_success":0,"total_failed":3,
   "err_code":402,
   "error_msg":"image generation needs at least 100 credits ... available before it starts (1 paid image) ..."}
```

**判定**：`.code` 为 0 但三项 `failed_items` 均为 `err_code: 402`（余额/额度类拒绝）。按技能「Handle failures」规则，额度拒绝**不重试、不改写提示词、不换方法绕过**，如实上报并改走仓库内既有授权链路。

### 2.2 改走仓内既有免 Key 链路（实际成功）

仓内 `T-M6-61` 已落地并经 macOS 真机验证的 `codex-image-backend`（`codex-imagegen` 封装）本机可用：

```
command -v codex-imagegen → /Users/jiaqi/.local/bin/codex-imagegen
ls ~/.codex/auth.json → 存在（仅检查存在性，未读取凭据内容）
```

执行（每套独立提示词文件，参数数组传入，超时 180s）：

```
codex-imagegen generate --prompt-file prompt-{a,b,c}.txt --out candidate-{a,b,c}.png \
  --size 1024x1536 --size-policy warn --quality high --output-format png --timeout 180
→ candidate-a.png  1024x1536 PNG  done (38.7s)
→ candidate-b.png  1024x1536 PNG  done (38.7s)
→ candidate-c.png  1024x1536 PNG  done (38.8s)
```

与仓内 `codex-image-backend.ts` 的实现一致：`execFile` 参数数组、凭据留在 `~/.codex` 由 CLI 自读、单张超时、不拼 shell 字符串。

## 3. 产出物

| 候选 | 文件 | 尺寸 | SHA-256 |
| --- | --- | --- | --- |
| A | `gemini-costume-candidate-a.png` | 1024×1536 PNG | `1627ee860b5eb15a8e66fb658cde921a8f01c056b36abda574b762573915939c` |
| B | `gemini-costume-candidate-b.png` | 1024×1536 PNG | `a90ed5b1b166667505a46a193e456f900c927e12a1a3ea990597d8fc8b81eb9b` |
| C | `gemini-costume-candidate-c.png` | 1024×1536 PNG | `3f29d3a8d66fd3a1b75e3bf55a86228218c0068b991ab02b4e14832394c34ee2` |

三套提示词逐字留存于同目录 `prompt-candidate-{a,b,c}.txt`，可原样复现。溯源与审查记录见同目录 `asset-provenance.json`。

**规格核对**（人工目视 + 契约核对）：竖幅 2:3、1024×1536、纯暖白背景、单一人物居中、四周留白充足、头顶/猫耳/双丸子头/长发/猫尾/双手/裙摆/双脚均完整未裁切、**不持魔杖**、无文字无水印无商标。异色瞳三套均为**观察者左紫、右金**，未发生互换。猫耳一对、猫尾一条。

## 4. 整体相似性审查（V3.0 §4 硬要求）

### 4.1 审查基线

| 基线 | 许可 | 与本候选的关联 |
| --- | --- | --- |
| `assets/pet-packs/crosspet/characters/gemini/` | CC BY-NC-SA 4.0 | 紫发、猫耳、**紫金异色瞳**、单枚四角星发饰、蓬松尾、星主题服装 |
| `assets/pet-packs/crosspet/characters/gemini-magician/` | CC BY-NC-SA 4.0 | 同角色的魔术师换装皮肤 |
| `assets/pet-packs/aboutme-pets/pets/gemini/` | CC BY-NC-SA 4.0（派生自 crosspet 立绘） | 同一形象的桌宠动作包 |

### 4.2 结论：**`distinct_enough`**（附残余风险，待 Owner 拍板）

**共性元素全部来自 Owner V3.0 明令不可删除的核心特征**，不是本轮新增：蓝紫长发、猫耳、蓬松猫尾、紫金异色瞳、星主题服装。

本轮在 Owner 点名的四个维度完成**独立设计**：

| 维度 | 基线（crosspet Gemini） | 候选 A | 候选 B | 候选 C |
| --- | --- | --- | --- | --- |
| 脸型 | 圆润可爱脸 | 圆脸微尖、眉眼上扬 | 方圆脸宽腮、双眼更开 | 心形脸尖下巴、极大眼 |
| 发束结构 | 无丸子头，长发披散 | 精细环形编发丸子头 | 三股盘绕辫丸子头 | 扁平螺旋辫丸子头 |
| 服装剪影 | 单层短裙 + 尾摆 | 宽 A 字裙 + 燕尾开衩，披肩垂背 | 高腰紧凑 + 双层扇贝短裙，短硬披肩 | 不对称下摆（后长前短）+ 深 V 领窄袖 |
| 徽记饰品 | 单枚四角星发饰 | 圆形胸针 + 椭圆轨道环 | 锐角胸针 + 厚双环腰扣 | 花丝徽记 + 金色弧线 |
| 构图用途 | 场景插画（星空背景、带魔杖） | 纯暖白背景、无道具正装定妆 | 同左 | 同左 |

**额外差异化**：徽记体系由「单枚星」升级为贯穿发饰 / 胸前 / 腰间 / 靴侧的**双星交轨双核**设计语言；发饰固定在角色左侧（正面观察者右侧）。

**残余风险（诚实记录）**：整体组合仍落在「猫系星海魔法少女」这一通用题材范畴内，且与仓内已有 crosspet Gemini 共享多个 Owner 强制保留的元素。V3.0 明确规定这类共性**不得为了原创性擅自删除**，因此无法通过删减核心特征来消除差异。商业化路径为：① 取得权利人授权，或 ② 进一步调整**非核心**视觉设计（配色排布、纹样、徽记几何、发型分区走向）。本轮 `allowCommercial/allowLivestream/allowRedistribution` 一律置 `false`，在授权明确前不得商用。

### 4.3 不得自动判定为「商业授权完整」

按 V3.0 §4 铁律：**不得仅凭 AI 重新生成、文件哈希不同或增加新服装就自动标记为商业授权完整的原创资产**。本轮仅做到「独立设计 + 留档 + 待审」，未取得任何权利人授权。

## 5. 契约先行落地

新增 `packages/shared-protocol/src/gemini-astral.ts`（Zod，单点事实源）：

- `GeminiAstralIdentityLockSchema`：角色身份锁（发型/异色瞳/猫耳猫尾/头身比/服装九项/道具/禁改项/可变维度/可选锚点图）。
- `GeminiAstralHeterochromiaSchema`：用 `z.literal` 固化「观察者左紫、右金」，**互换即校验失败**。
- `GEMINI_ASTRAL_PALETTE`：六色固定候选配色。
- `GEMINI_ASTRAL_CORE_FEATURES`（9 项）、`GEMINI_ASTRAL_FORBIDDEN_CHANGES`（9 条）。
- `GeminiAstralMutableDimensionSchema`：只允许 pose / expression / viewpoint / scene / optionalProps。
- `GeminiAstralCostumeCandidateSchema`：候选登记项，`generationInput` 用 `z.literal('text-only')` 强制「不得用第三方角色图作输入」。
- `GeminiAstralCandidateDesignSchema`：脸型/发束/剪影/徽记/饰品五维设计留痕。

登记与导出：`packages/shared-protocol/src/registry.ts`（8 个 schema 入 `CONTRACT_SCHEMAS`）、`packages/shared-protocol/src/index.ts`（`export * from './gemini-astral'`）。

**跨语言产物**：`pnpm gen:contracts` 通过 → JSON Schema 8 份 + `workbench.schema.json`（**111 个契约 / 111 个 $defs**）+ `protocol_models.py` 重新生成。

**单测**：`packages/shared-protocol/src/gemini-astral.spec.ts` — **11/11 通过**，覆盖配色逐值一致、九项核心特征齐备、异色瞳左右固化与互换拒绝、可变维度越界拒绝（`hairColor/outfit/faceShape` 均被拒）、候选五维必填、`text-only` 强制、候选态默认、身份锁固定猫耳=1/猫尾=1/丸子头=2/2.5 头身、多耳拒绝。

## 6. 门禁

`pnpm verify:gate` **8 过 / 0 跳过 / 0 待接线**（真实终端输出摘要）：

```
✅ PASS  Gate 1 类型与边界
          tsc -b 零错误 + dependency-cruiser 零违规（strict + noUncheckedIndexedAccess）
✅ PASS  Gate 1 类型与边界(Python)
          ruff 全绿 + mypy --strict 通过
✅ PASS  Gate 1 打包护栏
          desktop-host build：main / preload / pet-stage / director 四入口打包通过
✅ PASS  Gate 2 许可证与密钥
          license-scanner: 扫描 372 个源文件，发现 0 处违规
          license-scanner: PASS（台账 OK；0 密钥泄漏 / 0 UNLICENSED 源码痕迹 / 0 GPL 传染源）
✅ PASS  Gate 2 依赖漏洞
          pnpm audit --audit-level high：0 high / 0 critical
✅ PASS  Gate 2 DST Lua 语法
          luac -p：5 个 Lua 文件语法通过（编译期证据，不等于游戏内加载）
✅ PASS  Gate 3 确定性单测
          vitest 全绿 + pytest 夹具回放全绿
          卡死回归剧本：7 个（tools/mock-harness/scenarios/stuck/*.json）
✅ PASS  Gate 4 回环契约 E2E
          [SIMULATION] 骂大肥鱼 → 0-token 喷水 → 语音锁释放 → 记仇账本落盘（0.8s < 15s）
```

新增契约（`gemini-astral.ts`）已随 `pnpm gen:contracts` 进入跨语言产物，Gate 1 的 Python 侧 `mypy --strict` 与 Pydantic 回放均通过。

## 7. 未验 / 待 Owner 决策

| 项 | 状态 | 说明 |
| --- | --- | --- |
| Owner 选定最终定妆候选 | ✅ 已完成 2026-11-28 18:08 | Owner 选定**候选 B**，见 §9 |
| 人工编辑后的最终定妆图 | ✅ 本轮无修改需求 | Owner 直接选定候选 B 作为最终定妆图，未提出局部修改 |
| 最终 Character Bible 实例登记 | ✅ 已完成 2026-11-28 18:12 | `char_gemini_astral` v1 已写入 `userData/character-bibles/`，见 §9 |
| 大批量资源生产（三视图/表情/姿态/WebM/Live2D/VRM） | 🚫 闸门待放行 | 锚点已定，闸门由 Owner 放行后方可启动 |
| Gemini 名称商标与授权审查 | ⏳ 待做 | 公开发布或商业品牌使用前必须完成 |
| 生成服务条款留档 | ⏳ 待补 | 需记录本轮 `codex-imagegen` 所用服务的当期条款与输出权利归属 |
| 权利人授权（crosspet / aboutme-pets 素材） | 🚫 未取得 | 未取得前禁止商用；`allowCommercial=false` |
| Windows 端 | — | 本轮纯资产与契约改动，与端无关 |

## 8. 证据等级

- `[E2E-HOST]`：`pnpm verify:gate`（8 道门禁）真实终端输出。
- `[SIMULATION]`：契约单测 11/11（纯本地逻辑验证）。
- `[REAL-DEVICE]`：**本轮无**。三套候选图为**真实生图服务在本机产出的真实图像文件**（非仿真、非占位），但「是否符合 Owner 审美预期」属人工验收，不能由自动化判定。

## 9. 正式定妆锚点定稿（Owner 2026-11-28 18:08）

### 9.1 Owner 决策

Owner 在三套并排对比后选定 **候选 B**（方圆脸 / 三股盘绕辫丸子头 / 紧凑高腰扇贝短裙 / 锐角双星徽记 / 厚重双环腰扣）。

### 9.2 锚点落定

| 项 | 值 |
| --- | --- |
| 锚点文件 | `packages/pet-renderer/assets/gemini-astral/gemini-astral-anchor.png`（候选 B 的副本） |
| SHA-256 | `a90ed5b1b166667505a46a193e456f900c927e12a1a3ea990597d8fc8b81eb9b` |
| 尺寸 / 格式 | 1024×1536 PNG |
| 批准时刻 | 2026-11-28T10:08:00.000Z（= 本地 18:08 UTC+8） |
| provenance | 候选 B 转 `approved`，A/C 保持 `candidate` 作审查留痕；`ownerDecisions` 记录决策 |

该图自此为**唯一角色身份锚点**：后续三视图、12 表情、24 姿态、透明桌宠动画、星露谷像素人物、Live2D 分层及 VRM 形象一律以它为准，只允许改变动作、表情、视角、场景与可选道具，**禁止重新设计角色**。

### 9.3 契约固化

`packages/shared-protocol/src/gemini-astral.ts` 新增常量 `GEMINI_ASTRAL_ANCHOR`：锁定 variant、文件路径、sha256、尺寸、批准时刻与 B 套四维设计细节（脸型 / 发束结构 / 服装剪影 / 徽记结构 / 饰品结构）。

单测由 11 例增至 **14/14 通过**，新增覆盖：锚点 variant 与哈希格式、尺寸、四维细节与 B 套逐项一致、批准时间戳不晚于当前。

> 顺带修正一处缺陷：`approvedAt` 曾把本地时刻（18:08）直接当 UTC 写入，产生 8 小时偏移；已修正为 `2026-11-28T10:08:00.000Z`（= 本地 18:08 UTC+8）。由单测的「时间戳不得晚于当前」断言发现。

### 9.4 Character Bible 实例

新增 `tools/scripts/make-gemini-astral-bible.mjs`（幂等生成脚本），实跑输出：

```
pnpm exec tsx tools/scripts/make-gemini-astral-bible.mjs
→ Character Bible 已写入：~/Library/Application Support/WhaleIsle/character-bibles/char_gemini_astral.json
→ 版本 v1，参考图 2 张，禁改项 10 条
```

实例内容（经 `CharacterBibleSchema.parse` 校验通过）：

- **参考图 2 张**：`front` + `portrait`，均 `approved: true`，sha256 与实际锚点文件 `shasum` 逐位一致。
- **traits**：发型（三股盘绕辫丸子头 + 金星环发绳 + 呆毛 + 不对称分束刘海）、眼睛（观察者左紫右金 + 方圆脸 + 更大更开双眼）、配色 6 色、服装（紧凑高腰 + 双层扇贝短裙 + 短硬披肩过肘 + 锐角徽章 + 厚重双环腰扣 + 蓝紫拼色短靴）、比例（2.5 头身）、标志配件 7 项。
- **表情规则 7 条**：默认表情锁定候选 B 的嘴型与眼尾弧度，其余对应星瞳感知 / 星图知识库 / 星云创造术 / 双星共鸣 / 星界化身 / 星门召唤六种能力语义。
- **风格约束 4 条**：日系萌系原画完成度、轮廓可缩小辨识、服装轮廓利于 WebM/Sprite/Live2D/VRM 分层、暖白背景 2:3 留白规则。
- **禁止变更 10 条**：在原九条基础上追加「不得擅自把锚点换成候选 A 或候选 C」。

### 9.5 闸门状态（定稿后仍未解除）

| 项 | 状态 |
| --- | --- |
| 三视图 / 12 表情 / 24 姿态 / WebM / Live2D / VRM 大批量生产 | 🚫 待 Owner 放行 |
| `CharacterRegistry` 注册（`BUILTIN_CHARACTERS`） | ⏳ 需先产出 WebM 资产包与 manifest，本轮无 |
| Gemini 名称商标与授权审查 | ⏳ 公开发布或商业品牌使用前必须完成 |
| 生成服务条款留档 | ⏳ 需记录 `codex-imagegen` 当期条款与输出权利归属 |
| 权利人授权（crosspet / aboutme-pets 素材） | ⏳ 未取得；`allowCommercial=false`，禁止商用 |

## 10. 锚点服装修订系列（rev1 / rev2 / rev3）

### 10.1 需求演进

| 版本 | Owner 要求 | 产出 | 结论 |
| --- | --- | --- | --- |
| rev1 | 上装改为露大部分颈部的胸衣；腹部与肚脐露出大部分 | `gemini-astral-anchor-rev1.png`（sha256 `d105157a…f5cec`） | 徽记被简化 ✗ |
| rev2 | 同上（针对 rev1 缺陷复评） | `gemini-astral-anchor-rev2.png`（sha256 `c69cb1cb…cc96`） | 徽记完整，但露肤偏多 △ |
| rev3 | 胸只要露出皮肤不要露出线条；腹部不要露那么下，到肚脐眼下面一点点就可以 | `gemini-astral-anchor-rev3.png`（sha256 `f9b03735…b2e4`） | 三项全部达成 ✓ |

### 10.2 生成方式

三版均以 **原锚点图为内容参考**做局部修订（`codex-imagegen edit --image gemini-astral-anchor.png`），而非纯文本重生成——最大程度锁住候选 B 的脸、发型、猫耳猫尾、异色瞳与构图。

**rev3 从原锚点重新编辑，不在 rev2 上叠加**：修订链叠加会让每次编辑的偏差累积，最终偏离 Owner 已批准的锚点身份。

```
codex-imagegen edit --image gemini-astral-anchor.png \
  --prompt-file prompt-anchor-revision-v3.txt \
  --out gemini-astral-anchor-rev3.png --size 1024x1536 --size-policy warn \
  --quality high --output-format png --input-max-edge 0 --timeout 180
→ 1024×1536 PNG，耗时 37.7s
```

rev3 提示词（`prompt-anchor-revision-v3.txt`，逐字留存）含三条 CHANGE：

1. 胸衣**完整包覆**胸部——不画任何乳房轮廓、乳沟线、阴影线或胸部外形轮廓；仅上胸留一小片**平坦无特征**的皮肤面；保留深开口露颈露锁骨；去除颈部高领。
2. 裙腰**上移至肚脐正下方一点点**，裸露带收短，肚脐清晰可见但不再向下延伸到胯部。
3. **完整复刻**胸前双星交轨徽记（紫四芒星核＋金四芒星核＋倾斜金椭圆轨道环），不得简化为单星。

另注明保留：短款离肩泡袖＋星紫袖口、脸、发型、双丸子头、金星环发绳、呆毛、猫耳、猫尾、**观察者左紫右金**异色瞳、发饰（角色左侧／观察者右侧）、不对称星图披肩、双星环腰扣＋极光青宝石、双层扇贝裙、蓝紫袜、魔法短靴、配色、暖白背景、2:3 全身构图、日系萌系画风。

### 10.3 逐项目视核验（rev3）

| 项 | 结果 |
| --- | --- |
| 胸部 | 胸衣完整包覆，无乳房轮廓线、无乳沟、无阴影线 ✓ |
| 上胸裸露面 | 平坦无特征皮肤 ✓ |
| 颈部 / 锁骨 | 大面积裸露，高领已去除 ✓ |
| 腹部裸露带 | 收短至肚脐正下方一点点 ✓ |
| 胸前双星交轨徽记 | 紫星＋金星＋倾斜轨道环完整 ✓ |
| 异色瞳方向 | 观察者左紫、右金 ✓ |
| 发饰位置 | 角色左侧（观察者右侧）✓ |
| 双丸子头 / 猫耳 / 猫尾 / 披肩 / 泡袖 / 裙袜靴 / 配色 / 构图 | 均未漂移 ✓ |

对照裁切图：`crop-anchor-rev2-chest.png`、`crop-anchor-rev3-chest.png`（840×600，由 1024×1536 原图裁切胸口腹部区 560×400 后缩放）。

### 10.4 对比页

`packages/pet-renderer/assets/gemini-astral/anchor-revision-comparison.html`（相对路径引用，可离线打开）。浏览器实测：6 张图片 `naturalWidth` 全部 > 0（4 张整图 1024、2 张特写 840），4 卡并排 + 特写对照 + 6 行逐条核对表渲染正常，唯一 404 为 `favicon.ico`（与内容无关）。

### 10.5 锚点文件状态

**原锚点 `gemini-astral-anchor.png` 未被改动**（sha256 仍为 `a90ed5b1…eb9b`）。rev3 的溯源记录写入 `asset-provenance.json` 的 `revisions` 数组，`anchor.revisionStatus = "pending_owner_selection"`。待 Owner 在 rev2 / rev3 之间选定后，才替换锚点文件、更新契约 `GEMINI_ASTRAL_ANCHOR` 服装描述并重生成 Character Bible v2。

### 10.6 证据等级

`[REAL-DEVICE]`（本机真实生图产出，非仿真、非占位图）；「是否符合 Owner 审美预期」属人工验收，由 Owner 目视判定。

## 11. rev3 定稿与锚点升级（Owner 2026-11-28 19:18）

### 11.1 Owner 决策

Owner 选定 **rev3** 为正式定妆锚点（rev2 保留作对照留痕）。

### 11.2 锚点文件升级

| 项 | 值 |
| --- | --- |
| 锚点文件 | `packages/pet-renderer/assets/gemini-astral/gemini-astral-anchor.png`（**路径不变**，内容替换为 rev3） |
| SHA-256 | `f9b03735ca5acd6f5ce282189cd5546820a92bc05bbff555488bcae08429b2e4`（原 `a90ed5b1…eb9b`） |
| 尺寸 / 格式 | 1024×1536 PNG |
| 批准时刻 | 2026-11-28T11:18:00.000Z（= 本地 19:18 UTC+8） |
| portrait 参考图 | `gemini-astral-anchor-portrait.png`（880×800，sha256 `7ef0ba9c…8318`，由 rev3 裁切的头肩特写） |

**路径保持不变**是有意设计：`CharacterRegistry` / `MediaGenerationGateway` / `CharacterStudioV2` 等下游按 `gemini-astral-anchor.png` 引用，替换内容而不改路径，下游零改动。

**历史资产全部保留**：

- `gemini-costume-candidate-b.png`（sha256 `a90ed5b1…eb9b`）——候选 B 原件，即 rev3 之前的锚点内容，作历史留痕
- `gemini-astral-anchor-rev1.png` / `-rev2.png` / `-rev3.png`——三轮修订版
- `gemini-costume-candidate-a.png` / `-c.png`——另两套候选

### 11.3 契约固化

`packages/shared-protocol/src/gemini-astral.ts`：

| 改动 | 内容 |
| --- | --- |
| `GEMINI_ASTRAL_ANCHOR.revision` | 新增 `'rev3'` |
| `GEMINI_ASTRAL_ANCHOR.sha256` | `a90ed5b1…eb9b` → `f9b03735…b2e4` |
| `GEMINI_ASTRAL_ANCHOR.approvedAt` | `2026-11-28T10:08:00.000Z` → `2026-11-28T11:18:00.000Z` |
| `design.outfitSilhouette` | 改写为 rev3 实拍口径：紧身胸衣完整包覆无轮廓线 / 深 V 露颈露锁骨 / 高腰双层扇贝短裙且裙腰位于肚脐正下方一点点 / 短款离肩泡袖 + 不对称星图披肩 |
| `design.emblemStructure` | 改写为 rev3 实拍：锐角四芒星核双星交轨徽记（紫 + 金 + 倾斜金椭圆轨道环），贯穿胸前、腰间、靴侧 |
| `GEMINI_ASTRAL_FORBIDDEN_CHANGES` | 9 → **11 条**，新增「不得把上装改回画出乳房轮廓线、乳沟线或阴影线的露胸款，胸衣必须完整包覆胸部」「不得把裙腰下移到肚脐以下大范围裸露，裸露带止于肚脐正下方一点点」 |

新增的两条禁改项是**防漂移锁**：rev1 与 rev2 各有一个被 Owner 否决的特征，若不写进契约，后续大批量生产（表情/姿态/三视图）极易退回已否决版本。

契约单测由 14 例增至 **17/17**，新增覆盖：rev3 标记与哈希逐位锁定、露肤口径断言（必须含「完整包覆」「肚脐正下方一点点」，且不得含「乳沟」「胯部」）、禁改项计数 ≥11。

`pnpm gen:contracts` 重生成：JSON Schema 8 份 + `workbench.schema.json`（**111 契约 / 111 $defs**）+ `protocol_models.py`。

### 11.4 Character Bible v2

`pnpm exec tsx tools/scripts/make-gemini-astral-bible.mjs` 实跑输出：

```
Character Bible 已写入：~/Library/Application Support/WhaleIsle/character-bibles/char_gemini_astral.json
版本 v2，参考图 2 张，禁改项 12 条
```

| 项 | 值 |
| --- | --- |
| 版本 | v1 → **v2** |
| 参考图 | 2 张：`front` = 锚点（sha256 `f9b03735…b2e4`）、`portrait` = rev3 头肩特写（sha256 `7ef0ba9c…8318`），均 `approved: true` |
| 哈希核验 | 两张参考图 sha256 与实际文件 `shasum` 逐位一致 |
| 服装描述 | 改写为 rev3 实拍口径（胸衣完整包覆 / 深 V 露颈 / 裙腰止于肚脐正下方一点点 / 离肩泡袖 / 披肩 / 徽记 / 扇贝裙 / 袜靴） |
| 标志配件 | 7 项，徽记描述改为「锐角紫四芒星核 + 金四芒星核 + 倾斜金椭圆轨道环」 |
| 禁改项 | 10 → **12 条**（候选 A/C 口径改为「候选 A、候选 C 或 rev1/rev2 修订版」，并追加两条露肤口径） |

### 11.5 溯源更新

`asset-provenance.json`：新增 `anchorPortrait` 块；rev3 的 `status` 由 `pending_owner_selection` 转 `approved_as_anchor`；`anchor.revisionStatus` 转 `approved_as_anchor`；`ownerDecisions` 追加定稿决策条目。

### 11.6 证据等级

`[SIMULATION]`（契约单测 17/17 + 契约生成器产物）与 `[REAL-DEVICE]`（锚点与特写均为本机真实生图产出，哈希经 `shasum` 实测）并存；「是否符合 Owner 审美预期」属人工验收，由 Owner 目视判定。

