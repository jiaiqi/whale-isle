# V2-P2-11 — 小星（Gemini 娘）动画资产生产与 dsh-pet 制作方法融合：差距审计与逐文件融合总账

> 工单：`V2-P2-11`（owner 2026-11-28 授权：「小星全量动画资产生产与 dsh-pet 制作方法深度融合 V2.0」）
> 参考仓库：`PC2005-cloud/dsh-pet` @ `556547af0c7fddb266b21f9e33662002288e5232`（代码 **MIT** / 大肥鱼形象及全部衍生素材 **CC BY-NC-SA 4.0**）
> 状态：审计完成 + 契约层落地；素材生产闸门待 Owner 放行
> 方法纪律：**只借 dsh-pet 的制作方法结构，严禁复制其角色图、提示词正文或任何大肥鱼形象描述**

---

## 1. 本轮结论摘要

| 项 | 结论 |
| --- | --- |
| 参考仓库核验 | commit `556547af` 存在（本地克隆 `~/Documents/vibe/reference-clones/dsh-pet`，`git fetch --all --tags` 后取得），已建独立 worktree `/tmp/dsh-pet-study` 逐文件深读 |
| 需求书数字 | **114 / 37 / 77 三项全部实证成立**（见 §3） |
| 参考文件清单 | 需求书列出的 22 个目标文件**全部存在**（逐项核验通过） |
| 22 项方法 | **22/22 全部定位到具体文件与行号**（见 §5） |
| 最大阻塞 | `MediaGenerationGateway` **只有图像生成，无任何视频能力**（见 §4.1） |
| 最高红线 | 运行时镜像逻辑会**翻转异色瞳与不对称服装**，直接违反小星身份锁禁改项（见 §6.1） |
| 本轮已落地 | 契约层 12 个新 Zod 契约（111 → **123** 契约 / 123 $defs） |

---

## 2. 参考仓库核验（真实证据）

### 2.1 commit 与许可

| 项 | 值 | 证据 |
| --- | --- | --- |
| 目标 commit | `556547af0c7fddb266b21f9e33662002288e5232` | `git cat-file -t` → `commit`；`git log -1` → 「docs(settings): 补余额与碎碎念的自动请求说明」（2026-11-28 12:23:20 +0800） |
| 本地克隆 | `~/Documents/vibe/reference-clones/dsh-pet` | 原 HEAD `fb38ce6`，目标 commit 需 `git fetch --all --tags` 后取得（已取得，远端 tags 至 `v0.4.9`） |
| 研究副本 | `/tmp/dsh-pet-study`（detached worktree @ `556547af`） | 只读，1045 个文件全部检出 |
| 根 LICENSE | MIT 全文 21 行，`Copyright (c) 2026 PC2005-cloud` | `LICENSE:1-3` |
| 子目录 LICENSE | `dsh-pet/LICENSE` 与根 **逐字相同** | `diff` → IDENTICAL |
| NOTICE / COPYING | **不存在**（全仓仅 2 个 LICENSE） | `find` 全仓确认 |
| 素材许可 | CC BY-NC-SA 4.0（署名·非商业·相同方式共享） | `README.md` 许可章节 + 形象授权段落 |
| 官方声明原文 | 「大肥鱼是遵守CC BY-NC-SA 4.0协议的形象，不可以以任何形式商业化。」 | `README.md` 形象授权段 |
| 二创署名要求 | 公开渠道须附 `https://github.com/PC2005-cloud/dsh-pet` | `README.md` 许可章节；`dsh-pet/README.md:7` |

**许可边界（MIT vs CC BY-NC-SA 4.0）**：

| 覆盖 | 内容 | 允许 |
| --- | --- | --- |
| **MIT** | `src/**`、`runtime/**`、`scripts/**`、`prompts/**`（提示词**文字**）、`tools/**` | 商用、闭源、修改、再分发（须保留版权头） |
| **CC BY-NC-SA 4.0** | `assets/webm/*.webm`(114)、`assets/preview/*.gif`(109)、`assets/memes/*.png`(27)、`assets/pic/**`(9)、`assets/main-character.png`、`assets/logo.png`、`assets/fonts/**`、`assets/sound/**` | 署名 + 非商业 + 相同方式共享；**禁止任何形式商业化** |

**明确红线**：dsh-pet 的提示词文件虽在 MIT 仓库内，但**其正文描述的是 CC BY-NC-SA 角色**——小星必须换角色后**重写全部提示词正文**，不得复用大肥鱼的站姿/睡姿/外观描述文字。字体 `assets/fonts/上首软糖体.ttf` 在仓库内**无授权声明**，移植前需单独核实。

---

## 3. 需求书数字的逐条实证

需求书称「小鲸已有 114 个动画片段、37 个核心槽位片段及 77 个 ambientPool 片段」。**三项全部核实成立**：

### 3.1 磁盘实物

```
packages/pet-renderer/assets/blue-whale-maid/  → 115 个文件
  ├─ *.webm  = 114   ← 唯一扩展名，零 mp4/gif/png 混入
  └─ manifest.json = 1
```

全仓 `**/*.webm` 命中 342 个，其中 **114 个是源资产**，另 228 个是 `apps/desktop-host/dist/` 下的构建副本（两处各 114）。

### 3.2 manifest 结构计数

| 指标 | 实测 | 定义位置 |
| --- | --- | --- |
| `actions`（语义槽位） | **11** | `packages/shared-protocol/src/index.ts:12-25` `PetActionStateSchema` |
| 槽位 clip 总数 | **37** | `tools/scripts/gen-pet-manifest.mjs:26-43` `SLOT_MAP` 手写表 |
| `ambientPool` 条目 | **77** | `gen-pet-manifest.mjs:46-52` `CATEGORY_RULES` 正则分类 + `:80-89` 未映射动作全部入池 |
| 合计 clip 条目 | **114** | 与磁盘数吻合，去重后唯一 `clipId` = 114，重复 0 |
| ambient category 分布 | 玩 15 / 小动作 25 / 吃 19 / 余额 6 / 时节 10 / 睡眠接力 2 | — |

**契约先行成立**：`gen-pet-manifest.mjs:56` 有 `if (files.length < 100) throw new Error('素材数量异常：…（应为 114）')`，且 `:105` 产物经 `PetAvatarManifestSchema.parse` 后才落盘。

### 3.3 睡眠三段：素材齐但契约未闭环

- 素材侧齐全：`睡觉-开始.webm` / `睡觉-循环.webm` / `睡觉-起来.webm` 三个文件都在。
- 定义侧：`gen-pet-manifest.mjs:38-42` 有 `SLEEP = {start, loop, end}`。
- **但 manifest 只把 `loop` 段注册进 `sleep_mute` 槽位**（`:73-76`），`start`/`end` 被推进 `ambientPool` 且 **`weight: 0`** → `webm-renderer.ts:222` 的 `filter(c => c.weight > 0)` 会剔除 → **两段接力素材实际永不随机播放**。
- 运行时另有独立**两段式**过渡：`pet-stage/main.ts:1296-1334` 的 `playSleepTransition` + `toggleSleep`（小憩/哈欠 2.5s → `sleep_mute`）+ `wakeUp`（2s → `idle`），走 ambient 正则匹配而非 manifest 三段字段。

**判定：三段接力在契约层未闭环**——这正是本轮新增 `AnimationSegmentRoleSchema` 的直接动因。

---

## 4. 鲸屿现状：可复用 / 需扩展 / 完全缺失

### 4.1 需扩展（阻塞级）

| 缺口 | 位置 | 事实 |
| --- | --- | --- |
| **网关无视频能力** | `apps/desktop-host/src/main/media-gateway.ts`（448 行）+ `shared-protocol/src/media.ts` | `MediaJobSubmitRequestSchema` 只有 `poses: string[]`（`media.ts:136-148`）；`MediaProviderCapabilitySchema`（`media.ts:30-49`）只有 `supportsImageGen/supportsImageEdit/supportsMultiRef/supports3dGen`。全仓 `veo|sora|kling|runway|i2v|image-to-video` **零命中** |
| **无异步轮询** | 同上 | 现有 `submitImageJob` 是**同步 await 完成**（`media-gateway.ts:317-408`）；视频 API 是「提交 → 轮询 operation → 下载」三段式 |
| **无预算控制** | 同上 | 全仓 `budget|cost|maxCost|price|estimate` 在 media 相关文件**零命中**。114 项生产必须新增闸门 |
| **动作类型枚举不存在** | `shared-protocol/src/index.ts:12-25` | 只有 11 个固定语义状态，**无 ONE_SHOT/LOOP/ENTER/EXIT/DIRECTIONAL/EVENT**；`PetAvatarClip` 原本只有 `loop: boolean` |
| **无禁镜像闸门** | `pet-stage/main.ts:1725-1736` `applyPatrolFlip`、`patrol-controller.ts:126,169` | `flipX = input.facing !== null && input.facing !== (direction < 0 ? 'left' : 'right')` → `el.style.transform = 'scaleX(-1)'`。**无任何「此角色禁止镜像」的表达位** |
| **动作去重/冷却不在运行时** | `pet-stage/main.ts:1966-2000` `ambientLoop` | 只做「30s 无事件才播 ambient」+ `previewTimer` 互斥；**无「同一 clip 不连续播两次」短期去重表**，无 per-action 冷却 |
| **CharacterBible 承载不了动作剧本** | `shared-protocol/src/media.ts:60-80` | 现字段只有 traits/expressionRules/styleConstraints/forbiddenChanges，缺 15+ 项动作元数据 |
| **Gemini 娘未注册** | `desktop-host/src/main/character-registry.ts:22-38` | `BUILTIN_CHARACTERS` 只有 `blue-whale-maid` |
| **AssetRegistry 不认 webm** | `media.ts:462-472` | 9 类里没有动画片段类别；`asset-registry-v2.ts:432-441` 的 QA 分支也不含 webm |

### 4.2 可直接复用（不改代码即可承接生产）

| 能力 | 位置 |
| --- | --- |
| 图像生成网关（并发/候选区/审查/晋升/重启恢复） | `media-gateway.ts` |
| 三协议生图客户端 + 凭据脱敏 | `image-gen-client.ts` |
| Provider 诚实探测 | `media-gateway.ts:186-236`（自动识别 `gemini-cli` 不支持生图，不误报） |
| 角色一致性提示词编译 | `media-gateway.ts:44-66` `compileBiblePrompt` |
| 十态资产管线 + SHA-256 + 回滚 + 清源导出 | `asset-registry-v2.ts`（669 行） |
| manifest 生成器 | `tools/scripts/gen-pet-manifest.mjs`（改 `SLOT_MAP` 即产出，产物自动过 Zod） |
| WebM 零黑帧渲染链 | `packages/pet-renderer/src/webm-renderer.ts`（231 行，23 个单测） |
| 权重/去重/场景过滤 | `webm-renderer.ts:213-231`、`ambient-filter.ts`、`idle-mix.ts` |
| 小星身份锁 | `shared-protocol/src/gemini-astral.ts`（rev3 定稿、11 条禁改项、异色瞳 `z.literal` 固化） |
| Character Bible 落盘器 | `tools/scripts/make-gemini-astral-bible.mjs`（幂等，v2 已落盘） |

