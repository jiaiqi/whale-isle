/**
 * 本地材料解析器门禁（PACK 02 的「不用 Envoy」路径）。
 * 覆盖：段落切块、授权目录边界、.md/.txt 证据块、PDF 页号（注入 pdftotext）、
 * 扫描版空文本如实 empty、缺失 pdftotext 如实失败、组合源按 Envoy 可用性切换。
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KnowledgeSourceStatusSchema, type KnowledgeSourceStatus } from '@workbench/shared-protocol';
import { createFallbackKnowledgeSource, createLocalMaterialSource, splitParagraphs, type MaterialSource } from './local-material-source';

let root: string;
let materials: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'eco-local-'));
  materials = join(root, 'materials');
  mkdirSync(materials, { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const status = (sourceId: string, state: KnowledgeSourceStatus['state']): KnowledgeSourceStatus =>
  KnowledgeSourceStatusSchema.parse({ sourceId, state, readOnly: true, checkedAt: new Date().toISOString() });

describe('splitParagraphs', () => {
  it('按空行切段、去首尾空白、丢弃空段', () => {
    expect(splitParagraphs('第一段\n\n\n 第二段 \n\n')).toEqual(['第一段', '第二段']);
  });
});

describe('本地材料解析器', () => {
  it('probe：目录缺失 unavailable；存在则 available（pdf 依赖缺失时标 text-only）', async () => {
    const missing = createLocalMaterialSource({ materialsRoot: join(root, 'nope'), pdftotextPath: null });
    expect((await missing.probe()).state).toBe('unavailable');

    const source = createLocalMaterialSource({ materialsRoot: materials, pdftotextPath: null });
    const st = await source.probe();
    expect(st.state).toBe('available');
    expect(st.sourceId).toBe('local-material');
    expect(st.reason).toContain('PDF 不可用');
  });

  it('authorizedFile：相对路径/越界/超限拒绝，目录内正常', () => {
    const source = createLocalMaterialSource({ materialsRoot: materials, pdftotextPath: null });
    const inside = join(materials, 'a.md');
    writeFileSync(inside, 'x');
    expect(source.authorizedFile(inside).bytes.length).toBe(1);
    expect(() => source.authorizedFile('relative.md')).toThrow('绝对文件路径');
    const outside = join(root, 'outside.md');
    writeFileSync(outside, 'x');
    expect(() => source.authorizedFile(outside)).toThrow('不在 owner 授权目录内');
    const big = join(materials, 'big.md');
    writeFileSync(big, Buffer.alloc(2_000_001, 0x61));
    expect(() => source.authorizedFile(big)).toThrow('2 MB');
  });

  it('read .md：真实段落 → source_text 块 + 文本定位（locate 可命中原文）', async () => {
    const source = createLocalMaterialSource({ materialsRoot: materials, pdftotextPath: null });
    const file = join(materials, 'guide.md');
    const text = '# 春季\n\n春天先浇水。\n\n再收获。';
    writeFileSync(file, text);
    const { payload, version } = await source.read(file);
    expect(payload.result).toBe('ready');
    expect(version).toBe('native-text');
    expect(payload.blocks).toHaveLength(3);
    expect(payload.blocks.every((b) => b.origin === 'source_text' && b.content.text)).toBe(true);
    // 每个块都是原文的精确子串（知识宿主的 locateSourceText 才有得定位）
    for (const block of payload.blocks) expect(text.includes(String(block.content.text))).toBe(true);
    expect(payload.material_id).toMatch(/^[0-9a-f]{16}$/);
  });

  it('read .pdf：pdftotext 分页 → 块带真实页号；扫描版空文本 → empty', async () => {
    // ★ pdftotextPath 必须显式注入：本用例测的是「分页解析逻辑」，不是「本机有没有装 poppler」。
    //   旧版只注入 exec，pdftotext 仍去 PATH 找 → 没装 poppler 的机器上必红（2026-11-29 Gate 3 实测）。
    const source = createLocalMaterialSource({
      materialsRoot: materials,
      pdftotextPath: '/usr/local/bin/pdftotext',
      exec: async (_file, args) => {
        expect(args[0]).toBe('-layout');
        return { stdout: '第一页第一段\n\n第一页第二段\f第二页内容' };
      },
    });
    const file = join(materials, 'book.pdf');
    writeFileSync(file, '%PDF-fake');
    const { payload, version } = await source.read(file);
    expect(version).toBe('poppler');
    expect(payload.result).toBe('ready');
    expect(payload.blocks.map((b) => b.locator?.page_number)).toEqual([1, 1, 2]);
    expect(payload.blocks[0]?.locator?.type).toBe('pdf_page');

    const emptySource = createLocalMaterialSource({ materialsRoot: materials, pdftotextPath: '/usr/local/bin/pdftotext', exec: async () => ({ stdout: '\f' }) });
    const empty = await emptySource.read(file);
    expect(empty.payload.result).toBe('empty');
    expect(empty.payload.errors[0]?.code).toBe('NO_TEXT');
  });

  it('read：不支持格式 / 缺 pdftotext / 非白名单工具 → 如实抛错', async () => {
    const source = createLocalMaterialSource({ materialsRoot: materials, pdftotextPath: null });
    const docx = join(materials, 'a.docx');
    writeFileSync(docx, 'x');
    await expect(source.read(docx)).rejects.toThrow('不支持的材料格式');
    const pdf = join(materials, 'a.pdf');
    writeFileSync(pdf, '%PDF-fake');
    await expect(source.read(pdf)).rejects.toThrow('pdftotext');
    const md = join(materials, 'b.md');
    writeFileSync(md, 'x');
    await expect(source.read(md, 'other_tool')).rejects.toThrow('白名单');
  });

  it('组合源：Envoy 可用走 Envoy；不可用回退本地并在状态里如实说明', async () => {
    const calls: string[] = [];
    const envoy: MaterialSource = {
      probe: async () => status('envoy', 'unavailable'),
      snapshot: () => status('envoy', 'unavailable'),
      authorizedFile: (p) => ({ path: p, bytes: Buffer.from('envoy'), revision: 'r' }),
      read: async () => { calls.push('envoy'); throw new Error('不应调用'); },
      close: () => undefined,
    };
    const local = createLocalMaterialSource({ materialsRoot: materials, pdftotextPath: null });
    const fallback = createFallbackKnowledgeSource(envoy, local);
    const st = await fallback.probe();
    expect(st.state).toBe('available');
    expect(st.reason).toContain('Envoy 不可用');
    const file = join(materials, 'c.md');
    writeFileSync(file, '本地内容');
    const { payload } = await fallback.read(file);
    expect(payload.result).toBe('ready');
    expect(calls).toEqual([]);

    const envoyUp: MaterialSource = {
      probe: async () => status('envoy', 'available'),
      snapshot: () => status('envoy', 'available'),
      authorizedFile: (p) => ({ path: p, bytes: Buffer.from('envoy'), revision: 'r' }),
      read: async () => { calls.push('envoy'); return { payload: { material_id: 'm', source_revision: 'r', result: 'ready', blocks: [], coverage: { modalities: {}, unresolved: [] }, errors: [] }, version: 'envoy', file: { path: file, bytes: Buffer.from(''), revision: 'r' } }; },
      close: () => undefined,
    };
    const fallbackUp = createFallbackKnowledgeSource(envoyUp, local);
    await fallbackUp.probe();
    await fallbackUp.read(file);
    expect(calls).toEqual(['envoy']);
  });
});
