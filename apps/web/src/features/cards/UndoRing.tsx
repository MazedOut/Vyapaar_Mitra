// OWNER: Tirth (apps/web). 10-second SVG drain ring Undo button (hides & disables after window expires).
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/Providers';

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
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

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
        onExpireRef.current?.();
      }
    };
    const id = window.setInterval(() => {
      tick();
      if (fired) window.clearInterval(id);
    }, 100);
    tick();
    return () => window.clearInterval(id);
  }, [savedAt]);

  if (remaining <= 0) return null;

  const ratio = remaining / UNDO_WINDOW_MS;

  return (
    <button
      type="button"
      onClick={onUndo}
      title={s.undoLastHint}
      aria-label={s.undoLastHint}
      className="ds-tap inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-transform active:scale-95"
      style={{
        borderColor: 'var(--seal-rim)',
        background: 'var(--seal-soft)',
        color: 'var(--seal)',
      }}
    >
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
      <span className="ds-money">
        {s.undo} · {Math.ceil(remaining / 1000)}s
      </span>
    </button>
  );
}
