// OWNER: Tirth (apps/web). Stat chips for Today summary (UPI, Cash, Card, Udhaar given/back).
import type { DaySummary } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { Amount, CardMark, CashMark, Surface, UdhaarMark, UpiMark } from '../../design/primitives';

export function StatChips({ summary }: { summary: DaySummary }) {
  const { strings: s } = useApp();
  const top3 = [
    { label: s.todayUpi, value: summary.upi, tone: 'ink' as const, bg: 'var(--accent-soft)', color: 'var(--accent-ink)', icon: <UpiMark className="h-4 w-4" /> },
    { label: s.todayCash, value: summary.cash, tone: 'received' as const, bg: 'var(--received-soft)', color: 'var(--received)', icon: <CashMark className="h-4 w-4" /> },
    { label: s.todayCard, value: summary.card, tone: 'ink' as const, bg: 'var(--surface-2)', color: 'var(--ink)', icon: <CardMark className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-3 gap-2.5">
        {top3.map((item) => (
          <Surface key={item.label} variant="solid" className="p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                style={{ background: item.bg, color: item.color }}
              >
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </div>
            <Amount value={item.value} tone={item.tone} size="lg" className="mt-2 block" />
          </Surface>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <Surface variant="solid" className="p-3.5" style={{ background: 'var(--due-soft)', borderColor: 'var(--due)' }}>
          <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--due)' }}>
            <UdhaarMark className="h-4 w-4" />
            <span>{s.todayUdhaarGiven}</span>
          </div>
          <Amount value={summary.udhaarGiven} tone="due" size="xl" className="mt-1.5 block" />
        </Surface>

        <Surface variant="solid" className="p-3.5" style={{ background: 'var(--received-soft)', borderColor: 'var(--received)' }}>
          <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--received)' }}>
            <CashMark className="h-4 w-4" />
            <span>{s.todayUdhaarBack}</span>
          </div>
          <Amount value={summary.udhaarBack} tone="received" size="xl" className="mt-1.5 block" />
        </Surface>
      </div>
    </div>
  );
}
