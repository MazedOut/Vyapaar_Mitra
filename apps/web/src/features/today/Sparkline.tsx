// OWNER: Tirth (apps/web). Three-segment UPI/Cash/Card split bar (replaces misleading line sparkline).
import { useApp } from '../../app/Providers';
import { formatInr } from '../../i18n/strings';

export function Sparkline({
  points,
}: {
  points: [number, number, number];
}) {
  const { strings: s } = useApp();
  const [upi, cash, card] = points;
  const total = Math.max(0, upi) + Math.max(0, cash) + Math.max(0, card);
  const upiPct = total > 0 ? Math.round((Math.max(0, upi) / total) * 100) : 0;
  const cashPct = total > 0 ? Math.round((Math.max(0, cash) / total) * 100) : 0;
  const cardPct = total > 0 ? Math.max(0, 100 - upiPct - cashPct) : 0;

  return (
    <div className="mt-4">
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--note-ink)' }}>
        {s.splitBarLabel}
      </div>
      <div
        className="flex h-3 w-full overflow-hidden rounded-full"
        style={{ background: 'rgba(0,0,0,0.12)' }}
        role="img"
        aria-label={`${s.todayUpi} ${formatInr(upi)}, ${s.todayCash} ${formatInr(cash)}, ${s.todayCard} ${formatInr(card)}`}
      >
        {upiPct > 0 && <div style={{ width: `${upiPct}%`, background: 'var(--accent-fill)' }} />}
        {cashPct > 0 && <div style={{ width: `${cashPct}%`, background: 'var(--received)' }} />}
        {cardPct > 0 && <div style={{ width: `${cardPct}%`, background: 'var(--island)' }} />}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold" style={{ color: 'var(--note-ink)' }}>
        <span className="ds-money inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--accent-fill)' }} />
          {s.todayUpi}: {formatInr(upi)}
        </span>
        <span className="ds-money inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--received)' }} />
          {s.todayCash}: {formatInr(cash)}
        </span>
        <span className="ds-money inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--island)' }} />
          {s.todayCard}: {formatInr(card)}
        </span>
      </div>
    </div>
  );
}
