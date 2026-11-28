#!/usr/bin/env node
/**
 * V2-P2-11O：小星（双子星灵 Astral Gemini）114 项动作清单 V2.0 —— Owner 逐项确认审阅稿生成器。
 *
 * 目的：清单 SSOT 里有 19 项带 ownerConfirm（改名 / 角色专属替换 / 额外约束），
 *   清单 status 仍是 DRAFT_AWAITING_OWNER_RATIFICATION —— 只有 Owner 能拍板。
 *   本生成器把「待拍板的 19 项」压成一份可交互审阅稿，降低逐项确认成本：
 *     ① packages/pet-renderer/assets/gemini-astral/ratification-sheet.html（自包含交互页）
 *     ② docs/v2/evidence/V2-P2-11-owner-ratification-sheet.md（人可读 Markdown 清单）
 *
 * 诚实边界：
 *   1. 本脚本不替 Owner 做决定：产物默认全是「未决」，页面上的决定只由 Owner 在浏览器里做。
 *   2. 产物不写回 SSOT JSON —— 写回是 Owner 确认之后的人工动作；且清单 JSON 本身是
 *      gen-xiaoxing-action-list.mjs 的生成物，写回后必须重跑那个生成器。
 *   3. 替换类型（命名 / 角色专属替换 / 约束）由 ownerConfirm 原文的既有标记派生，
 *      不新增第二张对照表 —— SSOT 的 ownerConfirm 原文始终是唯一事实源。
 *   4. 本清单只决定动作语义与小星呈现，不解除任何权利限制（dsh-pet 素材 NC、
 *      权利人授权未取得、商用/直播/再分发三开关仍为 false、Gemini 商标审查未做）。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");

const LIST_PATH = join(repoRoot, "packages/pet-renderer/assets/gemini-astral/action-list-v2.json");
const OUT_HTML = join(repoRoot, "packages/pet-renderer/assets/gemini-astral/ratification-sheet.html");
const OUT_MD = join(repoRoot, "docs/v2/evidence/V2-P2-11-owner-ratification-sheet.md");

const NL = String.fromCharCode(10);
const QUOTE = String.fromCharCode(39);

function escapeHtml(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(new RegExp(QUOTE, "g"), "&#39;");
}

/**
 * 由 ownerConfirm 原文派生替换类型。
 * 依据：清单里已有的字面标记「**命名**：」与「**角色专属替换**：」；
 *      其余（禁镜像 / 徽记不得变形 / 背面不得出现正脸元素 / 手势必须重写 等）归为「约束」。
 * 不引入第二张映射表 —— 类型是展示维度，ownerConfirm 原文才是事实源。
 */
function deriveKind(ownerConfirm) {
  const text = String(ownerConfirm || "");
  if (text.indexOf("**命名**：") >= 0) return "命名";
  if (text.indexOf("**角色专属替换**：") >= 0) return "角色专属替换";
  return "约束";
}

function kindClass(kind) {
  if (kind === "命名") return "k-1";
  if (kind === "角色专属替换") return "k-2";
  return "k-3";
}

function countKinds(pending) {
  const counts = { "命名": 0, "角色专属替换": 0, "约束": 0 };
  for (const item of pending) counts[deriveKind(item.ownerConfirm)] += 1;
  return counts;
}

