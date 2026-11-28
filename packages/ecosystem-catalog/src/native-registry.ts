/**
 * 内置能力清单（ECO-04 · H §5 `native` 行）。
 *
 * 这份常量是「鲸屿自己有什么」的**单点事实源**。每一条都必须能指向真实存在的
 * 模块与工单，且 `verification.level` 不得高于 `docs/v2/evidence/` 里的实际证据。
 *
 * 维护规则（比照 AGENTS §2.4 文档同步铁律）：
 *   1. 新增 native 能力 → 同时补一条 `providedCapabilities` 与 `verification`；
 *   2. 证据升级（如真机通过）→ 只改 `verification`，**只升不降**；
 *   3. 能力退役 → 从本表删除，并在 CHANGELOG 写明，不保留僵尸条目。
 *
 * 这里的 `verification` 是 2026-11-28 的保守取值：凡是「代码+单测+门禁」有、
 * 真机未跑完的，最高 `e2e-host`；`llm-planner` 相关的两季真机验收虽已达成
 * 秋 1 目标，但物理 F7 / Windows 未验，仍留 `e2e-host` 不放 `real-device`。
 */
import type { ComponentVerification, EcosystemComponent } from '@workbench/shared-protocol';
import { projectNative, type NativeCapabilityInput } from './project';

const AT = '2026-11-28';

/** 验证等级的简写：避免每条重复写 `{ level, at, note }` */
const v = (level: ComponentVerification['level'], note: string): ComponentVerification =>
  ({ level, at: AT, note });

/** 内置能力定义（去掉 namespace 与投影无关的字段） */
type NativeDef = Omit<NativeCapabilityInput, 'namespace'>;

