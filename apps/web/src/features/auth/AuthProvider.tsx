import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AuthLogin, AuthSession, AuthStatus } from '@vyapaar/core';
import { access } from '../../config';
import { EngineProvider } from '../engine/EngineProvider';
import { useApp } from '../../app/Providers';
import { enableShop, hasSession, saveSession, storage } from './session';
import './access.css';
import { setCapabilities } from './visible';

interface Auth {
  session?: AuthSession;
  status?: AuthStatus;
  loading: boolean;
  expired: boolean;
  bypass: boolean;
  locked: boolean;
  retry: () => void;
  enter: (login: AuthLogin, remember: boolean) => void;
  lock: () => void;
  logout: () => void;
}
const ctx = createContext<Auth | undefined>(undefined);
export function useAuth() {
  const auth = useContext(ctx);
  if (!auth) throw new Error('Missing AuthProvider');
  return auth;
}
const idle = 600000;
const last = 'vm.auth.activity';
export function AuthProvider({children}: {children: ReactNode}) {
  const { uiLang } = useApp();
  const [status, setStatus] = useState<AuthStatus>();
  const [session, setSession] = useState<AuthSession>();
  const [loading, setLoading] = useState(true);
  const [expired, setExpired] = useState(false);
  const [locked, setLocked] = useState(false);
  const [attempt, reload] = useState(0);
  const bypass = !expired && !session && status?.mode === 'off' && import.meta.env.DEV && import.meta.env.VITE_SKIP_LOGIN === '1';
  const owner = session?.role === 'shopkeeper';
  const lock = () => { storage(true, last, '0'); enableShop(false); setLocked(true); };
  function clear() {
    saveSession();
    storage(true, last, null);
    setSession(undefined);
    setLocked(false);
  }
  function logout() {
    void access.auth.logout().catch(() => undefined);
    clear();
    window.location.replace('/login');
  }
  function enter(login: AuthLogin, remember: boolean) {
    saveSession(login, remember);
    storage(true, last, String(Date.now()));
    enableShop(login.role === 'shopkeeper');
    setSession(login);
    setLocked(false);
    setExpired(false);
    setStatus(s => s && login.role === 'shopkeeper' ? {...s, hasPin: true} : s);
  }
  useEffect(() => {
    let live = true;
    const expire = () => { clear(); setExpired(true); };
    window.addEventListener('vm:expired', expire);
    setLoading(true);
    void (async () => {
      try {
        const info = await access.auth.status();
        if (!live) return;
        setStatus(info);
        setCapabilities(info);
        if (hasSession()) {
          const current = await access.auth.me();
          if (!live) return;
          const shouldLock = current.role === 'shopkeeper' && Date.now() - Number(storage(true, last)) >= idle;
          enableShop(!shouldLock && current.role === 'shopkeeper');
          setLocked(shouldLock);
          setSession(current);
        } else enableShop(info.mode === 'off' && import.meta.env.DEV && import.meta.env.VITE_SKIP_LOGIN === '1');
      } catch {
        if (live && hasSession()) setStatus(undefined);
      } finally { if (live) setLoading(false); }
    })();
    return () => { live = false; window.removeEventListener('vm:expired', expire); };
  }, [attempt]);
  useEffect(() => {
    if (!session) return;
    let activeAt = Number(storage(true, last)) || Date.now();
    const tick = () => {
      if (Date.now() >= session.expiresAt) { clear(); setExpired(true); }
      else if (owner && !locked && Date.now() - activeAt >= idle) lock();
    };
    const active = () => {
      if (locked || !owner) return;
      if (Date.now() - activeAt >= idle) return lock();
      activeAt = Date.now();
      storage(true, last, String(activeAt));
    };
    const timer = window.setInterval(tick, 1000);
    const events = ['pointerdown','keydown','wheel','touchstart'];
    events.forEach(e => window.addEventListener(e, active, true));
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      events.forEach(e => window.removeEventListener(e, active, true));
      window.removeEventListener('focus', tick);
    };
  }, [session, locked, owner]);
  return <ctx.Provider value={{status, session, bypass, loading, expired, locked, enter, lock, logout, retry: () => reload(n => n + 1)}}>
    {(owner || bypass) && !locked ? <EngineProvider uiLang={uiLang}>{children}</EngineProvider> : children}
  </ctx.Provider>;
}
