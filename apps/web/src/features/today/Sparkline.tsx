// OWNER: Tirth (apps/web). SVG Sparkline built strictly from real loaded ledger values.
import { useApp } from '../../app/Providers';

export function Sparkline({ points }: { points: number[] }) {
  const { strings: s } = useApp();
  if (points.length === 0) return null;

  const series = points.length === 1 ? [0, points[0]] : points;
  const max = Math.max(1, ...series);
  const w = 280;
  const h = 64;
  const pad = 6;
  const coords = series.map((v, i) => {
    const x = pad + (i / (series.length - 1)) * (w - pad * 2);
    const y = h - pad - (v / max) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const linePath = `M ${coords.join(' L ')}`;
  const areaPath = `${linePath} L ${(w - pad).toFixed(1)},${h - pad} L ${pad},${h - pad} Z`;

  return (
    <div className="mt-4">
      <div className="mb-1 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--note-ink)' }}>
        {s.todayUpi} · {s.todayCash} · {s.todayCard}
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="ds-spark-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--note-ink)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--note-ink)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#ds-spark-fill)" />
        <path d={linePath} fill="none" stroke="var(--note-ink)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
