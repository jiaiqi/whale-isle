/**
 * 能力包清单与依赖解析（ECO-17 · H §6）。
 *
 * **单点事实源是这里的 TS 常量**，而不是 I 工单原先设想的 JSON 文件：
 * 内置包与 `native-registry.ts` 的内置能力清单是同一性质（随软件分发、
 * 随代码审查），TS 常量能得到编译期检查——JSON 只能在运行时验证，
 * 而「清单里写错一个 componentId」恰恰是空壳包的根源，必须在编译期就拦住。
 * 用户/社区包走 JSON 的加载路径随 ECO-08（宿主装配）再开。
 *
 * **清单的诚实性约束**：这里每一个 `componentId` 都必须指向真实存在的组件——
 * 技能 ID 来自 ECO-05 的 10 个随包目录名、native 来自 ECO-04 的内置能力清单、
 * asset-pack 来自 ECO-06 的登记。解析器会对着目录快照逐个核对，
 * 缺什么就如实报什么，绝不把「清单里有」当成「装上了」。
 */
import {
  CapabilityPackManifestSchema,
  type CapabilityPackManifest,
  type EcosystemComponent,
  type VerificationLevel,
} from '@workbench/shared-protocol';
import { projectCapabilityPack } from './project';

// ───────────────────────────── 验证等级比较 ─────────────────────────────

const VERIFICATION_RANK: Record<VerificationLevel, number> = {
  none: 0,
  simulation: 1,
  'e2e-host': 2,
  'real-device': 3,
  'real-platform': 4,
};

/** a 是否达到 b 的等级（只升不降规则下的「满足」判定） */
export function meetsVerification(actual: VerificationLevel, required: VerificationLevel): boolean {
  return VERIFICATION_RANK[actual] >= VERIFICATION_RANK[required];
}

/** 取两个验证等级中较低的那个（pack 整体等级 = min(requires)） */
export function minVerification(a: VerificationLevel, b: VerificationLevel): VerificationLevel {
  return VERIFICATION_RANK[a] <= VERIFICATION_RANK[b] ? a : b;
}

// ───────────────────────────── Whale Stardew Pack（PACK 01） ─────────────────────────────

const SKILL_IDS = [
  'stardew-daily-rhythm',
  'stardew-end-of-day',
  'stardew-energy-budget',
  'stardew-farm-round',
  'stardew-festival-prep',
  'stardew-fishing-session',
  'stardew-gift-rotation',
  'stardew-inventory-flow',
  'stardew-mine-run',
  'stardew-quest-triage',
] as const;

/**
 * PACK 01：Whale Stardew · 星露谷智能能力包。
 *
 * 复用清单（全部已存在）：
 *   - ECO-04 的 7 个 native 能力（llm-planner / action-lock / guide-library /
 *     receipt-effect / strategy-notebook / failed-action-ledger / control-lease）
 *   - ECO-05 的 10 个经营 Skill
 *   - ECO-06 登记的 blue-whale-maid webm 资产包
 *   - 既有 adapter（GameAdapterRegistry 的 stardew）与两个游戏 Mod
 *
 * 可选缺口（如实列出，不冒充已存在）：
 *   - knowledge-host 已实现但真机未验（04A–D），列 optional
 *   - stardew-knowledge MCP 是 ECO-13 的缺口，**尚不存在**——列为 optional
 *     并在 hint 里写明工单号，UI 能显示「等 ECO-13」而不是「损坏」
 */
