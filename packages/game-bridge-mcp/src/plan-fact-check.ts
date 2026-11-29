/**
 * 计划事实校验（V2-P4-01，2026-11-29 第2年春14 真机）。
 *
 * ## 现象
 *
 * 春14 06:00 的晨间计划**自己写着**：
 *
 * ```
 * 把花椰菜交给乔迪（3个在背包，直接give_gift）
 * ```
 *
 * 而花椰菜从来不在背包里——春12 06:10 刚被回执否过一次
 * （「背包里没有可以送人的“花椰菜”。背包里能用的有：石头、蒲公英、韭葱…」）。
 *
 * ## 这是第四类缺陷
 *
 * | 类型 | 特征 | 修在哪 |
 * |---|---|---|
 * | ① 提示缺失 | 模型不知道那条事实 | 第 11–25 笔（state-hints） |
 * | ② 提示被预算挤掉 | 提示生成了但没进上下文 | 第 15 / 22 笔 |
 * | ③ 提示存在但重点被埋 | 事实给了，埋在长句里 | 第 26 笔 |
 * | ④ **计划自己编造事实** | 提示层全对，但模型在计划里写了个假前提并据此下指令 | 本笔 |
 *
 * 前三类都是「提示有没有说清」。第四类里**提示层再准也拦不住**——
 * 因为假事实不是从提示里读错的，是模型自己写进计划、然后在后续 20 轮里
 * 反复把这条计划当成既定前提。
 *
 * ## 修法（守 AI-first 红线）
 *
 * **只追加事实标注，不改目标、不改顺序、不改状态、不替模型决定做不做。**
 *
 * 识别「把 X 交给/带给/送给 Y」这类**取物-交付**结构，若 X 不在当前背包段，
 * 就在该条 goal 末尾附一句「背包里现在没有 X」的可核对事实。
 * 措辞同时覆盖「在箱子里」与「根本拿不到」两种可能，不下结论。
 *
 * 不处理的形态（刻意留白，宁可漏判不可误判）：
 *   - 含 `/`、`、` 的多物品枚举（「淡啤酒/甜瓜/辣椒的存货翻清楚」）
 *   - 「取」「找」「翻」等获取动词（那本来就是「还没拿到」的意思，不该警告）
 */

const VERB_PREFIX = /(?:把|将|带|拿上|拿|带上|捎)/;
const HANDOVER = /(?:交给|带给|送去|送给|递交给|交付给|交)/;
/** 物品名：中文/字母，2–10 字，不含分隔符、括号、空白 */
const ITEM = '([^\\s，。、（）()/／:：]{2,10}?)';

/**
 * 修饰词前缀：计划里常说「把**现有**花椰菜交给乔迪」「把**背包里的**甜瓜交给他」
 * 「把**剩下的**木材交给罗宾」——物品名是后面那个，前面的定语不是物品的一部分。
 *
 * 真机 2026-11-29 第2年春21 计划原文：「把现有花椰菜交给乔迪，交付任务」
 * → 旧实现截出物品名「现有花椰菜」，于是标注写「背包里现在没有『现有花椰菜』」，
 * 而背包段里确实没有这串字符串，**标注本身成立但指的物品是错的**（主人读起来很怪，
 * 且对不上游戏的物品名，模型也无从核对）。
 */
const ITEM_MODIFIER_PREFIX = /^(?:现有的|现有|背包里的|背包里|身上的|身上|剩下的|剩余|多余的|备用的|刚买的|刚摘的|刚挖的|存着的|手头的)+/;

/**
 * 「把 … 任务交了」里的那个「…任务」不是背包物品，而是「交任务」这个**动作**的对象名。
 *
 * 真机 2026-11-29 第2年春20 计划原文：「跑一趟 AnimalShop，先 list_chests 找淡啤酒和花椰菜、
 * 甜瓜、辣椒，把潘姆和乔迪的任务交了」——旧正则会截出物品名「潘姆和乔迪的任务」（7 字，
 * 落在 2–10 字以内），然后在待办里追加「⚠️ 背包里现在没有『潘姆和乔迪的任务』」。
 * 这是**假**事实标注：任务不是背包物品，主人看到的待办也跟着变成假的。
 *
 * ⚠️ 只排除**以这些名词结尾**的捕获串；「把花椰菜交给乔迪」「把啤酒交给潘姆」不受影响。
 */
const TASK_NOUN_SUFFIX = /(?:任务|差事|差|订单|委托|收集包|进度|作业|账单|房租|货单)$/;

