# V2-P2-11O · 小星 114 项动作清单 V2.0 —— Owner 逐项确认审阅稿

> 生成器：tools/scripts/gen-xiaoxing-ratification-sheet.mjs
> 事实源：packages/pet-renderer/assets/gemini-astral/action-list-v2.json（schemaVersion 2.0，status DRAFT_AWAITING_OWNER_RATIFICATION）
> 交互版：packages/pet-renderer/assets/gemini-astral/ratification-sheet.html
> 本文件为生成物且不含时间戳，重跑逐字节可复现。

## 0. 诚实边界

- 本稿**不代表已确认**：清单 status 仍是 DRAFT_AWAITING_OWNER_RATIFICATION，带 ownerConfirm 的 19 项**尚未**经 Owner 逐项拍板。
- 替换类型（命名 / 角色专属替换 / 约束）由 SSOT ownerConfirm 原文的既有标记**派生**，不新增第二张对照表。
- 确认后需人工写回 displayName / staging、清空已确认项的 ownerConfirm、改 status，再重跑 pnpm gen:xiaoxing-action-list 与 pnpm export:xiaoxing。
- 本清单只决定动作语义与小星呈现，**不解除任何权利限制**（dsh-pet 素材 CC BY-NC-SA 4.0 禁商用、权利人授权未取得、商用/直播/再分发三开关仍为 false、Gemini 商标审查未做）。

## 1. 确认范围

待确认共 **19** 项：命名 9 · 角色专属替换 4 · 约束 6。

| # | 清单序号 | 原资产名 | 拟显示名 | 类型 | 判定说明 | Owner 决定 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 螃蟹走路 | 螃蟹式横挪 | 命名 | **命名**：螃蟹走路 → 螃蟹式横挪（保留诙谐步态） | （未决） |
| 2 | 11 | 女仆屈膝礼仪 | 屈膝星空礼仪 | 命名 | **命名**：女仆 → 星空魔法少女（礼仪语义不变） | （未决） |
| 3 | 12 | 优雅女仆舞 | 优雅星舞 | 命名 | **命名**：女仆舞 → 星舞 | （未决） |
| 4 | 19 | 用鲸鱼尾巴拍打地面 | 用猫尾拍打地面 | 角色专属替换 | **角色专属替换**：大肥鱼尾 → 蓬松猫尾 | （未决） |
| 5 | 28 | 小提琴演奏 | 星弦演奏 | 命名 | **命名**：小提琴 → 星弦 | （未决） |
| 6 | 32 | 可爱宅舞 | 可爱宅舞 | 约束 | 手势**必须重写**（星形手势 + 猫爪手），不得复用大肥鱼手势正文 | （未决） |
| 7 | 38 | 睡觉-开始 | 睡觉-开始 | 约束 | 三段首段：一次性，播完自动接循环段（V2-P2-11E 已真机跑通） | （未决） |
| 8 | 50 | 写福字 | 写星愿签 | 命名 | **命名**：福字 → 星愿签（节庆写字语义不变） | （未决） |
| 9 | 52 | 动物环绕 | 星灵小兽环绕 | 命名 | **命名**：动物 → 星灵小兽 | （未决） |
| 10 | 53 | 变鸽子 | 化作星鸽 | 角色专属替换 | **角色专属替换**：鸽子 → 星鸽 | （未决） |
| 11 | 70 | 小幅度原地360度旋转展示 | 原地小幅旋转展示裙摆 | 约束 | **禁镜像**：左右不对称必须保留原样 | （未决） |
| 12 | 84 | 放孔明灯 | 放星愿灯 | 命名 | **命名**：孔明灯 → 星愿灯（保留「放灯」语义） | （未决） |
| 13 | 88 | 整体换装试色 | 整体换装试色 | 约束 | 服装切换语义保留；**徽记结构不得变形** | （未决） |
| 14 | 97 | 照镜子 | 照镜子 | 约束 | 镜中形象**不得左右翻转**（异色瞳方向锁） | （未决） |
| 15 | 102 | 舞狮头 | 舞狮头 | 约束 | 背面镜头**不得出现正脸元素** | （未决） |
| 16 | 105 | 蓝鲸现世 | 双子星灵现世 | 角色专属替换 | **角色专属替换**：大肥鱼 → 双子星灵（双核徽记放大现世） | （未决） |
| 17 | 109 | 装点圣诞树 | 装点星愿树 | 命名 | **命名**：圣诞树 → 星愿树（保留「装点节庆树」语义） | （未决） |
| 18 | 113 | 骑木马 | 骑星木马 | 命名 | **命名**：木马 → 星木马 | （未决） |
| 19 | 114 | 鲸鱼吐泡泡特效 | 星辰吐泡泡特效 | 角色专属替换 | **角色专属替换**：鲸鱼吐泡 → 星辰吐泡 | （未决） |

