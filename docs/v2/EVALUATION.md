> 2026-11-29 15:0x **V2-P2-11Y（`IMPLEMENTED_UNVERIFIED`）**：花活真的会发生。**做对的地方**：① **★ 开工先查「11X 到底有没有真的接上模型」** —— 这一查就查出 **11X 的提示词引导接在死字段上**（`systemPromptTemplate` 无生产消费方），模型从没收到过引导 → 11X 的入口**实际是哑的**；若不查，11Y 就会在「以为引导已生效」的基础上继续加节流，**在一个哑入口上继续装修**；② **★ 把「怎么写标记 + 有哪些类别 + 你刚做过什么」一次性喂给模型**（治本）而不是只在程序侧硬拦 —— 模型知道刚做过就自然少写，**这比任何节流规则都更接近「让角色真的活着」**；③ **★ 诊断通道返回「真正传给 llm-planner 的那一份」而不是「新写一份给测试看」** —— 后者会制造「测试过了但生产没接」的第二个假象；④ **★ 查到偶发失败时没有停在「加了等待仍偶发」** —— 先猜「manifest 未就绪」→ 加等待仍偶发 → 加诊断后偶发**消失**（诊断改变时序）→ 于是**改为读实现**，这才挖到 `playClip` 的静默丢弃；⑤ **★ 反向对照两次纠正了自己的方向** —— 第一次只改了「残留复位」没拆「队列」→ 3/3 全绿、差点得出「修复无效」；改为**完全还原**后，单测 2 例失败 + E2E 复现偶发 1/3 → 才算真的证明；⑥ **★ 顺手补可观测位**（`dataset.petCharacterId`）把「窗口当前是谁」变成可见事实，顺带让测试不再依赖脆弱时序；⑦ **改既有语义按 §2.4 留痕**（11W 证据写「复评记录」，给出回退成本，并标明待 Owner 追认）。**如实承认的不足**：① **★ 「模型是否真的会写标记」仍未验** —— 11Y 只把哑入口变成通电入口，**不等于已观察到模型写字**，真实 LLM + 真实游戏回合仍缺；② **★ 「角色切换后 manifest 未就绪」的**产品侧**缺陷未修** —— 只做了可观测位与测试加固，真实场景下「切完立刻预览」仍可能播到旧角色片段；③ **★ 120s 阈值是我定的默认值**，未经 Owner 手感评估；④ **★ 引导文案措辞未经真实 LLM 验证**；⑤ **花活仍只在模型回合发生**（桌宠没有独立主脑）；⑥ **「模型回合之外主动花活」未另立工单** —— 查证后判定已由 11V 空闲链覆盖，再立项会语义重复；⑦ **主人强制命令仍不触发**；⑧ **未做真机人工验收**；⑨ **权利边界不变**（三开关恒 false）；⑩ 本轮踩坑：**「加了等待仍偶发」不等于猜对了**、**「加诊断后偶发消失」是测不准的信号不是修好了**、**反向对照必须针对真正的修复点**、JS 模板字符串吃转义（`\`…\`` 与 `\n`）、worktree 依赖包未 build 需逐级补建。
> 2026-11-29 13:5x **V2-P2-11X（`IMPLEMENTED_UNVERIFIED`）**：让桌宠自己做花活。**做对的地方**：① **★ 先查「通路存不存在」，再设计方案** —— 四条查证事实（persona-brain 是纯规则机 / 情绪→动作链在运行期是断的 / 运行期动作只有五类来源 / 内置小鲸没有 `ambient_pool` 槽位）直接推翻了「只差临门一脚」的想当然；第一版设计差点去改 `llm-planner`，是查证把方案逼到了「标记 + 精确通道」；② **★ 用「可读标记」而不是改决策 JSON 契约** —— 避开 `llm-planner.ts` 的 498/500 行硬门禁与并发会话正在改的包，同时**零改动 shared-protocol**；③ **★ 严格守住 D-103 的边界** —— 「要不要做、做什么类别」由**模型自己决定**（提示词只给可选表达），程序只做「解析标记 → 按类别挑素材 → 精确派发」，**不做任何「该不该做」的判断**，并明确拒绝了「规则式触发」那条更省事的路；④ **★ 复用而非另建** —— 派发直接走 11U 的 `pet:preview-clip` 精确通道，**桌宠侧与 preload 零改动**，也**没有**往随包清单里塞新槽位（那要动 114 份素材的清单真值）；⑤ **★ 把「用户可见文本必须干净」当成一等公民** —— 标记在既有的 `cleanEvent` 钩子里被剥离（那里本来就是「模型原始输出 → 用户可见文本」的地方），还顺手查出「只剥第一个会残留第二个」「剥完留双空格」两个真问题；⑥ **★ 首跑偶发失败不按 flake 放过** —— 逐条查因，查出「预览不刷新空闲时钟 → 空闲链随时插播打断预览」这个**真实产品缺陷**，顺带修掉（预览是外部交互），而不是把断言改松了事；⑦ **如实标注未验面**，尤其不假装「模型真的会写标记」。**如实承认的不足**：① **★ 「模型是否真的会写标记」未验** —— 本刀只验了「标记 → 挑片段 → 精确派发 → 桌宠真的在播」这一段是确定性的；模型侧要真实 LLM + 真实游戏回合；② **★ 花活只在模型回合发生** —— 桌宠没有独立主脑，它不开口、模型不被调用时**不会**自己做花活（「没人说话时」由 11V 空闲链覆盖）；③ **★ 频率不可控** —— 提示词只说「偶尔」，模型可能写得太少或太多，**未做节流**；④ **「类别 → 素材」是精确相等匹配** —— 换个说法（如「玩耍」）就匹配不上 → 如实不播；⑤ **主人强制命令不触发**（那是主人的指令，不是模型的自主表达）；⑥ **走精确 clipId 路径而非 `ambient_pool` 槽位**（内置小鲸没有那个槽位）；⑦ **未做真机人工验收**（观感未评）；⑧ **权利边界不变**（NC 素材，三开关恒 false）；⑨ 本轮踩坑：worktree 里依赖包未 build 导致 typecheck 报错（并发会话新代码引入的依赖，与本刀无关）；`edit` 的 `old_string` 必须逐字核对（凭记忆少写一个字段，edit 直接报错避免了误改）；剥离的正则要全局（否则用户可见文本残留第二个标记）。
> 2026-11-29 13:1x **V2-P2-11W（`IMPLEMENTED_UNVERIFIED`）**：修「点 A 播 B」。**做对的地方**：① **★ 把「同一个病」的三层挖到底，而不是只补最上层** —— 11U 只解决了「精确通道」，**既有通道的缺陷原样留着**（Owner 会遇到「两条预览入口，一个准一个不准」）；本刀顺着 `clipId` 往下追三层：被降级成槽位查询 → 槽位内按权重随机挑 → **同动作短路让连续第二条根本不播**（这一层恰好成了**确定性**反证的基础，而不是概率）；② **★ 用「反向对照」而不是「跑通了」当证据** —— 新用例第一次就通过并不证明它能抓住缺陷，临时回退修复后它**确实失败**，这条证据才让「13/13 全绿」有意义（承 11V 的教训）；③ **★ 查找与播放分离** —— 「在清单里定位这一条」抽成**可单测的纯函数**（`findManifestClip`），「按渲染器类型播」抽成分派函数 → 11U 的 `onPreviewClip` 与既有的 `onPetPreview` **共用同一份**，两份实现漂移的隐患从根上消除（承 11V 抽 `toPlayableAmbientClip` 的同一思路）；④ **边界克制** —— 不改 IPC 形状（既有 4 处调用方零改动即受益）、不改全窗广播（那是「让所有桌宠做同一个动作」的**设计意图**，缺陷是「点 A 播 B」不是广播）、不改 `play(action)` 的槽位随机语义（播动作 = 该动作下随机挑一条，**正确语义**）、不在渲染层加 clipId 寻址重载（越层）；⑤ **如实标注未验面**（不拿「单测绿 + E2E 绿」冒充「全路径已验」）。**如实承认的不足**：① **★ aboutme 精灵图路径未在 E2E 验** —— 修复对 `SpritesheetRenderer` 同样生效，但**随包精灵图素材未入库**（干净 checkout 下 `aboutme-pets/pets/` 为空）→ **真机无法验**精灵图角色的「点哪条播哪条」，这是本刀**最大的未验面**；② **★ E2E 没点 UI 按钮** —— 内置小鲸 `slugOf()` 返回空 → `hasOwnPack=false` → 「推到桌面桌宠试播」按钮**恒灰**，E2E 只能走 `petsPreview` bridge 直接发起（与按钮同一条 IPC 通路，但**按钮可点性未验**）；③ **全窗广播语义未改**（多桌宠时每个桌宠各播各的同 clipId）；④ **播槽位语义逐位未变**（`clipId===null` 仍随机挑）；⑤ **sprite 专用路径的 fps 差异未动**（`playAmbientClip` 用 `sampleFps ?? 12` vs `toPlayableAmbientClip` 硬编码 24）→ 属另一议题；⑥ **权重换算的修正不改变本次行为**（单条播放时权重不参与挑选）；⑦ **动画观感未评**（E2E 证明的是「真实 `<video>` 在播被点的那一条」，不是「好不好看」）；⑧ **权利边界不变**（NC 素材，三开关恒 false）；⑨ 本轮踩坑：契约**不允许空 `actions`**（schema 要求 ≥1 项）→ 第一版「空清单」用例直接 parse 失败，改用「氛围池为空」这个真实边界；`pickAmbient` 返回**精简形状**（无 `weight`）→ `__random__` 分支必须回 `ambientPool` 里 `find` 回完整条目才能补齐。

