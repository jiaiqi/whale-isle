import { describe, expect, it } from 'vitest';
import {
  AssetPipelineStatusSchema,
  AssetProvenanceSchema,
  CharacterBibleSchema,
  MediaBatchPlanRequestSchema,
  MediaBatchPlanSchema,
  MediaBudgetBlockerSchema,
  MediaBudgetDecisionSchema,
  MediaCandidateItemSchema,
  MediaJobSnapshotSchema,
  MediaJobSubmitRequestSchema,
  MediaPlatformAuthorizationSchema,
  MediaPlatformLedgerEntrySchema,
  MediaPlatformQuotaSnapshotSchema,
  MediaProviderCapabilitySchema,
  BlenderToolchainStatusSchema,
  Pipeline3dJobSnapshotSchema,
  Pipeline3dRequestSchema,
  VrmInspectionReportSchema,
} from './media';

describe('shared-protocol V2-P2-03 media & provenance contracts', () => {
  it('validates 10 pipeline statuses, provider capability, and character bible defaults', () => {
    for (const s of [
      'draft', 'generating', 'candidate', 'processing', 'validation_failed',
      'review_required', 'approved', 'published', 'deprecated', 'restricted',
    ]) {
      expect(AssetPipelineStatusSchema.safeParse(s).success).toBe(true);
    }

    const cap = MediaProviderCapabilitySchema.parse({
      providerId: 'codex-cli',
      label: 'Codex CLI',
      kind: 'local-coding-agent',
      protocol: 'codex-cli',
      supportsImageGen: true,
      available: true,
      requiresOnlineBilling: true,
    });
    expect(cap.requiresOnlineBilling).toBe(true);

    const bible = CharacterBibleSchema.parse({
      characterId: 'char_xiaojing',
      displayName: '小鲸',
      traits: { hairstyle: '蓝白渐变双马尾', eyes: '海蓝色' },
      forbiddenChanges: ['不可更改蓝鲸尾饰'],
      updatedAt: '2026-11-26T00:00:00.000Z',
    });
    expect(bible.version).toBe(1);
    expect(bible.traits.proportions).toBe('2.5头身 Q 版');
  });

  it('validates provenance, candidate item, job snapshot, and submit request', () => {
    const prov = AssetProvenanceSchema.parse({
      sourceType: 'ai-generated',
      license: 'AI_GENERATED_REVIEW_REQUIRED',
      allowCommercial: false,
      allowLivestream: false,
      allowRedistribution: false,
      generatedAt: '2026-11-26T00:00:00.000Z',
      sha256: 'abc123',
    });
    const cand = MediaCandidateItemSchema.parse({
      candidateId: 'cand-1',
      jobId: 'job-1',
      characterId: 'char_xiaojing',
      poseOrSlot: 'idle',
      filePath: '/tmp/cand.png',
      mimeType: 'image/png',
      sha256: 'abc123',
      status: 'review_required',
      provenance: prov,
      createdAt: '2026-11-26T00:00:00.000Z',
    });
    const snap = MediaJobSnapshotSchema.parse({
      jobId: 'job-1',
      characterId: 'char_xiaojing',
      providerId: 'openai-img',
      modelId: 'gpt-image-1',
      status: 'review_required',
      total: 1,
      completed: 1,
      failed: 0,
      candidates: [cand],
      createdAt: '2026-11-26T00:00:00.000Z',
      updatedAt: '2026-11-26T00:00:00.000Z',
    });
    expect(snap.candidates).toHaveLength(1);

    const req = MediaJobSubmitRequestSchema.parse({
      characterId: 'char_xiaojing',
      providerId: 'openai',
      protocol: 'openai',
      modelId: 'gpt-image-1',
      poses: ['idle'],
    });
    expect(req.size).toBe('1024x1024');

    const tc = BlenderToolchainStatusSchema.parse({
      available: false,
      binary: null,
      installHint: '安装 Blender',
    });
    expect(tc.vrmAddonDetected).toBe(false);
    const vrm = VrmInspectionReportSchema.parse({
      valid: true,
      format: 'vrm-1.0',
      meshCount: 1,
      materialCount: 1,
      skinCount: 1,
      hasHumanoidRig: true,
      hasLipSyncVisemes: true,
      sha256: 'abc',
    });
    expect(vrm.hasHumanoidRig).toBe(true);
    const p3d = Pipeline3dRequestSchema.parse({
      characterId: 'char_xiaojing',
      providerId: 'hunyuan',
      protocol: 'hunyuan3d-http',
      endpoint: 'https://3d.example/gen',
      inputImagePaths: ['/tmp/front.png'],
    });
    expect(p3d.targetPolycount).toBe(25000);
    const snap3d = Pipeline3dJobSnapshotSchema.parse({
      jobId: 'job3d-1',
      characterId: 'char_xiaojing',
      providerId: 'hunyuan',
      stage: 'review_required',
      createdAt: '2026-11-26',
      updatedAt: '2026-11-26',
    });
    expect(snap3d.stage).toBe('review_required');
  });
});

