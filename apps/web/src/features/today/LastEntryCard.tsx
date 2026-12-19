// OWNER: Tirth (apps/web). Compact frosted LastEntryCard showing the real latest saved transaction above CounterStats.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { LedgerEntry } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { data } from '../../config';
import { formatInr, type Strings } from '../../i18n/strings';
import { useEngineState } from '../engine/store';

type TxKind = 'udhaar' | 'paid' | 'cash' | 'upi' | 'purchase' | 'payment_out';

interface LastEntryView {
  key: string;
  partyId?: string;
  partyName: string;
  atIso: string;
  amount: number;
  kind: TxKind;
}

const SAVED_INTENTS = new Set(['sale', 'payment_in', 'purchase', 'payment_out']);

function formatEntryTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(d);
  } catch {
    return '';
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function classifySplits(
  intent: string,
  splits: { method: 'upi' | 'cash' | 'card' | 'udhaar'; amount: number }[],
): TxKind {
  if (intent === 'payment_in') return 'paid';
  if (intent === 'payment_out') return 'payment_out';
  if (intent === 'purchase') return 'purchase';
  if (splits.some((sp) => sp.method === 'udhaar' && sp.amount > 0)) return 'udhaar';
  if (splits.some((sp) => sp.method === 'upi' && sp.amount > 0)) return 'upi';
  return 'cash';
}

function badgeMeta(kind: TxKind, s: Strings): { label: string; bg: string; ink: string } {
  switch (kind) {
    case 'udhaar':
      return { label: s.txBadgeUdhaar, bg: 'var(--badge-udhaar-bg)', ink: 'var(--badge-udhaar-ink)' };
    case 'paid':
      return { label: s.txBadgePaid, bg: 'var(--badge-paid-bg)', ink: 'var(--badge-paid-ink)' };
    case 'upi':
      return { label: s.txBadgeUpi, bg: 'var(--badge-upi-bg)', ink: 'var(--badge-upi-ink)' };
    case 'purchase':
      return { label: s.txBadgePurchase, bg: 'var(--badge-udhaar-bg)', ink: 'var(--badge-udhaar-ink)' };
    case 'payment_out':
      return { label: s.txBadgePaymentOut, bg: 'var(--badge-upi-bg)', ink: 'var(--badge-upi-ink)' };
    default:
      return { label: s.txBadgeCash, bg: 'var(--badge-cash-bg)', ink: 'var(--badge-cash-ink)' };
  }
}

export function LastEntryCard() {
  const { strings: s } = useApp();
  const { msgs, dataVersion } = useEngineState();
  const [fetched, setFetched] = useState<LastEntryView | null>(null);

  // Instant update from the most recent active saved message in this session (zero extra requests).
  const liveMsgEntry = useMemo<LastEntryView | null>(() => {
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m.kind !== 'confirm' || m.undone || !m.env) continue;
      const action = m.env.action;
      if (!SAVED_INTENTS.has(action.intent)) continue;
      const splits = 'splits' in action ? action.splits : [];
      const amount = 'total' in action ? action.total : 'amount' in action ? action.amount : 0;
      const party = 'party' in action ? action.party : undefined;
      return {
        key: `msg-${m.id}`,
        partyId: party?.id,
        partyName: party?.name?.trim() || s.walkInSaleLabel,
        atIso: m.env.at || new Date(m.savedAt ?? Date.now()).toISOString(),
        amount,
        kind: classifySplits(action.intent, splits),
      };
    }
    return null;
  }, [msgs, s.walkInSaleLabel]);

  // Hydrate once (and when dataVersion bumps after an undo/save without a session message) from real DB records.
  useEffect(() => {
    if (liveMsgEntry) return;
    let active = true;
    (async () => {
      try {
        const balances = await data.balances();
        // Prioritize parties with outstanding balances; cap concurrent lookups to stay light on mobile.
        const candidates = [...balances]
          .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance))
          .slice(0, 12);
        const results = await Promise.allSettled(
          candidates.map(async (p) => {
            const rows: LedgerEntry[] = await data.ledger(p.id, 1);
            const activeRow = rows.find((r) => r.status === 'active');
            return activeRow ? { party: p, row: activeRow } : null;
          }),
        );
        let newest: { partyId: string; partyName: string; row: LedgerEntry; ts: number } | null = null;
        for (const r of results) {
          if (r.status !== 'fulfilled' || !r.value) continue;
          const ts = Date.parse(r.value.row.at);
          if (!Number.isFinite(ts)) continue;
          if (!newest || ts > newest.ts) {
            newest = {
              partyId: r.value.party.id,
              partyName: r.value.party.name,
              row: r.value.row,
              ts,
            };
          }
        }
        if (!active) return;
        if (newest) {
          setFetched({
            key: `db-${newest.row.id}`,
            partyId: newest.partyId,
            partyName: newest.partyName,
            atIso: newest.row.at,
            amount: newest.row.total,
            kind: classifySplits(newest.row.kind, newest.row.splits),
          });
        } else {
          setFetched(null);
        }
      } catch {
        if (active) setFetched(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [liveMsgEntry, dataVersion]);

  const entry = liveMsgEntry ?? fetched;
  if (!entry) return null;

  const badge = badgeMeta(entry.kind, s);
  const timeStr = formatEntryTime(entry.atIso);
  const target = entry.partyId ? `/party/${entry.partyId}` : '/today';

  return (
    <article
      key={entry.key}
      aria-live="polite"
      className="vm-last-entry vm-last-entry-enter flex w-full flex-col gap-3 px-4 py-3.5 sm:min-h-[82px] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-3"
    >
      <div className="flex min-w-0 items-center gap-3 sm:flex-1">
        <span
          aria-hidden="true"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-sm font-medium sm:h-[50px] sm:w-[50px]"
          style={{ background: 'var(--avatar-pastel-bg)', color: 'var(--avatar-pastel-ink)' }}
        >
          {getInitials(entry.partyName)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px]" style={{ color: 'var(--text-muted)' }}>
            {s.lastEntryLabel}
            {timeStr ? ` · ${timeStr}` : ''}
          </div>
          <div className="truncate text-[16px] font-semibold leading-snug" style={{ color: 'var(--text)' }}>
            {entry.partyName}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2.5 sm:shrink-0 sm:justify-end sm:gap-3.5">
        <span
          className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
          style={{ background: badge.bg, color: badge.ink }}
        >
          {badge.label}
        </span>
        <span
          className="ds-money whitespace-nowrap text-[24px] leading-none sm:text-[28px]"
          style={{ color: 'var(--text)' }}
        >
          {formatInr(entry.amount)}
        </span>
        <span className="hidden h-7 w-px sm:block" style={{ background: 'var(--hairline)' }} aria-hidden="true" />
        <Link
          to={target}
          className="inline-flex min-h-[40px] shrink-0 items-center rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-transform hover:-translate-y-px active:scale-[0.97]"
          style={{
            borderColor: 'var(--outline-strong)',
            color: 'var(--text)',
            background: 'transparent',
          }}
        >
          {s.viewLedgerLabel}
        </Link>
      </div>
    </article>
  );
}
