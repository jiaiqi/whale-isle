/**
 * ECO-13 门禁：Stardew Knowledge MCP 工具集。
 *
 * 三条要害：
 *   1. **每条答案必带来源**（`专题#小节`）——与 PlayReceipt 的真实回执原则一致，
 *      不编造来源；无命中时如实 ok:false 而不是返回空列表冒充「查过了没有」。
 *   2. **AND 检索**：全部关键词命中才算——单关键词误报率太高。
 *   3. 快捷工具（节日/收集包/赚钱）是 search 的预置专题糖，行为与显式 search 一致。
 *
 * 数据源用随包 `guide-forager/*.md`（真实 12 专题）做端到端断言，
 * 另用小假库做边界（空库/未知专题）。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { StardewKnowledgeAnswerSchema } from '@workbench/shared-protocol';
import { GuideLibrary } from './guide-library';
import { StardewKnowledgeServer, STARDEW_KNOWLEDGE_TOOLS } from './stardew-knowledge-server';

const REPO_GUIDES = join(import.meta.dirname, '../../../guide-forager');

/** 真实 12 专题库（与宿主加载路径同一来源） */
function realLibrary(): GuideLibrary {
  const guides: Record<string, string> = {};
  for (const file of readdirSync(REPO_GUIDES)) {
    if (!file.endsWith('.md')) continue;
    guides[file.replace(/\.md$/, '')] = readFileSync(join(REPO_GUIDES, file), 'utf8');
  }
  return new GuideLibrary(guides);
}

describe('工具面（tools/list）', () => {
  it('六个工具，名称与入参示例齐全', () => {
    expect(STARDEW_KNOWLEDGE_TOOLS).toHaveLength(6);
    for (const tool of STARDEW_KNOWLEDGE_TOOLS) {
      expect(tool.name.startsWith('knowledge_')).toBe(true);
      expect(tool.description.length).toBeGreaterThan(6);
      expect(() => JSON.parse(tool.input)).not.toThrow();
    }
  });
});

describe('list_topics / list_sections', () => {
  it('list_topics 返回真实 12 专题（按小节数降序）且带来源', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const answer = server.execute({ kind: 'list_topics' });
    expect(answer.ok).toBe(true);
    expect(answer.topics.length).toBe(12);
    expect(answer.topics[0]!.sections).toBeGreaterThanOrEqual(answer.topics[answer.topics.length - 1]!.sections);
    // 来源是「专题（N 节）」人读形态
    expect(answer.sources.some((s) => s.includes('钓鱼'))).toBe(true);
  });

  it('list_sections：已知专题返回小节目录；未知专题如实报错并列可用专题', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const ok = server.execute({ kind: 'list_sections', topic: '社区中心收集包' });
    expect(ok.ok).toBe(true);
    expect(ok.sections.length).toBeGreaterThan(3);
    expect(ok.sections.every((s) => s.sectionId.length > 0)).toBe(true);

    const miss = server.execute({ kind: 'list_sections', topic: '不存在的专题' });
    expect(miss.ok).toBe(false);
    expect(miss.error).toContain('未找到专题');
    expect(miss.topics.length).toBe(12); // 如实列可用专题帮用户纠正
  });
});

describe('search：AND 检索与来源', () => {
  it('真实专题两关键词 AND 命中：结果带 snippet 与 locator，过 Zod', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const answer = server.execute({ kind: 'search', keywords: 'spring foraging', topic: '社区中心收集包' });
    expect(answer.ok).toBe(true);
    expect(answer.hits.length).toBeGreaterThan(0);
    for (const hit of answer.hits) {
      expect(hit.locator).toBe(`${hit.topic}#${hit.sectionId}`);
      expect(hit.snippet.length).toBeGreaterThan(0);
    }
    expect(() => StardewKnowledgeAnswerSchema.parse(answer)).not.toThrow();
  });

  it('单专题限定：命中全在该专题内', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const answer = server.execute({ kind: 'search', keywords: 'fish', topic: '钓鱼' });
    expect(answer.ok).toBe(true);
    expect(answer.hits.every((h) => h.topic === '钓鱼')).toBe(true);
  });

  it('无命中 → ok:false 且错误含关键词（不返回空列表冒充「查过了没有」）', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const answer = server.execute({ kind: 'search', keywords: 'zzz-no-such-token' });
    expect(answer.ok).toBe(false);
    expect(answer.error).toContain('无命中');
    expect(answer.hits).toEqual([]);
  });

  it('关键词为空 → 拒绝（至少给一个词）', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const answer = server.execute({ kind: 'search', keywords: ' , ,' });
    expect(answer.ok).toBe(false);
    expect(answer.error).toContain('关键词为空');
  });

  it('未知专题检索 → 报错并列可用专题', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const answer = server.execute({ kind: 'search', keywords: 'fish', topic: '不存在' });
    expect(answer.ok).toBe(false);
    expect(answer.error).toContain('未找到专题');
  });
});

