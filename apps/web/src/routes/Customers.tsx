// Customers route: shared URL-synced filter bar + inline customer analytics + filtered customer list below.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import type {
  CustomerInsightsResult,
  CustomerStatusFilter,
  DateRangeKey,
  PartyBalance,
  PaymentModeFilter,
} from '@vyapaar/core';
import { api, SHOP_ID, USER_ID } from '../config';
import { useEngineState } from '../features/engine/store';
import { CustomerInsightsSection } from '../features/insights/CustomerInsightsSection';
import { SharedFilterBar, type SharedFilterState } from '../features/insights/SharedFilterBar';
import { PartyList } from '../features/parties/PartyList';

const MODES: { id: PaymentModeFilter; label: string }[] = [
  { id: 'all', label: 'All modes' },
  { id: 'cash', label: 'Cash' },
  { id: 'upi', label: 'UPI' },
  { id: 'card', label: 'Card' },
];

const STATUSES: { id: CustomerStatusFilter; label: string }[] = [
  { id: 'all', label: 'All status' },
  { id: 'overdue30', label: 'Overdue 30+' },
  { id: 'near_limit', label: 'Near limit' },
  { id: 'new', label: 'Naya' },
  { id: '0-7', label: '0–7 din' },
  { id: '8-30', label: '8–30 din' },
];

export default function Customers() {
  const [params, setParams] = useSearchParams();
  const { dataVersion } = useEngineState();
  const [insights, setInsights] = useState<CustomerInsightsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const rawRange = params.get('range');
  const range: DateRangeKey =
    rawRange === 'today' || rawRange === '7d' || rawRange === '30d' || rawRange === 'month' || rawRange === 'custom'
      ? rawRange
      : '30d';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const compare = params.get('compare') !== '0';
  const rawMode = params.get('mode');
  const mode: PaymentModeFilter = rawMode === 'cash' || rawMode === 'upi' || rawMode === 'card' ? rawMode : 'all';
  const rawStatus = params.get('status');
  const status: CustomerStatusFilter =
    rawStatus === 'overdue30' || rawStatus === 'near_limit' || rawStatus === 'new' || rawStatus === '0-7' || rawStatus === '8-30' || rawStatus === '30+'
      ? rawStatus
      : 'all';

  const patchParams = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params);
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === 'all') next.delete(k);
        else next.set(k, v);
      }
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  const onSharedChange = useCallback(
    (patch: Partial<SharedFilterState>) => {
      const out: Record<string, string | undefined> = {};
      if (patch.range !== undefined) out.range = patch.range;
      if (patch.from !== undefined) out.from = patch.from;
      if (patch.to !== undefined) out.to = patch.to;
      if (patch.compare !== undefined) out.compare = patch.compare ? '1' : '0';
      patchParams(out);
    },
    [patchParams],
  );

  useEffect(() => {
    let live = true;
    setLoading(true);
    api
      .customerInsights({
        shopId: SHOP_ID,
        userId: USER_ID,
        range,
        from: range === 'custom' ? from : undefined,
        to: range === 'custom' ? to : undefined,
        mode,
      })
      .then((res) => {
        if (live) setInsights(res);
      })
      .catch(() => {
        if (live) setInsights(null);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [range, from, to, mode, dataVersion, reloadTick]);

  const metaById = useMemo(
    () => new Map((insights?.partyMeta ?? []).map((m) => [m.partyId, m])),
    [insights],
  );

  const partyPredicate = useCallback(
    (p: PartyBalance) => {
      if (!insights) return true;
      const meta = metaById.get(p.id);
      if (mode !== 'all' && meta && !meta.paymentModes.includes(mode)) return false;
      if (status === 'all') return true;
      if (!meta) return false;
      if (status === 'overdue30' || status === '30+') return meta.overdue30;
      if (status === 'near_limit') return meta.nearLimit;
      if (status === 'new') return meta.isNew;
      if (status === '0-7' || status === '8-30') return meta.ageBucket === status;
      return true;
    },
    [insights, metaById, mode, status],
  );

  return (
    <PartyList
      type="customer"
      hideSummaryIsland
      partyPredicate={partyPredicate}
      headerSlot={
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="ds-display text-[length:var(--heading)]">Customers</h1>
            {insights && (
              <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {insights.range.label} · {insights.range.from} → {insights.range.to}
              </span>
            )}
          </div>

          <SharedFilterBar
            value={{ range, from, to, compare }}
            onChange={onSharedChange}
            extra={
              <>
                <select
                  aria-label="Payment mode"
                  value={mode}
                  onChange={(e) => patchParams({ mode: e.target.value })}
                  className="shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}
                >
                  {MODES.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
                <select
                  aria-label="Customer status"
                  value={status}
                  onChange={(e) => patchParams({ status: e.target.value })}
                  className="shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}
                >
                  {STATUSES.map((st) => (
                    <option key={st.id} value={st.id}>{st.label}</option>
                  ))}
                </select>
              </>
            }
          />

          {loading && !insights ? (
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="ds-skeleton h-24 rounded-2xl" />
              ))}
            </div>
          ) : insights ? (
            <CustomerInsightsSection
              data={insights}
              compare={compare}
              status={status}
              onStatusChange={(next) => patchParams({ status: next })}
              onReminded={() => setReloadTick((n) => n + 1)}
            />
          ) : null}
        </div>
      }
    />
  );
}
