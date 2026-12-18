// OWNER: Tirth (apps/web). Hero rolling collection figure for Today screen.
import { useApp } from '../../app/Providers';
import { CountUp } from '../../design/motion/CountUp';
import { Badge, Surface } from '../../design/primitives';

export function HeroNumber({
  total,
  entries,
  date,
  children,
}: {
  total: number;
  entries: number;
  date: string;
  children?: React.ReactNode;
}) {
  const { strings: s } = useApp();
  return (
    <Surface variant="frost" className="ds-reveal p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            {s.todayCollected} · {date}
          </div>
          <div className="ds-display ds-money mt-1 text-4xl font-semibold sm:text-5xl" style={{ color: 'var(--received)' }}>
            <CountUp value={total} />
          </div>
        </div>
        <Badge tone="neutral">{s.entriesLabel(entries)}</Badge>
      </div>
      {children}
    </Surface>
  );
}
