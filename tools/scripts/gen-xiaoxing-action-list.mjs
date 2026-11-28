#!/usr/bin/env node
/**
 * V2-P2-11F：小星（Gemini 娘 / 双子星灵 Astral Gemini）114 项动作清单 V2.0 生成器。
 *
 * 输入（事实源）：
 *   ① `packages/pet-renderer/assets/blue-whale-maid/manifest.json` —— 仓内 **114 份真实 WebM**
 *      的动作语义与槽位/分类归属（39 槽位 + 75 氛围 = 114），逐项可对照；
 *   ② `packages/pet-renderer/assets/gemini-astral/` 的 rev3 身份锚点与五张阶段 A 基准图
 *      （异色瞳方向、发饰侧、披肩侧、双星交轨徽记、胸衣包覆 → 身份锁禁改项）。
 *
 * 输出：
 *   - `packages/pet-renderer/assets/gemini-astral/action-list-v2.json`（清单 SSOT，机器可读）
 *   - `docs/v2/evidence/V2-P2-11-xiaoxing-action-list-v2.md`（评审稿，人可读）
 *
 * ★ 诚实边界：
 *   1. 本清单是 **Agent 起草** 的 V2.0 草案，**尚未经 Owner 逐项确认**——需求书原话「采用
 *      Owner 已确认的清单」的那份原文始终未随附。确认后方成为冻结基线。
 *   2. 动作**语义**沿用 114 份存量资产的既有语义（可对照、可继承节奏），
 *      但**呈现**全部改写为小星：猫耳/猫尾/双丸子头/星空魔法少女/双星交轨徽记。
 *   3. 严禁复用 dsh-pet 的大肥鱼外观、站姿、睡姿**提示词正文**（其素材为 CC BY-NC-SA 4.0，
 *      且描述对象是另一个角色）——本清单只引用「动作语义」，不引用任何外观描述。
 *   4. **禁镜像**：异色瞳（观察者左紫右金）+ 不对称服装（发饰在角色左侧、披肩在左肩）
 *      → 全部 114 条 `mirrorAllowed: false`；侧视图必须实拍，不得由正面镜像得出。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');
import { PetActionKindSchema, PetActionStateSchema } from '../../packages/shared-protocol/dist/index.js';

const BUILTIN_MANIFEST = join(repoRoot, 'packages/pet-renderer/assets/blue-whale-maid/manifest.json');
const OUT_JSON = join(repoRoot, 'packages/pet-renderer/assets/gemini-astral/action-list-v2.json');
const OUT_MD = join(repoRoot, 'docs/v2/evidence/V2-P2-11-xiaoxing-action-list-v2.md');

/**
 * 生成硬参数（与仓内既有实现一致，不是新发明）。
 *
 * 来源：dsh-pet 母版规范（2160×1215 母版 / 10% 安全线 / 24fps / 10s 分镜）
 * ＋ 鲸屿 `image-pipeline.ts` 的 `planNormalize`（身高 90%、footlineRatio 0.97、水平居中）。
 */
const GLOBAL_BASELINE = {
  stage: { width: 640, height: 360, fps: 24, durationMs: 10042 },
  master: { width: 2160, height: 1215, safeAreaRatio: 0.1 },
  normalize: { heightRatio: 0.9, footlineRatio: 0.97, align: 'horizontal-center' },
  codec: { container: 'webm', codec: 'vp9', alpha: 'ALPHA_MODE=1' },
  identityAnchor: {
    filePath: 'packages/pet-renderer/assets/gemini-astral/gemini-astral-anchor.png',
    revision: 'rev3',
    sha256: 'f9b03735ca5acd6f5ce282189cd5546820a92bc05bbff555488bcae08429b2e4',
  },
  identityLocks: [
    '异色瞳方向固定：正面观察者左紫右金，**永不可互换**',
    '双丸子头 + 猫耳 + 蓬松猫尾；发饰固定在角色左侧（正面观察者右侧）',
    '不对称星图披肩固定在角色左肩',
    '双星交轨徽记（紫星核 + 金星核 + 倾斜轨道环）贯穿发饰 / 胸前 / 腰间 / 靴侧',
    '胸衣完整包覆胸部，不画任何轮廓线；仅上胸留一小片平坦无特征皮肤',
    '裙腰在肚脐正下方一点点；裸露带仅露脐及下少许',
  ],
  acceptanceBaseline: [
    '机检·画幅：640×360，24fps，时长 10.042s（±1 帧）',
    '机检·Alpha 真值：必须抽帧实测 hasAlpha / alphaOpaqueRatio，**不采信生成器声明**',
    '机检·黑帧：blackFrameRatio ≤ 0.01',
    '机检·脚底基线：footlineDeviationPx ≤ 8（归一化后底边落在 0.97）',
    '机检·水平居中：主体包围盒水平居中偏差 ≤ 2%（落点以脚底接触点为准，非 bbox）',
    '机检·禁镜像：清单 mirrorAllowed=false，产物不得含 scaleX(-1) 语义；侧视图须实拍',
    '机检·Loop 段：首尾帧像素级一致（loopSeamless=true）；一次性段首尾帧 sha256 留档',
    '人检·身份锁：六条禁改项逐项核对，任一漂移即整条重做',
    '人检·表演：动作语义达成 + 5s 内可读 + 与槽位气质一致',
  ],
  generationRedLines: [
    '**纯文本生成**：不得以任何第三方角色图（含大肥鱼 114 资产帧）作为输入或参考',
    '单张输入只能是 rev3 锚点或五张阶段 A 基准图，且只作**身份锚**不作动作参考',
    '提示词正文必须重写，不得复用 dsh-pet 的大肥鱼外观 / 站姿 / 睡姿描述',
    '批量提交前须有预算闸门（MediaBudget）与 Provider 授权凭据',
  ],
  eventVocabulary: {
    idle_enter: '进入待机态',
    patrol_move: '桌面自主巡逻移动',
    rice_level: '饭碗米量档位变化',
    voice_speak: '语音播报',
    danmaku: '直播弹幕到达',
    work_start: '跟随工作开始',
    work_end: '跟随工作结束',
    game_action: '游戏动作回执',
    pet_bump: '用户戳一下',
    startle: '突发惊吓',
    music_start: '开始播放音乐',
    idle_long: '长时间空闲',
    sleep_enter: '进入睡眠',
    sleep_loop: '睡眠循环段（由入睡段播完接力）',
    sleep_exit: '退出睡眠',
    ambient_idle: '空闲氛围链',
  },
};

