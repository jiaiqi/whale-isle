/**
 * 本地材料解析器（PACK 02 的「不用 Envoy」路径）：把 owner 授权目录里的
 * `.md` / `.txt` / `.pdf` 解析成「文本块 + 原文定位」，形状与 EnvoyReadResponse 一致，
 * 让 KnowledgeHost 在没有外部 Envoy 时也能导入材料并生成证据链。
 *
 * 诚实口径：
 * - 只认真实可提取的文本：扫描版 PDF 提不出字 → `result:'empty'`，不生成假证据；
 * - PDF 走本机 `pdftotext`（poppler），页号来自真实分页符；文本走真实��落；
 * - 不支持扩展名 → 抛错并给出支持列表，不猜格式。
 *
 * 我们只参考 Envoy 的**接口形状与证据定位思想**，实现完全自写；`pdftotext` 是系统可选依赖（缺失时 PDF 如实失败）。
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, isAbsolute, join, relative } from 'node:path';
import { promisify } from 'node:util';
import {
  KnowledgeSourceStatusSchema,
  type EnvoyReadResponse,
  type KnowledgeSourceStatus,
} from '@workbench/shared-protocol';

const execFileAsync = promisify(execFile);
const MAX_MATERIAL_BYTES = 2_000_000;
const SUPPORTED = new Set(['.md', '.txt', '.pdf']);

export interface MaterialSourceFile {
  path: string;
  bytes: Buffer;
  revision: string;
}

export interface MaterialSource {
  probe(): Promise<KnowledgeSourceStatus>;
  snapshot(): KnowledgeSourceStatus;
  authorizedFile(filePath: string): MaterialSourceFile;
  read(filePath: string, tool?: string): Promise<{ payload: EnvoyReadResponse; version: string; file: MaterialSourceFile }>;
  close(): void;
}

export interface LocalMaterialSourceOptions {
  materialsRoot: string;
  /** 测试注入；默认 promisify(execFile) */
  exec?: (file: string, args: string[]) => Promise<{ stdout: string }>;
  /** 传 null 强制模拟「未安装 pdftotext」（测试用） */
  pdftotextPath?: string | null;
}

function findExecutable(name: string): string | null {
  for (const directory of (process.env.PATH ?? '').split(':')) {
    if (directory === '') continue;
    const file = join(directory, name);
    try { accessSync(file, constants.X_OK); if (statSync(file).isFile()) return file; } catch { /* 下一目录 */ }
  }
  return null;
}

/** 段落切块：保留原文切片（locateSourceText 需要精确子串），空段丢弃 */
export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((part) => part.replace(/^\s+|\s+$/g, ''))
    .filter((part) => part !== '');
}