const CSS = [
":root {",
"  --deep: #414C99; --violet: #8371CE; --nebula: #D5B5ED;",
"  --white: #F6F1FF; --gold: #EAC36A; --cyan: #A4DCEB;",
"  --ink: #2A2450; --muted: #6B6690; --line: #E4DDF5;",
"}",
"* { box-sizing: border-box; }",
"body {",
"  margin: 0; padding: 32px 28px 72px;",
"  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;",
"  background: linear-gradient(180deg, #FAF8FF 0%, #F1EDFB 100%);",
"  color: var(--ink);",
"}",
".wrap { max-width: 1080px; margin: 0 auto; }",
"h1 { font-size: 23px; margin: 0 0 8px; letter-spacing: .3px; }",
"h1 span { color: var(--violet); }",
"h2 { font-size: 16px; margin: 26px 0 8px; color: var(--deep); }",
".sub { color: var(--muted); font-size: 12.5px; line-height: 1.8; }",
"code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background: #F3EFFC; border: 1px solid var(--line); border-radius: 5px; padding: 1px 5px; font-size: 11.5px; }",
".banner { background: #FFF7EC; border: 1px solid #F0D9B4; border-left: 4px solid #C4761A; border-radius: 10px; padding: 14px 18px; font-size: 13px; line-height: 1.9; margin: 18px 0; }",
".banner b { color: #A85F13; }",
".stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 12px; margin: 16px 0; }",
".stat { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; }",
".stat .num { font-size: 22px; font-weight: 800; color: var(--deep); }",
".stat .lbl { font-size: 11px; color: var(--muted); }",
".toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 12px 0 22px; }",
"button { font: inherit; font-size: 12.5px; padding: 7px 14px; border-radius: 999px; border: 1px solid var(--deep); background: var(--deep); color: #fff; cursor: pointer; }",
"button:hover { filter: brightness(1.08); }",
"button.ghost { background: #fff; color: var(--deep); }",
".toolbar .hint { font-size: 11.5px; color: var(--muted); }",
"#flash { font-size: 12px; color: #2E8B57; opacity: 0; transition: opacity .3s; }",
".item { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; margin-bottom: 16px; box-shadow: 0 2px 10px rgba(65,76,153,.05); }",
".head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 12px; }",
".ord { font-weight: 800; color: #fff; background: var(--deep); border-radius: 8px; padding: 2px 9px; font-size: 12px; }",
".idx { font-size: 11.5px; color: var(--muted); }",
".kind { font-size: 11px; font-weight: 700; border-radius: 999px; padding: 2px 10px; color: #fff; background: var(--muted); }",
".kind.k-1 { background: var(--violet); }",
".kind.k-2 { background: var(--deep); }",
".kind.k-3 { background: #C4761A; }",
".batch { font-size: 11px; color: var(--muted); border: 1px solid var(--line); border-radius: 999px; padding: 2px 10px; }",
".names { display: flex; align-items: stretch; gap: 12px; flex-wrap: wrap; }",
".nm { flex: 1 1 240px; background: #FAF8FF; border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; }",
".nm .k { display: block; font-size: 10.5px; color: var(--muted); margin-bottom: 4px; }",
".nm b { font-size: 14px; word-break: break-all; }",
".nm.new { background: #F3EFFC; border-color: #D9CDF4; }",
".arrow { align-self: center; font-size: 18px; color: var(--violet); font-weight: 800; }",
".why { margin: 12px 0; background: #FFF7EC; border-left: 3px solid #EAC36A; border-radius: 8px; padding: 10px 12px; }",
".why .k, .acc .k, .decision .k { display: block; font-size: 10.5px; color: var(--muted); margin-bottom: 4px; }",
".why p { margin: 0; font-size: 13px; line-height: 1.75; }",
"table { width: 100%; border-collapse: collapse; font-size: 12px; }",
"td { padding: 4px 0; vertical-align: top; }",
"td:first-child { color: var(--muted); width: 30%; }",
".specs { margin: 10px 0; }",
".warn { color: #C4761A; font-weight: 700; }",
".acc ul { margin: 4px 0 0; padding-left: 18px; font-size: 12px; line-height: 1.7; }",
".dim { color: var(--muted); }",
".decision { margin-top: 12px; border-top: 1px dashed var(--line); padding-top: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }",
".decision .k { width: 100%; }",
".decision label { font-size: 12.5px; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }",
".decision textarea { flex: 1 1 260px; font: inherit; font-size: 12.5px; padding: 7px 9px; border: 1px solid var(--line); border-radius: 8px; resize: vertical; }",
".notes { margin-top: 28px; background: #fff; border: 1px solid var(--line); border-left: 4px solid var(--violet); border-radius: 10px; padding: 16px 20px; font-size: 13px; line-height: 1.9; }",
".notes ol, .notes ul { margin: 6px 0 0; padding-left: 20px; }",
".notes p { margin: 6px 0; }",
"@media print { .toolbar button { display: none; } }",
].join(NL);

