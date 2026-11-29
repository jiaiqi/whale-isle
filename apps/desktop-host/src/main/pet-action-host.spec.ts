/**
 * V2-P2-11K 单测：动作注册宿主的**纯逻辑部分**（清单目录读取 + IPC 通道装配）。
 *
 * 覆盖的不变量：
 *   - 清单缺失 / 解析失败 → **如实报错**，不静默给空数组（空数组会被误读成「没有动作」）；
 *   - 清单状态**如实透传**（当前是 DRAFT_AWAITING_OWNER_RATIFICATION，界面要能挂出来）；
 *   - 语义槽位取自**真实契约**（PetActionStateSchema），不在渲染层另写一份；
 *   - 清单里的非法槽位名被**丢弃**（清单里的槽位名不是随便什么字符串都能进清单）；
 *   - 六个 IPC 通道都注册齐（漏一个 = 中控台点一下就报错）。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  ipcMain: { handle: vi.fn() },
  dialog: { showOpenDialog: vi.fn() },
}));

import { ipcMain } from 'electron';
import { PetActionStateSchema } from '@workbench/shared-protocol';
import { readActionCatalog, registerPetActionIpc } from './pet-action-host';

let dir = '';

function writeList(data: unknown): string {
  const path = join(dir, 'action-list-v2.json');
  writeFileSync(path, JSON.stringify(data, null, 2), 'utf8');
  return path;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'whale-action-host-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.clearAllMocks();
});

describe('动作清单目录', () => {
  it('清单文件缺失时如实报错，不静默给空数组', () => {
    const res = readActionCatalog(join(dir, 'missing.json'));
    expect(res.ok).toBe(false);
    expect(res.items).toEqual([]);
    expect(res.error).toContain('动作清单不存在');
    // 语义槽位仍然来自契约（渲染层下拉不会空掉）
    expect(res.slots).toEqual([...PetActionStateSchema.options]);
  });

  it('清单损坏时如实报错', () => {
    const path = join(dir, 'broken.json');
    writeFileSync(path, '{ not json', 'utf8');
    const res = readActionCatalog(path);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('解析失败');
  });

  it('清单正常时逐条映射，状态如实透传，非法槽位名被丢弃', () => {
    const path = writeList({
      status: 'DRAFT_AWAITING_OWNER_RATIFICATION',
      statusNote: '待 Owner 逐项确认',
      items: [
        { actionId: '待机呼吸休闲', displayName: '星空待机·轻呼吸', placement: 'slot', actionState: 'idle', kind: 'LOOP', weight: 1 },
        { actionId: '三球抛接', displayName: '三星球抛接', placement: 'ambient', actionState: null, kind: 'ONE_SHOT', category: '玩', weight: 18 },
        { actionId: '坏槽位', displayName: '坏槽位', placement: 'slot', actionState: 'not-a-slot', kind: 'LOOP' },
      ],
    });
    const res = readActionCatalog(path);
    expect(res.ok).toBe(true);
    expect(res.status).toBe('DRAFT_AWAITING_OWNER_RATIFICATION');
    expect(res.statusNote).toBe('待 Owner 逐项确认');
    expect(res.items).toHaveLength(3);
    expect(res.items[0]).toMatchObject({ actionId: '待机呼吸休闲', placement: 'slot', actionState: 'idle' });
    expect(res.items[1]).toMatchObject({ actionId: '三球抛接', placement: 'ambient', category: '玩', weight: 18 });
    // 非法槽位名不进视图（否则注册时会写进清单，契约不过）
    expect(res.items[2]?.actionState).toBeUndefined();
    expect(res.slots).toEqual([...PetActionStateSchema.options]);
  });
});

describe('IPC 通道装配', () => {
  it('八个通道一个不少', () => {
    registerPetActionIpc({
      userDataDir: dir,
      actionListPath: join(dir, 'action-list-v2.json'),
      builtinAssetsDir: join(dir, 'assets'),
    });
    const channels = (ipcMain.handle as unknown as { mock: { calls: string[][] } }).mock.calls.map((call) => call[0]);
    expect(channels.sort()).toEqual([
      'pet:action-catalog',
      'pet:action-clip-import',
      'pet:action-clip-rollback',
      'pet:action-clip-unregister',
      'pet:action-clips',
      'pet:action-pick-video',
      'pet:character-fork',
      'pet:preview-clip',
    ]);
  });
});
