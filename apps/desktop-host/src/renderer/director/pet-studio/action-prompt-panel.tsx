/**
 * 动作提示词面板（V2-P2-11N）——选中动作后，直接在软件里拿到该动作的分镜提示词、负面词、
 * 生成规格与参考图，并复制到外部平台。
 *
 * ── 闭环位置 ──
 *   选动作 → **本面板**：编译好的提示词（主进程复用 11I 的纯函数）→ 复制 → 外部平台生成
 *        → 回软件处理段（11L）→ 人工审核 → 注册（11K）→ 桌宠真的会播（11J）
 *
 * ── 诚实性铁律 ──
 *   ① **不发起任何生成调用**：这里只给文本与参考图清单，零平台调用、零费用；
 *   ② **清单状态如实上屏**：清单仍是 DRAFT_AWAITING_OWNER_RATIFICATION 就写未冻结；
 *   ③ **参考图只锁身份、不锁动作**——且**禁止**用任何第三方角色图作输入；
 *   ④ **提示词在真实平台的出图效果未实测**（账号仅 Owner 有），本机只保证「编译得对」。
 */
import { useEffect, useState } from 'react';
import { AlertTriangle, Copy, FileText, Image as ImageIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { XiaoxingActionPromptView } from '../../../main/xiaoxing-prompt-host';

/** 从规格里安全取一个数值（规格是 Record<string, unknown>，不硬猜形状） */
function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function ActionPromptPanel(props: { actionId: string }): React.JSX.Element {
  const { actionId } = props;
  const [view, setView] = useState<XiaoxingActionPromptView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const id = actionId.trim();
    if (id === '') {
      setView(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void window.directorBridge.petActionPrompt(id)
      .then((res) => {
        if (cancelled) return;
        if (!res.ok || res.view === undefined) {
          setError(res.error ?? '提示词编译失败');
          setView(null);
          return;
        }
        setView(res.view);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : String(reason));
        setView(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [actionId]);

  const copy = async (content: string, label: string): Promise<void> => {
  if (content === '') return;
    try {
      await navigator.clipboard.writeText(content);
      toast.success(`${label}已复制`);
    } catch {
      toast.error('复制失败，请手动选中复制');
    }
  };

  if (actionId.trim() === '') {
    return (
      <div
        data-action-prompt-panel
        className="rounded-xl px-3 py-2 text-[11.5px]"
        style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-3)' }}
      >
        先在上面选一个动作——这里会给出该动作的分镜提示词、负面词、生成规格与参考图，复制到外部平台生成即可。
      </div>
    );
  }

  if (error !== null) {
    return (
      <div
        data-action-prompt-panel
        data-action-prompt-error
        className="rounded-xl px-3 py-2 text-[11.5px]"
        style={{ border: '1px solid var(--stroke-2)', color: 'var(--red)' }}
      >
        <AlertTriangle size={11} className="mr-1 inline" />
        {error}
      </div>
    );
  }

  if (view === null) {
    return (
      <div
        data-action-prompt-panel
        className="rounded-xl px-3 py-2 text-[11.5px]"
        style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-3)' }}
      >
        {loading ? '正在编译提示词…' : '暂无提示词'}
      </div>
    );
  }

  const stage = view.spec.stage as Record<string, unknown> | undefined;
  const master = view.spec.master as Record<string, unknown> | undefined;
  const normalize = view.spec.normalize as Record<string, unknown> | undefined;
  const codec = view.spec.codec as Record<string, unknown> | undefined;

  return (
    <div
      data-action-prompt-panel
      data-action-prompt-item={view.actionId}
      className="rounded-xl px-3 py-3"
      style={{ border: '1px solid var(--stroke-2)', background: 'var(--inset)' }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <FileText size={12} />
        <span className="text-[12px] font-semibold" style={{ color: 'var(--text-1)' }}>
          {view.displayName}
        </span>
        <span className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>
          {view.actionId} · 批次 {view.batch} · {view.kind}
        </span>
        <span
          data-action-prompt-status
          className="rounded-full px-2 py-0.5 text-[10.5px]"
          style={{ border: '1px solid var(--stroke-2)', color: 'var(--amber, #d9a441)' }}
          title={view.listStatusNote}
        >
          清单状态：{view.listStatus === 'DRAFT_AWAITING_OWNER_RATIFICATION' ? '未冻结（待 Owner 逐项确认）' : view.listStatus}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          data-action-prompt-copy
          className="btn-pill primary"
          onClick={() => { void copy(view.prompt, '主提示词'); }}
        >
          <Copy size={11} />复制主提示词
        </button>
        <button
          type="button"
          data-action-prompt-copy-negative
          className="btn-pill ghost"
          onClick={() => { void copy(view.negative, '负面提示词'); }}
        >
          <Copy size={11} />复制负面词
        </button>
      </div>

      <p className="mt-2 text-[11px] leading-relaxed" style={{ color: 'var(--text-3)' }}>
        成片 {num(stage?.width) ?? '—'}×{num(stage?.height) ?? '—'} @ {num(stage?.fps) ?? '—'}fps /
        {((num(stage?.durationMs) ?? 0) / 1000).toFixed(3)}s · 母版 {num(master?.width) ?? '—'}×{num(master?.height) ?? '—'}
        （安全线 {String(Math.round((num(master?.safeAreaRatio) ?? 0) * 100))}%）· 归一化 身高 {num(normalize?.heightRatio) ?? '—'} /
        {text(normalize?.align) || '—'} · 脚底 {num(normalize?.footlineRatio) ?? '—'} · 编码
        {text(codec?.container) || '—'}/{text(codec?.codec) || '—'} {text(codec?.alpha)}
      </p>

      <details open className="mt-2">
        <summary className="cursor-pointer text-[11.5px]" style={{ color: 'var(--text-2)' }}>
          主提示词（贴进外部平台）
        </summary>
        <pre
          data-action-prompt-text
          className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg px-3 py-2 text-[11px] leading-relaxed"
          style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-2)' }}
        >
          {view.prompt}
        </pre>
      </details>

      <details className="mt-1">
        <summary className="cursor-pointer text-[11.5px]" style={{ color: 'var(--text-2)' }}>
          负面提示词
        </summary>
        <pre
          data-action-prompt-negative
          className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg px-3 py-2 text-[11px] leading-reless"
          style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-2)' }}
        >
          {view.negative}
        </pre>
      </details>

      {view.references.length > 0 && (
        <div className="mt-2">
          <h3 className="text-[11.5px] font-semibold" style={{ color: 'var(--text-2)' }}>
            <ImageIcon size={11} className="mr-1 inline" />
            适用参考图（{view.references.length}）
          </h3>
          <ul className="mt-1 flex flex-col gap-1">
            {view.references.map((ref) => (
              <li key={ref.id} className="flex items-center gap-2 text-[10.5px]" style={{ color: 'var(--text-3)' }}>
                <img
                  data-action-prompt-ref={ref.id}
                  src={ref.fileUrl}
                  alt={ref.usage}
                  className="h-12 w-12 shrink-0 rounded object-cover"
                  style={{ border: '1px solid var(--stroke-2)' }}
                />
                <span className="min-w-0">{ref.usage}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-2 text-[10.5px] leading-relaxed" style={{ color: 'var(--text-3)' }}>
        参考图**只锁身份、不锁动作**；**禁止**用任何第三方角色图（含既有素材库 114 份资产帧）作输入。
        提示词在真实外部平台的出图效果**未实测**（账号仅 Owner 有）——本机只保证「编译得对」。
      </p>
    </div>
  );
}