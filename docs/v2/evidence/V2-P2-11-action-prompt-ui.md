# V2-P2-11N · 工坊「按动作出提示词」——手动生产闭环的最后一公里彻底搬进软件

- **工单**：`V2-P2-11N`（`V2-P2-11` 子切片，接在 11H 处理段 / 11I 导出 CLI / 11J 注册回滚 / 11K 注册页签 / 11L 处理段并入 UI / 11M 平台台账之后）
- **状态**：`IMPLEMENTED_UNVERIFIED`（代码 + 单测 + **`[E2E-HOST]` 真实 app E2E** 已完成；**真实平台出图效果未验**）
- **分支**：`feat/whale-isle-v2`
- **本轮改动文件（6 个业务源码 + 2 个测试）**：
  | 文件 | 性质 | 说明 |
  | --- | --- | --- |
  | `apps/desktop-host/src/main/xiaoxing-prompt-host.ts` | 新增 | 提示词宿主：按动作编译提示词包 |
  | `apps/desktop-host/src/main/xiaoxing-prompt-host.spec.ts` | 新增 | 单测 6 例 |
  | `apps/desktop-host/src/renderer/director/pet-studio/action-prompt-panel.tsx` | 新增 | 提示词面板 UI |
  | `apps/desktop-host/src/main/index.ts` | 修改（+8 行） | 注册宿主 |
  | `apps/desktop-host/src/preload/index.ts` | 修改（+2 行） | 桥方法 `petActionPrompt` |
  | `apps/desktop-host/src/renderer/director/bridge.ts` | 修改（+5 行） | 桥类型 |
  | `apps/desktop-host/src/renderer/director/pet-studio/media-candidate-panel.tsx` | 修改（+6 行） | 选中动作即挂提示词面板 |
  | `apps/desktop-host/e2e/pet-action-studio.e2e.spec.ts` | 修改（4 → 5 例） | 新增提示词 E2E |

---

## 1. 背景：提示词还留在终端里

11I 把「导出段」做成了 CLI：一条命令导出 114 条提示词 + 6 张参考图 + 导入模板。
但**用户每次开工的第一件事**仍然是开终端跑脚本、翻目录、复制粘贴——
而手动生产路线的其余环节（选文件、填平台、审核、注册）11K/11L/11M 都已经在软件里了。

**链条在中间断了一截**：

```
（终端）导出提示词 → （外部平台）生成 → （软件）选动作/填平台/处理/审核/注册 → 桌宠播
   ↑ 这一段还在软件外
```

本切片把这一段搬进软件，链条即闭合：

```
（软件）选动作 → 提示词 + 负面词 + 规格 + 参考图 → 一键复制 → （外部平台）生成
        → （软件）选文件 + 填平台 → 处理段实测 → 人工审核 → 注册 → 桌宠播
```

## 2. 决策声明

### 2.1 采用什么

| 决策 | 理由 |
| --- | --- |
| **不重写提示词，复用 11I 的既有纯函数** | `buildPromptContext` / `compileActionPrompt` / `compileNegativePrompt` / `buildActionSpec` / `selectReferences` **全部直接调用**——软件里看到的与 CLI 导出的**是同一份输出**，不另写一套近似实现（这是 11J「用生产代码做真机证据」的同款纪律）。 |
| **新开独立宿主模块**（不塞进 `pet-action-host.ts`） | 仓内既有范式：`pet-packs.ts` / `custom-character-host.ts` / `voice-workshop.ts` 都是独立宿主 + `register*Ipc`；职责不同就不混。 |
| **清单状态如实上屏** | 清单仍是 `DRAFT_AWAITING_OWNER_RATINATION` → 徽标写「未冻结（待 Owner 逐项确认）」，不假装已是基线。 |
| **参考图只收已批准的** | 直接用 11I 的 `buildReferenceRegistry`（已排除被否决的 `baseline-neutral-front-v1-textonly`），宿主**不再放宽**；随包素材不存在时**如实少给**而不是塞占位。 |
| **参考图给的是本机 `file://` URL** | 中控台是 `loadFile` 的 file:// 页（`main/index.ts`），file:// 图片可直接显示；沿用 11J「绝对 file:// URL」的同一处置。 |
| **提示词/负面词各一个「复制」按钮** | `navigator.clipboard.writeText` 是仓内渲染层既有范式（`creator-center` / `obs-panel` / `work-follow-panel` 同款）。 |
| **规格只渲染实测得出的关键行** | 母版尺寸、安全线、归一化身高/脚底线、编码——**全部来自清单的 `globalBaseline`**，不写死。 |
| **诚实提示常驻面板底部** | 参考图只锁身份不锁动作；禁止第三方角色图作输入；**提示词在真实平台的出图效果未实测**。 |