describe('shared-protocol V2-P2-11M 平台授权台账 + 免费额度台账契约', () => {
  it('授权三开关默认全 false，状态默认 pending（未核对条款）', () => {
    const auth = MediaPlatformAuthorizationSchema.parse({});
    expect(auth.allowCommercial).toBe(false);
    expect(auth.allowLivestream).toBe(false);
    expect(auth.allowRedistribution).toBe(false);
    expect(auth.status).toBe('pending');
    expect(auth.reviewedAt).toBeNull();
  });

  it('status=reviewed 必须带人工审核时刻（缺时刻直接拒绝）', () => {
    expect(MediaPlatformAuthorizationSchema.safeParse({
      status: 'reviewed',
    }).success).toBe(false);
    const ok = MediaPlatformAuthorizationSchema.parse({
      status: 'reviewed',
      reviewedAt: 1_764_000_000_000,
    });
    expect(ok.reviewedAt).toBe(1_764_000_000_000);
    // 改回未核对 → 不允许留下陈旧审核时刻
    const pending = MediaPlatformAuthorizationSchema.parse({
      status: 'pending',
      reviewedAt: 1_764_000_000_000,
    });
    expect(pending.status).toBe('pending');
  });

  it('额度快照的数据来源恒为人工观察，且未确认时不可当作决策依据', () => {
    const snapshot = MediaPlatformQuotaSnapshotSchema.parse({
      source: 'manual_observation',
      observedAt: 1_764_000_000_000,
      summary: '人工观察：每日窗口有记录',
    });
    expect(snapshot.source).toBe('manual_observation');
    expect(snapshot.confirmed).toBe(false);
    expect(snapshot.windows).toEqual([]);
    // 冒充成官方 API 查询结果 → 直接拒绝
    expect(MediaPlatformQuotaSnapshotSchema.safeParse({
      source: 'official_api',
      observedAt: 1,
      summary: 'x',
    }).success).toBe(false);
  });

  it('台账条目：额度可为空（尚未观察），平台标识不能为空', () => {
    const entry = MediaPlatformLedgerEntrySchema.parse({
      platformId: 'doubao',
      platformName: '豆包',
      updatedAt: 1_764_000_000_000,
    });
    expect(entry.quota).toBeNull();
    expect(entry.authorization.status).toBe('pending');
    expect(MediaPlatformLedgerEntrySchema.safeParse({
      platformId: '',
      platformName: 'x',
      updatedAt: 1,
    }).success).toBe(false);
  });

  it('额度窗口复用 REQ-MOD-01 的既有形状（daily/weekly/monthly/total）', () => {
    const entry = MediaPlatformLedgerEntrySchema.parse({
      platformId: 'doubao',
      platformName: '豆包',
      updatedAt: 1,
      quota: {
        source: 'manual_observation',
        observedAt: 1,
        summary: '人工观察',
        windows: [{ windowKind: 'daily', label: '每日', usedRequests: 2, remainingRequests: 3 }],
      },
    });
    expect(entry.quota?.windows[0]?.windowKind).toBe('daily');
    expect(entry.quota?.windows[0]?.remainingRequests).toBe(3);
    expect(entry.quota?.windows[0]?.usedPercent).toBeNull();
  });
});

