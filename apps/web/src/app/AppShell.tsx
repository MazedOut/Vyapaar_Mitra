// OWNER: Tirth (apps/web). Khata Journal AppShell: FloatingPill, ClockChip, StatusPill, Toast, lazy bursts & onboarding.
import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Moon, Sun } from 'lucide-react';
import { sound } from '../audio/sound';
import { ClockChip, FloatingPill, Toast } from '../design/glass';
import { useReducedMotion } from '../design/motion/useReducedMotion';
import { runViewTransition } from '../design/motion/useViewTransition';
import { KhataBookMark } from '../design/primitives';
import { useEngineState } from '../features/engine/store';
import { ClosingSummaryWatcher } from '../features/today/ClosingSummaryWatcher';
import { useApp } from './Providers';
import { OwnerControls } from '../features/auth/OwnerControls';

const CrystalBurst = lazy(() => import('../design/motion/CrystalBurst'));
const OnboardingFlow = lazy(() => import('../features/onboarding/OnboardingFlow'));

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const { strings: s, onboardingDone, litePerf, theme, setTheme, toast, dismissToast } = useApp();
  const { memory, burstKey } = useEngineState();
  const reduced = useReducedMotion();
  const [burstActive, setBurstActive] = useState(false);

  useEffect(() => {
    setScrolled(false);
  }, [pathname]);

  useEffect(() => {
    if (burstKey === 0 || litePerf) return;
    setBurstActive(true);
    const id = window.setTimeout(() => setBurstActive(false), 1400);
    return () => window.clearTimeout(id);
  }, [burstKey, litePerf]);

  const handleSpeak = () => {
    sound.play('nav');
    if (pathname !== '/') {
      runViewTransition(() => navigate('/'));
      window.setTimeout(() => {
        document.querySelector<HTMLButtonElement>('.orb')?.focus();
      }, 220);
      return;
    }
    const orb = document.querySelector<HTMLButtonElement>('.orb');
    if (orb && !orb.disabled) orb.focus();
  };

  const dark = theme === 'night';

  return (
    <div className="shell ds-grain" data-scrolled={scrolled}>
      {/* Mobile top-left shop pill */}
      <Link
        to="/"
        onClick={() => sound.play('nav')}
        className="kj-glass-nav kj-top-brand-mobile lg:hidden"
        aria-label={s.navHome}
      >
        <KhataBookMark className="h-5 w-5 shrink-0" />
        <span className="max-w-[140px] truncate text-xs font-semibold">
          {memory?.shopName || s.appName}
        </span>
      </Link>

      {/* Centered frosted navigation pill (desktop top-center / mobile bottom-center) */}
      <FloatingPill onSpeak={handleSpeak} />

      {/* Top-right ClockChip + theme toggle */}
      <div className="kj-top-util">
        <OwnerControls />
        <ClockChip />
        <button
          type="button"
          className="kj-glass-nav ds-tap grid h-12 w-12 place-items-center rounded-full"
          aria-label={dark ? s.themeParchment : s.themeNight}
          onClick={(ev) => {
            const rect = ev.currentTarget.getBoundingClientRect();
            setTheme(dark ? 'parchment' : 'night', {
              x: rect.x + rect.width / 2,
              y: rect.y + rect.height / 2,
            });
          }}
        >
          {dark ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
        </button>
      </div>

      {/* Main scrollable content */}
      <main
        className="route"
        onScrollCapture={(e) => setScrolled((e.target as HTMLElement).scrollTop > 4)}
      >
        {children}
      </main>

      {/* Glass notification Toast */}
      <Toast item={toast} onDismiss={dismissToast} />

      {/* Celebration burst when a payment arrives */}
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
