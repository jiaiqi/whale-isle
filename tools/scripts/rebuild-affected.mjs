#!/usr/bin/env node
/**
 * 受影响包强制重建（V2-P2-11AG）—— 把「构建纪律」从口头约定变成脚本。
 *
 * ★ 为什么要有它（11V 证据 §5 第 12 条诚实边界的直接落地）：
 *   「改完 `packages/pet-renderer` 必须单独重建再重建 `desktop-host`」——
 *   这条纪律**当时只写在文档里，靠人记住**，而踩坑的代价是「门禁全绿但 E2E 仍失败」。
 *   11V 实测到两类**不同的**旧产物陷阱：
 *   ① **bundle 用旧 dist**（11V 型）：源码改了、`packages/pet-renderer/dist` 已是新的，
 *      但 `apps/desktop-host/dist/renderer/pet-stage/main.js` **仍是旧判定** ——
 *      因为 desktop-host 的 build 没重跑，esbuild 又按旧入口打包。
 *      → 对策：**必须重跑 desktop-host 的 build**。
 *   ② **类型不一致被增量掩盖**（11T 型）：11T 给 `PetActionStateSchema` 加了枚举值，
 *      但下游 `pet-renderer` 的 `SLOT_LABELS` 没同步 → **11T 当时门禁 8/8 全绿**，
 *      直到改了 pet-renderer 触发该项目重建才暴露（TS2741）。
 *      → 对策：**对受影响子树强制重新类型检查**（`tsc -b --force`），不给增量缓存任何机会。
 *
 * ★ 本脚本做什么（两段，缺一不可）：
 *   第 1 段：`tsc -b --force <受影响项目>` —— 强制重新检查受影响包**及其下游**的类型
 *            （堵住 ① 里的 11T 型漏检）；
 *   第 2 段：`pnpm --filter <受影响包>... build` —— 按**拓扑序**重建受影响包**及其下游**，
 *            desktop-host 的 esbuild bundle 一并刷新（堵住 11V 型旧 bundle）。
 *
 * ★ 用法：
 *   node tools/scripts/rebuild-affected.mjs                # 按「工作区 vs HEAD」算受影响包
 *   node tools/scripts/rebuild-affected.mjs --since <ref>  # 算 <ref>..HEAD 的已提交改动（并含工作区）
 *   node tools/scripts/rebuild-affected.mjs --pkg @workbench/pet-renderer   # 直接点名
 *   node tools/scripts/rebuild-affected.mjs --dry-run      # 只打印计划，不执行
 *
 * ★ 口径：只认**工作区内的包**（packages/ apps/ services/ 下的 package.json）；
 *   下游关系从各包的 dependencies/devDependencies 里**只认工作区包名**推导。
 *   零新依赖、纯 node。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKSPACE_DIRS = ['packages', 'apps', 'services'];

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const sinceIdx = args.indexOf('--since');
const sinceRef = sinceIdx >= 0 ? args[sinceIdx + 1] : null;
const pkgIdx = args.indexOf('--pkg');
const namedPackages = pkgIdx >= 0 ? args[pkgIdx + 1].split(',').map((x) => x.trim()).filter(Boolean) : [];

function run(cmd, argv, opts = {}) {
  const res = spawnSync(cmd, argv, { cwd: ROOT, encoding: 'utf8', ...opts });
  return { status: res.status, stdout: res.stdout ?? '', stderr: res.stderr ?? '', error: res.error };
}

/** 收集工作区内的包 */
function collectPackages() {
  const packages = [];
  for (const dir of WORKSPACE_DIRS) {
    const base = join(ROOT, dir);
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base)) {
      const pkgPath = join(base, entry, 'package.json');
      if (!existsSync(pkgPath)) continue;
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
        if (typeof pkg.name !== 'string') continue;
        packages.push({
          name: pkg.name,
          dir: join(base, entry),
          relDir: relative(ROOT, join(base, entry)),
          deps: Object.keys({ ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) }),
        });
      } catch {
        // 坏 package.json 跳过，不影响其余
      }
    }
  }
  return packages;
}