/**
 * 39 条槽位动作。
 * 行格式：[`参考资产名`, `小星呈现名`, `槽位`, `kind`, `触发事件`, `表情`, `视角`, `场景`, `道具`, `表演要点`]
 */
const SLOT_ITEMS = [
  ['待机呼吸休闲', '星空待机·轻呼吸', 'idle', 'LOOP', 'idle_enter', '中性微笑', '正面', '星夜室内', '', '呼吸与猫尾轻摆同相；双星徽记随呼吸微亮；循环段首尾帧相位一致'],
  ['螃蟹走路', '螃蟹式横挪', 'walk', 'DIRECTIONAL', 'patrol_move', '俏皮眨眼', '侧面', '草地', '', '侧向横挪，双丸子头随惯性晃；脚底贴地不滑步'],
  ['原地漂浮踏步', '原地漂浮踏步', 'walk', 'LOOP', 'patrol_move', '轻松', '正面', '草地', '', '脚尖点地悬浮感，猫尾拖曳出星尘'],
  ['原地左转奔跑', '原地左转奔跑', 'walk', 'DIRECTIONAL', 'patrol_move', '认真', '侧面', '草地', '', '起跑-左转-刹停；发饰在角色左侧不得越位'],
  ['吃白饭', '吃白饭', 'eat_rice', 'ONE_SHOT', 'rice_level', '满足', '正面', '餐桌', '白饭碗', '双手捧碗，猫尾随咀嚼轻点'],
  ['吃Token', '吃 Token', 'eat_rice', 'ONE_SHOT', 'rice_level', '俏皮', '正面', '餐桌', '星屑 Token 点心', '把 Token 当零嘴吞下，末帧露出满足表情'],
  ['吃早餐', '吃早餐', 'eat_rice', 'ONE_SHOT', 'rice_level', '清爽', '正面', '餐桌', '早餐碟', '晨光斜照，咬第二口时眨眼'],
  ['吃午餐', '吃午餐', 'eat_rice', 'ONE_SHOT', 'rice_level', '满足', '正面', '餐桌', '', '正午光斑，夹菜动作清晰'],
  ['吃晚餐', '吃晚餐', 'eat_rice', 'ONE_SHOT', 'rice_level', '放松', '正面', '餐桌', '', '暖灯氛围，咀嚼放慢'],
  ['大口吃零食', '大口吃零食', 'eat_rice', 'ONE_SHOT', 'rice_level', '开心', '正面', '星夜室内', '零食袋', '腮帮鼓起，碎屑掉落（末帧清场）'],
  ['女仆屈膝礼仪', '屈膝星空礼仪', 'happy_maid', 'ONE_SHOT', 'voice_speak', '端庄微笑', '正面', '星夜室内', '', '屈膝同时双手交叠于腰前，双星徽记正对镜头'],
  ['优雅女仆舞', '优雅星舞', 'happy_maid', 'ONE_SHOT', 'voice_speak', '优雅', '正面', '小舞台', '', '旋身时披肩左肩不脱落；裙摆与尾迹同相'],
  ['深度思考碎碎念', '深度思考碎碎念', 'thinking_tail_wag', 'ONE_SHOT', 'work_start', '专注', '3/4 侧', '工作台', '星尘便签', '一手托腮一手点便签；猫尾卷成问号'],
  ['原地专心玩魔方', '原地专心玩魔方', 'thinking_tail_wag', 'ONE_SHOT', 'work_start', '专注', '正面', '工作台', '魔方', '手速渐快，末帧复原成星形'],
  ['写代码', '写代码', 'thinking_tail_wag', 'ONE_SHOT', 'work_start', '专注', '3/4 侧', '工作台', '键盘与星屏', '敲击节奏与星屏字符滚动同步'],
  ['轻快记录', '轻快记录', 'thinking_tail_wag', 'ONE_SHOT', 'work_start', '轻快', '3/4 侧', '工作台', '记录本', '边写边点头，笔尖甩出星屑'],
  ['下五子棋', '下五子棋', 'thinking_tail_wag', 'ONE_SHOT', 'work_start', '专注', '正面', '棋盘', '五子棋盘', '落子瞬间星屑溅开；获胜时眨眼'],
  ['玩水枪', '玩星光水枪', 'rage_spray', 'ONE_SHOT', 'pet_bump', '生气鼓腮', '正面', '星夜室内', '星光水枪', '喷出的是星尘水花而非普通水（保留「反击」语义，换视觉母题）'],
  ['用鲸鱼尾巴拍打地面', '用猫尾拍打地面', 'rage_spray', 'ONE_SHOT', 'pet_bump', '不满', '背面', '星夜室内', '', '蓬松猫尾拍地（**大肥鱼尾 → 猫尾**，属角色专属替换项）'],
  ['被吓一跳', '被吓一跳', 'clumsy_panic', 'ONE_SHOT', 'startle', '惊慌', '正面', '星夜室内', '', '整体弹起，猫耳竖起，披肩甩幅可控'],
  ['原地重力下蹲压缩', '原地重力下蹲压缩', 'clumsy_panic', 'ONE_SHOT', 'startle', '紧绷', '正面', '草地', '', '下蹲压缩后弹回，脚下星尘环扩散'],
  ['打瞌睡被惊醒', '打瞌睡被惊醒', 'clumsy_panic', 'ONE_SHOT', 'startle', '迷糊转惊', '正面', '星夜室内', '', '点头瞌睡→猛然惊醒；**与睡眠三段 start 段语义互斥，不得同时触发**'],
  ['偷吃零食被抓住', '偷吃零食被抓住', 'clumsy_panic', 'ONE_SHOT', 'startle', '心虚', '正面', '厨房', '零食', '手忙脚乱藏零食，猫尾炸毛'],
  ['玩游戏气急败坏', '玩游戏气急败坏', 'game_focus', 'ONE_SHOT', 'game_action', '气鼓鼓', '3/4 侧', '游戏桌', '手柄', '连拍手柄，屏幕反光映在异色瞳上（**左紫右金不得反色**）'],
  ['原地敲击桌面互动', '原地敲击桌面互动', 'game_focus', 'ONE_SHOT', 'game_action', '雀跃', '正面', '工作台', '', '指尖敲桌，节拍与猫尾同相'],
  ['原地蹲下玩玩具汽车', '原地蹲下玩玩具汽车', 'game_focus', 'ONE_SHOT', 'game_action', '开心', '3/4 侧', '游戏桌', '玩具汽车', '蹲姿重心稳，猫尾贴地不穿模'],
  ['拆礼物', '拆礼物', 'game_focus', 'ONE_SHOT', 'game_action', '惊喜', '正面', '星夜室内', '礼盒', '拆开瞬间星屑迸发，礼物内是双星徽记小挂坠'],
  ['小提琴演奏', '星弦演奏', 'sing_stage', 'ONE_SHOT', 'music_start', '陶醉', '正面', '小舞台', '星弦琴', '弓法换弦时星屑随弓毛飘散'],
  ['吹笛子', '吹笛子', 'sing_stage', 'ONE_SHOT', 'music_start', '沉浸', '3/4 侧', '小舞台', '长笛', '闭眼吹奏，猫耳随呼吸微动'],
  ['悠闲哼歌', '悠闲哼歌', 'sing_stage', 'ONE_SHOT', 'music_start', '惬意', '正面', '星夜室内', '', '晃身哼唱，披肩左肩随节拍摆动'],
  ['轻快摇摆舞', '轻快摇摆舞', 'sing_stage', 'ONE_SHOT', 'music_start', '开心', '正面', '小舞台', '', '左右摇摆，尾迹画弧不越出画面'],
  ['可爱宅舞', '可爱宅舞', 'sing_stage', 'ONE_SHOT', 'music_start', '元气', '正面', '小舞台', '', '宅舞手势固定：星形手势 + 猫爪手；**不得复用大肥鱼手势正文**'],
  ['原地跳跃抓碎头顶物品', '原地跳跃抓碎头顶物品', 'sing_stage', 'ONE_SHOT', 'music_start', '嬉闹', '正面', '星夜室内', '', '跳起抓碎物件，碎屑不落在角色本体上'],
  ['原地小憩沉眠', '原地小憩沉眠', 'hungry_lazy', 'ONE_SHOT', 'idle_long', '困倦', '正面', '星夜室内', '', '坐姿打盹；**这是氛围向小憩，与 sleep_mute 三段是两条不同路径**'],
  ['哈欠连天', '哈欠连天', 'hungry_lazy', 'ONE_SHOT', 'idle_long', '困倦', '正面', '星夜室内', '', '连续哈欠，末帧眼皮下垂'],
  ['晨间刷牙', '晨间刷牙', 'hungry_lazy', 'ONE_SHOT', 'idle_long', '清爽', '正面', '洗手台', '牙刷', '晨光氛围；嘴里泡沫用星屑替代（避免写实泡沫遮挡面部）'],
  ['睡觉-循环', '睡觉-循环', 'sleep_mute', 'LOOP', 'sleep_loop', '闭眼安睡', '3/4 侧', '卧室', '', '**循环段**：呼吸起伏与猫尾同相；首尾帧像素级一致（loopSeamless）'],
  ['睡觉-开始', '睡觉-开始', 'sleep_mute', 'ENTER', 'sleep_enter', '闭眼安睡', '3/4 侧', '卧室', '', '**入睡过渡**：躺下→合眼，一次性；播完自动接循环段'],
  ['睡觉-起来', '睡觉-起来', 'sleep_mute', 'EXIT', 'sleep_exit', '迷糊', '3/4 侧', '卧室', '', '**醒来过渡**：睁眼→坐起，一次性；播完回 idle'],
];

