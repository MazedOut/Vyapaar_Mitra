import { useCallback, useState } from 'react';
import { Link, NavLink, Navigate, useLocation } from 'react-router';
import { BookOpen, ChartColumn, CircleUserRound, Share2 } from 'lucide-react';
import type { CustomerSummary } from '@vyapaar/core';
import { access } from '../../config';
import { useApp } from '../../app/Providers';
import { LOGIN, PORTAL, formatInr } from '../../i18n/strings';
import { CountUp } from '../../design/motion/CountUp';
import { useAuth } from './AuthProvider';
import { Preferences } from './Login';
import { Feedback, useResource, AccessQr } from './Resources';
import { Timeline } from './Timeline';
import './portal.css';

function Spending({value:v}: {value:CustomerSummary['spending']}) {
  const {uiLang}=useApp();
  const t=PORTAL[uiLang];
  const max=Math.max(1,...v.months.flatMap(m=>[m.payments,m.purchases]));
  const paid=v.months.reduce((n,m)=>n+m.payments,0);
  const total=Object.values(v.split).reduce((a,b)=>a+b,0);
  const ratio=paid / (paid + v.split.udhaar || 1);
  return <div className="ac-stack">
    <h1 className="kj-serif">{t.spending}</h1>
    {!total && !paid && <div className="ac-box">{t.empty}</div>}
    <section className="ac-box ac-stack"><h2>{t.six}</h2>
      <div className="ac-between ac-flex"><b className="ac-out">{t.sale}</b><b className="ac-in">{t.paid}</b></div>
      {v.months.map(m=><div key={m.month} className="ac-bars">
        <span>{new Date(m.month+'-01').toLocaleString('en-IN',{month:'short'})}</span>
        <div><i style={{width:m.purchases/max*100+'%'}}/><i style={{width:m.payments/max*100+'%'}}/></div>
        <small>{formatInr(m.purchases)} / {formatInr(m.payments)}</small>
      </div>)}
    </section>
    <section className="ac-box ac-flex"><div className="ac-ring" aria-hidden style={{background:paid+v.split.udhaar?
      'conic-gradient(var(--received) '+ratio*100+'%,var(--due) 0)':'var(--hairline)'}}/>
      <div><p>{t.paid} · {formatInr(paid)}</p><p>{t.udhaar} · {formatInr(v.split.udhaar)}</p></div></section>
    <div className="ac-box ac-stack"><h2>{t.mix}</h2>
      {(['upi','cash','card','udhaar'] as const).map(k=><div className="ac-flex ac-between" key={k}><span>{t[k]}</span>
        <b>{formatInr(v.split[k])} · {Math.round(100*v.split[k]/(total||1))}%</b></div>)}
    </div>
    <div className="ac-box ac-stack">
      <p>{t.average} · <b>{formatInr(v.averageBasket)}</b></p><p>{t.biggest} · <b>{formatInr(v.biggestPurchase)}</b></p>
      <p>{t.delta} · <b>{v.vsPreviousMonth===null?'—':v.vsPreviousMonth+'%'}</b></p>
    </div>
  </div>;
}

export default function Portal() {
  const {session,bypass}=useAuth();
  const {search,pathname}=useLocation();
  const preview=session?.role==='shopkeeper'||bypass ? new URLSearchParams(search).get('preview') || undefined : undefined;
  if (session?.role!=='customer' && !preview) return <Navigate to="/users" replace/>;
  return <CustomerView key={(preview??'self')+pathname} preview={preview}/>;
}

