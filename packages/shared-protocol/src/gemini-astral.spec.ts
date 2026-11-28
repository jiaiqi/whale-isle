/**
 * Gemini 娘角色身份锁契约单测（V2-P2-10）
 * 覆盖：固定配色、异色瞳左右方向、核心特征清单、禁止变更项、可变维度边界、定妆候选登记。
 */
import { describe, expect, it } from 'vitest';
import {
  GEMINI_ASTRAL_ANCHOR,
  GEMINI_ASTRAL_CORE_FEATURES,
  GEMINI_ASTRAL_FORBIDDEN_CHANGES,
  GEMINI_ASTRAL_PALETTE,
  GeminiAstralCandidateDesignSchema,
  GeminiAstralCandidateVariantSchema,
  GeminiAstralCostumeCandidateSchema,
  GeminiAstralHeterochromiaSchema,
  GeminiAstralIdentityLockSchema,
  GeminiAstralMutableDimensionSchema,
} from './gemini-astral';

const baseDesign = {
  variant: 'a' as const,
  faceShape: 'soft round face',
  hairStrandStructure: 'ring-braid buns',
  outfitSilhouette: 'A-line swallowtail skirt',
  emblemStructure: 'rounded brooch with elliptical orbit',
  accessoryStructure: 'gold star-ring hair ties',
};

