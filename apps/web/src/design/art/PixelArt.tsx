// OWNER: Tirth (apps/web). Canvas PixelArt renderer supporting assembled, dissolved, or scroll-scrubbed 0..1 progress.
import { useEffect, useMemo, useRef } from 'react';
import { useApp } from '../../app/Providers';
import { useReducedMotion } from '../motion/useReducedMotion';
import type { PixelGridDef } from './pixelGrids';

interface PixelParticle {
  gx: number;
  gy: number;
  colorVar: string;
  threshold: number;
  driftX: number;
  driftY: number;
  spiral: number;
  rot: number;
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function resolveColor(varName: string): string {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(varName).trim() || getComputedStyle(document.body).color || 'CanvasText';
  } catch {
    return 'CanvasText';
  }
}

export function PixelArt({
  grid,
  progress = 0,
  size = 240,
  className = '',
  label,
}: {
  grid: PixelGridDef;
  progress?: number;
  size?: number;
  className?: string;
  label?: string;
}) {
  const { litePerf, theme } = useApp();
  const reduced = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visibleRef = useRef(true);

  const cols = grid.rows[0]?.length ?? 1;
  const rows = grid.rows.length;

  const particles = useMemo<PixelParticle[]>(() => {
    const out: PixelParticle[] = [];
    const maxCount = litePerf ? 400 : 1400;
    let idx = 0;
    for (let y = 0; y < rows; y++) {
      const line = grid.rows[y] ?? '';
      for (let x = 0; x < line.length; x++) {
        const ch = line[x];
        const colorVar = grid.colorVars[ch];
        if (!colorVar) continue;
        if (litePerf && (x + y) % 2 === 1 && out.length > maxCount / 2) continue;
        idx++;
        const h1 = hash(idx * 1.13);
        const h2 = hash(idx * 2.71);
        const h3 = hash(idx * 4.19);
        out.push({
          gx: x,
          gy: y,
          colorVar,
          // Top pixels peel away earlier than bottom stem
          threshold: (y / rows) * 0.45 + h1 * 0.45,
          driftX: (h2 - 0.5) * 2.2,
          driftY: 1.2 + h3 * 2.1,
          spiral: (h1 - 0.5) * 3.5,
          rot: (h2 - 0.5) * 1.8,
        });
        if (out.length >= maxCount) return out;
      }
    }
    return out;
  }, [grid, rows, litePerf]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        visibleRef.current = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.01 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !visibleRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = size;
    const h = Math.round((size * rows) / cols);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cell = Math.min((w * 0.72) / cols, (h * 0.78) / rows);
    const ox = (w - cols * cell) / 2;
    const oy = (h - rows * cell) / 2 + h * 0.04;

    const colorCache = new Map<string, string>();
    const p = reduced ? 0 : Math.max(0, Math.min(1, progress));

    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      let color = colorCache.get(pt.colorVar);
      if (!color) {
        color = resolveColor(pt.colorVar);
        colorCache.set(pt.colorVar, color);
      }
      const local = p <= pt.threshold ? 0 : Math.min(1, (p - pt.threshold) / Math.max(0.08, 1 - pt.threshold));
      const eased = 1 - Math.pow(1 - local, 2);

      const x = ox + pt.gx * cell + eased * (pt.driftX * w * 0.24 + Math.sin(eased * 4.5 + pt.spiral) * w * 0.08);
      const y = oy + pt.gy * cell - eased * pt.driftY * h * 0.34;
      const alpha = Math.max(0, 1 - eased * 1.15);
      if (alpha <= 0.01) continue;

      const s = cell * (1 - eased * 0.45);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      if (eased > 0.02) {
        ctx.save();
        ctx.translate(x + s / 2, y + s / 2);
        ctx.rotate(eased * pt.rot);
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.restore();
      } else {
        ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(s), Math.ceil(s));
      }
    }
    ctx.globalAlpha = 1;
  }, [particles, progress, size, rows, cols, reduced, theme]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={Math.round((size * rows) / cols)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={className}
      style={{ width: size, height: Math.round((size * rows) / cols), imageRendering: 'pixelated' }}
    />
  );
}
