// OWNER: Tirth (apps/web). Quick action modals for History and Remind, reusing real data & existing whatsappReminder links.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ExternalLink, X } from 'lucide-react';
import type { LedgerEntry, PartyBalance, ShopMemory } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { data } from '../../config';
import { getReducedMotion } from '../../design/motion/useReducedMotion';
import { Amount, EmptyState, Sheet } from '../../design/primitives';
import { formatInr } from '../../i18n/strings';
import { AnswerCard } from '../cards/AnswerCard';
import { ConfirmCard } from '../cards/ConfirmCard';
import type { EngineMsg } from '../engine/store';
import { reminderFor } from '../parties/reminder';

// Keep only the closing presentation around for the native dialog's CSS exit.
// Focus, requests and the open state still follow the actual dismissal.
function useSheetPresence(open: boolean) {
  const [present, setPresent] = useState(false);
  useEffect(() => {
    if (open) {
      setPresent(document.documentElement.dataset.perf === 'full' && !getReducedMotion() &&
        CSS.supports('transition-behavior', 'allow-discrete'));
    } else if (present) {
      const timer = window.setTimeout(() => setPresent(false), 160);
      return () => window.clearTimeout(timer);
    }
  }, [open, present]);
  return open || present;
}

interface RecentDbRow {
  partyId: string;
  partyName: string;
  entry: LedgerEntry;
}

function shortTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  } catch {
    return '';
  }
}

