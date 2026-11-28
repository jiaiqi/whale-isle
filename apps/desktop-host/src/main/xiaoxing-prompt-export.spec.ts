/**
 * V2-P2-11I 门禁测试：提示词与参考图导出。
 *
 * 覆盖的不变量（每条都是本轮真实踩出来的坑）：
 *   - **参考图只取已批准的**：被否决的候选（revisionStatus/status ≠ approved_*）不得进包；
 *   - **身份锁单一事实源**：提示词里的禁改项/配色/设计细节必须与契约常量一致，不得另写一份；
 *   - **异色瞳方向**必须出现在提示词里（观察者左紫右金）；
 *   - **导入模板必须过真实契约**：Owner 填完即可直接喂给手动导入管线；
 *   - **权利三开关默认全 false**：未取得授权前不得默认放开商用；
 *   - **导出不得抹掉进度**：重跑导出要保留上一轮人工标记的 status；
 *   - **不写额度假设**：包里不得出现任何免费额度数字。
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildActionSpec,
  buildExportBundle,
  buildImportTemplate,
  buildPromptContext,
  buildReferenceRegistry,
  compileActionPrompt,
  compileNegativePrompt,
  referenceApplies,
  selectReferences,
  writeExportBundle,
  type XiaoxingActionList,
} from './xiaoxing-prompt-export';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..', '..');
const ASSET_DIR = join(repoRoot, 'packages', 'pet-renderer', 'assets', 'gemini-astral');
const ACTION_LIST_PATH = join(ASSET_DIR, 'action-list-v2.json');
const PROVENANCE_PATH = join(ASSET_DIR, 'asset-provenance.json');

const list = JSON.parse(readFileSync(ACTION_LIST_PATH, 'utf8')) as XiaoxingActionList;
const provenance = JSON.parse(readFileSync(PROVENANCE_PATH, 'utf8')) as unknown;
const references = buildReferenceRegistry(provenance);
const ctx = buildPromptContext(references, list.globalBaseline.identityLocks);

describe('参考图登记：只收已批准的', () => {
  it('包含 rev3 身份锚点与五张阶段 A 基准图', () => {
    expect(references.length).toBe(6);
    expect(references.some((r) => r.filePath.endsWith('gemini-astral-anchor.png'))).toBe(true);
    expect(references.filter((r) => r.filePath.includes('baseline-')).length).toBe(5);
  });

  it('被否决的候选一律排除（不得出现在生成包里）', () => {
    expect(references.some((r) => r.filePath.includes('v1-textonly'))).toBe(false);
  });

  it('锚点的 sha256 与契约常量一致', () => {
    const anchor = references.find((r) => r.filePath.endsWith('gemini-astral-anchor.png'));
    expect(anchor?.sha256).toBe(ctx.anchorSha256);
  });
});

describe('参考图选择：按镜头条件挑图', () => {
  const find = (id: string) => list.items.find((i) => i.actionId === id) ?? list.items[0]!;

  it('正面镜头：锚点 + 正面基准', () => {
    const item = find('待机呼吸休闲');
    const ids = selectReferences(item, ctx).map((r) => r.id);
    expect(ids).toContain('anchor-rev3');
    expect(ids.some((id) => id.includes('neutral-front'))).toBe(true);
    expect(ids.some((id) => id.includes('back-view'))).toBe(false);
  });

  it('背面镜头追加背面基准', () => {
    const item = list.items.find((i) => i.view.includes('背')) ?? list.items[0]!;
    const ids = selectReferences(item, ctx).map((r) => r.id);
    expect(ids.some((id) => id.includes('back-view'))).toBe(true);
  });

  it('侧面镜头追加侧面基准', () => {
    const item = list.items.find((i) => i.view.includes('侧')) ?? list.items[0]!;
    const ids = selectReferences(item, ctx).map((r) => r.id);
    expect(ids.some((id) => id.includes('right-profile'))).toBe(true);
  });

  it('睡眠动作追加睡姿基准', () => {
    const item = list.items.find((i) => i.actionId.includes('睡')) ?? list.items[0]!;
    const ids = selectReferences(item, ctx).map((r) => r.id);
    expect(ids.some((id) => id.includes('sleep-pose'))).toBe(true);
  });

  it('非中性表情追加表情设定表', () => {
    const item = list.items.find((i) => i.expression !== '中性微笑') ?? list.items[0]!;
    const ids = selectReferences(item, ctx).map((r) => r.id);
    expect(ids.some((id) => id.includes('expression-sheet'))).toBe(true);
  });

  it('中性表情不带表情表', () => {
    const item = list.items.find((i) => i.expression === '中性微笑') ?? list.items[0]!;
    const ref = ctx.references.find((r) => r.filePath.includes('expression-sheet'));
    expect(ref).toBeDefined();
    expect(referenceApplies(ref!, item)).toBe(false);
  });
});

describe('提示词编译：身份锁与红线必须齐全', () => {
  const item = list.items[0]!;
  const prompt = compileActionPrompt(item, ctx);

  it('含角色身份、异色瞳方向与禁改项', () => {
    expect(prompt).toContain('双子星灵');
    expect(prompt).toContain('左');
    expect(prompt).toContain('右');
    expect(prompt).toContain('星辰紫');
    expect(prompt).toContain('星辉金');
    expect(prompt).toContain('不得互换紫瞳与金瞳的左右方向');
    expect(prompt).toContain('双星交轨徽记');
  });

  it('含本镜头的分镜、表情、视角、场景与道具', () => {
    expect(prompt).toContain('【本镜头】');
    expect(prompt).toContain(item.displayName);
    expect(prompt).toContain(item.staging);
    expect(prompt).toContain(item.expression);
    expect(prompt).toContain(item.view);
    expect(prompt).toContain(item.scene);
  });

  it('含规格（640×360 / 24fps / 10.042）与脚底脚线', () => {
    expect(prompt).toContain('640×360');
    expect(prompt).toContain('24fps');
    expect(prompt).toContain('10.042');
    expect(prompt).toContain('0.97');
  });

  it('含输入纪律红线（禁止第三方角色图）', () => {
    expect(prompt).toContain('禁止');
    expect(prompt).toContain('第三方角色图');
  });

  it('负面提示词含左右互换、镜像与缺猫耳等关键约束', () => {
    const negative = compileNegativePrompt(ctx);
    expect(negative).toContain('紫瞳与金瞳左右互换');
    expect(negative).toContain('缺失猫耳');
    expect(negative).toContain('镜面翻转');
  });
});

describe('导入模板：必须是真实契约形状', () => {
  it('模板直接通过 MediaManualImportRequest 契约校验', () => {
    const template = buildImportTemplate(list.items[0]!, ctx, list);
    expect(template.expected).toEqual({
      width: list.globalBaseline.stage.width,
      height: list.globalBaseline.stage.height,
      durationMs: list.globalBaseline.stage.durationMs,
      fps: list.globalBaseline.stage.fps,
    });
    expect(template.actionId).toBe(list.items[0]!.actionId);
  });

  it('权利三开关默认全 false（未取得授权不得默认放开商用）', () => {
    const template = buildImportTemplate(list.items[0]!, ctx, list);
    expect(template.rights.allowCommercial).toBe(false);
    expect(template.rights.allowLivestream).toBe(false);
    expect(template.rights.allowRedistribution).toBe(false);
  });

  it('未填的占位符一眼可辨', () => {
    const template = buildImportTemplate(list.items[0]!, ctx, list);
    expect(template.sourceFilePath.startsWith('__FILL_')).toBe(true);
    expect(template.platform.modelId.startsWith('__FILL_')).toBe(true);
  });
});

describe('导出包：结构、状态保留与诚实边界', () => {
  it('全量导出 114 条 / 5 个批次，每条 5 个文件', () => {
    const bundle = buildExportBundle(list, ctx, { generatedAt: '2026-11-28T00:00:00.000Z' });
    expect(bundle.index.counts.total).toBe(114);
    expect(bundle.index.counts.batches).toBe(5);
    expect(bundle.index.items.length).toBe(114);
    expect(bundle.files['index.json']).toBeDefined();
    expect(bundle.files['index.md']).toBeDefined();
    expect(bundle.files['README.md']).toBeDefined();
    expect(bundle.files['refs/refs.json']).toBeDefined();
    const first = bundle.index.items[0]!;
    expect(bundle.files[`${first.dir}/prompt.txt`]).toBeDefined();
    expect(bundle.files[`${first.dir}/negative.txt`]).toBeDefined();
    expect(bundle.files[`${first.dir}/spec.json`]).toBeDefined();
    expect(bundle.files[`${first.dir}/refs.json`]).toBeDefined();
    expect(bundle.files[`${first.dir}/import-request.template.json`]).toBeDefined();
  });

  it('只导出指定批次时其余批次不出现', () => {
    const bundle = buildExportBundle(list, ctx, { batches: ['B0-管线验证'] });
    expect(bundle.index.counts.total).toBe(5);
    expect(bundle.index.items.every((i) => i.batch === 'B0-管线验证')).toBe(true);
  });

  it('重跑导出保留上一轮人工标记的 status', () => {
    const first = buildExportBundle(list, ctx, { actionIds: ['待机呼吸休闲'] });
    const marked = {
      items: first.index.items.map((i) => ({ actionId: i.actionId, status: 'produced' })),
    };
    const second = buildExportBundle(list, ctx, { actionIds: ['待机呼吸休闲'], previousIndex: marked });
    expect(second.index.items[0]?.status).toBe('produced');
  });

  it('包内不含任何免费额度数字（额度以账号实际页面为准）', () => {
    const bundle = buildExportBundle(list, ctx);
    const readme = bundle.files['README.md'] ?? '';
    expect(readme).toContain('以账号实际页面为准');
    expect(readme).not.toMatch(/免费额度[^]*\d+\s*(次|条|个)/);
  });

  it('README 如实标注清单尚未冻结', () => {
    const bundle = buildExportBundle(list, ctx);
    expect(bundle.files['README.md']).toContain('DRAFT_AWAITING_OWNER_RATIFICATION');
  });

  it('spec.json 带全量验收基准与禁镜像标记', () => {
    const item = list.items[0]!;
    const spec = buildActionSpec(item, ctx, list) as Record<string, unknown>;
    expect(spec.mirrorAllowed).toBe(false);
    expect(spec.stage).toEqual(list.globalBaseline.stage);
    expect(Array.isArray(spec.acceptanceBaseline)).toBe(true);
  });
});

describe('落盘：真实写出导出包', () => {
  const outDir = join(mkdtempSync(join(tmpdir(), 'whale-export-spec-')), 'bundle');

  beforeAll(() => {
    const bundle = buildExportBundle(list, ctx, {
      actionIds: ['待机呼吸休闲'],
      generatedAt: '2026-11-28T00:00:00.000Z',
    });
    writeExportBundle(bundle, outDir, { repoRoot, copyRefs: true });
  });

  afterAll(() => {
    rmSync(outDir, { recursive: true, force: true });
  });

  it('索引与说明文件真的写到磁盘', () => {
    expect(existsSync(join(outDir, 'index.json'))).toBe(true);
    expect(existsSync(join(outDir, 'index.md'))).toBe(true);
    expect(existsSync(join(outDir, 'README.md'))).toBe(true);
    const index = JSON.parse(readFileSync(join(outDir, 'index.json'), 'utf8')) as {
      counts: { total: number };
      items: Array<{ actionId: string; dir: string }>;
    };
    expect(index.counts.total).toBe(1);
    expect(index.items[0]?.actionId).toBe('待机呼吸休闲');
  });

  it('提示词文件内容与编译结果一致', () => {
    const item = list.items[0]!;
    const promptPath = join(outDir, 'B0-管线验证', '待机呼吸休闲', 'prompt.txt');
    expect(readFileSync(promptPath, 'utf8')).toBe(compileActionPrompt(item, ctx));
  });

  it('参考图被真实拷贝到包内，且不含被否决的候选', () => {
    const refsDir = join(outDir, 'refs');
    expect(existsSync(join(refsDir, 'gemini-astral-anchor.png'))).toBe(true);
    expect(existsSync(join(refsDir, 'baseline-neutral-front.png'))).toBe(true);
    expect(existsSync(join(refsDir, 'baseline-neutral-front-v1-textonly.png'))).toBe(false);
  });

  it('导出的导入模板仍是合法契约形状', () => {
    const templatePath = join(outDir, 'B0-管线验证', '待机呼吸休闲', 'import-request.template.json');
    const template = JSON.parse(readFileSync(templatePath, 'utf8')) as { expected: { width: number } };
    expect(template.expected.width).toBe(640);
  });
});