const CLIENT_JS = [
"(function () {",
"  var STORE = 'xiaoxing-ratification-v2';",
"  var cards = Array.prototype.slice.call(document.querySelectorAll('.item'));",
"  var progress = document.getElementById('progress');",
"  var flashEl = document.getElementById('flash');",
"",
"  function readStore() {",
"    try {",
"      var raw = localStorage.getItem(STORE);",
"      var obj = raw ? JSON.parse(raw) : {};",
"      return obj && typeof obj === 'object' ? obj : {};",
"    } catch (e) { return {}; }",
"  }",
"  function writeStore(obj) {",
"    try { localStorage.setItem(STORE, JSON.stringify(obj)); } catch (e) {}",
"  }",
"  function labelOf(decision) {",
"    if (decision === 'approve') return '同意';",
"    if (decision === 'rename') return '需改名';",
"    if (decision === 'reject') return '驳回';",
"    return '（未决）';",
"  }",
"  function updateProgress() {",
"    var store = readStore();",
"    var done = 0;",
"    for (var i = 0; i < cards.length; i++) {",
"      var entry = store[cards[i].getAttribute('data-key')];",
"      if (entry && entry.decision) done++;",
"    }",
"    progress.textContent = done + ' / ' + cards.length + (done === cards.length ? ' · 可导出' : '');",
"  }",
"  function applyStore() {",
"    var store = readStore();",
"    for (var i = 0; i < cards.length; i++) {",
"      var card = cards[i];",
"      var entry = store[card.getAttribute('data-key')];",
"      var radios = card.querySelectorAll('input[type=radio]');",
"      for (var j = 0; j < radios.length; j++) {",
"        radios[j].checked = !!(entry && entry.decision && radios[j].value === entry.decision);",
"      }",
"      var note = card.querySelector('textarea');",
"      if (note) note.value = entry && entry.note ? entry.note : '';",
"    }",
"    updateProgress();",
"  }",
"  function record(card) {",
"    var store = readStore();",
"    var key = card.getAttribute('data-key');",
"    var picked = card.querySelector('input[type=radio]:checked');",
"    var noteEl = card.querySelector('textarea');",
"    var note = noteEl ? noteEl.value.trim() : '';",
"    if (!picked) { delete store[key]; }",
"    else { store[key] = { decision: picked.value, note: note }; }",
"    writeStore(store);",
"    updateProgress();",
"  }",
"  function buildExport() {",
"    var store = readStore();",
"    var out = [];",
"    out.push('## 小星 114 项动作清单 V2.0 · Owner 逐项确认结果');",
"    out.push('');",
"    out.push('- 事实源：packages/pet-renderer/assets/gemini-astral/action-list-v2.json');",
"    out.push('- 待确认条数：' + cards.length);",
"    out.push('');",
"    out.push('| # | 清单序号 | 原资产名 | 拟显示名 | 类型 | 决定 | 备注 / 新名 |');",
"    out.push('| --- | --- | --- | --- | --- | --- | --- |');",
"    for (var i = 0; i < cards.length; i++) {",
"      var card = cards[i];",
"      var entry = store[card.getAttribute('data-key')] || {};",
"      out.push('| ' + (i + 1) + ' | ' + card.getAttribute('data-index') + ' | ' + card.getAttribute('data-action') + ' | ' + card.getAttribute('data-name') + ' | ' + card.getAttribute('data-kind') + ' | ' + labelOf(entry.decision) + ' | ' + (entry.note || '') + ' |');",
"    }",
"    out.push('');",
"    out.push('确认人：Owner（请签名）　确认时间：＿＿＿＿');",
"    out.push('');",
"    return out.join(String.fromCharCode(10));",
"  }",
"  function flash(msg) {",
"    flashEl.textContent = msg;",
"    flashEl.style.opacity = '1';",
"    window.clearTimeout(window.__flashTimer);",
"    window.__flashTimer = window.setTimeout(function () { flashEl.style.opacity = '0'; }, 5000);",
"  }",
"  function download() {",
"    var blob = new Blob([buildExport()], { type: 'text/markdown;charset=utf-8' });",
"    var url = URL.createObjectURL(blob);",
"    var a = document.createElement('a');",
"    a.href = url;",
"    a.download = 'xiaoxing-ratification-result.md';",
"    document.body.appendChild(a);",
"    a.click();",
"    document.body.removeChild(a);",
"    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);",
"    flash('已下载确认结果，请把该文件贴回会话');",
"  }",
"  function copyText() {",
"    var ta = document.createElement('textarea');",
"    ta.value = buildExport();",
"    ta.style.position = 'fixed';",
"    ta.style.opacity = '0';",
"    document.body.appendChild(ta);",
"    ta.select();",
"    var ok = false;",
"    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }",
"    document.body.removeChild(ta);",
"    flash(ok ? '已复制确认结果，请粘贴回会话' : '复制失败，请改用「下载确认结果」按钮');",
"  }",
"  for (var i = 0; i < cards.length; i++) {",
"    (function (card) {",
"      var radios = card.querySelectorAll('input[type=radio]');",
"      for (var j = 0; j < radios.length; j++) {",
"        radios[j].addEventListener('change', function () { record(card); });",
"      }",
"      var note = card.querySelector('textarea');",
"      if (note) note.addEventListener('blur', function () { record(card); });",
"    })(cards[i]);",
"  }",
"  document.getElementById('btn-all').addEventListener('click', function () {",
"    var store = readStore();",
"    for (var i = 0; i < cards.length; i++) {",
"      var card = cards[i];",
"      var key = card.getAttribute('data-key');",
"      var existing = store[key];",
"      var noteEl = card.querySelector('textarea');",
"      var note = existing && existing.note ? existing.note : (noteEl ? noteEl.value.trim() : '');",
"      store[key] = { decision: 'approve', note: note };",
"    }",
"    writeStore(store);",
"    applyStore();",
"    flash('已全部标记为「同意」，请逐项复核后再导出');",
"  });",
"  document.getElementById('btn-export').addEventListener('click', download);",
"  document.getElementById('btn-copy').addEventListener('click', copyText);",
"  document.getElementById('btn-reset').addEventListener('click', function () {",
"    if (!window.confirm('清空本页所有决定？')) return;",
"    writeStore({});",
"    applyStore();",
"  });",
"  applyStore();",
"})();",
].join(NL);

