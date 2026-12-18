// OWNER: Tirth (apps/web). 10-second SVG drain ring Undo button.
import { useEffect, useState } from 'react';
import { useApp } from '../../app/Providers';
import { UndoMark } from '../../design/primitives';

export const UNDO_WINDOW_MS = 10_000;
const R = 10.5;
const C = 2 * Math.PI * R;

export function UndoRing({
  savedAt,
  onUndo,
  onExpire,
}: {
  savedAt?: number;
  onUndo: () => void;
  onExpire?: () => void;
}) {
  const { strings: s } = useApp();
  const [remaining, setRemaining] = useState(() =>
    savedAt ? Math.max(0, UNDO_WINDOW_MS - (Date.now() - savedAt)) : 0,
  );

  useEffect(() => {
    if (!savedAt) {
      setRemaining(0);
      return;
    }
    let fired = false;
    const tick = () => {
      const left = Math.max(0, UNDO_WINDOW_MS - (Date.now() - savedAt));
      setRemaining(left);
      if (left <= 0 && !fired) {
        fired = true;
        onExpire?.();
      }
    };
    const id = window.setInterval(() => {
      tick();
      if (fired) window.clearInterval(id);
    }, 100);
    tick();
    return () => window.clearInterval(id);
  }, [savedAt, onExpire]);

  const ratio = remaining > 0 ? remaining / UNDO_WINDOW_MS : 0;

  return (
    <button
      type="button"
      onClick={onUndo}
      title={s.undoLastHint}
      aria-label={s.undoLastHint}
      className="ds-tap inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-transform active:scale-95"
      style={{
        borderColor: remaining > 0 ? 'var(--seal-rim)' : 'var(--line)',
        background: remaining > 0 ? 'var(--seal-soft)' : 'var(--surface-2)',
        color: remaining > 0 ? 'var(--seal)' : 'var(--ink)',
      }}
    >
      {remaining > 0 ? (
        <svg viewBox="0 0 26 26" className="h-6 w-6 -rotate-90" aria-hidden="true">
          <circle cx="13" cy="13" r={R} fill="none" stroke="var(--line)" strokeWidth="2.4" />
          <circle
            cx="13"
            cy="13"
            r={R}
            fill="none"
            stroke="var(--seal-rim)"
            strokeWidth="2.4"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - ratio)}
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <UndoMark className="h-4 w-4" />
      )}
      <span className="ds-money">
        {s.undo}
        {remaining > 0 ? ` · ${Math.ceil(remaining / 1000)}s` : ''}
      </span>
    </button>
  );
}
