// OWNER: Tirth (apps/web). Tabular rupee Amount primitive using Intl en-IN.
import { formatInr } from '../../i18n/strings';

export function Amount({
  value,
  tone = 'ink',
  size = 'md',
  strikethrough = false,
  className = '',
}: {
  value: number;
  tone?: 'ink' | 'due' | 'received' | 'seal' | 'muted';
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'hero';
  strikethrough?: boolean;
  className?: string;
}) {
  const color = {
    ink: 'var(--ink)',
    due: 'var(--due)',
    received: 'var(--received)',
    seal: 'var(--seal)',
    muted: 'var(--ink-muted)',
  }[tone];

  const sizeCls = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-xl',
    xl: 'text-2xl',
    hero: 'text-4xl',
  }[size];

  return (
    <span
      className={`ds-display ds-money font-semibold ${sizeCls} ${strikethrough ? 'line-through opacity-65' : ''} ${className}`}
      style={{ color }}
    >
      {formatInr(value)}
    </span>
  );
}