## 2. 逐项明细

### 1. 清单序号 2 · 命名 · 批次 B1-核心槽位

- 原资产名（dsh-pet 语义对照键）：**螃蟹走路**
- 小星显示名（拟）：**螃蟹式横挪**
- 判定说明（SSOT ownerConfirm 原文）：**命名**：螃蟹走路 → 螃蟹式横挪（保留诙谐步态）
- placement / kind：slot · DIRECTIONAL · actionState walk
- 触发：patrol_move · 已接线（巡逻）
- 表情 / 视角 / 场景：俏皮眨眼 · 侧面 · 草地
- 道具：无
- staging：侧向横挪，双丸子头随惯性晃；脚底贴地不滑步
- 时长 / fps / 权重：10042 ms · 24 fps · weight 1
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 2. 清单序号 11 · 命名 · 批次 B1-核心槽位

- 原资产名（dsh-pet 语义对照键）：**女仆屈膝礼仪**
- 小星显示名（拟）：**屈膝星空礼仪**
- 判定说明（SSOT ownerConfirm 原文）：**命名**：女仆 → 星空魔法少女（礼仪语义不变）
- placement / kind：slot · ONE_SHOT · actionState happy_maid
- 触发：voice_speak · 宿主侧事件已存在，当前走情绪映射
- 表情 / 视角 / 场景：端庄微笑 · 正面 · 星夜室内
- 道具：无
- staging：屈膝同时双手交叠于腰前，双星徽记正对镜头
- 时长 / fps / 权重：10042 ms · 24 fps · weight 1
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 3. 清单序号 12 · 命名 · 批次 B1-核心槽位

- 原资产名（dsh-pet 语义对照键）：**优雅女仆舞**
- 小星显示名（拟）：**优雅星舞**
- 判定说明（SSOT ownerConfirm 原文）：**命名**：女仆舞 → 星舞
- placement / kind：slot · ONE_SHOT · actionState happy_maid
- 触发：voice_speak · 宿主侧事件已存在，当前走情绪映射
- 表情 / 视角 / 场景：优雅 · 正面 · 小舞台
- 道具：无
- staging：旋身时披肩左肩不脱落；裙摆与尾迹同相
- 时长 / fps / 权重：10042 ms · 24 fps · weight 1
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 4. 清单序号 19 · 角色专属替换 · 批次 B1-核心槽位

- 原资产名（dsh-pet 语义对照键）：**用鲸鱼尾巴拍打地面**
- 小星显示名（拟）：**用猫尾拍打地面**
- 判定说明（SSOT ownerConfirm 原文）：**角色专属替换**：大肥鱼尾 → 蓬松猫尾
- placement / kind：slot · ONE_SHOT · actionState rage_spray
- 触发：pet_bump · **已接线**：剧本通道已在跑（V2-P2-11C）
- 表情 / 视角 / 场景：不满 · 背面 · 星夜室内
- 道具：无
- staging：蓬松猫尾拍地（**大肥鱼尾 → 猫尾**，属角色专属替换项）
- 时长 / fps / 权重：10042 ms · 24 fps · weight 1
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 5. 清单序号 28 · 命名 · 批次 B1-核心槽位

- 原资产名（dsh-pet 语义对照键）：**小提琴演奏**
- 小星显示名（拟）：**星弦演奏**
- 判定说明（SSOT ownerConfirm 原文）：**命名**：小提琴 → 星弦
- placement / kind：slot · ONE_SHOT · actionState sing_stage
- 触发：music_start · 宿主侧事件已存在，当前走情绪映射
- 表情 / 视角 / 场景：陶醉 · 正面 · 小舞台
- 道具：星弦琴
- staging：弓法换弦时星屑随弓毛飘散
- 时长 / fps / 权重：10042 ms · 24 fps · weight 1
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 6. 清单序号 32 · 约束 · 批次 B1-核心槽位

- 原资产名（dsh-pet 语义对照键）：**可爱宅舞**
- 小星显示名（拟）：**可爱宅舞**
- 判定说明（SSOT ownerConfirm 原文）：手势**必须重写**（星形手势 + 猫爪手），不得复用大肥鱼手势正文
- placement / kind：slot · ONE_SHOT · actionState sing_stage
- 触发：music_start · 宿主侧事件已存在，当前走情绪映射
- 表情 / 视角 / 场景：元气 · 正面 · 小舞台
- 道具：无
- staging：宅舞手势固定：星形手势 + 猫爪手；**不得复用大肥鱼手势正文**
- 时长 / fps / 权重：10042 ms · 24 fps · weight 1
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：
  - 手势为星形 + 猫爪手，**不得复用大肥鱼手势正文**
