// OWNER: Tirth (apps/web). Chip primitive for filters, language selectors, and payment splits.
import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  tone?: 'accent' | 'due' | 'received' | 'seal' | 'neutral';
  icon?: ReactNode;
}

const toneMap = {
  accent: { bg: 'var(--accent-soft)', border: 'var(--accent)', color: 'var(--accent-ink)' },
  due: { bg: 'var(--due-soft)', border: 'var(--due)', color: 'var(--due)' },
  received: { bg: 'var(--received-soft)', border: 'var(--received)', color: 'var(--received)' },
  seal: { bg: 'var(--seal-soft)', border: 'var(--seal-rim)', color: 'var(--seal)' },
  neutral: { bg: 'var(--surface-solid)', border: 'var(--line)', color: 'var(--ink)' },
} as const;

export function Chip({
  active = false,
  tone = 'accent',
  icon,
  className = '',
  style,
  children,
  type = 'button',
  ...rest
}: ChipProps) {
  const colors = active ? toneMap[tone] : toneMap.neutral;
  return (
    <button
      type={type}
      aria-pressed={active}
      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-transform active:scale-[0.96] ${className}`}
      style={{
        background: active ? colors.bg : 'var(--surface-solid)',
        borderColor: active ? colors.border : 'var(--line)',
        color: active ? colors.color : 'var(--ink-muted)',
        ...style,
      }}
      {...rest}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}
