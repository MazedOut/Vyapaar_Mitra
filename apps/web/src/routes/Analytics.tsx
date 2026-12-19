// OWNER: Tirth (apps/web). Basic Analytics page (recharts) driven strictly by real API queries.
import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnalyticsResponse } from '@vyapaar/api-client';
import { api, SHOP_ID, USER_ID } from '../config';
import { useEngineState } from '../features/engine/store';
import { formatInr } from '../i18n/strings';
import { useApp } from '../app/Providers';

export default function Analytics() {
  const { strings: s } = useApp();
  const { dataVersion } = useEngineState();
  const [bundle, setBundle] = useState<AnalyticsResponse | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.analytics({ shopId: SHOP_ID, userId: USER_ID, days: 30 });
      setBundle(res);
      setSelectedItemId((prev) => prev || res.buyPriceHistory[0]?.itemId || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analytics load nahi ho paya.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading) {
    return <div className="p-4 text-sm" style={{ color: 'var(--ink-muted)' }}>Analytics load ho raha hai…</div>;
  }

  if (error || !bundle) {
    return (
      <div className="p-4 space-y-2 text-sm">
        <p style={{ color: 'var(--due)' }}>{error ?? 'Data available nahi hai.'}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded border px-3 py-1.5 text-xs font-medium"
          style={{ borderColor: 'var(--line)' }}
        >
          Retry
        </button>
      </div>
    );
  }

  const selectedSeries =
    bundle.buyPriceHistory.find((s) => s.itemId === selectedItemId) ?? bundle.buyPriceHistory[0];

  return (
    <div className="ds-scroll h-full overflow-y-auto">
      <div className="page space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="ds-display text-[length:var(--heading)]">Analytics</h1>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {bundle.shopName} · {bundle.transactionCount} transactions · source: {bundle.storage}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded border px-3 py-1.5 text-xs font-medium"
            style={{ borderColor: 'var(--line)' }}
          >
            Refresh
          </button>
        </div>

        {/* 1. Udhaar ageing (0-7 / 8-30 / 30+ days) */}
        <section className="rounded-xl border p-4 space-y-2" style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)' }}>
          <h2 className="text-sm font-semibold">
            Udhaar ageing (Total due: {formatInr(bundle.udhaarAgeing.totalDue)})
          </h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bundle.udhaarAgeing.buckets}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="label" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(val) => formatInr(Number(val))} />
                <Bar dataKey="amount" name="Due ₹" fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 2. Top customers by dues + Khata score (beta) */}
        <section className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)' }}>
          <h2 className="text-sm font-semibold">Top customers by dues</h2>
          {bundle.topCustomers.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>Abhi koi pending udhaar nahi hai.</p>
          ) : (
            <>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bundle.topCustomers} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis type="number" fontSize={12} />
                    <YAxis type="category" dataKey="name" width={110} fontSize={12} />
                    <Tooltip formatter={(val) => formatInr(Number(val))} />
                    <Bar dataKey="balance" name="Due ₹" fill="#dc2626" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--line)' }}>
                      <th className="py-1.5 pr-2">Customer</th>
                      <th className="py-1.5 pr-2 text-right">Due</th>
                      <th className="py-1.5 pr-2 text-right">Oldest</th>
                      <th className="py-1.5 text-right">Khata score (beta)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.topCustomers.map((c) => (
                      <tr key={c.partyId} style={{ borderBottom: '1px solid var(--line-subtle)' }}>
                        <td className="py-1.5 pr-2">{c.name}</td>
                        <td className="py-1.5 pr-2 text-right font-medium">{formatInr(c.balance)}</td>
                        <td className="py-1.5 pr-2 text-right">{c.oldestUnpaidDays !== null ? `${c.oldestUnpaidDays}d` : '—'}</td>
                        <td className="py-1.5 text-right">
                          {c.khataScore.band === 'new' ? s.khataNew : c.khataScore.score !== null ? `${c.khataScore.score}/100` : '—'} beta
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* 3. 30-day collection trend */}
        <section className="rounded-xl border p-4 space-y-2" style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)' }}>
          <h2 className="text-sm font-semibold">30-day collection trend</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={bundle.collectionTrend}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="label" fontSize={11} interval={4} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(val) => formatInr(Number(val))} />
                <Legend />
                <Line type="monotone" dataKey="total" name="Total" stroke="#2563eb" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="upi" name="UPI" stroke="#16a34a" strokeWidth={1.5} dot={false} />
                <Line type="monotone" dataKey="cash" name="Cash" stroke="#ea580c" strokeWidth={1.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 4. Spend by supplier */}
        <section className="rounded-xl border p-4 space-y-2" style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)' }}>
          <h2 className="text-sm font-semibold">Spend by supplier</h2>
          {bundle.supplierSpend.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>Abhi koi supplier purchase nahi hai.</p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bundle.supplierSpend}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="supplierName" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(val) => formatInr(Number(val))} />
                  <Legend />
                  <Bar dataKey="totalSpend" name="Purchased ₹" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="due" name="Due ₹" fill="#dc2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* 5. Buy-price history per item */}
        <section className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Buy-price history per item</h2>
            {bundle.buyPriceHistory.length > 0 && (
              <select
                value={selectedSeries?.itemId ?? ''}
                onChange={(e) => setSelectedItemId(e.target.value)}
                aria-label="Select item"
                className="rounded border px-2 py-1 text-xs"
                style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}
              >
                {bundle.buyPriceHistory.map((item) => (
                  <option key={item.itemId} value={item.itemId}>
                    {item.itemName} ({item.unit})
                  </option>
                ))}
              </select>
            )}
          </div>
          {!selectedSeries || selectedSeries.points.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>Abhi koi buy-price history record nahi hui.</p>
          ) : (
            <>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                Latest: {formatInr(selectedSeries.latestPrice)}/{selectedSeries.unit}
                {selectedSeries.changePct !== undefined
                  ? ` (${selectedSeries.changePct >= 0 ? '+' : ''}${selectedSeries.changePct}% vs previous)`
                  : ''}
              </p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={selectedSeries.points}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="date" fontSize={12} />
                    <YAxis fontSize={12} domain={['auto', 'auto']} />
                    <Tooltip formatter={(val) => `${formatInr(Number(val))}/${selectedSeries.unit}`} />
                    <Line type="monotone" dataKey="price" name={`Buy ₹/${selectedSeries.unit}`} stroke="#7c3aed" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
