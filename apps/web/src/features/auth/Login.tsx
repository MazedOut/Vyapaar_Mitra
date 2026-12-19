import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ArrowLeft, ArrowRight, BookOpen, Check, Delete, Moon, Store, Sun } from 'lucide-react';
import { AccessError } from '@vyapaar/api-client';
import type { AuthRole } from '@vyapaar/core';
import { access } from '../../config';
import { useApp } from '../../app/Providers';
import { LOGIN } from '../../i18n/strings';
import { ClockChip, GlassCard, Toast } from '../../design/glass';
import { KhataBookMark, Sheet } from '../../design/primitives';
import { AnimatedEnvironment } from '../../design/art/AnimatedEnvironment';
import { ProceduralHeroScene } from '../../design/art/ProceduralScene';
import { MARIGOLD_GRID } from '../../design/art/pixelGrids';
import { PixelArt } from '../../design/art/PixelArt';
import { runViewTransition } from '../../design/motion/useViewTransition';
import { useReducedMotion } from '../../design/motion/useReducedMotion';
import { sound } from '../../audio/sound';
import { sceneByHour } from '../story/sceneByHour';
import { useAuth } from './AuthProvider';
import { remembered, storage } from './session';

export function Preferences() {
  const {strings:s, theme, setTheme, uiLang, setUiLang} = useApp();
  return <div className="ac-flex ac-prefs" role="group" aria-label={s.uiLangLabel}>
    {(['hinglish','en','hi','gu'] as const).map((lang,i) => <button key={lang} aria-pressed={lang === uiLang}
      onClick={() => setUiLang(lang)}>{[s.uiHinglish,s.uiEn,s.uiHi,s.uiGu][i]}</button>)}
    <button aria-label={theme === 'night' ? s.themeParchment : s.themeNight}
      onClick={() => setTheme(theme === 'night' ? 'parchment' : 'night')}>{theme === 'night' ? <Sun/> : <Moon/>}</button>
  </div>;
}
function parseInvite(text: string) {
  try { return decodeURIComponent(new URL(text).pathname.split('/join/')[1] ?? '').trim(); }
  catch { return text.trim(); }
}

