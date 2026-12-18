// OWNER: Tirth. Today's credit movements and receipt methods.
import type { DaySummary } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { CountUp } from '../../design/motion/CountUp';
import { CardMark, CashMark, UpiMark } from '../../design/primitives';

export function StatChips({ summary }: { summary: DaySummary }) {
  const { strings: s } = useApp();
  const credit = [
    { label: s.todayUdhaarGiven, amount: summary.udhaarGiven },
    { label: s.todayUdhaarBack, amount: summary.udhaarBack },
  ];
  const methods = [
    { label: s.todayUpi, amount: summary.upi, Icon: UpiMark },
    { label: s.todayCash, amount: summary.cash, Icon: CashMark },
    { label: s.todayCard, amount: summary.card, Icon: CardMark },
  ];
  return (
    <div className="daily-grid">
      {credit.map(({label, amount}, i) => (
        <section className="ds-reveal" key={label} style={{animationDelay: (i+1)*40+'ms'}}>
          <h2 className="text-sm font-medium">{label}</h2>
          <CountUp className="ds-money mt-2 block text-[length:var(--heading)]" value={amount} />
        </section>
      ))}
      <section className="island ds-reveal col-span-2 grid grid-cols-3 gap-2" style={{animationDelay:'120ms'}}>
        {methods.map(({label, amount, Icon}) => (
          <div key={label}>
            <h2 className="flex flex-wrap items-center gap-1 text-sm"><Icon className="size-4"/>{label}</h2>
            <CountUp className="ds-money mt-2 block text-xl" value={amount} />
          </div>
        ))}
      </section>
    </div>
  );
}