### 4.3 完全缺失

1. **视频生成全套** —— 协议、Provider 适配器、轮询、下载、webm 转码、VP9-Alpha 编码，**零存在**。
2. **webm 透明质检** —— 无 alpha 校验、无首尾帧连续性校验、无黑帧检测（`inspectImageAsset` 只认 PNG/WebP/JPEG）。
3. **动作剧本契约与存储** —— 无 `ActionScript`/`Timeline`/`Keyframe` 任何定义。
4. **仓内无动画 Skill** —— `glob **/{SKILL.md,.agents/**,skills/**}` 零命中；`tools/mock-harness` 的 13 个 spec 全是游戏/直播/社交仿真，**零动画仿真**。
5. **成本预算面板与后端** —— 前后端均无。
6. **帧间检查 / 首尾帧对比 / 循环预览 / 关键帧时间轴 UI** —— 全无。

---

## 5. 22 项方法逐项落点（dsh-pet @ 556547af）

| # | 方法 | 落点 | 关键机制与常量 | 移植难度 | 移植时必须改什么 |
| --- | --- | --- | --- | --- | --- |
| 1 | 统一角色定妆图 | `prompts/桌面宠物 10 秒动作提示词.md:1-17` 通用前缀 | 「**必须以参考图最左侧的标准正面图为第一起始帧**」——三视图版式中**最左格是唯一权威基准** | 中 | 换成小星定妆图；版式改为「最左=正面」固定约定 |
| 2 | 统一标准正面站姿 | 提示词通用前缀 + `prompts/睡觉动作提示词.md:9-10` | 固定文字块描述站姿（双脚并拢/双臂垂放/双眼平视/呆毛挺立/尾巴下垂），**各条目复用同一段文字** | 中 | 换小星外观描述，保留「同段文字复用」纪律 |
| 3 | 正侧背参考 | `prompts/…10 秒…md:340-363`「东张西望」 | **让 AI 动画把侧面基准图"演"出来再截帧**，一条动画双用途（互动 + 产侧/背基准图），截图窗口写进提示词 | 中 | 移植「双用途条目」思路 |
| 4 | 原地动画制作 | 提示词「**绝对居中锚点（强制）**：双脚落点恒定屏幕正中央，不允许 X/Y 平移」 | 位移双轨：视频内禁位移，走位改 CSS 位置（`motion/walk.ts:93-115` 按 `el.currentTime` 插值） | 低 | 两条轨道解耦，视频内位移与 DOM 位移同向 |
| 5 | 十秒动作分镜 | 各条目 `**按秒分割画面**` 段（典型 0~3s/3~7s/7~10s） | 每条目 = 动作概述 + 逐秒分镜 + 可选「动作结束后状态」；分段**覆盖全部 10 秒**且末段收尾回基准帧 | 低 | 照抄结构 |
| 6 | 统一动作边界 | 通用前缀「画幅安全红线：全库统一为画幅任意一边的 **10%**」+ 角色锚点（头顶 20%/脚底 85%/水平 25%~75%） | 统一全局红线 + 角色锚点固定，两条互补 | 低 | 数值可保留；改角色比例只改锚点 |
| 7 | 道具无到有再到无 | 通用前缀「**"无→有→无"道具闭环（强制）**」 | 入场首帧必须与参考图一致且画面干净；道具「由虚到实地渐进凝聚（约 0.5~1s）」，结束前「由实到虚渐次消散」；**任何一帧不得凭空直接出现未经生成过程的道具** | 低 | 措辞照抄——最易被 AI 违反的一条 |
| 8 | 固定角色大小及落点 | 提示词锚点 + `shared/constants.ts:9-11` `CANVAS_H=360`、`FEET_Y=330`、`HIT_BOX={200,50,440,335}` | 运行时用**脚底基线 330/360** 与命中框把交互对准角色本体而非视频框 | 低 | 换画布后 `FEET_Y` 与 `HIT_BOX` 成比例改 |
| 9 | 睡眠三段接力 | `prompts/睡觉动作提示词.md` + `card/sleep-machine.ts:44-97` | `phase: 'start'→'loop'→'end'`；loop 段 `once=false` 永不触发 ended；**入睡被打断不播 end**；三段必须共享同一「套」 | 中 | 三段须同套，否则蹲着入睡趴着醒来 |
| 10 | 真实 ended 事件 | `animation/animation.ts:232-260` | 严格用 DOM 原生 `ended`，不用定时器猜时长。三条次序纪律：①**只认前台元素**（`is-front` class）②**回执先于任何 return** ③**先清再上报** | 低 | 「回执先于 return」必须逐字照抄，否则点播方白等到 timeout |
| 11 | 随机动作分类及权重 | `shared/pickers.ts:61-72`、`assets/config.jsonc` | 两级随机：顶层掷骰 roll∈[0,1) → idle/turn/move/action（余量归 action）；分类内等概率抽。`fixedEnabled` 时 turn/move 按 0 算**不做归一化** | 低 | 保留「余量归 action」算法；配置校验须**强制断言权重合计=100** |
| 12 | 动作去重 | `shared/pickers.ts:10-15,31-37` | 三层：①排除当前正播名 ②**池空退回原池**（宁可重复也不返回 undefined）③工作状态轮换也排除当前 | 低 | 「池空退回原池」易漏，会产出 undefined 动画名 |
| 13 | 镜像限制 | `animation/animation.ts:218`、`shared/pickers.ts:65`、`shared/menu/tree.ts:142-144` | 镜像 = CSS `scaleX(-1)`；**带文字的分类标 `noMirror: true`**，朝右时不参与随机链，手动点播仍可播但播放端强制朝左 | 低 | ★ 移植时必须把 `noMirror` 提升为**契约级闸门**（本轮已落 `mirrorAllowed`） |
| 14 | 对话语境联动动作 | `host/chat-action.ts:17-30,43-45,61` | 把可表演动作清单交给模型，指令要求回复结尾写 `[动作:名称]`；解析正则 `/\[动作[:：]\s*([^\]\n]+?)\s*\]/g`，**所有标记无条件剥离**，只采纳白名单命中 | 低 | 剥离必须无条件做，否则标记漏到用户可见文本 |
| 15 | 系统通知角色图标 | `prompts/系统通知图标 AI 生成提示词.md`（6 张） | 正方形 1:1、纯透明 PNG、无底色无边框无阴影、角色占 70~80%、呆毛与尾尖距边 ≥10%、扁平贴纸风、同色系 2~4px 描边、无文字无水印。实际产物 **192×192 RGBA** | 低 | 6 张必须成一套 |
| 16 | 余额事件动画 | `assets/config.jsonc` `events.balance` + 提示词 6 条目 | 分档公式写死：`index = p === 100 ? 5 : Math.floor(p / 20)`；六档递进（满溢→叮当→如常→数金皱眉→袋空如洗→分文不剩），**恰好用光才是最后一档** | 低 | 档位公式与数组顺序一一对应 |
| 17 | 工作状态动画 | `shared/work-status.ts:11-19`、`animation/cues.ts:41-49` | 索引即档位（thinking 0/working 1/result 2/waiting 3/success 4/error 5），**新档只可追加到末尾**；多候选播完轮换（`work-rotate`），单候选无限循环（`work-replay`） | 中 | 必须沿用「索引即档位、追加式扩展」纪律 |
| 18 | 自动与人工抠像 | `scripts/chroma_step02.py`（自动 HSV）、`scripts/pr_import_step02.py`（人工 PR） | 自动：色相 [70,170] + sat≥0.15 + val≥0.15，边界 6° 线性羽化，采样边框 10% 绿色众数作基准色。人工：PR mov → VP9 yuva420p crf32，**同名覆盖**自动结果。**本项目全部采用路线 B** | 中 | ★ 自动路线对彩色道具会误抠（蓝/白落入绿幕判定圈）→ **直接上人工路线**，自动仅作兜底 |
| 19 | 母版归一化 | `scripts/normalize_step03.py:26-33,79-107,122-133` | `CANVAS_W=2160 / CANVAS_H=1215 / TARGET_HEIGHT=900 / FEET_Y=CANVAS_H-100=1115 / FPS=24`；量首尾各 5 帧站立高度（水平中心用**非透明像素 x 的中位数**，防道具拉偏 bbox 中心），整帧缩放 + overlay 落位 | 低 | 换角色改 `TARGET_HEIGHT`；**脚底基线 = 画布高-100 必须保留 100px 底部余量** |
| 20 | 透明播放资源编码 | `scripts/encode_thumbs.py:36-42,44-73` | 母版 → **640×360**，CRF 40，24fps，yuva420p，`-b:v 0 -row-mt 1 -an`。★ **解码端必须 `-c:v libvpx-vp9`**（ffmpeg 自动选解码器会丢 alpha 变黑底），scale 后必须 `format=yuva420p` | 低 | 两条参数一个都不能少；再配 `check_alpha.py` 式 alpha 分布校验 |
| 21 | Safari HEVC Alpha | `scripts/encode_hevc_alpha.sh` + `hevc_alpha_encoder.swift` + `animation/media.ts:18-32` | ffmpeg 只解码 → BGRA 管道 → Swift `AVAssetWriter` + `hevcWithAlpha`（quality 0.75）；iOS 全浏览器判 mov，Chromium 系判 webm。★ **Safari 能解码 VP9 但会丢弃 alpha，`canPlayType` 判不出来** | 中 | Electron/Chromium 天然无此问题；移动端 Safari 才需 HEVC-alpha |
| 22 | 动画预览及资产发布 | `scripts/encode_preview_gifs.py`（220px/12fps/palettegen+paletteuse 保留 1bit alpha）+ `assets/preview/`(109 GIF) + `assets/webm/`(114 webm) | GIF 文件名用**拼音表**（110 条）便于跨平台；GIF 仅作预览，webm 才是发布格式 | 低 | 拼音映射表须随动画增删同步维护 |

---

## 6. 风险与红线

### 6.1 镜像 × 异色瞳（**最高优先级**）

- **契约已固化**：`gemini-astral.ts:40-45` 用 `z.literal` 固定 `viewerLeftEye: 'starViolet'` / `viewerRightEye: 'starlightGold'`——**互换即解析失败**，是仓内最强的角色一致性约束。
- **禁改项明文禁止**：`gemini-astral.ts:76-79` 含「不得删除、合并或镜像双丸子头」「**不得互换紫瞳与金瞳的左右方向**」。
- **但运行时镜像会直接违反它**：`patrol-controller.ts:126` 计算 `flipX`，`main.ts:1732-1734` 对 `video, canvas, img` 全部 `scaleX(-1)`。后果：紫瞳跑到右边、金瞳跑到左边，同时破坏不对称服装（披肩、发饰固定在角色左侧）。
- **当前未爆是运气**：现有 manifest 的 114 条 clip 均无 `facing` 字段 → `facing=null` → `flipX=false`。
- **本轮对策**：契约层已新增 `PetAvatarClip.mirrorAllowed`（缺省 true 保持小鲸行为不变）+ `PetActionScript.mirrorAllowed`，运行时 `applyPatrolFlip` 须读该位（**下一切片**）。

