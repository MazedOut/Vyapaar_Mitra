import { lazy, Suspense, useEffect, useState } from 'react';
import { useApp } from '../../app/Providers';
import { LOGIN } from '../../i18n/strings';

const Qr = lazy(async () => ({default:(await import('qrcode.react')).QRCodeSVG}));
export function AccessQr({value}: {value:string}) {
  const {strings:s} = useApp();
  return <div className="ac-qr"><Suspense fallback={s.loading}>
    <Qr value={value} size={188} marginSize={4} fgColor="var(--qr-ink)" bgColor="var(--qr-paper)"/>
  </Suspense></div>;
}
export function useResource<T>(fetcher: () => Promise<T>) {
  const [data,set] = useState<T>();
  const [error,fail] = useState(false);
  const [updated,stamp] = useState('');
  const [version,bump] = useState(0);
  useEffect(() => {
    let active = true, count = 0;
    async function refresh() {
      const seq = ++count;
      try {
        const value = await fetcher();
        if (!active || seq !== count) return;
        set(value); fail(false);
        stamp(new Date().toLocaleTimeString('en-IN',{hour:'2-digit', minute:'2-digit'}));
      } catch { if (active && seq === count) fail(true); }
    }
    void refresh();
    const timer = window.setInterval(refresh,60000);
    window.addEventListener('focus',refresh);
    return () => { active=false; window.clearInterval(timer); window.removeEventListener('focus',refresh); };
  }, [fetcher,version]);
  return {data,error,updated,retry:()=>bump(v=>v+1)};
}
export function Feedback({error,retry}: {error:boolean;retry:()=>void}) {
  const {strings:s,uiLang} = useApp();
  const t=LOGIN[uiLang];
  return error ? <div role="alert" className="ac-flex">{navigator.onLine?t.down:t.offline}
    <button onClick={retry}>{s.retry}</button></div> : <div className="ac-skeleton" role="status">{s.loading}</div>;
}