/**
 * 75 条氛围动作。
 * 行格式：[`参考资产名`, `小星呈现名`, `分类`, `表情`, `视角`, `场景`, `道具`, `表演要点`]
 */
const AMBIENT_ITEMS = [
  ['三球抛接', '三星球抛接', '玩', '开心', '正面', '草地', '三颗迷你星球', '抛接三颗发光星球，猫尾随球轨迹摆动'],
  ['东张西望', '四处张望', '小动作', '好奇', '3/4 侧', '星夜室内', '', '左右转头寻找，猫耳跟随转向'],
  ['中秋赏月吃月饼', '中秋赏月·吃月饼', '吃', '惬意', '正面', '中秋庭院', '月饼', '举月与食饼同镜；月光用星屑替代'],
  ['余额-分文不剩', '米量-分文不剩', '余额', '欲哭', '正面', '星夜室内', '空星尘袋', '倒空空袋，猫耳下垂'],
  ['余额-数金皱眉', '米量-数金皱眉', '余额', '皱眉', '正面', '工作台', '星尘币堆', '数着数着皱眉，币粒从指缝滑落'],
  ['余额-袋空如洗', '米量-袋空如洗', '余额', '无奈', '正面', '星夜室内', '空袋', '翻遍口袋只掉出一颗星屑'],
  ['余额-金袋叮当', '米量-金袋叮当', '余额', '得意', '正面', '星夜室内', '星尘钱袋', '晃钱袋叮当响，猫尾随之打拍'],
  ['余额-钱袋如常', '米量-钱袋如常', '余额', '平静', '正面', '工作台', '钱袋', '收好钱袋，继续手上的事'],
  ['余额-钱袋满溢', '米量-钱袋满溢', '余额', '惊喜', '正面', '工作台', '满溢钱袋', '钱袋满到溢出来，末帧接住'],
  ['侧身急躁跑', '侧身急躁踱步', '小动作', '不耐烦', '侧面', '草地', '', '来回踱步，披肩甩动幅度大'],
  ['写福字', '写星愿签', '时节', '专注', '3/4 侧', '年末案几', '星愿签与笔', '写星愿签；字形用星轨而非「福」字'],
  ['凭空生花', '掌心生星花', '玩', '惊喜', '正面', '星夜室内', '', '掌心绽出星花，花瓣即星屑'],
  ['动物环绕', '星灵小兽环绕', '小动作', '好奇', '正面', '草地', '', '数只小星灵绕身飞，猫尾跟着转'],
  ['变鸽子', '化作星鸽', '玩', '俏皮', '正面', '草地', '', '身形化作星鸽盘旋再还原（**角色专属替换项**）'],
  ['吃冰淇淋融化', '吃星星冰糕融化', '吃', '满足', '正面', '餐桌', '星星冰糕', '冰糕沿勺沿化开，末滴落桌面'],
  ['吃大闸蟹', '吃星辉大闸蟹', '吃', '满足', '正面', '餐桌', '大闸蟹', '掰蟹壳，壳内星辉微光'],
  ['吃年糕', '吃年糕', '吃', '开心', '正面', '餐桌', '年糕', '拉丝年糕，猫尾跟着晃'],
  ['吃汤圆', '吃星馅汤圆', '吃', '幸福', '正面', '餐桌', '汤圆', '咬开露出星馅'],
  ['吃粽子', '吃粽子', '吃', '满足', '正面', '餐桌', '粽子', '解绳时粽叶轻响'],
  ['吃糖葫芦', '吃星糖葫芦', '吃', '俏皮', '正面', '街市', '糖葫芦', '举着糖葫芦转半圈再咬'],
  ['吃腊八粥', '吃腊八粥', '吃', '暖胃', '正面', '餐桌', '腊八粥', '捧碗喝粥，热气用星雾'],
  ['吃西瓜', '吃西瓜', '吃', '清爽', '正面', '夏日庭院', '西瓜', '咬一口露出星籽'],
  ['吃重阳糕', '吃重阳糕', '吃', '文静', '正面', '餐桌', '重阳糕', '细口品尝，糕面有星点桂花'],
  ['吃长寿面', '吃长寿面', '吃', '温馨', '正面', '餐桌', '长寿面', '挑起长面，猫尾轻摇'],
  ['吃青团', '吃青团', '吃', '好奇', '正面', '餐桌', '青团', '先闻后咬，馅是星紫色'],
  ['吃饭·碗饭', '吃饭·添饭', '吃', '满足', '正面', '餐桌', '饭碗', '添第二碗，手部动作清晰'],
  ['吃饭团', '吃饭团', '吃', '满足', '正面', '餐桌', '饭团', '握饭团小口咬'],
  ['吃饺子', '吃饺子', '吃', '满足', '正面', '餐桌', '饺子', '夹起饺子蘸醋，猫耳随热气抖'],
  ['吹气球', '吹星星气球', '玩', '俏皮', '正面', '星夜室内', '气球', '气球吹成星形，末帧泄气'],
  ['堆雪人', '堆雪人', '时节', '开心', '背面', '雪原', '雪人', '滚雪球垒身，顶端放双星徽记'],
  ['小幅度原地360度旋转展示', '原地小幅旋转展示裙摆', '小动作', '自信', '正面', '星夜室内', '', '小幅旋转展示裙摆与尾迹；**禁镜像故左右不对称必须保留原样**'],
  ['工作状态-原地踱步张望', '工作·原地踱步张望', '小动作', '走神', '侧面', '工作台', '', '踱步张望，猫尾低垂'],
  ['工作状态-垂头叹气冒汗', '工作·垂头叹气冒汗', '小动作', '疲惫', '3/4 侧', '工作台', '', '垂头叹气，汗珠用星屑代替'],
  ['工作状态-忙碌点按', '工作·忙碌点按', '小动作', '专注', '3/4 侧', '工作台', '键盘', '连续点按，手指节奏可读'],
  ['工作状态-思考冒泡', '工作·思考冒泡', '小动作', '思索', '3/4 侧', '工作台', '', '头顶冒思考泡泡（星形泡泡）'],
  ['工作状态-清点归档', '工作·清点归档', '小动作', '认真', '3/4 侧', '工作台', '星卷档案', '清点归档，动作有条理'],
  ['工作状态-雀跃庆祝', '工作·雀跃庆祝', '小动作', '雀跃', '正面', '工作台', '', '任务完成的小跳，猫尾竖起'],
  ['开心小跑', '开心小跑', '小动作', '开心', '侧面', '草地', '', '轻快小跑，披肩左肩不脱落'],
  ['扑克魔术', '扑克魔术', '玩', '得意', '正面', '星夜室内', '扑克牌', '牌变星屑再复原'],
  ['抽陀螺', '抽陀螺', '玩', '专注', '正面', '木质地板', '陀螺', '抽陀螺，星屑螺旋'],
  ['插茱萸赏菊', '插茱萸赏菊', '时节', '恬静', '3/4 侧', '庭院', '茱萸与菊', '插茱萸的手部特写'],
  ['摇扇纳凉', '摇星辉小扇纳凉', '小动作', '惬意', '正面', '夏日庭院', '小扇', '摇扇纳凉，风吹起披肩一角'],
  ['撸猫', '撸猫爪蹭蹭', '玩', '温柔', '3/4 侧', '星夜室内', '小猫', '轻抚流浪猫，猫耳舒展'],
  ['收红包', '收红包', '时节', '惊喜', '正面', '年末案几', '红包', '双手接住红包，星屑从封口飘出'],
  ['放孔明灯', '放星愿灯', '时节', '祈愿', '背面', '夜湖', '星愿灯', '**星愿灯**替代孔明灯；升空时星轨拖尾'],
  ['放河灯', '放河灯', '时节', '静谧', '3/4 侧', '夜河', '河灯', '河灯顺流，灯芯为星核'],
  ['放烟花', '放烟花', '玩', '惊叹', '背面', '夜空', '', '烟花绽放为双星形，猫耳后仰'],
  ['放风筝', '放星尾风筝', '玩', '开心', '侧面', '草地', '星尾风筝', '风筝拖出星尾长线，线与尾迹区分'],
  ['整体换装试色', '整体换装试色', '小动作', '期待', '正面', '星夜室内', '', '服装色彩在星屑中切换；**徽记结构不得变形**'],
  ['是啊，吃什么', '是啊，吃什么呢', '吃', '纠结', '正面', '餐桌', '', '托腮犹豫，末帧看向观众'],
  ['期待开饭', '期待开饭', '吃', '期待', '正面', '餐桌', '', '双手托腮望向饭菜方向'],
  ['涮火锅', '涮火锅', '吃', '满足', '正面', '餐桌', '小火锅', '夹菜下锅，热气升腾'],
  ['点击回应-傲娇生气', '点击·傲娇生气', '小动作', '傲娇生气', '正面', '星夜室内', '', '鼓起腮帮别过头，尾巴炸起'],
  ['点击回应-元气挥手', '点击·元气挥手', '小动作', '元气', '正面', '星夜室内', '', '高举手挥手，猫耳随动'],
  ['点击回应-害羞惊讶', '点击·害羞惊讶', '小动作', '害羞惊讶', '正面', '星夜室内', '', '双手捂脸从指缝偷看'],
  ['点击回应-开心跃动', '点击·开心跃动', '小动作', '开心跃动', '正面', '星夜室内', '', '原地轻跃，双丸子头弹跳'],
  ['点击回应-挠痒咯咯笑', '点击·挠痒咯咯笑', '小动作', '大笑', '正面', '星夜室内', '', '被挠腰后缩身大笑'],
  ['照镜子', '照镜子', '小动作', '自恋', '3/4 侧', '梳妆台', '手镜', '对镜整理发饰；**镜中不得出现左右翻转的异色瞳**'],
  ['碎碎念-发呆碎碎念', '碎碎念·发呆', '小动作', '发呆', '正面', '星夜室内', '', '目光放空，喃喃自语'],
  ['碎碎念-对屏碎碎念', '碎碎念·对屏', '小动作', '碎碎念', '正面', '工作台', '星屏', '侧对屏幕边打字边念'],
  ['碎碎念-擦桌碎碎念', '碎碎念·擦桌', '小动作', '唠叨', '正面', '餐桌', '抹布', '边擦桌边念叨'],
  ['穿针乞巧', '穿针乞巧', '时节', '专注', '3/4 侧', '庭院', '针线', '穿针引线的手部特写，线为星丝'],
  ['舞狮头', '舞狮头', '玩', '卖力', '背面', '节庆广场', '狮头', '背身舞狮；**背面不得出现正脸元素**'],
  ['荡秋千', '荡秋千', '玩', '开心', '侧面', '庭院', '秋千', '秋千摆动，猫尾向后飘'],
  ['萌化小幽灵', '萌化小幽灵', '时节', '温柔', '正面', '夜庭院', '小幽灵', '小幽灵被安抚后变成星点'],
  ['蓝鲸现世', '双子星灵现世', '小动作', '庄重', '正面', '星夜室内', '', '**角色专属替换项**：大肥鱼现世 → 双子星灵现世，徽记放大为双核'],
  ['蝴蝶蜜蜂环绕头顶开花', '星蝶环绕头顶开花', '玩', '惊喜', '正面', '草地', '', '星蝶绕头，头顶绽开花'],
  ['被落叶淹没', '被落叶淹没', '时节', '狼狈', '正面', '秋日庭院', '', '落叶盖住身体，只露猫耳'],
  ['被鼠标拖拽悬空反馈', '被鼠标拖拽悬空', '小动作', '慌张', '正面', '星夜室内', '', '身体被拖起，四肢小幅摆动'],
  ['装点圣诞树', '装点星愿树', '时节', '欢快', '背面', '节庆客厅', '星愿树', '**星愿树**替代圣诞树，顶端双星挂饰'],
  ['讨糖南瓜灯', '讨糖南瓜灯', '吃', '俏皮', '正面', '节庆夜街', '南瓜灯与糖', '一手提灯一手讨糖，猫尾打圈'],
  ['超大伸懒腰', '超大伸懒腰', '小动作', '舒展', '正面', '星夜室内', '', '夸张伸展，猫耳与尾巴同步拉长'],
  ['踢毽子', '踢毽子', '玩', '开心', '侧面', '草地', '毽子', '毽子为星团，踢出弧线'],
  ['骑木马', '骑星木马', '玩', '开心', '侧面', '庭院', '木马', '**星木马**；上下起伏与猫尾同相'],
  ['鲸鱼吐泡泡特效', '星辰吐泡泡特效', '玩', '欢快', '正面', '星夜室内', '', '**角色专属替换项**：吐出的泡泡是星辰不是鲸鱼'],
];

