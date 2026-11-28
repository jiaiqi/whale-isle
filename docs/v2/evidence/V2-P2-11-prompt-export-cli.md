# V2-P2-11I — 提示词与参考图导出 CLI（Manual Provider 的上游）证据

> 工单：`V2-P2-11I`（`V2-P2-11` 的子切片，owner 选定「提示词与参考图导出 CLI」）
> 状态：`IMPLEMENTED_UNVERIFIED`（**编译与落盘**已真机跑通；**提示词在任何外部平台的实际效果未实测**）
> 分支：`feat/whale-isle-v2`
> 本切片**未移植任何 dsh-pet 源码**。

---

## §1 决策声明

- **本次采用什么**
  1. **身份锁单一事实源**：外观描述直接取 `@workbench/shared-protocol` 的 `GEMINI_ASTRAL_ANCHOR`（设计四维）、`GEMINI_ASTRAL_FORBIDDEN_CHANGES`（12 条禁改项）、`GEMINI_ASTRAL_PALETTE`（6 色）——导出器**不另写一份角色设定**，契约改了重新导出即可。
  2. **动作语义单一事实源**：114 条动作取自 `action-list-v2.json`（V2-P2-11F 的 SSOT），**不另编动作**。
  3. **参考图只取已批准的**：锚点（`revisionStatus: approved_as_anchor`）+ 阶段 A 基准图（`status: approved_baseline`），共 6 张；**被否决的候选一律排除**。
  4. **不造第二套资产/审核流程**：导出包里的导入模板**直接复用**既有 `MediaManualImportRequestSchema` 形状，填完即可喂给 V2-P2-11H 的手动导入管线。
  5. **导出不得抹掉进度**：重跑导出时**保留**上一轮 `index.json` 里人工标记的 `status`。
  6. **不写额度假设**：包里**不含任何免费额度数字**；额度、模型名、分辨率限制一律「以账号实际页面为准」。

- **本次不采用什么（为什么）**
  - **不为导出包新立共享协议契约面**：① 动作清单已有生成器的 8 条强校验 + 单测 8 例锁不变量（V2-P2-11F 既有决策）；② 导出包是**本地文件**，不跨进程/跨语言传递；③ 真正跨进程的那一面（导入请求）**已被既有 `MediaManualImportRequestSchema` 覆盖**，且模板**先过真实契约校验**。
  - **不调用任何平台、不产生费用、不消耗额度**：导出器只做本地编译与落盘。
  - **不自动推断「已产出」**：只保留人工写过的 `status`，**不因文件存在就宣称已产出**。
  - **不内置任何平台的专有提示词模板**：只编译角色 + 动作 + 规格，平台差异留给用户。

- **验证路径**：单测 27 例（纯函数 + **真实落盘**）+ **真机跑通两个 CLI**（导出 114 条 → 导回处理 → 打印实测报告）+ `pnpm verify:gate`。

- **回退方案**：纯新增（1 个模块 + 2 个 CLI + 1 个测试），回退即 `git revert`；不改动任何既有运行时行为。

---

## §2 交付物

| 文件 | 角色 |
| --- | --- |
| `apps/desktop-host/src/main/xiaoxing-prompt-export.ts` | **纯函数 + 一个落盘函数**：参考图登记、参考图选择、提示词/负面提示词编译、spec 编译、导入模板编译、导出包构建、落盘 |
| `tools/scripts/export-xiaoxing-prompts.ts` | **导出 CLI**（`pnpm export:xiaoxing`） |
| `tools/scripts/import-xiaoxing-video.ts` | **导回处理 CLI**（`pnpm import:xiaoxing`）——复用 V2-P2-11H 的处理段 |
| `apps/desktop-host/src/main/xiaoxing-prompt-export.spec.ts` | 单测 **27 例** |

`package.json` 新增两条脚本：`export:xiaoxing` / `import:xiaoxing`。

### 导出包结构（默认落在 `artifacts/xiaoxing-export/`，已被 .gitignore 忽略）

```
index.md / index.json            总索引（人读 / 机器读，含批次与勾选状态）
README.md                        使用说明（贴平台 → 生成 → 填模板 → 导回 → 审核）
refs/                            6 张已批准参考图 + refs.json（sha256 + 用途）
<批次>/<动作>/prompt.txt                     主提示词
<批次>/<动作>/negative.txt                   负面提示词
<批次>/<动作>/spec.json                      期望规格 + 验收基准 + 参考图清单
<批次>/<动作>/refs.json                      本动作适用的参考图
<批次>/<动作>/import-request.template.json   导入请求模板（填完即可导回）
```

### 提示词结构（8 段，主提示词整段贴进平台）

【角色】→【外观锁定 · 不得漂移】→【本镜头】→【镜头与规格】→【禁止（负面约束）】→【输入纪律】

「外观锁定」直接展开契约的 rev3 设计四维 + 6 条身份锁 + 12 条禁改项 + 6 色配色；
「本镜头」带动作显示名、类型（LOOP / ONE_SHOT / …）、触发事件、归位槽位、表情、视角、场景、道具、分镜；
「输入纪律」明写「只允许用随附参考图作身份锚、禁止任何第三方角色图作输入」。

---

## §3 参考图选择规则

| 参考图 | 适用条件 | 用途 |
| --- | --- | --- |
| `gemini-astral-anchor.png`（rev3） | **always** | 唯一身份锚点，只锁身份不锁动作 |
| `baseline-neutral-front.png` | **always** + 正面镜头 | 正面一致性对照 |
| `baseline-right-profile.png` | 视角含「侧」 | 侧视图**必须实拍**，禁止由正面镜像得出 |
| `baseline-back-view.png` | 视角含「背」 | 背面披肩与尾巴朝向 |
| `baseline-expression-sheet.png` | 表情 ≠ 中性微笑 | 对齐本镜头表情（左紫右金方向恒定） |
| `baseline-sleep-pose.png` | 动作含「睡」或触发事件 `sleep_*` | 睡姿（闭眼、猫尾环身） |

