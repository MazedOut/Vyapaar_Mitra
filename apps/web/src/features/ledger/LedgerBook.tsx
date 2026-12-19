// OWNER: Tirth (apps/web). LedgerBook: ruled khata paper view, Load more pagination (+50), cached memory, skeleton, empty & error states.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import type { LedgerEntry, PartyBalance, ShopMemory } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { api, data, SHOP_ID, USER_ID } from '../../config';
import { CountUp } from '../../design/motion/CountUp';
import { Stagger } from '../../design/motion/Stagger';
import { Badge, Button, EmptyState, LedgerSkeleton, Surface } from '../../design/primitives';
import { PaintedBand } from '../../design/primitives/Editorial';
import { engineStore, useEngineState } from '../engine/store';
import { formatInr } from '../../i18n/strings';
import { LedgerRow } from './LedgerRow';
import { ReminderBar } from './ReminderBar';
import { PartyDetailInsights } from '../insights/PartyDetailInsights';

const UpiQrCard = lazy(() => import('./UpiQrCard'));
const PAGE_STEP = 50;

function computeRunningBalances(entries: LedgerEntry[], balance: number): { entry: LedgerEntry; running: number }[] {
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
  const { dataVersion, memory: engineMemory } = useEngineState();
  const [party, setParty] = useState<PartyBalance | null>(null);
  const [rows, setRows] = useState<LedgerEntry[]>([]);
  const [limit, setLimit] = useState(PAGE_STEP);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [memory, setMemory] = useState<ShopMemory | null>(() => engineMemory ?? null);
  const memoryRef = useRef<ShopMemory | null>(engineMemory ?? null);
  const prevPartyRef = useRef<string>(partyId);
  const [showQr, setShowQr] = useState(false);
  const [limitDraft, setLimitDraft] = useState('');
  const [limitMsg, setLimitMsg] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);

  // Reset pagination when navigating to a different party
  useEffect(() => {
    if (prevPartyRef.current !== partyId) {
      prevPartyRef.current = partyId;
      setLimit(PAGE_STEP);
      setHasMore(false);
      setShowQr(false);
      setLoading(true);
    }
  }, [partyId]);

  const load = useCallback(async (fetchLimit: number, loadMem: boolean) => {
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
        data.ledger(partyId, fetchLimit),
        loadMem || !memoryRef.current ? data.loadMemory() : Promise.resolve(memoryRef.current),
      ]);
      if (!p) {
        setNotFound(true);
        return;
      }
      setParty(p);
      setRows(ledgerRows);
      setHasMore(ledgerRows.length >= fetchLimit);
      setLastUpdated(new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }));
      memoryRef.current = mem;
      setMemory(mem);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [partyId]);

  // Reload memory only when party changes or memory is missing; never on dataVersion bumps alone
  const lastMemPartyRef = useRef<string | null>(null);
  useEffect(() => {
    const needMem = lastMemPartyRef.current !== partyId || !memoryRef.current;
    lastMemPartyRef.current = partyId;
    void load(limit, needMem);
  }, [load, partyId, limit, dataVersion]);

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
          onAction={() => void load(limit, !memoryRef.current)}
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
  const memParty = memory.parties.find((p) => p.id === party.id);
  const creditLimit = memParty?.creditLimit;
  const overLimit = party.type === 'customer' && Boolean(creditLimit && creditLimit > 0 && party.balance > creditLimit);

  const saveCreditLimit = async () => {
    const num = Number(limitDraft);
    if (!Number.isFinite(num) || num < 0) return;
    setLimitMsg(null);
    try {
      const text = `${party.name.split(' ')[0]} ki limit ${num}`;
      const res = await api.sendMessage({ shopId: SHOP_ID, userId: USER_ID, text, source: 'text' });
      if (res.needsConfirmation && res.confirmationId) {
        engineStore.set({ pending: res.envelope, pendingMs: res.latencyMs, pendingId: res.confirmationId });
        setLimitMsg(res.confirmQuestion ?? 'Confirm card par pakka karo.');
        return;
      }
      setLimitMsg(res.reply);
      setLimitDraft('');
      const refreshed = await data.loadMemory();
      memoryRef.current = refreshed;
      setMemory(refreshed);
      engineStore.bumpData();
    } catch (e) {
      setLimitMsg(e instanceof Error ? e.message : 'Limit update nahi hui.');
    }
  };

  return (
    <div className="ds-scroll flex h-full flex-col overflow-y-auto">
      <PaintedBand className="-mb-2" />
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

        <Surface variant="paper" className="ledger-heading ds-ruled mb-4 p-6 pl-12" style={{ viewTransitionName: 'party-' + party.id }}>
          <h1 className="ds-editorial break-words text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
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
          {party.type === 'customer' && (
            <div className="mt-3 border-t pt-2.5 text-xs space-y-1.5" style={{ borderColor: 'var(--line-subtle)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span style={{ color: overLimit ? 'var(--due)' : 'var(--ink-muted)' }}>
                  Credit limit: {creditLimit ? formatInr(creditLimit) : 'Not set'}
                  {overLimit ? ' · Limit cross ho gayi!' : ''}
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    placeholder="₹ limit"
                    value={limitDraft}
                    onChange={(e) => setLimitDraft(e.target.value)}
                    className="w-24 rounded border px-2 py-1 text-xs"
                    style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
                  />
                  <button
                    type="button"
                    onClick={() => void saveCreditLimit()}
                    disabled={limitDraft === ''}
                    className="rounded border px-2.5 py-1 font-semibold disabled:opacity-50"
                    style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    Set
                  </button>
                </div>
              </div>
              {limitMsg && <p style={{ color: 'var(--ink-muted)' }}>{limitMsg}</p>}
            </div>
          )}
        </Surface>

        {showQr && hasDue && (
          <div className="mb-4" ref={(node) => { if (node) node.scrollIntoView({ block: 'center' }); }}>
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

        <div className="my-4 h-px w-full" style={{ background: 'var(--hairline)' }} aria-hidden="true" />

        <PartyDetailInsights partyId={party.id} />

        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            {s.ledgerTitle}
          </h2>
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {hasMore ? s.entriesMoreLabel(rows.length) : s.entriesLabel(rows.length)}
            {lastUpdated ? ` · ${s.lastUpdatedLabel(lastUpdated)}` : ''}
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
            {hasMore && (
              <div className="pt-2 text-center">
                <Button
                  variant="outline"
                  disabled={loadingMore}
                  onClick={() => {
                    setLoadingMore(true);
                    setLimit((n) => n + PAGE_STEP);
                  }}
                >
                  {loadingMore ? s.loading : s.loadMore}
                </Button>
              </div>
            )}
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