/** 分类权重（沿用生成器既有口径，保证氛围链手感不变）。 */
const CATEGORY_WEIGHT = { 吃: 16, 玩: 18, 时节: 12, 余额: 8, 小动作: 10 };

/** 事件接线现状（诚实标注：哪些事件已能驱动剧本通道，哪些还只是宿主侧事件）。 */
const EVENT_WIRING = {
  idle_enter: '已接线（待机槽位）',
  patrol_move: '已接线（巡逻）',
  rice_level: '宿主侧事件已存在，当前走情绪映射',
  voice_speak: '宿主侧事件已存在，当前走情绪映射',
  danmaku: '**未接线**：弹幕事件尚未直达渲染进程（需主进程桥接）',
  work_start: '宿主侧事件已存在，当前走情绪映射',
  work_end: '宿主侧事件已存在，当前走情绪映射',
  game_action: '宿主侧事件已存在，当前走情绪映射',
  pet_bump: '**已接线**：剧本通道已在跑（V2-P2-11C）',
  startle: '宿主侧事件已存在，当前走情绪映射',
  music_start: '宿主侧事件已存在，当前走情绪映射',
  idle_long: '宿主侧事件已存在，当前走情绪映射',
  sleep_enter: '**已接线**：睡眠三段（V2-P2-11E 真机验收通过）',
  sleep_loop: '**已接线**：睡眠三段（V2-P2-11E 真机验收通过）',
  sleep_exit: '**已接线**：睡眠三段（V2-P2-11E 真机验收通过）',
  ambient_idle: '已接线（氛围空闲链）',
};

