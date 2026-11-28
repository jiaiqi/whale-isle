/**
 * 安装编排（ECO-10 · H §7.1）。
 *
 * 三块同文件（守住单工单 ≤8 业务文件预算）：
 *   1. `planPackInstall` —— 把 pack 的依赖解析结果展开成**可执行的步骤序列**；
 *   2. `stagedWrite` —— 写引擎（R4）：`校验 → 首写备份 → stage(create_new) → 重读比对 → rename`；
 *   3. `probeHealth` —— 探针四态（借鉴 tmodloader-mcp 心跳，语义换成鲸屿口径）。
 *
 * 不夺权边界在安装语境下的含义：规划器只产出「步骤」与「journal 逆操作」，
 * 真正执行由各域权威完成（SkillHost.enable / AssetRegistry 登记 / …）；
 * 目录层绝不直接写各域的内部状态——唯一由目录层亲手写的文件走 `stagedWrite`。
 */
import { createHash } from 'node:crypto';

// ───────────────────────────── 1. 安装规划 ─────────────────────────────

/** 一步可执行动作的种类。`manual` 表示目录层无法代办，必须人/其他工单补齐 */
export type InstallActionKind =
  | 'already-satisfied'
  | 'activate-skill'
  | 'register-asset'
  | 'stage-write'
  | 'manual';

export interface InstallStep {
  componentId: string;
  displayName: string;
  kind: InstallActionKind;
  /** 人读说明：UI 逐步展示 + journal 落库 */
  detail: string;
  /** 目录层可直接执行（activate-skill / register-asset）；manual 步骤 false */
  executable: boolean;
  /** stage-write 的负载（内容与目标路径）；其余 kind 无 */
  write?: { targetPath: string; content: Buffer; expectedCurrentSha256?: string };
  /** 执行失败时逆操作描述（journal inverse_json）；already-satisfied 无逆操作 */
  inverse?: { describe: string };
}

export interface InstallPlan {
  packId: string;
  status: 'ready' | 'blocked';
  /** blocked 时永不执行——存在不可代办的必需缺失 */
  steps: InstallStep[];
  /** 阻塞原因（manual 缺失清单） */
  blockers: Array<{ componentId: string; detail: string }>;
}

/** 规划器的动作回调：判定某组件是否可由目录层代办 */
export interface PlanActions {
  /** 组件是否为 Skill 域（可 activate） */
  isSkill: (componentId: string) => boolean;
  /** 组件是否为 asset-pack 域（可登记/校验） */
  isAsset: (componentId: string) => boolean;
  /** Skill 当前是否已启用（避免重复执行） */
  skillEnabled: (componentId: string) => boolean;
}

/**
 * 把 pack 的解析结果展开成步骤。
 *
 * 关键判定（H §6.3 + R7）：
 *   - **manual 缺失是 blocker**——目录层不能代办（如 game-mod 需要 SMAPI 真机、
 *     mcp-server 未立项），整包标 `blocked`，永不半装：宁可明确失败，不留「装了一半」。
 *   - 已 present 且等级达标的 → `already-satisfied`（journal 留痕但不执行）。
 *   - Skill 在册但未启用 → `activate-skill`；asset 在册 → `already-satisfied`
 *     （登记在启动时已做，这里不重复）。
 */
