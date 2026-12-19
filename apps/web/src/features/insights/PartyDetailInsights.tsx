// Party Detail Insights (customer or supplier): mini balance-over-time graph, avg repay days, Khata score + reason, credit limit %.
import { useEffect, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { PartyDetailInsightsResult } from '@vyapaar/core';
import { api, SHOP_ID } from '../../config';
import { useReducedMotion } from '../../design/motion/useReducedMotion';
import { Surface } from '../../design/primitives';
import { CHART_ANIM_MS, CHART_COLORS, CHART_EASING, formatInrExact, TOOLTIP_STYLE } from './format';

export function PartyDetailInsights({ partyId }: { partyId: string }) {
  const reduced = useReducedMotion();
  const [info, setInfo] = useState<PartyDetailInsightsResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    setLoading(true);
    api
      .partyInsights({ shopId: SHOP_ID, partyId })
      .then((res) => {
        if (live) setInfo(res);
      })
      .catch(() => {
        if (live) setInfo(null);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [partyId]);

  if (loading) {
    return <div className="ds-skeleton mb-4 h-40 rounded-2xl" aria-label="Loading insights" />;
  }
  if (!info) return null;

  const limitPct = info.creditLimitPct;
  const overLimit = limitPct !== null && limitPct >= 100;
  const nearLimit = limitPct !== null && limitPct >= 80;

  return (
    <Surface variant="solid" className="ds-reveal mb-4 space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            {info.partyType === 'customer' ? 'Khata insights (beta)' : 'Supplier insights'}
          </h2>
          <p className="mt-0.5 text-sm font-medium" style={{ color: 'var(--ink)' }}>
            {info.scoreReason}
          </p>
        </div>
        {info.khataScore && (
          <div
            className="rounded-xl border px-3 py-1.5 text-center"
            style={{
              borderColor:
                info.khataScore.band === 'good'
                  ? 'var(--received)'
                  : info.khataScore.band === 'risk'
                    ? 'var(--due)'
                    : 'var(--line)',
              background:
                info.khataScore.band === 'good'
                  ? 'var(--received-soft)'
                  : info.khataScore.band === 'risk'
                    ? 'var(--due-soft)'
                    : 'var(--surface-2)',
            }}
          >
            <div className="ds-money text-lg font-semibold leading-none" style={{ color: 'var(--ink)' }}>
              {info.khataScore.band === 'new' ? 'Naya' : info.khataScore.score ?? '—'}
            </div>
            <div className="mt-0.5 text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
              beta score
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
        <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--line-subtle)', background: 'var(--surface-2)' }}>
          <div style={{ color: 'var(--ink-muted)' }}>
            {info.partyType === 'customer' ? 'Total udhaar diya' : 'Total purchase'}
          </div>
          <div className="ds-money mt-0.5 font-semibold" style={{ color: 'var(--ink)' }}>
            {formatInrExact(info.totalGivenOrBought)}
          </div>
        </div>
        <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--line-subtle)', background: 'var(--surface-2)' }}>
          <div style={{ color: 'var(--ink-muted)' }}>
            {info.partyType === 'customer' ? 'Total wapas aaya' : 'Total paid'}
          </div>
          <div className="ds-money mt-0.5 font-semibold" style={{ color: 'var(--received)' }}>
            {formatInrExact(info.totalPaid)}
          </div>
        </div>
        <div className="col-span-2 rounded-lg border p-2.5 sm:col-span-1" style={{ borderColor: 'var(--line-subtle)', background: 'var(--surface-2)' }}>
          <div style={{ color: 'var(--ink-muted)' }}>Avg days to repay</div>
          <div className="ds-money mt-0.5 font-semibold" style={{ color: 'var(--ink)' }}>
            {info.avgRepayDays !== null ? `${Math.round(info.avgRepayDays)} din` : '—'}
          </div>
        </div>
      </div>

      {info.partyType === 'customer' && info.creditLimit && limitPct !== null && (
        <div className="space-y-1 text-xs">
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--ink-muted)' }}>Credit limit used ({formatInrExact(info.creditLimit)})</span>
            <span className="ds-money font-semibold" style={{ color: overLimit ? 'var(--due)' : nearLimit ? 'var(--due)' : 'var(--ink)' }}>
              {limitPct}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--surface-2)' }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, limitPct))}%`,
                background: nearLimit ? 'var(--due)' : 'var(--received)',
                transitionDuration: reduced ? '0ms' : '600ms',
              }}
            />
          </div>
        </div>
      )}

      {info.balanceSeries.length >= 2 && (
        <div className="h-32 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={info.balanceSeries}>
              <XAxis dataKey="label" tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} />
              <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fill: CHART_COLORS.axis, fontSize: 10 }} width={48} />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatInrExact(Number(val ?? 0))} />
              <Area
                type="monotone"
                dataKey="balance"
                name="Balance"
                stroke={info.balance > 0 ? CHART_COLORS.udhaar : CHART_COLORS.cash}
                fill={info.balance > 0 ? CHART_COLORS.udhaar : CHART_COLORS.cash}
                fillOpacity={0.2}
                animationDuration={reduced ? 0 : CHART_ANIM_MS}
                animationEasing={CHART_EASING}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Surface>
  );
}
