/**
 * 当日计划状态管理（T-M6-70 §4.2）：
 * 起床后由 LLM 自拟今日计划（目标列表 + 理由 + 心情），每轮决策注入上下文，
 * 并允许 LLM 在任意步输出 `planUpdate` 增删改或标记完成。不做玩法规则校验，只校验结构。
 */

import { annotatePlanFacts } from './plan-fact-check';

export type DayPlanStatus = 'pending' | 'in_progress' | 'done';

export interface DayPlanItem {
  goal: string;
  why: string;
  status: DayPlanStatus;
  /** 加入或立项时的游戏时钟 */
  addedAt?: string;
  /** 标记为已完成时的游戏时钟 */
  completedAt?: string;
  /** 模型自拟的时间安排（如「22:00 前」「上午」）；仅为展示，不驱动行为 */
  timeHint?: string;
}

export interface DayPlanHistoryEntry {
  /** 触发记录时的游戏时钟 */
  atClock: string;
  /** 触发记录时的现实时间戳 */
  atTs: number;
  kind: 'morning' | 'update';
  summary: string;
  why?: string;
}

export interface DayPlanSnapshot {
  dayKey: string;
  items: DayPlanItem[];
  mood?: string;
  updateWhy?: string;
  history?: DayPlanHistoryEntry[];
}

export interface DayPlanUpdate {
  why?: string;
  /** 标记已完成的目标（支持目标文本子串匹配或 0 基序号） */
  done?: ReadonlyArray<string | number>;
  /** 标记进行中的目标（支持目标文本子串匹配或 0 基序号） */
  inProgress?: ReadonlyArray<string | number>;
  /** 移除不再适用的目标 */
  remove?: ReadonlyArray<string | number>;
  /** 新增目标项 */
  add?: ReadonlyArray<{ goal: string; why?: string; status?: DayPlanStatus } | string>;
  /** 直接替换完整列表（可选） */
  replace?: ReadonlyArray<{ goal: string; why?: string; status?: DayPlanStatus }>;
}

const VALID_STATUSES: ReadonlySet<string> = new Set(['pending', 'in_progress', 'done']);

/**
 * 「进行中」是**结构**约束而不是玩法规则：同一时刻只保留一件在推进。
 * 2026-11-28 真机秋9：模型把「回农场翻箱取花椰菜」「去种子店买土豆」「进种子店买土豆顺手搭话」
 * 三条同时标 in_progress，随后每轮决策在它们之间来回挑，Farm↔Town↔SeedShop 反复折返
 * （trace 里 14 次 travel 里 5 次折返）。计划里同时挂多个 in_progress 只是自欺，不构成进度。
 * 这里只留一件「进行中」：update 里点名了就用点名的第一件，否则用列表最靠前的一件，
 * 其余降回 pending。模型仍可自由决定先做哪件、也可随时 remove。
 */
function keepSingleInProgress(items: DayPlanItem[], preferred: readonly string[] = []): DayPlanItem[] {
  if (items.filter((item) => item.status === 'in_progress').length <= 1) return items;
  // 优先保留本轮 update 明确点名为「进行中」的那一件（按点名顺序取第一个），
  // 否则保留列表里最靠前的一件（晨间计划本身的优先级顺序）。
  const named = preferred.find((goal) => items.some((i) => i.status === 'in_progress' && i.goal === goal)) ?? '';
  let kept = false;
  return items.map((item) => {
    if (item.status !== 'in_progress') return item;
    if (!kept && (named === '' ? true : item.goal === named)) { kept = true; return item; }
    return { ...item, status: 'pending' as const };
  });
}

function normalizeStatus(raw: unknown): DayPlanStatus {
  return typeof raw === 'string' && VALID_STATUSES.has(raw) ? (raw as DayPlanStatus) : 'pending';
}

