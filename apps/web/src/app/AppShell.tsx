// OWNER: Tirth (apps/web). Responsive AppShell: bottom nav on mobile, 3-pane rail + live panel on desktop.
import { Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { ArrowRight, CalendarDays, Mic, Settings, Store, Users } from 'lucide-react';
import type { DaySummary, PartyBalance } from '@vyapaar/core';
import { sound } from '../audio/sound';
import { data } from '../config';
import { runViewTransition } from '../design/motion/useViewTransition';
import { Amount, Badge, IndigoCornerMotif, KhataBookMark, Surface } from '../design/primitives';
import { useEngineState } from '../features/engine/store';
import { useApp } from './Providers';

const CrystalBurst = lazy(() => import('../design/motion/CrystalBurst'));
const OnboardingFlow = lazy(() => import('../features/onboarding/OnboardingFlow'));

function LiveLedgerPanel() {
  const { strings: s } = useApp();
  const { dataVersion } = useEngineState();
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [dues, setDues] = useState<PartyBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const [sum, parties] = await Promise.all([data.todaySummary(), data.balances('customer')]);
      setSummary(sum);
      setDues(parties.filter((p) => p.balance > 0).sort((a, b) => b.balance - a.balance).slice(0, 5));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  return (
    <aside
      aria-label={s.liveLedgerTitle}
      className="ds-rail-container ds-scroll ds-ruled-subtle hidden h-full w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l p-4 lg:flex xl:w-96"
      style={{ background: 'var(--surface-2)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between px-1">
        <h2 className="ds-display text-base font-semibold" style={{ color: 'var(--ink)' }}>
          {s.liveLedgerTitle}
        </h2>
        <Link
          to="/today"
          onClick={() => sound.play('nav')}
          className="inline-flex items-center gap-1 text-xs font-semibold"
          style={{ color: 'var(--accent-ink)' }}
        >
          {s.openToday}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {error ? (
        <Surface variant="solid" className="p-4 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
          <p>{s.loadErrorTitle}</p>
          <button
            type="button"
            className="mt-2 font-semibold underline"
            style={{ color: 'var(--accent-ink)' }}
            onClick={() => void load()}
          >
            {s.retry}
          </button>
        </Surface>
      ) : loading || !summary ? (
        <div className="space-y-3" aria-hidden="true">
          <div className="ds-surface-solid rounded-[var(--radius-lg)] p-4">
            <div className="ds-skeleton h-3 w-20" />
            <div className="ds-skeleton mt-2 h-8 w-28" />
          </div>
          <div className="ds-surface-solid rounded-[var(--radius-lg)] p-4">
            <div className="ds-skeleton h-4 w-32" />
            <div className="ds-skeleton mt-3 h-3 w-full" />
          </div>
        </div>
      ) : (
        <>
          <Surface variant="frost" className="p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
              {s.todayCollected}
            </div>
            <Amount value={summary.total} tone="received" size="hero" className="mt-1 block text-3xl" />
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-[var(--radius-sm)] p-2" style={{ background: 'var(--surface-2)' }}>
                <div style={{ color: 'var(--ink-muted)' }}>{s.todayUpi}</div>
                <Amount value={summary.upi} size="sm" className="mt-0.5 block" />
              </div>
              <div className="rounded-[var(--radius-sm)] p-2" style={{ background: 'var(--surface-2)' }}>
                <div style={{ color: 'var(--ink-muted)' }}>{s.todayCash}</div>
                <Amount value={summary.cash} size="sm" className="mt-0.5 block" />
              </div>
              <div className="rounded-[var(--radius-sm)] p-2" style={{ background: 'var(--due-soft)' }}>
                <div style={{ color: 'var(--due)' }}>{s.todayUdhaarGiven}</div>
                <Amount value={summary.udhaarGiven} tone="due" size="sm" className="mt-0.5 block" />
              </div>
              <div className="rounded-[var(--radius-sm)] p-2" style={{ background: 'var(--received-soft)' }}>
                <div style={{ color: 'var(--received)' }}>{s.todayUdhaarBack}</div>
                <Amount value={summary.udhaarBack} tone="received" size="sm" className="mt-0.5 block" />
              </div>
            </div>
          </Surface>

          <Surface variant="solid" className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                {s.topDuesTitle}
              </h3>
              <Link to="/customers" className="text-xs font-semibold" style={{ color: 'var(--accent-ink)' }}>
                {s.openCustomers}
              </Link>
            </div>
            {dues.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {s.settledLabel}
              </p>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--line-subtle)' }}>
                {dues.map((p) => (
                  <Link
                    key={p.id}
                    to={`/party/${p.id}`}
                    onClick={() => sound.play('nav')}
                    className="flex items-center justify-between py-2.5 text-sm transition-opacity hover:opacity-80"
                    style={{ borderColor: 'var(--line-subtle)' }}
                  >
                    <span className="truncate pr-2 font-medium">{p.name}</span>
                    <Amount value={p.balance} tone="due" size="sm" className="shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </Surface>
        </>
      )}
    </aside>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { strings: s, onboardingDone, litePerf } = useApp();
  const { memory, burstKey } = useEngineState();
  const navigate = useNavigate();
  const [burstActive, setBurstActive] = useState(false);
  const isMock = import.meta.env.VITE_USE_MOCK !== '0';

  useEffect(() => {
    if (burstKey === 0 || litePerf) return;
    setBurstActive(true);
    const id = window.setTimeout(() => setBurstActive(false), 1400);
    return () => window.clearTimeout(id);
  }, [burstKey, litePerf]);

  const navItems = [
    { to: '/', label: s.navHome, Icon: Mic, end: true },
    { to: '/customers', label: s.navCustomers, Icon: Users, end: false },
    { to: '/suppliers', label: s.navSuppliers, Icon: Store, end: false },
    { to: '/today', label: s.navToday, Icon: CalendarDays, end: false },
    { to: '/settings', label: s.navSettings, Icon: Settings, end: false },
  ] as const;

  const goNav = (to: string) => (ev: React.MouseEvent<HTMLAnchorElement>) => {
    ev.preventDefault();
    sound.play('nav');
    runViewTransition(() => {
      navigate(to);
    });
  };

  return (
    <div
      className="ds-grain relative flex h-dvh w-full flex-col overflow-hidden lg:flex-row"
      style={{ background: 'var(--surface-1)', color: 'var(--ink)' }}
    >
      {/* Kesar Haveli block-print corner ornaments */}
      <IndigoCornerMotif className="fixed left-0 top-0 z-0" />
      <IndigoCornerMotif className="fixed right-0 top-0 z-0 -scale-x-100" />

      {/* Desktop Left Rail (>=1024px) */}
      <aside
        aria-label={s.appName}
        className="relative z-10 hidden h-full w-56 shrink-0 flex-col border-r p-4 lg:flex"
        style={{
          background: 'var(--surface-glass)',
          borderColor: 'var(--line)',
          WebkitBackdropFilter: 'blur(var(--blur))',
          backdropFilter: 'blur(var(--blur))',
        }}
      >
        <div className="mb-6 flex items-center gap-2.5 px-1.5">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border"
            style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <KhataBookMark className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="ds-display truncate text-base font-semibold" style={{ color: 'var(--ink)' }}>
              {s.appName}
            </div>
            <div className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {memory?.shopName || s.tagline}
            </div>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1.5">
          {navItems.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={goNav(to)}
              className="ds-tap flex items-center gap-3 rounded-[var(--radius-md)] border px-3 py-2.5 text-sm font-semibold transition-colors"
              style={({ isActive }) => ({
                color: isActive ? 'var(--accent-ink)' : 'var(--ink-muted)',
                background: isActive ? 'var(--accent-soft)' : 'transparent',
                borderColor: isActive ? 'var(--accent)' : 'transparent',
              })}
            >
              <Icon className="h-4.5 w-4.5 shrink-0" strokeWidth={2} />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-4">
          <Badge tone={isMock ? 'seal' : 'received'} className="w-full justify-center py-1.5">
            {isMock ? s.modeMock : s.modeLive}
          </Badge>
        </div>
      </aside>

      {/* Center Column */}
      <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header
          className="ds-safe-top flex items-center justify-between border-b px-3.5 pb-2.5 lg:hidden"
          style={{
            background: 'var(--surface-elevated)',
            borderColor: 'var(--line)',
            WebkitBackdropFilter: 'blur(var(--blur))',
            backdropFilter: 'blur(var(--blur))',
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border"
              style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <KhataBookMark className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="ds-display truncate text-base font-semibold leading-tight">
                {s.appName}
              </div>
              <div className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {memory?.shopName || s.tagline}
              </div>
            </div>
          </div>
          {isMock && <Badge tone="seal">{s.mockBadge}</Badge>}
        </header>

        <main className="relative min-h-0 flex-1 overflow-hidden">{children}</main>

        {/* Mobile bottom nav */}
        <nav
          aria-label={s.appName}
          className="ds-safe-bottom z-20 grid grid-cols-5 border-t px-1 pt-1 lg:hidden"
          style={{
            background: 'var(--surface-elevated)',
            borderColor: 'var(--line)',
            WebkitBackdropFilter: 'blur(var(--blur))',
            backdropFilter: 'blur(var(--blur))',
          }}
        >
          {navItems.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={goNav(to)}
              className="ds-tap flex flex-col items-center justify-center gap-0.5 rounded-[var(--radius-sm)] px-1 py-1.5 text-[11px] font-semibold transition-colors"
              style={({ isActive }) => ({
                color: isActive ? 'var(--accent-ink)' : 'var(--ink-muted)',
                background: isActive ? 'var(--accent-soft)' : 'transparent',
              })}
            >
              <Icon className="h-5 w-5" strokeWidth={1.9} />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Desktop Right Live Panel */}
      <LiveLedgerPanel />

      {/* Lazy celebration burst when a balance clears */}
      {burstActive && !litePerf && (
        <Suspense fallback={null}>
          <CrystalBurst active={burstActive} />
        </Suspense>
      )}

      {/* First-run skippable onboarding */}
      {!onboardingDone && (
        <Suspense fallback={null}>
          <OnboardingFlow />
        </Suspense>
      )}
    </div>
  );
}