function CustomerView({preview}: {preview?:string}) {
  const {session,logout}=useAuth();
  const {uiLang,strings:s,soundEnabled,setSoundEnabled,litePerf}=useApp();
  const t=PORTAL[uiLang], l=LOGIN[uiLang];
  const {pathname}=useLocation();
  const history=pathname==='/me/history';
  const home=pathname==='/me';
  const [qr,show]=useState(false);
  const params=preview?'?preview='+encodeURIComponent(preview):'';
  const loader=useCallback(async()=>{
    const [summary,first,pay]=await Promise.all([
      access.me.summary(preview),
      history || home ? access.me.ledger(preview,undefined,home?5:200) : undefined,
      home && !preview ? access.me.payLink() : undefined,
    ]);
    const rows=first?.entries ?? [];
    let cursor=first?.before;
    while(history && cursor){
      const page=await access.me.ledger(preview,cursor,200,rows.at(-1)?.id);
      rows.push(...page.entries); cursor=page.before;
    }
    return {summary,rows,pay};
  },[preview,history,home]);
  const {data,error,updated,retry}=useResource(loader);
  const v=data?.summary;
  async function share() {
    if (!data || !v || preview) return;
    try {
      const entries=[...data.rows];
      let before=entries.at(-1)?.at;
      while(before){
        const page=await access.me.ledger(undefined,before,200,entries.at(-1)?.id);
        entries.push(...page.entries);before=page.before;
      }
      const text=[v.shopName,v.partyName,formatInr(v.balance),...entries.map(r=>[r.at.slice(0,10),r.kind==='sale'?t.sale:t.payment,formatInr(r.total),r.status==='undone'?s.undoneBadge:''].join(' '))].join('\n');
      if(navigator.share) await navigator.share({title:v.shopName,text});
      else {
        const print=document.createElement('pre');print.className='ac-print';print.textContent=text;
        document.body.append(print);window.print();print.remove();
      }
    } catch(e) { if (!(e instanceof DOMException && e.name==='AbortError')) retry(); }
  }
  return <main className="ac ac-portal kj-paper-dots" data-portal="">
    <div className="ac-content ac-stack">
      {preview && <div className="ac-preview ac-between ac-flex"><strong>{t.preview} · {v?.partyName}</strong><Link className="ac-button" to="/users">{s.back}</Link></div>}
      <header className="ac-flex ac-between"><strong>{session?.shopName ?? v?.shopName}</strong><small>{updated && t.updated+' '+updated}</small></header>
      {error || !v || !data ? <Feedback error={error} retry={retry}/> : history ? <>
        <h1 className="kj-serif">{t.history}</h1><Timeline rows={data.rows} phone={preview?undefined:v.shopPhone}/>
      </> : pathname==='/me/spending' ? <Spending value={v.spending}/> : pathname==='/me/profile' ?
        <section className="ac-box ac-stack"><h1 className="kj-serif">{v.partyName}</h1><p>{!preview && session?.maskedPhone}</p>
          {!preview && <><Preferences/><button aria-pressed={soundEnabled} onClick={()=>setSoundEnabled(!soundEnabled)}>{s.soundLabel} · {soundEnabled?s.soundOn:s.soundOff}</button>
            <button onClick={logout}>{l.logout}</button></>}</section> : <>
          <section className="ac-box ac-stack ac-balance"><p>{v.partyName}</p><h1 className="kj-serif">{v.balance<0?t.credit:t.due}</h1>
            <div className="ac-total">{litePerf?formatInr(Math.abs(v.balance)):<CountUp value={Math.abs(v.balance)}/>}</div>
            {v.oldestDue && v.balance>0 && <p>{Math.max(0,Math.floor((Date.now()-Date.parse(v.oldestDue))/86400000))} {t.since}</p>}
            {!preview && <><div className="ac-flex">{data.pay?.url ? <>
              <button type="button" onClick={()=>show(true)} className="ac-button ac-pay">{t.pay}</button><button type="button" onClick={()=>show(!qr)}>{qr?s.close:t.qr}</button>
            </> : v.balance>0 && <small>{t.unavailable}</small>}</div>
              {qr && data.pay?.url && <div className="ac-stack"><AccessQr value={data.pay.url}/>
                {v.upiId && <small style={{textAlign:'center'}}>{v.upiId}</small>}
                <a href={data.pay.url} className="ac-button">{s.openUpiApp}</a></div>}
              <button onClick={()=>void share()}><Share2 size={16}/>{t.share}</button></>}
          </section>
          <div className="ac-flex ac-between"><h2>{t.latest}</h2><Link className="ac-button" to={'/me/history'+params}>{t.history}</Link></div>
          <Timeline rows={data.rows} phone={preview?undefined:v.shopPhone} compact/>
        </>}
    </div>
    <nav className="kj-glass-nav ac-nav" aria-label={t.khata}>
      <NavLink end to={'/me'+params} aria-current={history?'page':undefined}><BookOpen/>{t.khata}</NavLink>
      <NavLink to={'/me/spending'+params}><ChartColumn/>{t.spending}</NavLink>
      <NavLink to={'/me/profile'+params}><CircleUserRound/>{t.profile}</NavLink>
    </nav>
  </main>;
}
