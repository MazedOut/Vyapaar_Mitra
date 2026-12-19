// Customer Page Insights: KPI tiles, "Aaj kisko yaad dilaye", and 4 interactive Recharts graphs.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { MessageCircle } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CustomerInsightsResult, CustomerStatusFilter } from '@vyapaar/core';
import { api, SHOP_ID } from '../../config';
import { useReducedMotion } from '../../design/motion/useReducedMotion';
import { Button, Surface } from '../../design/primitives';
import { ChartCard, type ChartMode } from './ChartCard';
import { CHART_ANIM_MS, CHART_COLORS, CHART_EASING, downloadCsv, formatInrExact, TOOLTIP_STYLE } from './format';
import { InsightTile } from './InsightTile';

const AGE_COLORS: Record<'0-7' | '8-30' | '30+', string> = {
  '0-7': 'var(--received)',
  '8-30': 'var(--accent-fill)',
  '30+': 'var(--due)',
};

export function CustomerInsightsSection({
  data,
  compare,
  status,
  onStatusChange,
  onReminded,
}: {
  data: CustomerInsightsResult;
  compare: boolean;
  status: CustomerStatusFilter;
  onStatusChange: (next: CustomerStatusFilter) => void;
  onReminded: () => void;
}) {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const anim = reduced ? 0 : CHART_ANIM_MS;

  const [colMode, setColMode] = useState<ChartMode>('area');
  const [flowMode, setFlowMode] = useState<ChartMode>('bar');
  const [showCash, setShowCash] = useState(true);
  const [showUpi, setShowUpi] = useState(true);
  const [showCard, setShowCard] = useState(true);
  const [reminding, setReminding] = useState(false);
  const [remindMsg, setRemindMsg] = useState<string | null>(null);
  const [remindLinks, setRemindLinks] = useState<{ name: string; url: string }[]>([]);

  const remindOne = async (c: CustomerInsightsResult['remindToday'][number]) => {
    try {
      const res = await api.reminderLink({ shopId: SHOP_ID, partyId: c.partyId, language: 'hinglish' });
      if (res.url && c.phone) {
        setRemindLinks((prev) => [...prev.filter((x) => x.name !== c.name), { name: c.name, url: res.url }]);
        window.open(res.url, '_blank', 'noopener,noreferrer');
      }
      setRemindMsg(`${c.name} ke liye reminder ready hai (3 din throttle active).`);
      onReminded();
    } catch (e) {
      setRemindMsg(e instanceof Error ? e.message : 'Reminder already sent within 3 days.');
    }
  };

  const remindAllThree = async () => {
    if (!data.remindToday.length || reminding) return;
    setReminding(true);
    setRemindMsg(null);
    const created: { name: string; url: string }[] = [];
    let skipped = 0;
    for (const c of data.remindToday) {
      try {
        const res = await api.reminderLink({ shopId: SHOP_ID, partyId: c.partyId, language: 'hinglish' });
        if (res.url && c.phone) created.push({ name: c.name, url: res.url });
      } catch {
        skipped++;
      }
    }
    setRemindLinks(created);
    setRemindMsg(
      created.length
        ? `${created.length} reminder ready${skipped ? ` (${skipped} skipped — 3 din ke andar bheja gaya tha)` : ''}. Neeche tap karke WhatsApp bhejo.`
        : 'Sabko 3 din ke andar reminder ja chuka hai ya phone missing hai.',
    );
    setReminding(false);
    onReminded();
  };

  const t = data.tiles;
  const colSeries = data.collectionTrend;
  const flowSeries = data.udhaarFlow;
  const ageingTotal = data.ageingBuckets.reduce((s, b) => s + b.amount, 0);

  return (
    <div className="space-y-4">
      {/* 1. Insight Tiles */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <InsightTile
          index={0}
          label="Total receivable"
          value={t.totalReceivable}
          tone={t.totalReceivable > 0 ? 'due' : 'received'}
          sub={`${data.topCustomers.length} customers par baaki`}
        />
        <InsightTile
          index={1}
          label="Udhaar diya"
          value={t.udhaarGiven}
          sub={`Wapas aaya ${formatInrExact(t.udhaarCollected)}`}
          deltaPct={t.udhaarGivenDeltaPct}
          compare={compare}
        />
        <InsightTile
          index={2}
          label="Recovery %"
          value={t.recoveryPct}
          isPercent
          tone={t.recoveryPct >= 75 ? 'received' : t.recoveryPct >= 45 ? 'default' : 'due'}
          sub={`Collected ${formatInrExact(t.udhaarCollected)}`}
          deltaPct={t.recoveryDeltaPts}
          deltaLabel="pts"
          compare={compare}
        />
        <InsightTile
          index={3}
          label="30+ din overdue"
          value={t.overdue30Amount}
          tone={t.overdue30Amount > 0 ? 'due' : 'received'}
          sub={t.overdue30Count > 0 ? `${t.overdue30Count} log · tap to filter` : 'Koi 30+ overdue nahi'}
          active={status === 'overdue30' || status === '30+'}
          onClick={() => onStatusChange(status === 'overdue30' ? 'all' : 'overdue30')}
        />
      </div>

      {/* 2. "Aaj kisko yaad dilaye" */}
      {data.remindToday.length > 0 && (
        <Surface variant="solid" className="ds-reveal space-y-2.5 p-4" style={{ animationDelay: '120ms' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                Aaj kisko yaad dilaye
              </h2>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                Sabse purana udhaar · pichhle 3 din me reminder nahi gaya
              </p>
            </div>
            <Button
              variant="outline"
              disabled={reminding}
              onClick={() => void remindAllThree()}
              className="text-xs"
            >
              {reminding ? 'Preparing…' : `Remind all ${data.remindToday.length}`}
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {data.remindToday.map((c) => (
              <div
                key={c.partyId}
                className="flex flex-col justify-between gap-2 rounded-xl border p-3 text-xs"
                style={{ borderColor: 'var(--line-subtle)', background: 'var(--surface-2)' }}
              >
                <button
                  type="button"
                  onClick={() => navigate(`/party/${c.partyId}`, { state: { partyType: 'customer' } })}
                  className="text-left"
                >
                  <div className="truncate font-semibold" style={{ color: 'var(--ink)' }}>{c.name}</div>
                  <div className="mt-0.5 flex items-center justify-between gap-1">
                    <span className="ds-money font-semibold" style={{ color: 'var(--due)' }}>
                      {formatInrExact(c.balance)}
                    </span>
                    <span style={{ color: 'var(--ink-muted)' }}>{c.oldestUnpaidDays}d purana</span>
                  </div>
                </button>
                {c.phone ? (
                  <button
                    type="button"
                    onClick={() => void remindOne(c)}
                    className="ds-tap inline-flex items-center justify-center gap-1.5 rounded-full border px-2.5 py-1.5 font-semibold"
                    style={{ borderColor: 'var(--received)', background: 'var(--received-soft)', color: 'var(--received)' }}
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Remind on WhatsApp
                  </button>
                ) : (
                  <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>Phone number missing</span>
                )}
              </div>
            ))}
          </div>
          {remindMsg && <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{remindMsg}</p>}
          {remindLinks.length > 0 && (
            <div className="flex flex-wrap gap-2 text-xs">
              {remindLinks.map((l) => (
                <a
                  key={l.name}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold underline"
                  style={{ borderColor: 'var(--received)', color: 'var(--received)' }}
                >
                  <MessageCircle className="h-3 w-3" />
                  {l.name}
                </a>
              ))}
            </div>
          )}
        </Surface>
      )}

      {/* 3. Graphs (2-col on desktop, stacked on phones) */}
      <div className="grid gap-3 lg:grid-cols-2">
        {/* a. Collection trend */}
        <ChartCard
          index={1}
          title="Collection trend"
          insight={data.insights.collection}
          modes={['area', 'bar', 'line']}
          mode={colMode}
          onModeChange={setColMode}
          onExportCsv={() =>
            downloadCsv(
              `customer-collection-${data.range.key}.csv`,
              ['Period', 'Cash', 'UPI', 'Card', 'Total', 'PreviousTotal'],
              colSeries.map((p) => [p.label, p.cash, p.upi, p.card, p.total, p.prevTotal]),
            )
          }
        >
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {[
              { key: 'cash', label: 'Cash', on: showCash, toggle: () => setShowCash((v) => !v), color: CHART_COLORS.cash },
              { key: 'upi', label: 'UPI', on: showUpi, toggle: () => setShowUpi((v) => !v), color: CHART_COLORS.upi },
              { key: 'card', label: 'Card', on: showCard, toggle: () => setShowCard((v) => !v), color: CHART_COLORS.card },
            ].map((lg) => (
              <button
                key={lg.key}
                type="button"
                onClick={lg.toggle}
                className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium"
                style={{
                  borderColor: 'var(--line)',
                  opacity: lg.on ? 1 : 0.45,
                  color: 'var(--ink)',
                }}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: lg.color }} />
                {lg.label}
              </button>
            ))}
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {colMode === 'bar' ? (
                <BarChart data={colSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={52} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  {showCash && <Bar dataKey="cash" stackId="a" name="Cash" fill={CHART_COLORS.cash} animationDuration={anim} animationEasing={CHART_EASING} />}
                  {showUpi && <Bar dataKey="upi" stackId="a" name="UPI" fill={CHART_COLORS.upi} animationDuration={anim} animationEasing={CHART_EASING} />}
                  {showCard && <Bar dataKey="card" stackId="a" name="Card" fill={CHART_COLORS.card} animationDuration={anim} animationEasing={CHART_EASING} />}
                  {compare && <Bar dataKey="prevTotal" name="Previous" fill={CHART_COLORS.prev} fillOpacity={0.28} animationDuration={anim} animationEasing={CHART_EASING} />}
                </BarChart>
              ) : colMode === 'line' ? (
                <LineChart data={colSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={52} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  {showCash && <Line type="monotone" dataKey="cash" name="Cash" stroke={CHART_COLORS.cash} strokeWidth={2} dot={false} animationDuration={anim} animationEasing={CHART_EASING} />}
                  {showUpi && <Line type="monotone" dataKey="upi" name="UPI" stroke={CHART_COLORS.upi} strokeWidth={2} dot={false} animationDuration={anim} animationEasing={CHART_EASING} />}
                  {showCard && <Line type="monotone" dataKey="card" name="Card" stroke={CHART_COLORS.card} strokeWidth={2} dot={false} animationDuration={anim} animationEasing={CHART_EASING} />}
                  {compare && <Line type="monotone" dataKey="prevTotal" name="Previous" stroke={CHART_COLORS.prev} strokeOpacity={0.45} strokeDasharray="4 4" dot={false} animationDuration={anim} animationEasing={CHART_EASING} />}
                </LineChart>
              ) : (
                <AreaChart data={colSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={52} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  {showCash && <Area type="monotone" dataKey="cash" stackId="a" name="Cash" stroke={CHART_COLORS.cash} fill={CHART_COLORS.cash} fillOpacity={0.28} animationDuration={anim} animationEasing={CHART_EASING} />}
                  {showUpi && <Area type="monotone" dataKey="upi" stackId="a" name="UPI" stroke={CHART_COLORS.upi} fill={CHART_COLORS.upi} fillOpacity={0.2} animationDuration={anim} animationEasing={CHART_EASING} />}
                  {showCard && <Area type="monotone" dataKey="card" stackId="a" name="Card" stroke={CHART_COLORS.card} fill={CHART_COLORS.card} fillOpacity={0.22} animationDuration={anim} animationEasing={CHART_EASING} />}
                  {compare && <Line type="monotone" dataKey="prevTotal" name="Previous" stroke={CHART_COLORS.prev} strokeOpacity={0.45} strokeDasharray="4 4" dot={false} animationDuration={anim} animationEasing={CHART_EASING} />}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {/* b. Udhaar given vs collected */}
        <ChartCard
          index={2}
          title={`Udhaar given vs collected (${data.range.groupBy === 'week' ? 'weekly' : 'daily'})`}
          insight={data.insights.udhaarFlow}
          modes={['bar', 'area', 'line']}
          mode={flowMode}
          onModeChange={setFlowMode}
          onExportCsv={() =>
            downloadCsv(
              `udhaar-flow-${data.range.key}.csv`,
              ['Period', 'Given', 'Collected', 'PrevGiven', 'PrevCollected'],
              flowSeries.map((p) => [p.label, p.given, p.collected, p.prevGiven, p.prevCollected]),
            )
          }
        >
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {flowMode === 'line' ? (
                <LineChart data={flowSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={52} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  <Line type="monotone" dataKey="given" name="Given" stroke={CHART_COLORS.udhaar} strokeWidth={2} animationDuration={anim} animationEasing={CHART_EASING} />
                  <Line type="monotone" dataKey="collected" name="Collected" stroke={CHART_COLORS.cash} strokeWidth={2} animationDuration={anim} animationEasing={CHART_EASING} />
                  {compare && <Line type="monotone" dataKey="prevCollected" name="Prev Collected" stroke={CHART_COLORS.prev} strokeOpacity={0.45} strokeDasharray="4 4" dot={false} animationDuration={anim} animationEasing={CHART_EASING} />}
                </LineChart>
              ) : flowMode === 'area' ? (
                <AreaChart data={flowSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={52} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  <Area type="monotone" dataKey="given" name="Given" stroke={CHART_COLORS.udhaar} fill={CHART_COLORS.udhaar} fillOpacity={0.22} animationDuration={anim} animationEasing={CHART_EASING} />
                  <Area type="monotone" dataKey="collected" name="Collected" stroke={CHART_COLORS.cash} fill={CHART_COLORS.cash} fillOpacity={0.22} animationDuration={anim} animationEasing={CHART_EASING} />
                  {compare && <Line type="monotone" dataKey="prevCollected" name="Prev Collected" stroke={CHART_COLORS.prev} strokeOpacity={0.45} strokeDasharray="4 4" dot={false} animationDuration={anim} animationEasing={CHART_EASING} />}
                </AreaChart>
              ) : (
                <BarChart data={flowSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={52} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  <Bar dataKey="given" name="Given" fill={CHART_COLORS.udhaar} radius={[4, 4, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />
                  <Bar dataKey="collected" name="Collected" fill={CHART_COLORS.cash} radius={[4, 4, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />
                  {compare && <Bar dataKey="prevCollected" name="Prev Collected" fill={CHART_COLORS.prev} fillOpacity={0.28} radius={[4, 4, 0, 0]} animationDuration={anim} animationEasing={CHART_EASING} />}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {/* c. Udhaar ageing donut (click slice to filter list) */}
        <ChartCard
          index={3}
          title="Udhaar ageing (tap slice to filter)"
          insight={data.insights.ageing}
          onExportCsv={() =>
            downloadCsv(
              'udhaar-ageing.csv',
              ['Bucket', 'Amount', 'Customers'],
              data.ageingBuckets.map((b) => [b.label, b.amount, b.count]),
            )
          }
        >
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <div className="h-52 w-full sm:w-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.ageingBuckets.filter((b) => b.amount > 0)}
                    dataKey="amount"
                    nameKey="label"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={3}
                    animationDuration={anim}
                    animationEasing={CHART_EASING}
                    onClick={(entry) => {
                      const k = entry?.key as '0-7' | '8-30' | '30+' | undefined;
                      if (k) onStatusChange(status === k ? 'all' : k);
                    }}
                    className="cursor-pointer"
                  >
                    {data.ageingBuckets
                      .filter((b) => b.amount > 0)
                      .map((b) => (
                        <Cell
                          key={b.key}
                          fill={AGE_COLORS[b.key]}
                          opacity={status === 'all' || status === b.key || (status === 'overdue30' && b.key === '30+') ? 1 : 0.35}
                        />
                      ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex w-full flex-1 flex-col gap-2 text-xs">
              {data.ageingBuckets.map((b) => {
                const active = status === b.key || (status === 'overdue30' && b.key === '30+');
                const pct = ageingTotal > 0 ? Math.round((b.amount / ageingTotal) * 100) : 0;
                return (
                  <button
                    key={b.key}
                    type="button"
                    onClick={() => onStatusChange(active ? 'all' : b.key)}
                    className="flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors"
                    style={{
                      borderColor: active ? AGE_COLORS[b.key] : 'var(--line-subtle)',
                      background: active ? 'var(--surface-2)' : 'transparent',
                    }}
                  >
                    <span className="flex items-center gap-2 font-medium" style={{ color: 'var(--ink)' }}>
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: AGE_COLORS[b.key] }} />
                      {b.label} ({b.count})
                    </span>
                    <span className="ds-money font-semibold" style={{ color: 'var(--ink)' }}>
                      {formatInrExact(b.amount)} <span className="font-normal" style={{ color: 'var(--ink-muted)' }}>({pct}%)</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </ChartCard>

        {/* d. Top 10 customers by dues (horizontal bar; click opens ledger) */}
        <ChartCard
          index={4}
          title="Top 10 customers by dues"
          insight={data.insights.topCustomers}
          onExportCsv={() =>
            downloadCsv(
              'top-customers-dues.csv',
              ['Customer', 'Due', 'OldestDays', 'KhataScore'],
              data.topCustomers.map((c) => [c.name, c.balance, c.oldestUnpaidDays ?? '', c.khataScore.score ?? 'Naya']),
            )
          }
        >
          {data.topCustomers.length === 0 ? (
            <p className="py-12 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              Abhi kisi customer par udhaar baaki nahi hai.
            </p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.topCustomers} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
                  <YAxis type="category" dataKey="name" width={92} tick={{ fill: CHART_COLORS.axis, fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
                  <Bar
                    dataKey="balance"
                    name="Due"
                    fill={CHART_COLORS.udhaar}
                    radius={[0, 6, 6, 0]}
                    animationDuration={anim}
                    animationEasing={CHART_EASING}
                    className="cursor-pointer"
                    onClick={(entry) => {
                      const payload = (entry as unknown as { payload?: { partyId?: string }; partyId?: string });
                      const id = payload?.partyId ?? payload?.payload?.partyId;
                      if (id) navigate(`/party/${id}`, { state: { partyType: 'customer' } });
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    </div>
  );
}
