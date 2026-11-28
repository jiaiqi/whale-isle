# Gemini 娘定妆与场景创作提示模板

> 工单：`V2-P2-10`（Gemini 娘原创定妆候选与角色身份锚点）
> 角色：Gemini 娘，characterId=`char_gemini_astral`，称号「双子星灵 / Astral Gemini」
> 契约真源：`packages/shared-protocol/src/gemini-astral.ts`
> 候选资产：`packages/pet-renderer/assets/gemini-astral/`
> 方法来源：仅借 CrossPet「单一参考锚点、先定妆再扩展、参考图权限明确、逐图核验」的方法结构（见 `docs/v2/reviews/crosspet-character-prompt-method.md`），**不搬运其角色图、设定或提示词原文**。

## 1. 来源与使用边界

- **世界���**：AI 模型拟人、数字星海、知识魔法、多模态感知、创造与探索。Gemini 娘是鲸屿自有原创角色，**不是** Google 官方吉祥物。
- **生成输入**：本轮三套候选全部为**纯文本生成（text-only）**，未使用任何第三方角色图作为输入。仓内 `assets/pet-packs/crosspet/characters/gemini/`（CC BY-NC-SA 4.0）仅用于**最终相似性审查**，不作为生成输入。
- **权利范围**：本角色设计为鲸屿自有原创资产；生成服务为本机 Codex CLI 图像后端（`codex-imagegen`），输出权利遵循所用服务的当期条款。**Gemini 名称作为 AI 模型拟人角色名保留，但公开发布或商业品牌使用前必须完成独立的商标与授权审查**，不得宣称 Google 官方授权、合作或背书。
- **历史参考分离**：ai-school-op 等社区形象的衍生资源与本轮独立设计候选分开管理，不合并许可范围，也不删除旧素材的来源信息。

## 2. 角色锁（每次生成都原样带入，不可删减）

**身份**：约 2.5 头身的 Q 版二次元少女，星空魔法猫娘，聪慧、俏皮、好奇、活泼。头部约占总高 40%，身体小巧，四肢自然。

**核心特征九项（Owner 指定，不可删除）**：蓝紫长发 · 双丸子头 · 一紫一金异色瞳 · 猫耳 · 蓬松猫尾 · AI 模型拟人世界观 · 2.5 头身 · 星空魔法少女服装 · 精致日系萌系风格。

**异色瞳固定左右（以正面观察者为基准）**：
- 观察者**左侧**眼睛 = 星辰紫（深紫至薰衣草紫虹膜层次）
- 观察者**右侧**眼睛 = 星辉金（琥珀至浅金虹膜层次）
- 两者虹膜内均有细小环形星轨与星辉高光。**绝对不可互换**，这是契约层强约束（`GeminiAstralHeterochromiaSchema` 用 `z.literal` 固化）。

**头发**：蓝紫色及腰或略长的柔软波浪长发。发根深空蓝紫 → 发中段星辰紫 → 发尾柔和浅星云紫，带少量银紫高光。左右各一个精致小巧丸子头，采用**独立环形编发结构**，配细金色星环发绳；丸子头与猫耳结构清晰分离。头顶一根轻盈弯曲呆毛。刘海自然不对称分束，露出完整双眼。发丝层次柔软精细有空气感。

**猫耳与猫尾**：真实蓝紫色猫耳（内耳淡紫粉色，适量绒毛细节），**仅一对**；一条长而蓬松的猫尾，自然连接身体后方，深蓝紫渐变至浅银紫、尾端圆润柔软。**仅一条**，不追加任何其他动物肢体。猫耳与猫尾是重要的情绪表达结构。

**原创头饰与徽记**：独立设计的**双星交轨徽记**——一颗星辰紫星核 + 一颗星辉金星核 + 倾斜环形轨道。可作固定发饰、胸前宝石与魔杖核心的统一设计语言。发饰固定在**角色左侧**（即正面观察者右侧）。**不使用 Google G、官方 Gemini Logo 或其他商业品牌标志。**

**服装**（精致可爱、不暴露、不成熟性感；轮廓明确以便 WebM / Sprite / Live2D / VRM 分层）：

