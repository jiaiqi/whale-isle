/**
 * 生成 Gemini 娘（char_gemini_astral）的 Character Bible 实例。
 *
 * 用法：
 *   node --experimental-strip-types tools/scripts/make-gemini-astral-bible.mjs
 *   或经 tsx 运行，传入 userData 目录作为第一参数
 *
 * 落盘位置遵循 CharacterBibleStore 约定：<userData>/character-bibles/<characterId>.json
 * 契约真源：packages/shared-protocol/src/gemini-astral.ts + media.ts 的 CharacterBibleSchema
 * 锚点：Owner 2026-11-28 选定候选 B，经 rev1/rev2/rev3 三轮服装修订后定稿 rev3
 *      （gemini-astral-anchor.png，内容与 gemini-astral-anchor-rev3.png 一致）
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CharacterBibleSchema } from '../../packages/shared-protocol/dist/index.js';

const userDataDir = process.argv[2] ?? join(process.env.HOME ?? '', 'Library/Application Support/WhaleIsle');
const repoRoot = resolve(new URL('../../', import.meta.url).pathname);
const anchorRel = 'packages/pet-renderer/assets/gemini-astral/gemini-astral-anchor.png';
const anchorAbs = join(repoRoot, anchorRel);
const anchorSha = 'f9b03735ca5acd6f5ce282189cd5546820a92bc05bbff555488bcae08429b2e4';
const portraitRel = 'packages/pet-renderer/assets/gemini-astral/gemini-astral-anchor-portrait.png';
const portraitAbs = join(repoRoot, portraitRel);
const portraitSha = '7ef0ba9cff555873a782c559effa9b96e5323541cc0c1a8decdc6ab2e0cd8318';

const bible = CharacterBibleSchema.parse({
  characterId: 'char_gemini_astral',
  displayName: 'Gemini 娘',
  version: 2,
  referenceImages: [
    { role: 'front', path: anchorAbs, sha256: anchorSha, approved: true },
    { role: 'portrait', path: portraitAbs, sha256: portraitSha, approved: true },
  ],
  traits: {
    hairstyle: '蓝紫色及腰柔软波浪长发；发根深空蓝紫、发中星辰紫、发尾浅星云紫，带少量银紫高光。左右各一个三股盘绕辫丸子头（更高更饱满，辫纹清晰可辨），配细金色星环发绳；丸子头与猫耳结构清晰分离。头顶一根轻盈弯曲呆毛，刘海自然不对称分束露出完整双眼。',
    eyes: '一紫一金异色瞳，以正面观察者为基准：观察者左侧为星辰紫（深紫至薰衣草紫虹膜层次），观察者右侧为星辉金（琥珀至浅金虹膜层次），虹膜内含细小环形星轨与星辉高光。双眼更大更开的柔和方圆脸，神情自信聪慧。',
    palette: ['#414C99 深空蓝', '#8371CE 星辰紫', '#D5B5ED 星云紫', '#F6F1FF 月光白', '#EAC36A 星辉金', '#A4DCEB 极光青'],
    outfit: '星空魔法少女服（rev3 定稿）：月光白无肩带紧身胸衣，结构化束腰剪裁，胸前完整包覆胸部——不画任何乳房轮廓线、乳沟线或阴影线，上胸仅留一小片平坦无特征皮肤；深 V 开口露出大部分颈部与锁骨，高领已去除；星辰紫滚边 + 深空蓝星图拼片 + 领口与前襟细金滚边；短款离肩泡袖浮在上臂不与胸衣相连，配星辰紫星形袖口；短硬不对称星图披肩仅覆盖角色左肩（正面观察者右侧），深空蓝至薰衣草紫渐变、边缘细金线；胸前完整双星交轨徽记（锐角紫四芒星核 + 金四芒星核 + 倾斜金椭圆轨道环）；高腰双层扇贝短裙，裙腰位于肚脐正下方一点点，裸露带仅露出肚脐及其下少许的平坦皮肤；腰间厚重双星环饰扣 + 极光青宝石；外裙深空蓝至星辰紫渐变带星座线与金色星轨，内层月光白与浅星云紫；深蓝紫短袜配金色细边袜口；月光白与蓝紫拼色圆头魔法短靴，靴侧双星环纹样。',
    proportions: '2.5 头身 Q 版，头部约占总高 40%',
    signatureAccessories: [
      '双星交轨徽记（锐角紫四芒星核 + 金四芒星核 + 倾斜金椭圆轨道环）',
      '胸前完整包覆的双星交轨徽记',
      '厚重双星环腰扣',
      '细金色星环发绳（两只丸子头各一）',
      '双星交轨锐角小发夹（固定角色左侧，即正面观察者右侧）',
      '一对真实蓝紫猫耳（内耳淡紫粉）',
      '一条蓬松长猫尾（深蓝紫→浅银紫）',
    ],
  },
  expressionRules: [
    '默认表情：聪慧、俏皮的自然微笑（选定候选 B 的嘴型与眼尾弧度）。',
    '星瞳感知：双眼睁大、虹膜星轨高光增强。',
    '星图知识库：微抬下巴、目光上移。',
    '星云创造术：双手轻抬至胸前、掌心向上。',
    '双星共鸣：一紫一金双瞳同时闪烁一次环形星轨。',
    '星界化身：身体前倾、目光聚焦。',
    '星门召唤：单手前伸、手指轻点。',
  ],
  styleConstraints: [
    '精致日系萌系二次元原画完成度：精致线稿、柔和赛璐璐阴影、适量渐变、明亮通透虹膜、柔软细腻头发、清楚服装结构。',
    '轮廓清晰，缩小到桌面宠物尺寸仍保持高辨识度。',
    '保持明确服装轮廓，便于 WebM / Sprite / Live2D 分层 / VRM 三维制作。',
    '纯暖白背景、竖幅 2:3、四周保留 10%–15% 安全留白。',
  ],
  forbiddenChanges: [
    '不得改为蓝紫长发以外的发色或发长',
    '不得删除、合并或镜像双丸子头',
    '不得互换紫瞳与金瞳的左右方向（观察者左紫、右金）',
    '不得删除猫耳或猫尾，不得追加第二对耳或第二条尾',
    '不得改为写实人体比例，必须保持 2.5 头身',
    '不得替换星空魔法少女服装结构或固定配色',
    '不得移除双星交轨徽记',
    '不得使用 Google G 标志、官方 Gemini Logo 或任何商业品牌标志',
    '不得在后续生成中重新设计角色五官与脸型',
    '不得擅自把锚点换成候选 A、候选 C 或 rev1/rev2 修订版',
    '不得把上装改回画出乳房轮廓线、乳沟线或阴影线的露胸款，胸衣必须完整包覆胸部',
    '不得把裙腰下移到肚脐以下大范围裸露，裸露带止于肚脐正下方一点点',
  ],
  updatedAt: new Date().toISOString(),
});

const dir = join(resolve(userDataDir), 'character-bibles');
mkdirSync(dir, { recursive: true });
const file = join(dir, bible.characterId + '.json');
writeFileSync(file, JSON.stringify(bible, null, 2) + '\n', 'utf8');
console.log('Character Bible 已写入：' + file);
console.log('版本 v' + bible.version + '，参考图 ' + bible.referenceImages.length + ' 张，禁改项 ' + bible.forbiddenChanges.length + ' 条');
