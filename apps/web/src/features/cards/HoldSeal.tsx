// OWNER: Tirth (apps/web). 700 ms press-and-hold brass seal for big_amount confirmations (haptics + hold Enter).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/Providers';
import { sound } from '../../audio/sound';
import { Button, PakkaSealMark } from '../../design/primitives';

const HOLD_MS = 700;
const RING_R = 46;
const RING_C = 2 * Math.PI * RING_R;

export function HoldSeal({ onConfirm }: { onConfirm: () => void }) {
  const { strings: s } = useApp();
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const doneRef = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const begin = useCallback(() => {
    if (doneRef.current || rafRef.current !== null) return;
    setHolding(true);
    startRef.current = performance.now();
    try {
      navigator.vibrate?.(12);
    } catch {
      // Vibration optional.
    }
    const tick = (now: number) => {
      const p = Math.min(1, (now - startRef.current) / HOLD_MS);
      setProgress(p);
      if (p >= 1) {
        doneRef.current = true;
        setDone(true);
        setHolding(false);
        sound.play('pakka');
        try {
          navigator.vibrate?.([28, 30, 50]);
        } catch {
          // Optional.
        }
        timer.current = window.setTimeout(onConfirm, 120);
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, [onConfirm]);

  const cancel = useCallback(() => {
    if (doneRef.current) return;
    stopLoop();
    setHolding(false);
    setProgress(0);
  }, [stopLoop]);

  useEffect(() => {
    window.addEventListener('blur', cancel);
    document.addEventListener('visibilitychange', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      document.removeEventListener('visibilitychange', cancel);
      window.clearTimeout(timer.current);
      stopLoop();
    };
  }, [cancel, stopLoop]);

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <button
        type="button"
        autoFocus
        onBlur={cancel}
        onLostPointerCapture={cancel}
        onPointerDown={(ev) => {
          if (!ev.isPrimary || ev.button !== 0) return;
          ev.currentTarget.setPointerCapture?.(ev.pointerId);
          begin();
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter' && !ev.repeat) {
            ev.preventDefault();
            begin();
          }
        }}
        onKeyUp={(ev) => {
          if (ev.key === 'Enter') cancel();
        }}
        aria-label={s.holdSealHint}
        className="relative flex h-28 w-28 select-none touch-none items-center justify-center rounded-full transition-transform duration-150"
        style={{
          transform: done ? 'scale(0.92)' : holding ? 'scale(0.95)' : 'scale(1)',
          background: 'var(--seal-soft)',
          color: 'var(--seal)',
          border: '2px solid var(--seal-rim)',
        }}
      >
        <svg viewBox="0 0 108 108" className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="54" cy="54" r={RING_R} fill="none" stroke="var(--line-subtle)" strokeWidth="5" />
          <circle
            cx="54"
            cy="54"
            r={RING_R}
            fill="none"
            stroke="var(--seal-fill)"
            strokeWidth="6"
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C * (1 - progress)}
            strokeLinecap="round"
          />
        </svg>
        <div
          className="relative z-10 flex h-20 w-20 flex-col items-center justify-center rounded-full"
          style={{
            background: done ? 'var(--received)' : holding ? 'var(--seal-fill)' : 'var(--surface-solid)',
            color: done ? 'var(--ink-inverse)' : holding ? 'var(--seal-on-fill)' : 'var(--seal)',
          }}
        >
          <PakkaSealMark className="h-6 w-6" />
          <span className="mt-0.5 text-xs font-semibold">
            {done ? s.holdSealConfirmed : holding ? s.holdSealHolding : s.holdSealLabel}
          </span>
        </div>
      </button>
      <p className="text-center text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
        {s.holdSealHint} · {s.holdSealKeyboard}
      </p>
      <Button
        variant="seal"
        fullWidth
        aria-label={s.holdSealConfirmAlt}
        disabled={done}
        onClick={() => {
          if (doneRef.current) return;
          doneRef.current = true;
          stopLoop();
          setDone(true);
          setHolding(false);
          sound.play('pakka');
          onConfirm();
        }}
      >
        {s.yes}
      </Button>
    </div>
  );
}
