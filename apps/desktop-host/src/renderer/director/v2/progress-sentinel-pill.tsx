/**
 * 无进展哨兵胶囊（SV-1）：把 evaluateProgress 的结论放在 HUD 常驻行。
 * idle 不渲染（未托管时 HUD 已有状态，不多占空间）；quiet 琥珀、stuck 红、ok 绿。
 * 点击 → 打开生命中枢时间线（真相在真实事件流里，胶囊只做指路牌）。
 */
import { Activity } from 'lucide-react';
import type { ProgressVerdict } from './progress-sentinel';

export function ProgressSentinelPill(props: {
  verdict: ProgressVerdict;
  onOpenTimeline: () => void;
}): React.JSX.Element | null {
  const { verdict, onOpenTimeline } = props;
  if (verdict.level === 'idle') return null;
  const toneClass = verdict.level === 'stuck' ? 'pill-red' : verdict.level === 'quiet' ? 'pill-amber' : 'pill-green';
  const title = verdict.level === 'stuck'
    ? '哨兵判定疑似卡死（依据真实回执，非预测）。点击打开生命中枢时间线核查；急停在右侧 F8。'
    : verdict.level === 'quiet'
      ? '哨兵提示：一段时间内没有确认的世界推进（界面可能仍在动）。点击打开生命中枢时间线核查。'
      : '自主推进正常（依据真实动作回执）。点击打开生命中枢时间线。';
  return (
    <button
      type="button"
      className={`pill ${toneClass} cursor-pointer`}
      style={{ fontSize: 9.5, gap: 4 }}
      data-v2-progress-sentinel={verdict.level}
      data-v2-progress-detail={verdict.detail}
      onClick={onOpenTimeline}
      title={title}
    >
      <Activity size={9} />
      <span>{verdict.title}</span>
      {verdict.detail !== '' && <span style={{ opacity: 0.72 }}>{verdict.detail}</span>}
    </button>
  );
}