/** 批次建议：先打通管线，再铺量，最后按日历投节庆。 */
const BATCH_PIPELINE_PROOF = ['睡觉-开始', '睡觉-循环', '睡觉-起来', '待机呼吸休闲', '写代码'];
const BATCH_HIGH_FREQ = [
  '点击回应-傲娇生气', '点击回应-元气挥手', '点击回应-害羞惊讶', '点击回应-开心跃动', '点击回应-挠痒咯咯笑',
  '工作状态-原地踱步张望', '工作状态-垂头叹气冒汗', '工作状态-忙碌点按', '工作状态-思考冒泡',
  '工作状态-清点归档', '工作状态-雀跃庆祝',
  '碎碎念-发呆碎碎念', '碎碎念-对屏碎碎念', '碎碎念-擦桌碎碎念',
  '照镜子', '整体换装试色', '开心小跑', '侧身急躁跑', '吹气球', '扑克魔术', '三球抛接', '撸猫',
  '是啊，吃什么', '期待开饭', '吃饭·碗饭', '吃饭团', '吃西瓜', '吃冰淇淋融化',
  '东张西望', '被鼠标拖拽悬空反馈',
];

/** 需 Owner 逐项确认的改名 / 角色专属替换（含大肥鱼专属项）。 */
const OWNER_CONFIRM = {
  '用鲸鱼尾巴拍打地面': '**角色专属替换**：大肥鱼尾 → 蓬松猫尾',
  '蓝鲸现世': '**角色专属替换**：大肥鱼 → 双子星灵（双核徽记放大现世）',
  '鲸鱼吐泡泡特效': '**角色专属替换**：鲸鱼吐泡 → 星辰吐泡',
  '变鸽子': '**角色专属替换**：鸽子 → 星鸽',
  '放孔明灯': '**命名**：孔明灯 → 星愿灯（保留「放灯」语义）',
  '装点圣诞树': '**命名**：圣诞树 → 星愿树（保留「装点节庆树」语义）',
  '骑木马': '**命名**：木马 → 星木马',
  '螃蟹走路': '**命名**：螃蟹走路 → 螃蟹式横挪（保留诙谐步态）',
  '女仆屈膝礼仪': '**命名**：女仆 → 星空魔法少女（礼仪语义不变）',
  '优雅女仆舞': '**命名**：女仆舞 → 星舞',
  '小提琴演奏': '**命名**：小提琴 → 星弦',
  '写福字': '**命名**：福字 → 星愿签（节庆写字语义不变）',
  '动物环绕': '**命名**：动物 → 星灵小兽',
  '整体换装试色': '服装切换语义保留；**徽记结构不得变形**',
  '照镜子': '镜中形象**不得左右翻转**（异色瞳方向锁）',
  '舞狮头': '背面镜头**不得出现正脸元素**',
  '小幅度原地360度旋转展示': '**禁镜像**：左右不对称必须保留原样',
  '可爱宅舞': '手势**必须重写**（星形手势 + 猫爪手），不得复用大肥鱼手势正文',
  '睡觉-开始': '三段首段：一次性，播完自动接循环段（V2-P2-11E 已真机跑通）',
};

