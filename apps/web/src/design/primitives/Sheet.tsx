// OWNER: Tirth (apps/web). Accessible modal / bottom Sheet primitive.
import { useEffect, type ReactNode } from 'react';

export function Sheet({
  open,
  onClose,
  labelledBy,
  borderColor = 'var(--line)',
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  borderColor?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
      style={{
        background: 'var(--surface-scrim)',
        WebkitBackdropFilter: 'blur(6px)',
        backdropFilter: 'blur(6px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div
        className="ds-surface-elevated ds-sheet-up w-full max-w-sm border-2 p-5"
        style={{ borderRadius: 'var(--radius-xl)', borderColor }}
      >
        {children}
      </div>
    </div>
  );
}
