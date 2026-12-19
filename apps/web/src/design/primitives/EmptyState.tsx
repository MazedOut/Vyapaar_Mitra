// OWNER: Tirth (apps/web). Illustrated EmptyState with original PixelArt motifs (marigold bud, diya, notebook) & serif heading.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { PixelArt } from '../art/PixelArt';
import { BUD_GRID, DIYA_GRID, NOTEBOOK_GRID } from '../art/pixelGrids';

export function EmptyState({
  illustration = 'shelf',
  title,
  body,
  actionLabel,
  actionTo,
  onAction,
  children,
}: {
  illustration?: 'shelf' | 'ledger' | 'diya';
  title: string;
  body: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
  children?: ReactNode;
}) {
  const grid =
    illustration === 'ledger' ? NOTEBOOK_GRID : illustration === 'diya' ? DIYA_GRID : BUD_GRID;

  return (
    <div className="ds-reveal flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-5">
        <PixelArt grid={grid} size={76} />
      </div>
      <h2 className="kj-serif text-[length:var(--heading-sm)]" style={{ color: 'var(--text)' }}>
        {title}
      </h2>
      <p className="mt-2 max-w-xs text-[length:var(--body-sm)]" style={{ color: 'var(--text-muted)' }}>
        {body}
      </p>
      {actionLabel && actionTo && (
        <Link to={actionTo} className="kj-btn-primary mt-6">
          <span>{actionLabel}</span>
          <span className="kj-btn-arrow" aria-hidden="true">
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
        </Link>
      )}
      {actionLabel && !actionTo && onAction && (
        <button type="button" onClick={onAction} className="kj-btn-primary mt-6">
          <span>{actionLabel}</span>
          <span className="kj-btn-arrow" aria-hidden="true">
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
        </button>
      )}
      {children}
    </div>
  );
}
