import { type ReactNode } from 'react';
import { Navigate, useLocation, useMatch } from 'react-router';
import { AppShell } from '../../app/AppShell';
import { useAuth } from './AuthProvider';
import Login from './Login';

export function RequireRole({children}: {children: ReactNode}) {
  const {session,locked,bypass,loading,status} = useAuth();
  const {pathname, search} = useLocation();
  const join = useMatch('/join/:token');
  const portal = useMatch('/me/*');
  if (locked) return <Login/>;
  if (pathname === '/welcome' && !bypass && session?.role !== 'shopkeeper') return <main className="route">{children}</main>;
  if (loading || !status) return <Login/>;
  if (join || pathname === '/login') return session ?
    <Navigate to={session.role === 'customer'?'/me':'/'} replace/> : <Login key={join?.params.token} join={join?.params.token}/>;
  if (!session && !bypass) {
    if (pathname === '/') return <Navigate to="/welcome" replace/>;
    return <Navigate to={'/login?next=' + encodeURIComponent(pathname + search)} replace/>;
  }
  if (session?.role === 'customer' && !portal) return <Navigate to="/me" replace/>;
  if (portal) return <>{children}</>;
  return <AppShell>{children}</AppShell>;
}