export function createLocalMaterialSource(options: LocalMaterialSourceOptions): MaterialSource & { close(): void } {
  const exec = options.exec ?? (async (file: string, args: string[]) => {
    const { stdout } = await execFileAsync(file, args, { maxBuffer: 16 * 1024 * 1024 });
    return { stdout: String(stdout) };
  });
  const pdftotext = options.pdftotextPath === null ? null : (options.pdftotextPath ?? findExecutable('pdftotext'));
  let current = KnowledgeSourceStatusSchema.parse({
    sourceId: 'local-material', state: 'unavailable', reason: '本地材料解析器尚未探测',
    materialsRoot: options.materialsRoot, readOnly: true, checkedAt: new Date().toISOString(),
  });

  const status = (state: KnowledgeSourceStatus['state'], reason: string | undefined, version?: string): KnowledgeSourceStatus => {
    current = KnowledgeSourceStatusSchema.parse({
      sourceId: 'local-material', state, reason, version,
      materialsRoot: options.materialsRoot, readOnly: true, checkedAt: new Date().toISOString(),
    });
    return current;
  };

  const authorizedFile = (filePath: string): MaterialSourceFile => {
    if (!isAbsolute(filePath)) throw new Error('只接受 owner 授权目录内的绝对文件路径');
    const root = realpathSync(options.materialsRoot);
    const path = realpathSync(filePath);
    const rel = relative(root, path);
    if (rel === '' || rel === '..' || rel.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) || isAbsolute(rel)) {
      throw new Error('材料路径不在 owner 授权目录内');
    }
    const stat = statSync(path);
    if (!stat.isFile() || stat.size > MAX_MATERIAL_BYTES) throw new Error('材料必须为不超过 2 MB 的普通文件');
    return { path, bytes: readFileSync(path), revision: `mtime:${stat.mtimeMs}:size:${stat.size}` };
  };

  const probe = async (): Promise<KnowledgeSourceStatus> => {
    if (!existsSync(options.materialsRoot)) {
      return status('unavailable', `owner 授权材料目录不存在：${options.materialsRoot}`);
    }
    return status('available', pdftotext === null ? '已启用（.md/.txt；未找到 pdftotext，PDF 不可用）' : '已启用（.md/.txt/.pdf 本地解析）', pdftotext === null ? 'text-only' : 'poppler');
  };

  const read = async (filePath: string, tool = 'local_read') => {
    if (tool !== 'local_read') throw new Error(`只读白名单拒绝工具：${tool}`);
    const file = authorizedFile(filePath);
    const ext = extname(file.path).toLowerCase();
    if (!SUPPORTED.has(ext)) throw new Error(`不支持的材料格式：${ext || '无扩展名'}（支持 .md/.txt/.pdf）`);
    const revision = file.revision;
    const materialId = createHash('sha256').update(file.bytes).digest('hex').slice(0, 16);

    const blocks: EnvoyReadResponse['blocks'] = [];
    if (ext === '.pdf') {
      if (pdftotext === null) throw new Error('PDF 解析需要本机 pdftotext（poppler），未找到');
      const { stdout } = await exec(pdftotext, ['-layout', '-enc', 'UTF-8', file.path, '-']);
      const pages = String(stdout).split('\f');
      pages.forEach((pageText, pageIndex) => {
        splitParagraphs(pageText).forEach((paragraph, index) => {
          blocks.push({
            id: `p${pageIndex + 1}-${index + 1}`,
            origin: 'source_text',
            content: { type: 'text', text: paragraph },
            locator: { type: 'pdf_page', page_number: pageIndex + 1, locator_valid: true },
          });
        });
      });
      if (blocks.length === 0) {
        return {
          payload: { material_id: materialId, source_revision: revision, result: 'empty' as const, blocks: [], coverage: { modalities: { text: { extraction: 'complete' as const } }, unresolved: [] }, errors: [{ code: 'NO_TEXT', message: 'PDF 未提取到文本（可能是扫描版），未生成证据' }] },
          version: 'poppler',
          file,
        };
      }
      return {
        payload: { material_id: materialId, source_revision: revision, result: 'ready' as const, blocks, coverage: { modalities: { text: { extraction: 'complete' as const } }, unresolved: [] }, errors: [] },
        version: 'poppler',
        file,
      };
    }

    const text = file.bytes.toString('utf8');
    splitParagraphs(text).forEach((paragraph, index) => {
      blocks.push({
        id: `p-${index + 1}`,
        origin: 'source_text',
        content: { type: 'text', text: paragraph },
        locator: { type: 'text_paragraph', locator_valid: true },
      });
    });
    return {
      payload: { material_id: materialId, source_revision: revision, result: blocks.length === 0 ? ('empty' as const) : ('ready' as const), blocks, coverage: { modalities: { text: { extraction: 'complete' as const } }, unresolved: [] }, errors: blocks.length === 0 ? [{ code: 'NO_TEXT', message: '文件没有可提取的文本' }] : [] },
      version: 'native-text',
      file,
    };
  };

  return {
    probe,
    snapshot: () => current,
    authorizedFile,
    read,
    close: () => { /* 无子进程常驻 */ },
  };
}

/**
 * 组合源：Envoy 可用就用 Envoy（保留其更多格式能力），否则回退本地解析器。
 * 状态如实说明当前生效的是哪一个，不把本地解析冒充 Envoy。
 */
export function createFallbackKnowledgeSource(envoy: MaterialSource, local: MaterialSource): MaterialSource {
  let active: 'envoy' | 'local' = 'local';
  return {
    async probe() {
      const envoyStatus = await envoy.probe();
      if (envoyStatus.state === 'available') { active = 'envoy'; return envoyStatus; }
      active = 'local';
      const localStatus = await local.probe();
      return KnowledgeSourceStatusSchema.parse({
        ...localStatus,
        reason: `Envoy 不可用（${envoyStatus.reason ?? envoyStatus.state}）；已使用本地解析器（.md/.txt/.pdf）`,
      });
    },
    snapshot: () => (active === 'envoy' ? envoy.snapshot() : local.snapshot()),
    authorizedFile: (filePath) => local.authorizedFile(filePath),
    read: (filePath, tool) => (active === 'envoy' ? envoy.read(filePath, tool) : local.read(filePath, tool)),
    close: () => { envoy.close(); local.close(); },
  };
}