### 6.2 归一化依赖「首尾帧是站立姿态」

`normalize_step03.py:79-107` 只取首 5 帧 + 尾 0.2s 处 5 帧测站立高度。若动作尾帧非站立（睡姿循环段、蹲坐类），会被错误缩放。**未在指定文件中找到针对睡眠循环段的专门归一化逻辑**——小星睡眠三段必须单独处理。

### 6.3 VP9 alpha 解码器陷阱

`encode_thumbs.py:47-49` 与 `normalize_step03.py` 均注明「ffmpeg 自动选解码器会丢 alpha 导致黑底」。**转码链一处漏参数即黑底，肉眼难发现** → 必须照抄两条参数 + 配 alpha 分布校验。

### 6.4 Safari 丢 alpha 且 API 查不出

`animation/media.ts:1-8` 注释：「Safari 能解码 VP9 webm 却会丢弃 alpha，表现成黑底；『能解码』与『透明还在』是两件事，**后者没有 Web API 可查询**」。平台判定只能靠 UA 启发式。

### 6.5 授权边界

- 小星为**鲸屿自有原创**资产，应走 `COMMERCIAL_READY`；但 `docs/v2/CURRENT.md` 明确「未取得权利人授权，`allowCommercial/allowLivestream/allowRedistribution` 一律 false」→ **当前同样受限**，需独立商标与授权审查。
- `GeminiAstralCostumeCandidateSchema.generationInput: z.literal('text-only')`（`gemini-astral.ts:138`）——定妆候选登记**强制纯文本生成**。若图生视频链路拿第三方角色图作输入，会破坏这条已有合规约束。
- 禁改项含「不得使用 Google G 标志、官方 Gemini Logo」→ **禁止用 Gemini 官方 logo 作训练参考图/图生视频输入**。

### 6.6 性能

114 个 640×360 VP9-Alpha；`DESIGN-SYSTEM.md:27` 已提示按需加载/懒加载，但现有 `webm-renderer.ts:147-149` 是**一次性挂载即播**，无懒加载队列；`ambientLoop` 每 5s 轮询、30s 触发一次切换，持续创建新 `<video>` 元素。

### 6.7 许可移植风险

- MIT 要求「版权声明和本许可声明应包含在软件的所有副本或实质性部分中」→ 移植文件顶部须加 `// Ported from dsh-pet (MIT) — Copyright (c) 2026 PC2005-cloud`。
- `watermark_step01.py:26` / `make_mask_black.py:16` 硬编码 Windows 绝对路径与 `ffmpeg.exe` → **移植时必须改为 `shutil.which('ffmpeg')` 或环境变量**（需求书第十一节「移除 Windows .exe 固定路径依赖」正对应此项）。
- 字体授权未声明 → 改用系统字体或自购授权（鲸屿 `shared/fonts.ts` 的 `FONT_PRESETS` 白名单机制可直接复用）。

---

## 7. 本轮已落地（契约层）

新增 `packages/shared-protocol/src/animation.ts`，**12 个 Zod 契约**，已登记 `registry.ts` 并 `pnpm gen:contracts` 重生成（**111 → 123 契约 / 123 $defs** + `protocol_models.py`）：

| 契约 | 用途 |
| --- | --- |
| `PetActionKindSchema` | 动作播放类型（ONE_SHOT/LOOP/ENTER/EXIT/DIRECTIONAL/EVENT）——需求书第八节核心缺口 |
| `AnimationSegmentRoleSchema` | 持续状态分段（start/loop/end）——睡眠三段契约化 |
| `AnimationTriggerSchema` / `AnimationConditionSchema` | 触发条件（真实事件名 + 字段比较） |
| `AnimationTimelineSchema` / `AnimationKeyframeSchema` | 时间轴与关键帧（含次级运动） |
| `AnimationFacingSchema` / `AnimationRootOffsetSchema` / `AnimationMotionBoundsSchema` / `AnimationSafeMarginSchema` | 朝向 / 根位置 / 运动边界 / 安全边距 |
| `AnimationAudioPolicySchema` / `AnimationFallbackSchema` / `AnimationBudgetSchema` | 音频策略 / 回退策略 / 资源预算 |
| `PetActionScriptSchema` | **动作剧本**——需求书第六节逐项字段（22 项） |
| `MediaVideoProviderCapabilitySchema` | 视频 Provider 能力位（含 `supportsLastFrameLock` 默认 false 的诚实口径） |
| `MediaVideoJobRequestSchema` / `MediaVideoJobSnapshotSchema` | 视频生成任务（异步三段式状态机） |
| `MediaBudgetSchema` | 生成预算闸门 |
| `WebmClipInspectionSchema` | webm 质检报告（**实测 alpha，不采信生成器声明**） |

扩展既有契约（**全部向后兼容**）：

| 契约 | 扩展 | 兼容性 |
| --- | --- | --- |
| `PetAvatarClipSchema` | 增 `kind` / `segmentRole`（可选）+ `mirrorAllowed`（缺省 true） | 既有 114 条 clip 全部继续合法 |
| `PetAvatarManifestSchema` | 增 `scripts`（缺省空数组） | 既有 manifest 全部继续合法 |
| `MediaProviderCapabilitySchema` | 增 `supportsVideoGen`（缺省 false） | 既有 provider 记录继续合法 |
| `MediaJobStatusSchema` | 增 `polling` / `downloading` | 既有快照继续合法 |
| `AssetRegistryCategorySchema` | 增 `avatar_webm` | 既有类别继续合法 |

单测 `animation.spec.ts` 11 例 + `index.spec.ts` 26 例 = **37/37 通过**；`tsc --noEmit` 零错误。

**刻意未做**（下一工单）：运行时 `applyPatrolFlip` 读 `mirrorAllowed`、动作去重表、per-action 冷却、正式 `playScript()` 通道、视频生成适配器、工坊 UI 面板——这些属于 `V2-P2-11B` 及之后切片，避免单工单超 8 文件。

---

## 8. 待 Owner 决策 / 阻塞项

| 项 | 状态 | 说明 |
| --- | --- | --- |
| **114 项动作清单 V2.0 原文** | 🔴 **缺失** | 需求书第六节称「采用 Owner 已确认的清单」，但**清单本身未随需求书提供，仓内也未检索到**（`docs/v2` 检索「114」命中的都是 WebM 存量描述）。**需要 Owner 提供清单原文**才能逐项编写动作剧本 |
| **视频生成 Provider** | ⏸️ **暂缓（Owner 决策 2026-11-29）** | 需求书第九节要求核查网关真实视频能力 → **实测为零**。~~需 Owner 指定：① 走哪个已授权的官方 API；② 是否有可用凭据；③ 首期预算上限。~~ **Owner 决定「暂时先只用小鲸的角色和素材」→ 本期不生成新素材 → Provider 暂缓指定**（不再是「未指定」的阻塞态）。**若将来重启生成路线，仍需重新指定 API/凭据/预算上限** |
| 大批量资源生产闸门 | 🚫 待放行 | 114 项视频任务不得一次性提交 |
| 阶段 A 基准图 | ⏳ 可立即开工 | 正面 NEUTRAL_F / 左向 / 右向 / 背面 / 表情设定 / 睡姿 / 持物姿态 / 尺寸与脚底校准文件——纯图像，**用本机免 Key 链路 `codex-imagegen` 即可产出**，不依赖视频 Provider |
| `CharacterRegistry` 注册 | ⏳ 需资产包 | 需 WebM 资产包 + manifest |
| Gemini 名称商标审查 | ✅ **不再需要（Owner 决策 2026-11-29）** | 原为「公开发布或商用前必须完成」；**Owner 明确本项目不商用** → 该审批**不再需要**（**已决策关闭**，不再是待办）。★ 该结论**不适用于**将来若要做商用或公开发布的场景 —— 那时必须重新做 |
| 权利人授权 | ✅ **不再需要（Owner 决策 2026-11-29）** | 原为「未取得 → 三开关一律 false」；**Owner 明确本项目不商用** → 该审批**不再需要**（**已决策关闭**）。★ **但三开关仍恒为 `false`** —— 依据从「授权未取得」换成「Owner 决定不商用」，且**素材本身的 CC BY-NC-SA 4.0（禁商用）依然有效**，不得进入商业发行包 |

---

## 9. 证据等级

- `[E2E-HOST]`：`pnpm verify:gate`（8 道门禁）真实终端输出。
- `[SIMULATION]`：契约单测 37/37、`pnpm gen:contracts` 产物（123 契约 / 123 $defs）。
- `[REAL-DEVICE]`：**本轮无**。dsh-pet 素材实况为 `ffprobe` 只读探测（抽检 3 个 webm：`codec_name=vp9, 640×360, 24/1 fps, TAG:ALPHA_MODE=1`），**未对全部 114 个逐个抽帧做 alpha 直方图校验**。

---

## 10. 一手读取证据清单

**dsh-pet @ `556547af`**（`/tmp/dsh-pet-study`，只读）：
`README.md`(335)、`MAKE-YOUR-OWN-PET.md`(85)、`CONFIG.md`(135)、`FEATURES.md`(62)、`API.md`(178)、`LICENSE`(21)、
`prompts/桌面宠物 10 秒动作提示词.md`(2702)、`prompts/睡觉动作提示词.md`(57)、`prompts/系统通知图标 AI 生成提示词.md`(51)、
`dsh-pet/assets/config.jsonc`(462)、`dsh-pet/src/client/pet/animation/*`(11 文件 + 5 测试)、`card/animation-flow.ts`(203)、
`card/sleep-machine.ts`(98)、`card/lock-freeze.ts`(108)、`runtime/electron-helper/sprite/playback.js`(445)、
`dsh-pet/src/client/pet/motion/*`(12 + 测试)、`shared/pickers.ts`(111)、`shared/constants.ts`(78)、`shared/physics/*`、
`shared/work-status.ts`(43)、`scripts/*`(11 个)、`.github/workflows/hevc-alpha.yml`(136)。

**鲸屿**（只读）：`packages/pet-renderer/src/*`(21 文件)、`packages/shared-protocol/src/{index,media,gemini-astral}.ts`、
`apps/desktop-host/src/main/{media-gateway,asset-registry-v2,character-registry,character-studio-v2,audio-lease}.ts`、
`apps/desktop-host/src/renderer/pet-stage/{main,ambient-filter,idle-mix,patrol-controller,drag-throw}.ts`、
`apps/desktop-host/src/renderer/director/pet-studio/{action-player,creator-center,index}.tsx`、
`tools/scripts/gen-pet-manifest.mjs`、`packages/pet-renderer/assets/blue-whale-maid/manifest.json`、
`recon/07-pet-trio-fusion.md`(181)、`docs/v2/ROADMAP.md`、`docs/REFERENCES.md`、`docs/OPEN-SOURCE.md`。

