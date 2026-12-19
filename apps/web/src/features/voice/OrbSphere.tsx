// OWNER: Tirth (apps/web). 3D Fibonacci point sphere on Canvas 2D (no WebGL, pauses hidden/offscreen, lite 30fps cap).
import { useEffect, useMemo, useRef } from 'react';
import { useApp } from '../../app/Providers';
import { useReducedMotion } from '../../design/motion/useReducedMotion';
import type { OrbState } from '../engine/store';

interface OrbSphereProps {
  state: OrbState;
  level: number;
  disabled?: boolean;
  onClick: () => void;
  label: string;
  hint?: string;
  compact?: boolean;
}

interface SpherePoint {
  x: number;
  y: number;
  z: number;
  seed: number;
  angle: number;
  ringR: number;
}

function buildFibonacciSphere(count: number): SpherePoint[] {
  const pts: SpherePoint[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / Math.max(1, count - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    pts.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
      seed: ((i * 73.137) % 1) * Math.PI * 2,
      angle: (i / count) * Math.PI * 2,
      ringR: 0.85 + (((i * 19.31) % 1) - 0.5) * 0.28,
    });
  }
  return pts;
}

function readVar(name: string, fallback: string): string {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  } catch {
    return fallback;
  }
}

export function OrbSphere({
  state,
  level,
  disabled = false,
  onClick,
  label,
  hint,
  compact = false,
}: OrbSphereProps) {
  const { litePerf, theme } = useApp();
  const reduced = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const stateRef = useRef<OrbState>(state);
  const levelRef = useRef<number>(level);
  const successAtRef = useRef<number>(0);
  const errorAtRef = useRef<number>(0);
  const visibleRef = useRef<boolean>(true);

  stateRef.current = state;
  levelRef.current = level;

  useEffect(() => {
    if (state === 'success') successAtRef.current = performance.now();
    if (state === 'error') errorAtRef.current = performance.now();
  }, [state]);

  const count = litePerf ? 300 : 680;
  const points = useMemo(() => buildFibonacciSphere(count), [count]);

  useEffect(() => {
    const btn = btnRef.current;
    if (!btn || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        visibleRef.current = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 },
    );
    io.observe(btn);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bodyColor = (() => {
      try {
        return getComputedStyle(document.body).color || 'CanvasText';
      } catch {
        return 'CanvasText';
      }
    })();
    const palette = {
      dot: readVar('--text', bodyColor),
      accent: readVar('--accent-border', bodyColor),
      accentText: readVar('--accent-text', bodyColor),
      due: readVar('--due', bodyColor),
      received: readVar('--received', bodyColor),
      hairline: readVar('--hairline', bodyColor),
    };

    let raf = 0;
    let lastFrame = 0;
    let rotY = 0.4;
    let rotX = 0.24;
    let ringMix = 0;
    let size = 240;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      size = Math.max(120, Math.round(Math.min(rect.width, rect.height) || 240));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const draw = (now: number) => {
      const cur = stateRef.current;
      const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0.016;
      const capMs = litePerf ? 33 : 0;

      if (!reduced && (document.hidden || !visibleRef.current)) {
        raf = window.requestAnimationFrame(draw);
        return;
      }
      if (capMs && now - lastFrame < capMs) {
        raf = window.requestAnimationFrame(draw);
        return;
      }
      lastFrame = now;

      const t = now * 0.001;
      const speed = cur === 'thinking' ? 2.15 : cur === 'listening' ? 0.72 : 0.34;
      if (!reduced) {
        rotY += dt * speed;
        rotX = 0.22 + Math.sin(t * 0.4) * 0.14;
      }
      const targetRing = cur === 'thinking' ? 1 : 0;
      ringMix += (targetRing - ringMix) * Math.min(1, dt * 6);

      const cx = size / 2;
      const cy = size / 2;
      const baseR = size * 0.33;
      const breathe = reduced ? 1 : 1 + Math.sin(t * 1.45) * 0.032;
      const energy = cur === 'listening' ? 0.12 + levelRef.current * 0.2 : 0;
      const sinceSuccess = cur === 'success' ? (now - successAtRef.current) / 1000 : 10;
      const flash = cur === 'success' && sinceSuccess < 0.7 ? Math.sin((sinceSuccess / 0.7) * Math.PI) * 0.22 : 0;
      const shakeX =
        !reduced && cur === 'error' && now - errorAtRef.current < 420
          ? Math.sin((now - errorAtRef.current) * 0.065) * 5
          : 0;

      ctx.clearRect(0, 0, size, size);

      // Faint optical meridian rings behind the Fibonacci sphere
      ctx.save();
      ctx.strokeStyle = palette.hairline;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * breathe * 1.03, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, baseR * breathe * 1.03, baseR * breathe * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Subtle ripple rings while listening
      if (cur === 'listening' && !reduced) {
        ctx.save();
        for (let r = 0; r < 2; r++) {
          const p = (t * 0.85 + r * 0.5) % 1;
          ctx.beginPath();
          ctx.arc(cx, cy, baseR * (1.02 + p * 0.42), 0, Math.PI * 2);
          ctx.strokeStyle = palette.accent;
          ctx.globalAlpha = (1 - p) * 0.42;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const perspective = 3.2;

      const projected: { sx: number; sy: number; z: number; sz: number; a: number; hi: boolean }[] = [];
      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        const noiseWave = cur === 'listening' ? Math.sin(pt.seed + t * 5.2 + pt.y * 4) * energy : 0;
        const r = baseR * (breathe + noiseWave + flash);

        // Blend sphere position with tilted equatorial ring when thinking
        const ringX = Math.cos(pt.angle) * baseR * pt.ringR * 1.12;
        const ringY = Math.sin(pt.angle * 3 + t * 2.4) * baseR * 0.06;
        const ringZ = Math.sin(pt.angle) * baseR * pt.ringR * 1.12;

        const px = pt.x * r * (1 - ringMix) + ringX * ringMix;
        const py = pt.y * r * (1 - ringMix) + ringY * ringMix;
        const pz = pt.z * r * (1 - ringMix) + ringZ * ringMix;

        const x1 = px * cosY - pz * sinY;
        const z1 = px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;

        const depth = z2 / (baseR * 1.35);
        const scale = perspective / (perspective - depth * 0.85);
        const sx = cx + x1 * scale + shakeX;
        const sy = cy + y2 * scale;
        const norm = (depth + 1) * 0.5;
        const dim = cur === 'error' ? 0.55 : 1;
        projected.push({
          sx,
          sy,
          z: z2,
          sz: (0.8 + norm * 1.65) * (scale * 0.82),
          a: Math.max(0.08, Math.min(0.92, (0.14 + norm * 0.78) * dim)),
          hi: i % 9 === 0 || (cur === 'listening' && i % 5 === 0),
        });
      }

      projected.sort((a, b) => a.z - b.z);
      for (let i = 0; i < projected.length; i++) {
        const p = projected[i];
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, p.sz, 0, Math.PI * 2);
        ctx.fillStyle =
          cur === 'error'
            ? p.hi
              ? palette.due
              : palette.dot
            : cur === 'success'
              ? p.hi
                ? palette.received
                : palette.dot
              : p.hi
                ? palette.accent
                : palette.dot;
        ctx.globalAlpha = p.a;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!reduced) raf = window.requestAnimationFrame(draw);
    };

    if (reduced) {
      draw(performance.now());
    } else {
      raf = window.requestAnimationFrame(draw);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [points, litePerf, reduced, theme]);

  return (
    <button
      ref={btnRef}
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      aria-pressed={state === 'listening'}
      title={hint}
      data-state={state}
      className={`orb group relative grid shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 ${
        compact ? 'h-40 w-40' : 'h-[184px] w-[184px] lg:h-[224px] lg:w-[224px]'
      }`}
      style={{
        background: 'transparent',
        outlineColor: 'var(--accent-text)',
      }}
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none h-full w-full"
        aria-hidden="true"
      />
      {/* Crisp center glyph cue (never relies solely on color/motion) */}
      {state === 'success' && (
        <svg
          viewBox="0 0 48 48"
          className="pointer-events-none absolute h-12 w-12"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 25l8 8 16-18"
            stroke="var(--received)"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="ds-check-draw"
          />
        </svg>
      )}
      {state === 'error' && (
        <svg
          viewBox="0 0 48 48"
          className="pointer-events-none absolute h-11 w-11"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M24 14v13M24 33v1"
            stroke="var(--due)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      )}
      {state === 'idle' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-11 w-11 rounded-full border transition-transform duration-200 group-hover:scale-105"
          style={{
            borderColor: 'var(--accent-border)',
            background: 'var(--glass-bg)',
          }}
        >
          <svg viewBox="0 0 24 24" className="h-full w-full p-2.5" fill="none" stroke="var(--text)" strokeWidth="1.75" strokeLinecap="round">
            <rect x="9" y="4" width="6" height="10" rx="3" />
            <path d="M6 11a6 6 0 0012 0M12 17v3M9 20h6" />
          </svg>
        </span>
      )}
      {state === 'listening' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-12 w-12 rounded-full border"
          style={{
            borderColor: 'var(--accent-border)',
            background: 'var(--surface)',
          }}
        >
          <svg viewBox="0 0 24 24" className="h-full w-full p-2.5" fill="none" stroke="var(--accent-text)" strokeWidth="2" strokeLinecap="round">
            <rect x="9" y="4" width="6" height="10" rx="3" fill="var(--accent-soft)" />
            <path d="M6 11a6 6 0 0012 0M12 17v3" />
          </svg>
        </span>
      )}
    </button>
  );
}
