// OWNER: Tirth (apps/web). Semantic Badge pill.
import type { ReactNode } from 'react';

export function Badge({
  tone = 'neutral',
  className = '',
  children,
}: {
  tone?: 'accent' | 'due' | 'received' | 'seal' | 'neutral';
  className?: string;
  children: ReactNode;
}) {
  const styles = {
    accent: { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent-ink)' },
    due: { background: 'var(--due-soft)', borderColor: 'var(--due)', color: 'var(--due)' },
    received: { background: 'var(--received-soft)', borderColor: 'var(--received)', color: 'var(--received)' },
    seal: { background: 'var(--seal-soft)', borderColor: 'var(--seal-rim)', color: 'var(--seal)' },
    neutral: { background: 'var(--surface-2)', borderColor: 'var(--line)', color: 'var(--ink-muted)' },
  }[tone];

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${className}`}
      style={styles}
    >
      {children}
    </span>
  );
}
