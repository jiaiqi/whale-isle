/**
 * Capability SDK CLI 逻辑（ECO-20）：参数解析、目录收集、结果打印。
 *
 * 校验语义完全复用 `@workbench/ecosystem-catalog` 的 `validateFile`——
 * CLI 不另写一套规则，避免「命令行过了、宿主不过」的双标准。
 * 入口只做 `process.argv` 转发，见 `cli.ts`。
 */
import { readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { validateFile, type ValidateOutcome } from '@workbench/ecosystem-catalog';
import {
  assertComponentId,
  initWorkspace,
  isScaffoldKind,
  newComponent,
  SCAFFOLD_KINDS,
  type ScaffoldKind,
} from './scaffold.js';

/** 校验器认识的声明文件名；目录模式只收这些，避免把无关 JSON 当插件 */
export const TARGET_BASENAMES = [
  'manifest.json',
  'SKILL.md',
  'mcp-server.json',
  'provider.json',
  'capability-pack.json',
] as const;

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist']);

export type ParsedArgs =
  | { cmd: 'help' }
  | { cmd: 'validate'; paths: string[]; json: boolean }
  | { cmd: 'init'; dir: string; force: boolean }
  | { cmd: 'new'; kind: ScaffoldKind; id: string; dir: string; force: boolean }
  | { cmd: 'error'; message: string };

const HELP = `Whale Isle Capability SDK（ECO-20）

用法：
  pnpm sdk validate <文件或目录...> [--json]
  pnpm sdk init <空目录> [--force]
  pnpm sdk new <类型> <kebab-case-id> [--dir <根目录>] [--force]

类型：${SCAFFOLD_KINDS.join(' / ')}
说明：
  · validate 目录时递归查找 manifest.json / SKILL.md / mcp-server.json /
    provider.json / capability-pack.json，跳过 node_modules/.git/dist。
  · 只生成有契约的五类；game-mod / asset-pack 没有统一声明契约，不生成裸 JSON。
  · 退出码：0 全部通过；1 有阻断错误；2 参数错误。`;

/** 解析参数；未知参数一律 error（不猜用户意图） */
export function parseArgs(argv: string[]): ParsedArgs {
  if (argv.length === 0) return { cmd: 'help' };
  const [head, ...rest] = argv;
  if (head === 'help' || head === '--help' || head === '-h') return { cmd: 'help' };

  if (head === 'validate') {
    const paths: string[] = [];
    let json = false;
    for (const arg of rest) {
      if (arg === '--json') json = true;
      else if (arg.startsWith('-')) return { cmd: 'error', message: `validate 不认识的参数：${arg}` };
      else paths.push(arg);
    }
    if (paths.length === 0) return { cmd: 'error', message: 'validate 至少需要一个文件或目录' };
    return { cmd: 'validate', paths, json };
  }

  if (head === 'init') {
    const positional: string[] = [];
    let force = false;
    for (const arg of rest) {
      if (arg === '--force') force = true;
      else if (arg.startsWith('-')) return { cmd: 'error', message: `init 不认识的参数：${arg}` };
      else positional.push(arg);
    }
    if (positional.length !== 1) return { cmd: 'error', message: 'init 需要且只接受一个目标目录' };
    return { cmd: 'init', dir: positional[0] as string, force };
  }

  if (head === 'new') {
    const positional: string[] = [];
    let dir: string | null = null;
    let force = false;
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i] as string;
      if (arg === '--force') force = true;
      else if (arg === '--dir') {
        const value = rest[i + 1];
        if (value === undefined) return { cmd: 'error', message: '--dir 缺少目录值' };
        dir = value;
        i += 1;
      } else if (arg.startsWith('-')) return { cmd: 'error', message: `new 不认识的参数：${arg}` };
      else positional.push(arg);
    }
    const [kind, id] = positional;
    if (kind === undefined || id === undefined || positional.length !== 2) {
      return { cmd: 'error', message: 'new 需要 <类型> <id> 两个位置参数' };
    }
    if (!isScaffoldKind(kind)) {
      return { cmd: 'error', message: `未知组件类型：${kind}（可选 ${SCAFFOLD_KINDS.join(' / ')}）` };
    }
    try {
      assertComponentId(id);
    } catch (error) {
      return { cmd: 'error', message: messageOf(error) };
    }
    return { cmd: 'new', kind, id, dir: dir ?? '.', force };
  }

  return { cmd: 'error', message: `未知命令：${head}（可用 validate / init / new / help）` };
}