function renderCard(item, kind, ordinal) {
  const props = item.props && item.props.length ? item.props.join('、') : '无';
  const acceptance = item.acceptance && item.acceptance.length
    ? item.acceptance.map((a) => '<li>' + escapeHtml(a) + '</li>').join('')
    : '<li class=\'dim\'>沿用全局验收基线，无额外单项验收点</li>';
  const mirror = item.mirrorAllowed ? 'true' : '<b class=\'warn\'>false（禁镜像）</b>';
  const actionState = item.actionState ? escapeHtml(item.actionState) : '—（氛围池）';
  return [
    '<article class=\'item\' data-key=\'' + item.index + '\' data-index=\'' + item.index
      + '\' data-action=\'' + escapeHtml(item.actionId) + '\' data-name=\'' + escapeHtml(item.displayName)
      + '\' data-kind=\'' + kind + '\'>',
    '<div class=\'head\'>',
    '<span class=\'ord\'>#' + ordinal + '</span>',
    '<span class=\'idx\'>清单序号 ' + item.index + '</span>',
    '<span class=\'kind ' + kindClass(kind) + '\'>' + kind + '</span>',
    '<span class=\'batch\'>' + escapeHtml(item.batch) + '</span>',
    '</div>',
    '<div class=\'names\'>',
    '<div class=\'nm old\'><span class=\'k\'>原资产名（dsh-pet 语义对照键）</span><b>' + escapeHtml(item.actionId) + '</b></div>',
    '<div class=\'arrow\'>→</div>',
    '<div class=\'nm new\'><span class=\'k\'>小星显示名（拟）</span><b>' + escapeHtml(item.displayName) + '</b></div>',
    '</div>',
    '<div class=\'why\'><span class=\'k\'>判定说明（SSOT ownerConfirm 原文）</span><p>' + escapeHtml(item.ownerConfirm) + '</p></div>',
    '<div class=\'specs\'><table>',
    '<tr><td>placement / kind</td><td>' + escapeHtml(item.placement) + ' · ' + escapeHtml(item.kind) + '</td></tr>',
    '<tr><td>actionState</td><td>' + actionState + '</td></tr>',
    '<tr><td>触发</td><td>' + escapeHtml(item.trigger.event) + ' · ' + escapeHtml(item.trigger.wiring) + '</td></tr>',
    '<tr><td>表情 / 视角 / 场景</td><td>' + escapeHtml(item.expression) + ' · ' + escapeHtml(item.view) + ' · ' + escapeHtml(item.scene) + '</td></tr>',
    '<tr><td>道具</td><td>' + escapeHtml(props) + '</td></tr>',
    '<tr><td>staging</td><td>' + escapeHtml(item.staging) + '</td></tr>',
    '<tr><td>时长 / fps / 权重</td><td>' + item.timeline.durationMs + ' ms · ' + item.timeline.fps + ' fps · weight ' + item.weight + '</td></tr>',
    '<tr><td>audioPolicy / 冷却 / 可打断</td><td>' + escapeHtml(item.audioPolicy) + ' · ' + item.cooldownMs + ' ms · ' + (item.interruptible ? '是' : '否') + '</td></tr>',
    '<tr><td>mirrorAllowed</td><td>' + mirror + '</td></tr>',
    '</table></div>',
    '<div class=\'acc\'><span class=\'k\'>单项验收点</span><ul>' + acceptance + '</ul></div>',
    '<div class=\'decision\'>',
    '<span class=\'k\'>Owner 决定</span>',
    '<label><input type=\'radio\' name=\'d' + item.index + '\' value=\'approve\' /> 同意</label>',
    '<label><input type=\'radio\' name=\'d' + item.index + '\' value=\'rename\' /> 需改名</label>',
    '<label><input type=\'radio\' name=\'d' + item.index + '\' value=\'reject\' /> 驳回</label>',
    '<textarea rows=\'2\' placeholder=\'需改名时写新名；驳回时写原因；同意可留空\'></textarea>',
    '</div>',
    '</article>',
  ].join(NL);
}