export const WHALE_STARDEW_PACK: CapabilityPackManifest = CapabilityPackManifestSchema.parse({
  id: 'whale-stardew',
  name: 'Whale Stardew · 星露谷智能能力包',
  version: '0.1.0',
  description: 'BWF 真机共玩 + 游戏数据 MCP + 经营 Skill + 原创像素化身 + 攻略与真实实践回执。把「AI 全自动玩星露谷」作为一组可发现、可检查依赖、可组合的组件交付。',
  license: 'original-owned',
  requires: [
    { componentId: 'adapter:whale:stardew', displayName: '星露谷适配器（BWF MCP 桥）', minVerification: 'simulation' },
    { componentId: 'game-mod:stardew:BlindWhaleFarmer', displayName: '盲鲸农夫 Mod（含本仓补丁）', minVerification: 'simulation' },
    { componentId: 'game-mod:stardew:WhaleIsleAvatar', displayName: '星露谷像素化身 Mod', minVerification: 'simulation' },
    { componentId: 'native:whale:llm-planner', displayName: 'LLM 全权自主规划器', minVerification: 'e2e-host' },
    { componentId: 'native:whale:action-lock', displayName: '动作互斥锁', minVerification: 'simulation' },
    { componentId: 'native:whale:guide-library', displayName: '攻略库（12 专题）', minVerification: 'simulation' },
    { componentId: 'native:whale:receipt-effect', displayName: '效果语义回执', minVerification: 'simulation' },
    { componentId: 'asset-pack:whale:bundled-blue-whale-maid-webm', displayName: '小鲸 WebM 动作资产包', hint: '素材缺失时先跑 pnpm sync:pet-packs' },
    ...SKILL_IDS.map((id) => ({
      componentId: `skill:whale:${id}`,
      displayName: '星露谷经营 Skill',
      minVerification: 'simulation' as const,
    })),
  ],
  optional: [
    {
      componentId: 'native:whale:knowledge-host',
      displayName: '知识宿主（Evidence Pack → 真实回执）',
      hint: 'V2-P4-04A–D 已实现，真实 Envoy 材料读取未验',
    },
    {
      componentId: 'mcp-server:whale:stardew-knowledge',
      displayName: '星露谷知识 MCP',
      hint: '尚未开工（ECO-13）：游戏数据结构化查询，缺它时 Skill 仍可工作',
    },
  ],
  conflicts: [],
  entrypoints: {
    navTab: 'stardew',
    skillIds: [...SKILL_IDS],
  },
});

// ───────────────────────────── Whale Knowledge Pack（PACK 02） ─────────────────────────────

/**
 * PACK 02：Whale Knowledge · 知识学习能力包。
 *
 * requires 只放**真实存在**的（knowledge-host 已实现 04A–D、memory-graph 已 DONE）。
 * 已知缺口如实列 optional 并标注工单：video-understanding（ECO-21 BLOCKED）、
 * ASR（ECO-22 BLOCKED）、真实 Envoy 是 owner 自装的外部进程；两个知识 Skill 已随 ECO-14 交付。
 * 不冒充「材料学习链路已可用」——在真实 Envoy + owner 材料就位前，
 * 本包整体等级由 knowledge-host 的 e2e-host 决定。
 */
export const WHALE_KNOWLEDGE_PACK: CapabilityPackManifest = CapabilityPackManifestSchema.parse({
  id: 'whale-knowledge',
  name: 'Whale Knowledge · 知识学习能力包',
  version: '0.1.0',
  description: 'Envoy 材料学习 + 证据化知识 + MemoryGraph 与实际经验成长。把「看材料 → 证据提取 → 游戏适用性核验 → 心得沉淀」作为一组可检查依赖的组件交付。',
  license: 'original-owned',
  requires: [
    { componentId: 'native:whale:knowledge-host', displayName: '知识宿主（Evidence Pack → 真实回执）', minVerification: 'e2e-host' },
    { componentId: 'native:whale:memory-graph', displayName: '记忆图谱（五类记忆 + 情绪半衰期）', minVerification: 'e2e-host' },
    { componentId: 'native:whale:strategy-notebook', displayName: '心得本（置信度演进 + 复盘）', minVerification: 'simulation' },
  ],
  optional: [
    { componentId: 'mcp-server:external:envoy', displayName: 'Envoy 外部知识源（MCP 进程）', hint: '可选（Apache-2.0 外部引擎）：本地解析器已覆盖 .md/.txt/.pdf；Envoy 仅在需要更多格式/OCR 时安装，未装不影响导入' },
    { componentId: 'mcp-server:whale:video-understanding', displayName: '视频分镜理解 MCP', hint: '已实现最小工具面（ECO-21）：ffprobe/ffmpeg 等间隔抽帧 + VISION_STORYBOARD 逐帧描述；需本机 ffmpeg 与视觉槽绑定，缺任一如实 ok:false；切点检测待后续' },
    { componentId: 'mcp-server:whale:asr', displayName: '语音转写 MCP', hint: '已实现最小工具面（ECO-22）：本地 whisper.cpp 转写（16k wav → segments+原话，不上传）；需 whisper-cli 与模型权重（~/WhaleIsle/models/whisper），缺任一如实 ok:false' },
    { componentId: 'skill:whale:knowledge-import', displayName: '知识导入 Skill', hint: '随包注入（ECO-14 已交付，未启用时按可选缺失处理）' },
    { componentId: 'skill:whale:knowledge-review', displayName: '知识复盘 Skill', hint: '随包注入（ECO-14 已交付）' },
  ],
  conflicts: [],
  entrypoints: { navTab: 'stardew' },
});

// ───────────────────────────── Whale Companion Pack（PACK 03） ─────────────────────────────

