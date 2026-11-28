/**
 * Capability SDK 校验（ECO-20 骨架）。
 *
 * 一个 CLI 可校验两类产物：插件 `manifest.json`（PluginManifestSchema）与
 * Skill `SKILL.md`（AgentSkillManifestSchema 经 SkillHost 同款解析）。
 * 校验器只**复用**既有 schema——社区包与内置包过同一套契约，这是「同一
 * 契约管内外」的落点；模板包在 `tools/capability-sdk/templates/`。
 *
 * 纯函数 + 文件层分离：`validateManifestFile / validateSkillFile` 读盘后
 * 交给 `validateManifestJson / validateSkillMarkdown`（可独立单测）。
 */
import { existsSync, readFileSync } from 'node:fs';
import { AgentSkillManifestSchema } from '@workbench/shared-protocol';
import { parseSkillMarkdown, PluginManifestSchema, scanSkillSafety } from '@workbench/plugin-kit';
import type { AgentSkillManifest } from '@workbench/shared-protocol';
import type { PluginManifest } from '@workbench/plugin-kit';

export type ValidateOutcome =
  | { ok: true; kind: 'plugin' | 'skill'; manifest: PluginManifest | AgentSkillManifest; warnings: string[] }
  | { ok: false; kind: 'plugin' | 'skill' | 'unknown'; errors: string[] };

/** 校验插件 manifest JSON（字符串输入，不碰盘） */
export function validateManifestJson(json: string): ValidateOutcome {
  let raw: unknown;
  try {
    raw = JSON.parse(json) as unknown;
  } catch (error) {
    return { ok: false, kind: 'plugin', errors: [`JSON 解析失败：${error instanceof Error ? error.message : String(error)}`] };
  }
  const parsed = PluginManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, kind: 'plugin', errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  }
  const warnings: string[] = [];
  if (parsed.data.description === '') warnings.push('description 为空——生态页卡片将无文案');
  if (parsed.data.permissions.length === 0) warnings.push('未声明任何 permissions（插件将无法申请资源访问）');
  return { ok: true, kind: 'plugin', manifest: parsed.data, warnings };
}

/** 校验 SKILL.md（与 SkillHost 同款 frontmatter 解析 + 安全扫描） */
export function validateSkillMarkdown(content: string, id: string): ValidateOutcome {
  const dirs = { hasReferences: false, hasScripts: false, hasAssets: false };
  const manifest = parseSkillMarkdown(content, id, `/virtual/${id}`, dirs);
  const safety = scanSkillSafety({ license: manifest.license, declaredPermissions: manifest.declaredPermissions }, content);
  const warnings = safety.status === 'clean'
    ? []
    : [`安全扫描 ${safety.status}：${safety.findings.join('；')}`];
  if (manifest.license === 'UNKNOWN') warnings.push('license 未声明（SkillHost 会以 warning 展示）');
  if (safety.status === 'blocked') {
    return { ok: false, kind: 'skill', errors: [`安全扫描阻断：${safety.findings.join('；')}`] };
  }
  const parsed = AgentSkillManifestSchema.safeParse(manifest);
  if (!parsed.success) {
    return { ok: false, kind: 'skill', errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  }
  return { ok: true, kind: 'skill', manifest: parsed.data, warnings };
}

/** 文件层：按扩展名/文件名分派 */
export function validateFile(path: string): ValidateOutcome {
  if (!existsSync(path)) {
    return { ok: false, kind: 'unknown', errors: [`文件不存在：${path}`] };
  }
  let content: string;
  try {
    content = readFileSync(path, 'utf8');
  } catch (error) {
    // 目录 / 二进制 / 权限问题都归 io-error——不抛异常，CLI 才能逐个文件校验后汇总
    return { ok: false, kind: 'unknown', errors: [`读取失败：${error instanceof Error ? error.message : String(error)}`] };
  }
  if (path.endsWith('SKILL.md')) {
    const id = path.split('/').at(-2) ?? 'unnamed';
    return validateSkillMarkdown(content, id);
  }
  if (path.endsWith('manifest.json')) {
    return validateManifestJson(content);
  }
  return { ok: false, kind: 'unknown', errors: [`无法识别的校验目标：${path}（应为 manifest.json 或 SKILL.md）`] };
}
