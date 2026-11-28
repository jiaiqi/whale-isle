/**
 * ECO-04 门禁：组件身份派生（H §2「身份只编不造」）。
 *
 * 关键不变量：**同三元组永远同一个 id，重启不变**——这是「任意组件 componentId 稳定」
 * 验收条的代码化。另外两条边界必须炸在构造期而不是留到 UI：
 * 空片段（不同组件撞成同一键）与含冒号片段（破坏三段式解析）。
 */
import { describe, expect, it } from 'vitest';
import { deriveComponentId, normalizeNameSegment, parseComponentId } from './identity';

describe('deriveComponentId', () => {
  it('产出三段式 id，与设计文档示例逐字一致', () => {
    expect(deriveComponentId({ componentType: 'plugin', namespace: 'builtin', name: 'pet-stage' }))
      .toBe('plugin:builtin:pet-stage');
    expect(deriveComponentId({ componentType: 'game-mod', namespace: 'stardew', name: 'BlindWhaleFarmer' }))
      .toBe('game-mod:stardew:BlindWhaleFarmer');
    expect(deriveComponentId({ componentType: 'native', namespace: 'whale', name: 'llm-planner' }))
      .toBe('native:whale:llm-planner');
    expect(deriveComponentId({ componentType: 'asset-pack', namespace: 'whale', name: 'pixel-avatar' }))
      .toBe('asset-pack:whale:pixel-avatar');
  });

  it('幂等：同一三元组反复调用结果不变（重启后 id 稳定的前提）', () => {
    const input = { componentType: 'skill' as const, namespace: 'whale', name: 'stardew-farming' };
    const first = deriveComponentId(input);
    for (let i = 0; i < 100; i++) expect(deriveComponentId(input)).toBe(first);
  });

  it('不同三元组必得不同 id（类型/命名空间/名称任一不同）', () => {
    const base = { componentType: 'native' as const, namespace: 'whale', name: 'x' };
    const ids = new Set([
      deriveComponentId(base),
      deriveComponentId({ ...base, componentType: 'plugin' }),
      deriveComponentId({ ...base, namespace: 'builtin' }),
      deriveComponentId({ ...base, name: 'y' }),
    ]);
    expect(ids.size).toBe(4);
  });

  it('空片段抛错——否则两个不同组件会撞成同一个键', () => {
    expect(() => deriveComponentId({ componentType: 'native', namespace: '', name: 'x' })).toThrow(/namespace 不能为空/);
    expect(() => deriveComponentId({ componentType: 'native', namespace: 'whale', name: '   ' })).toThrow(/name 不能为空/);
  });

  it('含冒号的片段抛错——否则三段式解析会得到四段', () => {
    expect(() => deriveComponentId({ componentType: 'native', namespace: 'whale', name: 'a:b' })).toThrow(/不能含冒号/);
  });
});

describe('parseComponentId', () => {
  it('合法 id 解析回三元组（与 deriveComponentId 互逆）', () => {
    const id = deriveComponentId({ componentType: 'provider', namespace: 'whale', name: 'mimo-tts' });
    expect(parseComponentId(id)).toEqual({ componentType: 'provider', namespace: 'whale', name: 'mimo-tts' });
  });

  it('格式不合法返回 null 而不是抛错（用于校验用户输入与历史数据）', () => {
    expect(parseComponentId('')).toBeNull();
    expect(parseComponentId('native:whale')).toBeNull();
    expect(parseComponentId('native:whale:a:b')).toBeNull();
    expect(parseComponentId('unknown-type:whale:x')).toBeNull();
    expect(parseComponentId('native::x')).toBeNull();
  });

  it('十类组件类型全部可解析', () => {
    const types = [
      'native', 'plugin', 'mcp-server', 'skill', 'game-mod',
      'provider', 'adapter', 'asset-pack', 'capability-pack', 'workflow',
    ] as const;
    for (const componentType of types) {
      const id = deriveComponentId({ componentType, namespace: 'whale', name: 'x' });
      expect(parseComponentId(id)?.componentType).toBe(componentType);
    }
  });
});

describe('normalizeNameSegment', () => {
  it('去冒号、折叠空白，但不改大小写、不删中文', () => {
    expect(normalizeNameSegment('a:b')).toBe('a-b');
    expect(normalizeNameSegment('  小 鲸  ')).toBe('小-鲸');
    // BlindWhaleFarmer 必须原样保留——擅自小写会与磁盘上的 Mod 目录名对不上
    expect(normalizeNameSegment('BlindWhaleFarmer')).toBe('BlindWhaleFarmer');
  });

  it('归一后的片段能安全进 componentId', () => {
    const name = normalizeNameSegment('my: weird  name');
    expect(() => deriveComponentId({ componentType: 'plugin', namespace: 'user', name })).not.toThrow();
  });
});
