// OWNER: Tirth (apps/web). Performance mode detection (hardwareConcurrency, deviceMemory, slow first frame).
import { useEffect, useState } from 'react';

export type PerfPref = 'auto' | 'full' | 'lite';

let cachedSlowFrame = false;

export function detectHardwareLite(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coresLow = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4;
  const memLow = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  return coresLow || memLow || cachedSlowFrame;
}

export function resolveLitePerf(pref: PerfPref): boolean {
  if (pref === 'lite') return true;
  if (pref === 'full') return false;
  return detectHardwareLite();
}

export function usePerfMode(pref: PerfPref): { lite: boolean; hardwareLite: boolean } {
  const [slowFrame, setSlowFrame] = useState(cachedSlowFrame);

  useEffect(() => {
    if (cachedSlowFrame || typeof performance === 'undefined') return;
    let cancelled = false;
    const start = performance.now();
    const raf = window.requestAnimationFrame(() => {
      const elapsed = performance.now() - start;
      if (!cancelled && elapsed > 85) {
        cachedSlowFrame = true;
        setSlowFrame(true);
      }
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, []);

  const hardwareLite = detectHardwareLite() || slowFrame;
  return { lite: pref === 'lite' ? true : pref === 'full' ? false : hardwareLite, hardwareLite };
}
