/**
 * 目录聚合（ECO-04 · H §4 `EcosystemCatalog`）。
 *
 * 一个 `Source` 就是一个域适配器：它只知道怎么从自己的权威拿 `snapshot()`，
 * 不知道别的域存在。`EcosystemCatalog` 把它们拼起来，并做三件目录层该做的事：
 * ① 去重（同一 componentId 只留一份，先到的赢）；② 依赖解析（把 `resolved` 补上）；
 * ③ 冲突标注（`conflicts` 指向不存在的组件时如实保留，不静默删）。
 *
 * **没有写接口**——这是「状态只读」边界的代码化。任何启用/安装/卸载都必须
 * 回到各域权威自己的方法，目录层只负责「看见」。
 */
import type { EcosystemComponent } from '@workbench/shared-protocol';

/** 一个域的只读投影源 */
export interface EcosystemSource {
  /** 域标识，用于诊断与错误归因（`plugin` / `skill` / `mod` …） */
  readonly domain: string;
  /** 实时取当前投影；允许抛错——聚合时单域失败不应拖垮整个目录 */
  snapshot(): Promise<EcosystemComponent[]> | EcosystemComponent[];
}

/** 聚合结果：成功合并的条目 + 各域失败情况（UI 必须能显示「某域读不到」） */
export interface CatalogSnapshot {
  components: EcosystemComponent[];
  /** 单域失败留档：`domain` + 人读原因，绝不静默吞掉 */
  failures: Array<{ domain: string; error: string }>;
  /** 取快照的时间（ISO），供 UI 显示新鲜度 */
  at: string;
}

/**
 * 依赖解析：把每个组件 `dependencies[].resolved` 与 `componentId` 按在册情况补上。
 *
 * 只填「能不能找到」，**不**判断版本范围是否满足——版本比较属于 `InstallPlanner`
 * 的职责（ECO-10），目录层不预判。这样「依赖缺失」与「依赖版本不匹配」在 UI 上
 * 是两个不同的提示，用户才知道该去装东西还是该去升版本。
 */
export function resolveDependencies(
  components: readonly EcosystemComponent[],
): EcosystemComponent[] {
  const byId = new Map(components.map((c) => [c.componentId, c]));
  // 同名不同型的兜底：Skill 的 dependencies 是裸名字，没有类型信息
  const byName = new Map<string, EcosystemComponent>();
  for (const c of components) {
    // 同名时保留第一个——不稳定但确定；真实装配里同名冲突应由各域自己解决
    if (!byName.has(c.name)) byName.set(c.name, c);
  }

  return components.map((component) => {
    if (component.dependencies.length === 0) return component;
    return {
      ...component,
      dependencies: component.dependencies.map((dep) => {
        const target = dep.componentId === undefined
          ? byName.get(dep.name)
          : byId.get(dep.componentId);
        if (target === undefined) {
          // 解析不到：保留原始 name 与 resolved=false，不删也不猜
          return { ...dep, resolved: false };
        }
        return { ...dep, componentId: target.componentId, resolved: true };
      }),
    };
  });
}

/**
 * 冲突标注：`conflicts` 里指向不存在的组件时保留原文。
 *
 * **为什么不清理**：一个 pack 声明「与 X 冲突」但 X 没装，这条声明依然是有效信息——
 * 它告诉用户「将来装了 X 就会冲突」。删掉就等于丢掉了这个预警。
 * 但为了让 UI 能区分「真冲突」与「潜在冲突」，这里额外给出解析结果。
 */
export function describeConflicts(
  component: EcosystemComponent,
  all: readonly EcosystemComponent[],
): Array<{ componentId: string; present: boolean; displayName?: string }> {
  const byId = new Map(all.map((c) => [c.componentId, c]));
  return component.conflicts.map((id) => {
    const target = byId.get(id);
    return target === undefined
      ? { componentId: id, present: false }
      : { componentId: id, present: true, displayName: target.displayName };
  });
}

/** 目录：注册多个源，聚合时并行取、单域失败不拖垮整体 */
export class EcosystemCatalog {
  private readonly sources: EcosystemSource[] = [];

  register(source: EcosystemSource): this {
    // 同域重复注册视为装配错误——静默覆盖会让「为什么少了一个域的组件」极难排查
    if (this.sources.some((s) => s.domain === source.domain)) {
      throw new Error(`目录装配错误：域 "${source.domain}" 已注册（重复注册会静默覆盖前一份投影）`);
    }
    this.sources.push(source);
    return this;
  }

  domains(): string[] {
    return this.sources.map((s) => s.domain);
  }

  /**
   * 聚合快照。
   *
   * 单域抛错 → 记进 `failures` 并继续；**不**用空数组冒充「该域没有组件」，
   * 因为那会让 UI 显示「插件 0 个」而用户其实装了 5 个。
   */
  async snapshot(now: () => Date = () => new Date()): Promise<CatalogSnapshot> {
    const failures: Array<{ domain: string; error: string }> = [];
    const collected: EcosystemComponent[] = [];

    const results = await Promise.allSettled(
      this.sources.map(async (source) => ({ domain: source.domain, items: await source.snapshot() })),
    );

    for (let i = 0; i < results.length; i++) {
      const result = results[i]!;
      const domain = this.sources[i]!.domain;
      if (result.status === 'fulfilled') {
        collected.push(...result.value.items);
      } else {
        const error = result.reason instanceof Error ? result.reason.message : String(result.reason);
        failures.push({ domain, error });
      }
    }

    // 去重：同一 componentId 只留第一份（各域不该产生重复，但装配错误时不能炸）
    const seen = new Set<string>();
    const unique: EcosystemComponent[] = [];
    for (const component of collected) {
      if (seen.has(component.componentId)) continue;
      seen.add(component.componentId);
      unique.push(component);
    }

    return {
      components: resolveDependencies(unique),
      failures,
      at: now().toISOString(),
    };
  }
}
