// OWNER: Tirth (apps/web). Responsive AppShell: bottom nav on mobile, 3-pane rail + live panel on desktop.
import { Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { ArrowRight, Moon, Sun, CalendarDays, Mic, Settings, Store, Users } from 'lucide-react';
import type { DaySummary, PartyBalance } from '@vyapaar/core';
import { sound } from '../audio/sound';
import { data } from '../config';
import { useReducedMotion } from '../design/motion/useReducedMotion';
import { runViewTransition } from '../design/motion/useViewTransition';
import { Amount, Badge, IndigoCornerMotif, KhataBookMark, Surface } from '../design/primitives';
import { useEngineState } from '../features/engine/store';
import { ClosingSummaryWatcher } from '../features/today/ClosingSummaryWatcher';
import { useApp } from './Providers';

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState<boolean>(
    () => typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches === true,
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 1024px)');
    if (!mq) return;
    const onChange = () => setDesktop(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return desktop;
}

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
      className="live-panel ds-scroll"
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
          <div className="grid gap-4">
            <div className="note p-5">
              <h3 className="text-sm font-medium">{s.todayCollected}</h3>
              <Amount value={summary.total} size="hero" className="block mb-4" />
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <span>{s.todayUpi} <Amount value={summary.upi} /></span>
                <span>{s.todayCash} <Amount value={summary.cash} /></span>
              </div>
            </div>
            <div className="note flex flex-wrap justify-between items-center gap-2 p-4 text-sm">
              {s.todayUdhaarGiven}<Amount value={summary.udhaarGiven} size="xl" />
            </div>
            <div className="note flex flex-wrap justify-between items-center gap-2 p-4 text-sm">
              {s.todayUdhaarBack}<Amount value={summary.udhaarBack} size="xl" />
            </div>
          </div>

          <Surface variant="solid" className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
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
                    className="flex items-center justify-between min-h-12 py-2 text-sm transition-opacity hover:opacity-80"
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
  const { pathname, state: routeState } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const { strings: s, onboardingDone, litePerf, theme, setTheme, uiLang, setUiLang } = useApp();
  const { memory, burstKey } = useEngineState();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const isDesktop = useIsDesktop();
  const [burstActive, setBurstActive] = useState(false);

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
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    setScrolled(false);
    sound.play('nav');
    runViewTransition(() => {
      navigate(to);
    });
  };

  const partyType = (routeState as { partyType?: 'customer' | 'supplier' } | null)?.partyType;
  const activePath = pathname.startsWith('/party/')
    ? (partyType === 'supplier' ? '/suppliers' : '/customers')
    : pathname;
  const active = navItems.findIndex((item) => item.to === activePath);
  const dark = theme === 'onyx' || theme === 'midnight';
  const languages = { hinglish: s.uiHinglish, hi: s.uiHi, gu: s.uiGu, en: s.uiEn };
  return (
    <div className="shell ds-grain" data-scrolled={scrolled}>
      <IndigoCornerMotif className="fixed left-0 top-0" />
      <div className="chrome">
        <header className="ds-surface-frost shop-bar">
          <KhataBookMark className="size-8 shrink-0" />
          <div className="min-w-0 flex-1">
            <strong className="block truncate text-sm">{memory?.shopName || s.appName}</strong>
            <span className="block truncate text-xs text-[var(--ink-muted)]">{s.appName}</span>
          </div>
          <div className="flex items-center gap-1">
            <button className="ds-tap grid place-items-center rounded-full" aria-label={dark ? s.themePaper : s.themeOnyx}
              onClick={ev => {
                const rect = ev.currentTarget.getBoundingClientRect();
                setTheme(dark ? 'paper' : 'onyx', { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
              }}>
              {dark ? <Sun size={20}/> : <Moon size={20}/>}
            </button>
            <select className="ds-tap appearance-none rounded-full px-2 text-center text-xs font-semibold bg-[var(--surface-2)]"
              aria-label={s.uiLangLabel} value={uiLang} onChange={e => setUiLang(e.target.value as typeof uiLang)}>
              {Object.entries(languages).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
        </header>
        <nav aria-label={s.appName} className="dock ds-surface-frost">
          <div className="relative grid grid-cols-5 lg:grid-cols-1">
            <span className="slider" style={{ '--tab': Math.max(0, active), opacity: active < 0 ? 0 : 1 } as React.CSSProperties}/>
            {navItems.map(({to, label, Icon, end}) => (
              <NavLink key={to} to={to} end={end} onClick={goNav(to)} aria-label={label}>
                <Icon size={20} strokeWidth={1.8}/>
                <span className="max-w-full truncate">{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
        <div className="hidden lg:flex justify-center" />
      </div>
      <main key={pathname} className="route" onScrollCapture={e => setScrolled((e.target as HTMLElement).scrollTop > 4)}>
        {children}
      </main>
      {/* Desktop Right Live Panel (only mounts & fetches on >=1024px) */}
      {isDesktop && <LiveLedgerPanel />}

      {/* Lazy celebration burst when a balance clears */}
      {burstActive && !litePerf && !reduced && (
        <Suspense fallback={null}>
          <CrystalBurst key={burstKey} active={burstActive} />
        </Suspense>
      )}

      {/* First-run skippable onboarding */}
      {!onboardingDone && (
        <Suspense fallback={null}>
          <OnboardingFlow />
        </Suspense>
      )}
      <ClosingSummaryWatcher />
    </div>
  );
}