> 2026-11-29 12:30 **V2-P2-11V（`IMPLEMENTED_UNVERIFIED`）**：空闲链真的播氛围片段。**做对的地方**：① **★ 没有把「重试通过」当成「没问题」** —— E2E 连续失败两次时，第一次差点归因「负载高」就收工；第二次靠本轮新增的 `dataset.ambientGate` **一眼看到**「省电模式：暂停氛围链」，才挖出**第二个根因**（门被省电永久挡死 → 空闲链在真实使用中根本走不到挑选逻辑）；若按第一次收工，就会把一个「一次都没通过过」的功能**当成已修好**交付出去 —— 这是本轮最值的一条教训；② **★ 挖到根因后没有硬凑测试** —— 而是回头问「这个门在真实产品里是不是也挡死」，确认「省电（鼠标时钟）与空闲窗（事件时钟）同为 30s 阈值、且省电排在前面」在**主人离开工位**这一最典型场景下**必然互斥**，判定为**产品缺陷而非测试假象**，于是改产品而不是改断言；③ **诊断可观测性被当成一等公民** —— 把门的判定挂到 DOM 上这一个决定，直接把「猜」变成「看见」；④ **改既有决策时留痕** —— 省电否决是 ECO-15 逐字保留的既有规则（更早可追到 T-M5-16），本刀推翻它就按 §2.4 在 ECO-15 证据文档写「复评记录」并**给出可回退成本**，而不是悄悄改掉；⑤ **共享纯函数** —— 11U 预览与 11V 空闲链共用 `toPlayableAmbientClip`，避免两条补齐规则漂移；⑥ **反向断言防回归** —— 门单测不只断言「省电不再否决」，还断言「省电为 true 时空闲窗/冷却/池空/睡眠/剧本/预览**仍各自拒**」，证明这是「去掉一条否决」而非「放行一切」。**如实承认的不足**：① **★ 改了 ECO-15 的一条既有否决** —— 属产品语义变更，本刀实施时**没有单方面替 Owner 拍板的底气**，只把理由摊开；**Owner 已于 2026-11-29 追认推翻、保持现状**（回退通道保留 = 恢复 1 处 `if`，当前无回退计划）；② **省电与氛围链的「降频」联动未做** —— 更理想是省电期间**降低**氛围频率而非完全放行，本轮只去掉否决，未立项频率联动；③ **既有 `pet:preview` 的同源缺陷仍未修**（点 A 可能播 B），与 11U 决策一致留待后续；④ **`ambient_pool` 仍不是 persona-brain 的意图来源** —— 「桌宠自己会做某个特定花活」仍需另立工单；⑤ **★ 构建链路有新坑** —— `desktop-host build` 的 `tsc -b` 增量构建会复用旧产物，导致修复后 E2E 仍失败一次（`pet-renderer/dist` 已是新的、`desktop-host/dist` 仍是旧的）；排查时还被 esbuild 的中文转义骗过一次（grep 中文串在 bundle 里搜不到，一度误判「模块没被打进去」）；⑥ **人眼观感与动画观感均未评** —— E2E 证明的是「真实 `<video>` 在播正确的 src」，不是「好不好看」；⑦ **构建纪律尚有洞** —— 「改完 pet-renderer 必须单独重建再重建 desktop-host」目前靠人记，**未固化成脚本**。

> 2026-11-29 11:40 **V2-P2-11U（`IMPLEMENTED_UNVERIFIED`）**：手动预览某一条片段。**做对的地方**：① **先查清「既有 preview 通路为什么不够」再动手**——发现它既**全窗广播**又**槽位内随机挑**（点 A 播 B），于是**新开精确通道**而不是去改那条被 sprite-sheet 与验收台共用的既有语义（避免扩大回归面）；② **如实报错优于静默**：目标角色的窗口没开就明确告诉 Owner「请先在角色列表选中它」，不自动开窗也不广播给别的桌宠；③ **桌宠侧「找不到就不播也不假装」**，与仓里一贯的诚实纪律一致；④ **E2E 用「连续两条 + 反证」而不是单条断言**——第一条出现时断言**第二条不得出现**，点第二条后断言它必须出现，这才真正证伪了「随机挑」这个失败模式。**如实承认的不足**：① **断言写错差点误判功能失败**——我按 11J 的教训断言 `src` 含百分号编码，poll 30 秒超时，诊断才发现**渲染层改写后 `src` 是未编码中文、`currentSrc` 才是编码版**，而**预览其实一直成功**（`readyState=4`）——**是断言在骗人**；这条教训值得写进证据：**中文路径的两种编码形态必须都查**；② **`patch(agentId,{characterId})` 不重载窗口** → 窗口 URL 的 characterId 与实际加载清单短暂不同步（既有问题，本刀不扩大范围）；③ **75 个片段仍不会被 persona-brain 自动触发**（它只发既有 11 个语义状态）——「可被明确触发」≠「桌宠会自己做」；④ **人眼观感与动画观感均未评**（E2E 证明的是「真实 `<video>` 在播指定那条」，不是「好不好看」）；⑤ **权利边界不变**（NC 素材，三开关恒 false）。
> 2026-11-29 10:45 **V2-P2-11T（`IMPLEMENTED_UNVERIFIED`）**：内置角色 fork 为可写副本（小鲸路线第一刀）。**做对的地方**：① **用「已有真实资产」替代「生成新资产」来验证链条** —— 小鲸随包 114 份 WebM 让「真实素材 → 桌宠在播」这件事**零生成、零额度、零授权依赖**地成立，这是当前条件下能拿到的最强证据；② **素材零复制**（`webmPath` 保持 `assets/` 前缀，渲染层自己改写成 `./assets/`）→ 不占磁盘、不复制许可面、不产生两份素材真值，**同时如实标注「副本不是素材快照」**；③ **氛围池提升为正式动作位**且**既有槽位语义与概率逐位不变** —— 只新增不稀释；④ **如实继承镜像策略**而不是一刀切禁镜像：随包小鲸没有角色级 `mirrorAllowed`（大肥鱼不是异色瞳角色），单测直接把我的错误假设打脸；⑤ **冻结而非放弃** Gemini 娘线：代码/契约/文档/测试全留，状态改「已实现·暂缓」，**19 项清单仍标未决**。**如实承认的不足**：① **`ambient_pool` 不会被自动触发**（persona-brain 只发既有 11 状态）——现在「可寻址」但缺「手动播放某 clip」入口；② **副本不是完整独立角色**（未复制 114 份 WebM、未继承运行时状态）；③ **权利边界不变**（NC 素材 → 三开关恒 false，不得进商业发行包）；④ **页面人眼观感未验收**；⑤ 本轮踩坑：**`PetActionState` 是枚举不是自由字符串**（`tsc` 直接证伪了我「氛围 clip 塞既有槽位」的想法）、**随包小鲸顶层没有 `mirrorAllowed`**（我原以为大肥鱼也禁镜像）、**提升的 clip 双份引用导致计数翻倍 189 vs 114**（真实设计缺陷 → 读取列表去重 + 按唯一 clipId 计数）、**`characterManifest` 原本只在 petStage 分组**（中控台调不到）、**fork 后副本没出现在角色条**（渲染层没重拉）。
> 2026-11-29 10:05 **V2-P2-11R（`IMPLEMENTED_UNVERIFIED`）**：产物回流按约定文件名自动匹配动作。**做对的地方**：① **把「挑错」从「最后一分钟的下拉选择」前移到「生成时的文件名约定」**——错位风险从「静默播错动画」降级为「匹配不上会明确提示」；② **反查只认序号 + 显示名，绝不模糊猜**，并专门写了「同名不同序号不误配」用例挡住最阴的那类错配；③ **闭环断言**（作业单给出的每个建议文件名都必须能反查回同一个动作）不依赖批次内容，比写死某个 index 更能锁住设计意图；④ **匹配不上不覆盖已有选择**，避免把 Owner 已经选对的动作冲掉；⑤ 顺手补上「路径输入框失焦」这条触发路径——系统文件对话框不可自动化，但也让手工粘贴路径的 Owner 真能用。**如实承认的不足**：① **依赖 Owner 主动改名**，平台下载名不受控，不改名就匹配不上（如实提示，不猜）；② **只认本仓约定的命名形态**，别的命名法一律不匹配；③ **仍只是「预填动作」**，最终动作仍需 Owner 在下拉里确认；④ **未做真实平台下载文件名的实测**（平台默认名未取证）；⑤ **页面人眼观感未验收**；⑥ 本轮踩坑：断言曾写死「B0 首项是 index 2」——实际 B0 首项是 index 1、index 2 属 B1，改成更强的闭环断言才靠得住。
> 2026-11-29 10:40 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第 34 笔。**做对的地方**：① 认出第 29 笔的标注**接在下游**（决策轮），而**幻觉在上游**（晨间计划入库时）——同一个缺陷修了两轮，第二轮才发现位置放错，且顺带发现「展示给主人的待办列表也是假的」；② **如实记录了一次彻底的失败**：为支持带插入语的句式，三种正则方案（非贪婪→「花椰」少字、贪婪→「花椰菜去SamHou」多字、lookahead→另两种句式失配）全部失败，我没有硬凑第四种，而是**回退到已验证版本、只保留真实改进**，并把「物品名不能靠正则从文本里猜」写进模块头注释；③ 撞到 500 行硬门禁时选择**挪逻辑而不是放宽门禁**。**如实承认的不足**：① **形象 Mod 的游戏内人类目视仍未做**，唯一阻塞项；② 第 34 笔**只覆盖入库标注**，带插入语的交付句式**仍未识别**（这是已知缺口，不是已解决）；③ 第 34 笔真机效果未观察；④ 这一笔我在正则上消耗了大量轮次，**投入产出比很差**——本该更早放弃并缩小目标；⑤ `speechObserved.failedCount 1` 未追查；⑥ 上下走录像抽帧 / Windows x64 / F7 接管 / TTS 听感 / 多层桌宠整屏对照仍未验。