| 部位 | 设计 |
| --- | --- |
| 上装 | 月光白色短袖魔法上衣，柔软泡袖，星辰紫袖口，深空蓝星图领口 |
| 肩部 | 不对称星图短披肩，覆盖**角色左肩**，深空蓝至薰衣草紫渐变，边缘细金色星轨线 |
| 胸前 | 精致双星交轨宝石徽章，两颗不同颜色星核相互呼应 |
| 腰间 | 双星环饰扣，少量极光青色宝石点缀 |
| 裙装 | 轻盈双层星空魔法裙；外层深空蓝至星辰紫渐变 + 简洁星座线条与少量金色星轨；内层月光白与浅星云紫；裙摆圆润、层次清楚，不做过度层叠 |
| 鞋袜 | 深蓝紫短袜（金色细边袜口）；月光白与蓝紫拼色圆头魔法短靴，靴侧独立双星环纹样 |

**专属道具（均为可选，不出现在所有动作中）**：双星环魔杖（月光白短柄、金色环形轨道、紫星核与金星核可相互环绕）；小巧的星图魔法书（象征知识库、长期记忆与学习能力）。

**固定配色**：深空蓝 `#414C99` · 星辰紫 `#8371CE` · 星云紫 `#D5B5ED` · 月光白 `#F6F1FF` · 星辉金 `#EAC36A` · 极光青 `#A4DCEB`。蓝紫为主色、月光白为辅色、星辉金为识别点缀。

**禁止变更项**：见契约 `GEMINI_ASTRAL_FORBIDDEN_CHANGES`（九条，含禁止互换异色瞳左右、禁止多耳多尾、禁止改写实比例、禁止移除双星交轨徽记、禁止使用商业品牌标志）。

**允许变更的维度**：仅动作、表情、视角、场景、可选道具五项。

## 3. 本轮三套候选的独立设计

三套候选必须保留全部核心特征，但在**脸型、发束细节、服装剪影、原创徽记及饰品结构**上形成独立设计——这是「不得仅靠换色宣称原创」的落地要求。

| 候选 | 脸型 | 发束结构 | 服装剪影 | 徽记与饰品结构 |
| --- | --- | --- | --- | --- |
| **A** | 柔和圆脸、下巴微尖、眉眼上扬 | 精细环形编发丸子头，细金星环发绳 | 宽 A 字裙、前摆燕尾开衩，披肩垂至背中部，圆润泡袖 | 柔和圆形胸针 + 椭圆轨道环 |
| **B** | 柔和方圆脸、腮线开阔、双眼更大更开 | 三股盘绕辫丸子头（更高更饱满） | 紧凑高腰剪裁、双层扇贝短裙，短硬披肩过肘 | 锐角胸针 + 更厚重双环腰扣 |
| **C** | 心形脸、尖下巴、极大眼睛 | 扁平螺旋辫丸子头 | 不对称下摆（后长前短）、深 V 领 + 短披肩肩甲、窄袖 | 纤细金线花丝徽记 + 金色弧线 |

## 4. 定妆图提示模板（单张）

> 生成一张 Gemini 娘的正式全身定妆候选图：自然站立，正面略微三分之四角度；一只手轻轻抬起（观察者左侧的右手抬至胸前、手指自然张开），另一只手自然放松下垂且不持物。表情为聪慧、俏皮的自然微笑。**不持握魔杖**（以便完整观察服装结构），不出现星图魔法书。完整显示头顶、猫耳、双丸子头、长发、猫尾、双手、裙摆与双脚。单一人物，居中构图；竖幅 2:3，1024×1536 或更高；纯暖白背景；四周保留 10%–15% 安全留白。画面只包含该角色与纯净背景，无文字、无海报排版、无水印、无官方商标、无其他角色。本图是身份确认图，不是场景插画。

**英文实际提示词**（逐字留存于同目录 `prompt-candidate-{a,b,c}.txt`，可直接复现）：

- `prompt-candidate-a.txt`
- `prompt-candidate-b.txt`
- `prompt-candidate-c.txt`