/** 逐项验收例外（未列出的动作默认套用全局基准全项）。 */
const ACCEPTANCE_EXCEPTIONS = {
  '睡觉-循环': ['循环段：首尾帧**像素级一致**（loopSeamless=true），呼吸与猫尾同相'],
  '待机呼吸休闲': ['循环段：首尾帧像素级一致'],
  '整体换装试色': ['换装前后**双星交轨徽记结构不得变形**（紫核 + 金核 + 倾斜轨道环）'],
  '照镜子': ['镜中形象**不得左右翻转**；异色瞳观察者左紫右金'],
  '舞狮头': ['背面镜头**不得出现正脸元素**'],
  '小幅度原地360度旋转展示': ['**禁镜像**：左右不对称（发饰在角色左侧）必须保留原样'],
  '可爱宅舞': ['手势为星形 + 猫爪手，**不得复用大肥鱼手势正文**'],
  '打游戏气急败坏': ['屏幕反光**不得使异色瞳反色**（左紫右金）'],
  '用猫尾拍打地面': ['尾迹为**猫尾**（蓬松），非鲸尾'],
  '双子星灵现世': ['现世主体为**双子星灵**（双核），非大肥鱼'],
  '星辰吐泡泡特效': ['吐出物为**星辰**，非鲸鱼'],
  '被鼠标拖拽悬空': ['拖拽时**不得翻转**（异色瞳 + 不对称服装锁）'],
};

/** 读取仓内 114 份真实资产的权威清单（对照用事实源）。 */
function loadInventory() {
  const manifest = JSON.parse(readFileSync(BUILTIN_MANIFEST, 'utf8'));
  const inv = new Map();
  for (const action of manifest.actions) {
    for (const clip of action.clips) {
      inv.set(clip.clipId, { placement: 'slot', actionState: action.actionState, kind: clip.kind ?? null, segmentRole: clip.segmentRole ?? null });
    }
  }
  for (const entry of manifest.ambientPool) {
    inv.set(entry.clipId, { placement: 'ambient', actionState: null, kind: null, segmentRole: null, category: entry.category, weight: entry.weight });
  }
  return inv;
}

const propsOf = (raw) => (raw === '' ? [] : raw.split('/').map((s) => s.trim()).filter(Boolean));
const EVENT_NAMES = new Set(Object.keys(GLOBAL_BASELINE.eventVocabulary));
const CATEGORIES = new Set(Object.keys(CATEGORY_WEIGHT));