export function normalizePlanItem(raw: unknown): DayPlanItem | null {
  if (typeof raw === 'string') {
    const goal = raw.trim().slice(0, 120);
    return goal === '' ? null : { goal, why: '', status: 'pending' };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const goalRaw = typeof rec['goal'] === 'string' ? rec['goal'] : typeof rec['title'] === 'string' ? rec['title'] : '';
  const goal = goalRaw.trim().slice(0, 120);
  if (goal === '') return null;
  const why = typeof rec['why'] === 'string'
    ? rec['why'].trim().slice(0, 160)
    : typeof rec['reason'] === 'string'
      ? rec['reason'].trim().slice(0, 160)
      : '';
  const timeHintRaw = typeof rec['timeHint'] === 'string' ? rec['timeHint']
    : typeof rec['when'] === 'string' ? rec['when'] : '';
  const timeHint = timeHintRaw.trim().slice(0, 32);
  return {
    goal,
    why,
    ...(timeHint === '' ? {} : { timeHint }),
    status: normalizeStatus(rec['status']),
  };
}

/** 更新中省略状态表示保留旧状态，不能在解析时提前变成 pending。 */
function normalizePlanUpdateItem(raw: unknown): { goal: string; why: string; status?: DayPlanStatus } | null {
  const item = normalizePlanItem(raw);
  if (item === null) return null;
  const hasStatus = typeof raw === 'object' && raw !== null && 'status' in raw && raw.status !== undefined;
  return { goal: item.goal, why: item.why, ...(hasStatus ? { status: item.status } : {}) };
}

/** 解析清晨计划 JSON：`{"plan":[{"goal":"...","why":"..."}],"mood":"..."}` */
export function parseMorningPlanObject(obj: Record<string, unknown>): { items: DayPlanItem[]; mood?: string } | null {
  const rawList = obj['plan'];
  if (!Array.isArray(rawList)) return null;
  const items: DayPlanItem[] = [];
  for (const entry of rawList) {
    const item = normalizePlanItem(entry);
    if (item !== null) items.push(item);
    if (items.length >= 8) break;
  }
  if (items.length === 0) return null;
  const mood = typeof obj['mood'] === 'string' && obj['mood'].trim() !== ''
    ? obj['mood'].trim().slice(0, 80)
    : undefined;
  return { items, ...(mood === undefined ? {} : { mood }) };
}

/** 解析任一步附带的 `planUpdate` 字段（兼容对象与直接数组两种常见模型写法） */
export function parsePlanUpdate(raw: unknown): DayPlanUpdate | null {
  if (Array.isArray(raw)) {
    const replace: Array<{ goal: string; why?: string; status?: DayPlanStatus }> = [];
    for (const entry of raw) {
      const item = normalizePlanUpdateItem(entry);
      if (item !== null) replace.push(item);
    }
    return replace.length > 0 ? { replace } : null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const rec = raw as Record<string, unknown>;
  const why = typeof rec['why'] === 'string' && rec['why'].trim() !== ''
    ? rec['why'].trim().slice(0, 160)
    : typeof rec['reason'] === 'string' && rec['reason'].trim() !== ''
      ? rec['reason'].trim().slice(0, 160)
      : undefined;

  const parseRefList = (val: unknown): Array<string | number> | undefined => {
    if (!Array.isArray(val)) return undefined;
    const refs = val.filter((v): v is string | number =>
      (typeof v === 'string' && v.trim() !== '') || (typeof v === 'number' && Number.isInteger(v) && v >= 0));
    return refs.length > 0 ? refs : undefined;
  };

  const done = parseRefList(rec['done']);
  const inProgress = parseRefList(rec['inProgress'] ?? rec['in_progress']);
  const remove = parseRefList(rec['remove']);

  let add: Array<{ goal: string; why?: string; status?: DayPlanStatus } | string> | undefined;
  if (Array.isArray(rec['add'])) {
    const parsedAdd = rec['add']
      .map((entry) => normalizePlanUpdateItem(entry))
      .filter((item): item is NonNullable<ReturnType<typeof normalizePlanUpdateItem>> => item !== null);
    if (parsedAdd.length > 0) add = parsedAdd;
  }

  let replace: Array<{ goal: string; why?: string; status?: DayPlanStatus }> | undefined;
  if (Array.isArray(rec['replace'] ?? rec['items'] ?? rec['plan'])) {
    const src = (rec['replace'] ?? rec['items'] ?? rec['plan']) as unknown[];
    const parsedReplace = src
      .map((entry) => normalizePlanUpdateItem(entry))
      .filter((item): item is NonNullable<ReturnType<typeof normalizePlanUpdateItem>> => item !== null);
    if (parsedReplace.length > 0) replace = parsedReplace;
  }

  if (done === undefined && inProgress === undefined && remove === undefined && add === undefined && replace === undefined) {
    return null;
  }
  return {
    ...(why === undefined ? {} : { why }),
    ...(done === undefined ? {} : { done }),
    ...(inProgress === undefined ? {} : { inProgress }),
    ...(remove === undefined ? {} : { remove }),
    ...(add === undefined ? {} : { add }),
    ...(replace === undefined ? {} : { replace }),
  };
}

function normalizeGoalKey(goal: string): string {
  return goal.replace(/[\s，。、：:！!？?（）()【】[\]「」"'`]+/g, '').trim().toLowerCase();
}

function matchesRef(item: DayPlanItem, index: number, ref: string | number): boolean {
  if (typeof ref === 'number') return index === ref;
  const needle = ref.trim();
  return needle !== '' && (item.goal === needle || item.goal.includes(needle) || needle.includes(item.goal));
}

function shortGoalLabel(goal: string): string {
  const s = goal.trim();
  return s.length > 24 ? `${s.slice(0, 23)}…` : s;
}

export class DayPlanStore {
  private current: DayPlanSnapshot | null = null;
  private attemptedDay = '';
  private history: DayPlanHistoryEntry[] = [];

  /** 跨日清空旧计划 */
  rollover(dayKey: string): boolean {
    if (dayKey === '' || (this.current !== null && this.current.dayKey === dayKey)) return false;
    const changed = this.attemptedDay !== dayKey;
    if (this.current !== null && this.current.dayKey !== dayKey) {
      this.current = null;
      this.history = [];
    }
    return changed;
  }

  hasAttemptedToday(dayKey: string): boolean {
    return dayKey !== '' && this.attemptedDay === dayKey;
  }

  markAttempted(dayKey: string): void {
    if (dayKey !== '') this.attemptedDay = dayKey;
  }

  setMorningPlan(dayKey: string, items: DayPlanItem[], mood?: string, atClock = ''): DayPlanSnapshot {
    this.attemptedDay = dayKey;
    const stamp = atClock.trim() !== '' ? atClock.trim() : dayKey;
    const normalized = items.slice(0, 8).map((item, idx) => {
      const status = idx === 0 && item.status === 'pending' ? ('in_progress' as const) : item.status;
      return {
        ...item,
        status,
        addedAt: item.addedAt ?? stamp,
        ...(status === 'done' ? { completedAt: item.completedAt ?? stamp } : {}),
      };
    });
    const deduped = keepSingleInProgress(normalized);
    this.history = [{
      atClock: stamp,
      atTs: Date.now(),
      kind: 'morning',
      summary: `晨间拟定 ${normalized.length} 项待办`,
      ...(mood === undefined ? {} : { why: mood }),
    }];
    this.current = {
      dayKey,
      items: deduped,
      ...(mood === undefined ? {} : { mood }),
      history: this.history.map((entry) => ({ ...entry })),
    };
    return this.snapshot()!;
  }

  applyUpdate(dayKey: string, update: DayPlanUpdate, atClock = ''): DayPlanSnapshot | null {
    const baseItems: DayPlanItem[] = this.current?.dayKey === dayKey ? this.current.items.map((it) => ({ ...it })) : [];
    const stamp = atClock.trim() !== '' ? atClock.trim() : dayKey;
    let nextItems = baseItems;
    const doneGoals: string[] = [];
    const progressGoals: string[] = [];
    const addedGoals: string[] = [];
    const removedGoals: string[] = [];
    let replacedCount: number | null = null;

    if (update.replace !== undefined) {
      nextItems = update.replace
        .map((entry) => normalizePlanItem(entry))
        .filter((item): item is DayPlanItem => item !== null)
        .slice(0, 8)
        .map((item) => {
          const existing = baseItems.find((old) => normalizeGoalKey(old.goal) === normalizeGoalKey(item.goal));
          const requested = update.replace!.find((entry) => normalizePlanItem(entry)?.goal === item.goal)?.status;
          const status = existing?.status === 'done' ? 'done' : requested ?? existing?.status ?? 'pending';
          if (status === 'done' && existing?.status !== 'done') doneGoals.push(item.goal);
          return {
            ...item,
            status,
            addedAt: existing?.addedAt ?? stamp,
            ...(status === 'done' ? { completedAt: existing?.completedAt ?? stamp } : {}),
          };
        });
      replacedCount = nextItems.length;
    } else {
      if (update.done !== undefined) {
        nextItems = nextItems.map((item, idx) => {
          if (!update.done!.some((ref) => matchesRef(item, idx, ref))) return item;
          if (item.status !== 'done') doneGoals.push(item.goal);
          return { ...item, status: 'done', completedAt: item.completedAt ?? stamp };
        });
      }
      if (update.inProgress !== undefined) {
        nextItems = nextItems.map((item, idx) => {
          if (item.status === 'done' || !update.inProgress!.some((ref) => matchesRef(item, idx, ref))) return item;
          if (item.status !== 'in_progress') progressGoals.push(item.goal);
          return { ...item, status: 'in_progress' };
        });
      }
      if (update.remove !== undefined) {
        nextItems = nextItems.filter((item, idx) => {
          const hit = update.remove!.some((ref) => matchesRef(item, idx, ref));
          if (hit) removedGoals.push(item.goal);
          return !hit;
        });
      }
      if (update.add !== undefined) {
        for (const raw of update.add) {
          const item = normalizePlanItem(raw);
          if (item === null) continue;
          const key = normalizeGoalKey(item.goal);
          const dupIdx = nextItems.findIndex((existing) => normalizeGoalKey(existing.goal) === key);
          if (dupIdx >= 0) {
            const existing = nextItems[dupIdx]!;
            const explicitStatus = typeof raw === 'object' ? raw.status : undefined;
            const nextStatus = existing.status === 'done' ? 'done' : explicitStatus ?? existing.status;
            if (nextStatus === 'done' && existing.status !== 'done') doneGoals.push(existing.goal);
            nextItems[dupIdx] = {
              goal: existing.goal,
              why: item.why !== '' ? item.why : existing.why,
              status: nextStatus,
              ...(existing.addedAt === undefined ? { addedAt: stamp } : { addedAt: existing.addedAt }),
              ...(nextStatus === 'done' ? { completedAt: existing.completedAt ?? stamp } : {}),
            };
          } else if (nextItems.length < 8) {
            addedGoals.push(item.goal);
            nextItems.push({
              ...item,
              addedAt: stamp,
              ...(item.status === 'done' ? { completedAt: stamp } : {}),
            });
          }
        }
      }
    }

    if (nextItems.length === 0 && baseItems.length === 0) return null;
    nextItems = keepSingleInProgress(nextItems, progressGoals);
    this.attemptedDay = dayKey;
    const changeParts: string[] = [];
    if (replacedCount !== null) changeParts.push(`重排为 ${replacedCount} 项`);
    if (doneGoals.length > 0) changeParts.push(`完成「${doneGoals.map(shortGoalLabel).join('、')}」`);
    if (progressGoals.length > 0) changeParts.push(`推进「${progressGoals.map(shortGoalLabel).join('、')}」`);
    if (addedGoals.length > 0) changeParts.push(`新增「${addedGoals.map(shortGoalLabel).join('、')}」`);
    if (removedGoals.length > 0) changeParts.push(`移除「${removedGoals.map(shortGoalLabel).join('、')}」`);
    if (changeParts.length > 0 || update.why !== undefined) {
      if (this.current?.dayKey !== dayKey) this.history = [];
      const summary = changeParts.join(' · ') || `记录计划说明（共 ${nextItems.length} 项，目标状态未变）`;
      const last = this.history[this.history.length - 1];
      // 真机 2026-11-28 秋10：中控台「计划更改与完成日志」被 6 条一模一样的
      // 「记录计划说明（共 4 项，目标状态未变）」刷屏，真正有价值的「移除/新增/推进」
      // 被挤到看不见。目标状态没变、文案也相同时并入上一条（保留最新理由），不再堆新行。
      if (last !== undefined && changeParts.length === 0 && last.kind === 'update' && last.summary === summary) {
        const merged: DayPlanHistoryEntry = {
          ...last,
          atClock: stamp,
          atTs: Date.now(),
          ...(update.why === undefined ? {} : { why: update.why }),
        };
        this.history = [...this.history.slice(0, -1), merged];
      } else {
        this.history = [
          ...this.history.slice(-39),
          {
            atClock: stamp,
            atTs: Date.now(),
            kind: 'update',
            summary,
            ...(update.why === undefined ? {} : { why: update.why }),
          },
        ];
      }
    }
    this.current = {
      dayKey,
      items: nextItems,
      ...(this.current?.mood === undefined ? {} : { mood: this.current.mood }),
      ...(update.why === undefined ? {} : { updateWhy: update.why }),
      ...(this.history.length > 0 ? { history: this.history.map((entry) => ({ ...entry })) } : {}),
    };
    return this.snapshot();
  }

  snapshot(): DayPlanSnapshot | null {
    if (this.current === null) return null;
    return {
      dayKey: this.current.dayKey,
      items: this.current.items.map((item) => ({ ...item })),
      ...(this.current.mood === undefined ? {} : { mood: this.current.mood }),
      ...(this.current.updateWhy === undefined ? {} : { updateWhy: this.current.updateWhy }),
      ...(this.history.length > 0 ? { history: this.history.map((entry) => ({ ...entry })) } : {}),
    };
  }

  formatForPrompt(stateRaw = ''): string {
    if (this.current === null || this.current.items.length === 0) {
      return '（今日计划尚未建立，可根据当前状态在输出中附带 planUpdate 建立）';
    }
    const badge: Record<DayPlanStatus, string> = {
      done: '[已完成]',
      in_progress: '[进行中]',
      pending: '[待办]',
    };
    // 计划事实校验（第 29 笔，真机 2026-11-29 第2年春14）：
    // 模型在计划里写「把花椰菜交给乔迪（3个在背包，直接give_gift）」，而花椰菜从不在背包。
    // 这类「计划自己编造事实」提示层拦不住，只能在把计划喂回模型时**诚实标注**。
    // 只追加、不改目标、不改顺序、不改状态。
    const annot = stateRaw === ''
      ? { goals: this.current.items.map((it) => it.goal) }
      : annotatePlanFacts(this.current.items.map((it) => it.goal), stateRaw);
    const lines = this.current.items.map((item, idx) =>
      `[ref=${idx}] ${badge[item.status]} ${annot.goals[idx] ?? item.goal}${item.why === '' ? '' : `（理由：${item.why}）`}`);
    const moodLine = this.current.mood === undefined ? '' : `今日心情：${this.current.mood}\n`;
    // 2026-11-28 真机：条目增多后模型会新增同义目标（如「农场清杂物砍树凑木材」与
    // 「清农场杂物并砍树收木材」同时 in_progress），在两个几乎相同的目标间摇摆。
    // 这里只提示「先确认是否与上面某条实质相同」，是否合并由模型自行判断，不做关键词猜测。
    const crowded = this.current.items.length >= 6
      ? '\n（计划条目已较多：新增前请先确认不与上面任何一条实质重复；能并入现有目标就用 inProgress/done 推进原条目，不要另开同义目标。不再需要的用 remove 并写 why。）'
      : '';
    return `${moodLine}${lines.join('\n')}${crowded}`;
  }
}
