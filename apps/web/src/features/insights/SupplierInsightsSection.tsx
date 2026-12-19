// Supplier Page Insights: KPI tiles, Pay schedule, "Price badha" alerts, Reorder due + Pending orders, and 4 Recharts graphs.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AlertTriangle, MessageCircle } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SupplierInsightsResult } from '@vyapaar/core';
import { api, SHOP_ID, USER_ID } from '../../config';
import { useReducedMotion } from '../../design/motion/useReducedMotion';
import { Surface } from '../../design/primitives';
import { ChartCard, type ChartMode } from './ChartCard';
import { CHART_ANIM_MS, CHART_COLORS, CHART_EASING, downloadCsv, formatInrExact, TOOLTIP_STYLE } from './format';
import { InsightTile } from './InsightTile';

export function SupplierInsightsSection({
  data,
  compare,
  selectedItemId,
  onSelectItem,
  onRefresh,
}: {
  data: SupplierInsightsResult;
  compare: boolean;
  selectedItemId: string;
  onSelectItem: (itemId: string) => void;
  onRefresh: () => void;
}) {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const anim = reduced ? 0 : CHART_ANIM_MS;

  const [spendMode, setSpendMode] = useState<ChartMode>('bar');
  const [priceMode, setPriceMode] = useState<ChartMode>('line');
  const [paidMode, setPaidMode] = useState<ChartMode>('area');
  const [draftMsg, setDraftMsg] = useState<string | null>(null);

  const activeItemSeries =
    data.buyPriceHistory.find((s) => s.itemId === selectedItemId) ?? data.buyPriceHistory[0];

  const draftOrderFor = async (itemName: string, supplierName?: string) => {
    const sup = supplierName ?? data.suppliers[0]?.name;
    if (!sup) return;
    try {
      const res = await api.sendMessage({
        shopId: SHOP_ID,
        userId: USER_ID,
        text: `${sup.split(' ')[0]} se ${itemName} mangwao`,
        source: 'text',
      });
      setDraftMsg(res.reply);
      onRefresh();
    } catch (e) {
      setDraftMsg(e instanceof Error ? e.message : 'Order draft nahi bana.');
    }
  };

  const t = data.tiles;

  return (
    <div className="space-y-4">
      {/* 1. Insight Tiles */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <InsightTile
          index={0}
          label="Total payable"
          value={t.totalPayable}
          tone={t.totalPayable > 0 ? 'due' : 'received'}
          sub={`${data.paySchedule.length} suppliers ko dena hai`}
        />
        <InsightTile
          index={1}
          label="Is hafte dena hai"
          value={t.dueThisWeekAmount}
          tone={t.dueThisWeekAmount > 0 ? 'due' : 'received'}
          sub={t.dueThisWeekNames.length ? t.dueThisWeekNames.slice(0, 2).join(', ') : 'Sab clear hai'}
        />
        <InsightTile
          index={2}
          label="Purchases in range"
          value={t.purchasesTotal}
          deltaPct={t.purchasesDeltaPct}
          compare={compare}
          sub={data.range.label}
        />
        <InsightTile
          index={3}
          label="Price rises"
          value={t.priceRiseCount}
          tone={t.priceRiseCount > 0 ? 'due' : 'received'}
          isPercent={false}
          sub={t.priceRiseCount > 0 ? 'Buy price badha hai' : 'Koi rise nahi'}
        />
      </div>

      {/* 2. Pay Schedule (replaces "Remind everyone") */}
      {data.paySchedule.length > 0 && (
        <Surface variant="solid" className="ds-reveal space-y-2 p-4" style={{ animationDelay: '90ms' }}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>Pay schedule</h2>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>Sabse purane bill ke hisaab se</p>
            </div>
          </div>
          <div className="space-y-1.5">
            {data.paySchedule.map((row) => (
              <button
                key={row.supplierId}
                type="button"
                onClick={() => navigate(`/party/${row.supplierId}`, { state: { partyType: 'supplier' } })}
                className="ds-tap flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs"
                style={{ borderColor: 'var(--line-subtle)', background: 'var(--surface-2)' }}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold" style={{ color: 'var(--ink)' }}>{row.supplierName}</div>
                  <div style={{ color: 'var(--ink-muted)' }}>
                    {row.oldestBillDays}d purana bill · {row.billCount} bills
                  </div>
                </div>
                <span className="ds-money shrink-0 font-semibold" style={{ color: 'var(--due)' }}>
                  {formatInrExact(row.due)}
                </span>
              </button>
            ))}
          </div>
        </Surface>
      )}

      {/* 3. "Price badha" Alerts */}
      {data.priceAlerts.length > 0 && (
        <Surface
          variant="solid"
          className="ds-reveal space-y-2 border p-4"
          style={{ borderColor: 'var(--due)', background: 'var(--due-soft)', animationDelay: '130ms' }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--due)' }}>
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Price badha alerts ({data.priceAlerts.length})
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {data.priceAlerts.map((a) => (
              <button
                key={`${a.itemId}-${a.at}`}
                type="button"
                onClick={() => onSelectItem(a.itemId)}
                className="rounded-full border px-3 py-1 font-semibold"
                style={{ borderColor: 'var(--due)', background: 'var(--surface-solid)', color: 'var(--due)' }}
              >
                {a.message}
              </button>
            ))}
          </div>
        </Surface>
      )}

      {/* 4. Reorder due + Pending orders */}
      {(data.reorderDue.length > 0 || data.pendingOrders.length > 0) && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Surface variant="solid" className="ds-reveal space-y-2 p-4" style={{ animationDelay: '160ms' }}>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Reorder due ({data.reorderDue.length})
            </h2>
            {data.reorderDue.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>Abhi koi item reorder due nahi hai.</p>
            ) : (
              <div className="space-y-1.5">
                {data.reorderDue.map((item, i) => (
                  <div
                    key={`${item.name}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--line-subtle)', background: 'var(--surface-2)' }}
                  >
                    <div>
                      <span className="font-semibold" style={{ color: 'var(--ink)' }}>{item.name} mangwani hai?</span>
                      <span className="ml-1.5" style={{ color: 'var(--ink-muted)' }}>
                        ({item.reason ?? 'reorder'}{item.avgCycleDays ? ` · ~${item.avgCycleDays}d gap` : ''})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void draftOrderFor(item.name)}
                      className="rounded-full border px-2.5 py-1 font-semibold"
                      style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
                    >
                      Draft order
                    </button>
                  </div>
                ))}
              </div>
            )}
            {draftMsg && <p className="text-xs" style={{ color: 'var(--received)' }}>{draftMsg}</p>}
          </Surface>

          <Surface variant="solid" className="ds-reveal space-y-2 p-4" style={{ animationDelay: '190ms' }}>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Pending orders ({data.pendingOrders.length})
            </h2>
            {data.pendingOrders.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>Koi pending order nahi hai.</p>
            ) : (
              <div className="space-y-1.5">
                {data.pendingOrders.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--line-subtle)', background: 'var(--surface-2)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold" style={{ color: 'var(--ink)' }}>
                        {o.supplierName ?? 'Supplier'} · <span className="uppercase">{o.status}</span>
                      </div>
                      <div className="truncate" style={{ color: 'var(--ink-muted)' }}>
                        {o.lines.map((l) => `${l.qty} ${l.unit} ${l.name}`).join(', ')}
                      </div>
                    </div>
                    <a
                      href={o.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold"
                      style={{ borderColor: 'var(--received)', color: 'var(--received)' }}
                    >
                      <MessageCircle className="h-3 w-3" />
                      WhatsApp
                    </a>
                  </div>
                ))}
              </div>
            )}
          </Surface>
        </div>
      )}

      {/* 5. Graphs */}
      <div className="grid gap-3 lg:grid-cols-2">
        {/* a. Spend by supplier */}
        <ChartCard
          index={1}
          title="Spend by supplier"
          insight={data.insights.spend}
          modes={['bar', 'area', 'line']}
          mode={spendMode}
          onModeChange={setSpendMode}
          onExportCsv={() =>
            downloadCsv(
              `supplier-spend-${data.range.key}.csv`,
              ['Supplier', 'Spend', 'Paid', 'Due', 'PrevSpend', 'Bills'],
              data.spendBySupplier.map((s) => [s.supplierName, s.spend, s.paid, s.due, s.prevSpend, s.billCount]),
            )
          }
        >
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {spendMode === 'line' ? (
                <LineChart data={data.spendBySupplier}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="supplierName" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={56} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  <Line type="monotone" dataKey="spend" name="Spend" stroke={CHART_COLORS.upi} strokeWidth={2} animationDuration={anim} animationEasing={CHART_EASING} />
                  <Line type="monotone" dataKey="paid" name="Paid" stroke={CHART_COLORS.cash} strokeWidth={2} animationDuration={anim} animationEasing={CHART_EASING} />
                  {compare && <Line type="monotone" dataKey="prevSpend" name="Previous" stroke={CHART_COLORS.prev} strokeOpacity={0.45} strokeDasharray="4 4" animationDuration={anim} animationEasing={CHART_EASING} />}
                </LineChart>
              ) : spendMode === 'area' ? (
                <AreaChart data={data.spendBySupplier}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="supplierName" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={56} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  <Area type="monotone" dataKey="spend" name="Spend" stroke={CHART_COLORS.upi} fill={CHART_COLORS.upi} fillOpacity={0.2} animationDuration={anim} animationEasing={CHART_EASING} />
                  <Area type="monotone" dataKey="paid" name="Paid" stroke={CHART_COLORS.cash} fill={CHART_COLORS.cash} fillOpacity={0.25} animationDuration={anim} animationEasing={CHART_EASING} />
                </AreaChart>
              ) : (
                <BarChart data={data.spendBySupplier}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="supplierName" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={56} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  <Bar dataKey="spend" name="Spend" fill={CHART_COLORS.upi} radius={[6, 6, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />
                  <Bar dataKey="paid" name="Paid" fill={CHART_COLORS.cash} radius={[6, 6, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />
                  {compare && <Bar dataKey="prevSpend" name="Previous" fill={CHART_COLORS.prev} fillOpacity={0.28} radius={[6, 6, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {/* b. Buy-price history per item */}
        <ChartCard
          index={2}
          title={`Buy-price history${activeItemSeries ? ` — ${activeItemSeries.itemName}` : ''}`}
          insight={data.insights.prices}
          modes={['line', 'area', 'bar']}
          mode={priceMode}
          onModeChange={setPriceMode}
          onExportCsv={
            activeItemSeries
              ? () =>
                  downloadCsv(
                    `buy-price-${activeItemSeries.itemName}.csv`,
                    ['Date', 'Price', 'Unit', 'Supplier', 'DeltaPct'],
                    activeItemSeries.points.map((p) => [p.date, p.price, activeItemSeries.unit, p.supplierName ?? '', p.deltaPct ?? '']),
                  )
              : undefined
          }
        >
          {data.buyPriceHistory.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {data.buyPriceHistory.slice(0, 6).map((s) => (
                <button
                  key={s.itemId}
                  type="button"
                  onClick={() => onSelectItem(s.itemId)}
                  className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                  style={{
                    borderColor: activeItemSeries?.itemId === s.itemId ? 'var(--accent-fill)' : 'var(--line)',
                    background: activeItemSeries?.itemId === s.itemId ? 'var(--surface-2)' : 'transparent',
                    color: 'var(--ink)',
                  }}
                >
                  {s.itemName}
                </button>
              ))}
            </div>
          )}
          {!activeItemSeries ? (
            <p className="py-12 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>Buy price history abhi nahi hai.</p>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                {priceMode === 'bar' ? (
                  <BarChart data={activeItemSeries.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                    <XAxis dataKey="date" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                    <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={48} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => `${formatInrExact(Number(val ?? 0))}/${activeItemSeries.unit}`} />
                    <Bar dataKey="price" name="Buy price" fill={CHART_COLORS.card} radius={[4, 4, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />
                  </BarChart>
                ) : priceMode === 'area' ? (
                  <AreaChart data={activeItemSeries.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                    <XAxis dataKey="date" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                    <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={48} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => `${formatInrExact(Number(val ?? 0))}/${activeItemSeries.unit}`} />
                    <Area type="monotone" dataKey="price" name="Buy price" stroke={CHART_COLORS.card} fill={CHART_COLORS.card} fillOpacity={0.2} animationDuration={anim} animationEasing={CHART_EASING} />
                  </AreaChart>
                ) : (
                  <LineChart data={activeItemSeries.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                    <XAxis dataKey="date" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                    <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={48} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => `${formatInrExact(Number(val ?? 0))}/${activeItemSeries.unit}`} />
                    <Line
                      type="monotone"
                      dataKey="price"
                      name="Buy price"
                      stroke={CHART_COLORS.upi}
                      strokeWidth={2}
                      animationDuration={anim}
                      animationEasing={CHART_EASING}
                      dot={(props: any) => {
                        const rise = Boolean(props?.payload?.isRise);
                        return (
                          <circle
                            key={`dot-${props.index}`}
                            cx={props.cx}
                            cy={props.cy}
                            r={rise ? 5.5 : 3.5}
                            fill={rise ? 'var(--due)' : 'var(--received)'}
                            stroke="var(--surface-solid)"
                            strokeWidth={1.5}
                          />
                        );
                      }}
                    />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        {/* c. Paid vs due over time */}
        <ChartCard
          index={3}
          title="Paid vs due over time"
          insight={data.insights.paidVsDue}
          modes={['area', 'bar', 'line']}
          mode={paidMode}
          onModeChange={setPaidMode}
          onExportCsv={() =>
            downloadCsv(
              `supplier-paid-due-${data.range.key}.csv`,
              ['Period', 'Paid', 'Purchases', 'RunningDue', 'PrevPaid'],
              data.paidVsDueTrend.map((p) => [p.label, p.paid, p.purchases, p.runningDue, p.prevPaid]),
            )
          }
        >
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {paidMode === 'bar' ? (
                <BarChart data={data.paidVsDueTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={56} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  <Bar dataKey="paid" name="Paid" fill={CHART_COLORS.cash} radius={[4, 4, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />
                  <Bar dataKey="runningDue" name="Due" fill={CHART_COLORS.udhaar} radius={[4, 4, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />
                </BarChart>
              ) : paidMode === 'line' ? (
                <LineChart data={data.paidVsDueTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={56} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  <Line type="monotone" dataKey="paid" name="Paid" stroke={CHART_COLORS.cash} strokeWidth={2} animationDuration={anim} animationEasing={CHART_EASING} />
                  <Line type="monotone" dataKey="runningDue" name="Due" stroke={CHART_COLORS.udhaar} strokeWidth={2} animationDuration={anim} animationEasing={CHART_EASING} />
                  {compare && <Line type="monotone" dataKey="prevPaid" name="Prev Paid" stroke={CHART_COLORS.prev} strokeOpacity={0.45} strokeDasharray="4 4" dot={false} animationDuration={anim} animationEasing={CHART_EASING} />}
                </LineChart>
              ) : (
                <AreaChart data={data.paidVsDueTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={56} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  <Area type="monotone" dataKey="paid" name="Paid" stroke={CHART_COLORS.cash} fill={CHART_COLORS.cash} fillOpacity={0.25} animationDuration={anim} animationEasing={CHART_EASING} />
                  <Area type="monotone" dataKey="runningDue" name="Due" stroke={CHART_COLORS.udhaar} fill={CHART_COLORS.udhaar} fillOpacity={0.18} animationDuration={anim} animationEasing={CHART_EASING} />
                  {compare && <Line type="monotone" dataKey="prevPaid" name="Prev Paid" stroke={CHART_COLORS.prev} strokeOpacity={0.45} strokeDasharray="4 4" dot={false} animationDuration={anim} animationEasing={CHART_EASING} />}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {/* d. Cash flow next 7 days */}
        <ChartCard
          index={4}
          title="Cash flow — next 7 days"
          insight={data.cashFlowForecast.summary}
          onExportCsv={() =>
            downloadCsv(
              'cash-flow-7d.csv',
              ['Date', 'ExpectedIn', 'DueOut', 'Net'],
              data.cashFlowForecast.days.map((d) => [d.date, d.expectedIn, d.dueOut, d.net]),
            )
          }
        >
          {data.cashFlowForecast.hasShortfall && (
            <div
              className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
              style={{ borderColor: 'var(--due)', background: 'var(--due-soft)', color: 'var(--due)' }}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Shortfall warning: {formatInrExact(data.cashFlowForecast.shortfall)} kam pad sakta hai
            </div>
          )}
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.cashFlowForecast.days}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={56} />
                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                <Bar dataKey="expectedIn" name="Expected In" fill={CHART_COLORS.cash} radius={[4, 4, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />
                <Bar dataKey="dueOut" name="Due Out" fill={CHART_COLORS.udhaar} radius={[4, 4, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
