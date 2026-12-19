// OWNER: Tirth (apps/web). Native passive scroll progress hook (--p 0..1) using IntersectionObserver + rAF.
import { useEffect, useState, type RefObject } from 'react';
import { useReducedMotion } from '../../design/motion/useReducedMotion';

export function useScrollProgress(
  ref: RefObject<HTMLElement | null>,
  scrollRoot?: HTMLElement | null,
): number {
  const reduced = useReducedMotion();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) {
      el?.style.setProperty('--p', '0');
      setProgress(0);
      return;
    }

    let visible = true;
    let raf = 0;

    const compute = () => {
      raf = 0;
      if (!visible || document.hidden) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const total = Math.max(1, el.offsetHeight - vh);
      const raw = (-rect.top) / total;
      const p = Math.max(0, Math.min(1, raw));
      el.style.setProperty('--p', p.toFixed(4));
      setProgress(p);
    };

    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(compute);
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              visible = entries.some((e) => e.isIntersecting);
              if (visible) schedule();
            },
            { root: scrollRoot ?? null, rootMargin: '120px 0px' },
          )
        : null;
    io?.observe(el);

    const target: EventTarget = scrollRoot ?? window;
    target.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    compute();

    return () => {
      io?.disconnect();
      target.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [ref, scrollRoot, reduced]);

  return progress;
}