**负面约束**（并入正向提示表达，避免负面提示词稀释主体）：photorealistic、realistic human proportions、adult fashion model、tall body、excessive accessories、school uniform、maid uniform、revealing outfit、mechanical armor、generic anime character、existing anime character cosplay、copied character design、official Google logo、official Gemini logo、rainbow hair、short hair、missing hair buns、missing cat ears、extra ears、multiple tails、fox tail、whale tail、pink eyes、identical eye colors、swapped heterochromia、cropped feet、cropped tail、extra arms、extra fingers、malformed hands、floating props、messy lineart、low quality、excessive glow、text、watermark、complex background。

## 5. 后续生产约束（Owner 确认定妆后生效）

确认后的定妆图成为**唯一角色身份锚点**。后续制作三视图、十二种表情、二十四种静态姿态、透明桌宠动画、星露谷像素人物、Live2D 分层及 VRM 形象时，必须保持：蓝紫长发 · 双丸子头 · 一紫一金异色瞳及固定左右方向 · 猫耳 · 蓬松猫尾 · 2.5 头身 · 固定脸型 · 固定服装结构 · 双星交轨徽记 · 固定配色。

只允许改变动作、表情、视角、场景和可选道具。**禁止在后续生成过程中重新设计角色。**

## 6. 场景图提示模板（待 Owner 确认锚点后启用）

> 请把获批的 Gemini 娘定妆图当作**唯一角色身份锚点**，角色身份锁原样带入；只改变动作、表情、视角、场景与可选道具，不改变发型结构、猫耳猫尾、异色瞳左右、服装轮廓、徽记与配色。风格与场景图相容（可沿用 Tidepaper 暖白纸面 + 墨蓝手绘线 + 淡水彩海图纹理，或在创作工坊中另行指定），不要使用 CrossPet 或其他第三方角色图作为输入。

## 7. 相似性审查

本轮对三套候选执行了**整体组合相似性审查**（而非单元素比对），审查基线与结论见 `docs/v2/evidence/V2-P2-10-gemini-costume-candidates.md`。

## 8. 权利与合规待办（Owner 决策前不推进）

1. **商标审查**：Gemini 名称用于公开/商业品牌前需独立商标与授权审查。
2. **生成服务条款留档**：需记录本轮所用生图服务的当期条款与输出权利归属。
3. **相似性复审**：若 Owner 选择某套候选并做人工修改，须对新图重跑整体相似性审查，不得仅凭「重新生成」或「哈希不同」判定为商业授权完整的原创资产。
4. **批量生产闸门**：**Owner 确认正式定妆之前，不进行三视图/表情/姿态/WebM/VRM 等大批量资源生产**。

## 9. 锚点服装修订提示词（rev1 / rev2 / rev3）

锚点服装修订一律用 `codex-imagegen edit --image gemini-astral-anchor.png`，**以已批准的锚点图为内容参考**做局部重绘，而非纯文本重生成——最大程度锁住候选 B 的脸、发型、猫耳猫尾、异色瞳与构图。提示词逐字留存于 `packages/pet-renderer/assets/gemini-astral/prompt-anchor-revision-*.txt`。

| 版本 | 提示词文件 | Owner 要求 | 结果 |
| --- | --- | --- | --- |
| rev1 | `prompt-anchor-revision-crop-top.txt` | 上装改为露大部分颈部的胸衣；腹部与肚脐露出大部分 | 徽记被简化为单紫星 ✗ |
| rev2 | `prompt-anchor-revision-crop-top-emblem.txt` | 同上（针对 rev1 缺陷复评） | 徽记完整，但露肤偏多 △ |
| rev3 | `prompt-anchor-revision-v3.txt` | 胸只要露出皮肤不要露出线条；腹部不要露那么下，到肚脐眼下面一点点就可以 | 三项全达成 ✓ |

### 9.1 修订提示词骨架

每版都由三段构成：

1. **只改什么**：「Redesign only the character's upper garment and waistline, and keep everything else in the picture identical.」
2. **CHANGE 段落**：逐条列出具体改动，每条都要说清**保留什么**、**不得出现什么**。
3. **KEEP 段落**：把角色锁原样重述（脸、发型、双丸子头、呆毛、猫耳、猫尾、**观察者左紫右金**异色瞳、发饰在角色左侧／观察者右侧、披肩、泡袖、双星环腰扣、裙袜靴、配色、暖白背景、2:3 全身构图、日系萌系画风）。