export function planPackInstall(
  packId: string,
  resolution: {
    status: 'ready' | 'incomplete';
    required: Array<{ componentId: string; displayName: string; present: boolean; meetsVerification: boolean; hint?: string }>;
  },
  actions: PlanActions,
): InstallPlan {
  const steps: InstallStep[] = [];
  const blockers: InstallPlan['blockers'] = [];

  for (const req of resolution.required) {
    // 在册 Skill 且未启用 → activate（先于 already-satisfied 判定：present+达标 ≠ 已生效）
    if (req.present && req.meetsVerification && actions.isSkill(req.componentId) && !actions.skillEnabled(req.componentId)) {
      steps.push({
        componentId: req.componentId,
        displayName: req.displayName,
        kind: 'activate-skill',
        detail: '启用随包 Skill（在册但未启用）',
        executable: true,
        inverse: { describe: `disable ${req.componentId}` },
      });
      continue;
    }
    if (req.present && req.meetsVerification) {
      steps.push({
        componentId: req.componentId,
        displayName: req.displayName,
        kind: 'already-satisfied',
        detail: '已在册且验证等级达标，无需动作',
        executable: false,
      });
      continue;
    }
    if (!req.present) {
      // 未在册：按域判断能不能代办
      if (actions.isAsset(req.componentId)) {
        steps.push({
          componentId: req.componentId,
          displayName: req.displayName,
          kind: 'manual',
          detail: req.hint ?? '随包素材未登记：先确认素材目录存在并重启（登记在启动时执行）',
          executable: false,
        });
        blockers.push({ componentId: req.componentId, detail: '素材包缺失，无法代办（见 hint）' });
        continue;
      }
      steps.push({
        componentId: req.componentId,
        displayName: req.displayName,
        kind: 'manual',
        detail: req.hint ?? '该组件目录层无法代办：需对应域权威或后续工单补齐',
        executable: false,
      });
      blockers.push({ componentId: req.componentId, detail: req.hint ?? '组件未在册且不可代办' });
      continue;
    }
    // 在册但等级不足：Skill 可以先激活（补救动作），但**仍记 blocker**——
    // 激活不解决验证等级，否则包会带着未达标组件变成 ready
    if (actions.isSkill(req.componentId)) {
      if (actions.skillEnabled(req.componentId)) {
        steps.push({
          componentId: req.componentId,
          displayName: req.displayName,
          kind: 'already-satisfied',
          detail: 'Skill 已启用',
          executable: false,
        });
      } else {
        steps.push({
          componentId: req.componentId,
          displayName: req.displayName,
          kind: 'activate-skill',
          detail: '启用随包 Skill',
          executable: true,
          inverse: { describe: `disable ${req.componentId}` },
        });
      }
      blockers.push({ componentId: req.componentId, detail: '验证等级不足（激活不改变等级，需证据工单升级）' });
      continue;
    }
    // 在册但等级不足且不是 Skill——目录层不重写验证等级（只升不降由证据工单驱动）
    steps.push({
      componentId: req.componentId,
      displayName: req.displayName,
      kind: 'manual',
      detail: `验证等级不足，需按证据工单升级（${req.hint ?? '见验证等级规则'}）`,
      executable: false,
    });
    blockers.push({ componentId: req.componentId, detail: '验证等级不足且不可代办' });
  }

  return {
    packId,
    status: blockers.length === 0 ? 'ready' : 'blocked',
    steps,
    blockers,
  };
}

// ───────────────────────────── 2. 写引擎（R4） ─────────────────────────────

/** 注入式文件系统：测试不碰真盘，宿主传 node:fs 的薄封装 */
export interface WriteFsLike {
  existsSync(path: string): boolean;
  readFileSync(path: string): Buffer;
  writeFileSync(path: string, data: Buffer, options?: { flag?: string }): void;
  renameSync(from: string, to: string): void;
  copyFileSync(from: string, to: string): void;
}

export type StagedWriteResult =
  | { ok: true; targetPath: string; backupPath: string | null; stagedPath: string; sha256: string }
  | { ok: false; reason: 'conflict' | 'io-error'; detail: string };

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

/**
 * 受控写（cc-switch 思想，自写实现）：
 *
 * ① 目标已存在时先校验**当前内容 hash** 与调用方认知一致——外部改过 → `conflict` 拒绝，
 *    绝不静默覆盖别人的修改；
 * ② 首写字节备份（`<目标>.whale-bak-<ts>`），失败可字节级还原；
 * ③ 同目录 stage 临时文件（`wx` 独占创建，绝不覆盖已有 stage）；
 * ④ **重读** stage 比对 hash（写盘后确认，不信任返回值）；
 * ⑤ rename 原子落位。
 *
 * `expectedCurrentSha256` 缺省时跳过冲突校验（仅当调用方明确「首次创建」时省略）。
 */