> 2026-11-29 10:28 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第 30–33 笔。**做对的地方**：① 第 32 笔是本轮最深的认识——**提示本来就在上下文里、内容完全正确、还点名了「苔藓」，模型照样送**。这不是缺失，是**排序**：它排在「现在没有对话框」后面。与第 22 笔同源（不是没有提示，是提示没排在前面/被截断），这次用**顺序断言**把它变成可回归的契约，而不是靠「文案写得更好」这种没法验证的做法。② 第 33 笔处理了第 28 笔明确留下的待评估项，揭示既有两套机制（`repeat-guard` 只拦失败后重试、`same-blocker` 只扫 FAILED）**都看不见重复的成功调用**。③ 第 31 笔发现 `gift_info` 回执有**三段**信息，前两轮只读了两段，漏掉的恰是唯一直接说「这件能送」的那段。④ 正面信号：第 32 笔的提示虽没拦住那次送礼，但被模型内化了——后续 `gift_info` 的 intent 自己写着「苔藓那种就别拿出来了」。**如实承认的不足**：① **门禁真卡住一次**（89.99% < 90%），根因是**我只测了单文件覆盖率**而门禁测全仓——这是本轮第二次「单文件绿、全仓红」，说明我的自测方法本身有系统性偏差；② 春14 一天 20 次失败里有 **7 条首次出现的新门槛未处理**（回执已给替代方案，但「回执够用」不等于「提示层该做」）；③ 第 30–33 笔真机效果**均未观察**；④ **形象 Mod 的游戏内人类目视仍未做**，唯一阻塞项；⑤ `speechObserved.failedCount 1` 未追查；⑥ 上下走录像抽帧 / Windows x64 / F7 接管 / TTS 听感 / 多层桌宠整屏对照仍未验。

> 2026-11-29 10:10 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第 29 笔。**做对的地方**：① **识别出第四类缺陷**并给它单独命名——「计划自己编造事实并据此下指令」，与「提示缺失/被挤掉/重点被埋」三类根本不同：前 28 笔改的都是提示链路，而这一类的假事实是模型自己写进计划、后续二十轮反复当既定前提，**提示层再准也拦不住**；② 修法严格守 AI-first 红线：**只追加**可核对事实到 goal 末尾，不改目标/顺序/状态、不替模型决定做不做，措辞同时覆盖「在箱子里」与「根本拿不到」两种可能而不下结论；③ 刻意留白的判定写进了注释（多物品枚举不猜、「取/找/翻」不警告、无背包段=未知），避免后人把「漏判」当 bug 补上；④ 顺手清掉 4 处不可达兜底分支（与第 22 笔同款坑），并指出这类分支的真正危害是**让人误以为有兜底**。**如实承认的不足**：① **形象 Mod 的游戏内人类目视仍未做**，唯一阻塞项；② 第 29 笔真机效果**尚未观察**；③ 本笔只覆盖「取物-交付」一种结构，模型若编造坐标/NPC/已完成的事，**管不到**；④ 每轮 soak 只跑 10–16 分钟即达成目标日，**每天时长偏短**；⑤ `speechObserved.failedCount 1` 未追查；⑥ 上下走录像抽帧 / Windows x64 / F7 接管 / TTS 听感 / 多层桌宠整屏对照仍未验。

> 2026-11-29 05:03 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第二轮跨季验证收官（第2年春7）。**做对的地方**：① **收官判据是「同一门槛连续多天不复发」而不是「跑满」**——春6 零失败、春7 仅 2 次且均首次出现；② **最有说服力的证据是行为改变而非失败数下降**：模型主动把「路上别碰 (13,7) 短裤」写进自己的计划，说明提示被吸收而不只是「不再撞」；③ 心得本自己长出与第 17 笔同义的条目，提示开始内化成模型自己的经验；④ 本会话 17 笔修复每笔独立反向验证，门禁始终 8 过。**如实承认的不足**：① **形象 Mod 的游戏内人类目视仍未做**，这是唯一阻塞收口的项；② 最终一轮只覆盖春7 06:00–08:00（`elapsedSec 193`），**不能外推**为全天零失败；③ `speechObserved.completedCount 1 / failedCount 1`，有一次语音失败**未追查**；④ 「花椰菜」跨 4 天才修对，暴露我「先验证提示生效、却没先问它卡在哪一步」的流程问题；⑤ 上下走录像抽帧 / Windows x64 / F7 接管 / TTS 听感 / 多层桌宠整屏对照仍未验；⑥ 提示层的 240 字预算每加一条都要重付「抢预算」的代价（第 15 笔当场红过一次）。
> 2026-11-29 09:57 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第三轮收官 + 计划层幻觉。**做对的地方**：① 第 28 笔的跨夜断面验证是真的：花椰菜空送 2→1，失败后立刻翻箱换目标，不是「测了没红就算过」。② 这一轮没有为「数字好看」而挑数据：`speechObserved.failedCount 1` 仍未追查、春14 只跑 10 分钟、合计 5 次失败全部列出。**如实承认的不足**：① **春14 计划层幻觉（「3 个在背包」）已发现但未修**——而且这是**新的缺陷类别**：前 28 笔都在「提示有没有说清」，这一笔是「模型在计划里自己编事实」，提示层再准也拦不住。② 这轮 soak 每 10–16 分钟就达成目标日，**覆盖天数足够但每天时长偏短**（春14 只跑了 10 分钟），不能据此说「长时段稳定」。③ **形象 Mod 的游戏内人类目视仍未做**，唯一阻塞项。④ 上下走录像抽帧 / Windows x64 / F7 接管 / TTS 听感 / 多层桌宠整屏对照仍未验。

> 2026-11-29 06:05 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第 28 笔。**做对的地方**：① **承认前 27 笔一直在打错补丁**——判据对、文案对、反向验证也对，但**它们读到的那份数据已经被截断了**：`autodrive-host.ts` 的 `if (recentReceipts.length > 8) slice(-8)` 让跨 `sleep` 的关键失败回执消失，导致第 14/17/19/23/25 笔的判据同时静默失效。② 修法选了「保留最近 6 条失败回执」而不是「把窗口放大到 30 条」——成功回执的信息密度与失败回执完全不同，后者是**不会因为再看一遍而变化的确定性否定**。③ 反向验证做了两层（纯函数 + 端到端），且端到端那条**先断言旧行为里确实看不到**，避免假测试。④ 自写用例抓出了 `slice(-0) === slice(0)` 这个真坑。**如实承认的不足**：① **形象 Mod 的游戏内人类目视仍未做**，唯一阻塞项；② 第 28 笔真机效果**尚未观察**（需跨一次 `sleep`）；③ 春11 06:00–09:00 的 7 次失败里只有 2 次是本笔目标，另外 5 条（铁匠没开门/无鱼竿/博物馆没开门/走不到(13,7)/生日拒收）是首次出现的门槛，**本笔未处理**；④ 这个缺陷存在了至少一整天，我却一直没怀疑过窗口——**「单测全绿」给了我假的安心**；⑤ 上下走录像抽帧 / Windows x64 / F7 接管 / TTS 听感 / 多层桌宠整屏对照仍未验。

> 2026-11-29 05:48 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第 26 笔。**做对的地方**：① 认出了**第三种缺陷形态**——前 25 笔都在补「没说的话」，这一笔是「说了但重点被埋」：回执明写「背包里他不喜欢的：蒲公英」，模型隔 4 秒照样送蒲公英，而旧提示把这条埋在自己 110 字的第 60 字位置。修法不是把文案写得更长更全，而是**换顺序 + 点名**，并把顺序写成断言（`indexOf('不能送') < indexOf('他最爱')`）——否则下次重构又会把顺序改回去。② 如实记录**未修**项：`gift_info` 同参重复 5 次，`repeat-guard` 只拦「失败后的重试」是设计边界，没冒充已解决。**如实承认的不足**：① **形象 Mod 的游戏内人类目视仍未做**，唯一阻塞项；② 第 26 笔的真机效果要等下一次生日（春14 前后）才能观察，目前只有单测级证据；③ 春9 的 0 失败只覆盖 14:20–18:30，**不外推**；④ `state-hints.ts` 分支覆盖 90.44%，离 90% 阈值极近；⑤ 上下走录像抽帧 / Windows x64 / F7 接管 / TTS 听感 / 多层桌宠整屏对照仍未验。

> 2026-11-29 05:40 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第 23–25 笔。**做对的地方**：① 第 24 笔是「提示被**局部**吸收」的最好样本——模型确实把 `axe` 改成了「斧头」，说明它读了提示，但提示只给了「认中文名」这一半，于是它以为改完名就行，白跑一趟 Forest、多烧 40 分钟；修法是把「它此刻也不在背包」写在**同一句**里，而不是再加一条（240 字预算不允许）。② 第 25 笔承认并修掉自己的不彻底：第 23 笔只抓了「所有地点的箱子里都没有 X」，真机两天后就撞出第二种措辞「哪个箱子里都没有 X」（无背包尾巴），**同一件事的回执措辞要穷举**。③ 三笔各自反向验证，不是「跑一遍绿了就算」。**如实承认的不足**：① **形象 Mod 的游戏内人类目视仍未做**，唯一阻塞项；② 春9 之后的失败数仍在观察，本文不预测；③ `state-hints.ts` 分支覆盖率连续三轮压在 90.4–90.6%，离阈值很近，每加一条提示都必须同时补一条负向断言，否则门禁会挂；④ 上下走录像抽帧 / Windows x64 / F7 接管 / TTS 听感 / 多层桌宠整屏对照仍未验。

