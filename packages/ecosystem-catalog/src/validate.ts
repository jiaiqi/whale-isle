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
import { basename } from 'node:path';
import {
  AgentSkillManifestSchema,
  CapabilityPackManifestSchema,
  McpServerConfigSchema,
  ModelProviderConfigSchema,
} from '@workbench/shared-protocol';
import { parseSkillMarkdown, PluginManifestSchema, scanSkillSafety } from '@workbench/plugin-kit';
import type {
  AgentSkillManifest,
  CapabilityPackManifest,
  McpServerConfig,
  ModelProviderConfig,
} from '@workbench/shared-protocol';
import type { PluginManifest } from '@workbench/plugin-kit';

export type ValidateKind = 'plugin' | 'skill' | 'mcp-server' | 'provider' | 'capability-pack';

export type ValidateOutcome =
  | { ok: true; kind: ValidateKind; manifest: PluginManifest | AgentSkillManifest | McpServerConfig | ModelProviderConfig | CapabilityPackManifest; warnings: string[] }
  | { ok: false; kind: ValidateKind | 'unknown'; errors: string[] };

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

/** 校验 MCP 服务端声明（`mcp-server.json`，消费方按 transport 连） */
export function validateMcpServerJson(json: string): ValidateOutcome {
  let raw: unknown;
  try {
    raw = JSON.parse(json) as unknown;
  } catch (error) {
    return { ok: false, kind: 'mcp-server', errors: [`JSON 解析失败：${error instanceof Error ? error.message : String(error)}`] };
  }
  const parsed = McpServerConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, kind: 'mcp-server', errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  }
  const config = parsed.data;
  // 契约层为了两种 transport 共用一份 schema 把两个字段都设成可选；
  // 「可解析」不等于「可连接」——连不上时用户只会看到超时，所以这里按 transport 卡死。
  if (config.transport === 'stdio' && config.command === undefined) {
    return { ok: false, kind: 'mcp-server', errors: ['transport=stdio 必须提供 command（服务端启动命令）'] };
  }
  if (config.transport === 'streamable-http' && config.endpoint === undefined) {
    return { ok: false, kind: 'mcp-server', errors: ['transport=streamable-http 必须提供 endpoint（http(s) URL）'] };
  }
  const warnings: string[] = [];
  if (config.command !== undefined && config.endpoint !== undefined) {
    warnings.push('同时声明 command 与 endpoint：宿主按 transport 取用，另一个会被忽略');
  }
  return { ok: true, kind: 'mcp-server', manifest: config, warnings };
}

/** 校验模型供应商声明（`provider.json`）；明文 Key 是硬阻断，不是警告 */
export function validateProviderJson(json: string): ValidateOutcome {
  let raw: unknown;
  try {
    raw = JSON.parse(json) as unknown;
  } catch (error) {
    return { ok: false, kind: 'provider', errors: [`JSON 解析失败：${error instanceof Error ? error.message : String(error)}`] };
  }
  const parsed = ModelProviderConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, kind: 'provider', errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  }
  const config = parsed.data;
  if (config.apiKeyMaskedOrRef === '') {
    return { ok: false, kind: 'provider', errors: ['apiKeyMaskedOrRef 不能为空：填安全凭据库引用（如 vault:provider/xxx），不要填真实 Key'] };
  }
  // 社区模板最容易犯的错：把 Key 直接贴进 JSON。宁可挡回，也不让明文 Key 进仓库。
  if (/^(sk|sk-ant|xai|AIza)[-_A-Za-z0-9]{12,}$/.test(config.apiKeyMaskedOrRef)) {
    return { ok: false, kind: 'provider', errors: ['apiKeyMaskedOrRef 疑似明文 API Key：请改填 vault: 引用，真实 Key 只进本机凭据库'] };
  }
  const warnings: string[] = [];
  if (config.variants.length === 0) warnings.push('未声明任何 variants：该供应商无法发起请求');
  if (config.discoveredModels.length === 0) warnings.push('discoveredModels 为空：请先发现模型或手填 activeModelId');
  return { ok: true, kind: 'provider', manifest: config, warnings };
}

/** 校验能力包清单（`capability-pack.json`）；依赖是否真实存在由 packs 解析器判断，不在 SDK 越权 */
export function validateCapabilityPackJson(json: string): ValidateOutcome {
  let raw: unknown;
  try {
    raw = JSON.parse(json) as unknown;
  } catch (error) {
    return { ok: false, kind: 'capability-pack', errors: [`JSON 解析失败：${error instanceof Error ? error.message : String(error)}`] };
  }
  const parsed = CapabilityPackManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, kind: 'capability-pack', errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  }
  const manifest = parsed.data;
  const warnings: string[] = [];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.id)) {
    warnings.push('id 不是 kebab-case：componentId 的 name 段会与约定不一致');
  }
  const entry = manifest.entrypoints;
  if (entry.navTab === undefined && entry.panel === undefined && entry.skillIds.length === 0) {
    warnings.push('entrypoints 为空：装好后用户没有明确入口');
  }
  return { ok: true, kind: 'capability-pack', manifest, warnings };
}

/** 文件层：按文件名分派 */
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
  const name = basename(path);
  if (name === 'SKILL.md') {
    const id = path.split(/[\\/]/).at(-2) ?? 'unnamed';
    return validateSkillMarkdown(content, id);
  }
  if (name === 'manifest.json') return validateManifestJson(content);
  if (name === 'mcp-server.json') return validateMcpServerJson(content);
  if (name === 'provider.json') return validateProviderJson(content);
  if (name === 'capability-pack.json') return validateCapabilityPackJson(content);
  return { ok: false, kind: 'unknown', errors: [`无法识别的校验目标：${path}（应为 manifest.json / SKILL.md / mcp-server.json / provider.json / capability-pack.json）`] };
}
