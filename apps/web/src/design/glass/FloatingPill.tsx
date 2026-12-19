// OWNER: Tirth (apps/web). FloatingPill frosted navigation (desktop top-center pill + mobile bottom dock with active dot).
import { CalendarDays, Mic, Settings, Store, Users } from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { useApp } from '../../app/Providers';
import { sound } from '../../audio/sound';
import { runViewTransition } from '../motion/useViewTransition';
import { KhataBookMark } from '../primitives/Icons';

export function FloatingPill({ onSpeak }: { onSpeak: () => void }) {
  const { pathname, state: routeState } = useLocation();
  const navigate = useNavigate();
  const { strings: s } = useApp();

  const partyType = (routeState as { partyType?: 'customer' | 'supplier' } | null)?.partyType;
  const effectivePath = pathname.startsWith('/party/')
    ? (partyType === 'supplier' ? '/suppliers' : '/customers')
    : pathname;

  const desktopLinks = [
    { to: '/customers', label: s.navCustomers },
    { to: '/suppliers', label: s.navSuppliers },
    { to: '/today', label: s.navToday },
    { to: '/settings', label: s.navSettings },
  ] as const;

  const mobileItems = [
    { to: '/', label: s.navHome, Icon: Mic, end: true },
    { to: '/customers', label: s.navCustomers, Icon: Users, end: false },
    { to: '/suppliers', label: s.navSuppliers, Icon: Store, end: false },
    { to: '/today', label: s.navToday, Icon: CalendarDays, end: false },
    { to: '/settings', label: s.navSettings, Icon: Settings, end: false },
  ] as const;

  const go = (to: string) => (ev: React.MouseEvent<HTMLAnchorElement>) => {
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    sound.play('nav');
    runViewTransition(() => navigate(to));
  };

  return (
    <>
      {/* Desktop top-center frosted pill */}
      <nav aria-label={s.appName} className="kj-glass-nav kj-pill-desktop">
        <Link
          to="/"
          onClick={go('/')}
          aria-label={s.navHome}
          className="flex min-h-12 min-w-12 items-center justify-center rounded-full px-2"
          style={{ color: 'var(--text)' }}
        >
          <KhataBookMark className="h-6 w-6" />
        </Link>
        {desktopLinks.map(({ to, label }) => {
          const active = effectivePath === to;
          return (
            <NavLink
              key={to}
              to={to}
              onClick={go(to)}
              aria-current={active ? 'page' : undefined}
            >
              {label}
            </NavLink>
          );
        })}
        <button type="button" onClick={onSpeak} className="kj-pill-speak">
          <Mic className="h-4 w-4" aria-hidden="true" />
          <span>{s.navSpeak}</span>
        </button>
      </nav>

      {/* Mobile bottom-center frosted pill dock (no sliding blob; active dot + filled stroke) */}
      <nav aria-label={s.appName} className="kj-glass-nav kj-pill-mobile">
        {mobileItems.map(({ to, label, Icon, end }) => {
          const active = effectivePath === to;
          return (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={go(to)}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
            >
              <Icon
                size={20}
                strokeWidth={active ? 2.4 : 1.75}
                fill={active ? 'var(--accent-soft)' : 'none'}
                aria-hidden="true"
              />
              <span className="max-w-full truncate">{label}</span>
              <span
                className="kj-active-dot"
                style={{ opacity: active ? 1 : 0 }}
                aria-hidden="true"
              />
            </NavLink>
          );
        })}
      </nav>
    </>
  );
}