describe('Gemini 娘身份锁契约', () => {
  it('固定配色与 V3.0 候选配色逐值一致', () => {
    expect(GEMINI_ASTRAL_PALETTE).toEqual({
      deepSpaceBlue: '#414C99',
      starViolet: '#8371CE',
      nebulaViolet: '#D5B5ED',
      moonlightWhite: '#F6F1FF',
      starlightGold: '#EAC36A',
      auroraCyan: '#A4DCEB',
    });
  });

  it('核心特征清单包含 Owner 指定的九项且不可缺', () => {
    for (const key of [
      'longBlueVioletHair',
      'twinHairBuns',
      'heterochromiaPurpleGold',
      'catEars',
      'fluffyCatTail',
      'aiModelPersonification',
      'headBodyRatio2_5',
      'stellarMagicGirlOutfit',
      'refinedJapaneseMoeStyle',
    ] as const) {
      expect(GEMINI_ASTRAL_CORE_FEATURES).toContain(key);
    }
    expect(GEMINI_ASTRAL_CORE_FEATURES).toHaveLength(9);
  });

  it('异色瞳左右方向固定：观察者左紫、右金', () => {
    const ok = GeminiAstralHeterochromiaSchema.parse({
      viewerLeftEye: 'starViolet',
      viewerRightEye: 'starlightGold',
      irisDetail: 'fine concentric star-orbit rings',
    });
    expect(ok.viewerLeftEye).toBe('starViolet');
    expect(ok.viewerRightEye).toBe('starlightGold');
  });

  it('异色瞳互换左右即被拒绝', () => {
    const swapped = GeminiAstralHeterochromiaSchema.safeParse({
      viewerLeftEye: 'starlightGold',
      viewerRightEye: 'starViolet',
      irisDetail: 'fine concentric star-orbit rings',
    });
    expect(swapped.success).toBe(false);
  });

  it('可变维度仅限动作/表情/视角/场景/可选道具', () => {
    expect(GeminiAstralMutableDimensionSchema.options.sort()).toEqual(
      ['expression', 'optionalProps', 'pose', 'scene', 'viewpoint'].sort(),
    );
    expect(GeminiAstralMutableDimensionSchema.safeParse('hairColor').success).toBe(false);
    expect(GeminiAstralMutableDimensionSchema.safeParse('outfit').success).toBe(false);
    expect(GeminiAstralMutableDimensionSchema.safeParse('faceShape').success).toBe(false);
  });

  it('候选变体仅允许 a/b/c', () => {
    expect(GeminiAstralCandidateVariantSchema.options).toEqual(['a', 'b', 'c']);
    expect(GeminiAstralCandidateVariantSchema.safeParse('d').success).toBe(false);
  });

  it('候选设计五维（脸型/发束/剪影/徽记/饰品）均为必填', () => {
    expect(GeminiAstralCandidateDesignSchema.safeParse(baseDesign).success).toBe(true);
    const { faceShape: _omit, ...missing } = baseDesign;
    expect(GeminiAstralCandidateDesignSchema.safeParse(missing).success).toBe(false);
  });

  it('定妆候选登记必须标注纯文本生成且默认候选态', () => {
    const candidate = GeminiAstralCostumeCandidateSchema.parse({
      candidateId: 'gemini-astral-costume-a',
      characterId: 'char_gemini_astral',
      variant: 'a',
      filePath: 'packages/pet-renderer/assets/gemini-astral/gemini-costume-candidate-a.png',
      sha256: 'a'.repeat(64),
      width: 1024,
      height: 1536,
      mimeType: 'image/png',
      generationInput: 'text-only',
      promptPath: 'packages/pet-renderer/assets/gemini-astral/prompt-candidate-a.txt',
      design: baseDesign,
      similarityReview: {
        reviewedAt: '2026-11-28T00:00:00.000Z',
        baselineAssets: ['assets/pet-packs/crosspet/characters/gemini/portrait.webp'],
        verdict: 'distinct_enough',
        notes: [],
      },
      status: 'candidate',
      createdAt: '2026-11-28T00:00:00.000Z',
    });
    expect(candidate.status).toBe('candidate');
    expect(candidate.generationInput).toBe('text-only');
    expect(candidate.mimeType).toBe('image/png');
  });

  it('候选登记拒绝非纯文本生成（禁止第三方角色图作输入）', () => {
    const bad = {
      candidateId: 'x',
      characterId: 'char_gemini_astral',
      variant: 'a',
      filePath: 'x.png',
      sha256: 'b'.repeat(64),
      width: 1024,
      height: 1536,
      mimeType: 'image/png',
      generationInput: 'third-party-reference',
      promptPath: 'p.txt',
      design: baseDesign,
      similarityReview: {
        reviewedAt: '2026-11-28T00:00:00.000Z',
        baselineAssets: ['x'],
        verdict: 'distinct_enough',
        notes: [],
      },
      status: 'candidate',
      createdAt: '2026-11-28T00:00:00.000Z',
    };
    expect(GeminiAstralCostumeCandidateSchema.safeParse(bad).success).toBe(false);
  });

  it('身份锁固定猫耳=1、猫尾=1、丸子头=2、2.5 头身', () => {
    const lock = GeminiAstralIdentityLockSchema.parse({
      characterId: 'char_gemini_astral',
      displayName: 'Gemini 娘',
      title: '双子星灵 / Astral Gemini',
      coreFeatures: ['longBlueVioletHair'],
      palette: ['deepSpaceBlue', 'starViolet', 'starlightGold'],
      heterochromia: {
        viewerLeftEye: 'starViolet',
        viewerRightEye: 'starlightGold',
        irisDetail: 'ring detail',
      },
      hair: {
        color: 'blue-violet',
        length: 'waist-length',
        buns: 2,
        ahoge: true,
        bangStyle: 'asymmetric parted',
      },
      catEars: 1,
      catTail: 1,
      headBodyRatio: '2.5',
      outfit: {
        top: 'moonlight-white puff-sleeve magic top',
        collar: 'deep space blue star-chart collar',
        shoulderCape: 'asymmetric star-chart cape on left shoulder',
        chestEmblem: 'twin-star orbital emblem',
        waist: 'twin-star ring clasp with aurora-cyan gems',
        skirt: 'two-layer star magic skirt',
        socks: 'deep blue-violet socks with gold cuff',
        shoes: 'moonlight-white and blue-violet magic ankle boots',
      },
      props: {
        wand: 'twin-star ring wand',
        book: 'small star-chart magic book',
        note: 'optional props, not present in every action',
      },
      forbiddenChanges: [...GEMINI_ASTRAL_FORBIDDEN_CHANGES],
      mutableDimensions: ['pose', 'expression', 'viewpoint', 'scene', 'optionalProps'],
      updatedAt: '2026-11-28T00:00:00.000Z',
    });
    expect(lock.catEars).toBe(1);
    expect(lock.catTail).toBe(1);
    expect(lock.hair.buns).toBe(2);
    expect(lock.headBodyRatio).toBe('2.5');
    expect(lock.forbiddenChanges.length).toBeGreaterThanOrEqual(9);
  });

  it('正式锚点固定为候选 B 且哈希锁定', () => {
    expect(GEMINI_ASTRAL_ANCHOR.variant).toBe('b');
    expect(GEMINI_ASTRAL_ANCHOR.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(GEMINI_ASTRAL_ANCHOR.filePath).toContain('gemini-astral-anchor.png');
    expect(GEMINI_ASTRAL_ANCHOR.width).toBe(1024);
    expect(GEMINI_ASTRAL_ANCHOR.height).toBe(1536);
  });

  it('锚点四维设计细节齐备且与 B 套一致', () => {
    const d = GEMINI_ASTRAL_ANCHOR.design;
    expect(d.faceShape).toContain('方圆脸');
    expect(d.hairStrandStructure).toContain('三股盘绕辫');
    expect(d.outfitSilhouette).toContain('扇贝');
    expect(d.emblemStructure).toContain('锐角');
    expect(d.accessoryStructure).toContain('角色左侧');
  });

  it('锚点为 rev3 修订版且哈希锁定', () => {
    expect(GEMINI_ASTRAL_ANCHOR.revision).toBe('rev3');
    expect(GEMINI_ASTRAL_ANCHOR.sha256).toBe(
      'f9b03735ca5acd6f5ce282189cd5546820a92bc05bbff555488bcae08429b2e4',
    );
  });

  it('锚点服装描述锁定 Owner 最新露肤口径（胸衣完整包覆、裸露带止于肚脐下一点）', () => {
    const s = GEMINI_ASTRAL_ANCHOR.design.outfitSilhouette;
    expect(s).toContain('完整包覆');
    expect(s).toContain('肚脐正下方一点点');
    // 不得回退成画轮廓线的露胸款，也不得把裸露带拉长到胯部
    expect(s).not.toContain('乳沟');
    expect(s).not.toContain('胯部');
  });

  it('禁改项锁定露肤口径，防止后续生产漂移回 rev1/rev2', () => {
    const joined = GEMINI_ASTRAL_FORBIDDEN_CHANGES.join('|');
    expect(joined).toContain('完整包覆');
    expect(joined).toContain('肚脐正下方一点点');
    expect(GEMINI_ASTRAL_FORBIDDEN_CHANGES.length).toBeGreaterThanOrEqual(11);
  });

  it('锚点已获 Owner 批准且有决策时间戳', () => {
    expect(GEMINI_ASTRAL_ANCHOR.approvedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(new Date(GEMINI_ASTRAL_ANCHOR.approvedAt).getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('身份锁拒绝把猫耳数改成 2（禁止多耳）', () => {
    const base = {
      characterId: 'char_gemini_astral',
      displayName: 'Gemini 娘',
      title: '双子星灵 / Astral Gemini',
      coreFeatures: ['catEars'],
      palette: ['starViolet'],
      heterochromia: {
        viewerLeftEye: 'starViolet',
        viewerRightEye: 'starlightGold',
        irisDetail: 'ring detail',
      },
      hair: { color: 'blue-violet', length: 'waist', buns: 2, ahoge: true, bangStyle: 'asymmetric' },
      catEars: 2,
      catTail: 1,
      headBodyRatio: '2.5',
      outfit: {
        top: 'a', collar: 'b', shoulderCape: 'c', chestEmblem: 'd',
        waist: 'e', skirt: 'f', socks: 'g', shoes: 'h',
      },
      props: { wand: 'a', book: 'b', note: 'c' },
      forbiddenChanges: ['x'],
      mutableDimensions: ['pose'],
      updatedAt: '2026-11-28T00:00:00.000Z',
    };
    expect(GeminiAstralIdentityLockSchema.safeParse(base).success).toBe(false);
  });
});
