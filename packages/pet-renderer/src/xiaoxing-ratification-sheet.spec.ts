/**
 * V2-P2-11O 门禁：小星 114 项动作清单 V2.0 的 Owner 逐项确认审阅稿。
 *
 * 目的：审阅稿是「Owner 拍板」的唯一入口，也是清单冻结前的最后一道人工闸门。
 * 若审阅稿与 SSOT 漂移（漏项、错名、类型判错），Owner 在页面上做的决定就会作用在错的条目上；
 * 若审阅稿把「未确认」写成「已确认」，则构成对验收口径的欺骗。
 * 故把下列不变量写进单测：
 *   ① 覆盖 SSOT 中**全部**带 ownerConfirm 的条目，序号集合严格相等（不多不少）；
 *   ② 替换类型（命名 / 角色专属替换 / 约束）由 ownerConfirm 原文派生，计数锁定；
 *   ③ 每一项在交互页与 Markdown 里都能被找到（原名、拟显示名、判定说明逐字一致）；
 *   ④ 交互页是**活页**（有决定控件、有暂存、有导出），不是一张死截图；
 *   ⑤ 诚实性：两个产物都必须自述「尚未经 Owner 确认」，且不得出现已冻结 / 已确认的误标。
 *
 * ★ 本单测**不**验证 Owner 的决定内容 —— 决定只能由 Owner 在浏览器里做，
 *   产物也不写回 SSOT（写回是确认之后的人工动作）。
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = join(__dirname, '..', '..', '..');
const ASSET_DIR = join(__dirname, '..', 'assets');
const LIST_PATH = join(ASSET_DIR, 'gemini-astral', 'action-list-v2.json');
const HTML_PATH = join(ASSET_DIR, 'gemini-astral', 'ratification-sheet.html');
const MD_PATH = join(REPO_ROOT, 'docs', 'v2', 'evidence', 'V2-P2-11-owner-ratification-sheet.md');
const QUOTE_MARK = String.fromCharCode(39);

interface ListItem {
  index: number;
  actionId: string;
  displayName: string;
  ownerConfirm: string | null;
}

interface ListDoc {
  schemaVersion: string;
  status: string;
  items: ListItem[];
}

function loadList(): ListDoc {
  return JSON.parse(readFileSync(LIST_PATH, 'utf8')) as ListDoc;
}

function pendingItems(list: ListDoc): ListItem[] {
  return list.items.filter((item) => item.ownerConfirm !== null && item.ownerConfirm.trim().length > 0);
}

/** 与生成器同源的派生规则：类型来自 ownerConfirm 原文的既有标记，不引入第二张对照表。 */
function deriveKind(ownerConfirm: string): string {
  if (ownerConfirm.indexOf('**命名**：') >= 0) return '命名';
  if (ownerConfirm.indexOf('**角色专属替换**：') >= 0) return '角色专属替换';
  return '约束';
}

function countOccurrences(haystack: string, needle: string): number {
  if (needle.length === 0) return 0;
  let count = 0;
  let cursor = 0;
  for (;;) {
    const hit = haystack.indexOf(needle, cursor);
    if (hit < 0) return count;
    count += 1;
    cursor = hit + needle.length;
  }
}

function isPositiveInteger(text: string): boolean {
  const value = Number(text);
  return Number.isInteger(value) && value > 0 && String(value) === text;
}

function mdTableDataRows(markdown: string): string[] {
  return markdown
    .split('\n')
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('| ')) return false;
      const first = trimmed.split('|')[1]?.trim() ?? '';
      return isPositiveInteger(first);
    });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

