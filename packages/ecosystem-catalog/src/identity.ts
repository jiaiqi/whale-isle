/**
 * 组件身份派生（ECO-04 · H §2「身份只编不造」）。
 *
 * 目录层不发明 id，也不改写各域原有 id——它只把 `(类型, 命名空间, 名称)`
 * 确定性地拼成 `componentId`。同三元组永远得同一个 id，重启不变；
 * 各域自己的 id 原样留在各自 manifest 里，目录层只做映射。
 *
 * 纯函数、无 IO、无 Electron 依赖——目录层整体可以在 Node 里直接单测。
 */
import type { EcosystemComponentType } from '@workbench/shared-protocol';

/**
 * 派生 `componentId`：`${type}:${namespace}:${name}`。
 *
 * 例：`plugin:builtin:pet-stage`、`mod:stardew:BlindWhaleFarmer`、
 * `native:whale:llm-planner`、`asset-pack:whale:pixel-avatar`。
 *
 * **为什么用冒号而不是斜杠或点**：冒号在现有 id 里从未出现过（各域用 `-`、`.`、`_`），
 * 所以 `componentId.split(':')` 永远恰好三段，解析无歧义；斜杠会被误当路径分隔，
 * 点则与版本号/文件后缀混淆。
 *
 * @throws 三元组任一为空时抛错——空 id 会让两个不同组件撞成同一个键，
 *         这种错误必须在构造期炸掉，不能留到 UI 里变成「两个卡片互相覆盖」。
 */
export function deriveComponentId(input: {
  componentType: EcosystemComponentType;
  namespace: string;
  name: string;
}): string {
  const { componentType, namespace, name } = input;
  for (const [field, value] of [['componentType', componentType], ['namespace', namespace], ['name', name]] as const) {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new Error(`组件身份派生失败：${field} 不能为空（否则不同组件会撞成同一个 componentId）`);
    }
    if (value.includes(':')) {
      throw new Error(`组件身份派生失败：${field} 不能含冒号（"${value}"），会破坏三段式解析`);
    }
  }
  return `${componentType}:${namespace}:${name}`;
}

/** 解析 `componentId`；格式不合法返回 `null`（不抛错——用于校验用户输入与历史数据） */
export function parseComponentId(componentId: string): {
  componentType: EcosystemComponentType;
  namespace: string;
  name: string;
} | null {
  const parts = componentId.split(':');
  if (parts.length !== 3) return null;
  const [componentType, namespace, name] = parts as [string, string, string];
  if (componentType === '' || namespace === '' || name === '') return null;
  if (!COMPONENT_TYPES.has(componentType)) return null;
  return { componentType: componentType as EcosystemComponentType, namespace, name };
}

const COMPONENT_TYPES = new Set<string>([
  'native', 'plugin', 'mcp-server', 'skill', 'game-mod',
  'provider', 'adapter', 'asset-pack', 'capability-pack', 'workflow',
]);

/**
 * 归一化名称片段，使其可安全进入 `componentId`。
 *
 * 只做两件必要的事：① 去掉冒号（会破坏三段式）；② 折叠空白为 `-`。
 * **不做**大小写转换、不删中文、不去标点——`BlindWhaleFarmer` 与
 * `BlindWhaleFarmer` 必须是同一个 id，而擅自小写会让已有的 Mod 名对不上磁盘文件名。
 */
export function normalizeNameSegment(raw: string): string {
  return raw.trim().replace(/:/g, '-').replace(/\s+/g, '-');
}