> 2026-11-29 04:59 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第 16–17 笔。**做对的地方**：① 第 16 笔把「物理约束」和「缺好感」两条不同门槛分清楚（有坐标 vs 无坐标走不同文案，不编造坐标）；② 第 17 笔**终于看清真卡点**——不是「不知道背包里没有」，而是「计划写着要翻箱子，执行时跳过了 take_items」；③ 发现并修正提示之间的**语义冲突与顺序问题**（劝放弃 vs 补一步，前者会盖住后者），这条是单测当场报红抓出来的；④ 两笔各自反向验证。**如实承认的不足**：① **`花椰菜` 跨了 4 天（春2/春4/春5/春6）才修对**，前 3 天都修在外围——这是本轮最大的流程问题：我一直在验证「提示有没有生效」，却没有先问「它到底卡在哪一步」；② 第 17 笔第一版把两条互斥提示的顺序写反，靠单测才发现；③ 春6 只跑到 19:10 就重启换构建，第 16/17 笔的「生效」目前只有单测级证据，真机复验尚未完成；④ 形象 Mod 的游戏内目视仍未做。
> 2026-11-29 04:36 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第 12–15 笔 + 一条方法论纠正。**做对的地方**：① **抓到自己的方法论错误**——前几笔依赖「同一回执 ≥2 次」的累积计数，而 soak 重启/跨日会让窗口清零，第 14/15 笔改用**状态里的背包段**做当下事实，一次即成立；② **抓到「修了等于没修」的第二种形态**：不是文案被预算截断，而是触发条件的白名单把真实场景（interact/give_gift 交任务）排除在外，提示从未生成；③ 生日 8 倍这种「等第二次已经赔了 160 点」的场合，把阈值降为一次；④ 严格区分「未知」与「没有」（`bag === null` 不硬断言），这条是补用例时当场抓到自己写错暴露的；⑤ 四笔各自反向验证。**如实承认的不足**：① **新提示抢占 240 字预算**，第一版无条件给直接挤掉两条既有必须项（2 个断言红）——提示层的「预算博弈」是每加一条都要重付的成本；② `inBag` **第二次**踩「声明后使用」（TS2448），说明我对自己已写下的教训执行不到位；③ 第 12 笔的修法（≥2 次）**本身就不够稳**，第 14 笔才算修到根上——多绕了一笔；④ 春5 只跑到 10:50，尚不能断言春5–春7 零复发；⑤ 形象 Mod 的游戏内目视仍未做。
> 2026-11-29 04:07 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：第 11 笔——工具名只认中文 + 合成材料缺口。**做对的地方**：① **换个起点才暴露新问题**：把 soak 目标从「冬28 跑满」推到第2年春1，第一段就抓到两条字面一字不差重复的失败（6 次 + 3 次，占当日 17 次里的 9 次），而上一轮「冬季跑满」时它们是零——说明**收口判据必须是「同一门槛连续多天不复发」，不是「跑满了」**；② **两笔都只陈述回执已算好的事实**（差额数字、中文工具名对照、被收走的工具清单），不指定该砍树还是去取，守住 AI-First 红线；③ **以状态里的背包段为准**做「已在手上就不提示」，主动防噪音；④ 反向验证两笔各自独立。**如实承认的不足**：① **门禁卡住一次**——新代码里 `x ?? ''` 兜底分支永远走不到，分支覆盖 89.92% < 90%；这是「写完就跑」的习惯问题，防御性分支要先想清楚是否真的存在；② 两笔的「生效」目前只以「改后同一时段是否复发」间接判断，春2–春7 尚未跑完；③ 第2年春1 的失败率（17 次/全天）比冬季末期（0–4 次/天）高得多，说明**换起点暴露的是新的失败家族**，不是回归；④ 「(68,23) 不是箱子（Forest 里没有箱子）」这条仍只在 1 次，回执已给出解释（坐标只在放它的地图上有效），按 §20 判据暂不修。
> 2026-11-29 03:28 **V2-P4-01（`IMPLEMENTED_UNVERIFIED`）**：提示注入预算分层 + 全季失败 Top 榜清算。**做对的地方**：① **先量化再修**——把三季 960 条失败按「工具 + 归一化措辞」聚榜，只修反复撞同一件事的（64/49/32/12/11 次），一条都不为单次探测写规则；② **发现并修掉一个让前面修复全部失效的系统性缺陷**——`extractEnvironmentHints` 原是 `slice(0,239)+'…'` 从后截断，总长超 240 字就把后面的条目切成半句；压测（10 条真实回执）证明我上一轮的 3 条新提示**全被切掉**，也就是「修了等于没修」。改为整条选取 + 三层优先级（mustFacts / urgent / normal），放不下的打 `HINTS_DROPPED`；③ **两次抓出自己写的假测试**：fuzz 用例第一次在 `hideAll()` 之后取样（必然显示 none）、压测第一次断言太宽（回退修复仍绿），都靠反向验证抓出来并改严；④ **顺带修三处窗口过窄**（`last3`→最近 10 条、`closedHits` 6→10）；⑤ 修掉后**旧断言按新分层改写并写明判据变更理由**，不是删断言。**如实承认的不足**：① 冬27–28 未跑完，8+1 笔修复「生效」只以「同一门槛不再复发」间接判断；② 冬25/26 零失败日动作数只有 10/15，不能外推；③ 提示文案一次压太短后又改回，来回三轮才稳定——说明我一开始没有对文案长度设预算；④ 本轮多次因改文案忘记同步断言而红，属流程问题（应改文案前先跑一遍断言）；⑤ 形象 Mod 的**游戏内目视仍未做**（已确认安装 DLL 与构建产物 sha256 一致、素材出墨 85.9%–89.8%、`MeasureBody` 放大 11%–16%），故维持 `IMPLEMENTED_UNVERIFIED`。证据：`docs/v2/evidence/P4-01-two-season-final.md` §21。

#\n> 2026-11-29 03:15 **V2-P2-11S（`IMPLEMENTED_UNVERIFIED`）**：台账累计消耗回填。**做对的地方**：① **把「易忘的手填数字」换成「作业单产生的既成事实」**——回填的输入本来就是已知的，不需要 Owner 记得；② **同一份作业单不重复累加**（按 planId 判定），防住了「点两次就双倍消耗」这个最危险的失败模式；③ **不预填任何历史消耗**（默认全 0/null），继续守住「不得硬编码历史额度/消耗」的红线；④ **回填落渲染层 Dexie**，与 11M 台账同源，不新开表不加 IPC；⑤ **保留手填覆盖**，临时情况不必等回填。**如实承认的不足**：① **回填的是预估成本不是平台账单真值**（真值以平台页面为准）；② **未回填过的平台累计仍是 0**，闸门对该平台仍会乐观——这是「没有信息」而非「谎报」，界面如实显示「尚未回填任何作业单」；③ **闸门仍只管本仓这一条提交路径**；④ **零 Provider 适配器**；⑤ 本轮踩坑：**契约加字段 → 三处构造点必须同步**（entry 构造器 / seedPlatformEntry / BatchPlanGate 缺 onChange），一次暴露为三个 TS 报错。

> 2026-11-29 03:05 **V2-P2-11Q（`IMPLEMENTED_UNVERIFIED`）**：生产计划 → 完整生成作业单。**做对的地方**：① **零重写**——提示词复用 11I 编译纯函数、经 11N 宿主注入，计划与面板**同一份输出**，杜绝两套事实源；② **契约层兜底**——作业单条目四个字段必填，缺提示词进不了契约；③ **编译失败即整批不产计划**，拒绝「缺条作业单」（比直接失败更危险）；④ **依赖注入**让 `planBatch` 保持纯函数、单测不依赖真素材。**如实承认的不足**：① **不是任何平台的请求体**（各平台私有字段与鉴权参数要等 Provider 指定）；② **参考图仍是本机 `file://` URL**，Owner 还得手动上传；③ **提示词「编译得对」不等于「平台上出图效果对」**——后者仍未实测；④ 面板**人眼观感未验收**；⑤ 本轮踩坑：`z.record(z.unknown())` 在本仓 zod 版本报 TS2554（需显式键类型），且契约改形状必须重生成 schema json 与 `protocol_models.py`。

> 2026-11-29 02:55 **V2-P2-11P（`IMPLEMENTED_UNVERIFIED`）**：批量生成预算闸门 + 生产计划。**做对的地方**：① **契约层兜底**——`MediaBatchPlanSchema` 用 `refine` 强制 `gate.allowed === true`，于是「生产计划」这个类型在契约层就**不可能**携带一份未过闸门的结论（不靠调用方自觉）；② **零成本 ≠ 未填**用 `null` 表达，杜绝了「填 0 冒充未填 → 放行无限量提交」；③ **额度用尽只看已录窗口**，没录 = 未知（不判用尽）而不是乐观判「够用」；④ **额度与价格数字全部不硬编码**，只从人工录入的台账读；⑤ **补齐了 11M 的配套缺口**（`authState` 界面上无处可填 → 闸门会永远卡住）——这说明「上层加了闸门，就得回头补下层的录入面」。**如实承认的不足**：① **闸门管的是本仓这一条提交路径**——Owner 自己开浏览器去平台批量生成，本仓管不了，这是本轮**最大的诚实边界**；② **零 Provider 适配器**，本轮只落「提交前的判定与计划」，没有任何真实调用；③ 单件成本预估是 **Owner 填的假设**，不是平台报价；④ 生产计划是**清单不是请求体**（提示词正文仍走 11N / 11I）；⑤ **页面人眼观感未验收**；⑥ 本轮三次踩坑（JSX 顶层两个兄弟节点 → TS1005；E2E 用了没重新 build 的旧 dist；`gen:contracts` 后没重建 dist 拿到 undefined）→ 均如实记录在证据文档。

> 2026-11-29 02:40 **V2-P2-11O（`IMPLEMENTED_UNVERIFIED`）**：小星 114 项动作清单 V2.0 的 Owner 逐项确认稿。**做对的地方**：① 类型**由 `ownerConfirm` 原文派生**而非另造对照表 → SSOT 仍是唯一事实源（另造对照表会让漂移无从察觉）；② 产物**默认全未决**且页面顶部写明「审阅稿≠已确认结论」→ 不构成对验收口径的欺骗；③ 生成器**幂等**（无时间戳，重跑 sha256 逐字节一致）→ 不会把工作区弄脏；④ 门禁锁死**覆盖集合严格相等 + 类型计数 + 逐字可查 + 是活页 + 诚实性禁误标**五件事。**如实承认的不足**：① **本轮没有任何 Owner 拍板**——19 项仍全未决，工具本身**不推进**这个阻塞；② 导出结果**未在真实会话里被采纳过**（只验证了导出函数能跑通）；③ 页面**人眼观感未验收**（只验功能与状态）；④ `localStorage` 暂存只在本机浏览器（换机器或清缓存会丢，页面已写明）；⑤ 写文件时 `run_code` 的 JS 字符串转义**连踩两次**（`unexpected end of string` / `expecting ]`）→ 最终改用 bash 引号 heredoc 落盘并让 `.mjs` 零反斜杠。**未触碰**其他切片的文件，未改动并发会话正在改的 `packages/game-bridge-mcp/*`。

