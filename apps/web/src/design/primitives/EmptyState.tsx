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
      <div className="relative pointer-events-none" aria-hidden="true">
        <svg viewBox="0 0 168 100" className="absolute -left-7 w-[168px]" fill="none">
          <path d="M8 76q-7 -14 4 -8t6 -7t8 -5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          <path d="M142 8q0 13 13 14q-13 0 -13 14q0 -14 -13 -14q13 -1 13 -14M154 34l3 5 6 2-6 2-3 5-2-5-6-2 6-2z" fill="currentColor"/>
        </svg>
        {illustration === 'ledger' ? (
        <EmptyLedgerIllustration className="mb-4 h-24 w-28" />
      ) : (
        <EmptyShelfIllustration className="mb-4 h-24 w-28" />
      )}
      </div>
      <h2 className="ds-editorial text-xl font-semibold" style={{ color: 'var(--ink)' }}>
        {title}
      </h2>
      <p className="mt-1.5 max-w-xs text-sm" style={{ color: 'var(--ink-muted)' }}>
        {body}
      </p>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="ds-tap mt-5 inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition-transform active:scale-[0.97]"
          style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)' }}
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && !actionTo && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="ds-tap mt-5 inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition-transform active:scale-[0.97]"
          style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)' }}
        >
          {actionLabel}
        </button>
      )}
      {children}
    </div>
  );
}
