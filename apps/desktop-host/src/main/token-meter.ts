/**
 * 真实 Token 饭碗计量（P0 收尾）：1 粒米 = 1 Token，日预算 500,000 粒（RiceBowlEconomy 契约）。
 *
 * 为什么不用主进程 SQLite：better-sqlite3 的 Node ABI(137) 与 Electron ABI 不同，
 * provider-vault 已因此改文件 KV；Token 流水同样用 JSONL（append-only）+ 状态文件原子写，
 * 避免每次 `pnpm install/rebuild` 后 Electron 启动即崩。
 *
 * - usage 只来自 model-gateway 的供应商真实回报（prompt/completion tokens）；
 * - 日界按本地日期滚动，跨日重置 consumed/bonus；
 * - 投喂（rice:feed）计入 bonus，不写 token 流水（不是消耗）。
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RiceBowlStatus } from '@workbench/shared-protocol';

export const DAILY_RICE_BUDGET = 500_000;

export interface TokenUsageInput {
  slot: string;
  providerId: string;
  modelId: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

interface MeterState {
  day: string;
  consumed: number;
  bonus: number;
}

export interface TokenMeter {
  recordUsage(usage: TokenUsageInput): { status: RiceBowlStatus; tokens: number };
  feed(grains: number): RiceBowlStatus;
  status(): RiceBowlStatus;
}

function dayKey(now: number): string {
  const d = new Date(now);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function riceLevelOf(balance: number, budget: number): RiceBowlStatus['level'] {
  const ratio = budget <= 0 ? 0 : balance / budget;
  if (ratio < 0.05) return 'starving';
  if (ratio < 0.15) return 'hungry';
  if (ratio > 0.9) return 'fed_buff';
  if (ratio > 0.8) return 'full';
  return 'ok';
}

/**
 * 饭碗硬闸（V2-P4-01Q2）：余额为 0 时禁止再发起 LLM 调用。
 *
 * 2026-11-30 的 21 天真机 soak 暴露：饭碗只计量不拦截，本地记录消耗 6,933,625 粒，
 * 日预算 500,000，界面显示 0 但调用继续——既可能产生真实费用，也让「余额」失去意义。
 * 这里返回 null（可调用）或一句人话原因；调用方在 gateway.chat 之前拦截。
 */
export function riceBudgetBlockReason(status: RiceBowlStatus, slot: string): string | null {
  if (status.balance > 0) return null;
  return `饭碗空了：今日已用 ${status.consumedToday}/${status.budget} 粒（${slot}）；LLM 调用已拦截，请投喂或等明日重置`;
}

export function createTokenMeter(options: {
  dir: string;
  budget?: number;
  now?: () => number;
}): TokenMeter {
  const budget = options.budget ?? DAILY_RICE_BUDGET;
  const now = options.now ?? Date.now;
  const statePath = join(options.dir, 'rice-state.json');
  const ledgerPath = join(options.dir, 'token-ledger.jsonl');
  mkdirSync(options.dir, { recursive: true });

  let state: MeterState = { day: dayKey(now()), consumed: 0, bonus: 0 };
  try {
    if (existsSync(statePath)) {
      const parsed = JSON.parse(readFileSync(statePath, 'utf8')) as Partial<MeterState>;
      if (typeof parsed.day === 'string' && typeof parsed.consumed === 'number') {
        state = {
          day: parsed.day,
          consumed: Math.max(0, parsed.consumed),
          bonus: Math.max(0, typeof parsed.bonus === 'number' ? parsed.bonus : 0),
        };
      }
    }
  } catch {
    /* 坏文件 → 当日重置 */
  }

  const rollDay = (): void => {
    const today = dayKey(now());
    if (state.day !== today) state = { day: today, consumed: 0, bonus: 0 };
  };

  const save = (): void => {
    const tmp = `${statePath}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
    renameSync(tmp, statePath);
  };

  const balanceOf = (): number => Math.max(0, budget - state.consumed + state.bonus);

  const status = (): RiceBowlStatus => {
    rollDay();
    const balance = balanceOf();
    return { balance, budget, consumedToday: state.consumed, level: riceLevelOf(balance, budget) };
  };

  return {
    recordUsage(usage) {
      rollDay();
      const tokens = Math.max(0, Math.round(usage.inputTokens + usage.outputTokens));
      if (tokens === 0) return { status: status(), tokens: 0 };
      state.consumed += tokens;
      save();
      appendFileSync(
        ledgerPath,
        `${JSON.stringify({
          ts: now(),
          slot: usage.slot,
          providerId: usage.providerId,
          modelId: usage.modelId,
          inputTokens: usage.inputTokens,
          cachedInputTokens: usage.cachedInputTokens,
          outputTokens: usage.outputTokens,
          riceGrains: tokens,
          latencyMs: usage.latencyMs,
        })}\n`,
        'utf8',
      );
      return { status: status(), tokens };
    },
    feed(grains) {
      rollDay();
      state.bonus += Math.max(0, Math.round(grains));
      save();
      return status();
    },
    status,
  };
}