**磁盘统计**：`find -name "*.webm"` 全仓 342（源 114 + dist 228）；`blue-whale-maid/` 115 文件（114 webm + 1 manifest）；
manifest JSON 统计 `actions`=11 / clips=37 / ambientPool=77 / 唯一 clipId=114。
---

## 11. 阶段 A 基准图产出（2026-11-28 20:05）

### 11.1 首版正面图被否并返工

首版 `baseline-neutral-front.png` 是**纯文本生成**（`codex-imagegen generate`），存在两处硬伤：

1. **未引用已批准的 rev3 锚点** → 与锚点存在漂移风险。dsh-pet 方法的第一条即「统一角色定妆图」，所有下游资产必须以同一张定妆图为参考，纯文本生成不满足该前提。
2. **腰部双星环腰扣误渲染为两枚青绿宝石**，缺紫星核与金星核 —— 直接违反「双星交轨徽记贯穿发饰/胸前/腰间/靴侧」的禁改项。

处置：改名 `baseline-neutral-front-v1-textonly.png`（sha256 `231d8118…139a`）保留作审计留痕，**不删除**；改用 `codex-imagegen edit` 以 rev3 锚点为内容参考重做，腰扣显式要求「紫星核 + 金星核 + 倾斜金色轨道环 + 极光青宝石」四要素齐备。

### 11.2 五张基准图（全部以 rev3 锚点为内容参考，1024×1536）

| 基准图 | 角色位 | sha256 | 生成耗时 | 提示词真源 |
| --- | --- | --- | --- | --- |
| `baseline-neutral-front.png` | NEUTRAL_F 正面中性 | `146ef8fb…8fec` | 43.1s | `prompt-baseline-neutral-front-edit.txt` |
| `baseline-back-view.png` | BACK 背面 | `f49ae183…` | 31.0s | `prompt-baseline-back-view.txt` |
| `baseline-right-profile.png` | SIDE_RIGHT 右侧面 | `6b777708…` | 41.4s | `prompt-baseline-right-profile.txt` |
| `baseline-expression-sheet.png` | EXPRESSION_SHEET 4×2=8 格 | `966ef463…` | 42.3s | `prompt-baseline-expression-sheet.txt` |
| `baseline-sleep-pose.png` | SLEEP 睡姿 | `9ce249fc…` | 28.1s | `prompt-baseline-sleep-pose.txt` |

### 11.3 目视逐项核验（全部通过）

| 核验项 | 正面 | 背面 | 右侧面 | 表情表 | 睡姿 |
| --- | --- | --- | --- | --- | --- |
| 异色瞳观察者左紫右金 | ✓ | n/a（无脸） | ✓（仅露角色右眼＝紫） | ✓ 8/8 格一致 | n/a（闭眼） |
| 发饰在角色左侧（正面观察者右侧） | ✓ | ✓ | ✓ | ✓ 8/8 格 | ✓ |
| 披肩在角色左肩 | ✓ | ✓（背面落图像左侧） | ✓（远端肩） | ✓ 8/8 格 | ✓ |
| 胸前双星交轨徽记完整 | ✓ | n/a | n/a | ✓ 8/8 格 | ✓ |
| 胸衣完整包覆无轮廓线 | ✓ | n/a | ✓ | ✓ 8/8 格 | ✓ |
| 腰部双星环腰扣四要素 | ✓ | n/a（背面不可见） | ✓ | n/a | ✓ |
| 全身在框内 / 尾巴在框内 | ✓ | ✓ | ✓ | n/a | ✓ |

**最强一致性证据**：表情表 8 格（平静 / 大笑 / 惊讶 / 困惑歪头 / 傲娇生气 / 害羞脸红 / 得意坏笑 / 委屈嘟嘴）**全部睁眼且异色瞳方向完全一致**。

**右侧面的方向推导**：角色右脸朝观察者时，可见的是角色**右眼** = 星辉**紫**（正面观察者视角的紫眼在侧面仍为紫）。因小星**禁镜像**，侧面视图必须实拍生成，**不得由正面镜像得出**。

### 11.4 落点量化（背景色差分法测包围盒）

| 基准图 | 左/右留白 | 上/下留白 | bbox 水平中心 | 脚底 y | 判定 |
| --- | --- | --- | --- | --- | --- |
| 正面 | 16.0% / 16.1% | 6.9% / 8.1% | **49.9%** | 91.9% | 水平居中达标；上下留白不足 10% |
| 背面 | 13.7% / 13.6% | 3.3% / 5.3% | **50.0%** | 94.7% | 水平居中达标；上下留白不足 10% |
| 右侧面 | 17.2% / 29.2% | 4.3% / 5.7% | 43.9% | 94.3% | 尾巴向背侧伸出致 bbox 偏左，**落点须按脚底接触点而非 bbox 居中** |
| 表情表 | 4.7% / 3.4% | 0.7% / 0.6% | 50.6% | 99.4% | 网格排版，铺满为预期，**不适用 10% 安全线** |
| 睡姿 | 1.8% / 2.2% | 16.8% / 16.5% | **49.7%** | 83.5% | 五张中留白最充裕 |

**处置**：顶部/底部留白 3.3%~8.1% 未达 dsh-pet 的 10% 画幅安全线，**在阶段 B 帧归一化阶段统一修正**（鲸屿版规范见 §11.5），本轮不重复造管线。

### 11.4.1 背景可抠性实测（既有管线的硬前提）

鲸屿既有 `keyWhiteBackground`（`image-pipeline.ts:41`）的判据是「近白且**各通道最大最小值差 ≤ 12**、最小值 ≥ 233」。五张基准图的背景中位色实测：

| 基准图 | 背景中位色 | min | max | 通道差 | 判定 |
| --- | --- | --- | --- | --- | --- |
| 正面中性 | (254, 247, 244) | 244 | 254 | 10 | ✅ 可抠 |
| 背面 | (254, 246, 243) | 243 | 254 | 11 | ✅ 可抠 |
| 右侧面 | (254, 246, 244) | 244 | 254 | 10 | ✅ 可抠 |
| 表情表 | (254, 246, 243) | 243 | 254 | 11 | ✅ 可抠 |
| 睡姿 | (254, 247, 243) | 243 | 254 | 11 | ✅ 可抠 |

**⚠️ 余量极薄**：通道差 10~11，阈值 12，仅余 1~2。若生成服务给出更暖的底（如 (255,245,240)，通道差 15），抠像将**整张失效**。因此：

1. 本轮五张图**已实测通过**，可直接进入既有抠像链路；
2. **阶段 B 的视频帧 / 首尾帧 / 道具帧必须把背景要求收紧为「中性冷白，各通道差 ≤ 6」**（已写入 `docs/v2/prompts/gemini-character-sheet.md` §12 构图段），否则阶段 B 会在抠像环节整批返工；
3. 阶段 B 归一化流水线必须先做**背景色检查**（采样四角中位色并判定通道差），不合格直接拒收该帧，不得静默产出带底色的透明通道。

### 11.5 「不造重复引擎」的复核结论

dsh-pet 的「固定角色大小落点」与「自动 + 人工双抠像」在鲸屿**已有同构实现**，无需移植 dsh-pet 的 `scripts/normalize_step03.py`：

| dsh-pet 方法 | 鲸屿既有实现 | 位置 |
| --- | --- | --- |
| 母版归一化（站立高度定标 + 脚底锚点 + 水平居中 + 内容不裁剪） | `planNormalize(bounds, 640, 640, 0.9, 0.97)` | `apps/desktop-host/src/main/image-pipeline.ts:111` |
| 自动抠像（不抠穿角色内部白色） | `keyWhiteBackground`（四边连通域洪水填充） | `apps/desktop-host/src/main/image-pipeline.ts:41` |
| 表情漂移防护（仅闭眼贴回） | `enforceBlinkOnlyEyes` + `eyeRegionDiff` | `apps/desktop-host/src/main/image-pipeline.ts:41` 段 |
| 完整导入链路（抠像→归一化→头像/卡片裁切） | `processImage` / `importImages` | `apps/desktop-host/src/main/creator-host.ts:167` / `:217` |

dsh-pet 的 `CANVAS_W=2160 / CANVAS_H=1215 / TARGET_HEIGHT=900 / FEET_Y=1115` 是**其 16:9 视频画布**的规格；鲸屿自有 `640×640` 舞台 + `heightRatio 0.9` + `footlineRatio 0.97`，**以鲸屿规范为准**，不照搬。

### 11.6 溯源登记

`packages/pet-renderer/assets/gemini-astral/asset-provenance.json` 新增 `animationBaselines` 数组（6 条：5 条 `approved_baseline` + 1 条 `rejected_kept_for_audit`），每条含 `filePath` / `sha256` / 尺寸 / `promptPath` / `inputRef` / 生成命令 / 量化 `layout` / 逐项 `checks` / `notes`。

### 11.7 本节证据等级

- `[REAL-DEVICE]`：五张图为本机真实图像服务产出（`codex-imagegen`），非仿真、非占位；一致性结论来自逐项目视核验。
- `[SIMULATION]`：落点量化由背景色差分法程序化测得，可复算。
- `[REAL-DEVICE]`（**未做**）：像素级 alpha 校验、帧归一化、透明编码 —— 属阶段 B，本轮未产生视频资产。
---

## 12. 运行时镜像闸门接线（V2-P2-11B，2026-11-28 20:10）

### 12.1 问题复述（§6.1 红线的落地）

§6.1 记录的最高红线在本轮**真正修掉**：运行时桌面自主巡逻用 CSS `scaleX(-1)` 镜像精灵元素，会把小星的「观察者左紫右金」异色瞳翻成「左金右紫」，同时镜像不对称服装（披肩、发饰固定在角色左侧）。既有 114 条 clip 都没有 `facing` 字段，只是**侥幸**没触发——一旦小星资产带 `facing` 并参与巡逻，破功。

dsh-pet 对应机制是 `shared/pickers.ts:65` 的 `noMirror` 布尔标（带文字的分类不参与随机链）。本仓把它提升为**身份锁级硬闸门**。

### 12.2 三级判定与 AND 语义

| 层级 | 字段 | 缺省 | 作用 |
| --- | --- | --- | --- |
| 角色级 | `PetAvatarManifest.mirrorAllowed`（本轮新增） | 视为允许 | 清单顶层一处 `false` 即禁全包镜像，**不必逐条 clip 标注** |
| 片段级 | `PetAvatarClip.mirrorAllowed`（V2-P2-11 已落） | 视为允许 | 可单独收紧某条 clip |
| 动作级 | `PetActionScript.mirrorAllowed`（V2-P2-11 已落） | `true` | 动作剧本层，`playScript()` 通道尚未接线，属后续切片 |