const NATIVE_CAPABILITIES: readonly NativeDef[] = [
  // ───────── 角色与身份 ─────────
  {
    name: 'character-core',
    displayName: '角色核心（12 域）',
    version: '1.0.0',
    description: 'Identity / Personality / Preferences / Emotion / Motivation / Goals / Commitments / Relationships / Memory / Voice / Embodiment / Activity',
    providedCapabilities: [{ kind: 'extension', id: 'character.identity' }, { kind: 'extension', id: 'character.personality' }],
    verification: v('e2e-host', 'REQ-CHAR-01；character-core 92.33% 分支；v2-kernel.e2e 实测切模型保身份'),
  },
  {
    name: 'life-runtime',
    displayName: '生活运行时',
    version: '1.0.0',
    description: '自主活动仲裁、目标、兴趣、日程、注意力、承诺与预算',
    providedCapabilities: [{ kind: 'extension', id: 'life.schedule' }, { kind: 'extension', id: 'life.budget' }],
    verification: v('e2e-host', 'REQ-LIFE-01 PARTIAL；活动仲裁与急停同步已过 E2E，社区 L1 与自主开播未做'),
  },
  {
    name: 'memory-graph',
    displayName: '记忆图谱',
    version: '1.0.0',
    description: '五类记忆 + 情绪半衰期加权 + 模糊印象归纳 + 级联真删除',
    providedCapabilities: [{ kind: 'extension', id: 'memory.retrieve' }, { kind: 'extension', id: 'memory.consolidate' }],
    verification: v('e2e-host', 'REQ-MEM-01 DONE；v2MemoryConsolidate 已过 Electron 45 E2E'),
  },
  {
    name: 'persona-brain',
    displayName: '人格大脑',
    version: '1.0.0',
    description: '雷区拦截、饭碗扣费、<think> 拆分、人格 Prompt 装配',
    providedCapabilities: [{ kind: 'extension', id: 'persona.reflex' }],
    verification: v('simulation', 'Gate 3 核心逻辑包分支 ≥90%；真机听感与破防观感待人工'),
  },

  // ───────── 游戏 ─────────
  {
    name: 'llm-planner',
    displayName: 'LLM 全权自主规划器',
    version: '1.0.0',
    description: '晨间自拟计划 + 步中修订 + 攻略索引 + 心得本 + 每晚复盘；LLM 不可用时安全暂停而非静默降级',
    providedCapabilities: [{ kind: 'action', id: 'game.decide' }],
    verification: v('e2e-host', 'REQ-GAME-01；两季真机达秋1但物理 F7/Windows 未验，按 VERIFY 口径留 e2e-host'),
  },
  {
    name: 'action-lock',
    displayName: '动作互斥锁',
    version: '1.0.0',
    description: '单动作在飞互斥、长动作分层超时、超时不重发语义',
    providedCapabilities: [{ kind: 'action', id: 'game.action.execute' }],
    verification: v('e2e-host', 'REQ-GAME-02；ActionLock 单测 + Electron E2E 过期指令拒绝'),
  },
  {
    name: 'receipt-effect',
    displayName: '效果语义回执',
    version: '1.0.0',
    description: 'status 三态与 effect 五值并列：区分「调用成功」与「真实状态有变化」',
    providedCapabilities: [{ kind: 'extension', id: 'game.receipt.effect' }],
    verification: v('simulation', 'ECO-01；receipt-effect.ts 覆盖率 100%，真机一整游戏日待验'),
  },
  {
    name: 'control-lease',
    displayName: '控制权租约',
    version: '1.0.0',
    description: 'Stop/Pause/Takeover 真实生效、会话与世代隔离、过期指令拒绝',
    providedCapabilities: [{ kind: 'action', id: 'game.control.lease' }],
    verification: v('e2e-host', 'REQ-GAME-02；物理 F7 与真机动作中断待验'),
  },
  {
    name: 'guide-library',
    displayName: '攻略库',
    version: '1.0.0',
    description: '12 专题攻略切块检索、read_guide 伪工具、来源与版本兼容评估',
    providedCapabilities: [{ kind: 'tool', id: 'guide.read' }],
    verification: v('e2e-host', 'REQ-GAME-03；guide-library 100% 语句覆盖，真实多日实玩校验待验'),
  },
  {
    name: 'strategy-notebook',
    displayName: '心得本',
    version: '1.0.0',
    description: '实玩置信度演进、反例记录、跨日保留、每晚幂等复盘',
    providedCapabilities: [{ kind: 'extension', id: 'notebook.insight' }],
    verification: v('e2e-host', 'strategy-notebook 98.91% 语句；跨日效果需载入新构建观察'),
  },
  {
    name: 'failed-action-ledger',
    displayName: '跨日失败动作账本',
    version: '1.0.0',
    description: '按「工具+关键参数」签名跨日累计，只陈述事实不指定玩法',
    providedCapabilities: [{ kind: 'extension', id: 'notebook.failure-ledger' }],
    verification: v('simulation', '账本 9/9 + planner 集成 40/40；真实跨日效果待观察'),
  },
  {
    name: 'knowledge-host',
    displayName: '知识宿主',
    version: '1.0.0',
    description: 'Evidence Pack → 候选知识 → 真实 get_state 适用性 → 三态回执落库',
    providedCapabilities: [{ kind: 'tool', id: 'knowledge.import' }, { kind: 'tool', id: 'knowledge.execute' }],
    verification: v('e2e-host', 'V2-P4-04A–D；真实 Envoy 与 owner 材料读取未验'),
  },

  // ───────── 桌宠与表演 ─────────
  {
    name: 'webm-renderer',
    displayName: 'WebM 双视频交叉淡入',
    version: '1.0.0',
    description: 'VP9-Alpha 双 <video> 交叉淡入；DEV 素材自动挂水印',
    providedCapabilities: [{ kind: 'asset-kind', id: 'pet-render.webm' }],
    verification: v('e2e-host', '30fps 限制待补；真机观感已抽验'),
  },
  {
    name: 'spritesheet-renderer',
    displayName: '精灵图渲染器',
    version: '1.0.0',
    description: '九角色运行时导入、动作原声 duck、DEV_ONLY 强制水印',
    providedCapabilities: [{ kind: 'asset-kind', id: 'pet-render.spritesheet' }],
    verification: v('e2e-host', '九包真实音画待补'),
  },
  {
    name: 'pose-resolver',
    displayName: '姿态解析',
    version: '1.0.0',
    description: 'pose-skin 分层合成、情绪映射、节日外观、动作效果',
    providedCapabilities: [{ kind: 'asset-kind', id: 'pet-render.pose' }],
    verification: v('e2e-host', 'pose-skin / emotion-map / festivals 单测覆盖'),
  },
  {
    name: 'ambient-action',
    displayName: '氛围动作放行门',
    version: '1.0.0',
    description: '动作池契约 + 放行纯函数：只做前置校验（睡眠/剧本/冷却/安静窗），绝不选择播什么——AI-first 红线',
    providedCapabilities: [{ kind: 'extension', id: 'pet.ambient.gate' }],
    verification: v('e2e-host', 'ambient-gate.spec 14/14；真机氛围观感并入核验清单 A 节'),
  },
  {
    name: 'voice-runtime',
    displayName: '语音运行时',
    version: '1.0.0',
    description: '语音锁 TTL、真实播放回执、MiMo 候选 + 两家稳定商业 TTS 兜底',
    providedCapabilities: [{ kind: 'extension', id: 'voice.speak' }, { kind: 'extension', id: 'voice.lease' }],
    verification: v('e2e-host', '异步 TTS 失败角标待补；Windows 语音未适配'),
  },

  // ───────── 平台与治理 ─────────
  {
    name: 'runtime-core',
    displayName: 'V2 微内核',
    version: '1.0.0',
    description: 'Typed 事件总线、分级脱敏日志、配置与凭据、急停',
    providedCapabilities: [{ kind: 'extension', id: 'kernel.event-bus' }, { kind: 'extension', id: 'kernel.estop' }],
    verification: v('e2e-host', 'REQ-CORE-01 DONE；runtime-core 90.25% 分支'),
  },
  {
    name: 'model-gateway',
    displayName: '模型网关',
    version: '1.0.0',
    description: '供应商预设、两步式配置、粘性路由、Token 饭碗与额度探针',
    providedCapabilities: [{ kind: 'extension', id: 'model.route' }, { kind: 'tool', id: 'model.probe' }],
    verification: v('e2e-host', 'gateway 31 用例；真实 Key 全量供应商实测待补'),
  },
  {
    name: 'plugin-kit',
    displayName: '插件套件',
    version: '1.0.0',
    description: 'PolicyBroker、IsolatedPluginRunner（Worker + 堆限制 + 超时终止）、Skill 扫描',
    providedCapabilities: [{ kind: 'extension', id: 'plugin.sandbox' }],
    verification: v('simulation', 'Worker 隔离非 OS 级沙箱：插件仍可 import node:fs/child_process/net'),
  },
  {
    name: 'live-stream-hub',
    displayName: '直播中枢',
    version: '1.0.0',
    description: '事件归一、P0/P1/P2 抢占、同观众弹幕合并、常客记仇账本',
    providedCapabilities: [{ kind: 'extension', id: 'live.event-hub' }],
    verification: v('simulation', 'Gate 4 只是测试内组合；未接 desktop-host 生产收流路径'),
  },
  {
    name: 'agent-harness',
    displayName: 'Agent 协作 Harness',
    version: '1.0.0',
    description: 'ACP / cli-exec / MCP 三种协议、多 Agent 任务交接与审批',
    providedCapabilities: [{ kind: 'extension', id: 'harness.acp' }],
    verification: v('simulation', '8 家 CLI 钩子安装与自检已过；多 Agent 真实任务编排待补'),
  },
];

/**
 * 投影成目录条目。
 *
 * `namespace` 统一用 `whale`——这些是鲸屿自研、随软件分发的内置能力，
 * 与 `builtin`（框架级、非鲸屿特有）和 `community`（第三方）区分开。
 */
export function nativeComponents(): EcosystemComponent[] {
  return NATIVE_CAPABILITIES.map((def) => projectNative({ ...def, namespace: 'whale' }));
}

/** 供测试与诊断：内置能力名清单（不含投影开销） */
export function nativeCapabilityNames(): string[] {
  return NATIVE_CAPABILITIES.map((def) => def.name);
}

/** 单个源：把内置能力清单包成 `EcosystemSource` */
export function nativeSource(): { domain: string; snapshot: () => EcosystemComponent[] } {
  return { domain: 'native', snapshot: () => nativeComponents() };
}
