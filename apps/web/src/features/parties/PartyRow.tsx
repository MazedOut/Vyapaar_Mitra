// OWNER: Tirth (apps/web). PartyRow with dues ring, View Transition morph, touch swipe-to-remind & desktop button fallback.
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ChevronRight, MessageCircle } from 'lucide-react';
import { reminderFor } from './reminder';
import type { PartyBalance, ShopMemory } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { sound } from '../../audio/sound';
import { runViewTransition } from '../../design/motion/useViewTransition';
import { Amount, Surface } from '../../design/primitives';
import { PartyAvatar } from './PartyAvatar';

export function PartyRow({
  party,
  creditLimit,
  memory,
}: {
  party: PartyBalance;
  creditLimit?: number;
  memory?: ShopMemory;
}) {
  const { strings: s } = useApp();
  const navigate = useNavigate();
  const [offsetX, setOffsetX] = useState(0);
  const startXRef = useRef<number | null>(null);

  const hasDue = party.balance > 0;
  const waHref = reminderFor(party, memory, s);

  const limitPct =
    hasDue && creditLimit && creditLimit > 0
      ? Math.min(999, Math.round((party.balance / creditLimit) * 100))
      : null;

  const openLedger = () => {
    sound.play('nav');
    runViewTransition(() => navigate(`/party/${party.id}`), ".ledger-heading");
  };

  return (
    <div className="relative overflow-hidden" style={{ borderRadius: 'var(--radius-lg)' }}>
      {waHref && (
        <div
          className="absolute inset-y-0 right-0 flex w-28 items-center justify-center"
          style={{ background: 'var(--received)', color: 'var(--ink-inverse)' }}
          inert={offsetX === 0}
        >
          <a
            href={waHref}
            target="_blank"
            rel="noreferrer"
            className="ds-tap flex flex-col justify-center items-center gap-0.5 text-xs font-semibold"
          >
            <MessageCircle className="h-4 w-4" />
            <span>{s.swipeRemind}</span>
          </a>
        </div>
      )}

      <div
        onTouchStart={(ev) => {
          if (!waHref) return;
          startXRef.current = ev.touches[0]?.clientX ?? null;
        }}
        onTouchMove={(ev) => {
          if (!waHref || startXRef.current === null) return;
          const dx = (ev.touches[0]?.clientX ?? 0) - startXRef.current;
          if (dx < 0) setOffsetX(Math.max(-96, dx));
          else setOffsetX(0);
        }}
        onTouchCancel={() => { startXRef.current = null; setOffsetX(0); }}
        onTouchEnd={() => {
          if (!waHref) return;
          setOffsetX((curr) => (curr < -48 ? -96 : 0));
          startXRef.current = null;
        }}
        style={{
          transform: `translateX(${offsetX}px)`,
          transition: startXRef.current === null ? 'transform var(--dur-fast) var(--ease-out)' : 'none',
        }}
      >
        <Surface variant="solid" className="flex items-center gap-2 p-3"
          style={{viewTransitionName: 'party-' + party.id}}>
          <button
            type="button"
            onClick={openLedger}
            className="ds-tap flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <PartyAvatar name={party.name} balance={party.balance} creditLimit={creditLimit} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                {party.name}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 break-all text-xs" style={{ color: 'var(--ink-muted)' }}>
                <span>{party.phone || (hasDue ? s.dueLabel : s.settledLabel)}</span>
                {limitPct !== null && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-xs font-semibold"
                    style={{
                      background: limitPct >= 80 ? 'var(--due-soft)' : 'var(--surface-2)',
                      color: limitPct >= 80 ? 'var(--due)' : 'var(--ink-muted)',
                    }}
                  >
                    {s.limitLabel(limitPct)}
                  </span>
                )}
              </div>
            </div>
            <div className="max-w-[38%] text-right">
              <Amount value={Math.abs(party.balance)} tone={hasDue ? 'due' : 'received'} size="md" className={`inline-block rounded-full px-2 py-1 ${hasDue ? 'bg-[var(--due-soft)]' : 'bg-[var(--received-soft)]'}`} />
              <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {hasDue ? s.dueLabel : s.settledLabel}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
          </button>

          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              title={s.sendWhatsApp}
              aria-label={`${s.sendWhatsApp} ${party.name}`}
              className="ds-tap hidden h-12 w-12 shrink-0 items-center justify-center rounded-full border transition-transform hover:scale-105 sm:inline-flex"
              style={{
                borderColor: 'var(--received)',
                background: 'var(--received-soft)',
                color: 'var(--received)',
              }}
            >
              <MessageCircle className="h-4 w-4" />
            </a>
          )}
        </Surface>
      </div>
    </div>
  );
}
