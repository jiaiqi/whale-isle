/**
 * 生态与能力中心（ECO-08 · Tidepaper v3.1「能力」组）。
 *
 * **只读**：展示目录快照（六域组件 + 能力包解析 + 失败域）。所有启用/安装动作
 * 仍在各自面板（插件 / 资产 / 游戏）——目录层只回答「我有什么、从哪来、
 * 能不能用、许可能不能公开」，这是它与设置页插件开关的本质区别。
 *
 * 状态诚实规则（H §3.4）：`none` / `simulation` 不渲染为「已验证」；
 * 失败域如实显示错误而不是空列表；pack 缺口逐项列出而不是只给红点。
 */
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, Package } from 'lucide-react';
import type { EcosystemSnapshotView } from './bridge';

const TYPE_LABELS: Record<string, string> = {
  native: '内置能力',
  plugin: '插件',
  'mcp-server': 'MCP 服务端',
  skill: '技能',
  'game-mod': '游戏 Mod',
  provider: '供应商',
  adapter: '适配器',
  'asset-pack': '资产包',
  'capability-pack': '能力包',
  workflow: '工作流',
};

const VERIFICATION_LABELS: Record<string, string> = {
  none: '未验证',
  simulation: '单测/仿真',
  'e2e-host': 'E2E',
  'real-device': '真机',
  'real-platform': '真实平台',
};

/** `none`/`simulation` 永远不渲染成「已验证」——这是 UI 不说谎的底线 */
function VerificationBadge({ level }: { level: string }): React.JSX.Element {
  const label = VERIFICATION_LABELS[level] ?? level;
  const strong = level === 'real-device' || level === 'real-platform';
  return (
    <span
      className="eco-badge"
      style={strong
        ? { background: 'var(--accent-soft, rgba(46,110,102,0.12))', color: 'var(--accent, #2e6e66)' }
        : undefined}
    >
      {label}
    </span>
  );
}

