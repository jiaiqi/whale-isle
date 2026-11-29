/**
 * Capability SDK 脚手架（ECO-20）。
 *
 * `init` 建一个自包含工作区（README + 插件 + Skill 示例），`new` 按组件类型
 * 生成**契约内**的声明文件。生成的每个文件都能被 `packages/ecosystem-catalog`
 * 的校验器直接校验——「同一契约管内外」不靠文档提醒，靠模板本身。
 *
 * 只生成**有契约**的五类：plugin / skill / mcp-server / provider / capability-pack。
 * game-mod 与 asset-pack 没有统一声明契约，拒绝生成裸 JSON（宁可不做，不发明字段）。
 */
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SCAFFOLD_KINDS = ['plugin', 'skill', 'mcp-server', 'provider', 'capability-pack'] as const;
export type ScaffoldKind = (typeof SCAFFOLD_KINDS)[number];

export function isScaffoldKind(value: string): value is ScaffoldKind {
  return (SCAFFOLD_KINDS as readonly string[]).includes(value);
}

/** 与 PluginManifestSchema / componentId name 段同一套规则：小写字母开头，a-z0-9- */
export function assertComponentId(id: string): void {
  if (!/^[a-z][a-z0-9-]*$/.test(id) || id.length > 64) {
    throw new Error(`组件 id 必须是 kebab-case（小写字母开头，仅含 a-z0-9-，≤64 字符）：${id}`);
  }
}

/** 组件类型 → 目录内文件名（同一目录下多种类型可共存而不覆盖） */
export function fileNameFor(kind: ScaffoldKind): string {
  switch (kind) {
    case 'plugin': return 'manifest.json';
    case 'skill': return 'SKILL.md';
    case 'mcp-server': return 'mcp-server.json';
    case 'provider': return 'provider.json';
    case 'capability-pack': return 'capability-pack.json';
  }
}

export interface RenderedComponent {
  kind: ScaffoldKind;
  fileName: string;
  content: string;
}

/** 纯函数：渲染模板（不碰盘，便于单测逐类过校验器） */
export function renderComponent(kind: ScaffoldKind, id: string): RenderedComponent {
  assertComponentId(id);
  const fileName = fileNameFor(kind);
  switch (kind) {
    case 'plugin':
      return {
        kind, fileName,
        content: JSON.stringify({
          id,
          name: id,
          version: '0.1.0',
          description: '（请补充：这个插件提供什么）',
          extensions: ['tool'],
          permissions: [],
        }, null, 2) + '\n',
      };
    case 'skill':
      return {
        kind, fileName,
        content: [
          '---',
          `name: ${id}`,
          'description: （请补充：什么时候使用这个技能）',
          'license: MIT',
          '---',
          '',
          `# ${id}`,
          '',
          '（请补充：步骤、术语与失败处理。Skill 只是说明文档，不执行代码、不授予权限。）',
          '',
        ].join('\n'),
      };
    case 'mcp-server':
      return {
        kind, fileName,
        content: JSON.stringify({
          id,
          label: id,
          transport: 'stdio',
          command: 'node',
          args: [`./${id}.mjs`],
          timeoutMs: 10_000,
        }, null, 2) + '\n',
      };
    case 'provider':
      return {
        kind, fileName,
        content: JSON.stringify({
          id,
          name: id,
          category: 'AGGREGATOR_LLM',
          variants: [{
            region: 'GLOBAL',
            planType: 'PAY_AS_YOU_GO',
            baseUrl: 'https://api.example.com/v1',
            protocol: 'openai',
          }],
          // 只写引用，不写 Key：明文 Key 会被 validateProviderJson 直接阻断。
          apiKeyMaskedOrRef: `vault:provider/${id}`,
          protocol: 'openai',
          discoveredModels: [],
        }, null, 2) + '\n',
      };
    case 'capability-pack':
      return {
        kind, fileName,
        content: JSON.stringify({
          id,
          name: id,
          version: '0.1.0',
          publisher: 'community',
          license: 'UNKNOWN',
          requires: [{
            componentId: 'replace:with:real-component',
            displayName: '（请替换为真实组件）',
          }],
          optional: [],
          conflicts: [],
          entrypoints: { skillIds: [] },
        }, null, 2) + '\n',
      };
  }
}

export interface NewComponentOptions {
  kind: ScaffoldKind;
  id: string;
  rootDir: string;
  force?: boolean;
}

/** 生成单个组件目录：`<rootDir>/<id>/<fileName>` */
export function newComponent(options: NewComponentOptions): { filePath: string; kind: ScaffoldKind } {
  const rendered = renderComponent(options.kind, options.id);
  const dir = join(options.rootDir, options.id);
  const filePath = join(dir, rendered.fileName);
  if (existsSync(filePath) && options.force !== true) {
    throw new Error(`目标已存在：${filePath}（加 --force 覆盖）`);
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(filePath, rendered.content);
  return { filePath, kind: options.kind };
}

export interface InitWorkspaceOptions {
  dir: string;
  force?: boolean;
}

const WORKSPACE_README = `# 能力包工作区

由 Whale Isle Capability SDK 初始化（ECO-20）。所有声明都用与内置包相同的契约。

## 校验

\`\`\`bash
pnpm sdk validate .
\`\`\`

## 新增组件

\`\`\`bash
pnpm sdk new plugin <kebab-case-id> --dir .
pnpm sdk new skill <kebab-case-id> --dir .
pnpm sdk new mcp-server <kebab-case-id> --dir .
pnpm sdk new provider <kebab-case-id> --dir .
pnpm sdk new capability-pack <kebab-case-id> --dir .
\`\`\`

## 三条纪律

1. 不提升权限：权限只写在清单里，由用户授予；Skill 与文档不能授权。
2. 第三方插件当前仅可被发现、不可启用（隔离加固完成前）。
3. 内容自写；不复制无许可证项目的代码或素材。
`;

/** 初始化示例工作区：README + 一个插件 + 一个 Skill（均可直接过校验） */
export function initWorkspace(options: InitWorkspaceOptions): { files: string[] } {
  const { dir } = options;
  if (existsSync(dir)) {
    if (!statSync(dir).isDirectory()) throw new Error(`目标不是目录：${dir}`);
    if (options.force !== true && readdirSync(dir).length > 0) {
      throw new Error(`目录非空：${dir}（请换一个空目录，或加 --force 只覆盖 SDK 生成的同名文件）`);
    }
  }
  const plugin = newComponent({ kind: 'plugin', id: 'hello-whale', rootDir: join(dir, 'plugins'), force: options.force ?? false });
  const skill = newComponent({ kind: 'skill', id: 'hello-skill', rootDir: join(dir, 'skills'), force: options.force ?? false });
  const readme = join(dir, 'README.md');
  writeFileSync(readme, WORKSPACE_README);
  return { files: [readme, plugin.filePath, skill.filePath] };
}