> 2026-11-28 14:19 V2-P4-01：参考复评确认本仓晨间计划未吃「今日节日/生日/可执行任务/季末」事实（planner已解析但day-plan未用）。新增 today-schedule.ts 解析节日名称地点时间窗、生日、带交付方式的任务、季末，汇总为事实段注入晨间计划，并允许计划项带 timeHint 时间安排；只陈述客观信息不指定玩法。今日安排事实回归5/5通过，包编译通过；完整门禁待执行。证据见 docs/v2/evidence/P4-01-today-schedule-facts.md。\n Whale Isle V2 — 质量评估与真实验收规范（Evaluation & Verification）

> 2026-11-28 14:21 V2-P4-01：秋1真实暴露两处：①计划同义增殖（清杂物砍树凑木材两条、出货腾格两条并存），模型在两近同目标间摇摆并多跑一次社区中心；②背包仅剩1格仍下矿，explore_mine敲0块即因背包满停下白费一次。修复：计划≥6条时提示先确认是否与已有目标实质重复（不做关键词猜测合并）；生存提醒背包≤2格即提示下矿/长采集会中途卡住。上一笔提交因测试缺status字段被门禁如实拦下，已修正。day-plan回归6/6、tsc通过；完整门禁待执行。

> 2026-11-28 14:20 V2-P4-01：秋1真实计划历史暴露条目同义增殖（「农场清杂物砍树凑木材」与「清农场杂物并砍树收木材」同时in_progress，「去出货箱卖出杂物腾格」与「清背包前先把采集品出货腾格」并存），模型在两个近同目标间摇摆并多跑一次社区中心。去重为精确匹配无法识别同义；按AI-first红线不做关键词猜测，改为计划≥6条时提示「先确认是否与已有目标实质重复，能并入就用原条目推进」，由模型自行收敛。day-plan回归6/6通过。

> 2026-11-28 14:16 V2-P4-01：宿主回执摘要原统一截断到80字符，失败回执常含多个前置缺口（钱/材料/工具等级/加工剩余时间），80字会截掉后半段导致模型无法核对真实缺口。改为成功回执保持80字、失败/不确定回执保留220字。归并前缀（前24字）不变。autodrive-host回归4/4通过。

> 2026-11-28 14:08 V2-P4-01：恢复桌面客户端后发现真实 pet-window-prefs.json 累积13条窗口记录（12条为一次性伴生桌宠 pet-crosspet-claude-*，多个坐标完全相同）。根因是 save() 对已关闭窗口的持久化记录一律保留、仅对 pet- 前缀封顶12个，导致每次召唤-关闭都留孤儿记录。已改为不再写回临时召唤类窗口，常驻桌宠坐标保留不变；磁盘残留已清理为仅 default。pet-window-manager回归17/17通过；完整门禁待执行。证据见 docs/v2/evidence/P4-01-pet-window-config-leak.md。

> 2026-11-28 14:02 V2-P4-01【目标达成】真实到达第1年秋1日06:50并完成3次目标日动作（reachedTargetDay=true、targetDayActions=3）。两季共56游戏日、3075次真实动作、金钱500g→771g；本次运行62决策/1211s，clipped/overlap/emptyShell/watchdog全0，控制台错误0，语音完成3次，记忆2450节点，真实存档mtime零变化。秋1日完成社区中心「夏季采集」收集包并领夏季种子x30。证据归档 docs/v2/evidence/P4-01-two-season-acceptance.md 与 two-season-data/。仍未验：物理F7、Windows、人类听感、原生形象视觉抽验、多层重影整屏对照。

> 2026-11-28 13:59 V2-P4-01：夏28月光水母之舞真实执行 enter COMPLETED（在场29人）、greet 与27人打招呼成功。但 festival start 的「刘易斯没有问要不要开始…没有主活动」被回执分类误判 UNCERTAIN（原文含“可能”），与紧邻 FAILED 语义冲突，模型连续重试3次。已改为确定性结论判 FAILED，真正不确定仍保留；adapter回归17/17通过。完整门禁待执行。证据见 docs/v2/evidence/P4-01-festival-receipt-semantics.md。

> 2026-11-28 13:49 V2-P4-01：夏28真实出现生命47/120（39%）时旧30%阈值不提示任何风险，随后Farm↔Mine往返5次、白耗约4小时游戏时间（每次travel_to均COMPLETED且时钟推进，既不属无进展也不触发卡死哨兵）。生存提醒新增≤50%「生命过半偏低」前置提醒，不改写玩法。规划回归38/38通过；完整门禁待执行。证据见 docs/v2/evidence/P4-01-low-health-reminder.md。

> 2026-11-28 13:44 V2-P4-01：夏28真实出现take_items在同一坐标(69,16)四次失败「四周没有可站处」、另多处空箱，共10次调用；实测确认该箱内有木材x89但四周被箱子围死，属真实不可达。重复失败提示增补同工具层（≥3次、原因各异也提示换参数无益），两层并存。规划回归37/37通过；完整门禁待执行。夏28书摊循环0、空区域清理0，较夏27明显下降。

> 2026-11-28 13:41 V2-P4-01：夏28真实保存后载入新构建（存档mtime零变化，旧实例summary：clipped/overlap/emptyShell/watchdog全0）。同时发现夏27 upgrade_tool连续3次因同一缺口失败、熔炉“还在加工”重复探测，现有失败记忆只留最后一条签名。已补「重复失败动作」提示（按工具+原因归并，≥2次列出次数与原文，不指定玩法），规划回归36/36通过；完整门禁待执行。证据见 docs/v2/evidence/P4-01-repeated-failure.md。

> 2026-11-28 13:30 V2-P4-01：夏27真实出现书商摊同一坐标interact 11次、close_menu 10次，界面开合不消耗游戏时间，卡死哨兵（仅按时钟停滞）无法发现。提示层由仅覆盖空区域扩展为「重复无进展动作」：最近8条内空区域清理或反复开合界面达阈值时列出次数与原文，保留COMPLETED，不指定玩法。规划回归35/35通过；完整门禁待执行。证据见 docs/v2/evidence/P4-01-no-progress-loop.md。

> 2026-11-28 13:27 V2-P4-01：真实只读采样5点中3点状态超4000，2点把「任务」从中间切断，3500晨间上限多次切断「文字地图」。三处盲切改为按##章节预算，省略段标注原字数与只读工具，无章节状态也按行边界保留。规划/计划回归40/40通过；完整门禁待执行，真实效果需载入后复验。证据见 docs/v2/evidence/P4-01-state-context-budget.md。

> 2026-11-28 13:22 V2-P4-01：用户截图报告频繁空心气泡（仅有心情徽标、正文空白）。原因定位为读完正文后字体/尺寸重算把正文清空仍保留外壳，以及空间不足分支保留空壳；已改为保留当前页原文并隐藏不可容纳壳。真实 Electron 回归1/1通过（8.70s），验收脚本新增空心可见采样。完整门禁待执行，真机效果需载入后复验。证据见 docs/v2/evidence/P4-01-empty-bubble-shell.md。

> 2026-11-28 13:14 V2-P4-01：夏26真实出现重复空区域成功回执，提示层新增最近5条内的重复空结果次数与原文事实；保留COMPLETED，不改执行状态、不指定后续工具，提醒模型核对位置、范围与真实资源变化。新增回归，完整提交门禁待执行；真实效果需过夜后载入，当前运行仍b92acdb。证据见 docs/v2/evidence/P4-01-empty-result-context.md。

> 2026-11-28 13:09：本轮Electron三项回归通过，角色音频归属补修后重跑对应回归1/1通过。夏25旧构建累计89次文字溢出采样是未解决的真实反例，不能以E2E通过替代真机结果；两季目标尚未完成，夏26起以新构建记录媒体层与溢出明细。

> **铁律**：严禁把静态代码阅读、单元测试、Mock Replay 或无头 E2E 冒充为真机/真实平台验收通过；每完成一个工单，必须在此体系下如实归档证据。  
> **证据归档目录**：[evidence/README.md](./evidence/README.md) · **P0 实测证据**：[evidence/P0-foundation-verification.md](./evidence/P0-foundation-verification.md) · **P1 实测证据**：[evidence/P1-character-life-verification.md](./evidence/P1-character-life-verification.md) · [evidence/P1-voice-mixer-verification.md](./evidence/P1-voice-mixer-verification.md) · [evidence/P1-provider-quota-verification.md](./evidence/P1-provider-quota-verification.md) · [evidence/P1-memory-growth-verification.md](./evidence/P1-memory-growth-verification.md) · [evidence/P1-obsidian-ui-verification.md](./evidence/P1-obsidian-ui-verification.md) · [evidence/P1-stardew-ai-first-verification.md](./evidence/P1-stardew-ai-first-verification.md) · **P2 实测证据**：[evidence/P2-guide-learning-verification.md](./evidence/P2-guide-learning-verification.md) · [evidence/P2-ecosystem-isolation-verification.md](./evidence/P2-ecosystem-isolation-verification.md) · [evidence/P2-media-gateway-verification.md](./evidence/P2-media-gateway-verification.md) · [evidence/P2-3d-blender-pipeline-verification.md](./evidence/P2-3d-blender-pipeline-verification.md) · [evidence/P2-character-studio-crosspet-verification.md](./evidence/P2-character-studio-crosspet-verification.md) · [evidence/P2-pixel-stardew-avatar-verification.md](./evidence/P2-pixel-stardew-avatar-verification.md) · [evidence/P2-asset-registry-stage-sound-verification.md](./evidence/P2-asset-registry-stage-sound-verification.md) · [evidence/P2-coop-runtime-v1-verification.md](./evidence/P2-coop-runtime-v1-verification.md) · **P3 实测证据**：[evidence/P3-04-social-life-verification.md](./evidence/P3-04-social-life-verification.md) · [evidence/P3-04K-douyin-bounded-comments-verification.md](./evidence/P3-04K-douyin-bounded-comments-verification.md) · [evidence/P3-stardew-auto-new-save-verification.md](./evidence/P3-stardew-auto-new-save-verification.md)