export function stagedWrite(fs: WriteFsLike, options: {
  targetPath: string;
  content: Buffer;
  expectedCurrentSha256?: string;
  now?: () => number;
}): StagedWriteResult {
  const { targetPath, content } = options;
  try {
    if (fs.existsSync(targetPath)) {
      const current = sha256(fs.readFileSync(targetPath));
      if (options.expectedCurrentSha256 !== undefined && current !== options.expectedCurrentSha256) {
        return {
          ok: false,
          reason: 'conflict',
          detail: `目标文件已被外部修改（当前 ${current.slice(0, 12)}…，预期 ${options.expectedCurrentSha256.slice(0, 12)}…）——拒绝覆盖，请先人工核对`,
        };
      }
    }
    // 首写字节备份
    let backupPath: string | null = null;
    if (fs.existsSync(targetPath)) {
      backupPath = `${targetPath}.whale-bak-${options.now?.() ?? Date.now()}`;
      fs.copyFileSync(targetPath, backupPath);
    }
    // 同目录 stage：`wx` 独占创建——同名 stage 残留说明上次崩溃，不覆盖而是报错
    const stagedPath = `${targetPath}.whale-stage-${options.now?.() ?? Date.now()}`;
    fs.writeFileSync(stagedPath, content, { flag: 'wx' });
    // 重读比对：不信任 writeFileSync 的返回
    const stagedReadback = fs.readFileSync(stagedPath);
    if (sha256(stagedReadback) !== sha256(content)) {
      return { ok: false, reason: 'io-error', detail: 'stage 回读 hash 不一致（磁盘异常？）——未落位，可直接重试' };
    }
    fs.renameSync(stagedPath, targetPath);
    return {
      ok: true,
      targetPath,
      backupPath,
      stagedPath,
      sha256: sha256(content),
    };
  } catch (error) {
    return {
      ok: false,
      reason: 'io-error',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

// ───────────────────────────── 3. 探针四态 ─────────────────────────────

/** 健康四态（借鉴 tmodloader-mcp 心跳，语义为鲸屿口径） */
export type HealthProbeState = 'absent' | 'stale' | 'loading' | 'armed';

/**
 * 四态判定：
 *   - `absent`：声明会运行但没有进程/端点/文件；
 *   - `loading`：有，且心跳在阈值内但尚未标记就绪（握手/启动中）；
 *   - `stale`：有，但心跳超过阈值（MCP 30s / Harness 60s / 游戏桥 15s 由各 Source 自定）；
 *   - `armed`：有、心跳新鲜、且已就绪。
 */
export function probeHealth(input: {
  present: boolean;
  ready: boolean;
  lastHeartbeatAt: number | null;
  now: number;
  staleThresholdMs: number;
}): { state: HealthProbeState; detail: string } {
  if (!input.present) {
    return { state: 'absent', detail: '组件声明会运行，但没有进程/端点/文件' };
  }
  if (input.lastHeartbeatAt === null) {
    return input.ready
      ? { state: 'armed', detail: '就绪（无心跳数据，以就绪标记为准）' }
      : { state: 'loading', detail: '存在但尚无心跳：启动/握手中' };
  }
  const age = input.now - input.lastHeartbeatAt;
  if (age > input.staleThresholdMs) {
    return { state: 'stale', detail: `心跳已停 ${Math.round(age / 1000)}s（阈值 ${Math.round(input.staleThresholdMs / 1000)}s）` };
  }
  return input.ready
    ? { state: 'armed', detail: '就绪' }
    : { state: 'loading', detail: '心跳正常，等待就绪标记' };
}
