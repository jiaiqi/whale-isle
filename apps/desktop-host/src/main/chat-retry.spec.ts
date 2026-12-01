import { describe, expect, it } from 'vitest';
import { chatWithRetry, isTransientGatewayError } from './chat-retry';

function gatewayError(message: string, detail?: { attempts?: Array<{ reason: string }>; status?: number }): Error {
  const error = new Error(message) as Error & { detail?: typeof detail };
  error.name = 'GatewayError';
  error.detail = detail;
  return error;
}

describe('isTransientGatewayError', () => {
  it('429 / 5xx / 网络 / 解析错误可重试', () => {
    expect(isTransientGatewayError(gatewayError('所有候选均失败', { attempts: [{ reason: 'HTTP_429' }] }))).toBe(true);
    expect(isTransientGatewayError(gatewayError('所有候选均失败', { attempts: [{ reason: 'HTTP_503' }] }))).toBe(true);
    expect(isTransientGatewayError(gatewayError('所有候选均失败', { attempts: [{ reason: 'NETWORK_ERROR:fetch failed' }] }))).toBe(true);
    expect(isTransientGatewayError(gatewayError('所有候选均失败', { attempts: [{ reason: 'PARSE_ERROR' }] }))).toBe(true);
    expect(isTransientGatewayError(gatewayError('timeout'))).toBe(true);
  });

  it('400 / 401 / 402 / 饭碗空 / 未绑定不重试', () => {
    expect(isTransientGatewayError(gatewayError('请求被拒绝（400）', { status: 400 }))).toBe(false);
    expect(isTransientGatewayError(gatewayError('所有候选均失败', { attempts: [{ reason: 'HTTP_401' }] }))).toBe(false);
    expect(isTransientGatewayError(gatewayError('所有候选均失败', { attempts: [{ reason: 'HTTP_402' }] }))).toBe(false);
    expect(isTransientGatewayError(gatewayError('饭碗空了：今日已用 500000/500000 粒'))).toBe(false);
    expect(isTransientGatewayError(gatewayError('套餐未绑定槽位：STARDEW_GAME_PLANNER'))).toBe(false);
  });
});

describe('chatWithRetry', () => {
  it('瞬时错误重试后成功，退避 0/700/1400', async () => {
    const delays: number[] = [];
    let calls = 0;
    const result = await chatWithRetry(async () => {
      calls += 1;
      if (calls < 3) throw gatewayError('所有候选均失败', { attempts: [{ reason: 'HTTP_429' }] });
      return 'ok';
    }, { retries: 2, baseDelayMs: 700, sleep: async (ms) => { delays.push(ms); } });
    expect(result).toBe('ok');
    expect(calls).toBe(3);
    expect(delays).toEqual([700, 1400]);
  });

  it('永久错误不重试', async () => {
    let calls = 0;
    await expect(chatWithRetry(async () => {
      calls += 1;
      throw gatewayError('请求被拒绝（400）', { status: 400 });
    }, { retries: 2, sleep: async () => undefined })).rejects.toThrow('400');
    expect(calls).toBe(1);
  });

  it('重试耗尽后抛最后一次错误', async () => {
    let calls = 0;
    await expect(chatWithRetry(async () => {
      calls += 1;
      throw gatewayError('所有候选均失败', { attempts: [{ reason: 'HTTP_500' }] });
    }, { retries: 1, sleep: async () => undefined })).rejects.toThrow('所有候选均失败');
    expect(calls).toBe(2);
  });
});
