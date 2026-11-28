/**
 * `read_skill` 伪工具（ECO-05）。
 *
 * 与 `read_guide` 同构：模型在决策 JSON 里输出 `{"tool":"read_skill","args":{"id":"..."}}`，
 * 宿主直接读本地文件并把正文作为一条 `user` 消息塞回对话，**不发往游戏、不推游戏时间**。
 *
 * 为什么要独立成模块：`llm-planner.ts` 有 500 行硬门禁（T-M6-70），
 * 任何新增逻辑都必须先抽出去。这里只放「格式化一条回执」的纯函数，
 * 真正的读盘由宿主注入的 `SkillReader` 完成——规划器不认识文件系统。
 */

/** 规划器对 Skill 能力的全部依赖（最小面，便于单测注入假实现） */
export interface SkillAccess {
  /** 生成索引段（≤600 字）；返回空串表示没有可用 Skill */
  buildIndex(): string;
  /** 读正文；失败时给出人读原因，**不返回空串冒充「没有内容」** */
  readBody(id: string): { ok: true; id: string; name: string; body: string } | { ok: false; error: string };
}

/** 每轮最多读几个 Skill 正文（与 read_guide 的 2 节对齐） */
export const MAX_SKILL_READS_PER_TURN = 2;

/**
 * 处理一轮 `read_guide`：与 `handleReadSkillTurn` 同构，两者共用一套超限语义。
 *
 * 抽出来的原因同 `read_skill`——`llm-planner.ts` 有 500 行硬门禁，
 * 决策循环里只留一行调用。`readSection` 返回 `null` 表示该专题/小节不存在。
 */
export function handleReadGuideTurn(
  args: Record<string, unknown>,
  rawContent: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  deps: {
    maxReads: number;
    readSection: (topic: string, section: string, keywords?: string) => unknown;
    formatReply: (topic: string, section: string, content: unknown) => string;
  },
  readsSoFar: number,
): 'done' | 'limit' {
  messages.push({ role: 'assistant', content: rawContent });
  if (readsSoFar >= deps.maxReads) {
    messages.push({ role: 'user', content: `本轮已读满 ${deps.maxReads} 节攻略（不发往游戏），请立即输出白名单内的具体游戏动作 JSON。` });
    return 'limit';
  }
  const topic = String(args['topic'] ?? '');
  const section = args['section'] === undefined ? undefined : String(args['section']);
  // ECO-13：read_guide 支持关键词定位（keywords 优先于 section——先检索再精读省 token）
  const keywords = args['keywords'] === undefined ? undefined : String(args['keywords']);
  messages.push({ role: 'user', content: deps.formatReply(topic, section ?? '', deps.readSection(topic, section ?? '', keywords)) });
  return 'done';
}

/**
 * 生成 prompt 里的 Skill 索引参数片段。
 *
 * 返回 `{}` 表示没有 Skill 能力或没有可用 Skill——这样调用方可以 `...spread` 展开，
 * 不必在 `llm-planner.ts` 里写条件分支（那个文件有 500 行硬门禁）。
 */
export function skillIndexParam(skillAccess: SkillAccess | undefined): { skillsIndexText?: string } {
  if (skillAccess === undefined) return {};
  const text = skillAccess.buildIndex();
  return text.trim() === '' ? {} : { skillsIndexText: text };
}

/**
 * 把 `read_skill` 的读取结果格式化成一条回给模型的消息。
 *
 * 正文截断到 4000 字：Skill 可能是长文档，但一轮对话塞进整篇会把状态上下文挤掉。
 * 截断时**明确标注**还有多少字没给，让模型知道可以再读一次而不是以为读完了。
 */
export function formatReadSkillReply(
  id: string,
  result: { ok: true; name: string; body: string } | { ok: false; error: string },
): string {
  if (!result.ok) return `读取技能失败：${result.error}（不发往游戏，请换个技能或直接按已知信息决策）`;
  const limit = 4000;
  const body = result.body.length > limit
    ? `${result.body.slice(0, limit)}\n\n…（正文共 ${result.body.length} 字，此处截断到 ${limit} 字）`
    : result.body;
  return `技能「${result.name}」（${id}）正文如下（不发往游戏、不推游戏时间）：\n\n${body}\n\n技能内容仅供参考，与当前游戏版本或实况不符时拒绝盲从。`;
}

/**
 * 处理一轮 `read_skill`：把 assistant 原话与读到的正文追加进 `messages`。
 *
 * 抽成独立函数是为了让 `llm-planner.ts` 保持 500 行硬门禁（T-M6-70）——
 * 决策循环里只需一行调用，分支逻辑留在这里可单测。
 *
 * 返回 `'done'` 表示本轮已处理、应 `continue`；返回 `'limit'` 表示超上限、
 * 调用方负责记一次解析失败并决定是否切代驾。
 */
export function handleReadSkillTurn(
  args: Record<string, unknown>,
  rawContent: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  skillAccess: SkillAccess,
  readsSoFar: number,
): 'done' | 'limit' {
  messages.push({ role: 'assistant', content: rawContent });
  if (readsSoFar >= MAX_SKILL_READS_PER_TURN) {
    messages.push({ role: 'user', content: `本轮已读满 ${MAX_SKILL_READS_PER_TURN} 个技能（不发往游戏），请立即输出白名单内的具体游戏动作 JSON。` });
    return 'limit';
  }
  const id = String(args['id'] ?? '');
  messages.push({ role: 'user', content: formatReadSkillReply(id, skillAccess.readBody(id)) });
  return 'done';
}