---

## 2026-11-28 日间续验（进行中，V2-P4-01）

- `[REAL-DEVICE]` 两季隔离验收已完成春季并推进到夏24；目标仍为秋1，不能记录为两季全部通过。服务重启中断后从隔离存档恢复，未改写用户真实存档。巡检改为每2分钟审阅近期决策、状态与真实回执。
- `[SIMULATION]` 修复每日 Todo 的模型显示编号与0基引用错位、重排覆盖历史时间、重复新增降级状态与移除末项目失效；新增5项回归加既有32项规划测试均通过。专项命令因全仓覆盖率阈值退出1已留档，随后完整 `pnpm verify:gate` 8通过、0跳过。
- `[REAL-DEVICE]` 新构建夏24日志已出现目标移除及原因；形象同步关闭的隔离 SMAPI 日志记录恢复原生外观（模组0.4.0-dev.1）。每日任务的完整真实完成流程与时间显示仍继续验证。
- 长气泡侧翼收窄后仍会省略尾部，正在修复分页阅读；打字机及分页的 Electron DOM 回归尚待执行，不能以全文存在于DOM冒充全文可见。成熟开源参考的六仓克隆与复评见 `docs/REFERENCE-*.md`；参考源码只作审阅数据，遵守各自许可证。
- 当前工单保持唯一 `NEXT`，未达到“像人类一样完善游玩”验收标准。跟进证据：[P4-01-day-plan-repair.md](./evidence/P4-01-day-plan-repair.md)。

## V2-P3-02A 直播互动编排（2026-11-27）

`[SIMULATION]` 新增 12 项编排/运行时测试，覆盖真实关注匹配、礼物下限、同人冷却/全局节流、去重、点赞恰好或跨越阈值与补发、周期重置、按份数/币值排序及并列、容量边界、版权拒绝与授权只排队；专项合计 90/90。`[E2E-HOST]` 临时 userData 的 Electron UI 保存/重启恢复、真实鉴权 `/obs` 的三张卡、12/10 进度、昵称转义、深浅布局与开关/停播隐藏均通过 1/1。`verify:gate` 首次 7/8（WebUI 新空字段破坏旧调用方精确断言），修复为可选字段后 8/8，未放宽阈值，失败原始输出已留档。状态 `IMPLEMENTED_UNVERIFIED`，真实开播/OBS Studio 观感未验证；证据 [P3-02A](./evidence/P3-02A-live-engagement-verification.md)。

## V2-P4-01 LLM 软件链路与真机初验增量（2026-11-27 ~ 2026-11-28）

`single-pet-llm-chain.e2e.spec.ts` 6/6（54.72s）验证真实 Electron / IPC / 模型网关 HTTP / LLM 规划器 / 租约阻断与交还 / 三态回执 / 磁盘记忆检索；本地模型 stub 与 BWF 仿真均属 `[SIMULATION]`，总体证据为 `[E2E-HOST]` + `[SIMULATION]`。503、超时、非法工具与缺 Key 在显式配置下进入可见规则代驾，省略配置时安全暂停。2026-11-27 晚 ~ 2026-11-28 凌晨连续三轮 `[REAL-DEVICE]` 真机联合实测与收口打磨：新增 `dockToGame`（默认开、三端实时同步）实现开游即贴边游戏右下角、BWF `Once(...)` 省略段水合（`state-cache.ts`）、BWF 调试 HUD 自动隐藏、中控台动态目标链、报错气泡短句与上下自适应避让，并验证完整第 1 天 `06:00 → 夜间睡眠复盘（2 条心得）→ 过夜结算（500g→170g→406g）→ 第 2 天 06:00` 自主游玩（`669s`、`TIMEOUT=0`、`watchdogs=[]`、`overlapCount=0`、`clippedCount=0`、`sawMutedVisible=false`、`maxAmplitude=0.5038`、真实个人存档零写入）；第 2 天起多日持续浸泡与 `StrategyNotebook` 演进、物理 `F7` 热键及 Windows 端仍待验收，工单维持 `NEXT`。详细验证记录见 [P4-01-llm-chain-verification.md](./evidence/P4-01-llm-chain-verification.md)。

## V2-P4-04A–D 外部知识切片增量（2026-11-27）

四段链路（Envoy 只读材料 → Evidence Pack → 候选知识 → 真实 `get_state` 实玩回执）代码完成：`verify:gate` 8/8，本单 5 文件 38 用例，Electron E2E 1/1（2968ms），新增核心文件分支覆盖率 99.17% / 95.45% / 91.2%。证据主体为 `[SIMULATION]` + `[E2E-HOST]`；**真实环境 probe 如实 `unavailable`**（本机无 envoy、无 owner 授权材料），未生成外部证据、未发游戏动作。四个反例均有自动化：材料缺失、Envoy 不可用、BWF 不可达、执行前后状态无变化。真实 Envoy/owner 材料读取、两次 digest 复现、真实游戏同链路与 Windows 子进程回收未验，状态为 `IMPLEMENTED_UNVERIFIED`；`P4-01` 仍为唯一 `NEXT`。详见 [EXTERNAL-FUSION-D1-slice-verification.md](./evidence/EXTERNAL-FUSION-D1-slice-verification.md)。

## ECO 能力包系列收口（2026-11-29 02:05）

| 能力包 | 状态 | 关键证据 |
| --- | --- | --- |
| **PACK 01 Whale Stardew（ECO-17）** | **`DONE`** | 并发真机实例：48 回执/40 带 effect（verified-change 8 / no-effect 2 / not-applicable 6 / unknown 24）、`close_menu→no-effect`、`clear_area→already-satisfied`、真实 UI「世界已满足」徽标、失败账本 136 条跨秋11→冬2；受控真机跑：C8/D1/D2、C10 接管 8→8 冻结/交还 `gameSync=applied`/停止再启动、在飞 `forage` cancel；C5 分层（索引 822 字 + 集成 prompt 断言 + 真机 llm 决策）；D4 因果单测 |
| PACK 02 Whale Knowledge（ECO-18） | `DONE`（组合 5/5） | 2026-11-29 组合跑：包 ready/3 requires 全 present（e2e-host）、知识单元 **157 条**、Envoy 状态如实 unavailable（回退本地攻略）、记忆写读命中、心得本 48 条带 verdict；知识 Skill（ECO-14）已交付；**材料导入已自研本地解析器（.md/.txt/.pdf，Envoy 变可选）**；**ECO-21 已交付最小工具面 `DONE`**（视觉槽实测可用：typesafe/jev-router；自写视频 E2E PASS；等间隔抽帧、无切点检测），可选组件转 present；**ECO-22 ASR 已交付最小工具面 `DONE`**（whisper.cpp 本地转写，自造中文音频 E2E PASS；141MB base 权重装在 owner 目录、不入仓；同音字如实保留） |
| PACK 03 Whale Companion（ECO-19） | `DONE`（组合真机 9/9） | 2026-11-29 组合真机跑 9/9：包 ready/12 项 requires 全 present、5 资产包许可非空、40 角色、桌宠窗 400×284、动作库 114 条、真实发声 ok、记忆写读命中、角色核心可读；整包等级仍 simulation（素材包最小值）；氛围放行门（ECO-15）14/14；动作清单 `DRAFT_AWAITING_OWNER_RATIFICATION` 如实带出 |
| 生态与能力中心（ECO-04/08/10/11/12） | `DONE` | 只读目录 UI + 安装/卸载/更新/回滚 + journal；`verify:gate` 8/8（1540 文件 0 违规） |

**口径**：PACK 02/03 的整包 `IMPLEMENTED_UNVERIFIED` 是「组件齐备但组合真机端到端未跑」的如实状态；PACK 01 已按 CHECKLIST 三层证据收口。
**全局遗留（owner 解封清单见 `docs/v2/evidence/OWNER-UNBLOCK-CHECKLIST.md`）**：Electron 45（Node 24）的 `--permission` 不覆盖 net——**owner 决策等 46 stable 再升级**（`V2-P1-07` PENDING；alpha 需 async safeStorage 迁移）；Envoy 需 owner 安装并把授权材料放入 `~/WhaleIsle/knowledge-materials/owner-authorized/`；ECO-03 已 `DONE`：过夜结算与事件卡死注入（商店界面冻结 4min → watchdog 240s → 恢复）均真机实测。ECO-21/22 均已 DONE（视频分镜 + 本地 ASR 真机 E2E）。

## 一、四级证据口径（强制前缀标注）

| 证据标识 | 定义与边界 | 允许宣称范围 |
| --- | --- | --- |
| **`[REAL-DEVICE]`** | 在真实操作系统桌面、真实游戏客户端（如星露谷 + SMAPI）、真实音频硬件、真实网络与真实平台测试账号上跑通的端到端验收。 | 唯一允许将涉及硬件/外部游戏/真实直播平台的工单闭环为 **`DONE`** 的依据。 |
| **`[E2E-HOST]`** | 通过 Playwright / Vitest E2E 拉起真实编译后的 Electron 主进程、Preload、渲染窗与磁盘数据库/打包产物的宿主级端到端测试。 | 证明宿主集成、Electron 45 运行期兼容性、IPC 与本地存储链路真实可用。 |
| **`[SIMULATION]`** | 基于 `tools/mock-harness`（星露谷剧本 `S01–S07`、弹幕风暴回放）或临时目录/Fake Adapter 的确定性单测与回环集成测试。 | 证明核心状态机、契约校验与异常处理逻辑正确；**不得冒充真机/真实平台运行通过**。 |
| **`UNVERIFIED / STUB`** | 代码尚未接线外部服务，或仅存在桩实现/占位接口。 | 必须在 [TRACEABILITY.md](./TRACEABILITY.md) 与 UI 显式标出缺口。 |

---

## 二、7 态工单诚实封口规则

