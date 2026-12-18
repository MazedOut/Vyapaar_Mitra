// OWNER: Tirth (apps/web). Illustrated EmptyState primitive with a real next action.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { EmptyLedgerIllustration, EmptyShelfIllustration } from './Icons';

export function EmptyState({
  illustration = 'shelf',
  title,
  body,
  actionLabel,
  actionTo,
  onAction,
  children,
}: {
  illustration?: 'shelf' | 'ledger';
  title: string;
  body: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="ds-reveal flex flex-col items-center justify-center px-6 py-10 text-center">
      {illustration === 'ledger' ? (
        <EmptyLedgerIllustration className="mb-4 h-24 w-28" />
      ) : (
        <EmptyShelfIllustration className="mb-4 h-24 w-28" />
      )}
      <h2 className="ds-display text-lg font-semibold" style={{ color: 'var(--ink)' }}>
        {title}
      </h2>
      <p className="mt-1.5 max-w-xs text-sm" style={{ color: 'var(--ink-muted)' }}>
        {body}
      </p>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="ds-tap mt-5 inline-flex items-center justify-center rounded-[var(--radius-md)] px-5 py-2.5 text-sm font-semibold transition-transform active:scale-[0.97]"
          style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)' }}
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && !actionTo && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="ds-tap mt-5 inline-flex items-center justify-center rounded-[var(--radius-md)] px-5 py-2.5 text-sm font-semibold transition-transform active:scale-[0.97]"
          style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)' }}
        >
          {actionLabel}
        </button>
      )}
      {children}
    </div>
  );
}