function PackCard({ pack, onInstalled }: { pack: EcosystemSnapshotView['packs'][number]; onInstalled: () => void }): React.JSX.Element {
  const ready = pack.status === 'ready';
  const missing = pack.required.filter((r) => !r.present);
  const unmet = pack.required.filter((r) => r.present && !r.meetsVerification);
  const optionalMissing = pack.optional.filter((o) => !o.present);
  const [installing, setInstalling] = useState(false);
  const [installNote, setInstallNote] = useState<string | null>(null);

  /** ECO-10：先预览计划再执行——blocked 的一步不动，成功/回滚结果如实展示 */
  const runInstall = async (): Promise<void> => {
    setInstalling(true);
    setInstallNote(null);
    try {
      const plan = await window.directorBridge.v2EcosystemInstallPlan(pack.packId);
      if (plan.status === 'blocked') {
        setInstallNote(`无法安装（${plan.blockers.length} 项不可代办）：${plan.blockers.map((b) => b.detail).join('；')}`);
        return;
      }
      const result = await window.directorBridge.v2EcosystemInstallPack(pack.packId);
      if (result.ok) {
        setInstallNote(`安装完成：启用 ${result.executed.length} 项（journal ${result.operationId}）`);
        onInstalled();
      } else if (result.needsManualRecovery) {
        setInstallNote(`安装失败且回滚不完整（needs-manual-recovery）：${result.error ?? ''}——请按 journal ${result.operationId} 人工核对`);
      } else if (result.rolledBack.length > 0) {
        setInstallNote(`安装失败，已回滚 ${result.rolledBack.length} 项：${result.error ?? ''}`);
      } else {
        setInstallNote(`安装失败：${result.error ?? '未知原因'}`);
      }
    } catch (err) {
      setInstallNote(`安装请求失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setInstalling(false);
    }
  };

  /** ECO-12：卸载执行——Skill 停用可执行；Mod/内置/素材如实记 skipped 原因 */
  const runUninstall = async (): Promise<void> => {
    setInstalling(true);
    setInstallNote(null);
    try {
      const result = await window.directorBridge.v2EcosystemUninstallPack({ packId: pack.packId });
      if (result.ok) {
        setInstallNote(`已卸载：停用 ${result.executed.length} 项 / 跳过 ${(result.skipped ?? []).length} 项（用户数据保留；素材文件不动）`);
      } else {
        setInstallNote(`卸载未完成：${result.error ?? '未知原因'}`);
      }
      onInstalled();
    } catch (err) {
      setInstallNote(`卸载请求失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setInstalling(false);
    }
  };

  return (
    <section className="eco-pack">
      <header className="eco-pack-head">
        <Package size={18} aria-hidden />
        <h3>{pack.displayName}</h3>
        <span className={`eco-pill ${ready ? 'ok' : 'warn'}`}>{ready ? '依赖齐备' : '依赖未齐'}</span>
        <VerificationBadge level={pack.verification} />
        {!ready && (
          <button type="button" className="eco-install-btn" disabled={installing} onClick={() => { void runInstall(); }}>
            {installing ? '安装中…' : '安装 / 补齐依赖'}
          </button>
        )}
        {ready && (
          <button
            type="button"
            className="eco-install-btn eco-uninstall-btn"
            disabled={installing}
            onClick={() => { void runUninstall(); }}
          >
            {installing ? '卸载中…' : '卸载（停用Skill，素材不动）'}
          </button>
        )}
      </header>
      {installNote !== null && <p className="eco-install-note">{installNote}</p>}
      <p className="eco-pack-meta">
        必需依赖 {pack.required.length} 项（{missing.length} 缺失 / {unmet.length} 等级不足）·
        可选 {pack.optional.length} 项（{optionalMissing.length} 未装）
      </p>
      {pack.gaps.length > 0 && (
        <ul className="eco-gaps">
          {pack.gaps.map((gap) => (
            <li key={`${gap.kind}:${gap.componentId}`}>
              <strong>{gap.kind === 'missing' ? '缺失' : gap.kind === 'verification' ? '等级不足' : '冲突'}</strong>
              <code>{gap.componentId}</code>
              <span>{gap.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {ready && (
        <p className="eco-ready-note">
          <CheckCircle2 size={14} aria-hidden /> 组合本身尚未真机端到端验证：整包等级取各件最小值（
          {VERIFICATION_LABELS[pack.verification] ?? pack.verification}）。
        </p>
      )}
    </section>
  );
}

export function EcosystemPanel(): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<EcosystemSnapshotView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingOps, setPendingOps] = useState<string[]>([]);
  const [recovering, setRecovering] = useState<string | null>(null);
  const [recoveryNote, setRecoveryNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    window.directorBridge.v2EcosystemSnapshot()
      .then((snap) => { if (!cancelled) setSnapshot(snap); })
      .catch((err: unknown) => { if (!cancelled) setError(err instanceof Error ? err.message : String(err)); });
    // ECO-12：启动即查未完成操作（崩溃恢复入口）
    window.directorBridge.v2EcosystemPendingOps()
      .then((res) => { if (!cancelled && res.ok) setPendingOps(res.operations); })
      .catch(() => { if (!cancelled) setPendingOps([]); });
    return () => { cancelled = true; };
  }, []);

  if (error !== null) {
    return (
      <div className="eco-root">
        <p className="eco-error">
          <AlertTriangle size={16} aria-hidden /> 目录快照读取失败：{error}
        </p>
      </div>
    );
  }
  if (snapshot === null) {
    return <div className="eco-root"><p className="eco-loading"><CircleDashed size={16} aria-hidden /> 正在读取目录…</p></div>;
  }

  /** ECO-12：按 journal 逆操作回滚一个未完成操作（R7） */
  const runRecovery = async (operationId: string): Promise<void> => {
    setRecovering(operationId);
    setRecoveryNote(null);
    try {
      const result = await window.directorBridge.v2EcosystemRecoverOp({ operationId, choice: 'rollback' });
      if (result.ok) {
        setRecoveryNote(`已回滚 ${result.rolledBack.length} 项（${operationId}）`);
        setPendingOps([]);
      } else if (result.needsManualRecovery) {
        setRecoveryNote(`回滚不完整（needs-manual-recovery）：${result.manualSteps.map((m) => `${m.componentId}（${m.detail}）`).join('；')}`);
      } else {
        setRecoveryNote(`恢复失败：${result.error ?? '未知原因'}`);
      }
    } catch (err) {
      setRecoveryNote(`恢复请求失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setRecovering(null);
    }
  };

  const types = Object.entries(snapshot.counts).sort((a, b) => b[1] - a[1]);

  return (
    <div className="eco-root">
      <header className="eco-head">
        <h2>生态与能力中心</h2>
        <p>
          跨类型只读目录：本页不提供启用/安装动作，那些仍在各自面板。
          快照时间 {new Date(snapshot.at).toLocaleTimeString('zh-CN')} · 共 {snapshot.components.length} 个组件。
        </p>
      </header>

      {pendingOps.length > 0 && (
        <div className="eco-recovery" role="alert">
          <AlertTriangle size={14} aria-hidden />
          <span>发现 {pendingOps.length} 个未完成的安装操作（进程中断）</span>
          {pendingOps.map((op) => (
            <button key={op} type="button" className="eco-install-btn" disabled={recovering === op}
              onClick={() => { void runRecovery(op); }}>
              {recovering === op ? '回滚中…' : `回滚 ${op}`}
            </button>
          ))}
        </div>
      )}
      {recoveryNote !== null && <p className="eco-install-note">{recoveryNote}</p>}
      {snapshot.failures.length > 0 && (
        <div className="eco-failures" role="alert">
          <AlertTriangle size={14} aria-hidden />
          {snapshot.failures.map((f) => (
            <span key={f.domain}>域「{TYPE_LABELS[f.domain] ?? f.domain}」读取失败：{f.error}</span>
          ))}
        </div>
      )}

      <section className="eco-stats">
        {types.map(([type, count]) => (
          <div key={type} className="eco-stat">
            <span className="eco-stat-n">{count}</span>
            <span className="eco-stat-label">{TYPE_LABELS[type] ?? type}</span>
          </div>
        ))}
      </section>

      <h3 className="eco-section-title">能力包</h3>
      {snapshot.packs.map((pack) => (
        <PackCard
          key={pack.packId}
          pack={pack}
          onInstalled={() => {
            // 安装改变 Skill 启用态 → 重新拉快照让卡片回到真实状态
            window.directorBridge.v2EcosystemSnapshot().then((snap) => setSnapshot(snap)).catch(() => undefined);
          }}
        />
      ))}

      <h3 className="eco-section-title">组件清单</h3>
      <table className="eco-table">
        <thead>
          <tr><th>类型</th><th>名称</th><th>版本</th><th>许可范围</th><th>验证</th><th>健康</th></tr>
        </thead>
        <tbody>
          {snapshot.components.map((c) => (
            <tr key={c.componentId}>
              <td>{TYPE_LABELS[c.componentType] ?? c.componentType}</td>
              <td title={c.componentId}>{c.displayName !== '' ? c.displayName : c.name}</td>
              <td>{c.version !== '' ? c.version : '—'}</td>
              <td>{c.licenseScope}</td>
              <td><VerificationBadge level={c.verification.level} /></td>
              <td>{c.health.summary ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
