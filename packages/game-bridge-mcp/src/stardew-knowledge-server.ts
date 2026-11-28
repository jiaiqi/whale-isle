/**
 * Stardew Knowledge MCP 工具集（ECO-13）。
 *
 * 把 guide-forager 12 专题包装成六个结构化查询工具。**进程内 MCP 面**
 * （tools/list + execute 的 MCP 语义），不走 stdio——它只有一个本地消费方
 * （生态目录 + 未来规划器的 read_guide 增强），独立进程是纯开销；
 * 将来对外暴露时本类的工具描述与入参 schema 可直接平移到 stdio 实现。
 *
 * 结构化的边界（诚实版）：数据源是 wiki 自由文本归档（CC BY-NC-SA 本地自用），
 * 「结构化」指**目录树 + 关键词检索 + 来源引用**——不把自由文本硬解析成表格
 * JSON（解析失败时宁可如实 unknown，绝不编造行数据）。
 * 每条答案必带 `sources`（`专题#小节`），与 PlayReceipt 的真实回执原则一致。
 */
import {
  StardewKnowledgeAnswerSchema,
  StardewKnowledgeQuerySchema,
  type StardewKnowledgeAnswer,
  type StardewKnowledgeHit,
  type StardewKnowledgeQuery,
} from '@workbench/shared-protocol';
import type { GuideLibrary, GuideSection } from './guide-library';

/** 六个 MCP 工具（MCP tools/list 语义：name + description + 入参说明） */
export const STARDEW_KNOWLEDGE_TOOLS: ReadonlyArray<{
  name: string;
  description: string;
  input: string;
}> = [
  { name: 'knowledge_list_topics', description: '列出全部攻略专题与小节数（先看目录再查，避免盲搜）', input: '{}' },
  { name: 'knowledge_list_sections', description: '列出某专题的全部小节目录', input: '{"topic":"社区中心收集包"}' },
  { name: 'knowledge_search', description: '跨专题关键词检索（全部关键词 AND 命中；可限专题）', input: '{"keywords":"防风草 生长","topic":"四季作物收益"}' },
  { name: 'knowledge_query_festivals', description: '节日快捷查询：日期/地点/活动（等价于节日专题检索）', input: '{"keywords":"月光水母"}' },
  { name: 'knowledge_query_bundles', description: '收集包快捷查询：房间/所需物品/奖励', input: '{"keywords":"夏季采集"}' },
  { name: 'knowledge_query_income', description: '赚钱路线快捷查询：作物/渔/矿收益要点', input: '{"keywords":" crane"}' },
];

/** 快捷工具 → 预置查询（全部带预置专题；keywords 由调用方给） */
const SHORTCUTS: Record<string, { topic: string }> = {
  knowledge_query_festivals: { topic: '节日' },
  knowledge_query_bundles: { topic: '社区中心收集包' },
  knowledge_query_income: { topic: '赚钱路线' },
};

export class StardewKnowledgeServer {
  constructor(private readonly guideLibrary: GuideLibrary) {}

  /** MCP tools/list */
  listTools(): typeof STARDEW_KNOWLEDGE_TOOLS {
    return STARDEW_KNOWLEDGE_TOOLS;
  }

  /** 执行一次查询（tools/call 语义）；入参过 Zod，未知 kind 如实报错 */
  execute(input: unknown, toolName = 'knowledge_search'): StardewKnowledgeAnswer {
    const parsedQuery = StardewKnowledgeQuerySchema.safeParse(input);
    if (!parsedQuery.success) {
      // error 分支的 query 也要过 Answer schema（keywords min(1)），用占位词标记入参非法
      return StardewKnowledgeAnswerSchema.parse({
        ok: false, tool: toolName,
        query: { kind: 'search', keywords: '(invalid-input)' },
        error: `查询入参不合法：${parsedQuery.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('；')}`,
      });
    }
    return this.answer(parsedQuery.data, toolName);
  }

  /** 快捷工具的糖：映射成底层查询再执行 */
  executeShortcut(toolName: string, keywords: string): StardewKnowledgeAnswer {
    const shortcut = SHORTCUTS[toolName];
    if (shortcut === undefined) {
      return StardewKnowledgeAnswerSchema.parse({
        ok: false, tool: toolName, query: { kind: 'search', keywords },
        error: `未知快捷工具：${toolName}`,
      });
    }
    return this.execute({ kind: 'search', keywords, topic: shortcut.topic }, toolName);
  }