const HANDOVER_RE = new RegExp(`${VERB_PREFIX.source}${ITEM}${HANDOVER.source}`, 'g');

export interface PlanFactIssue {
  /** 计划条目的下标（与 plan 数组一致） */
  index: number;
  /** 计划里被断言要交付的物品名 */
  item: string;
  /** 给人看的一句话（与追加到 goal 的文本相同） */
  note: string;
}

/**
 * 从状态原文取背包段（与 state-hints.backpackSection 同口径，但不导出耦合）。
 *
 * 只认「## 背包」这一节；没有这一节就返回 null（= 未知，不警告）。
 * 早期版本还有一套「逐行找序号行」的兜底，实测永远走不到（真机状态一定带 `## 背包`），
 * 留着只会让覆盖率门禁把不可达分支算成未覆盖 —— 直接删掉。
 */
function bagText(stateRaw: string): string | null {
  const start = stateRaw.indexOf('## 背包');
  if (start < 0) return null;
  const rest = stateRaw.slice(start + 1);
  const next = rest.indexOf('\n## ');
  return next < 0 ? rest : rest.slice(0, next);
}

/**
 * 找出计划里「要交付的 X 却不在背包」的条目，返回**只读**的问题清单。
 *
 * 调用方按需把 `note` 追加到对应 goal 末尾（不替换原文）。
 */
export function detectPlanFactIssues(
  goals: readonly string[],
  stateRaw: string,
): PlanFactIssue[] {
  const bag = bagText(stateRaw);
  // 没有背包段 = 未知，不警告（「没找到」不能冒充「没有」）
  if (bag === null) return [];
  const issues: PlanFactIssue[] = [];
  goals.forEach((goal, index) => {
    // 已标注过的条目跳过（否则「⚠️ 背包里现在没有「花椰菜」」会被正则截出新的假物品名）
    if (goal.includes('⚠️ 背包里现在没有')) return;
    // 多物品枚举不猜（「淡啤酒/甜瓜/辣椒」到底要交哪件说不清）
    if (/[/／]/.test(goal)) return;
    // `matchAll` 要求正则带 g 且从 0 开始；ITEM 的 `{2,10}?` 已保证捕获组非空，
    // 所以这里不需要 `?? ''` 这类永远走不到的兜底（覆盖率门禁会把它算成未覆盖分支）。
    const seen = new Set<string>();
    for (const m of goal.matchAll(HANDOVER_RE)) {
      // 剥掉「现有 / 背包里的 / 剩下的」这类定语：物品名是后面那个
      // （真机春21「把现有花椰菜交给乔迪」曾截成物品「现有花椰菜」，标注指向一个不存在的名字）
      const raw = String(m[1]).trim();
      const item = raw.replace(ITEM_MODIFIER_PREFIX, '');
      if (item === '' || seen.has(item)) continue;
      seen.add(item);
      // 「…任务 / …订单 / …委托」是「交任务」这个动作的对象名，不是背包物品 → 不报警（见 TASK_NOUN_SUFFIX）
      if (TASK_NOUN_SUFFIX.test(item)) continue;
      // 注：ITEM 的字符集已排除 `、，/／`，捕获组不可能含枚举符，
      // 所以不需要「含枚举符就跳过」的二次判断（那会是一条永远走不到的分支）。
      if (!bag.includes(item)) {
        issues.push({
          index,
          item,
          note: `⚠️ 背包里现在没有「${item}」：这条若要先从箱子取，缺 take_items 这一步；若箱子里也没有，得先买到/种出来。别直接交付`,
        });
      }
    }
  });
  return issues;
}

/**
 * 把事实标注追加到对应 goal 末尾，返回新数组（不修改入参）。
 *
 * 只追加、不删除、不改顺序；已经标注过的不重复追加。
 */
export function annotatePlanFacts(
  goals: readonly string[],
  stateRaw: string,
): { goals: string[]; issues: PlanFactIssue[] } {
  const issues = detectPlanFactIssues(goals, stateRaw);
  if (issues.length === 0) return { goals: [...goals], issues };
  const out = [...goals];
  for (const issue of issues) {
    // issues 的 index 全部来自 `goals.forEach`，必然在范围内；
    // 「已标注过的不再重复」由 detectPlanFactIssues 提前拦掉，这里不需要第二道判断。
    out[issue.index] = `${out[issue.index] as string}　${issue.note}`;
  }
  return { goals: out, issues };
}
