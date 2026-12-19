// OWNER: Tirth (apps/web). Glass notification Toast ("Notification from Mitra", 4s auto-dismiss, aria-live polite).
import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { KhataBookMark } from '../primitives/Icons';

export interface ToastItem {
  id: number;
  text: string;
}

export function Toast({
  item,
  onDismiss,
}: {
  item: ToastItem | null;
  onDismiss: () => void;
}) {
  const { strings: s } = useApp();

  useEffect(() => {
    if (!item) return;
    const id = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(id);
  }, [item, onDismiss]);

  return (
    <div className="kj-toast-wrap" aria-live="polite" aria-atomic="true">
      {item && (
        <div key={item.id} className="kj-glass-toast kj-toast-enter flex items-start gap-3 p-3.5">
          <div
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
            style={{ background: 'var(--wash)', borderColor: 'var(--hairline)', color: 'var(--text)' }}
          >
            <KhataBookMark className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
              {s.toastHeader}
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs leading-snug" style={{ color: 'var(--text-body)' }}>
              {item.text}
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={s.close}
            className="grid min-h-12 min-w-12 shrink-0 -m-2 place-items-center rounded-full"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