在 [ROADMAP.md](./ROADMAP.md) 与 [CURRENT.md](./CURRENT.md) 中，工单状态遵循：
`PENDING → NEXT → DOING → IMPLEMENTED_UNVERIFIED / BLOCKED → DONE | REOPENED`

1. **纯本地基建/库/工具工单**（如 `@workbench/runtime-core`、`node:sqlite` 迁移、`tools/evolution-lite`）：若所有代码、覆盖率、门禁、Electron 宿主测试及打包均已实测通过，可标记为 **`DONE`**。
2. **涉及真实游戏、真实直播平台、真实声音硬件、社交平台、跨设备联机或真实外部 CLI 的工单**：在未完成 `[REAL-DEVICE]` 实机人工或实机监控验收前，**最高只能标记为 `IMPLEMENTED_UNVERIFIED`**，并明确记录缺少哪项外部条件或真机测试。
3. **依赖外部账号/Key/环境而无法执行**：标记 **`BLOCKED`** 并产出结构化阻塞说明。

---

## 三、四道自动化准入门禁（`pnpm verify:gate`）

每次代码提交前（`.githooks/pre-commit` 自动强制执行）必须全部通过以下 7 项检查，**0 跳过 / 0 放宽**：

1. **Gate 1 — 类型与架构边界**：`pnpm typecheck`（TS `strict: true` + `noUncheckedIndexedAccess: true`）+ `dependency-cruiser`（锁死渲染层禁触 SQLite/密钥/直接调模型、Evolution Plane 与 Runtime Plane 物理隔离）+ Python `ruff` + `mypy --strict`。
2. **Gate 2 — 许可证、密钥、漏洞与脚本语法**：
   - `license-scanner` 扫描 `packages/`、`apps/`、`services/`、`tools/`、`mods/`（零明文 API Key、零 UNLICENSED 源码痕迹、零 GPL 传染源、完整 [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)）；
   - `pnpm audit --audit-level high` 零高危/严重漏洞；
   - `luac -p` 校验 DST Lua 语法。
3. **Gate 3 — 确定性单测与覆盖率**：核心逻辑包与 V2 新增基础设施包（`runtime-core`、`local-store`、`persona-brain`、`model-gateway`、`game-bridge-mcp`、`live-stream-hub`、`tools/evolution-lite`）分支覆盖率必须 ≥ **90%**；Python 音频服务 `pytest` 全绿；7 个星露谷卡死回归剧本 `S01–S07` 全绿。
4. **Gate 4 — 回环契约 E2E**：15 秒内跑通全链路回环断言。

补充宿主验证命令：
- 构建打包：`pnpm --filter @workbench/desktop-host build` 与 `electron-builder --mac dir --arm64`
- 真实 Electron E2E：`pnpm exec vitest run --config vitest.e2e.config.mts apps/desktop-host/e2e/desktop.e2e.spec.ts apps/desktop-host/e2e/v2-kernel.e2e.spec.ts`

---

## 四、阶段性总体验收里程碑（P0–P5 退出门槛）

| 阶段 | 核心退出标准 |
| --- | --- |
| **P0（已完成）** | `@workbench/runtime-core` 接入 Electron 主进程、`node:sqlite` 替换 `better-sqlite3`（迁移/事务/自愈/回滚 + 打包）、`Evolution Engine Lite` 隔离闭环与全量 V2 文档体系落盘。 |
| **P1（单角色核心）** | `char_xiaojing` 12 域 + 最小 `LifeRuntime` + 跨平台真实说话/口型联动 + 诚实 4 级额度矩阵 + 五类记忆级联真删除 + V2 壳层拆解与多主题底座（P1 落地 Obsidian Tide 壳层，后续按 `ADR-003` 以 Tidepaper 为主基线演进）+ 星露谷 AI-First 12 个场景与真实急停/接管 `[REAL-DEVICE]` 验证。 |
| **P2（创作与真实联机）** | 攻略学习闭环 + 第三方插件独立进程隔离 + 双向 MCP/Skills + 生图/3D+Blender VRM/像素导出 + CrossPet 全量合法导入 + 人类与小鲸星露谷真实联机分工 `[REAL-DEVICE]`。 |
| **P3（表演/直播/浏览器）** | SVS/SVC 多轨舞台表演 + 真实平台测试直播间闭环 + `ComputerUseLease` 与 Per-Character `BrowserProfile` 隔离 + Digital Life L1 + 多被动桌宠同屏。 |
| **P4（完全闭环与自演进）** | 小鲸长时真实端到端稳定验收 + Social L2→L3 授权闭环 + Evolution Engine Full 脱敏遥测复现与灰度回滚。 |
| **P5（多角色与跨设备生态）** | 多完整自主 AI 角色与账号记忆隔离 + 跨设备多人协作 `CoopRuntime Full` + Terraria / DST / Minecraft 真机解冻。 |

---

## 五、`V2-P1-06` AI-First 游戏 Agent 与控制权验收基线（融合自 Blueprint 17）

### 5.1 必须生效的 13 项快捷控制语义（允许用户自定义快捷键）

| 命令 | 真实执行层语义（禁止仅改 UI 状态） |
| --- | --- |
| `Stop` / `Pause AI` / `Resume AI` | 立即取消在飞动作并停发控制写入 / 暂停自主循环 / 恢复协同自主模式 |
| `Take Over` / `Release Control` | 人类接管游戏角色控制租约（仅 `Take Over` / UI 开关 / `F7`；普通物理键鼠不触发，见 `ADR-004`）/ 释放并归还 AI |
| `Follow Me` / `Stay Here` | 尝试跟随人类玩家 / 在安全可行位置待命 |
| `Do This` / `Go Fish` / `Go Mine` / `Cancel Task` | 下发直接任务指令（优先于 AI 偏好但受规则/权限约束）/ 取消当前任务并交还租约 |
| `What Are You Doing?` / `Show Plan` | 查询当前目标、动作、简短理由、备选方案及正在参考的知识来源与置信度 |

### 5.2 12 项核心验收场景（全部通过 + 真机验证方可达 `DONE`）

1. **背包满了**：综合评估建箱、存放、出售、回农场等方案并校验真实结果；严禁只触发固定回家规则。
2. **自主钓鱼**：结合天气、时间、目标与兴趣主动提出或决定钓鱼（而非下雨强制钓鱼）。
3. **临时改变计划**：发现新机会时重新评估，若影响共同承诺则提前与用户沟通。
4. **攻略学习**：检索多份攻略时保留来源、版本、Mod 条件与置信度。
5. **不盲从攻略**：攻略与当前存档、版本或实际观察不符时拒绝盲执行并说明原因。
6. **经验学习**：一次行动失败后更新失败条件与负经验，避免无条件机械重复。
7. **建议协商**：用户提出普通建议（如去钓鱼），AI 可结合当前计划同意、婉拒或提出折中方案。
8. **明确指令**：用户下达明确任务指令（如去矿洞），AI 优先完成并在结束后交还控制模式。
9. **紧急停止**：触发 `Stop` 后立即取消当前动作且不再发送新的控制动作。
10. **手动接管**：人类通过 `Take Over` / `F7` 明确接管后，AI 绝不争抢同一游戏角色；普通物理键鼠输入不改变 `GameCharacterControlLease`（`ADR-004` / T-M6-73），但会撤销 OS 级 `ComputerUseLease`。
11. **任务结束与过期隔离**：任务完成/取消后退回约定模式；旧会话/旧世代在途指令被拒绝。
12. **版本变化识别**：针对旧游戏版本的攻略显式标记适用性不确定，而非当成当前事实。

---

## 六、P2 阶段近期实测状态快照（随工单推进滚动更新）

- **`V2-P2-01`..`V2-P2-04`**：均已通过 `pnpm verify:gate` 7/7 与 Electron 45 E2E，因缺少真实星露谷联机客户端、外部新 CLI、在线生图 Key 或本机 Blender 二进制，诚实保持 `IMPLEMENTED_UNVERIFIED`。
- **`V2-P2-05`（Character Bible、2D/Live2D QA 与 CrossPet 全量导入）**：`character-studio-v2.spec.ts`（含随包 30 角色真实目录全量导入、`.provenance.json`、`CC BY-NC-SA 4.0` 直播/商用拦截）、`verify:gate` 7/7 与 Electron 45 E2E 全绿；外部真实 Cubism `.moc3` 舞台渲染切换待 `V2-P3-01` 实机补验，状态记为 `IMPLEMENTED_UNVERIFIED`。
- **`V2-P2-06`（11 步游戏像素流水线与 Stardew Avatar Mod 导出，`DONE`）**：`dotnet build` Release 编译暂存 `WhaleIsleAvatar.dll`（0 警告）、`pixel-avatar-v2.spec.ts`（4/4 PASS）、`verify:gate` 7/7 与 Electron 45 E2E 全绿；2026-11-26 `[REAL-DEVICE]` 真机目视核验通过——游戏内玩家外观为蓝鲸女仆像素形象（蓝紫长发 + 白蓝女仆装），与导出贴图 `stardew-sprite-50c65bb7.png`（192×256，2x）正/背帧一致，`move_to` 移动落位与 `use_tool` 浇水动作帧正常，BWF `get_state` 与画面 HUD 逐项吻合（证据 `artifacts/acceptance/P2-06-*.png`，详见 [P2-pixel-stardew-avatar-verification.md](./evidence/P2-pixel-stardew-avatar-verification.md)；1×/4× 档未逐一进图目视，sheet 全帧已经流水线 QA 校验）。
- **`V2-P2-07`（十态 `AssetRegistry`、舞台/声音工坊、商用清源与一键回滚）**：纯本地资产治理与创作闭环，`asset-registry-v2.spec.ts`（3/3 PASS）、`verify:gate` 7/7 与 Electron 45 E2E（v1→v2→回滚→SHA-256→商业清源阻断）全绿，状态记为 `DONE`。
- **`V2-P2-08`（`CoopRuntime` v1 星露谷人机联机协作）**：`coop-runtime.spec.ts`（5/5 PASS，90% 分支覆盖）、本机真实 `Mods/` 兼容扫描（`v2CoopModCompat`）、`verify:gate` 7/7 与 Electron 45 E2E 全绿；双端真实游戏客户端开房协同实玩待 `[REAL-DEVICE]`，状态记为 `IMPLEMENTED_UNVERIFIED`。