判定函数 `resolveMirrorAllowed(manifest, clip)`（`packages/pet-renderer/src/webm-renderer.ts`）：

```ts
if (manifest?.mirrorAllowed === false) return false;   // 角色级一票否决
if (clip?.mirrorAllowed === false) return false;       // 片段级可再收紧
return true;                                           // 缺省允许 → 既有行为不变
```

**AND 语义（任一层 false 即禁）的理由**：片段级**不能覆盖**角色级。若允许片段级解禁，则「角色级置 false + 某条 clip 误写 true」就会破功；一票否决让「漏标某条 clip」永远是安全侧。

### 12.3 落点与双保险

| 层 | 文件 | 改动 |
| --- | --- | --- |
| 契约 | `packages/shared-protocol/src/index.ts` | `PetAvatarManifestSchema` 增 `mirrorAllowed: z.boolean().optional()`（`required` 列表不变 → 向后兼容） |
| 纯函数 | `packages/pet-renderer/src/webm-renderer.ts` | 新增 `resolveMirrorAllowed()`；从包出口 `index.ts` 导出 |
| 纯逻辑 | `apps/desktop-host/src/renderer/pet-stage/patrol-controller.ts` | `PatrolStepInput` 增 `mirrorAllowed?: boolean`；**两处** `flipX` 计算（进入 walking 的那一帧 + 行走中的每帧）都乘闸门 |
| DOM | `apps/desktop-host/src/renderer/pet-stage/main.ts` | 新增 `currentMirrorAllowed()`；`applyPatrolFlip()` 改用 `effective = flip && currentMirrorAllowed()`；`patrolTick` 的 `stepPatrol` 入参传入 `mirrorAllowed` |

**双保险**：纯逻辑层（`patrol-controller`）先算出 `flipX`，DOM 层（`applyPatrolFlip`）再查一次当前 clip 与清单。任一层单独被绕过都不会导致镜像发生。

### 12.4 单测证据（`[SIMULATION]`）

| 文件 | 断言 | 结果 |
| --- | --- | --- |
| `packages/shared-protocol/src/index.spec.ts` | 既有清单缺省 `mirrorAllowed` 为 `undefined`（行为不变）；显式 `false` 锁定；非布尔值拒绝 | 38/38 |
| `packages/pet-renderer/src/webm-renderer.spec.ts` | 缺省/null/undefined 一律允许；角色级 false 一票否决（片段级 true 也无法解禁）；片段级 false 单独收紧；清单顶层 false 禁全包 | 27/27 |
| `apps/desktop-host/src/renderer/pet-stage/patrol-controller.spec.ts` | 缺省仍按 facing 计算 flipX；`mirrorAllowed=false` 时 flipX 恒 false（含进入 walking 的那一帧）；禁镜像**不影响位移与夹紧**（只锁镜像不锁巡逻） | 14/14 |

三个分包 `tsc --noEmit` 零错误；`pnpm gen:contracts` 重生成（123 契约 / 123 $defs，`PetAvatarManifest.required` 未变）。

### 12.5 遗留与诚实边界

1. **禁镜像角色必须为素材标注 `facing`**：否则 `updateFacingFromSprite` 会用巡逻方向推断气泡朝向，与角色视觉朝向不一致。小星的三视图基准图已产出（右侧面可见角色右眼＝紫），阶段 B 产帧时需逐条带 `facing`。
2. **禁镜像不等于不巡逻**：巡逻位移仍按 `moving` 帧区间推进，只是不再镜像。若素材未自带转身帧，角色会「倒着走」——这是 dsh-pet 同款设计（方向由动画自身表达），阶段 B 需产带转向的序列。
3. **动作级 `PetActionScript.mirrorAllowed` 尚未接线**：`playScript()` 通道属后续切片；届时动作级闸门与角色级总闸同为 AND 关系。
4. **`[REAL-DEVICE]` 未做**：本轮无 Electron 实机镜像截图；DOM 层断言依赖单测与代码路径审读，真机视觉验证待阶段 B 与小星资产包就位后进行。

---

## 13. 动作运行时三件套（V2-P2-11C，2026-11-28 20:25）

### 13.1 口径校准（本轮最重要的一条）

回读 dsh-pet 源码后，**上轮复评里「per-action 冷却属于 dsh-pet 方法」的说法被推翻**：

| 方法项 | dsh-pet 真相 | 鲸屿处置 |
| --- | --- | --- |
| **动作去重** | **有**：`shared/pickers.ts:10-15,31-37` 三层——① 排除当前正播名 ② 候选池被排除空时**退回原池**（宁可重复也不返回 undefined）③ 工作状态轮换也排除当前 | **移植**（TS 重写） |
| **续播决策** | **有**：`animation/cues.ts:41-67` `decideEndedCue` 纯决策，只回答「这段播完该走哪条分支」 | **移植**（按鲸屿契约重写） |
| **per-action 冷却** | **没有**：全仓唯一 cooldown 是 `client/pet/device-tilt.ts:17` 的 `SHAKE_COOLDOWN_MS`，那是**设备摇晃防抖**（与动作无关），不可当作动作冷却的移植来源 | **鲸屿自研扩展**，依据本仓契约 `PetActionScript.cooldownMs`（V2-P2-11 新增，默认 0 = 不冷却） |

另有一条**未落地**需如实标注：dsh-pet 第 10 项「真实 ended 事件」要求播放器暴露「这一段真的播完了」回调；
鲸屿 `PetAvatarRenderer.play()` 的 resolve 时机是**新画面已上屏**（零黑帧承诺），**不是播完**。
因此「播完自动续播」必须先给 renderer 补 ended 回调（结构性改动），本切片只交付**纯决策 + 触发式播放**。

### 13.2 三件套 API（`packages/pet-renderer/src/action-runtime.ts`）

| API | 语义 | 来源 |
| --- | --- | --- |
| `pickDistinct(pool, current, opts)` | 等概率去重抽：排除当前 → 排除后池空**退回原池** → 原池空返回 null | 移植 dsh-pet `pick` |
| `pickWeightedDistinct(pool, current, opts)` | 按权重去重抽；全 0 权重退回等概率（权重配错不导致完全不播） | 移植 dsh-pet `pickCategoryAction` 思想 + 鲸屿权重口径 |
| `createActionCooldownTable()` | 按动作 id 记录上次播放时刻；`now - lastPlayedAt < cooldownMs` 即冷却中；`cooldownMs=0` 永不冷却 | **鲸屿自研** |
| `decideScriptCue({script, scripts})` | 纯决策：LOOP→continue-loop / ENTER→advance 到同 actionState 的 LOOP / EVENT→同 actionState 轮换 / 其余→idle | 移植 dsh-pet `decideEndedCue` 结构 |
| `selectScript({scripts, event, now, currentScriptId, cooldown})` | 事件匹配 → 冷却过滤 → 去重 → 按 weight 抽；**多维筛空时逐级放宽**（先放宽去重 → 再放宽冷却 → 最后全量），放宽结果标 `source:'relaxed'` | 移植 dsh-pet「池空退回原池」精神 + 鲸屿多维扩展 |
| `createScriptPlayer(deps)` | 事件 → 选剧本 → 找片段（缺失走 `fallback`）→ 播放 → 记冷却；失败如实回填 `lastError` | 鲸屿通道编排 |

### 13.3 运行时接线（`pet-stage/main.ts`）

| 接线点 | 改动 | 既有行为影响 |
| --- | --- | --- |
| ambient 随机链（sprite-sheet 分支） | 先排除「上一条 clipId」与「冷却中」的，再按权重抽；候选被筛空退回全池 | 池有 77 条，去重与 60s 冷却几乎不改变现有分布，但**杜绝连续重复** |
| ambient 随机链（webm-alpha 分支） | 同上（用 `manifest.ambientPool`） | 同上 |
| `onPetBump`（真实碰撞事件） | 清单 `scripts` 非空时先问剧本通道有没有匹配 `pet_bump` 的剧本，没有则走原路径播 `clumsy_panic` | **清单没有 `scripts` 时走原路径，既有角色行为逐位不变**（小鲸现有清单 `scripts` 为空） |

**冷却窗口**：氛围链用常量 `AMBIENT_COOLDOWN_MS = 60_000`（鲸屿自研口径，dsh-pet 无此参数）；
剧本冷却用 `PetActionScript.cooldownMs`（契约字段，默认 0 = 不冷却）。

### 13.4 单测与门禁（`[SIMULATION]`）

| 文件 | 覆盖 | 结果 |
| --- | --- | --- |
| `packages/pet-renderer/src/action-runtime.spec.ts`（**新增 34 例**） | 去重三层语义与池空兜底 / 对象池 `equals` / 权重分布与全 0 权重兜底 / 冷却窗口边界与按 id 隔离与 `prune` / 七种续播 cue / `selectScript` 的事件匹配·rejected 排除·冷却过滤·逐级放宽·force·非法正则不抛错 / `ScriptPlayer` 的播放·loop 标记·fallback·失败不记冷却·纯决策 | **34/34** |
| `packages/pet-renderer` 全量 | 22 文件 | **244/244** |
| `apps/desktop-host/src/renderer/pet-stage` | 14 文件 | **138/138** |
| `pnpm typecheck`（顶层 `tsc -b`） | 按 project references 顺序构建 | 零错误 |

### 13.5 诚实边界

1. **「播完自动续播」未落地**：需 renderer 的真实 ended 回调（下一片）。本轮 `decideScriptCue` 已就位，接上 ended 即可用。
2. **冷却是自研**：没有上游可对照实现，其参数（60s / 契约 `cooldownMs`）需按小星实际动作密度再校准。
3. **剧本通道目前只有一个真实事件源**（`pet_bump`）；弹幕（`danmaku`）事件尚未直达桌宠渲染进程，需主进程侧桥接。
4. **既有角色行为不变**：小鲸清单 `scripts` 为空 → 剧本通道返回 `no-script` → 全部走原路径。
5. **`[REAL-DEVICE]` 未做**：本轮无 Electron 实机观察（氛围链去重效果、碰撞剧本触发均未真机验证）。

## 14. renderer 真实 ended 回调（V2-P2-11D，2026-11-28 20:40）

### 14.1 背景：V2-P2-11C 留下的那一条「未落地」

V2-P2-11C 交付了续播**决策**（`decideScriptCue`）与**触发**（`createScriptPlayer`），
但明确标注「播完自动续播未落地」。根因是**两套「完成」语义不一致**：

| | 触发时机 | 语义 |
| --- | --- | --- |
| dsh-pet | `video.addEventListener('ended')` | **这一段真的播完了** |
| 鲸屿（改前） | `PetAvatarRenderer.play()` 的 resolve | **新画面已上屏**（零黑帧承诺） |

鲸屿的 resolve 早于播完，因此**拿不到「播完」这一刻**——
若强行用 resolve 当「播完」，会把「切上屏」误判成「播完」，导致一段刚起步就被续播打断。
本切片把「播完」下沉为**句柄层的真实结束信号**，而不是拿现有 resolve 凑数。