### 2.2 不采用什么

| 不采用 | 理由 |
| --- | --- |
| 在软件里做「一键生成」 | 视频生成 Provider **未指定**，账号只有 Owner 有；放生成入口等于诱导消耗付费额度。 |
| 为提示词另写一套模板 | 11I 已有 SSOT（身份锁取 shared-protocol 常量、动作语义取 114 项清单）；另写就是两套事实源。 |
| 把参考图直接以 base64 内嵌 | 体积暴涨且不可缓存；沿用 11I 的「相对路径 + file:// URL」处置。 |
| 面板上给「额度已够/不够」的判断 | 额度是**人工观察快照**（11M），本仓不查、不推算。 |
| 把「清单未冻结」藏起来只给提示词 | 未冻结就说未冻结——这是 11F 起就定下的口径。 |

## 3. 实现要点

### 3.1 一条 IPC

| 通道 | 入参 | 出参 |
| --- | --- | --- |
| `pet:action-prompt` | `{ actionId }` | `{ ok, view?, error? }`；`view` = 主提示词 / 负面词 / 生成规格 / 适用参考图（file:// URL）/ 清单状态 |

宿主侧：读 114 项清单（随包 `pet-stage/assets/gemini-astral/action-list-v2.json`）+ 资产溯源（同目录 `asset-provenance.json`）→
`buildReferenceRegistry` → `buildPromptContext` → 按动作 `compileActionPrompt` / `compileNegativePrompt` / `buildActionSpec`。

**素材路径映射**：溯源里是仓内相对路径（`packages/pet-renderer/assets/...`），构建时整棵树拷到 `dist/renderer/pet-stage/assets` →
按前缀替换 + `existsSync` 校验；**非仓内前缀与含 `..` 的路径一律拒绝**。

### 3.2 面板

- 动作名 + 动作 id + 批次 + kind + **清单状态徽标**；
- 「复制主提示词」/「复制负面词」两个按钮；
- 一行规格摘要：成片尺寸/帧率/时长 · 母版与安全线 · 归一化身高/对齐/脚底线 · 编码容器/编码器/alpha 模式；
- 主提示词全文（默认展开）、负面词全文（默认折叠）；
- 适用参考图缩略图 + 用途说明（rev3 锚点只锁身份；侧视基准图注明「必须实拍，禁止由正面镜像得出」）。

## 4. 验证

| 项 | 结果 |
| --- | --- |
| 单测 `xiaoxing-prompt-host.spec.ts` | **6 / 6 通过**（清单缺失如实报错 / 清单损坏如实报错 / 提示词四段齐全 + 负面词含「紫瞳与金瞳左右互换」+ 规格含 footlineRatio / 参考图只含已批准且 file:// 可显示 / 未知动作如实报错 / 素材路径越界与非仓内前缀一律拒绝） |
| 相关既有单测 | **29 / 29 通过**（11J 11 + 11K 4 + 11L 9 + 11M 16；连同宿主自身 6 例共 35 例全绿） |
| `[E2E-HOST]` `pet-action-studio.e2e.spec.ts` | **5 / 5 通过**（新增提示词一例） |
| `pnpm typecheck` / `pnpm lint:deps` | 零错误 / 零违规 |
| `pnpm --filter @workbench/desktop-host build` | 通过（四入口） |
| `pnpm verify:gate` | **8 过 / 0 跳过 / 0 待接线**（首次因并发会话在改的 `same-blocker.spec.ts` 语法错失败，重跑即全绿） |

### 4.1 真机 E2E 断言（真实 app，不是模拟）