  private answer(query: StardewKnowledgeQuery, toolName: string): StardewKnowledgeAnswer {
    switch (query.kind) {
      case 'list_topics': {
        const topics = this.guideLibrary.topics()
          .map((topic) => ({ topic, sections: this.guideLibrary.sectionsOf(topic).length }))
          .sort((a, b) => b.sections - a.sections);
        return StardewKnowledgeAnswerSchema.parse({
          ok: true, tool: toolName, query,
          topics,
          sources: topics.map((t) => `${t.topic}（${t.sections} 节）`),
        });
      }
      case 'list_sections': {
        const matched = this.matchTopic(query.topic);
        if (matched === null) {
          return StardewKnowledgeAnswerSchema.parse({
            ok: false, tool: toolName, query,
            error: `未找到专题「${query.topic}」`,
            topics: this.guideLibrary.topics().map((t) => ({ topic: t, sections: this.guideLibrary.sectionsOf(t).length })),
          });
        }
        const sections = this.guideLibrary.sectionsOf(matched).map((s) => ({
          sectionId: s.sectionId, title: s.title, summary: s.summary,
        }));
        return StardewKnowledgeAnswerSchema.parse({
          ok: true, tool: toolName, query,
          sections,
          sources: sections.map((s) => `${matched}#${s.sectionId}`),
        });
      }
      case 'search': {
        const keywords = query.keywords
          .split(/[\s,，、;；]+/)
          .map((k) => k.trim().toLowerCase())
          .filter((k) => k !== '');
        if (keywords.length === 0) {
          return StardewKnowledgeAnswerSchema.parse({
            ok: false, tool: toolName, query, error: '关键词为空——至少给一个词',
          });
        }
        const scoped = query.topic === undefined ? null : this.matchTopic(query.topic);
        if (query.topic !== undefined && scoped === null) {
          return StardewKnowledgeAnswerSchema.parse({
            ok: false, tool: toolName, query,
            error: `未找到专题「${query.topic}」`,
            topics: this.guideLibrary.topics().map((t) => ({ topic: t, sections: this.guideLibrary.sectionsOf(t).length })),
          });
        }
        const pool = scoped === null
          ? this.guideLibrary.allSections()
          : this.guideLibrary.sectionsOf(scoped);
        const hits: StardewKnowledgeHit[] = [];
        for (const section of pool) {
          const hit = matchSection(section, keywords);
          if (hit !== null) hits.push(hit);
        }
        const sources = [...new Set(hits.map((h) => h.locator))];
        return StardewKnowledgeAnswerSchema.parse({
          ok: hits.length > 0,
          tool: toolName, query,
          hits,
          sources,
          ...(hits.length === 0 ? { error: `无命中：关键词 [${keywords.join(', ')}] 在${scoped === null ? '全部专题' : `「${scoped}」`}中没有 AND 命中` } : {}),
        });
      }
    }
  }

  /** 容错匹配专题名（全等 → 前缀 → 包含；与 readSection 的匹配策略一致） */
  private matchTopic(input: string): string | null {
    const clean = input.trim();
    const topics = this.guideLibrary.topics();
    const exact = topics.find((t) => t === clean);
    if (exact !== undefined) return exact;
    const prefix = topics.find((t) => t.startsWith(clean) || clean.startsWith(t));
    if (prefix !== undefined) return prefix;
    return topics.find((t) => t.includes(clean) || clean.includes(t)) ?? null;
  }
}

/**
 * 小节匹配：正文需**全部**关键词命中（AND，硬条件）；标题/路径命中任一词的
 * 小节排前面由调用方排序，这里只做是否命中。snippet 取首个命中行前后一行。
 */
function matchSection(section: GuideSection, keywords: readonly string[]): StardewKnowledgeHit | null {
  const textHaystack = section.text.toLowerCase();
  if (!keywords.every((k) => textHaystack.includes(k))) return null;
  const lines = section.text.split('\n');
  let hitLineIndex = lines.findIndex((line) => keywords.every((k) => line.toLowerCase().includes(k)));
  if (hitLineIndex === -1) {
    hitLineIndex = lines.findIndex((line) => keywords.some((k) => line.toLowerCase().includes(k)));
  }
  const start = Math.max(0, hitLineIndex - 1);
  const snippet = lines.slice(start, hitLineIndex + 2).join(' ').trim().slice(0, 160);
  return {
    topic: section.topic,
    sectionId: section.sectionId,
    title: section.title,
    headingPath: section.headingPath ?? '',
    snippet,
    locator: `${section.topic}#${section.sectionId}`,
  };
}