function buildHtml(list, pending) {
  const counts = countKinds(pending);
  const cards = pending.map((item, i) => renderCard(item, deriveKind(item.ownerConfirm), i + 1)).join(NL);
  return [
    '<!DOCTYPE html>',
    '<html lang=\'zh-CN\'>',
    '<head>',
    '<meta charset=\'utf-8\' />',
    '<meta name=\'viewport\' content=\'width=device-width, initial-scale=1\' />',
    '<title>小星 114 项动作清单 V2.0 · Owner 逐项确认审阅稿</title>',
    '<style>',
    CSS,
    '</style>',
    '</head>',
    '<body>',
    '<div class=\'wrap\'>',
    '<header>',
    '<h1>小星（双子星灵 Astral Gemini）· <span>114 项动作清单 V2.0 · Owner 逐项确认审阅稿</span></h1>',
    '<div class=\'sub\'>',
    '工单 V2-P2-11O · 事实源 <code>packages/pet-renderer/assets/gemini-astral/action-list-v2.json</code>（schemaVersion ' + list.schemaVersion + '）',
    '· 清单状态 <code>' + list.status + '</code>',
    '· 本页无外部依赖，双击即可打开；你的决定暂存在本机浏览器 localStorage。',
    '</div>',
    '</header>',
    '',
    '<section class=\'banner\'>',
    '<b>诚实边界：</b>本页是<b>审阅稿</b>，<b>不是</b>已确认结论。清单里带 <code>ownerConfirm</code> 的 <b>' + pending.length + '</b> 项',
    '尚未经 Owner 逐项拍板（命名 ' + counts['命名'] + ' · 角色专属替换 ' + counts['角色专属替换'] + ' · 约束 ' + counts['约束'] + '）。',
    '页面上的决定<b>不会</b>自动写回清单文件 —— 确认后需人工写回 <code>displayName</code> / <code>staging</code>、',
    '清空已确认项的 <code>ownerConfirm</code>、把清单 <code>status</code> 改为已确认，再重跑 ',
    '<code>pnpm gen:xiaoxing-action-list</code> 与 <code>pnpm export:xiaoxing</code>。',
    '</section>',
    '',
    '<section class=\'stats\'>',
    '<div class=\'stat\'><span class=\'num\'>' + pending.length + '</span><span class=\'lbl\'>待确认项</span></div>',
    '<div class=\'stat\'><span class=\'num\'>' + counts['命名'] + '</span><span class=\'lbl\'>命名替换</span></div>',
    '<div class=\'stat\'><span class=\'num\'>' + counts['角色专属替换'] + '</span><span class=\'lbl\'>角色专属替换</span></div>',
    '<div class=\'stat\'><span class=\'num\'>' + counts['约束'] + '</span><span class=\'lbl\'>额外约束</span></div>',
    '<div class=\'stat\'><span class=\'num\' id=\'progress\'>0 / ' + pending.length + '</span><span class=\'lbl\'>我的决定</span></div>',
    '</section>',
    '',
    '<section class=\'toolbar\'>',
    '<button type=\'button\' id=\'btn-all\'>全部标记为「同意」</button>',
    '<button type=\'button\' id=\'btn-export\'>下载确认结果（Markdown）</button>',
    '<button type=\'button\' id=\'btn-copy\' class=\'ghost\'>复制确认结果</button>',
    '<button type=\'button\' id=\'btn-reset\' class=\'ghost\'>清空我的决定</button>',
    '<span id=\'flash\'></span>',
    '<span class=\'hint\'>决定仅存在本机浏览器；换机器或清缓存会丢，请及时下载导出。</span>',
    '</section>',
    '',
    '<main id=\'list\'>',
    cards,
    '</main>',
    '',
    '<section class=\'notes\'>',
    '<h2>确认之后会发生什么</h2>',
    '<ol>',
    '<li>把已确认项的 <code>displayName</code> / <code>staging</code> 写回 SSOT，清空其 <code>ownerConfirm</code>；</li>',
    '<li>把清单 <code>status</code> 从 <code>' + list.status + '</code> 改为已确认，并更新 <code>statusNote</code>；</li>',
    '<li>重跑 <code>pnpm gen:xiaoxing-action-list</code>（清单 JSON 与评审稿）与 <code>pnpm export:xiaoxing</code>（提示词与参考图导出）；</li>',
    '<li>重跑 <code>pnpm verify:gate</code>，四道门禁全绿后才允许进入「批量生成」议题。</li>',
    '</ol>',
    '<h2>与权利边界的关系</h2>',
    '<p>本清单只决定<b>动作语义与小星呈现</b>，不解除任何权利限制：dsh-pet 素材仍为 CC BY-NC-SA 4.0（禁商用）、',
    '权利人授权仍未取得、商用 / 直播 / 再分发三开关仍为 false、「Gemini」名称的商标与授权审查仍未做。</p>',
    '</section>',
    '</div>',
    '<script>',
    CLIENT_JS,
    '</script>',
    '</body>',
    '</html>',
  ].join(NL) + NL;
}