/** 目录递归收集：按 basename 精确匹配，排序保证输出稳定 */
export function collectTargets(root: string): string[] {
  if (!statSync(root).isDirectory()) return [root];
  const found: string[] = [];
  for (const entry of readdirSync(root)) {
    if (SKIP_DIRS.has(entry)) continue;
    const path = join(root, entry);
    if (statSync(path).isDirectory()) found.push(...collectTargets(path));
    else if ((TARGET_BASENAMES as readonly string[]).includes(basename(path))) found.push(path);
  }
  return found.sort();
}

/** 统一错误消息（Error 与非 Error 都覆盖；导出以便单测两条分支） */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export interface CliIo {
  out: (line: string) => void;
  err: (line: string) => void;
  cwd: () => string;
}

interface ReportRow {
  path: string;
  ok: boolean;
  kind: ValidateOutcome['kind'];
  errors: string[];
  warnings: string[];
}

function toRow(path: string, outcome: ValidateOutcome): ReportRow {
  return outcome.ok
    ? { path, ok: true, kind: outcome.kind, errors: [], warnings: outcome.warnings }
    : { path, ok: false, kind: outcome.kind, errors: outcome.errors, warnings: [] };
}

function printRow(row: ReportRow, io: CliIo): void {
  if (row.ok) {
    io.out(`✓ ${row.kind}  ${row.path}`);
    for (const warning of row.warnings) io.out(`  ! ${warning}`);
  } else {
    io.err(`✗ ${row.kind}  ${row.path}`);
    for (const error of row.errors) io.err(`  · ${error}`);
  }
}

/** 执行 CLI；返回退出码（0 通过 / 1 阻断 / 2 参数错误），便于单测直接断言 */
export function runCli(argv: string[], io: CliIo): number {
  const parsed = parseArgs(argv);
  if (parsed.cmd === 'help') {
    io.out(HELP);
    return 0;
  }
  if (parsed.cmd === 'error') {
    io.err(`参数错误：${parsed.message}`);
    io.err('运行 `pnpm sdk help` 查看用法。');
    return 2;
  }

  if (parsed.cmd === 'validate') {
    const files: string[] = [];
    for (const target of parsed.paths) {
      try {
        files.push(...collectTargets(target));
      } catch (error) {
        io.err(`无法读取目标：${target}（${messageOf(error)}）`);
        return 1;
      }
    }
    if (files.length === 0) {
      io.err('没有找到可校验的声明文件（manifest.json / SKILL.md / mcp-server.json / provider.json / capability-pack.json）。');
      return 1;
    }
    const rows = files.map((file) => toRow(file, validateFile(file)));
    if (parsed.json) {
      io.out(JSON.stringify(rows, null, 2));
    } else {
      for (const row of rows) printRow(row, io);
    }
    const failed = rows.filter((row) => !row.ok).length;
    const warned = rows.filter((row) => row.warnings.length > 0).length;
    if (!parsed.json) io.out(`\n汇总：${rows.length - failed} 通过 / ${failed} 失败 / ${warned} 有警告`);
    return failed === 0 ? 0 : 1;
  }

  try {
    if (parsed.cmd === 'init') {
      const { files } = initWorkspace({ dir: parsed.dir, force: parsed.force });
      io.out(`已初始化工作区：${parsed.dir}`);
      for (const file of files) io.out(`  + ${file}`);
      io.out(`下一步：pnpm sdk validate ${parsed.dir}`);
      return 0;
    }
    const { filePath } = newComponent({
      kind: parsed.kind,
      id: parsed.id,
      rootDir: parsed.dir === '.' ? io.cwd() : parsed.dir,
      force: parsed.force,
    });
    io.out(`已生成 ${parsed.kind}：${filePath}`);
    io.out(`下一步：pnpm sdk validate ${filePath}`);
    return 0;
  } catch (error) {
    io.err(`失败：${messageOf(error)}`);
    return 1;
  }
}
