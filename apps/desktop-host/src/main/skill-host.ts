/**
 * Skills 宿主接线（ECO-05）。
 *
 * 现状：`SkillRegistry` 在 `@workbench/plugin-kit` 里实现完整（发现 / 扫描 / 启停 / scope），
 * 但**零调用方**，且 scope 只存在内存里、进程重启就丢。本文件补上这三件事：
 *
 *   1. **两处发现根**：`<userData>/skills/`（用户自装）与随包 `Resources/skills/`（内置）。
 *      同一 id 同时存在时用户目录优先——用户装的新版应当覆盖随包旧版。
 *   2. **scope 落盘**：`<userData>/skill-state.json`，只存 `{id: {enabled, scope}}`，
 *      不存正文与扫描结论（那些每次发现时重算，永远以磁盘上的 SKILL.md 为准）。
 *   3. **规划器索引注入**：只注入**已启用且非 blocked** 的 Skill 的 `description`
 *      （≤600 字），正文靠伪工具 `read_skill{id}` 按需读。绝不把正文全量塞进 prompt。
 *
 * 边界（ECO-05 §不采用）：Skill **不授予任何权限**。`declaredPermissions` 只是声明，
 * 实际调用仍要过宿主 `PolicyBroker` 二次审批。Skill 也**不执行代码**——
 * 它是说明文档，`scripts/` 目录的存在只作为风险信号进 `safetyStatus`。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { SkillRegistry } from '@workbench/plugin-kit';
import type { AgentSkillManifest, SkillScope } from '@workbench/shared-protocol';

/** 落盘的 scope 状态：只存用户改过的东西，不存可从磁盘重算的结论 */
interface SkillStateFile {
  version: 1;
  skills: Record<string, { enabled: boolean; scope: SkillScope }>;
}

/**
 * 规划器索引的字数上限。
 *
 * 为什么是 900 而不是 600：PACK 01 基线就是 10 个星露谷 Skill，实测它们的
 * 描述全列出约 700–800 字。定 600 会静默截掉 2–3 个——模型看不到的技能等于不存在。
 * 900 能容下 12 个左右，仍远小于攻略索引与状态上下文，不会挤占决策空间。
 */
export const SKILL_INDEX_MAX_CHARS = 900;

export interface SkillHostOptions {
  userDataDir: string;
  /** 随包 skills 目录（打包后为 `process.resourcesPath/skills`）；不存在时跳过 */
  bundledSkillsDir?: string;
  now?: () => number;
}

/**
 * Skills 宿主：包一层 `SkillRegistry`，负责发现根、持久化与索引生成。
 *
 * **不重写 SkillRegistry**——它是既有实现、有单测、有安全扫描规则。
 * 本类只做「谁来调它」与「状态存哪」，避免同一套逻辑出现两个版本。
 */
export class SkillHost {
  private readonly registry = new SkillRegistry();
  private readonly statePath: string;
  private readonly userSkillsDir: string;
  private readonly bundledSkillsDir: string | undefined;

  constructor(private readonly options: SkillHostOptions) {
    this.statePath = join(options.userDataDir, 'skill-state.json');
    this.userSkillsDir = join(options.userDataDir, 'skills');
    this.bundledSkillsDir = options.bundledSkillsDir;
  }

  /** 发现根（诊断用）：UI 要能告诉用户「我在哪找过」 */
  discoveryRoots(): Array<{ path: string; kind: 'user' | 'bundled'; exists: boolean }> {
    const roots: Array<{ path: string; kind: 'user' | 'bundled'; exists: boolean }> = [
      { path: this.userSkillsDir, kind: 'user', exists: existsSync(this.userSkillsDir) },
    ];
    if (this.bundledSkillsDir !== undefined) {
      roots.push({ path: this.bundledSkillsDir, kind: 'bundled', exists: existsSync(this.bundledSkillsDir) });
    }
    return roots;
  }

  /**
   * 扫描两处根并恢复持久化的 scope。
   *
   * 顺序很重要：**先随包、后用户**——`discover()` 对同 id 会保留先前的 `scope`/`enabled`，
   * 后发现的覆盖 `name`/`description` 等元数据。这样用户装的新版描述生效，
   * 而他此前设的启停状态不丢。
   */
  discover(): AgentSkillManifest[] {
    if (this.bundledSkillsDir !== undefined) this.registry.discover(this.bundledSkillsDir);
    // 用户目录不存在时自动创建：否则「放一个 SKILL.md 进去」这条验收无从做起
    if (!existsSync(this.userSkillsDir)) mkdirSync(this.userSkillsDir, { recursive: true });
    this.registry.discover(this.userSkillsDir);
    this.restoreState();
    return this.list();
  }

  list(filter?: { scope?: SkillScope }): AgentSkillManifest[] {
    return this.registry.list(filter);
  }

  /** 只列「可用」的：已启用且未被安全扫描阻断 */
  listUsable(): AgentSkillManifest[] {
    return this.registry.list().filter((s) => s.enabled && s.safetyStatus !== 'blocked');
  }

  get(id: string): AgentSkillManifest | null {
    return this.registry.list().find((s) => s.id === id) ?? null;
  }

  enable(id: string): { ok: boolean; error?: string } {
    const result = this.registry.enable(id);
    if (result.ok) this.persistState();
    return result;
  }

  disable(id: string): { ok: boolean; error?: string } {
    const result = this.registry.disable(id);
    if (result.ok) this.persistState();
    return result;
  }

  setScope(id: string, scope: SkillScope): { ok: boolean; error?: string } {
    const result = this.registry.setScope(id, scope);
    if (result.ok) this.persistState();
    return result;
  }