**被否决的 `baseline-neutral-front-v1-textonly.png` 不进包**（单测专门锁这一条）。

---

## §4 真机实测结果

### ④.1 导出 CLI（真实跑通）

```
$ pnpm export:xiaoxing -- --out /tmp/xx-export
✓ 导出完成：114 条动作 / 5 个批次
  文本文件：574 个
  参考图：6 张
  清单状态：DRAFT_AWAITING_OWNER_RATIFICATION（未冻结，重新导出即可刷新）
```

### ④.2 导回处理 CLI（真实 ffmpeg + **真实 Electron/Chromium**）

输入：导出模板填好后存成的 `待机呼吸休闲.import.json`（源为合成的绿幕+方块视频）。

```
$ pnpm import:xiaoxing -- 待机呼吸休闲.import.json --out out
✓ 处理完成
  产出物：out/待机呼吸休闲.webm
  sha256：1a0b638c4720ffa00d1184d1549d48d3fba729778143d461b253c4f1dd42174f
  源：h264 640x360 @24fps
  产出：vp9 640x360 @24fps / 1000ms
  抠像：chroma｜alpha 证据等级：chromium-frame
  alpha 实测：不透明 0.453 / 透明 0.542
  黑帧占比：0.0000｜首尾一致：是
  脚底偏差：0.2px（标称 0.97 脚底线）
  告警：
    · 色键抠像仅对纯色背景有效；蓝/白道具可能被误抠，建议改用人工抠像（manual-matte）
    · 源视频时长（1000ms）短于期望规格（10042ms），产出物按源时长截断
```

**闭环因此成立**：导出 → 外部平台生成 → 填模板 → 导回处理 → **像素级 alpha 实测报告** → 人工审核。
全程**未调用任何平台、未产生任何费用**。

---

## §5 本轮踩到并修掉的问题

1. **参考图只导出 1 张**：资产溯源里**锚点用 `revisionStatus` 字段、基准图用 `status` 字段**，第一版只认前者 → 只有锚点入选。改为**两者都认**，导出 6 张。
2. **索引表渲染崩溃**：索引项没有 `trigger` 字段却去读 `it.trigger.event` → 补 `triggerEvent`。
3. **tsx 在根包下按 CJS 输出** → **顶层 await 不被支持**（`Top-level await is currently not supported with the "cjs" output format`）→ 改成 promise 链收口。
4. **`as {…}` 换行被 esbuild 判为语法错**（ASI）→ 合并成局部常量再断言类型。
5. **pnpm 传参会把 `--` 分隔符带进脚本** → 两个 CLI 的解析器都跳过 `--`。

---

## §6 诚实边界（本切片**没有**证明什么）

1. **提示词在任何外部平台的实际效果未实测**——豆包 / Flow / 即梦 / PixVerse 的账号只有 Owner 有；本轮只用合成素材验证了**管线**，**没有验证任何提示词在真实平台上的出图效果**。
2. **参考图「只锁身份不锁动作」是设计意图，平台支持程度各异**——部分平台会强行贴合参考图姿态、部分平台不接受多图；**各平台差异未实测**，需要 Owner 逐平台试一轮并回填经验。
3. **清单仍是 `DRAFT_AWAITING_OWNER_RATIFICATION`**——19 项改名/角色专属替换待 Owner 逐项确认；确认后重新导出即可（导出器读同一份 SSOT，无需改代码）。
4. **导回 CLI 只出处理报告，不入候选库、不注册 Manifest**——候选登记与人工审核仍要走 `MediaGenerationGateway.submitManualImport` / 工坊 UI（本切片**刻意不做**）。
5. **导回 CLI 依赖本机 Electron**——没有 Electron 的机器跑不了（无 Electron 时会退化为 L1 抽帧，alpha 证据等级降为 `intermediate-frame`，报告如实标注）。
6. **色键抠像默认不用**：导出模板的 `keying.mode` 缺省 `none`；用 `chroma` 时报告必带误抠告警。
7. **导出包不入 Git**（默认落在 `artifacts/`，已被忽略），也不接 CI——它是人工工具，不是构建产物。
8. **🔴 仍阻塞**：① 114 项动作清单待 Owner 逐项确认；② **视频生成 Provider 未指定**（本切片不依赖它——这正是 Manual Provider 的意义）；③ 权利人授权未取得，权利三开关默认全 false；④ Gemini 名称商标与授权审查未做。

---

## §7 后续切片（Owner 选定）

1. **工坊 UI 接线**：`CharacterStudioV2` 增视频导入面板（选动作 → 填平台/模型/参数/权利 → 选源文件 → 一键处理 → 看实测报告 → 批准入候选）——这是把本轮两个 CLI 的能力**搬进软件**。
2. **资产注册与版本回滚**：实现 `AssetRegistryEntrySchema`（`activeVersionId` / `previousActiveVersionId` / `versions`），让「注册动作 Manifest → 实际桌宠播放 → 回滚」闭环成立。
3. **免费额度台账 / 平台授权台账**：把「每日已用额度 / 生成数量 / 合格率 / 待生成动作」与「平台 ToS / 商用权 / AI 标识」建起来（额度**由用户按账号实际页面手填**，不硬编码）。
4. **本地生成实验**：Mac mini M4 32GB 上评估 mlx-video / Wan 2.2 TI2V 5B 量化版 / LTX-Video（先做真实内存、速度、质量与兼容性验证）。
