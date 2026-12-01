/**
 * LLM 网关瞬时错误重试（V2-P4-01Q4）。
 *
 * 21+7 天真机 soak 里出现的 `watchdog stuck` 多数不是游戏卡死，而是
 * 「LLM 网关调用失败（限流/超时/网络）」：MiniMax 偶发 429/5xx/网络错误，
 * 规划器连续 3–4 次失败后安全暂停，看起来像游戏不动。
 *
 * 本模块只对**可判定为瞬时**的错误做有限重试（默认 2 次，指数退避），
 * 永久错误（400/401/402/未绑定/饭碗空）不重试，避免把真实问题拖成长时间等待。
 */

export interface ChatRetryOptions {
  /** 额外重试次数（默认 2，即最多 3 次调用） */
  retries?: number;
  /** 首次退避毫秒（默认 700；之后翻倍） */
  baseDelayMs?: number;
  /** 测试注入 */
  sleep?: (ms: number) => Promise<void>;
}

const TRANSIENT_RE = /HTTP_5\d\d|HTTP_429|NETWORK_ERROR|PARSE_ERROR|ETIMEDOUT|ECONN|ECONNRESET|ENOTFOUND|fetch failed|timeout|timed out|限流|超时|网络/i;

/** 是否为可重试的瞬时错误；400/401/402/饭碗空等永久错误返回 false */
export function isTransientGatewayError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const detail = (error as { detail?: { attempts?: Array<{ reason?: string }>; status?: number } }).detail;
  const status = detail?.status;
  if (typeof status === 'number' && (status === 429 || status >= 500)) return true;
  if (typeof status === 'number' && status >= 400 && status < 500) return false;
  const attempts = detail?.attempts?.map((attempt) => attempt.reason ?? '').join(' ') ?? '';
  const text = `${error.message} ${attempts}`;
  if (/饭碗空了|KEY_MISSING|ROUTE_UNBOUND|BAD_BINDING|GROUP_MISSING|PROVIDER_MISSING/.test(text)) return false;
  return TRANSIENT_RE.test(text);
}

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** 有限重试：只重试瞬时错误，永久错误立即抛出 */
export async function chatWithRetry<T>(
  call: () => Promise<T>,
  options: ChatRetryOptions = {},
): Promise<T> {
  const retries = Math.max(0, options.retries ?? 2);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 700);
  const sleep = options.sleep ?? defaultSleep;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await call();
    } catch (error) {
      lastError = error;
      if (attempt >= retries || !isTransientGatewayError(error)) throw error;
      await sleep(baseDelayMs * 2 ** attempt);
    }
  }
  throw lastError;
}
