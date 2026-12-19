// OWNER: Tirth (apps/web). Outlined 10-second drain ring Undo button (pauses while any dialog is open).
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/Providers';

export const UNDO_WINDOW_MS = 10_000;
const R = 10.5;
const C = 2 * Math.PI * R;

export function UndoRing({
  savedAt,
  paused = false,
  onUndo,
  onExpire,
}: {
  savedAt?: number;
  paused?: boolean;
  onUndo: () => void;
  onExpire?: () => void;
}) {
  const { strings: s } = useApp();
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  const [remaining, setRemaining] = useState(() =>
    savedAt ? Math.max(0, UNDO_WINDOW_MS - (Date.now() - savedAt)) : 0,
  );
  const remRef = useRef(remaining);
  remRef.current = remaining;

  useEffect(() => {
    if (!savedAt) {
      setRemaining(0);
      return;
    }
    if (paused) return;

    let lastTick = performance.now();
    let fired = false;
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = now - lastTick;
      lastTick = now;
      const next = Math.max(0, remRef.current - dt);
      remRef.current = next;
      setRemaining(next);
      if (next <= 0 && !fired) {
        fired = true;
        window.clearInterval(id);
        onExpireRef.current?.();
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [savedAt, paused]);

  if (remaining <= 0) return null;

  const ratio = remaining / UNDO_WINDOW_MS;

  return (
    <button
      type="button"
      onClick={onUndo}
      title={s.undoLastHint}
      aria-label={s.undoLastHint}
      className="ds-tap inline-flex shrink-0 items-center gap-2 rounded-[var(--radius-btn)] border px-3 py-1.5 text-xs font-medium transition-transform active:scale-[0.98]"
      style={{
        borderColor: 'var(--outline-strong)',
        background: 'transparent',
        color: 'var(--text)',
      }}
    >
      <svg viewBox="0 0 26 26" className="h-5 w-5 -rotate-90" aria-hidden="true">
        <circle cx="13" cy="13" r={R} fill="none" stroke="var(--hairline)" strokeWidth="2" />
        <circle
          cx="13"
          cy="13"
          r={R}
          fill="none"
          stroke="var(--accent-text)"
          strokeWidth="2"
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
