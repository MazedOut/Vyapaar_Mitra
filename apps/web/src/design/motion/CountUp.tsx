// OWNER: Tirth (apps/web). Rolling numeric counter (pauses cleanly when hidden or reduced-motion).
import { useEffect, useRef, useState } from 'react';
import { formatInr } from '../../i18n/strings';
import { useReducedMotion } from './useReducedMotion';

interface CountUpProps {
  value: number;
  duration?: number;
  prefix?: string;
  className?: string;
}

export function CountUp({ value, duration = 420, className }: CountUpProps) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : 0);
  const prevRef = useRef(0);

  useEffect(() => {
    const from = prevRef.current;

    if (reduced || document.hidden || from === value) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      prevRef.current = from + (value - from) * eased;
      setDisplay(Math.round(prevRef.current));
      if (p < 1 && !document.hidden) {
        raf = window.requestAnimationFrame(step);
      } else {
        setDisplay(value);
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [value, duration, reduced]);

  return <span className={className}>{formatInr(display)}</span>;
}
