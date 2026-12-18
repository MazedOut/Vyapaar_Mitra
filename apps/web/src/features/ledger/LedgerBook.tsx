// OWNER: Tirth (apps/web). LedgerBook: ruled khata paper view with running balances, skeleton, empty & error states.
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import type { LedgerEntry, PartyBalance, ShopMemory } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { data } from '../../config';
import { CountUp } from '../../design/motion/CountUp';
import { Stagger } from '../../design/motion/Stagger';
import { Badge, EmptyState, LeafDividerMotif, LedgerSkeleton, Surface } from '../../design/primitives';
import { useEngineState } from '../engine/store';
import { LedgerRow } from './LedgerRow';
import { ReminderBar } from './ReminderBar';

const UpiQrCard = lazy(() => import('./UpiQrCard'));

function computeRunningBalances(entries: LedgerEntry[], balance: number): { entry: LedgerEntry; running: number }[] {
  // Work backwards from the full balance even when older entries are outside the page.
  let bal = balance;
  const byId = new Map<string, number>();
  for (const e of entries) {
    byId.set(e.id, bal);
    if (e.status === 'active') {
      if (e.kind === 'sale') {
        bal -= e.splits.filter((sp) => sp.method === 'udhaar').reduce((acc, sp) => acc + sp.amount, 0);
      } else if (e.kind === 'purchase') {
        bal -= e.total;
      } else if (e.kind === 'payment_in' || e.kind === 'payment_out') {
        bal += e.total;
      }
    }
  }
  return entries.map((entry) => ({ entry, running: byId.get(entry.id) ?? 0 }));
}

export function LedgerBook({ partyId }: { partyId: string }) {
  const { strings: s } = useApp();
  const { dataVersion } = useEngineState();
  const [party, setParty] = useState<PartyBalance | null>(null);
  const [rows, setRows] = useState<LedgerEntry[]>([]);
  const [memory, setMemory] = useState<ShopMemory | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    if (!partyId) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setError(false);
    setNotFound(false);
    try {
      const [p, ledgerRows, mem] = await Promise.all([
        data.balanceOf(partyId),
        data.ledger(partyId, 50),
        data.loadMemory(),
      ]);
      if (!p) {
        setNotFound(true);
        return;
      }
      setParty(p);
      setRows(ledgerRows);
      setMemory(mem);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [partyId]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const withRunning = useMemo(() => computeRunningBalances(rows, party?.balance ?? 0), [rows, party]);

  if (loading) return <LedgerSkeleton />;
  if (error) {
    return (
      <div className="p-4">
        <EmptyState
          illustration="ledger"
          title={s.loadErrorTitle}
          body={s.loadErrorBody}
          actionLabel={s.retry}
          onAction={() => void load()}
        />
      </div>
    );
  }
  if (notFound || !party || !memory) {
    return (
      <EmptyState
        illustration="ledger"
        title={s.ledgerNotFoundTitle}
        body={s.ledgerNotFoundBody}
        actionLabel={s.back}
        actionTo="/customers"
      />
    );
  }

  const backTo = party.type === 'supplier' ? '/suppliers' : '/customers';
  const hasDue = party.balance > 0;

  return (
    <div className="ds-scroll flex h-full flex-col overflow-y-auto">
      <div className="page flex w-full flex-1 flex-col">
        <div className="mb-3 flex items-center justify-between">
          <Link
            to={backTo}
            className="ds-tap inline-flex items-center gap-1.5 rounded-full px-2 text-sm font-semibold"
            style={{ color: 'var(--ink-muted)' }}
          >
            <ArrowLeft className="h-4 w-4" />
            {s.back}
          </Link>
          <Badge tone="neutral">{party.type === 'supplier' ? s.supplierRole : s.customerRole}</Badge>
        </div>

        <Surface variant="paper" className="ledger-heading ds-ruled mb-4 p-6 pl-12" style={{viewTransitionName: "party-" + party.id}}>
          <h1 className="ds-editorial text-3xl font-semibold break-words" style={{ color: 'var(--ink)' }}>
            {party.name}
          </h1>
          {party.phone && (
            <div className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
              {party.phone}
            </div>
          )}

          <div
            className="mt-4 flex flex-wrap items-baseline justify-between border-t pt-3"
            style={{ borderColor: 'var(--line-subtle)' }}
          >
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
              {hasDue ? s.dueLabel : s.settledLabel}
            </span>
            <span
              className="ds-display ds-money text-3xl font-semibold"
              style={{ color: hasDue ? 'var(--due)' : 'var(--received)' }}
            >
              <CountUp value={Math.abs(party.balance)} />
            </span>
          </div>
        </Surface>

        {showQr && hasDue && (
          <div className="mb-4" ref={node => { if (node) node.scrollIntoView({block:"center"}); }}>
            <Suspense
              fallback={
                <Surface variant="paper" className="p-6 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
                  {s.loading}
                </Surface>
              }
            >
              <UpiQrCard memory={memory} partyName={party.name} amount={party.balance} />
            </Suspense>
          </div>
        )}

        <LeafDividerMotif />

        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            {s.ledgerTitle}
          </h2>
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {s.entriesLabel(rows.length)}
          </span>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            illustration="ledger"
            title={s.ledgerEmptyTitle}
            body={s.ledgerEmptyBody}
            actionLabel={s.goToMic}
            actionTo="/"
          />
        ) : (
          <div className="space-y-2.5 pb-4">
            {withRunning.map(({ entry, running }, i) => (
              <Stagger key={entry.id} index={i} stepMs={40}>
                <LedgerRow entry={entry} runningBalance={running} />
              </Stagger>
            ))}
          </div>
        )}
      </div>

      <ReminderBar
        party={party}
        memory={memory}
        showQr={showQr}
        onToggleQr={() => setShowQr((v) => !v)}
      />
    </div>
  );
}