describe('shared-protocol V2-P2-11P 预算闸门与生产计划契约', () => {
  const gate = {
    allowed: true,
    blockers: [],
    reasons: [],
    plannedJobs: 1,
    plannedCostUsd: 0.5,
    remainingCostUsd: 10,
    remainingJobs: 10,
    suggestedBatchSize: 2,
  };

  const plan = {
    planId: 'plan-1',
    characterId: 'char_gemini_astral',
    platformId: 'doubao',
    createdAt: 1,
    items: [
      {
        index: 1,
        actionId: '螃蟹走路',
        displayName: '螃蟹式横挪',
        batch: 'B0-管线验证',
        durationMs: 10042,
        fps: 24,
        estimatedCostUsd: 0.5,
        mirrorAllowed: false,
        prompt: '主提示词正文',
        negativePrompt: '负面词正文',
        suggestedFileName: '002-螃蟹式横挪',
        references: [{ id: 'anchor', usage: '身份锚', sha256: 'abc123', fileUrl: 'file:///tmp/anchor.png' }],
        spec: { fps: 24, durationMs: 10042 },
      },
    ],
    totalJobs: 1,
    totalEstimatedCostUsd: 0.5,
    suggestedBatchSize: 2,
    gate,
  };

  it('阻断原因码是固定枚举（十类，不允许自由文本）', () => {
    expect(MediaBudgetBlockerSchema.options).toHaveLength(10);
    expect(MediaBudgetBlockerSchema.safeParse('whatever').success).toBe(false);
  });

  it('闸门结论：blockers 与 reasons 长度必须一致', () => {
    const decision = MediaBudgetDecisionSchema.parse({
      ...gate,
      allowed: false,
      blockers: ['budget_not_configured'],
      reasons: ['未设预算闸门'],
    });
    expect(decision.allowed).toBe(false);
    expect(decision.blockers).toHaveLength(1);
    expect(decision.remainingCostUsd).toBe(10);
  });

  it('生产计划必须带闸门结论，且 gate.allowed 必须为 true（契约层兜底）', () => {
    expect(MediaBatchPlanSchema.safeParse(plan).success).toBe(true);
    expect(
      MediaBatchPlanSchema.safeParse({ ...plan, gate: { ...gate, allowed: false } }).success,
    ).toBe(false);
  });

  it('作业单条目必须带提示词 / 负面词 / 参考图 / 规格（缺一即非法）', () => {
    const item = plan.items[0];
    expect(MediaBatchPlanSchema.safeParse(plan).success).toBe(true);
    expect(MediaBatchPlanSchema.safeParse({ ...plan, items: [{ ...item, prompt: '' }] }).success).toBe(false);
    expect(MediaBatchPlanSchema.safeParse({ ...plan, items: [{ ...item, negativePrompt: '' }] }).success).toBe(false);
    expect(MediaBatchPlanSchema.safeParse({ ...plan, items: [{ ...item, spec: undefined }] }).success).toBe(false);
  });

  it('生产计划至少一件；预检请求缺台账条目即非法', () => {
    expect(MediaBatchPlanSchema.safeParse({ ...plan, items: [] }).success).toBe(false);
    expect(MediaBatchPlanRequestSchema.safeParse({ platformId: 'doubao' }).success).toBe(false);
  });

  it('台账条目带累计消耗字段（默认全零 = 未回填过任何作业单）', () => {
    const parsed = MediaPlatformLedgerEntrySchema.parse({ platformId: 'doubao', platformName: '豆包', updatedAt: 1 });
    expect(parsed.usage.spentUsd).toBe(0);
    expect(parsed.usage.spentJobs).toBe(0);
    expect(parsed.usage.lastPlanId).toBeNull();
    expect(parsed.usage.updatedAt).toBeNull();
  });

  it('预检请求：缺预算闸门是合法输入（由闸门阻断，不是契约非法）；成本缺省 null、批次缺省空', () => {
    const parsed = MediaBatchPlanRequestSchema.parse({
      platformId: 'doubao',
      ledgerEntry: { platformId: 'doubao', platformName: '豆包', updatedAt: 1 },
    });
    expect(parsed.budget).toBeUndefined();
    expect(parsed.estimatedCostPerJobUsd).toBeNull();
    expect(parsed.batchIds).toEqual([]);
  });
});