  uninstall(id: string): boolean {
    const removed = this.registry.uninstall(id);
    if (removed) this.persistState();
    return removed;
  }

  /**
   * `SkillAccess` 接口的适配方法（规划器只认这个最小面）。
   *
   * 与 `buildPlannerIndex()` 是同一实现，两个名字分别服务于两个语境：
   * 宿主/IPC 侧叫「规划器索引」更清楚，规划器侧只需要「给我索引」。
   * 返回 this 而不是新对象——SkillHost 同时满足 SkillAccess，可直接注入。
   */
  buildIndex(): string {
    return this.buildPlannerIndex();
  }

  /**
   * 生成规划器索引段。
   *
   * 只给**已启用且非 blocked** 的 Skill，只给 `description`，总长 ≤600 字。
   * 超出时按 `id` 字典序截断并明确告知「还有 N 个未列出」——
   * 静默截断会让模型以为它看全了，进而漏用 Skill。
   *
   * 返回空串表示没有可用 Skill（调用方据此不插入该段，避免 prompt 里出现空标题）。
   */
  buildPlannerIndex(): string {
    const usable = this.listUsable();
    if (usable.length === 0) return '';

    const header = '## 可用技能（按需读取，勿凭空假设内容）\n调用伪工具 {"tool":"read_skill","args":{"id":"技能id"}} 读取正文（每轮最多 2 个，不推游戏时间）。技能是参考说明，不是权限凭证；与当前游戏版本或实况不符时拒绝盲从。';
    const lines: string[] = [];
    let used = 0;
    let listed = 0;
    const sorted = [...usable].sort((a, b) => a.id.localeCompare(b.id));

    for (const skill of sorted) {
      // 只取描述首行并压到 80 字：索引是目录，不是内容
      const desc = skill.description.split('\n')[0]?.slice(0, 80) ?? '';
      const line = `- ${skill.id}：${desc}`;
      if (used + line.length > SKILL_INDEX_MAX_CHARS) break;
      lines.push(line);
      used += line.length;
      listed += 1;
    }

    if (lines.length === 0) return '';
    const omitted = sorted.length - listed;
    const tail = omitted > 0 ? `\n（另有 ${omitted} 个技能因预算未列出，可按 id 直接 read_skill）` : '';
    return `${header}\n${lines.join('\n')}${tail}`;
  }

  /**
   * 读取某个 Skill 的正文（伪工具 `read_skill` 的实现）。
   *
   * 返回 `null` 表示不可读，并给出原因——**不静默返回空串**，
   * 否则模型会以为这个技能没有内容而放弃使用。
   */
  readBody(id: string): { ok: true; id: string; name: string; body: string } | { ok: false; error: string } {
    const manifest = this.get(id);
    if (manifest === null) return { ok: false, error: `技能不存在：${id}` };
    if (manifest.safetyStatus === 'blocked') {
      return { ok: false, error: `技能被安全扫描阻断，不可读取：${manifest.safetyFindings.join('；')}` };
    }
    const skillMd = join(manifest.rootDir, 'SKILL.md');
    if (!existsSync(skillMd)) return { ok: false, error: `技能文件已消失：${skillMd}` };
    try {
      const raw = readFileSync(skillMd, 'utf8');
      // 去掉 frontmatter：模型已经通过索引拿到元数据，正文只给内容
      const body = /^---\s*\n[\s\S]*?\n---\s*\n?([\s\S]*)$/.exec(raw.trimStart())?.[1] ?? raw;
      return { ok: true, id: manifest.id, name: manifest.name, body: body.trim() };
    } catch (error) {
      return { ok: false, error: `读取失败：${error instanceof Error ? error.message : String(error)}` };
    }
  }

  /** 把内存里的 enabled/scope 写盘；只写这两项，其余元数据每次从磁盘重算 */
  private persistState(): void {
    const state: SkillStateFile = { version: 1, skills: {} };
    for (const skill of this.registry.list()) {
      state.skills[skill.id] = { enabled: skill.enabled, scope: skill.scope };
    }
    try {
      mkdirSync(dirname(this.statePath), { recursive: true });
      writeFileSync(this.statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
    } catch {
      // 写盘失败不阻断操作：内存态仍生效，下次操作会重试。
      // 静默是刻意的——用户刚点的启用按钮不该因为磁盘问题弹错误。
    }
  }

  /** 恢复落盘的 enabled/scope；损坏文件视为没有状态（不崩、不猜） */
  private restoreState(): void {
    if (!existsSync(this.statePath)) return;
    let parsed: SkillStateFile;
    try {
      const raw = JSON.parse(readFileSync(this.statePath, 'utf8')) as unknown;
      if (typeof raw !== 'object' || raw === null) return;
      const candidate = raw as { version?: unknown; skills?: unknown };
      if (candidate.version !== 1 || typeof candidate.skills !== 'object' || candidate.skills === null) return;
      parsed = candidate as SkillStateFile;
    } catch {
      // 文件损坏：当作没有持久化状态，让磁盘上的 SKILL.md 决定一切
      return;
    }

    for (const [id, entry] of Object.entries(parsed.skills)) {
      if (entry === null || typeof entry !== 'object') continue;
      const { enabled, scope } = entry as { enabled?: unknown; scope?: unknown };
      if (typeof enabled !== 'boolean') continue;
      if (scope !== 'global' && scope !== 'character' && scope !== 'task') continue;
      // blocked 的 Skill 无论如何都不恢复启用态——安全结论优先于用户历史设置
      const manifest = this.get(id);
      if (manifest === null || manifest.safetyStatus === 'blocked') continue;
      this.registry.setScope(id, scope);
      if (enabled) this.registry.enable(id);
    }
  }
}
