// Animated insight KPI tile with CountUp, optional previous-period ↑/↓ % delta, and tap action.
import { CountUp } from '../../design/motion/CountUp';
import { Surface } from '../../design/primitives';

export function InsightTile({
  label,
  value,
  sub,
  tone = 'default',
  isPercent = false,
  deltaPct,
  deltaLabel,
  compare = false,
  onClick,
  active = false,
  index = 0,
}: {
  label: string;
  value: number;
  sub?: string;
  tone?: 'default' | 'due' | 'received';
  isPercent?: boolean;
  deltaPct?: number | null;
  deltaLabel?: string;
  compare?: boolean;
  onClick?: () => void;
  active?: boolean;
  index?: number;
}) {
  const color = tone === 'due' ? 'var(--due)' : tone === 'received' ? 'var(--received)' : 'var(--ink)';
  const showDelta = compare && deltaPct !== undefined && deltaPct !== null;
  const up = (deltaPct ?? 0) >= 0;

  const content = (
    <Surface
      variant="solid"
      className="ds-reveal flex h-full flex-col justify-between gap-1.5 p-3.5 text-left transition-transform"
      style={{
        animationDelay: `${index * 45}ms`,
        borderColor: active ? 'var(--due)' : undefined,
        borderWidth: active ? '2px' : undefined,
      }}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
          {label}
        </span>
        {showDelta && (
          <span
            className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
            style={{
              background: up ? 'var(--received-soft)' : 'var(--due-soft)',
              color: up ? 'var(--received)' : 'var(--due)',
            }}
          >
            {up ? '↑' : '↓'} {Math.abs(deltaPct!)}%
            {deltaLabel ? ` ${deltaLabel}` : ''}
          </span>
        )}
      </div>
      <div className="ds-money text-2xl font-semibold leading-tight" style={{ color }}>
        {isPercent ? `${Math.round(value)}%` : <CountUp value={value} />}
      </div>
      {sub && (
        <span className="text-xs leading-snug" style={{ color: 'var(--ink-muted)' }}>
          {sub}
        </span>
      )}
    </Surface>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="ds-tap h-full w-full text-left active:scale-[0.99]">
        {content}
      </button>
    );
  }
  return content;
}