export function HistoryModal({
  open,
  onClose,
  msgs,
  lastSavedId,
}: {
  open: boolean;
  onClose: () => void;
  msgs: EngineMsg[];
  lastSavedId?: string;
}) {
  const { strings: s } = useApp();
  const [dbRows, setDbRows] = useState<RecentDbRow[] | null>(null);
  const present = useSheetPresence(open);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setDbRows(null);
    (async () => {
      try {
        const balances = await data.balances();
        const top = [...balances]
          .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance))
          .slice(0, 8);
        const settled = await Promise.allSettled(
          top.map(async (p) => {
            const list = await data.ledger(p.id, 3);
            return list.map((entry) => ({ partyId: p.id, partyName: p.name, entry }));
          }),
        );
        const all: RecentDbRow[] = [];
        for (const r of settled) {
          if (r.status === 'fulfilled') all.push(...r.value);
        }
        all.sort((a, b) => Date.parse(b.entry.at) - Date.parse(a.entry.at));
        if (active) setDbRows(all.slice(0, 12));
      } catch {
        if (active) setDbRows([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [open]);

  if (!present) return null;

  const sessionEntries = [...msgs].reverse().filter((m) => m.kind === 'confirm' || m.kind === 'answer');
  const hasAny = sessionEntries.length > 0 || (dbRows !== null && dbRows.length > 0);

  return (
    <Sheet open={open} onClose={onClose} labelledBy="vm-history-title">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="vm-history-title" className="kj-serif text-xl" style={{ color: 'var(--text)' }}>
          {s.historySheetTitle}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={s.close}
          className="ds-tap grid h-12 w-12 place-items-center rounded-full border"
          style={{ borderColor: 'var(--hairline)' }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {dbRows === null && sessionEntries.length === 0 ? (
        <div className="space-y-2 py-2">
          <div className="ds-skeleton h-14 w-full" />
          <div className="ds-skeleton h-14 w-full" />
        </div>
      ) : !hasAny ? (
        <EmptyState
          illustration="ledger"
          title={s.historyEmptyTitle}
          body={s.historyEmptyBody}
        />
      ) : (
        <div className="ds-scroll max-h-[55dvh] space-y-2.5 overflow-y-auto pr-1">
          {sessionEntries.map((m) =>
            m.kind === 'confirm' ? (
              <ConfirmCard key={m.id} msg={m} isLatestActive={m.id === lastSavedId && !m.undone} />
            ) : (
              <AnswerCard key={m.id} msg={m} />
            ),
          )}

          {dbRows && dbRows.length > 0 && (
            <div className="pt-1">
              {dbRows.map((item, idx) => (
                <Link
                  key={`${item.partyId}-${item.entry.id}`}
                  to={`/party/${item.partyId}`}
                  onClick={onClose}
                  className="flex items-center justify-between gap-3 py-3 transition-opacity hover:opacity-80"
                  style={{
                    borderBottom: idx < dbRows.length - 1 ? '1px solid var(--hairline)' : undefined,
                  }}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold" style={{ color: 'var(--text)' }}>
                      {item.partyName}
                    </div>
                    <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                      {shortTime(item.entry.at)}
                      {item.entry.status === 'undone' ? ` · ${s.undoneBadge}` : ''}
                    </div>
                  </div>
                  <span
                    className={`ds-money shrink-0 text-sm font-semibold ${item.entry.status === 'undone' ? 'line-through opacity-60' : ''}`}
                    style={{
                      color:
                        item.entry.kind === 'payment_in'
                          ? 'var(--received)'
                          : item.entry.splits.some((sp) => sp.method === 'udhaar' && sp.amount > 0)
                            ? 'var(--due)'
                            : 'var(--text)',
                    }}
                  >
                    {formatInr(item.entry.total)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap justify-between gap-2 border-t pt-3" style={{ borderColor: 'var(--hairline)' }}>
        <Link to="/customers" onClick={onClose} className="kj-btn-secondary text-xs">
          {s.navCustomers}
        </Link>
        <Link to="/today" onClick={onClose} className="kj-btn-primary text-xs">
          {s.navToday}
        </Link>
      </div>
    </Sheet>
  );
}

export function RemindModal({
  open,
  onClose,
  memory,
}: {
  open: boolean;
  onClose: () => void;
  memory: ShopMemory;
}) {
  const { strings: s } = useApp();
  const [rows, setRows] = useState<PartyBalance[] | null>(null);
  const present = useSheetPresence(open);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError(false);
    setRows(null);
    data
      .balances('customer')
      .then((list) => {
        if (!active) return;
        setRows(list.filter((p) => p.balance > 0).sort((a, b) => b.balance - a.balance));
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!present) return null;

  return (
    <Sheet open={open} onClose={onClose} labelledBy="vm-remind-title">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="vm-remind-title" className="kj-serif text-xl" style={{ color: 'var(--text)' }}>
          {s.remindSheetTitle}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={s.close}
          className="ds-tap grid h-12 w-12 place-items-center rounded-full border"
          style={{ borderColor: 'var(--hairline)' }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mb-3 text-xs" style={{ color: 'var(--text-muted)' }}>
        {s.remindReviewHint}
      </p>

      {error ? (
        <EmptyState
          illustration="ledger"
          title={s.loadErrorTitle}
          body={s.loadErrorBody}
          actionLabel={s.close}
          onAction={onClose}
        />
      ) : rows === null ? (
        <div className="space-y-2">
          <div className="ds-skeleton h-14 w-full" />
          <div className="ds-skeleton h-14 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          illustration="diya"
          title={s.remindEmptyTitle}
          body={s.remindEmptyBody}
          actionLabel={s.close}
          onAction={onClose}
        />
      ) : (
        <div className="ds-scroll max-h-[52dvh] overflow-y-auto pr-1">
          {rows.map((p, idx) => {
            const href = reminderFor(p, memory, s);
            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
                style={{
                  borderBottom: idx < rows.length - 1 ? '1px solid var(--hairline)' : undefined,
                }}
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold" style={{ color: 'var(--text)' }}>
                    {p.name}
                  </div>
                  <div className="text-xs font-medium" style={{ color: 'var(--due)' }}>
                    <Amount value={p.balance} />
                  </div>
                </div>
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="kj-btn-primary inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs"
                  >
                    <span>{s.sendWhatsApp}</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {s.missingPhoneHint}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