/** 组装 + 校验；任一条不满足即抛错（产物必须过校验才落盘）。 */
function buildList() {
  const inventory = loadInventory();
  const items = [];
  // 槽位行：[参考名, 呈现名, 槽位, kind, 触发事件, 表情, 视角, 场景, 道具, 表演要点]
  // 氛围行：[参考名, 呈现名, 分类, 表情, 视角, 场景, 道具, 表演要点]（kind 固定 ONE_SHOT，触发固定 ambient_idle）
  const push = (row, placement) => {
    const [refAsset, displayName] = row;
    const slotOrCat = row[2];
    const kind = placement === 'slot' ? row[3] : 'ONE_SHOT';
    const trigger = placement === 'slot' ? row[4] : 'ambient_idle';
    const [expression, view, scene, props, staging] = placement === 'slot'
      ? row.slice(5)
      : row.slice(3);
    const found = inventory.get(refAsset);
    if (found === undefined) throw new Error(`清单项在仓内 114 资产中找不到对应：${refAsset}`);
    if (found.placement !== placement) throw new Error(`${refAsset} 的归属不一致：清单=${placement}，仓内=${found.placement}`);
    const parsedKind = PetActionKindSchema.safeParse(kind);
    if (!parsedKind.success) throw new Error(`${refAsset} 的 kind 非法：${kind}`);
    if (placement === 'slot') {
      const parsedState = PetActionStateSchema.safeParse(slotOrCat);
      if (!parsedState.success) throw new Error(`${refAsset} 的语义槽位非法：${slotOrCat}`);
    } else if (!CATEGORIES.has(slotOrCat)) {
      throw new Error(`${refAsset} 的氛围分类非法：${slotOrCat}`);
    }
    if (!EVENT_NAMES.has(trigger)) throw new Error(`${refAsset} 的触发事件不在词表：${trigger}`);
    // 仓内清单已声明 kind 的片段（如睡眠三段）必须与清单一致，防止语义漂移
    if (found.kind !== null && found.kind !== kind) {
      throw new Error(`${refAsset} 的 kind 与仓内清单不一致：清单=${kind}，仓内=${found.kind}`);
    }
    const propList = propsOf(props);
    if (propList.length > 2) throw new Error(`${refAsset} 的道具超过 2 件（可选道具维度上限）：${propList.join('、')}`);
    const item = {
      index: items.length + 1,
      actionId: refAsset,
      displayName,
      referenceAsset: refAsset,
      placement,
      actionState: placement === 'slot' ? slotOrCat : null,
      category: placement === 'ambient' ? slotOrCat : null,
      kind: parsedKind.data,
      trigger: { event: trigger, wiring: EVENT_WIRING[trigger] ?? '未标注' },
      timeline: { durationMs: GLOBAL_BASELINE.stage.durationMs, fps: GLOBAL_BASELINE.stage.fps },
      expression,
      view,
      scene,
      props: propList,
      staging,
      weight: placement === 'slot' ? 1 : CATEGORY_WEIGHT[slotOrCat],
      interruptible: true,
      cooldownMs: 0,
      audioPolicy: 'none',
      mirrorAllowed: false,
      ownerConfirm: OWNER_CONFIRM[refAsset] ?? null,
      acceptance: ACCEPTANCE_EXCEPTIONS[refAsset] ?? [],
    };
    items.push(item);
  };
  for (const row of SLOT_ITEMS) push(row, 'slot');
  for (const row of AMBIENT_ITEMS) push(row, 'ambient');

  // —— 一一对照：清单必须与仓内 114 份资产严格同集，且不重复 ——
  if (items.length !== 114) throw new Error(`清单条数应为 114，实为 ${items.length}`);
  const ids = new Set(items.map((i) => i.actionId));
  if (ids.size !== 114) throw new Error('清单存在重复 actionId');
  for (const ref of inventory.keys()) {
    if (!ids.has(ref)) throw new Error(`仓内资产未被清单覆盖：${ref}`);
  }
  const slotCount = items.filter((i) => i.placement === 'slot').length;
  const ambientCount = items.filter((i) => i.placement === 'ambient').length;
  if (slotCount !== 39 || ambientCount !== 75) {
    throw new Error(`槽位/氛围条数应为 39/75，实为 ${slotCount}/${ambientCount}`);
  }
  // —— 批次划分 ——
  const batchOf = (item) => {
    if (item.category === '时节') return 'B4-节庆';
    if (item.placement === 'slot') return BATCH_PIPELINE_PROOF.includes(item.actionId) ? 'B0-管线验证' : 'B1-核心槽位';
    return BATCH_HIGH_FREQ.includes(item.actionId) ? 'B2-高频氛围' : 'B3-长尾氛围';
  };
  for (const item of items) item.batch = batchOf(item);
  const batches = {};
  for (const item of items) batches[item.batch] = (batches[item.batch] ?? 0) + 1;
  const total = Object.values(batches).reduce((a, b) => a + b, 0);
  if (total !== 114) throw new Error('批次划分总数不等于 114');
  return { items, batches, inventorySize: inventory.size };
}

const { items, batches } = buildList();

/** 落盘：清单 JSON（SSOT）。 */
const doc = {
  schemaVersion: '2.0',
  characterId: 'char_gemini_astral',
  title: '小星（双子星灵 Astral Gemini）114 项动作清单 V2.0',
  status: 'DRAFT_AWAITING_OWNER_RATIFICATION',
  statusNote: '本清单由 Agent 依据仓内 114 份真实 WebM 的动作语义 + 小星身份锁起草，**尚未经 Owner 逐项确认**。需求书原话「采用 Owner 已确认的清单」的那份原文始终未随附——本稿即替代它进入评审，确认后冻结为 V2.0 基线。',
  generatedBy: 'tools/scripts/gen-xiaoxing-action-list.mjs',
  sourceInventory: {
    manifest: 'packages/pet-renderer/assets/blue-whale-maid/manifest.json',
    assetCount: 114,
    slotCount: 39,
    ambientCount: 75,
    note: '仓内 114 份真实 WebM（dsh-pet 素材，CC BY-NC-SA 4.0）**仅作为动作语义对照与节奏参照**，不作为小星的画面输入。',
  },
  globalBaseline: GLOBAL_BASELINE,
  batches,
  items,
};
writeFileSync(OUT_JSON, JSON.stringify(doc, null, 2) + '\n');

/** 渲染评审稿（人可读）。 */
const esc = (s) => String(s).replace(/\|/g, '\\|');
const rows = (list, head) => [
  `| ${head.join(' | ')} |`,
  `| ${head.map(() => '---').join(' | ')} |`,
  ...list.map((i) => `| ${[
    String(i.index).padStart(3, '0'),
    esc(i.displayName),
    esc(i.actionId),
    esc(i.placement === 'slot' ? i.actionState : i.category),
    i.kind,
    esc(i.trigger.event),
    esc(i.expression),
    esc(i.view),
    esc(i.scene),
    esc(i.props.join('、') || '—'),
    esc(i.staging),
  ].join(' | ')} |`),
].join('\n');