function buildMarkdown(list, pending) {
  const counts = countKinds(pending);
  const lines = [];
  lines.push('# V2-P2-11O · 小星 114 项动作清单 V2.0 —— Owner 逐项确认审阅稿');
  lines.push('');
  lines.push('> 生成器：tools/scripts/gen-xiaoxing-ratification-sheet.mjs');
  lines.push('> 事实源：packages/pet-renderer/assets/gemini-astral/action-list-v2.json（schemaVersion ' + list.schemaVersion + '，status ' + list.status + '）');
  lines.push('> 交互版：packages/pet-renderer/assets/gemini-astral/ratification-sheet.html');
  lines.push('> 本文件为生成物且不含时间戳，重跑逐字节可复现。');
  lines.push('');
  lines.push('## 0. 诚实边界');
  lines.push('');
  lines.push('- 本稿**不代表已确认**：清单 status 仍是 ' + list.status + '，带 ownerConfirm 的 ' + pending.length + ' 项**尚未**经 Owner 逐项拍板。');
  lines.push('- 替换类型（命名 / 角色专属替换 / 约束）由 SSOT ownerConfirm 原文的既有标记**派生**，不新增第二张对照表。');
  lines.push('- 确认后需人工写回 displayName / staging、清空已确认项的 ownerConfirm、改 status，再重跑 pnpm gen:xiaoxing-action-list 与 pnpm export:xiaoxing。');
  lines.push('- 本清单只决定动作语义与小星呈现，**不解除任何权利限制**（dsh-pet 素材 CC BY-NC-SA 4.0 禁商用、权利人授权未取得、商用/直播/再分发三开关仍为 false、Gemini 商标审查未做）。');
  lines.push('');
  lines.push('## 1. 确认范围');
  lines.push('');
  lines.push('待确认共 **' + pending.length + '** 项：命名 ' + counts['命名'] + ' · 角色专属替换 ' + counts['角色专属替换'] + ' · 约束 ' + counts['约束'] + '。');
  lines.push('');
  lines.push('| # | 清单序号 | 原资产名 | 拟显示名 | 类型 | 判定说明 | Owner 决定 |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  pending.forEach((item, i) => {
    lines.push('| ' + (i + 1) + ' | ' + item.index + ' | ' + item.actionId + ' | ' + item.displayName + ' | '
      + deriveKind(item.ownerConfirm) + ' | ' + item.ownerConfirm.split('|').join('｜') + ' | （未决） |');
  });
  lines.push('');
  lines.push('## 2. 逐项明细');
  lines.push('');
  pending.forEach((item, i) => {
    lines.push('### ' + (i + 1) + '. 清单序号 ' + item.index + ' · ' + deriveKind(item.ownerConfirm) + ' · 批次 ' + item.batch);
    lines.push('');
    lines.push('- 原资产名（dsh-pet 语义对照键）：**' + item.actionId + '**');
    lines.push('- 小星显示名（拟）：**' + item.displayName + '**');
    lines.push('- 判定说明（SSOT ownerConfirm 原文）：' + item.ownerConfirm.split('|').join('｜'));
    lines.push('- placement / kind：' + item.placement + ' · ' + item.kind + ' · actionState ' + (item.actionState || '—（氛围池）'));
    lines.push('- 触发：' + item.trigger.event + ' · ' + item.trigger.wiring);
    lines.push('- 表情 / 视角 / 场景：' + item.expression + ' · ' + item.view + ' · ' + item.scene);
    lines.push('- 道具：' + (item.props && item.props.length ? item.props.join('、') : '无'));
    lines.push('- staging：' + item.staging);
    lines.push('- 时长 / fps / 权重：' + item.timeline.durationMs + ' ms · ' + item.timeline.fps + ' fps · weight ' + item.weight);
    lines.push('- audioPolicy / 冷却 / 可打断：' + item.audioPolicy + ' · ' + item.cooldownMs + ' ms · ' + (item.interruptible ? '是' : '否'));
    lines.push('- mirrorAllowed：' + (item.mirrorAllowed ? 'true' : '**false（禁镜像）**'));
    if (item.acceptance && item.acceptance.length) {
      lines.push('- 单项验收点：');
      item.acceptance.forEach((a) => lines.push('  - ' + a));
    } else {
      lines.push('- 单项验收点：沿用全局验收基线，无额外单项验收点');
    }
    lines.push('- Owner 决定：（未决）');
    lines.push('');
  });
  lines.push('## 3. 确认之后会发生什么');
  lines.push('');
  lines.push('1. 把已确认项的 displayName / staging 写回 SSOT，清空其 ownerConfirm；');
  lines.push('2. 把清单 status 从 ' + list.status + ' 改为已确认，并更新 statusNote；');
  lines.push('3. 重跑 pnpm gen:xiaoxing-action-list 与 pnpm export:xiaoxing；');
  lines.push('4. 重跑 pnpm verify:gate，四道门禁全绿后才允许进入「批量生成」议题。');
  lines.push('');
  return lines.join(NL) + NL;
}

const list = JSON.parse(readFileSync(LIST_PATH, "utf8"));
const pending = list.items.filter((item) => item.ownerConfirm && String(item.ownerConfirm).trim().length > 0);

if (pending.length === 0) {
  console.error("[11O] 清单里没有待 Owner 确认的条目 —— 可能已被全部确认，请检查 SSOT 状态。");
  process.exit(1);
}

writeFileSync(OUT_HTML, buildHtml(list, pending), "utf8");
writeFileSync(OUT_MD, buildMarkdown(list, pending), "utf8");

const counts = countKinds(pending);
console.log("[11O] 逐项确认审阅稿已生成");
console.log("  待确认条目：" + pending.length + "（命名 " + counts["命名"] + " · 角色专属替换 " + counts["角色专属替换"] + " · 约束 " + counts["约束"] + "）");
console.log("  " + OUT_HTML.slice(repoRoot.length + 1));
console.log("  " + OUT_MD.slice(repoRoot.length + 1));