- Owner 决定：（未决）

### 7. 清单序号 38 · 约束 · 批次 B0-管线验证

- 原资产名（dsh-pet 语义对照键）：**睡觉-开始**
- 小星显示名（拟）：**睡觉-开始**
- 判定说明（SSOT ownerConfirm 原文）：三段首段：一次性，播完自动接循环段（V2-P2-11E 已真机跑通）
- placement / kind：slot · ENTER · actionState sleep_mute
- 触发：sleep_enter · **已接线**：睡眠三段（V2-P2-11E 真机验收通过）
- 表情 / 视角 / 场景：闭眼安睡 · 3/4 侧 · 卧室
- 道具：无
- staging：**入睡过渡**：躺下→合眼，一次性；播完自动接循环段
- 时长 / fps / 权重：10042 ms · 24 fps · weight 1
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 8. 清单序号 50 · 命名 · 批次 B4-节庆

- 原资产名（dsh-pet 语义对照键）：**写福字**
- 小星显示名（拟）：**写星愿签**
- 判定说明（SSOT ownerConfirm 原文）：**命名**：福字 → 星愿签（节庆写字语义不变）
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：专注 · 3/4 侧 · 年末案几
- 道具：星愿签与笔
- staging：写星愿签；字形用星轨而非「福」字
- 时长 / fps / 权重：10042 ms · 24 fps · weight 12
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 9. 清单序号 52 · 命名 · 批次 B3-长尾氛围

- 原资产名（dsh-pet 语义对照键）：**动物环绕**
- 小星显示名（拟）：**星灵小兽环绕**
- 判定说明（SSOT ownerConfirm 原文）：**命名**：动物 → 星灵小兽
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：好奇 · 正面 · 草地
- 道具：无
- staging：数只小星灵绕身飞，猫尾跟着转
- 时长 / fps / 权重：10042 ms · 24 fps · weight 10
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 10. 清单序号 53 · 角色专属替换 · 批次 B3-长尾氛围

- 原资产名（dsh-pet 语义对照键）：**变鸽子**
- 小星显示名（拟）：**化作星鸽**
- 判定说明（SSOT ownerConfirm 原文）：**角色专属替换**：鸽子 → 星鸽
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：俏皮 · 正面 · 草地
- 道具：无
- staging：身形化作星鸽盘旋再还原（**角色专属替换项**）
- 时长 / fps / 权重：10042 ms · 24 fps · weight 18
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 11. 清单序号 70 · 约束 · 批次 B3-长尾氛围

- 原资产名（dsh-pet 语义对照键）：**小幅度原地360度旋转展示**
- 小星显示名（拟）：**原地小幅旋转展示裙摆**
- 判定说明（SSOT ownerConfirm 原文）：**禁镜像**：左右不对称必须保留原样
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：自信 · 正面 · 星夜室内
- 道具：无
- staging：小幅旋转展示裙摆与尾迹；**禁镜像故左右不对称必须保留原样**
- 时长 / fps / 权重：10042 ms · 24 fps · weight 10
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：
  - **禁镜像**：左右不对称（发饰在角色左侧）必须保留原样
- Owner 决定：（未决）

### 12. 清单序号 84 · 命名 · 批次 B4-节庆

- 原资产名（dsh-pet 语义对照键）：**放孔明灯**
- 小星显示名（拟）：**放星愿灯**
- 判定说明（SSOT ownerConfirm 原文）：**命名**：孔明灯 → 星愿灯（保留「放灯」语义）
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：祈愿 · 背面 · 夜湖
- 道具：星愿灯
- staging：**星愿灯**替代孔明灯；升空时星轨拖尾
- 时长 / fps / 权重：10042 ms · 24 fps · weight 12
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 13. 清单序号 88 · 约束 · 批次 B2-高频氛围

- 原资产名（dsh-pet 语义对照键）：**整体换装试色**
- 小星显示名（拟）：**整体换装试色**
- 判定说明（SSOT ownerConfirm 原文）：服装切换语义保留；**徽记结构不得变形**
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：期待 · 正面 · 星夜室内
- 道具：无
- staging：服装色彩在星屑中切换；**徽记结构不得变形**
- 时长 / fps / 权重：10042 ms · 24 fps · weight 10
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：
  - 换装前后**双星交轨徽记结构不得变形**（紫核 + 金核 + 倾斜轨道环）