## 七、歌声与舞台形象路线的验收口径（ADR-005 · 2026-11-27）

> owner 原话：「核心评价标准是角色声音自然、生动、有自己的风格，形象与动作灵活，整套系统能够自动化运行并持续扩展，**而不是单纯完成技术接口接入**」。

| 判据 | 什么算达成 | 什么**不算**达成 |
| --- | --- | --- |
| 声音自然生动 | `[REAL-DEVICE]` 真人试听能听出「是她唱的」，音域/换气/咬字/颤音符合 `SingingProfile` | 探针返回 `available`、接口返回 200、时长对齐 |
| 形象动作灵活 | `[REAL-DEVICE]` 真实 `.vrm` 在舞台窗口出画面，1080p60 帧率达标，全身骨骼 + 表情 + 口型 + 节拍同步可见 | `inspectState()` 返回一份 BlendShape 快照 |
| 系统自动化运行 | 点歌 → 自动演唱 → 自动混音 → 自动口型与舞蹈 **无人值守**跑完，失败时诚实降级并给出人话原因 | 手工点一次按钮跑通 |
| 持续扩展 | 新歌声引擎/新渲染器只实现接口 + 声明能力，不改动既有形态与角色核心状态 | 改一堆既有代码让它跑起来 |

**封口规则（不因 §2 的通用规则而放松）**：

- `V2-P3-07`~`V2-P3-09` 系歌声/形象类工单，**最高只能标 `IMPLEMENTED_UNVERIFIED`**，直到有**真实素材**（owner 提供的授权声源与合规 `.vrm`）与**真实听感/真机画面**证据。
- **PoC 通过 ≠ 需求达成**：单测、回放、沙盒、仿真渲染图**都不能**用来证明「声音自然生动」或「形象动作灵活」——这两条只有真人试听与真机画面能证。
- 「用别人的演唱换一个音色」**不构成**「已实现角色演唱风格」；SVC 只交付音色，SVS / SVS+SVC 才交付演唱风格。评审时须核对交付的是哪一半。
- 普通 TTS / GPT-SoVITS 的输出**不得**作为 SVS/SVC 验收样本（沿用 `SingEngine` 现有 `ttsClone` 单列 + 强制告警口径）。

## 八、P3 阶段近期实测状态快照

- **`V2-P3-01`（统一表演系统：`SingEngine` SVS/SVC + 歌词时钟 + 舞蹈 + 2D/3D `StageRuntime`）**：`performance.spec.ts` + `stage-runtime.spec.ts`（6/6 PASS，合并 90.88% 分支覆盖）、`verify:gate` 7/7 与 Electron 45 E2E 4 套件全绿，详见 [P3-performance-stage-verification.md](./evidence/P3-performance-stage-verification.md)；2026-11-26 真机补验已完成能自动的部分：新增 `services/sing-worker` 并把 `SingEngine.workerEndpoint` 真正接上（**此前从未注入，`probeBackends` 必然双 unavailable、探测是假的**），真机三层探测 `Electron → sing-worker(18880) → GPT-SoVITS(9880)` 跑通，SVS/SVC 如实 `unavailable`、普通 TTS 单列 `ttsClone` 并强制带「普通 TTS 不得当作 SVS/SVC 使用」告警；歌词时钟真实墙钟度量 max 偏差 25ms / P95 25ms；跨 4 后端状态 `retained=true`；GPT-SoVITS 真实推理实测 HTTP 200 / 1.01s / 32000Hz / 2580ms（属 TTS 非唱歌，不置 `realNeuralInferenceVerified`）；pet-stage 实为 WebM 视频渲染（0 canvas、60.4 FPS、0 丢帧），无 `.moc3`/`.vrm` 资产故画布观感无从谈起。2026-11-26 点歌台宿主接线（[P3-song-console-host-verification.md](./evidence/P3-song-console-host-verification.md)）：`v2:song-*` 五路 IPC + `SongConsole` + audio-ai-worker `/api/song/*` + SQLite `song_cache_index` + 首切片播放回执打通，缓存键覆盖源文件指纹与声线/调参，宿主单测 15/15、内核 26/26、Python 61/61、真实 Electron IPC E2E 通过（无后端场景逐项 unavailable，`lastPlayback` 如实为 null）；仍缺：合法 Cubism `.moc3` / `.vrm`、歌声合成（SVS）与音色转换（SVC）后端权重及索引、真实五组情绪参考音频、Demucs/RVC/曲库实机验证；状态维持 `IMPLEMENTED_UNVERIFIED`。
- **`ADR-003` UI/UX Tidepaper 主基线升级（`REQ-UI-01`）**：工作台已切换为潮汐纸 Tidepaper（晨雾 Mist 默认 + 夜潮 Night Tide + 5 强调色）并保留 Obsidian Tide / Tide Deep 可选切换，接入 V2-P2 与 V2-P3-01 实盘操作面板；`verify:gate` 7/7 与 Electron 45 E2E 4 套件（含 WCAG AA 4.5:1 对比度校验）全绿，详见 [P3-tidepaper-ui-verification.md](./evidence/P3-tidepaper-ui-verification.md)。
- **`V2-P3-02`（`LifeRuntime` 驱动的直播中控与 OBS 舞台）**：`live-runtime.spec.ts`（`91.66%` 分支覆盖，100% Funcs/Lines）、四重版权点歌拦截、礼物合并、OBS 舞台同步、`verify:gate` 7/7 与 Electron 45 E2E 4 套件全绿，详见 [P3-live-runtime-obs-verification.md](./evidence/P3-live-runtime-obs-verification.md)；OBS 本地闭环已实测（obs-websocket 5.7.6 真实握手、独立测试场景 browser_source、overlay 事件前后帧差 13186→19775 B、OBS 窗口实拍可见卡片、输入电平 44 帧峰值 0.0884，见 [P3-02-obs-local-closure-verification.md](./evidence/P3-02-obs-local-closure-verification.md)），并记录本机 OBS 33.0.3 浏览器源硬件加速开启时全黑（关闭正常，已还原设置）；真实线上直播间测试账号与 OBS Studio 实机开播待 `[REAL-DEVICE]`，状态记为 `IMPLEMENTED_UNVERIFIED`。
- **`V2-P3-03`（受控 Browser Use 与 Computer Use）**：`AccountVault` / Per-Character Browser Profile 隔离、`ComputerUseLease` 设备级单主控与用户物理输入 ≤1s 抢占、确定性浏览器 runner、CAPTCHA `awaiting_human` 交接、P5 一次性 token；P3-03 专项单测 **22/22 PASS**、runtime-core **`90.16%` 分支**、`verify:gate` 7/7 与 Electron 45 E2E Part 1 **3/3** + `ui.e2e` **9/9** 全绿，含 ADR-004 强制回归（游戏租约不受用户输入影响），详见 [P3-browser-computer-use-verification.md](./evidence/P3-browser-computer-use-verification.md)；2026-11-26 3c 真实注入接线完成——自研 Swift helper（CoreGraphics CGEvent）+ `[E2E-HOST]` 真机注入 e2e 通过（live 模式指针精确落位读回、合成事件不误伤租约、无权限 fail-closed 降级），状态转 `DONE`；macOS 打包态 TCC 授权与 Windows SendInput 为后续发布工程项。
- **`V2-P3-07`（星露谷从 0 自动建档 / 联机房主 / 存储隔离与中文双保险，`DONE`；与 §七 ADR-005 歌声/舞台同名批次并行）**：`07A`–`07E` 全通——`shared-protocol/stardew-launch.ts`、MIT BWF 第 3 份增量补丁（程序化建档/房主状态/`EnsureLanguage`/`isUnclaimedFarmhand` 1.6 空位修补）、`WhaleIsleAvatar` `SyncDisplayName` 防覆写、`BwfMcpClient.ping()`（`mcp-client.ts` 92.59% 分支）与 `game-health.ts` 硬化、`stardew-launch-prefs.ts`（默认 `isolated` + 中文 XML 双保险）及中控台 UI 完成；`pnpm verify:gate` 7/7、Electron E2E `stardew-launcher.e2e` + `ui.e2e`（10/10）与 `[REAL-DEVICE]` 冷启动 R1（常规只读续玩 + `AutodriveRunner` 实动）/R2（后台隔离中文单机从 0 + P2-06 2× 形象 + `SaveGameInfo` 未覆写）/R3（后台隔离中文联机房主 + UDP 24642 + 2/2 小屋）/R4（旧版 BWF 1.81s 快败 `BWF_PATCH_MISSING` + 恢复能力位验证）/R5（真实 Electron 中控台点击「从 0 单机开玩」17.53s 真实拉起建档翻绿并还原清理）全绿，详见 [P3-stardew-auto-new-save-verification.md](./evidence/P3-stardew-auto-new-save-verification.md)。
- **`V2-P3-04K`（抖音只读真浏览器 CDP 驱动，`DONE`）**：读取路径从 Electron `BrowserWindow` 切到「真 Chrome + 独立持久 Profile + CDP（仅回环）」，Electron 驱动保留为回退；专用 Profile/单实例/退出只清 lock/ Cookie 只查名称/验证码停止保留窗口等红线全部落成，新增驱动与契约单测 24 例。`[REAL-DEVICE]` 复验（Chrome 158.0.8127.88）：未登录公开精选 60 卡、推荐探测 9 卡、关注探测 0 卡（账号无可读作品），生产冒烟连续两轮 `itemsRead=3 / ok=true`，**登录后全程未出现「验证码中间页」**；推荐流本轮置真，关注流仍不可运行。**明确口径：本轮没撞到验证码 ≠ 已解决风控，多日/多时段仍需继续观察。** 详见 [P3-04K-douyin-real-browser-verification.md](./evidence/P3-04K-douyin-real-browser-verification.md)。