describe('V2-P2-11O 小星 114 项动作清单 · Owner 逐项确认审阅稿', () => {
  it('两个产物都存在且非空', () => {
    expect(existsSync(HTML_PATH)).toBe(true);
    expect(existsSync(MD_PATH)).toBe(true);
    expect(readFileSync(HTML_PATH, 'utf8').length).toBeGreaterThan(2000);
    expect(readFileSync(MD_PATH, 'utf8').length).toBeGreaterThan(2000);
  });

  it('覆盖 SSOT 中全部待确认条目，序号集合严格相等（不多不少）', () => {
    const list = loadList();
    const pending = pendingItems(list);
    expect(pending).toHaveLength(19);

    const html = readFileSync(HTML_PATH, 'utf8');
    const markdown = readFileSync(MD_PATH, 'utf8');
    const htmlKeys = new Set<string>();
    for (const match of html.split('data-key=').slice(1)) {
      htmlKeys.add((match.split(QUOTE_MARK)[1] ?? '').trim());
    }
    const expected = pending.map((item) => String(item.index)).sort();
    expect(Array.from(htmlKeys).sort()).toEqual(expected);
  });

  it('替换类型派生计数锁定：命名 9 / 角色专属替换 4 / 约束 6', () => {
    const list = loadList();
    const counts = { 命名: 0, 角色专属替换: 0, 约束: 0 } as Record<string, number>;
    for (const item of pendingItems(list)) {
      const kind = deriveKind(item.ownerConfirm ?? '');
      counts[kind] = (counts[kind] ?? 0) + 1;
    }
    expect(counts['命名']).toBe(9);
    expect(counts['角色专属替换']).toBe(4);
    expect(counts['约束']).toBe(6);

    const html = readFileSync(HTML_PATH, 'utf8');
    expect(countOccurrences(html, "data-kind='命名'")).toBe(9);
    expect(countOccurrences(html, "data-kind='角色专属替换'")).toBe(4);
    expect(countOccurrences(html, "data-kind='约束'")).toBe(6);
  });

  it('每一项在交互页与 Markdown 里都能逐字找到（原名 / 拟显示名 / 判定说明）', () => {
    const list = loadList();
    const html = readFileSync(HTML_PATH, 'utf8');
    const markdown = readFileSync(MD_PATH, 'utf8');
    for (const item of pendingItems(list)) {
      expect(html).toContain(escapeHtml(item.actionId));
      expect(html).toContain(escapeHtml(item.displayName));
      expect(html).toContain(escapeHtml(item.ownerConfirm ?? ''));
      expect(markdown).toContain(item.actionId);
      expect(markdown).toContain(item.displayName);
      expect(markdown).toContain(item.ownerConfirm ?? '');
    }
  });

  it('交互页是活页：19 张卡 × 3 个决定控件 + 备注框，且有暂存与导出能力', () => {
    const html = readFileSync(HTML_PATH, 'utf8');
    expect(countOccurrences(html, "class='item'")).toBe(19);
    expect(countOccurrences(html, "value='approve'")).toBe(19);
    expect(countOccurrences(html, "value='rename'")).toBe(19);
    expect(countOccurrences(html, "value='reject'")).toBe(19);
    expect(countOccurrences(html, '<textarea')).toBe(19);
    expect(html).toContain("id='btn-all'");
    expect(html).toContain("id='btn-export'");
    expect(html).toContain("id='btn-copy'");
    expect(html).toContain("id='btn-reset'");
    expect(html).toContain("id='progress'");
    expect(html).toContain('localStorage');
  });

  it('Markdown 清单：表格 19 行 + 19 个逐项小节，序号顺序与 SSOT 一致', () => {
    const list = loadList();
    const markdown = readFileSync(MD_PATH, 'utf8');
    const rows = mdTableDataRows(markdown);
    expect(rows).toHaveLength(19);
    expect(countOccurrences(markdown, '### ')).toBe(19);

    const expected = pendingItems(list).map((item) => String(item.index));
    const actual = rows.map((row) => {
      const cells = row.split('|');
      return (cells[2] ?? '').trim();
    });
    expect(actual).toEqual(expected);
  });

  it('诚实性：两个产物都自述尚未经 Owner 确认，且无已冻结 / 已确认的误标', () => {
    const list = loadList();
    const html = readFileSync(HTML_PATH, 'utf8');
    const markdown = readFileSync(MD_PATH, 'utf8');
    for (const text of [html, markdown]) {
      expect(text).toContain(list.status);
      expect(text).toContain('尚未');
      expect(text).not.toContain('已冻结');
      expect(text).not.toContain('已通过确认');
      expect(text).not.toContain('Owner 已确认');
    }
  });
});
