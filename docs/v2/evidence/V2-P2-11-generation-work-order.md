# V2-P2-11Q · 生产计划升级为「完整生成作业单」

> 工单：V2-P2-11Q（V2-P2-11 子切片）· 分支 feat/whale-isle-v2
> 事实源：packages/pet-renderer/assets/gemini-astral/action-list-v2.json（114 项 SSOT）
> 上一刀：V2-P2-11P（批量生成预算闸门 + 生产计划）
> 产物：packages/shared-protocol/src/media.ts（契约扩展）、apps/desktop-host/src/main/media-budget-host.ts（编译器注入）、apps/desktop-host/src/renderer/director/pet-studio/platform-ledger-panel.tsx（作业单列表）

## 0. 为什么要补这一刀

11P 把「能不能批量生成」落成了**真闸门**（不过闸门就产不出生产计划），
但产出的生产计划里每条只有**动作元数据**：actionId / displayName / batch / durationMs / fps / estimatedCostUsd / mirrorAllowed。

**它是清单，不是作业单。** Owner 拿到它仍然得逐条回 11N 提示词面板点一遍、
复制主提示词、复制负面词、记下该用哪几张参考图，再回来拼成一份「这条到底该怎么生成」的指令。

114 项里光 B1 核心槽位就有 34 条 —— **点 114 次**。这正是 11N 之前 CLI 化的那个老问题，
只是换了个位置复发。

## 1. 采用

### 1.1 零重写：复用 11I 的编译纯函数

生产计划里的提示词**全部复用 11I 的既有纯函数**
（compileActionPrompt / compileNegativePrompt / buildActionSpec / selectReferences），
经由 **11N 的 XiaoxingPromptHost** 注入 —— 因此：

- 计划里的提示词与 11N 面板里看到的**是同一份输出**（沿用 11N 的纪律：不另写一套近似实现）；
- 参考图**只含已批准的**（11I 的 buildReferenceRegistry 已把被否决候选排除，11Q 不放宽）；
- 参考图给的是本机 **file:// URL**（素材路径越界与非仓内前缀一律拒绝，沿用 11N）。

### 1.2 契约扩展：作业单条目不允许缺提示词

MediaBatchPlanItemSchema 增加四个必填字段：

| 字段 | 说明 |
| --- | --- |
| prompt | 主提示词全文 |
| negativePrompt | 独立负面提示词全文 |
| references | 适用参考图（id / usage / sha256 / fileUrl），只含已批准的 |
| spec | 生成规格（画幅 / fps / 时长 / 归一化 / 编码等） |

于是「一条没有提示词的生产计划」在**契约层就进不来**。

### 1.3 编译失败即整批不产计划

任一条动作编译不出提示词就抛错、**不产半成品作业单**——
缺提示词的计划会被误当成可直接执行的作业单，那比直接失败更危险。

### 1.4 依赖注入保住纯函数

planBatch 接受 GenerationJobCompiler 注入：
单测注入假编译器（不依赖真素材），生产用真编译器，planBatch 本身仍是纯函数。

### 1.5 UI

闸门通过后展开「作业单」列表：
每条一行摘要（序号 / 显示名 / 批次 / 时长 / fps / 预估成本 / 参考图张数），
折叠详情里给**主提示词全文 + 负面词全文**各一个复制按钮，顶部一个「复制整份作业单 JSON」。

## 2. 不采用

- **自己写一套提示词模板**——两套事实源，11N 已经踩过；
- **把提示词塞进 JSON 就完事**——Owner 要的是能直接贴的文本，不是 JSON 里的转义串；
- **编译失败就跳过那一条**——会产出一份缺条的作业单，比失败更危险。

## 3. 验证（用例数与终端输出一致）

| 项 | 等级 | 证据 |
| --- | --- | --- |
| 契约单测 | `[SIMULATION]` | packages/shared-protocol/src/media.spec.ts **13/13**（11M 的 7 例 + 11P 的 5 例 + 11Q 新增 1 例：**作业单条目缺 prompt / negativePrompt / spec 即非法**） |
| 闸门与作业单单测 | `[SIMULATION]` | apps/desktop-host/src/main/media-budget-host.spec.ts **24/24**（11P 的 22 例 + 11Q 新增 2 例：**每条都带编译好的提示词 / 负面词 / 参考图 / 规格**、**编译失败 → 抛「提示词编译失败」整批不产计划**） |
| 真实 app E2E | `[E2E-HOST]` | apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts **6/6 全绿**（11Q 在 11P 用例上追加断言，见下） |
| 类型与边界 | `[SIMULATION]` | pnpm typecheck 零错误；pnpm lint:deps 零违规；pnpm --filter @workbench/desktop-host build 四入口打包通过 |
| 全量门禁 | — | pnpm verify:gate **8 过 / 0 跳过 / 0 待接线** |

### E2E 追加断言

在 11P 的「补齐台账 + 预算 → 闸门通过」之后继续：

1. 作业单列表出现，**恰 5 条**（B0 批次 5 件）；
2. 每条一个「复制这条主提示词」按钮（共 5 个）；
3. 主提示词全文含 **【外观锁定 · 不得漂移】**；
4. 负面词全文含 **紫瞳与金瞳左右互换**；
5. 以上均用 **textContent 读真实 DOM**（details 折叠时 innerText 取不到，是 11N 踩过的坑）。

## 4. 本轮踩到的真问题

1. **zod 版本签名**：`z.record(z.unknown())` 单参数在本仓 zod 版本上报 TS2554（需 2-3 参数），
   改为 `z.record(z.string(), z.unknown())`。
2. **契约改了形状 → 生成物必须重生成**：MediaBatchPlanItem 变了，
   `packages/shared-protocol/schema/*.schema.json` 与 `services/audio-ai-worker/protocol_models.py`
   都必须跟 `pnpm gen:contracts` 重生成，否则 JSON Schema / Pydantic / TS 三方不同步。

## 5. 诚实边界

- **生产计划仍是本仓产出的作业单，不是任何平台的请求体**——
  不含豆包 / Flow / 即梦 / PixVerse 的私有字段与鉴权参数（那些要等 Provider 指定）；
- **参考图给的是本机 file:// URL**，Owner 仍需手动上传到平台；
- **闸门仍只管本仓这一条提交路径**（Owner 自己开浏览器去平台批量生成，本仓管不了）；
- **零 Provider 适配器**（online-video-api / local-video-local 仍是零实现）；
- **提示词「编译得对」已验证，但「在真实外部平台的出图效果」仍未实测**（账号仅 Owner 有）；
- 清单**未冻结**时，作业单里的提示词仍带未冻结状态提示；
- **页面人眼观感未验收**；
- **19 项动作清单仍待 Owner 逐项确认**（11O 审阅稿已备好，拍板只能 Owner 做）。
