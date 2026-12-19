// OWNER: Tirth (apps/web). Accessible modal / bottom Sheet primitive.
import { useEffect, useRef, type ReactNode } from 'react';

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
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="modal" aria-labelledby={labelledBy}
      onCancel={ev => { ev.preventDefault(); onClose(); }}
      onClick={ev => { if (ev.target === ev.currentTarget) onClose(); }}>
      <div
        className="ds-surface-elevated ds-sheet-up w-full max-w-sm border-2 p-5"
        style={{ borderRadius: 'var(--radius-xl)', borderColor }}
      >
        {children}
      </div>
    </dialog>
  );
}
