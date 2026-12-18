// OWNER: Tirth (apps/web). Hero rolling collection figure for Today screen.
import { useApp } from '../../app/Providers';
import { CountUp } from '../../design/motion/CountUp';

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
    <section className="daily-total ds-reveal p-5 sm:p-7">
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <span>{date}</span><span>{s.entriesLabel(entries)}</span>
      </div>
      <h2 className="ds-editorial mt-4 text-xl">{s.todayCollected}</h2>
      <CountUp value={total} className="ds-money block text-[length:var(--display)] leading-tight" />
      {children}
    </section>
  );
}
