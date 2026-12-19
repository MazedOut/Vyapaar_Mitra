import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AccessError } from '@vyapaar/api-client';
import type { Customer, CustomerInvite, HistoryEntry } from '@vyapaar/core';
import { access } from '../../config';
import { useApp } from '../../app/Providers';
import { LOGIN, MANAGE, PORTAL, formatInr } from '../../i18n/strings';
import { engineStore, useEngineState } from '../engine/store';
import { loadShopMemory } from '../engine/useEngine';
import { reminderFor } from '../parties/reminder';
import { Sheet } from '../../design/primitives';
import { AccessQr, Feedback, useResource } from './Resources';
import { Timeline } from './Timeline';
import './portal.css';

function Hold({confirm}: {confirm:()=>void}) {
  const {uiLang}=useApp();
  const timer=useRef<number | undefined>(undefined);
  function stop(){window.clearTimeout(timer.current); timer.current=undefined;}
  function begin(){
    if(timer.current===undefined) timer.current=window.setTimeout(confirm,700);
  }
  useEffect(()=>{
    window.addEventListener('blur',stop);
    return ()=>{stop();window.removeEventListener('blur',stop);};
  },[]);
  return <button className="ac-hold" onPointerDown={e=>{if(e.button===0)begin();}} onPointerUp={stop}
    onPointerLeave={stop} onPointerCancel={stop} onBlur={stop} onKeyDown={e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();begin();}
    }} onKeyUp={stop}>{MANAGE[uiLang].hold}</button>;
}
function Audit({id}:{id:string}) {
  const loader=useCallback(async()=>{
    const entries:HistoryEntry[]=[];
    let before:string|undefined;
    do {
      const page=await access.customers.history(id,before,200,entries.at(-1)?.id);
      entries.push(...page.entries);before=page.before;
    } while(before);
    return entries;
  },[id]);
  const {data,error,retry}=useResource(loader);
  return <div className="ac-audit">{error||!data?<Feedback error={error} retry={retry}/>:<Timeline audit rows={data}/>}</div>;
}