/**
 * PACK 03：Whale Companion · 角色陪伴能力包。
 *
 * 复用度最高的一包：渲染三件套 / 语音运行时 / 角色核心 / 记忆图谱 /
 * 五个随包素材包全部真实存在且真机在用。requires 全 present 时整包等级 =
 * e2e-host（桌宠渲染有真机观感但「自主生活编排」L1 未完成，不虚标 real-device——
 * 渲染件本身是 real-device，组合按最小值走）。
 */
export const WHALE_COMPANION_PACK: CapabilityPackManifest = CapabilityPackManifestSchema.parse({
  id: 'whale-companion',
  name: 'Whale Companion · 角色陪伴能力包',
  version: '0.1.0',
  description: '桌宠交互 + 动作资产 + 原创形象 + MiMo 候选音色 + 人格连续性 + 关系记忆 + 自主生活。把「桌宠作为持续生命体」的完整链路组合成一个包。',
  license: 'original-owned',
  requires: [
    { componentId: 'native:whale:character-core', displayName: '角色核心（12 域身份）', minVerification: 'e2e-host' },
    { componentId: 'native:whale:life-runtime', displayName: '生活运行时（活动仲裁/日程/预算）', minVerification: 'e2e-host' },
    { componentId: 'native:whale:memory-graph', displayName: '关系记忆图谱', minVerification: 'e2e-host' },
    { componentId: 'native:whale:webm-renderer', displayName: 'WebM 双视频交叉淡入', minVerification: 'e2e-host' },
    { componentId: 'native:whale:spritesheet-renderer', displayName: '精灵图渲染器（九角色）', minVerification: 'e2e-host' },
    { componentId: 'native:whale:pose-resolver', displayName: '姿态解析（pose-skin/情绪/节日）', minVerification: 'e2e-host' },
    { componentId: 'native:whale:voice-runtime', displayName: '语音运行时（锁 + 播放回执 + MiMo 候选）', minVerification: 'e2e-host' },
    { componentId: 'asset-pack:whale:bundled-blue-whale-maid-webm', displayName: '小鲸 WebM 动作资产包', hint: '素材缺失时先跑 pnpm sync:pet-packs' },
    { componentId: 'asset-pack:whale:bundled-aboutme-pets', displayName: 'aboutme 九角色精灵图包' },
    { componentId: 'asset-pack:whale:bundled-crosspet', displayName: 'CrossPet 角色与皮肤包' },
    { componentId: 'asset-pack:whale:bundled-notebook-fonts', displayName: '手写笔记本字体包' },
    { componentId: 'asset-pack:whale:bundled-voice-xiaojing', displayName: '小鲸原创音色样本' },
  ],
  optional: [
    { componentId: 'native:whale:ambient-action', displayName: '氛围动作放行（动作池契约）', hint: 'ECO-15 未开工：桌宠在无指令时段的自主小动作' },
    { componentId: 'skill:whale:companion-manners', displayName: '陪伴礼仪 Skill', hint: 'ECO-14 后续批次：陪伴类 Skill 目前未建' },
    { componentId: 'adapter:whale:work-follow', displayName: 'Agent 工作伴随适配器', hint: 'work-follow-host 已实现但未进目录投影（后续接入）' },
  ],
  conflicts: [],
  entrypoints: { navTab: 'pet' },
});

/** 首批内置包（ECO-17 PACK 01 + ECO-18/19 PACK 02/03） */
export const BUILT_IN_PACKS: readonly CapabilityPackManifest[] = [
  WHALE_STARDEW_PACK,
  WHALE_KNOWLEDGE_PACK,
  WHALE_COMPANION_PACK,
];

// ───────────────────────────── 依赖解析 ─────────────────────────────

/** 单个依赖的解析结果：在不在、等级够不够，缺失时带 hint */
export interface PackRequirementResolution {
  componentId: string;
  displayName: string;
  /** 目录里找得到该组件 */
  present: boolean;
  meetsVerification: boolean;
  /** present=false 或等级不足时的补救提示 */
  hint?: string;
}

/** pack 解析结果：ready / incomplete 只有两态，缺口全部列在 gaps 里 */
export interface PackResolution {
  packId: string;
  displayName: string;
  /** ready = 所有 requires 在册且验证等级达标、无在册冲突；其余一律 incomplete */
  status: 'ready' | 'incomplete';
  required: PackRequirementResolution[];
  optional: PackRequirementResolution[];
  /**
   * pack 整体验证等级 = **在册 requires 验证等级的最小值**。
   * 有任何 requires 缺失时为 `none`——「缺一件的包」不能继承其余件的等级，
   * 否则 UI 会把缺了核心件的包渲染成「已验证可用」。
   */
  verification: VerificationLevel;
  gaps: Array<{ kind: 'missing' | 'verification' | 'conflict'; componentId: string; detail: string }>;
}