- Owner 决定：（未决）

### 14. 清单序号 97 · 约束 · 批次 B2-高频氛围

- 原资产名（dsh-pet 语义对照键）：**照镜子**
- 小星显示名（拟）：**照镜子**
- 判定说明（SSOT ownerConfirm 原文）：镜中形象**不得左右翻转**（异色瞳方向锁）
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：自恋 · 3/4 侧 · 梳妆台
- 道具：手镜
- staging：对镜整理发饰；**镜中不得出现左右翻转的异色瞳**
- 时长 / fps / 权重：10042 ms · 24 fps · weight 10
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：
  - 镜中形象**不得左右翻转**；异色瞳观察者左紫右金
- Owner 决定：（未决）

### 15. 清单序号 102 · 约束 · 批次 B3-长尾氛围

- 原资产名（dsh-pet 语义对照键）：**舞狮头**
- 小星显示名（拟）：**舞狮头**
- 判定说明（SSOT ownerConfirm 原文）：背面镜头**不得出现正脸元素**
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：卖力 · 背面 · 节庆广场
- 道具：狮头
- staging：背身舞狮；**背面不得出现正脸元素**
- 时长 / fps / 权重：10042 ms · 24 fps · weight 18
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：
  - 背面镜头**不得出现正脸元素**
- Owner 决定：（未决）

### 16. 清单序号 105 · 角色专属替换 · 批次 B3-长尾氛围

- 原资产名（dsh-pet 语义对照键）：**蓝鲸现世**
- 小星显示名（拟）：**双子星灵现世**
- 判定说明（SSOT ownerConfirm 原文）：**角色专属替换**：大肥鱼 → 双子星灵（双核徽记放大现世）
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：庄重 · 正面 · 星夜室内
- 道具：无
- staging：**角色专属替换项**：大肥鱼现世 → 双子星灵现世，徽记放大为双核
- 时长 / fps / 权重：10042 ms · 24 fps · weight 10
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 17. 清单序号 109 · 命名 · 批次 B4-节庆

- 原资产名（dsh-pet 语义对照键）：**装点圣诞树**
- 小星显示名（拟）：**装点星愿树**
- 判定说明（SSOT ownerConfirm 原文）：**命名**：圣诞树 → 星愿树（保留「装点节庆树」语义）
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：欢快 · 背面 · 节庆客厅
- 道具：星愿树
- staging：**星愿树**替代圣诞树，顶端双星挂饰
- 时长 / fps / 权重：10042 ms · 24 fps · weight 12
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 18. 清单序号 113 · 命名 · 批次 B3-长尾氛围

- 原资产名（dsh-pet 语义对照键）：**骑木马**
- 小星显示名（拟）：**骑星木马**
- 判定说明（SSOT ownerConfirm 原文）：**命名**：木马 → 星木马
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：开心 · 侧面 · 庭院
- 道具：木马
- staging：**星木马**；上下起伏与猫尾同相
- 时长 / fps / 权重：10042 ms · 24 fps · weight 18
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

### 19. 清单序号 114 · 角色专属替换 · 批次 B3-长尾氛围

- 原资产名（dsh-pet 语义对照键）：**鲸鱼吐泡泡特效**
- 小星显示名（拟）：**星辰吐泡泡特效**
- 判定说明（SSOT ownerConfirm 原文）：**角色专属替换**：鲸鱼吐泡 → 星辰吐泡
- placement / kind：ambient · ONE_SHOT · actionState —（氛围池）
- 触发：ambient_idle · 已接线（氛围空闲链）
- 表情 / 视角 / 场景：欢快 · 正面 · 星夜室内
- 道具：无
- staging：**角色专属替换项**：吐出的泡泡是星辰不是鲸鱼
- 时长 / fps / 权重：10042 ms · 24 fps · weight 18
- audioPolicy / 冷却 / 可打断：none · 0 ms · 是
- mirrorAllowed：**false（禁镜像）**
- 单项验收点：沿用全局验收基线，无额外单项验收点
- Owner 决定：（未决）

## 3. 确认之后会发生什么

1. 把已确认项的 displayName / staging 写回 SSOT，清空其 ownerConfirm；
2. 把清单 status 从 DRAFT_AWAITING_OWNER_RATIFICATION 改为已确认，并更新 statusNote；
3. 重跑 pnpm gen:xiaoxing-action-list 与 pnpm export:xiaoxing；
4. 重跑 pnpm verify:gate，四道门禁全绿后才允许进入「批量生成」议题。