type Panel='add'|'details'|'archive'|'history'|'invite';
export default function Users() {
  const {strings:s,uiLang,showToast}=useApp();
  const {memory}=useEngineState();
  const t=MANAGE[uiLang], p=PORTAL[uiLang], l=LOGIN[uiLang];
  const load=useCallback(()=>access.customers.list('all'),[]);
  const {data:customers,error,retry}=useResource(load);
  const [query,search]=useState('');
  const [filter,select]=useState('active');
  const [sort,order]=useState('most');
  const [panel,setPanel]=useState<Panel>();
  const [current,pick]=useState<Customer>();
  const [invite,setInvite]=useState<CustomerInvite>();
  const [busy,setBusy]=useState(false);
  const [message,alert]=useState('');
  const [field,invalid]=useState('');
  function open(next?:Panel){
    setPanel(next);alert('');invalid('');
    if(next!=='invite')setInvite(undefined);
  }
  const list=customers??[];
  const active=list.filter(c=>!c.archived);
  const metrics={total:list.length,active:active.length,archived:list.length-active.length,
    due:formatInr(list.reduce((a,c)=>a+Math.max(0,c.balance),0))};
  const visible=list.filter(c=>{
    if(![c.name,c.phone].join(' ').toLowerCase().includes(query.trim().toLowerCase()))return false;
    if(filter==='archived')return c.archived;
    if(c.archived)return false;
    if(filter==='over')return c.creditLimit!=null && c.balance>c.creditLimit;
    if(filter==='missing')return !c.phone;
    return true;
  }).sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='recent'?
    (b.lastActivityAt??'').localeCompare(a.lastActivityAt??''):b.balance-a.balance);
  const remind=current && reminderFor(current,memory,s);
  async function action(task:()=>Promise<void>) {
    if (busy) return;
    setBusy(true);alert('');
    try { await task();retry();engineStore.bumpData(); }
    catch(e){alert(e instanceof AccessError && e.code==='DUPLICATE'?t.duplicate:l.down);}
    finally{setBusy(false);}
  }
  function add(form:HTMLFormElement) {
    const values=new FormData(form);
    const name=String(values.get('name')).trim(), phone=String(values.get('phone')).replace(/[\s()-]/g,'');
    const number=String(values.get('limit')).trim();
    function fail(key:string,hint:string){invalid(key);alert(hint);}
    if(name.length<2||name.length>60)return fail('name',t.invalidName);
    if(!/^(?:\+?91)?[6-9]\d{9}$/.test(phone))return fail('phone',t.invalidPhone);
    if(number && !/^\d{1,10}(\.\d{1,2})?$/.test(number))return fail('limit',t.invalidLimit);
    void action(async()=>{
      await access.customers.create({name,phone,creditLimit:number?Number(number):undefined});
      open();select('active');search('');void loadShopMemory();
    });
  }
  function change() {
    if(!current)return;
    void action(async()=>{
      if(current.archived)await access.customers.restore(current.id);
      else await access.customers.archive(current.id);
      open();
    });
  }
  return <div className="ac ac-user kj-paper-dots">
    <div className="ac-content ac-stack">
      <header className="ac-flex ac-between"><h1 className="kj-serif">{l.users}</h1>
        <button className="ac-primary" data-add="" onClick={()=>{pick(undefined);open('add');}}>{t.add}</button></header>
      {!customers||error?<Feedback error={error} retry={retry}/>:<>
        <div className="ac-metrics">{(['total','active','archived','due'] as const).map(k=><div key={k}>{t[k]}<b>{metrics[k]}</b></div>)}</div>
        <div className="ac-fields"><input type="search" value={query} placeholder={p.search} aria-label={p.search} onChange={e=>search(e.target.value)}/>
          <select value={sort} onChange={e=>order(e.target.value)} aria-label={t.sort}>
            {(['most','recent','name'] as const).map(k=><option value={k} key={k}>{t[k]}</option>)}</select></div>
        <div className="ac-flex">{(['active','archived','over','missing'] as const).map(k=>
          <button key={k} data-filter={k} aria-pressed={filter===k} onClick={()=>select(k)}>{t[k]}</button>)}</div>
        {!visible.length&&<p className="ac-box">{p.empty}</p>}
        {visible.map(c=><button key={c.id} data-customer={c.id} className="ac-row" onClick={()=>{pick(c);open('details');}}>
          <span><strong>{c.name}</strong><small>{c.phone||t.missing} · {t[c.inviteState]}</small>
            {c.lastActivityAt&&<small>{new Date(c.lastActivityAt).toLocaleDateString('en-IN')}</small>}</span>
          <b className={c.balance>0?'ac-out':'ac-in'}>{formatInr(c.balance)}</b>
        </button>)}</>}
    </div>
    <Sheet open={!!panel} onClose={()=>{if(!busy)open();}} labelledBy="ac-customer">
      <div className="ac-stack" key={panel} aria-busy={busy}>
        <div className="ac-flex ac-between"><h2 id="ac-customer">{current?.name??t.add}</h2>
          <button data-close="" disabled={busy} onClick={()=>open()}>{s.close}</button></div>
        {panel==='add' && <form className="ac-stack" noValidate onSubmit={e=>{e.preventDefault();add(e.currentTarget);}}>
          {(['name','phone','limit'] as const).map(k=><label key={k}>{t[k]}
            <input name={k} autoComplete="off" inputMode={k==='phone'?'tel':k==='limit'?'decimal':'text'} aria-invalid={field===k}/>
            {field===k&&<span role="alert" className="ac-error">{message}</span>}</label>)}
          <button className="ac-primary" disabled={busy}>{t.add}</button>
        </form>}
        {current && panel==='details' && <>
          <p>{current.phone||t.missing} · {formatInr(current.balance)}</p>
          <button data-history="" onClick={()=>open('history')}>{p.history}</button>
          <Link data-preview="" className="ac-button" to={'/me?preview='+encodeURIComponent(current.id)}>{p.preview}</Link>
          {!current.archived && <button data-invite="" disabled={busy||!current.phone} onClick={()=>void action(async()=>{
            const res=await access.customers.invite(current.id);setInvite(res);open('invite');
          })}>{t.invite}</button>}
          {!current.archived&&remind&&<a className="ac-button" href={remind} target="_blank" rel="noreferrer">{t.reminder}</a>}
          <button data-archive="" disabled={busy} onClick={()=>open('archive')}>{current.archived?t.restore:t.archive}</button>
        </>}
        {panel==='history'&&current&&<Audit id={current.id}/>}
        {panel==='archive'&&current&&<>
          <p>{current.name} · {current.archived?t.restore+'?':t.confirm}</p>
          {current.balance>(memory?.confirmLimit??0)?<Hold confirm={change}/>:<button data-confirm="" disabled={busy} onClick={change}>{s.yes}</button>}
          <button onClick={()=>open('details')}>{s.cancel}</button>
        </>}
        {invite&&panel==='invite'&&current&&<>
          <AccessQr value={invite.link}/><strong>{invite.code}</strong><p>{t.code} · {new Date(invite.expiresAt).toLocaleDateString('en-IN')}</p>
          <button onClick={async()=>{try{await navigator.clipboard.writeText(invite.link);showToast(t.copied);}catch{alert(invite.link);}}}>{t.copy}</button>
          <a className="ac-button" target="_blank" rel="noreferrer" href={'https://wa.me/'+current.phone?.replace(/\D/g,'')+'?text='+encodeURIComponent(t.join+' '+invite.link)}>{t.whatsapp}</a>
        </>}
        {message&&!field&&<p className="ac-error" role="alert">{message}</p>}
      </div>
    </Sheet>
  </div>;
}