### 14.2 真实结束信号：两个渲染器各有各的物理事实

| 渲染器 | 底层 | 真实结束信号 | 不用什么 |
| --- | --- | --- | --- |
| `WebmVideoRenderer` | HTMLVideoElement | DOM 原生 `ended` 事件（`el.addEventListener('ended', handler, { once: true })`） | **不用定时器猜时长**、不用 `duration` 估算 |
| `SpritesheetRenderer` | Canvas 精灵图 | **末帧到达**（`CanvasSpriteSurface` 的 rAF 循环走到最后一帧时触发一次） | 不用帧数×帧率反推时间轴 |
| `PoseSkinRenderer` | 静态 `<img>` | **无**——静态姿势没有播放过程，给的是**诚实空实现**，永不上报结束信号 | — |

★ 这一条是本切片的核心纪律：**「播完」必须是播放器的真实结束信号**，
任何「按时长猜」的近似都会在低帧率机器、后台标签页、省电模式下降级成随机切段。

### 14.3 三条次序纪律（移植 dsh-pet `animation/animation.ts:232-260`）

dsh-pet 的三条纪律来自它的双 `<video>` 交叉淡入实现；鲸屿同样有「前台/退场」两态，
故**纪律整体移植**，但**纪律的落点从「DOM 原生 ended」改为「句柄层真实结束信号」**：

| 纪律 | dsh-pet 落点 | 鲸屿落点（`packages/pet-renderer/src/ended.ts`） |
| --- | --- | --- |
| ① **只认前台元素** | 退场元素的残留 ended 会掐断当前动画 → 丢弃 | `isFront(handle)` 判据：`this.active === handle`，否则丢弃 |
| ② **回执先于任何 return** | 先上报再走后续分支 | `bind()` 的回调里，过滤通过后**立即**遍历订阅者上报 |
| ③ **世代号丢弃迟到事件** | 角色切换/清单重载后旧元素回调无效 | `isCurrentEpoch()` 判据：绑定期的 `epoch === 当前 loadEpoch`，否则丢弃 |

新增的**第四条（鲸屿自研）**：单个订阅者抛错**不得**影响其他订阅者、也**不得**打断播放链路
（`try/catch` 包住每个订阅者调用）。

### 14.4 API 变更（全部向后兼容）

| 位置 | 变更 | 兼容性 |
| --- | --- | --- |
| `packages/pet-renderer/src/types.ts` | `VideoHandle` 增**可选** `onEnded?(handler)`；`PetAvatarRenderer` 增**可选** `onEnded?(handler)` | 宿主未提供该能力 → 渲染器降级为「不触发任何续播」，既有宿主实现不需要改 |
| `packages/pet-renderer/src/ended.ts`（**新增**） | `createEndedDispatcher()`：`subscribe / bind / clear / size` | 渲染包内部件，无 DOM 依赖 |
| `packages/pet-renderer/src/action-runtime.ts` | `createScriptPlayer` 增 `playById(scriptId)` / `replayCurrent()` / `currentScript()`；新增 `handleScriptEnded(deps)` | 纯增量，`trigger()` 行为逐位不变 |
| `packages/pet-renderer/src/index.ts` | 导出 `createEndedDispatcher` 与新增 API | 纯增量 |

### 14.5 续播执行：决策与执行分离

`handleScriptEnded` 是**鲸屿编排层**（dsh-pet 的对应逻辑在 `animation.ts` 里直接操作 DOM，
不在本包职责内，**不得声称移植**）：

| cue | 执行 | 备注 |
| --- | --- | --- |
| `advance` / `fallback` | `player.playById(cue.scriptId)` | **不经过**事件匹配／冷却过滤／去重——续播是上一段的既定后继，不是新的随机选择 |
| `continue-loop` | `player.replayCurrent()` | LOOP 段意外结束就继续循环 |
| `idle` | 宿主回调 `safePlayAction('idle')` | DOM 动作留在宿主，渲染包保持无 DOM 依赖 |
| `ignore` / `random` | 不动作 | |
| 目标接不上（缺片段等） | 返回 `none` | **如实报告未接上，不谎报已推进** |

### 14.6 宿主接线（`pet-stage/main.ts`）

1. `videoFactory` 注入 `onEnded(handler)` → DOM 原生 `ended` 事件。
2. 新增 `activeScriptId`：**只有剧本片段播完才触发续播**；
   `playAmbientClip`（氛围链）会把它置 `null` → **氛围动画播完不得误拉起剧本**。
3. `subscribeRendererEnded()` 在角色切换（`loadCharacterManifest`）后**重新订阅**
   （旧渲染器 `dispose()` 时 `ended.clear()` 清空订阅）。
4. `pose-skin` 渲染器给的是**诚实空实现**（静态姿势无播放过程，永不上报结束信号）。

### 14.7 单测与门禁（`[SIMULATION]`）

| 文件 | 本轮新增 | 覆盖 |
| --- | --- | --- |
| `packages/pet-renderer/src/ended.spec.ts`（**新增文件**） | **10 例** | 一次性上报 / 循环不绑定 / 无 `onEnded` 能力安全降级 / 纪律① 只认前台 / 纪律② 回执先于 return / 纪律③ 世代号丢弃迟到 / 订阅者抛错隔离 / `clear` 后不报 / `size` 观测 / 多句柄独立绑定 |
| `packages/pet-renderer/src/webm-renderer.spec.ts` | **6 例** | 一次性片段上报 / 循环片段不绑定 / 退场残留丢弃 / dispose 后迟到丢弃 / `playClip` 路径同样绑定 / 未订阅时不抛错 |
| `packages/pet-renderer/src/spritesheet-renderer.spec.ts` | **4 例** | 末帧到达上报 / 退场残留丢弃 / dispose 后迟到丢弃 / 循环片段不绑定 |
| `packages/pet-renderer/src/action-runtime.spec.ts` | **11 例** | `playById`（绕过事件匹配·id 不存在·无清单）/ `replayCurrent`（无当前·重播）/ `currentScript` / `handleScriptEnded` 六分支（含「氛围片段不续播」「目标接不上如实报 none」） |
| `packages/pet-renderer` 全量 | — | **306/306**（24 文件） |
| `apps/desktop-host/src/renderer/pet-stage` | — | **138/138**（14 文件） |
| `pnpm typecheck`（顶层 `tsc -b`） | — | 零错误 |

### 14.8 诚实边界

1. **`[REAL-DEVICE]` 未做**：本轮止于「代码 + 单测 + 沙盒」层级。真实 WebM 的 DOM `ended` 事件
   与 sprite 末帧到达，**必须**在 Electron 实机跑通后才算验收——单测里的 `emitEnded()` 是替身。
2. **执行壳是鲸屿编排层**：`handleScriptEnded`（决策→执行的映射）属鲸屿自研；
   移植的是**决策**（`decideScriptCue`）与**三条次序纪律**。
3. **剧本通道仍只有一个真实事件源**（`pet_bump`）：弹幕（`danmaku`）尚未直达渲染进程，
   需主进程侧桥接——**桥接到位后 `danmaku` 剧本才能真正走完「触发→播完→续播」全链路**。
4. **清单 `scripts` 为空时既有角色行为逐位不变**（小鲸现有清单 `scripts` 为空 → 剧本通道返回 `no-script`）。
5. **`ended` 的重复触发由句柄语义保证**（DOM `{ once: true }` / sprite 末帧触发后置 `null`），
   分发器本身**不做去重**——若未来新增第三种渲染器，需自行保证「一次播放只报一次」。

## 15. REAL-DEVICE 验收：真实结束信号（2026-11-28 20:55）

### 15.1 为什么必须做真机验收

V2-P2-11D 的单测里，结束信号是**替身**（`FakeVideo.emitEnded()` / `emitEnded(src)`）。
替身只能证明「分发器的纪律逻辑对」，**不能证明**：

- Chromium 真的会在 VP9-alpha 资产播完后派发 DOM `ended`；
- sprite-sheet 的 rAF 真的能推进到末帧（窗口不可见时 rAF 被节流 → 末帧永不到达）；
- 应用真实的 `renderer.play` → `ended.bind` → 三条次序纪律 → 宿主订阅这条链路是通的。

所以本节用**真实 Electron + 真实资产**把这条链路走一遍。

### 15.2 验收装置

| 组件 | 做法 |
| --- | --- |
| 新增 E2E | `apps/desktop-host/e2e/pet-stage-ended.e2e.spec.ts`（`[REAL-DEVICE]`） |
| 探针 | `apps/desktop-host/src/renderer/pet-stage/main.ts`：模块级 `endedProbeLog` 在**宿主订阅回调**里记录渲染器真实上报的结束信号；仅在 `PET_STAGE_E2E=1` 的 testMode 下经 `__petStageTest.endedEvents() / resetEndedEvents()` 暴露，**线上不改变任何行为**；只保留最近 64 条防长跑增长 |
| 触发条件 | 真实资产本身多为 `loop:true`（循环片段没有「播完」语义，渲染器按纪律不绑定结束信号）→ 验收角色用**一次性自定义角色**（写进 e2e-profile 的 `pet-characters/`），其 clip 显式 `loop:false` |
| 真实 WebM | `packages/pet-renderer/assets/blue-whale-maid/待机呼吸休闲.webm`（VP9-alpha，640×360，24fps，**10.042s**；**已入库** 115 个文件） |
| 真实精灵图 | `assets/pet-packs/aboutme-pets/pets/gemini/spritesheet/优雅猫耳娘舞.webp`（**5120×5400 = 8 列 × 15 行 = 120 帧 @12fps = 10s 媒体时长**；内嵌真实帧元数据，因 sprite-sheet 走 `file://` 协议、fetch 侧车 JSON 会被 CORS 拦） |
| 加速 | 两段都用 `playbackRate: 4`（契约上限），把等待从 10s 压到 ~2.5s——**仍是真实播放**，不是定时器模拟 |
| 窗口可见 | 精灵图靠 `requestAnimationFrame` 推进帧；窗口不可见时 rAF 被浏览器节流 → 末帧永不到达。桌宠实机常驻桌面可见，E2E 显式 `showInactive()` 保证（只影响测试环境） |

### 15.3 实测结果（真实 Electron + 真实资产）

| 项 | 断言 | 结果 |
| --- | --- | --- |
| WebM：DOM 原生 `ended` | 渲染器上报 `kind='webm'`、`action='idle'`、耗时 >1.8s（真实 10.04s / 4 倍速 ≈ 2.5s） | ✅ |
| WebM：DOM 侧独立佐证 | `video.ended === true`、`videoWidth > 0`、`readyState >= 2`、`loop === false` | ✅ |
| sprite：末帧到达 | 渲染器上报 `kind='sprite'`、耗时 >1.8s（120 帧 @12fps / 4 倍速 ≈ 2.5s） | ✅ |
| sprite：舞台真实画布 | `#stage canvas` 存在且为 640×360 | ✅ |
| 复跑稳定性 | 连跑 3 次（含首次） | ✅ **3/3 全绿，无抖动** |

