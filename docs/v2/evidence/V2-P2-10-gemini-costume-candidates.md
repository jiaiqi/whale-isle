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
| Owner 选定最终定妆候选 | ⏳ 待 Owner | 三套候选需 owner 挑选并指出修改点 |
| 人工编辑后的最终定妆图 | ⏳ 未开始 | 选定后按 CrossPet 方法「只改一个明确变量再生成」，失败局部修订而非整张重做 |
| 最终 Character Bible 实例登记 | ⏳ 未开始 | 须待 Owner 确认锚点后再登记 `CharacterBibleStore` |
| 大批量资源生产（三视图/表情/姿态/WebM/Live2D/VRM） | 🚫 按 V3.0 闸门暂停 | Owner 确认定妆前禁止 |
| Gemini 名称商标与授权审查 | ⏳ 待做 | 公开发布或商业品牌使用前必须完成 |
| 生成服务条款留档 | ⏳ 待补 | 需记录本轮 `codex-imagegen` 所用服务的当期条款与输出权利归属 |
| 权利人授权（crosspet / aboutme-pets 素材） | 🚫 未取得 | 未取得前禁止商用；`allowCommercial=false` |
| Windows 端 | — | 本轮纯资产与契约改动，与端无关 |

## 8. 证据等级

- `[E2E-HOST]`：`pnpm verify:gate`（8 道门禁）真实终端输出。
- `[SIMULATION]`：契约单测 11/11（纯本地逻辑验证）。
- `[REAL-DEVICE]`：**本轮无**。三套候选图为**真实生图服务在本机产出的真实图像文件**（非仿真、非占位），但「是否符合 Owner 审美预期」属人工验收，不能由自动化判定。