1. **选中动作 → 提示词面板出现**（`[data-action-prompt-item="螃蟹走路"]`）；
2. **主提示词四段齐全**：`【外观锁定 · 不得漂移】`/`【本镜头】`/`【镜头与规格】`/`【输入纪律】`；
3. **负面词含「紫瞳与金瞳左右互换」**（异色瞳禁互换进负面词）；
4. **清单状态如实上屏**：徽标含「未冻结」；
5. **参考图只收已批准的**且给的是 `file://` URL（可显示的本机路径）。

### 4.2 本轮踩到的问题

1. **JSX 属性不能带尾逗号**——按对象字面量的习惯写了 `className="...",`，TS 直接报 TS1003；**JSX 属性是空格分隔的**；
2. **JSX 属性串里混进裸单引号**——`text-[10.5px]'` 把属性串提前闭合；
3. **折叠的 `<details>` 里 `innerText` 取不到内容**（未被渲染 → 返回空串）→ 负面词断言改用 `textContent`（仍读真实 DOM，不读内部状态）。

## 5. 诚实边界

1. **提示词在真实外部平台的出图效果未实测**（豆包 / Flow / 即梦 / PixVerse 账号仅 Owner 有）——本轮只保证「编译得对」；
2. **参考图「只锁身份不锁动作」的平台支持度未实测**；
3. **清单仍 `DRAFT_AWAITING_OWNER_RATIFICATION`**——19 项待 Owner 逐项确认；
4. **面板的视觉与交互未做人类验收**；
5. **复制到剪贴板未做真机验证**（E2E 只断言按钮在位与正文可读；剪贴板内容需人眼确认）。

## 6. ★ 需求链第 14 项剩余部分：本地生成可行性探测（只读，如实留档）

需求链第 14 项「免费额度台账 / 平台授权台账 / 本地生成实验」中，前两项已由 11M 落地，
第三项「本地生成实验」本轮**只做只读探测**，结论如实如下：

| 探测项 | 实测结果 |
| --- | --- |
| 硬件 | **Apple M4 / 32 GB RAM** ✅ |
| 磁盘 | 可用 **1.3 TiB** ✅ |
| Python / 包管理 | Python **3.13.14** + uv **0.11.17** ✅ |
| MLX | **未安装**（`import mlx` 失败） |
| torch / diffusers / transformers | **均未安装** |
| ComfyUI / stable-diffusion-webui | **本机不存在** |
| HuggingFace 缓存（11 GB） | 只有 **TTS/LLM** 模型（CosyVoice3 / Qwen3.8-27B / laya / Bocchi），**没有任何视频生成模型** |

**结论**：本地生成路线**硬件可行**（M4 + 32 GB + uv + 大磁盘），但要跑通需要 Owner 承担三件事：
① **装 MLX / ComfyUI 到本机**（改用户环境）；② **下载 GB 级视频模型权重**（网络与磁盘成本）；
③ **10.042s × 24fps 的长视频在 32 GB 上跑不跑得动、画质如何——完全未知**。

本仓**不擅自安装、不擅自下载、不擅自烧带宽**——这是 Owner 的成本决策。
本仓侧已就位的是契约与闸门：`MediaProviderKind` 的 `local-video-local` 与 `MediaVideoProviderCapability` **只有契约占位、零适配器**，
等 Owner 拍板后再立适配器工单（届时须如实标注 `verifiedStatus`，不得把「装上了」当成「能出片」）。

## 7. 🔴 仍阻塞

1. **114 项动作清单待 Owner 逐项确认**（19 项改名/角色专属替换未冻结）；
2. **视频生成 Provider 未指定**（API 与 Local 模式零适配器；未指定前不得批量消耗付费额度）；
3. **权利人授权未取得** → 商用 / 直播 / 再分发三开关一律 `false`；
4. **Gemini 名称商标与授权审查未做**；
5. **本地生成路线待 Owner 拍板**（装环境 + 下权重 + 接受未知时长/画质风险）。

## 8. 下一切片建议

- **本地生成适配器**（等 Owner 拍板后：MLX 路线优先，其次 ComfyUI）；
- **提示词面板进注册面板**（11K 的注册流也可就地取提示词）；
- **批量生成编排**（台账查额度 → 生成 → 处理段 → 审核 → 注册，**台账需先迁到主进程 SQLite**）。

---

*生成于 2026-11-29 · 实测记录见本文件 §4、§6*