### 15.4 反向对照（证明测试不是空断言）

一次通过不等于测试有效。本轮**故意打断两条链路**各跑一次：

| 对照 | 打断方式 | 预期 | 实测 |
| --- | --- | --- | --- |
| WebM | `webm-renderer.ts` 的 `ended.bind` 强制按 `loop:true` 绑定（循环片段不绑定结束信号） | WebM 用例失败 | ✅ 失败：`未观察到 webm 的真实结束信号；已观察到：[]` |
| sprite | `CanvasSpriteSurface` 的末帧阈值改成 `frameCount + 1`（永不命中） | sprite 用例失败 | ✅ 失败：`未观察到 sprite 的真实结束信号；已观察到：[]` |

还原后复跑 **3/3 全绿**。→ 两条用例确实在观测**真实链路**，不是恒真断言。

### 15.5 CI 接线与诚实跳过

- 已把 `apps/desktop-host/e2e/pet-stage-ended.e2e.spec.ts` 加入 `.github/workflows/ci.yml` 的
  macOS Electron E2E 列表。
- **WebM 资产已入库** → CI 干净 checkout 可跑。
- **精灵图素材 `assets/pet-packs/*` 是 gitignored 的本地随包素材（2GB）** → CI 干净 checkout 没有 →
  该用例 `it.skipIf(!HAS_REAL_SPRITE)` **诚实跳过**并说明原因，**不假装通过**。
  （已实测：把路径指向不存在文件 → `1 passed | 1 skipped`。）

### 15.6 诚实边界（本节**没有**证明的）

1. **剧本三段接力仍未真机验证**：需要带 `scripts`（睡眠 start/loop/end）的清单就位，
   才能确认「ENTER 段播完自动接 LOOP 段、LOOP 段播完自动重播、ONE_SHOT 段播完回 idle」。
   本轮只证明了**结束信号本身**真实可达与可上报，**没有**证明续播决策在全链路上正确。
2. **本轮验证的是「结束信号可达」，不是「结束信号被正确消费」**：续播决策（`decideScriptCue`）
   与执行（`handleScriptEnded`）的**单测**已覆盖，但**真机上的续播**未验（同一原因：缺带 `scripts` 的清单）。
3. **「退场片段的残留事件不会误切当前动画」未做真机专项**：该条由单测（纪律①）与本轮的
   真实信号共同支撑，但没有专门的实机「中途切片段」脚本。
4. **素材许可未变**：WebM 与精灵图均为 **CC BY-NC-SA 4.0**，仅本地开发测试，**禁止商用**；
   本轮只是**读取播放**既有资产，未新增任何素材分发。



## 16. 睡眠三段清单与全链路 REAL-DEVICE 验收（V2-P2-11E，2026-11-28 21:30）

### 16.1 上一轮留下的诚实缺口

V2-P2-11D 在 §15.6 明确留了三条未证事项，第一条即：

> **剧本三段接力仍未真机验证**——需要带 `scripts`（睡眠 start/loop/end）的清单就位……本轮只证明了**结束信号本身**真实可达与可上报，**没有**证明续播决策在全链路上正确。

根因不是「没写代码」，而是**仓内没有任何带 `scripts` 的清单**——三段剧本根本不存在，
`decideScriptCue` 的 ENTER → advance 分支永远走不到。

本切片补上这条缺口：**先让生成器产出带三段剧本的真实清单，再用真实 Electron 把
「触发 → 播完 → 续播 → 播完 → 回 idle」整条链走一遍**。

### 16.2 为什么三段不能靠「三个独立 actionState」

`PetActionState` 是**固定枚举**（idle / walk / eat_rice / happy_maid / thinking_tail_wag /
rage_spray / clumsy_panic / game_focus / sing_stage / hungry_lazy / sleep_mute），
不是可扩展的字符串集合；且 `decideScriptCue` 的 ENTER → advance 接力判据是
「**同 actionState** 的 LOOP 剧本」——三段必须落在**同一个语义槽位**里。

故本切片引入**正交维度** `segmentRole`（start / loop / end）：

| 层 | 字段 | 作用 |
| --- | --- | --- |
| 契约 | `PetActionScript.segmentRole?`（**可选**，本切片新增） | 剧本声明「我是哪一段」 |
| 契约 | `PetAvatarClip.segmentRole?`（可选，V2-P2-11 既有） | 片段声明「我是哪一段」 |
| 运行时 | `clipOf()` 按剧本段位**精确命中**槽位内片段 | 缺省（剧本无 segmentRole）→ 取槽位首个，**既有行为逐位不变** |

### 16.3 槽位布局与权重：旧路径必须不受影响

`tools/scripts/gen-pet-manifest.mjs` 把三段放进同一个 `sleep_mute` 槽位：

| 段位 | clip | loop | weight | 剧本 kind | 剧本 trigger |
| --- | --- | --- | --- | --- | --- |
| loop | 睡觉-循环 | true | **1** | LOOP | sleep_loop |
| start | 睡觉-开始 | false | **0** | ENTER | sleep_enter |
| end | 睡觉-起来 | false | **0** | EXIT | sleep_exit |

- ★ **loop 段排槽位首位且 weight=1** → 槽位加权随机**恒命中它** → 旧路径
  `renderer.play('sleep_mute')`（氛围链 / 巡逻 / 预览）行为**逐位不变**；
- ★ start/end 段 **weight=0** → 不参与槽位随机，只由**剧本通道**按段位精确选中；
- ★ start/end 段同时**退出 ambientPool**。此前生成器把两段塞进 ambientPool 且 **weight=0**
  → **永不播放**（这正是「三段接力契约未闭环」的根因）；留在 ambientPool 还会让
  「假入睡」片段在空闲链里随机插播，与三段接力打架。

清单规模：114 素材 → **11 语义槽位 / 39 clips + ambientPool 75 条 + scripts 3 条**。

### 16.4 宿主接线（移植语义逐条标注）

| 环节 | 做法 | 来源 |
| --- | --- | --- |
| 三段接力骨架 | start 一次性播完 → 自动接 loop → 醒来播 end 一次性 → 播完交回 idle | **移植** dsh-pet `client/pet/card/sleep-machine.ts` 的**方法结构**（MIT）；本切片为**按本仓契约重写**，非整段复制 |
| 「入睡被打断不播 end」 | 醒来时若当前剧本仍是 ENTER 段 → 直接回 idle，**不播起来段** | **移植** dsh-pet 同一文件 `apply(sleeping=false)` 的语义 |
| 触发事件名 | `sleep_enter` / `sleep_exit`（真实软件事件名，非剧情描述） | 鲸屿约定 |
| 无剧本时回落 | 清单 `scripts` 为空 → 走既有旧路径（过渡片段 → sleep_mute 槽位） | 鲸屿自研（保证既有角色逐位不变） |
| 片段归属槽位 | `playClip(clip, action)` 把片段归属到语义槽位 | 鲸屿自研（否则 `activeAction` 滞留旧值，醒来后 `safePlayAction('idle')` 被「同动作短路」吃掉 → 舞台卡在末帧回不到 idle） |
| 剧本独占舞台 | 剧本段播放期间氛围链不抢台；剧本接管舞台时取消待播的氛围回落计时器 | 鲸屿自研 |
| 陈旧剧本上下文清理 | 入睡被打断时清掉 ENTER 剧本上下文 | 鲸屿自研（否则陈旧 ENTER 剧本会在下一次「任意片段播完」时误推进到 LOOP，把**清醒**的桌宠拉进睡眠循环） |

### 16.5 REAL-DEVICE 验收装置

| 组件 | 做法 |
| --- | --- |
| 新增 E2E | `apps/desktop-host/e2e/pet-stage-sleep-chain.e2e.spec.ts`（`[REAL-DEVICE]`），3 条用例 |
| 清单 | **内置角色 blue-whale-maid 的真实清单**（生成器产物，含三段剧本），非手搓 |
| 素材 | 真实 VP9-alpha WebM：`睡觉-开始.webm` / `睡觉-循环.webm` / `睡觉-起来.webm`，**各 10.042s**（ffprobe 实测），**已入库**（CI 干净 checkout 可跑） |
| 入口 | 真实用户入口 `__petStageTest.toggleSleep()` → `toggleSleep()` / `wakeUp()`（不是直接调内部函数） |
| 断言对象 | **读舞台上真实 `<video src>`**（不是读内部状态冒充）——从 DOM 看「屏幕上到底是哪段素材」 |
| 结束信号 | 复用 V2-P2-11D 的 `endedEvents()` 探针（渲染器真实上报，非定时器估算） |
| 播放速度 | **保持 1×**——不为了缩短验收时间而失真，「播完」必须是真实媒体时长（单段 ≈10.04s，两段 ≈20s） |

### 16.6 实测结果（真实 Electron + 真实资产 + 真实清单）

| 环 | 断言 | 结果 |
| --- | --- | --- |
| ① 入睡 | `toggleSleep()` → `sleepState()===true` → 舞台 `<video src>` 切到「睡觉-开始」 | ✅ |
| ② 开始段播完 | 渲染器上报 `kind='webm'`，耗时 **> 8.5s**（真实媒体 10.042s） | ✅ |
| ③ 自动续播 | 无任何外部调用，舞台自动切到「睡觉-循环」，睡眠态仍为 true | ✅ |
| ④ 醒来 | 再次 `toggleSleep()` → `sleepState()===false` → 舞台切到「睡觉-起来」 | ✅ |
| ⑤ 起来段播完 | 第二次真实 `ended`，耗时 **> 8.5s** | ✅ |
| ⑥ 回 idle | 舞台自动切回 idle 片段「待机呼吸休闲」 | ✅ |
| 稳定性 | 整文件复跑 | ✅ **3/3 全绿**（49.08s） |

### 16.7 反向对照（证明断言非空）

一次通过不等于测试有效。本轮**故意破坏清单两处**，各跑一次：

| 对照 | 打断方式 | 预期 | 实测 |
| --- | --- | --- | --- |
| ① 段位选择层 | 探针清单里**删掉三段剧本的 `segmentRole`** → 运行时只能取槽位首个片段 | 起手段不可达：舞台落「睡觉-循环」而非「睡觉-开始」 | ✅ 符合预期（「睡觉-开始」4s 窗口内**未出现**，随后出现「睡觉-循环」） |
| ② 接力决策层 | 探针清单里把入睡剧本 `kind` 改成 `ONE_SHOT` → 播完没有 ENTER→LOOP 接力决策 | 起手段**照播**，但播完**不接**循环段，而是回 idle | ✅ 符合预期（「睡觉-循环」4s 窗口内**未出现**，随后出现 idle 片段） |

→ 两道对照分别命中「**选段**」与「**接力**」两个环节，证明主链路的 6 个断言确实在观测
真实链路，不是恒真断言。