/**
 * 解析一个 pack 对当前目录快照的可用性。
 *
 * 纯函数、不 IO：组件列表由调用方从 `EcosystemCatalog.snapshot()` 拿。
 * 「冲突」只看**在册**组件——清单里声明的冲突对象没装时不算冲突，
 * 但 `describePackConflicts` 会把它作为潜在冲突留给 UI。
 */
export function resolveCapabilityPack(
  pack: CapabilityPackManifest,
  components: readonly EcosystemComponent[],
): PackResolution {
  const byId = new Map(components.map((c) => [c.componentId, c]));

  const resolveOne = (req: { componentId: string; displayName?: string; minVerification?: VerificationLevel; hint?: string }): PackRequirementResolution => {
    const component = byId.get(req.componentId);
    if (component === undefined) {
      return {
        componentId: req.componentId,
        displayName: req.displayName ?? req.componentId,
        present: false,
        meetsVerification: false,
        ...(req.hint === undefined ? {} : { hint: req.hint }),
      };
    }
    const meets = req.minVerification === undefined
      ? true
      : meetsVerification(component.verification.level, req.minVerification);
    return {
      componentId: req.componentId,
      displayName: (req.displayName !== undefined && req.displayName !== '') ? req.displayName : component.displayName,
      present: true,
      meetsVerification: meets,
      ...(req.hint === undefined ? {} : { hint: req.hint }),
    };
  };

  const required = pack.requires.map(resolveOne);
  const optional = pack.optional.map(resolveOne);
  // 解析结果（PackRequirementResolution）不带 minVerification 字段，
  // 报「等级不足」明细时要回查原始清单
  const minByComponentId = new Map(pack.requires.map((r) => [r.componentId, r.minVerification]));

  const gaps: PackResolution['gaps'] = [];
  for (const req of required) {
    if (!req.present) {
      gaps.push({
        kind: 'missing',
        componentId: req.componentId,
        detail: req.hint ?? '组件未在册（该域可能尚未装配进目录）',
      });
    } else if (!req.meetsVerification) {
      const actual = byId.get(req.componentId)!.verification.level;
      const requiredLevel = minByComponentId.get(req.componentId);
      gaps.push({
        kind: 'verification',
        componentId: req.componentId,
        detail: `验证等级不足：实际 ${actual}，要求 ${requiredLevel ?? '（未声明）'}`,
      });
    }
  }
  for (const conflictId of pack.conflicts) {
    const present = byId.has(conflictId);
    if (present) {
      gaps.push({ kind: 'conflict', componentId: conflictId, detail: `与本包声明的冲突组件同时在册` });
    }
  }

  // 整体验证等级：全部 requires 在册才取最小值；缺一件就是 none
  let verification: VerificationLevel = 'none';
  if (gaps.every((g) => g.kind !== 'missing')) {
    verification = 'real-platform';
    for (const req of required) {
      verification = minVerification(verification, byId.get(req.componentId)!.verification.level);
    }
  }

  return {
    packId: pack.id,
    displayName: pack.name,
    status: gaps.length === 0 ? 'ready' : 'incomplete',
    required,
    optional,
    verification,
    gaps,
  };
}

/** 把 pack 本身也投影成目录组件（`capability-pack:whale:<id>`），供生态中心列出 */
export function packComponent(pack: CapabilityPackManifest, resolution: PackResolution): EcosystemComponent {
  return projectCapabilityPack({
    namespace: 'whale',
    id: pack.id,
    name: pack.name,
    version: pack.version,
    description: pack.description,
    requires: pack.requires.map((r) => r.componentId),
    optionalCount: pack.optional.length,
    entrypoints: pack.entrypoints,
    status: resolution.status,
    verification: { level: resolution.verification },
  });
}

/**
 * 解析全部内置包（宿主装配用的一步式入口）。
 *
 * 返回解析结果与 pack 自身的目录条目——UI 一个列表就能同时显示
 * 「包可用性」与「包作为组件的身份」。
 */
export function resolveBuiltInPacks(components: readonly EcosystemComponent[]): Array<{
  manifest: CapabilityPackManifest;
  resolution: PackResolution;
  component: EcosystemComponent;
}> {
  return BUILT_IN_PACKS.map((manifest) => {
    const resolution = resolveCapabilityPack(manifest, components);
    return { manifest, resolution, component: packComponent(manifest, resolution) };
  });
}