### 9.2 rev3 的三条 CHANGE（当前最新）

- **CHANGE 1 · 胸衣完整包覆**：`The bodice must fully cover and contain the chest: ... NO breast contour, NO cleavage line, NO shadow line or NO outline of the chest is drawn anywhere on the bodice. Only a small area of plain smooth skin is visible above the bodice ... that exposed skin must be a completely flat, featureless skin surface.` 保留深开口露颈露锁骨，去除颈部高领。
- **CHANGE 2 · 裸露带收短**：`lower the exposed skin area only down to just a little below her navel. The skirt waistband must sit just below the navel ... no more. Do not expose the stomach down to the hips.`
- **CHANGE 3 · 徽记完整复刻**：`Reproduce that same twin-star orbital emblem in full ... Do not reduce it to a single star and do not drop the gold star core.`

### 9.3 修订链纪律

- **rev3 从原锚点重新编辑，不在 rev2 上叠加**：连续编辑会让每次偏差累积，最终偏离 Owner 已批准的锚点身份。
- **徽记被简化时另出一版，而不是放宽契约禁改项**：rev1 违反「不得移除双星交轨徽记」，处理方式是 rev2 明确复刻要求，不是改契约。
- **修订版未获确认前不替换锚点文件**：`gemini-astral-anchor.png` 的 sha256 保持 `a90ed5b1…eb9b` 不变；待 Owner 选定后才替换锚点、更新契约 `GEMINI_ASTRAL_ANCHOR` 服装描述、重生成 Character Bible v2。

## 10. rev3 定稿（Owner 2026-11-28 19:18 选定）

Owner 选定 **rev3** 为正式定妆锚点。定稿口径（后续所有三视图 / 表情 / 姿态 / WebM / Live2D / VRM 一律以它为准）：

- **锚点文件**：`packages/pet-renderer/assets/gemini-astral/gemini-astral-anchor.png`，sha256 `f9b03735…b2e4`（内容 = rev3，**路径不变**，下游引用零改动）。
- **portrait 参考图**：`gemini-astral-anchor-portrait.png`（880×800，sha256 `7ef0ba9c…8318`，rev3 裁切的头肩特写）。
- **服装结构（rev3 实际渲染）**：月光白无肩带紧身胸衣，结构化束腰剪裁，胸前**完整包覆**胸部、不画任何乳房轮廓线/乳沟线/阴影线，上胸仅留一小片**平坦无特征**皮肤；深 V 开口露出大部分颈部与锁骨，高领已去除；星辰紫滚边 + 深空蓝星图拼片 + 领口前襟细金滚边；短款离肩泡袖浮在上臂不与胸衣相连 + 星辰紫星形袖口；不对称星图披肩仅覆盖角色左肩（正面观察者右侧）；胸前**完整**双星交轨徽记（锐角紫四芒星核 + 金四芒星核 + 倾斜金椭圆轨道环）；高腰双层扇贝短裙，**裙腰位于肚脐正下方一点点**，裸露带仅露出肚脐及其下少许。
- **不可变部分**：脸型、三股盘绕辫丸子头、呆毛、猫耳、蓬松猫尾、**观察者左紫右金**异色瞳、发饰在角色左侧（正面观察者右侧）、双星环腰扣 + 极光青宝石、星座线裙面、蓝紫袜、魔法短靴双星环纹样、固定配色、暖白背景、2:3 全身构图。
- **新增防漂移禁改项（契约已写入，共 11 条）**：不得把上装改回画出乳房轮廓线/乳沟线/阴影线的露胸款；不得把裙腰下移到肚脐以下大范围裸露。
- **历史留痕**：候选 B 原件 `gemini-costume-candidate-b.png`（sha256 `a90ed5b1…eb9b`）、rev1/rev2/rev3 三版修订图、候选 A/C，全部保留在 `packages/pet-renderer/assets/gemini-astral/`。
