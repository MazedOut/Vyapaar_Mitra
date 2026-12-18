// OWNER: Tirth (apps/web). Lazy-loaded canvas crystal/coin burst (<=52 particles, auto-cleanup, pauses when hidden).
import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  life: number;
  color: string;
}

export default function CrystalBurst({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active || document.hidden) return;
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const styles = getComputedStyle(document.documentElement);
    const palette = [
      styles.getPropertyValue('--accent').trim() || '#38B6D8',
      styles.getPropertyValue('--received').trim() || '#1F9D6B',
      styles.getPropertyValue('--seal-rim').trim() || '#B08A3E',
    ];

    const w = (canvas.width = canvas.offsetWidth || 320);
    const h = (canvas.height = canvas.offsetHeight || 240);
    const particles: Particle[] = Array.from({ length: 44 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 44 + (Math.random() - 0.5) * 0.25;
      const speed = 2.2 + Math.random() * 4.4;
      return {
        x: w * 0.5,
        y: h * 0.45,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.8,
        size: 3 + Math.random() * 4.5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.22,
        life: 1,
        color: palette[i % palette.length],
      };
    });

    let raf = 0;
    const tick = () => {
      if (document.hidden) return;
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of particles) {
        if (p.life <= 0) continue;
        alive++;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.12;
        p.rot += p.vrot;
        p.life -= 0.024;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.72, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.72, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      if (alive > 0) raf = window.requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [active]);

  if (!active) return null;
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
