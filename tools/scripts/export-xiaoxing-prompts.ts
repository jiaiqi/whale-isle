#!/usr/bin/env node
/**
 * V2-P2-11I：小星 114 项动作 · 提示词与参考图导出 CLI。
 *
 * 输入（事实源）：
 *   ① packages/pet-renderer/assets/gemini-astral/action-list-v2.json —— 114 项动作清单 SSOT；
 *   ② packages/pet-renderer/assets/gemini-astral/asset-provenance.json —— 参考图批准状态；
 *   ③ packages/shared-protocol/src/gemini-astral.ts —— 身份锁契约（经 @workbench/shared-protocol）。
 *
 * 输出（默认 artifacts/xiaoxing-export/，已被 .gitignore 忽略）：
 *   index.md / index.json / README.md / refs/ / <批次>/<动作>/{prompt,negative,spec,refs,import-request.template}
 *
 * ★ 本脚本**不调用任何平台、不产生任何费用、不消耗任何额度**——只做本地编译与落盘。
 *
 * 用法：
 *   pnpm export:xiaoxing                       # 全量导出到默认目录
 *   pnpm export:xiaoxing -- --batch B0-管线验证  # 只导出某个批次
 *   pnpm export:xiaoxing -- --action 待机呼吸休闲 # 只导出某个动作
 *   pnpm export:xiaoxing -- --out /tmp/xx      # 指定输出目录
 *   pnpm export:xiaoxing -- --no-copy-refs     # 不拷贝参考图（只写清单）
 *   pnpm export:xiaoxing -- --list             # 只列出动作，不落盘
 *   pnpm export:xiaoxing -- --print 待机呼吸休闲 # 打印某条动作的提示词到标准输出
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildExportBundle,
  buildPromptContext,
  buildReferenceRegistry,
  compileActionPrompt,
  writeExportBundle,
  type XiaoxingActionList,
} from '../../apps/desktop-host/src/main/xiaoxing-prompt-export.js';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');

const ACTION_LIST_PATH = join(repoRoot, 'packages', 'pet-renderer', 'assets', 'gemini-astral', 'action-list-v2.json');
const PROVENANCE_PATH = join(repoRoot, 'packages', 'pet-renderer', 'assets', 'gemini-astral', 'asset-provenance.json');
const DEFAULT_OUT = join(repoRoot, 'artifacts', 'xiaoxing-export');

interface CliOptions {
  out: string;
  batches: string[];
  actionIds: string[];
  copyRefs: boolean;
  list: boolean;
  print: string | null;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    out: DEFAULT_OUT,
    batches: [],
    actionIds: [],
    copyRefs: true,
    list: false,
    print: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    // pnpm 传参时会把分隔符 '--' 一并带进来——直接跳过
    if (arg === '--') continue;
    if (arg === '--out') {
      const value = argv[i + 1];
      if (value === undefined) throw new Error('--out 需要一个目录参数');
      options.out = resolve(value);
      i += 1;
    } else if (arg === '--batch') {
      const value = argv[i + 1];
      if (value === undefined) throw new Error('--batch 需要一个批次名参数');
      options.batches.push(value);
      i += 1;
    } else if (arg === '--action') {
      const value = argv[i + 1];
      if (value === undefined) throw new Error('--action 需要一个动作 id 参数');
      options.actionIds.push(value);
      i += 1;
    } else if (arg === '--no-copy-refs') {
      options.copyRefs = false;
    } else if (arg === '--list') {
      options.list = true;
    } else if (arg === '--print') {
      const value = argv[i + 1];
      if (value === undefined) throw new Error('--print 需要一个动作 id 参数');
      options.print = value;
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      console.log('用法：pnpm export:xiaoxing [--out <dir>] [--batch <名>] [--action <id>] [--no-copy-refs] [--list] [--print <id>]');
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return options;
}

function loadJson<T>(filePath: string): T {
  if (!existsSync(filePath)) {
    throw new Error(`事实源缺失：${filePath}（先跑 pnpm gen:xiaoxing-action-list）`);
  }
  return JSON.parse(readFileSync(filePath, 'utf8')) as T;
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const list = loadJson<XiaoxingActionList>(ACTION_LIST_PATH);
  const provenance = loadJson<unknown>(PROVENANCE_PATH);
  const references = buildReferenceRegistry(provenance);
  const ctx = buildPromptContext(references, list.globalBaseline.identityLocks);

  if (options.print !== null) {
    const item = list.items.find((i) => i.actionId === options.print);
    if (item === undefined) throw new Error(`清单里没有该动作：${options.print}`);
    process.stdout.write(compileActionPrompt(item, ctx));
    return;
  }

  if (options.list) {
    for (const item of list.items) {
      const filtered = (options.batches.length === 0 || options.batches.includes(item.batch))
        && (options.actionIds.length === 0 || options.actionIds.includes(item.actionId));
      if (!filtered) continue;
      console.log(`${String(item.index).padStart(3, ' ')}	${item.batch}	${item.kind}	${item.actionId}	${item.displayName}`);
    }
    return;
  }

  // 保留上一轮人工标记的 status（导出不应抹掉进度）
  let previousIndex: { items?: Array<{ actionId?: string; status?: string }> } | undefined;
  const previousIndexPath = join(options.out, 'index.json');
  if (existsSync(previousIndexPath)) {
    try {
      previousIndex = JSON.parse(readFileSync(previousIndexPath, 'utf8')) as typeof previousIndex;
    } catch {
      previousIndex = undefined;
    }
  }

  const bundle = buildExportBundle(list, ctx, {
    batches: options.batches,
    actionIds: options.actionIds,
    previousIndex,
  });
  const written = writeExportBundle(bundle, options.out, { repoRoot, copyRefs: options.copyRefs });

  console.log(`✓ 导出完成：${bundle.index.counts.total} 条动作 / ${bundle.index.counts.batches} 个批次`);
  console.log(`  输出目录：${options.out}`);
  console.log(`  文本文件：${written.files.length} 个`);
  console.log(`  参考图：${written.copiedRefs.length} 张${options.copyRefs ? '' : '（--no-copy-refs：未拷贝）'}`);
  console.log(`  清单状态：${bundle.index.actionListStatus}（未冻结，重新导出即可刷新）`);
  if (bundle.index.counts.total === 0) {
    console.log('  ⚠️ 没有导出任何动作——检查 --batch / --action 是否写对了');
  }
}

try {
  main();
} catch (error) {
  console.error(`✗ 导出失败：${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
