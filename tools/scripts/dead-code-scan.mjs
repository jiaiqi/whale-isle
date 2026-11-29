/**
 * 死代码扫描（V2-P2-11AA）—— 零新依赖，纯 node。
 *
 * ★ 为什么要有它：AGENTS.md §3.3 把「死代码检查」写进了 Gate 1 的职责，
 *   但 `verify-gate.mjs` 的 Gate 1 实际只做了 `tsc -b` + `dependency-cruiser` ——
 *   **死代码检查从来没接线**。而 11X/11Y 连续查出的「只有 spec 消费、无生产消费方」
 *   正是这类腐化的典型形态（函数在、调用方不在）。
 *
 * ★ 口径（刻意保守，宁可漏报不可误报）：
 *   - 只看**运行时**导出（function / const / class / enum）；
 *     `type` / `interface` 排除 —— 它们是**编译期**契约（尤其 shared-protocol 的
 *     Zod 推导类型），运行时无引用是**正常**的，误报会淹没真问题。
 *   - 计数口径 = 全仓标识符出现次数；**≤1 次** = 只有定义处 = 无人引用。
 *   - 测试文件里的导出**不算**死代码（测试本身可能是唯一消费者）。
 *   - 不做跨包「是否对外 API」的判断 —— shared-protocol 本身就是对外契约面。
 *
 * ★ 基线机制（Gate 1 用）：`--baseline <file>` 只报「不在基线里的」死导出 ——
 *   **存量出报告 + 新增即阻断**。基线里每一条都对应一个已知的历史遗留，
 *   清理一条就少登记一条（基线会随清理逐步缩短，最终为空 = 仓库无存量死导出）。
 *   确需保留时往基线里登记并写明理由，不要靠放宽口径把问题藏起来。
 *
 * 用法：
 *   node tools/scripts/dead-code-scan.mjs                       # 全量报告 + 退出码 1（有死代码）
 *   node tools/scripts/dead-code-scan.mjs --json                # 机器可读
 *   node tools/scripts/dead-code-scan.mjs --baseline <file>     # 只报「新增」（对比基线）
 *   DEAD_CODE_WRITE_BASELINE=1 node tools/scripts/dead-code-scan.mjs   # 重写基线
 */
import { readdirSync, readFileSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const REPO = process.cwd();
const ROOTS = ['packages', 'apps', 'services', 'tools'];
/** 扫描时跳过的目录 */
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage', '.next', 'out']);

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const baselineIdx = args.indexOf('--baseline');
const baselinePath = baselineIdx >= 0 ? args[baselineIdx + 1] : null;

/** 收集源文件 */
function collectFiles() {
  const files = [];
  const walk = (dir) => {
    let entries = [];
    try { entries = readdirSync(dir); } catch { return; }
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry)) continue;
      const full = join(dir, entry);
      let st;
      try { st = statSync(full); } catch { continue; }
      if (st.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry) && !/\.d\.ts$/.test(entry)) files.push(full);
    }
  };
  for (const root of ROOTS) walk(join(REPO, root));
  return files;
}

const isTestFile = (file) =>
  /\.(spec|test)\.(ts|tsx)$/.test(file) || file.includes('__tests__') || /\.e2e\.spec\./.test(file);

const EXPORT_RE = /^export\s+(?:async\s+)?(?:function|const|class|enum)\s+([A-Za-z_][A-Za-z0-9_]*)/gm;
const IDENT_RE = /[A-Za-z_][A-Za-z0-9_]*/g;

const files = collectFiles();
const counts = new Map();
const defs = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(IDENT_RE)) counts.set(m[0], (counts.get(m[0]) ?? 0) + 1);
  for (const m of text.matchAll(EXPORT_RE)) {
    defs.push({
      name: m[1],
      file: relative(REPO, file),
      line: text.slice(0, m.index).split('\n').length,
      test: isTestFile(file),
    });
  }
}

/** 疑似死导出：非测试文件 + 全仓引用次数 ≤ 1 */
const dead = defs
  .filter((d) => !d.test)
  .filter((d) => (counts.get(d.name) ?? 0) <= 1)
  .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

/** 基线模式：只报「不在基线里的」——用于「存量出报告、新增即阻断」 */
let reported = dead;
let exempted = 0;
if (baselinePath !== null) {
  const baseline = existsSync(baselinePath)
    ? JSON.parse(readFileSync(baselinePath, 'utf8'))
    : [];
  const known = new Set(baseline.map((item) => `${item.file}:${item.name}`));
  reported = dead.filter((d) => !known.has(`${d.file}:${d.name}`));
  exempted = dead.length - reported.length;
}

if (asJson) {
  console.log(JSON.stringify({ total: dead.length, reported: reported.length, exempted, dead: reported }, null, 2));
} else {
  console.log(`死代码扫描：${files.length} 个源文件，${defs.length} 个运行时导出定义`);
  console.log(`疑似死导出（无引用且非测试文件）：${dead.length} 处（基线豁免 ${exempted} 处，新增 ${reported.length} 处）`);
  if (reported.length > 0) {
    console.log('--- 报告 ---');
    for (const d of reported) console.log(`  ${d.file}:${d.line}  ${d.name}`);
  }
}

/** 供基线更新使用 */
if (process.env.DEAD_CODE_WRITE_BASELINE === '1') {
  const target = process.env.DEAD_CODE_BASELINE_PATH ?? join(REPO, 'tools/scripts/dead-code-baseline.json');
  writeFileSync(target, JSON.stringify(dead.map((d) => ({ file: d.file, name: d.name })), null, 2));
  console.log(`基线已写入：${target}`);
}

process.exit(reported.length > 0 ? 1 : 0);
