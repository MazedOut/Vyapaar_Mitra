// OWNER: Tirth (apps/web). PartyRow with 8px axis-locked swipe, single-open coordination, scroll/outside close, keyboard/SR menu below sm.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ChevronRight, MessageCircle, MoreVertical } from 'lucide-react';
import { reminderFor } from './reminder';
import type { KhataScoreResult, PartyBalance, ShopMemory } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { sound } from '../../audio/sound';
import { runViewTransition } from '../../design/motion/useViewTransition';
import { Amount, Surface } from '../../design/primitives';
import { PartyAvatar } from './PartyAvatar';

export function PartyRow({
  party,
  creditLimit,
  khataScore,
  memory,
  isOpen,
  onOpenChange,
  onSwipeStateChange,
}: {
  party: PartyBalance;
  creditLimit?: number;
  khataScore?: KhataScoreResult;
  memory?: ShopMemory;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSwipeStateChange?: (swiping: boolean) => void;
}) {
  const { strings: s } = useApp();
  const navigate = useNavigate();
  const [dragX, setDragX] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const startRef = useRef<{ x: number; y: number; axis: 'none' | 'x' | 'y' } | null>(null);

  const hasDue = party.balance > 0;
  const waHref = reminderFor(party, memory, s);
  const offsetX = dragX !== null ? dragX : isOpen && waHref ? -96 : 0;

  // Close row / mobile action menu on outside tap
  useEffect(() => {
    if (!isOpen && !menuOpen) return;
    const onPointerDown = (ev: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        if (isOpen) onOpenChange(false);
        if (menuOpen) setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen, menuOpen, onOpenChange]);

  const limitPct =
    hasDue && creditLimit && creditLimit > 0
      ? Math.min(999, Math.round((party.balance / creditLimit) * 100))
      : null;

  const openLedger = () => {
    onOpenChange(false);
    setMenuOpen(false);
    sound.play('nav');
    runViewTransition(() => navigate(`/party/${party.id}`, { state: { partyType: party.type } }), '.ledger-heading');
  };

  return (
    <div ref={containerRef} className="relative overflow-hidden" style={{ borderRadius: 'var(--radius-lg)' }}>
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
            className="ds-tap flex flex-col items-center justify-center gap-0.5 text-xs font-semibold"
          >
            <MessageCircle className="h-4 w-4" />
            <span>{s.swipeRemind}</span>
          </a>
        </div>
      )}

      <div
        onTouchStart={(ev) => {
          if (!waHref) return;
          const t = ev.touches[0];
          if (!t) return;
          startRef.current = { x: t.clientX, y: t.clientY, axis: 'none' };
        }}
        onTouchMove={(ev) => {
          const st = startRef.current;
          if (!waHref || !st) return;
          const t = ev.touches[0];
          if (!t) return;
          const dx = t.clientX - st.x;
          const dy = t.clientY - st.y;
          if (st.axis === 'none') {
            if (Math.hypot(dx, dy) < 8) return;
            st.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            if (st.axis === 'x') onSwipeStateChange?.(true);
          }
          if (st.axis !== 'x') return;
          const base = isOpen ? -96 : 0;
          setDragX(Math.min(0, Math.max(-96, base + dx)));
        }}
        onTouchCancel={() => {
          startRef.current = null;
          setDragX(null);
          onSwipeStateChange?.(false);
        }}
        onTouchEnd={() => {
          const st = startRef.current;
          if (!waHref) return;
          if (st?.axis === 'x' && dragX !== null) {
            onOpenChange(dragX < -48);
          }
          startRef.current = null;
          setDragX(null);
          onSwipeStateChange?.(false);
        }}
        style={{
          touchAction: 'pan-y',
          transform: `translateX(${offsetX}px)`,
          transition: dragX === null ? 'transform var(--dur-fast) var(--ease-out)' : 'none',
        }}
      >
        <Surface variant="solid" className="flex items-center gap-2 p-3" style={{ viewTransitionName: 'party-' + party.id }}>
          <button
            type="button"
            onClick={openLedger}
            className="ds-tap flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <PartyAvatar name={party.name} balance={party.balance} creditLimit={creditLimit} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                <span className="truncate">{party.name}</span>
                {khataScore && (
                  <span
                    title="Khata score (beta) — repayment speed & history"
                    className="rounded-full border px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      borderColor:
                        khataScore.band === 'good'
                          ? 'var(--received)'
                          : khataScore.band === 'risk'
                            ? 'var(--due)'
                            : 'var(--line)',
                      color:
                        khataScore.band === 'good'
                          ? 'var(--received)'
                          : khataScore.band === 'risk'
                            ? 'var(--due)'
                            : 'var(--ink-muted)',
                      background:
                        khataScore.band === 'good'
                          ? 'var(--received-soft)'
                          : khataScore.band === 'risk'
                            ? 'var(--due-soft)'
                            : 'transparent',
                    }}
                  >
                    {khataScore.band === 'new' ? s.khataNew : khataScore.score !== null ? `${khataScore.score}` : '—'} beta
                  </span>
                )}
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
              <Amount
                value={Math.abs(party.balance)}
                tone={hasDue ? 'due' : 'received'}
                size="md"
                className={`inline-block rounded-full px-2 py-1 ${hasDue ? 'bg-[var(--due-soft)]' : 'bg-[var(--received-soft)]'}`}
              />
              <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {hasDue ? s.dueLabel : s.settledLabel}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
          </button>

          {waHref && (
            <>
              {/* Mobile/keyboard accessible overflow button below sm */}
              <button
                type="button"
                aria-label={`${s.rowActionsLabel}: ${party.name}`}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="ds-tap grid h-12 w-12 shrink-0 place-items-center rounded-full border sm:hidden"
                style={{ borderColor: 'var(--line)', background: 'var(--surface-2)', color: 'var(--ink)' }}
              >
                <MoreVertical className="h-4 w-4" />
              </button>

              {/* Desktop/tablet direct WhatsApp button */}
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
            </>
          )}
        </Surface>
      </div>

      {waHref && menuOpen && (
        <div
          className="mt-1.5 flex justify-end sm:hidden"
          role="menu"
        >
          <a
            role="menuitem"
            href={waHref}
            target="_blank"
            rel="noreferrer"
            onClick={() => setMenuOpen(false)}
            className="ds-tap inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold"
            style={{
              borderColor: 'var(--received)',
              background: 'var(--received-soft)',
              color: 'var(--received)',
            }}
          >
            <MessageCircle className="h-4 w-4" />
            <span>{s.sendWhatsApp}</span>
          </a>
        </div>
      )}
    </div>
  );
}