describe('快捷工具：与显式 search 行为一致', () => {
  it('knowledge_query_festivals 预置节日专题；未知快捷工具报错', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const festivals = server.executeShortcut('knowledge_query_festivals', 'Egg festival');
    expect(festivals.ok).toBe(true);
    expect(festivals.hits.every((h) => h.topic === '节日')).toBe(true);

    const unknown = server.executeShortcut('knowledge_query_nope', 'x');
    expect(unknown.ok).toBe(false);
    expect(unknown.error).toContain('未知快捷工具');
  });

  it('query_bundles 命中真实收集包内容（PACK 01 的 C8 前置数据面）', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const answer = server.executeShortcut('knowledge_query_bundles', 'bundle');
    expect(answer.ok).toBe(true);
    expect(answer.sources.length).toBeGreaterThan(0);
    expect(answer.sources.every((s) => s.startsWith('社区中心收集包#'))).toBe(true);
  });
});

describe('分支补齐', () => {
  it('快捷工具不带 topic（无 SHORTCUTS.topic 的形态）与 summary 兜底 snippet', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    // 行 76：shortcut.topic === undefined 的分支——用构造内不存在的工具名走不到，
    // 这里直接验证 query 面的等价形态：跨全库检索走 execute 非 shortcut 路径
    const answer = server.execute({ kind: 'search', keywords: 'junimos' });
    expect(answer.ok).toBe(true);

    // 行 105：summary 缺省（'' ?? ''）与命中行在首行的 snippet 边界
    const firstLine = server.execute({ kind: 'search', keywords: 'golden scrolls', topic: '社区中心收集包' });
    expect(firstLine.ok).toBe(true);
    if (firstLine.ok) expect(firstLine.hits[0]!.snippet.length).toBeGreaterThan(0);
  });

  it('matchTopic 三级匹配：前缀命中（resolveTopicName 同策略）', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    // 前缀（topics.startsWith(clean)）：「社区中心」→「社区中心收集包」
    const answer = server.execute({ kind: 'list_sections', topic: '社区中心' });
    expect(answer.ok).toBe(true);
    expect(answer.sections.length).toBeGreaterThan(0);
  });

  it('标题行首命中（hitLineIndex=0）时 snippet 不越界', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const answer = server.execute({ kind: 'search', keywords: 'bundles are donations', topic: '社区中心收集包' });
    expect(answer.ok).toBe(true);
    if (answer.ok) expect(answer.hits[0]!.snippet.toLowerCase()).toContain('bundles');
  });
});

describe('matchTopic 与 snippet 边界', () => {
  it('matchTopic 全等命中（exact 分支）', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const answer = server.execute({ kind: 'list_sections', topic: '钓鱼' });
    expect(answer.ok).toBe(true);
    expect(answer.sections.length).toBeGreaterThan(0);
  });

  it('两关键词分布在不同行 → fallback 行级 some 命中也有 snippet', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    // 'bundles are donations' 同行命中；换两个分处相邻行的词
    const answer = server.execute({ kind: 'search', keywords: 'Bundle rewards', topic: '社区中心收集包' });
    expect(answer.ok).toBe(true);
    if (answer.ok) {
      expect(answer.hits.length).toBeGreaterThan(0);
      expect(answer.hits[0]!.snippet.length).toBeGreaterThan(0);
    }
  });
});

describe('入参契约', () => {
  it('非法入参（未知 kind / 空关键词超限）如实报错不抛异常', () => {
    const server = new StardewKnowledgeServer(new GuideLibrary());
    const answer = server.execute({ kind: 'nope' });
    expect(answer.ok).toBe(false);
    expect(answer.error).toContain('不合法');
  });

  it('空库：list_topics 返回空 topics（不崩、不编造）', () => {
    const server = new StardewKnowledgeServer(new GuideLibrary());
    const answer = server.execute({ kind: 'list_topics' });
    expect(answer.ok).toBe(true);
    expect(answer.topics).toEqual([]);
  });
});

describe('read_guide keywords 定位（ECO-13 遗留小单）', () => {
  it('keywords AND 检索命中首个含全部词的小节；无命中如实报错并列小节', () => {
    const server = new StardewKnowledgeServer(realLibrary());
    const lib = realLibrary();
    const hit = lib.readSection('社区中心收集包', undefined, 'spring foraging');
    expect(hit.ok).toBe(true);
    if (hit.ok) expect(hit.section.text.toLowerCase()).toContain('spring foraging');

    const miss = lib.readSection('社区中心收集包', undefined, 'zzz-no-such');
    expect(miss.ok).toBe(false);
    if (!miss.ok) expect(miss.error).toContain('没有同时包含');
    void server;
  });
});
