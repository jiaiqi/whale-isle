/**
 * ECO-05 门禁：Skills 宿主接线。
 *
 * 验收条（I 文档 §ECO-05）逐项对应：
 *   ① 放一个 `SKILL.md` 到 `<userData>/skills/` → `list()` 出现；
 *   ② `setScope('character')` 重启后保留；
 *   ③ 扫描 `blocked` 的 Skill 不可启用；
 *   ④ 规划器提示中出现 Skill 索引；
 *   ⑤ `read_skill` 每轮 ≤ 2 次（在 skill-tool.spec 覆盖）。
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SkillHost, SKILL_INDEX_MAX_CHARS } from './skill-host';

let root: string;

const skill = (id: string, opts: { license?: string; permissions?: string; body?: string; description?: string } = {}): string => {
  const dir = join(root, 'skills', id);
  mkdirSync(dir, { recursive: true });
  const fm = [
    '---',
    `name: ${id} 技能`,
    `description: ${opts.description ?? `${id} 的描述`}`,
    `license: ${opts.license ?? 'MIT'}`,
    ...(opts.permissions === undefined ? [] : [`permissions: ${opts.permissions}`]),
    '---',
    '',
    opts.body ?? `# ${id}\n\n正文内容。`,
  ].join('\n');
  writeFileSync(join(dir, 'SKILL.md'), fm, 'utf8');
  return dir;
};

beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'eco05-')); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

describe('发现根', () => {
  it('用户目录不存在时自动创建（否则「放一个 SKILL.md 进去」这条验收无从做起）', () => {
    const host = new SkillHost({ userDataDir: root });
    const roots = host.discoveryRoots();
    expect(roots).toEqual([{ path: join(root, 'skills'), kind: 'user', exists: false }]);
    host.discover();
    expect(host.discoveryRoots()[0]!.exists).toBe(true);
  });

  it('两处根都报告（用户 + 随包）', () => {
    const bundled = join(root, 'bundled-skills');
    mkdirSync(bundled, { recursive: true });
    const host = new SkillHost({ userDataDir: root, bundledSkillsDir: bundled });
    expect(host.discoveryRoots().map((r) => r.kind)).toEqual(['user', 'bundled']);
    expect(host.discoveryRoots()[1]!.exists).toBe(true);
  });

  it('放一个 SKILL.md 进去 → list() 出现（验收条 ①）', () => {
    skill('farming');
    const host = new SkillHost({ userDataDir: root });
    const list = host.discover();
    expect(list.map((s) => s.id)).toEqual(['farming']);
    expect(list[0]!.name).toBe('farming 技能');
    expect(list[0]!.safetyStatus).toBe('clean');
  });

  it('用户目录覆盖随包同名 Skill 的元数据（新版描述生效）', () => {
    const bundled = join(root, 'bundled-skills');
    const bDir = join(bundled, 'shared');
    mkdirSync(bDir, { recursive: true });
    writeFileSync(join(bDir, 'SKILL.md'), '---\nname: 随包版\ndescription: 旧描述\nlicense: MIT\n---\n正文', 'utf8');
    skill('shared', { description: '用户装的新描述' });

    const host = new SkillHost({ userDataDir: root, bundledSkillsDir: bundled });
    const list = host.discover();
    const shared = list.find((s) => s.id === 'shared')!;
    expect(shared.description).toBe('用户装的新描述');
  });
});

describe('scope 与启停持久化（验收条 ②）', () => {
  it('setScope 后重建 host 仍保留', () => {
    skill('a');
    const first = new SkillHost({ userDataDir: root });
    first.discover();
    expect(first.setScope('a', 'character').ok).toBe(true);

    const second = new SkillHost({ userDataDir: root });
    const list = second.discover();
    expect(list[0]!.scope).toBe('character');
  });

  it('enable 后重建 host 仍保留；disable 同样', () => {
    skill('a');
    const first = new SkillHost({ userDataDir: root });
    first.discover();
    first.enable('a');
    expect(new SkillHost({ userDataDir: root }).discover()[0]!.enabled).toBe(true);

    const third = new SkillHost({ userDataDir: root });
    third.discover();
    third.disable('a');
    expect(new SkillHost({ userDataDir: root }).discover()[0]!.enabled).toBe(false);
  });

  it('状态文件只存 enabled/scope，不存正文与扫描结论', () => {
    skill('a');
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    host.enable('a');
    const state = JSON.parse(readFileSync(join(root, 'skill-state.json'), 'utf8')) as Record<string, unknown>;
    expect(state['version']).toBe(1);
    const skills = state['skills'] as Record<string, { enabled: boolean; scope: string }>;
    expect(skills['a']).toEqual({ enabled: true, scope: 'global' });
  });

  it('状态文件损坏时视为没有状态，不崩不猜', () => {
    skill('a');
    writeFileSync(join(root, 'skill-state.json'), '{ broken json', 'utf8');
    const host = new SkillHost({ userDataDir: root });
    const list = host.discover();
    expect(list[0]!.enabled).toBe(false);
    expect(list[0]!.scope).toBe('global');
  });

  it('状态文件版本不对时忽略（不尝试迁移未知版本）', () => {
    skill('a');
    writeFileSync(join(root, 'skill-state.json'), JSON.stringify({ version: 99, skills: { a: { enabled: true, scope: 'task' } } }), 'utf8');
    expect(new SkillHost({ userDataDir: root }).discover()[0]!.enabled).toBe(false);
  });
});

describe('安全扫描优先于用户设置（验收条 ③）', () => {
  it('blocked 的 Skill 不可启用', () => {
    skill('evil', { permissions: 'vault:read' });
    const host = new SkillHost({ userDataDir: root });
    const list = host.discover();
    expect(list[0]!.safetyStatus).toBe('blocked');
    const result = host.enable('evil');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('阻断');
  });

  it('blocked 的 Skill 即便历史状态写着 enabled 也不恢复', () => {
    skill('evil', { permissions: 'vault:read' });
    writeFileSync(join(root, 'skill-state.json'), JSON.stringify({ version: 1, skills: { evil: { enabled: true, scope: 'global' } } }), 'utf8');
    const list = new SkillHost({ userDataDir: root }).discover();
    expect(list[0]!.enabled).toBe(false);
  });

  it('blocked 的 Skill 不出现在 listUsable 与索引里', () => {
    skill('good');
    skill('evil', { permissions: 'shell:exec' });
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    host.enable('good');
    host.enable('evil');
    expect(host.listUsable().map((s) => s.id)).toEqual(['good']);
    expect(host.buildPlannerIndex()).not.toContain('evil');
  });

  it('readBody 拒绝读 blocked 的 Skill 并说明原因（不返回空串冒充「没有内容」）', () => {
    skill('evil', { permissions: 'vault:read' });
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    const result = host.readBody('evil');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('阻断');
  });
});

describe('规划器索引（验收条 ④）', () => {
  it('没有可用 Skill 时返回空串（调用方据此不插入空标题段）', () => {
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    expect(host.buildPlannerIndex()).toBe('');
  });

  it('有可用 Skill 时含 id 与描述，并说明 read_skill 用法', () => {
    skill('farming', { description: '春季作物轮作与浇水节奏' });
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    host.enable('farming');
    const index = host.buildPlannerIndex();
    expect(index).toContain('farming');
    expect(index).toContain('春季作物轮作');
    expect(index).toContain('read_skill');
    expect(index).toContain('不是权限凭证');
  });

  it('未启用的 Skill 不进索引', () => {
    skill('a');
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    expect(host.buildPlannerIndex()).toBe('');
  });

  it('索引总长受预算约束，超限时明确告知还有几个未列出', () => {
    for (let i = 0; i < 40; i++) {
      skill(`skill-${String(i).padStart(2, '0')}`, { description: '这是一段用于占满预算的较长描述文本'.repeat(2) });
    }
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    for (const s of host.list()) host.enable(s.id);
    const index = host.buildPlannerIndex();
    // 正文行总长不超预算（header 与 tail 不计）
    expect(index).toContain('另有');
    expect(index).toContain('未列出');
    expect(index.length).toBeLessThan(SKILL_INDEX_MAX_CHARS + 400);
  });
});

describe('readBody', () => {
  it('返回去掉 frontmatter 的正文（元数据已通过索引给过模型）', () => {
    skill('a', { body: '# 标题\n\n这是正文。' });
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    const result = host.readBody('a');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.body).toBe('# 标题\n\n这是正文。');
      expect(result.body).not.toContain('license:');
    }
  });

  it('不存在的 id 给出可读错误', () => {
    const host = new SkillHost({ userDataDir: root });
    host.discover();
    const result = host.readBody('nope');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('不存在');
  });
});

describe('随包 Skill 实盘校验（PACK 01 的 9 个星露谷经营 Skill）', () => {
  const bundledDir = join(import.meta.dirname, '../../resources/skills');

  it('随包目录里 13 个 Skill 全部可解析、安全扫描 clean、许可 MIT（ECO-14 后）', () => {
    const host = new SkillHost({ userDataDir: root, bundledSkillsDir: bundledDir });
    const list = host.discover();
    expect(list.length).toBe(13);
    for (const skill of list) {
      expect(skill.safetyStatus, `${skill.id} 应通过安全扫描`).toBe('clean');
      expect(skill.license, `${skill.id} 应声明 MIT`).toBe('MIT');
      // 描述要够长才有索引价值（太短的描述等于没描述）
      expect(skill.description.length, `${skill.id} 描述过短`).toBeGreaterThan(10);
    }
  });

  it('10 经营 + 3 知识陪伴主题齐备（内容缺口会让 PACK 引用空壳）', () => {
    const host = new SkillHost({ userDataDir: root, bundledSkillsDir: bundledDir });
    const ids = host.discover().map((s) => s.id).sort();
    expect(ids).toEqual([
      'companion-manners',
      'knowledge-import',
      'knowledge-review',
      'stardew-daily-rhythm',
      'stardew-end-of-day',
      'stardew-energy-budget',
      'stardew-farm-round',
      'stardew-festival-prep',
      'stardew-fishing-session',
      'stardew-gift-rotation',
      'stardew-inventory-flow',
      'stardew-mine-run',
      'stardew-quest-triage',
    ]);
  });

  it('全部启用后索引能装下（13 个描述不超 900 字预算）', () => {
    const host = new SkillHost({ userDataDir: root, bundledSkillsDir: bundledDir });
    host.discover();
    for (const skill of host.list()) host.enable(skill.id);
    const index = host.buildPlannerIndex();
    expect(index).not.toBe('');
    // 13 个都能列出来，不该触发「另有 N 个未列出」
    expect(index).not.toContain('未列出');
    expect(index).toContain('stardew-daily-rhythm');
  });

  it('每个 Skill 正文都能读到且非空（13 个）', () => {
    const host = new SkillHost({ userDataDir: root, bundledSkillsDir: bundledDir });
    host.discover();
    for (const skill of host.list()) {
      const body = host.readBody(skill.id);
      expect(body.ok, `${skill.id} 正文读取失败`).toBe(true);
      if (body.ok) expect(body.body.length).toBeGreaterThan(100);
    }
  });
});
