// Suppliers route: shared URL-synced filter bar + inline supplier analytics + pay schedule + price alerts + list below.
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { DateRangeKey, PartyBalance, SupplierInsightsResult } from '@vyapaar/core';
import { api, SHOP_ID, USER_ID } from '../config';
import { useEngineState } from '../features/engine/store';
import { SharedFilterBar, type SharedFilterState } from '../features/insights/SharedFilterBar';
import { SupplierInsightsSection } from '../features/insights/SupplierInsightsSection';
import { PartyList } from '../features/parties/PartyList';
import { ReorderPanel } from '../features/parties/ReorderPanel';
import { SupplierPriceComparison } from '../features/parties/SupplierPriceComparison';

export default function Suppliers() {
  const [params, setParams] = useSearchParams();
  const { dataVersion } = useEngineState();
  const [insights, setInsights] = useState<SupplierInsightsResult | null>(null);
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
  const supplierId = params.get('supplier') ?? 'all';
  const itemId = params.get('item') ?? 'all';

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
      .supplierInsights({
        shopId: SHOP_ID,
        userId: USER_ID,
        range,
        from: range === 'custom' ? from : undefined,
        to: range === 'custom' ? to : undefined,
        supplierId: supplierId !== 'all' ? supplierId : undefined,
        itemId: itemId !== 'all' ? itemId : undefined,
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
  }, [range, from, to, supplierId, itemId, dataVersion, reloadTick]);

  const partyPredicate = useCallback(
    (p: PartyBalance) => supplierId === 'all' || p.id === supplierId,
    [supplierId],
  );

  return (
    <PartyList
      type="supplier"
      hideSummaryIsland
      hideRemindAll
      partyPredicate={partyPredicate}
      headerSlot={
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="ds-display text-[length:var(--heading)]">Suppliers</h1>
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
                  aria-label="Supplier filter"
                  value={supplierId}
                  onChange={(e) => patchParams({ supplier: e.target.value })}
                  className="shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}
                >
                  <option value="all">All suppliers</option>
                  {(insights?.suppliers ?? []).map((sup) => (
                    <option key={sup.id} value={sup.id}>{sup.name}</option>
                  ))}
                </select>
                <select
                  aria-label="Item filter"
                  value={itemId}
                  onChange={(e) => patchParams({ item: e.target.value })}
                  className="shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}
                >
                  <option value="all">All items</option>
                  {(insights?.items ?? []).map((it) => (
                    <option key={it.id} value={it.id}>{it.name}</option>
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
            <SupplierInsightsSection
              data={insights}
              compare={compare}
              selectedItemId={itemId}
              onSelectItem={(nextId) => patchParams({ item: nextId })}
              onRefresh={() => setReloadTick((n) => n + 1)}
            />
          ) : null}
        </div>
      }
      footer={
        <>
          <ReorderPanel />
          <SupplierPriceComparison />
        </>
      }
    />
  );
}