export default function Login({join}: {join?: string}) {
  const auth = useAuth();
  const {strings:s,uiLang,showToast,toast,dismissToast,litePerf} = useApp();
  const t = LOGIN[uiLang];
  const location = useLocation();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const scene = sceneByHour();
  const [failedScene, setFailedScene] = useState<string>();
  const [role, setRole] = useState<AuthRole | undefined>(auth.locked ? 'shopkeeper' : join ? 'customer' : undefined);
  const [remember, setRemember] = useState(remembered);
  const [invite, setInvite] = useState(join ?? '');
  const [digits, setDigits] = useState('');
  const [first, setFirst] = useState('');
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [canRetry, setCanRetry] = useState(false);
  const [bloom, setBloom] = useState(false);
  const [until, setUntil] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const focus = useRef<HTMLHeadingElement>(null);
  const owner = role === 'shopkeeper';
  const setup = !auth.status?.hasPin && !auth.locked;
  const disabled = busy || seconds > 0;
  const title = !role ? t.headline : !owner ? t.hello : first ? t.repeat : setup ? t.setup : t.pin;
  useEffect(() => { focus.current?.focus(); }, [role,first]);
  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((until-Date.now())/1000));
      setSeconds(left);
      if (!left) { setUntil(0); setError(''); }
    }, 250);
    return () => window.clearInterval(timer);
  }, [until]);
  function select(next?: AuthRole) {
    if (next) storage(true,'vm.auth.role',next);
    setDigits(''); setFirst(''); setError(''); setCanRetry(false); setRole(next);
    sound.play('nav');
  }
  function fail(msg: string) {
    setDigits(''); setError(msg); showToast(msg); sound.play('error');
  }
  async function submit() {
    if (disabled || digits.length < 4) return;
    if (setup && owner) {
      if (!first) { setFirst(digits); setDigits(''); return; }
      if (first !== digits) { setFirst(''); fail(t.mismatch); return; }
    }
    setBusy(true);
    try {
      const result = owner ? await (setup ? access.auth.setup(digits) : access.auth.owner(digits))
        : await access.auth.customer(parseInvite(invite),digits);
      sound.play('success');
      if (!litePerf && !reduced) {
        setBloom(true);
        await new Promise(resolve => window.setTimeout(resolve,450));
      }
      const next = new URLSearchParams(location.search).get('next');
      const destination = owner ? (next && /^\/(?![\/\\])/.test(next) ? next : '/') : '/me';
      const enter = () => {
        auth.enter(result,remember);
        if (!auth.locked) navigate(destination, {replace:true});
      };
      if (litePerf || auth.locked) enter(); else runViewTransition(enter);
    } catch (e) {
      const err = e instanceof AccessError ? e : undefined;
      setCanRetry(!err || err.status >= 500);
      if (err?.retryAfter) {
        setUntil(Date.now()+err.retryAfter*1000); setSeconds(err.retryAfter);
      }
      if (err?.code === 'PIN_EXISTS' || err?.code === 'PIN_REQUIRED') { auth.retry(); return; }
      fail(!navigator.onLine ? t.offline : err?.retryAfter ? t.wait : err?.code === 'ARCHIVED' ? t.archived :
        err?.code === 'WRONG_PIN' ? t.wrong + ' · ' + err.attemptsLeft + ' ' + t.attempts :
        err?.code === 'INVALID_INVITE' ? t.invalid : t.down);
      setBusy(false);
    }
  }
  function press(key: string) {
    if (disabled || help) return;
    if (key === 'Enter') { void submit(); return; }
    if (!litePerf && !reduced) navigator.vibrate?.(10);
    setError('');
    setDigits(v => key === 'Backspace' ? v.slice(0,-1) : (v + key).slice(0,6));
  }
  useEffect(() => {
    if (!owner || help) return;
    const handler = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || !/^(\d|Backspace|Enter)$/.test(e.key)) return;
      if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) return;
      e.preventDefault(); if (!e.repeat) press(e.key);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });
  return <main className="ac ac-login ds-grain isolate">
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {failedScene === scene.src ? <ProceduralHeroScene mood={scene.mood}/> :
        <AnimatedEnvironment src={scene.src} priority onError={() => setFailedScene(scene.src)}/>}
    </div>
    <div className="ac-flex ac-tools">
      <div className="kj-glass-nav ac-brand ac-flex"><KhataBookMark className="h-6 w-6"/>{s.appName}</div>
      <ClockChip city={auth.status?.shopName}/>
    </div>
    <GlassCard className="ac-card" aria-busy={busy}>
      {auth.loading ? <div className="ac-skeleton" role="status">{s.loading}</div> : !auth.status ?
        <div className="ac-stack" role="alert">{navigator.onLine?t.down:t.offline}<button onClick={auth.retry}>{s.retry}</button></div> :
        bloom ? <div className="ac-bloom"><PixelArt grid={MARIGOLD_GRID} size={148}/></div> :
        <div className="ac-stack ac-flip" key={role ?? 'start'}>
          <header className="ac-flex">
            {role && !auth.locked && <button aria-label={t.choose} disabled={busy} onClick={() => select()}><ArrowLeft/></button>}
            {!role && <PixelArt grid={MARIGOLD_GRID} size={58}/>}
            <span className="ac-eyebrow">{auth.status.shopName}</span>
          </header>
          <h1 className="kj-serif" tabIndex={-1} ref={focus}>{title}</h1>
          {auth.expired && <p role="status">{t.again}</p>}
          {!role ? <div className="ac-options">{(['shopkeeper','customer'] as const).map(r => {
            const Icon = r === 'shopkeeper' ? Store : BookOpen;
            return <button key={r} data-role={r} data-last={storage(true,'vm.auth.role') === r} onClick={() => select(r)}>
              <Icon size={30} strokeWidth={1.5}/><strong className="kj-serif">{t[r]}</strong>
              <span>{r === 'shopkeeper' ? t.counter : t.book}</span><ArrowRight size={18}/>
            </button>;
          })}</div> : owner ? <>
            <div className="ac-flex ac-dots" key={error} data-error={!!error} aria-label={t.digits} onPaste={e => e.preventDefault()}>
              {[0,1,2,3,4,5].map(i => <i key={i} data-full={i<digits.length}/>)}<small>{t.digits}</small>
            </div>
            <div className="ac-pad">{['1','2','3','4','5','6','7','8','9','Backspace','0','Enter'].map(key =>
              <button key={key} data-key={key} disabled={disabled || (key === 'Enter' && digits.length<4)}
                aria-label={key === 'Enter' ? s.next : key === 'Backspace' ? t.erase : key}
                onClick={() => { press(key); focus.current?.focus(); }}>
                {key === 'Enter' ? <Check/> : key === 'Backspace' ? <Delete/> : key}
              </button>)}</div>
          </> : <form className="ac-stack" onSubmit={e => { e.preventDefault(); void submit(); }}>
            <label>{t.invite}<input required name="invite" type="password" autoComplete="off" value={invite} onChange={e => setInvite(e.target.value)}/></label>
            <label>{t.last}<input name="digits" type="password" required inputMode="numeric" autoComplete="off" maxLength={4}
              value={digits} onChange={e => setDigits(e.target.value.replace(/\D/g,''))}/></label>
            <button className="ac-primary" disabled={disabled || !invite || digits.length !== 4}>{busy?s.loading:t.open}<ArrowRight/></button>
          </form>}
          <div aria-live="polite" className="ac-error">{error}{seconds > 0 && ' ' + Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0')}</div>
          {canRetry && <button onClick={()=>{setCanRetry(false);setError('');auth.retry();}}>{s.retry}</button>}
          {role && <div className="ac-flex ac-between">
            {!auth.locked && <label className="ac-flex"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}/>{t.remember}</label>}
            {owner && !setup && <button onClick={() => setHelp(true)}>{t.forgot}</button>}
            {auth.locked && <button onClick={auth.logout}>{t.logout}</button>}
          </div>}
          <Preferences/>
        </div>}
    </GlassCard>
    <Sheet open={help} labelledBy="reset-help" onClose={() => setHelp(false)}>
      <div className="ac-stack"><h2 id="reset-help">{t.forgot}</h2><p>{t.help}</p><button onClick={() => setHelp(false)}>{s.close}</button></div>
    </Sheet>
    <Toast item={toast?.text === error ? toast : null} onDismiss={dismissToast}/>
  </main>;
}