### 16.8 CI 接线

已把 `apps/desktop-host/e2e/pet-stage-sleep-chain.e2e.spec.ts` 加入 `.github/workflows/ci.yml`
的 macOS Electron E2E 列表。三段 WebM **已入库** → CI 干净 checkout **可跑**（无 gitignored 素材依赖）。

### 16.9 诚实边界（本节**没有**证明的）

1. **只验了「睡眠三段」这一条链路**：剧本通道目前只有 `sleep_enter` / `sleep_exit`
   两个真实事件源；**弹幕事件仍未直达渲染进程**（需主进程桥接）→ 弹幕触发的剧本接力**未验**。
2. **只用了内置角色 blue-whale-maid 的清单**：**小星（Gemini 娘）自己的资产包尚未产出**，
   故「小星清单带三段剧本」的形态**未真机验证**——本切片证明的是**机制**成立，
   不是**小星素材**就绪。
3. **视觉质量未评**：本切片只验「播哪段 / 何时接力」，**没有**做「三段衔接是否自然、
   是否穿帮」的观感评估（那需要人工看片）。
4. **「入睡被打断不播 end」这条移植语义只有代码路径与单测**，**未做真机专项**
   （打断窗口要在 10s 内命中，E2E 里未单独安排该场景）。
5. **素材许可未变**：三段 WebM 均为 dsh-pet 的 **CC BY-NC-SA 4.0** 素材（仅本地开发测试，
   **禁止商用**）；本轮只是**读取播放**既有资产，未新增任何素材分发。
6. **🔴 仍阻塞**：114 项动作清单 V2.0 原文缺失、视频生成 Provider 未指定。


## 17. 小星 114 项动作清单 V2.0 起草（V2-P2-11F，2026-11-28 22:10）

### 17.1 缺口与处置

需求书第六节称「采用 Owner 已确认的小星 114 项动作清单 V2.0」，但**那份原文始终未随附**，
仓内检索不到 → 114 项动作无法逐项编写，视频生产也没有验收基准。

Owner 于 2026-11-28 22:08 指示：「请提供 114 项动作清单 V2.0 原文，以锁定下一批小星动画的生成范围与验收基准」
→ 本节即该交付的证据。

### 17.2 取源：不凭空编 114 个动作

「114」这个数字在仓内有确切出处：`packages/pet-renderer/assets/blue-whale-maid/` 下 **114 份真实 WebM**
（VP9-alpha，640×360，24fps，10.042s），在生成器产出的 `manifest.json` 里被分成
**11 语义槽位 / 39 片段** + **ambientPool 75 条**。

因此本清单的取源是：

| 层 | 取自 | 改写 |
| --- | --- | --- |
| **动作语义**（演什么） | 仓内 114 份存量资产的既有语义 | **沿用**——可对照、可继承节奏、可验证一一对应 |
| **槽位 / 分类归属** | 同上（39 / 75） | **沿用**——保证与运行时结构同构 |
| **呈现**（怎么演） | — | **全部改写为小星**：猫耳 / 猫尾 / 双丸子头 / 星空魔法少女 / 双星交轨徽记 / 异色瞳 |
| **验收基准** | dsh-pet 母版规范 + 鲸屿 `planNormalize` | 写死为可机检项 + 人检项 |

★ **不引用任何大肥鱼外观 / 站姿 / 睡姿描述**：其素材为 CC BY-NC-SA 4.0，且描述对象是另一个角色，
提示词正文必须重写（§2.2 的红线之一）。

### 17.3 契约与产物

| 项 | 落点 |
| --- | --- |
| 生成器 | `tools/scripts/gen-xiaoxing-action-list.mjs`（新增，`pnpm gen:xiaoxing-action-list`） |
| 清单 SSOT | `packages/pet-renderer/assets/gemini-astral/action-list-v2.json`（114 条，机器可读） |
| 评审稿 | `docs/v2/evidence/V2-P2-11-xiaoxing-action-list-v2.md`（人可读，含两张全表） |
| 单测 | `packages/pet-renderer/src/xiaoxing-action-list.spec.ts`（**8 例**，把硬不变量锁进 CI） |

★ **未新增共享协议契约**：清单字段直接复用既有 `PetActionKindSchema` / `PetActionStateSchema`
（kind 与语义槽位合法性由生成器与单测用真实契约校验），避免为一次性文档另立契约面。

### 17.4 生成器强校验（任一不满足即抛错，产物必须过校验才落盘）

1. 条目 **114**（槽位 39 + 氛围 75），actionId 唯一；
2. 与仓内 114 份真实资产**严格同集**：漏一条 / 多一条 / 重复 → 抛错；
3. 归属一致（清单说 slot，仓内是 ambient → 抛错）；
4. `kind` 与语义槽位过**真实契约**（`PetActionKindSchema` / `PetActionStateSchema`）；
5. 仓内已声明 kind 的片段（如睡眠三段）**kind 必须一致**（防语义漂移）；
6. 触发事件必须在**真实软件事件词表**内（不是剧情描述）；
7. 道具 ≤ 2 件（道具是五个允许变化的维度之一）；
8. 禁镜像：114/114 `mirrorAllowed: false`。

★ 生成器**当场抓到了自己的两个 bug**：氛围行缺 `kind` 字段、循环段触发事件误写 `sleep_enter`
（应为 `sleep_loop`）→ 均由上述校验发现并修正，这正是「把不变量写进校验器」的价值。

### 17.5 全局基线（每条动作默认全项适用）

- **生成硬参数**：播放 640×360 @24fps / 10.042s；母版 2160×1215 + 10% 安全线；
  归一化身高 90% + `footlineRatio` 0.97 + 水平居中（与仓内 `image-pipeline.ts` 一致，非新发明）；
  编码 WebM / VP9 / `ALPHA_MODE=1`。
- **身份锁禁改项 6 条**：异色瞳观察者左紫右金不可互换／双丸子头+猫耳+猫尾、发饰在角色左侧／
  披肩固定左肩／双星交轨徽记贯穿发饰-胸前-腰间-靴侧／胸衣完整包覆不画轮廓线／
  裙腰在肚脐正下方一点点。
- **验收基准 9 条**：机检（画幅帧率时长、**Alpha 真值**实测不采信生成器声明、黑帧 ≤1%、
  脚底基线偏差 ≤8px、水平居中 ≤2%、禁镜像、Loop 段首尾像素级一致）+ 人检（身份锁逐项、表演可读）。
- **生成红线 4 条**：纯文本生成（不得以任何第三方角色图为输入）／单张输入只许 rev3 锚点或五张阶段 A 基准图／
  提示词正文必须重写／批量提交前须有预算闸门与授权凭据。

### 17.6 批次建议（先证明管线，再铺量）

| 批次 | 条数 | 内容 | 目的 |
| --- | --- | --- | --- |
| B0-管线验证 | 5 | 睡觉-开始 / 睡觉-循环 / 睡觉-起来 / 待机呼吸休闲 / 写代码 | 打通「生成 → 归一化 → 编码 → 清单 → 真机」全链 |
| B1-核心槽位 | 34 | 其余槽位动作 | 11 语义槽位齐备 |
| B2-高频氛围 | 30 | 点击回应五档 / 工作状态六档 / 碎碎念三档 + 高频互动 | 覆盖日常可见面 |
| B3-长尾氛围 | 35 | 其余氛围动作 | 补齐随机链丰富度 |
| B4-节庆 | 10 | 时节类动作 | 按日历投放，不与常驻包同时上线 |

### 17.7 需 Owner 逐项确认的 19 项

改名与**角色专属替换**集中在 §5 的评审稿表格里，其中 4 项是大肥鱼专属动作的必然替换：
「用鲸鱼尾巴拍打地面 → 用猫尾拍打地面」、「蓝鲸现世 → 双子星灵现世」、
「鲸鱼吐泡泡特效 → 星辰吐泡泡特效」、「变鸽子 → 化作星鸽」。

### 17.8 诚实边界（本节**没有**做的）

1. **本稿未经 Owner 确认**——状态标为 `DRAFT_AWAITING_OWNER_RATIFICATION`，是评审稿不是冻结基线；
   Owner 逐项过一遍（或直接改 JSON 的 `displayName` / `staging`）后即可冻结。
2. **小星 114 份资产仍不存在**——本稿锁的是**范围与基准**，不是产物；视频 Provider 未指定，
   在指定前不得批量消耗付费额度。
3. **动作个性沿用存量语义**——意味着小星的动作**个性**尚未重新设计；§5 的替换项即是重设计的入口。
4. **「表演要点」是导演提示、不是已验证镜头**——真机观感（衔接是否自然、是否穿帮）**未评**，需人类看片。
5. **事件接线只标现状**——除 `pet_bump` / `sleep_enter` / `sleep_loop` / `sleep_exit` 外，
   其余剧本触发事件**当前仍走宿主侧情绪映射**，需主进程桥接后才能驱动剧本通道。
6. **🔴 仍阻塞**：视频生成 Provider 未指定（已授权 API + 凭据 + 首期预算上限）。

---

## ★ Owner 决策记录（2026-11-29 · V2-P2-11Y 落档）

Owner 原话：「**都按照你的建议继续，权利人授权 + Gemini 名称商标审查不需要，我这个不商用，
本地生成路线不立项，暂时先只用小鲸的角色和素材**」。

| 项 | 原状态 | 决策后 |
| --- | --- | --- |
| 权利人授权 | ⏳ 未取得 | **不再需要**（不商用）→ **已决策关闭** |
| Gemini 名称商标审查 | ⏳ 未做 | **不再需要**（不商用）→ **已决策关闭** |
| 本地生成路线（MLX / ComfyUI） | 未立项 | **不立项** |
| 视频生成 Provider + 首期预算上限 | 🔴 BLOCKED / 未指定 | **暂缓**（本期不生成新素材，只用小鲸现有 114 份 WebM） |
| Gemini 娘线（11F/11I/11M/11N/11O/11P/11Q/11R） | 已实现·暂缓 | **维持暂缓**（Owner 确认「暂时先只用小鲸」） |

★ **三开关仍恒为 `false`** —— 但**依据变了**：以前是「审批未做所以 false」（待办未完成），
现在是「**Owner 明确决定不商用，所以 false 是正确且终局的状态**」（已决策关闭）。

★ **素材许可没有变**：随包小鲸是 **CC BY-NC-SA 4.0（禁商用）**。
Owner 不商用 = 该约束**恰好被接受**，**不是该约束消失了**。
**任何进入商业发行包的动作仍被素材许可挡住。**

**留痕与回退**：本小节是「改既有决策」的留档（AGENTS.md §2.4）。
**回退成本**：若 Owner 将来决定商用/公开发布 → 需**重新**取得权利人授权 + 做 Gemini 名称商标审查 +
重新指定视频 Provider 与预算上限；台账的三开关仍需**人工**在 UI 上逐项填写（契约层默认全 false、不提供一键放开）。
