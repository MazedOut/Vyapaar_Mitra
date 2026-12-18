// OWNER: Tirth (apps/web). Bottom navigation.
import { NavLink } from 'react-router';
import { t } from '../i18n/strings';

const tabs = [['/', t.home], ['/customers', t.customers], ['/suppliers', t.suppliers], ['/today', t.today]] as const;
export function NavBar() {
  return (
    <nav className="grid grid-cols-4 border-t bg-white text-center text-sm">
      {tabs.map(([to, label]) => (
        <NavLink key={to} to={to} end className={({ isActive }) => `p-3 ${isActive ? 'font-bold text-orange-700' : 'text-gray-600'}`}>{label}</NavLink>
      ))}
    </nav>
  );
}