/** 变更文件集：工作区 vs HEAD（+ 未跟踪），或 <ref>..HEAD */
function changedFiles() {
  const files = new Set();
  const add = (out) => {
    for (const line of out.split('\n')) {
      const trimmed = line.trim();
      if (trimmed !== '') files.add(trimmed);
    }
  };
  if (sinceRef !== null) {
    const res = run('git', ['diff', '--name-only', `${sinceRef}...HEAD`]);
    add(res.stdout);
  }
  const worktree = run('git', ['diff', '--name-only', 'HEAD']);
  add(worktree.stdout);
  const untracked = run('git', ['ls-files', '--others', '--exclude-standard']);
  add(untracked.stdout);
  return [...files];
}

const packages = collectPackages();
const byName = new Map(packages.map((p) => [p.name, p]));

/** 下游（谁依赖我）—— 传递闭包 */
function downstreamOf(names) {
  const result = new Set(names);
  let changed = true;
  while (changed) {
    changed = false;
    for (const pkg of packages) {
      if (result.has(pkg.name)) continue;
      if (pkg.deps.some((dep) => result.has(dep))) {
        result.add(pkg.name);
        changed = true;
      }
    }
  }
  return result;
}

let affectedNames = [];
if (namedPackages.length > 0) {
  const unknown = namedPackages.filter((name) => !byName.has(name));
  if (unknown.length > 0) {
    console.error(`✗ 未知的工作区包：${unknown.join(', ')}`);
    console.error(`  可用：${[...byName.keys()].join(', ')}`);
    process.exit(1);
  }
  // ★ 点名模式同样要带上**下游** —— 「改完 pet-renderer 必须重建 desktop-host」
  //   正是本脚本要固化的那条纪律；只重建点名的那一个包 = 把 11V 的坑原样留下。
  affectedNames = [...downstreamOf(new Set(namedPackages))];
} else {
  const files = changedFiles();
  const changedPkgs = new Set();
  for (const file of files) {
    for (const pkg of packages) {
      if (file === pkg.relDir || file.startsWith(`${pkg.relDir}/`)) changedPkgs.add(pkg.name);
    }
  }
  if (changedPkgs.size === 0) {
    console.log('没有检测到受影响的工作区包（无需重建）');
    process.exit(0);
  }
  affectedNames = [...downstreamOf(changedPkgs)];
}

const affected = affectedNames
  .map((name) => byName.get(name))
  .filter((p) => p !== undefined)
  .sort((a, b) => a.name.localeCompare(b.name));

console.log(`受影响包（含下游，${affected.length} 个）：`);
for (const pkg of affected) console.log(`  - ${pkg.name}  (${pkg.relDir})`);

if (affected.length === 0) {
  console.log('无需重建');
  process.exit(0);
}

const projects = affected.map((p) => p.relDir).join(' ');
const filters = affected.map((p) => p.name).join(',');

/** 第 1 段：强制重新类型检查（不给增量缓存任何机会） */
const forceCmd = ['tsc', '-b', '--force', ...affected.map((p) => p.relDir)];
/** 第 2 段：按拓扑序重建受影响包及其下游，desktop-host 的 bundle 一并刷新 */
const buildCmd = ['--filter', filters, 'build'];

console.log('');
console.log(`第 1 段（强制重新类型检查，堵 11T 型增量掩盖）：pnpm exec ${forceCmd.join(' ')}`);
console.log(`第 2 段（拓扑序重建 + 刷新 bundle，堵 11V 型旧 dist）：pnpm ${buildCmd.join(' ')}`);

if (dryRun) {
  console.log('');
  console.log('--dry-run：只打印计划，未执行');
  process.exit(0);
}

const force = run('pnpm', ['exec', ...forceCmd]);
if (force.status !== 0) {
  console.error(`✗ 第 1 段失败（exit ${force.status}）：`);
  console.error(force.stdout + force.stderr);
  process.exit(force.status ?? 1);
}
const build = run('pnpm', buildCmd);
if (build.status !== 0) {
  console.error(`✗ 第 2 段失败（exit ${build.status}）：`);
  console.error(build.stdout + build.stderr);
  process.exit(build.status ?? 1);
}
console.log('');
console.log(`✅ 强制重建完成：${affected.length} 个包（类型已重新检查、bundle 已刷新）`);