const md = `# 小星（双子星灵 Astral Gemini）114 项动作清单 V2.0

> 状态：**${doc.status}** —— Agent 起草稿，**待 Owner 逐项确认**
> 生成器：\`tools/scripts/gen-xiaoxing-action-list.mjs\`（产物 SSOT：\`packages/pet-renderer/assets/gemini-astral/action-list-v2.json\`）
> 事实源：仓内 **114 份真实 WebM** 的动作语义与槽位归属（39 槽位 + 75 氛围）→ 本清单与之一一对照，**不多不少**

---

## 0. 本稿要解决的问题

需求书第六节称「采用 Owner 已确认的小星 114 项动作清单 V2.0」，但**那份清单原文始终未随附**，仓内检索不到 →
114 项动作逐项编写无法开工，视频生产也没有验收基准。

本稿补上这块：**动作语义沿用仓内 114 份存量资产的既有语义**（因此可对照、可继承节奏、可验证一一对应），
**呈现全部改写为小星**（猫耳 / 猫尾 / 双丸子头 / 星空魔法少女 / 双星交轨徽记 / 异色瞳），
并把**生成范围**与**验收基准**写死，使「指定视频 Provider → 批量生产」这一步一开闸即可执行，不必再回炉设计。

★ 三条不可越界的红线（详见 §2.4）：**纯文本生成**、**不复用大肥鱼提示词正文**、**禁镜像**。

---

## 1. 清单总览

| 项 | 值 |
| --- | --- |
| 条目总数 | **114**（槽位 39 + 氛围 75） |
| 与仓内真实资产对照 | **114 / 114 一一对应**（生成器强校验：漏一条 / 多一条 / 重复均直接抛错） |
| 语义槽位 | 11 态（idle / walk / eat_rice / happy_maid / thinking_tail_wag / rage_spray / clumsy_panic / game_focus / sing_stage / hungry_lazy / sleep_mute） |
| 氛围分类 | 5 类（吃 16 / 玩 18 / 时节 12 / 余额 8 / 小动作 10 —— 权重沿用既有口径，氛围链手感不变） |
| 禁镜像 | **114 / 114 全部 \`mirrorAllowed: false\`** |
| 道具上限 | 每条 ≤ 2 件（道具是五个允许变化的维度之一） |

---

## 2. 全局基线（每条动作默认全项适用）

### 2.1 生成硬参数（与仓内既有实现一致，非新发明）

| 项 | 值 | 来源 |
| --- | --- | --- |
| 播放画幅 | 640×360 @ 24fps，单段 10.042s | dsh-pet 母版规范 + 仓内 114 份存量资产 |
| 母版画布 | 2160×1215，安全线 10% | dsh-pet 母版规范 |
| 归一化 | 身高 90%、\`footlineRatio\` 0.97、水平居中 | 鲸屿 \`image-pipeline.ts\` 的 \`planNormalize\` |
| 编码 | WebM / VP9 / \`ALPHA_MODE=1\` | 存量资产实测（ffprobe） |

### 2.2 身份锁禁改项（生成时逐项核对，任一漂移即整条重做）

${GLOBAL_BASELINE.identityLocks.map((s) => `- ${s}`).join('\n')}

### 2.3 全局验收基准（机检可脚本化 + 人检）

${GLOBAL_BASELINE.acceptanceBaseline.map((s) => `- ${s}`).join('\n')}

### 2.4 生成方式红线

${GLOBAL_BASELINE.generationRedLines.map((s) => `- ${s}`).join('\n')}

### 2.5 真实软件事件词表（触发剧本用**事件名**，不是剧情描述）

| 事件 | 含义 | 接线现状 |
| --- | --- | --- |
${Object.entries(GLOBAL_BASELINE.eventVocabulary).map(([k, v]) => `| \`${k}\` | ${v} | ${EVENT_WIRING[k] ?? '未标注'} |`).join('\n')}

---

## 3. 槽位动作（39 项）

${rows(items.filter((i) => i.placement === 'slot'), ['#', '小星呈现名', '动作标识', '槽位', 'kind', '触发事件', '表情', '视角', '场景', '道具', '表演要点'])}

---

## 4. 氛围动作（75 项）

${rows(items.filter((i) => i.placement === 'ambient'), ['#', '小星呈现名', '动作标识', '分类', 'kind', '触发事件', '表情', '视角', '场景', '道具', '表演要点'])}

---

## 5. 需 Owner 逐项确认的改名 / 角色专属替换（${Object.keys(OWNER_CONFIRM).length} 项）

| 动作标识 | 确认点 |
| --- | --- |
${Object.entries(OWNER_CONFIRM).map(([k, v]) => `| ${esc(k)} | ${esc(v)} |`).join('\n')}

---

## 6. 批次建议

| 批次 | 条数 | 内容 | 目的 |
| --- | --- | --- | --- |
| B0-管线验证 | ${batches['B0-管线验证']} | ${BATCH_PIPELINE_PROOF.join('、')} | 打通「生成 → 归一化 → 编码 → 清单 → 真机」全链，先证明管线再铺量 |
| B1-核心槽位 | ${batches['B1-核心槽位']} | 其余槽位动作 | 11 语义槽位齐备，运行时槽位行为完整 |
| B2-高频氛围 | ${batches['B2-高频氛围']} | 点击回应五档 / 工作状态六档 / 碎碎念三档 + 高频互动 | 覆盖日常可见面 |
| B3-长尾氛围 | ${batches['B3-长尾氛围']} | 其余氛围动作 | 补齐随机链丰富度 |
| B4-节庆 | ${batches['B4-节庆']} | 时节类动作 | **按日历投放**，不与常驻包同时上线 |

---

## 7. 诚实边界（本稿**没有**证明的）

1. **本稿未经 Owner 确认**——它是评审稿，不是冻结基线；Owner 逐项过一遍（或直接改 JSON 里的
   \`displayName\` / \`staging\`）后即可冻结为 V2.0。
2. **小星 114 份资产尚不存在**——本稿锁的是**范围与基准**，不是产物；视频生成 Provider 仍未指定，
   在指定前不得批量消耗付费额度。
3. **动作语义沿用大肥鱼存量资产**——这是「语义可对照」的有意选择，但意味着小星的**动作个性**尚未重新设计；
   若要更强的角色专属动作，应在 B1 之前插入一轮替换评审（§5 的替换项即是入口）。
4. **「表演要点」是导演提示，不是已验证镜头**——真机观感（衔接是否自然、是否穿帮）**未评**，
   需人类看片。
5. **事件接线只标现状**——除 \`pet_bump\` / \`sleep_enter\` / \`sleep_exit\` 外，
   其余剧本触发事件**当前仍走宿主侧情绪映射**，需主进程桥接后才能驱动剧本通道。
`;
writeFileSync(OUT_MD, md);

console.log(`✓ 小星 114 项动作清单 V2.0 生成：${items.length} 条（槽位 ${items.filter((i) => i.placement === 'slot').length} + 氛围 ${items.filter((i) => i.placement === 'ambient').length}）`);
console.log(`  批次：${Object.entries(batches).map(([k, v]) => `${k}=${v}`).join(' / ')}`);
console.log(`  产物：${OUT_JSON}`);
console.log(`  评审稿：${OUT_MD}`);
