import { useState } from 'react';
import type { HistoryEntry } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { PORTAL, formatInr } from '../../i18n/strings';
import { Sheet } from '../../design/primitives';

const day = (at:string) => new Date(at).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'});
const month = (at:string) => new Date(Date.parse(at)+19800000).toISOString().slice(0,7);
export function exportLedger(rows:HistoryEntry[]) {
  const values = [['at','kind','total','status','text','source','parsed_by','splits'],
    ...rows.map(r=>[r.at,r.kind,String(r.total),r.status,r.rawText ?? r.text,r.source ?? '',r.parsed_by ?? '',JSON.stringify(r.splits)])];
  const csv = values.map(line=>line.map(v=>'"'+(/^[\s]*[=+@-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  a.download='ledger.csv'; a.click();
  window.setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

export function Timeline({rows,phone,compact=false,audit=false}: {rows:HistoryEntry[];phone?:string;compact?:boolean;audit?:boolean}) {
  const {uiLang,strings:s}=useApp();
  const t=PORTAL[uiLang];
  const [query,search]=useState('');
  const [period,choose]=useState('');
  const [filter,select]=useState('all');
  const [entry,open]=useState<HistoryEntry>();
  const kind=(r:HistoryEntry)=>r.kind==='payment_in'?t.payment:t.sale;
  const label=(r:HistoryEntry)=>r.text ? (audit ? r.text : kind(r)+' · '+r.text) : kind(r);
  const list=rows.filter(r=>(!period||month(r.at)===period) &&
    (filter==='all'||(filter==='payment'?r.kind==='payment_in':r.splits.some(a=>a.method==='udhaar'))) &&
    [label(r),r.rawText,kind(r),r.total,day(r.at),...r.splits.map(a=>t[a.method])].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const digits=phone?.replace(/\D/g,'');
  const contact=digits?.length===10?'91'+digits:digits;
  function chips(r:HistoryEntry) {
    return <span className="ac-chips">{r.splits.map((sp,i)=><span key={i}>{t[sp.method]} {formatInr(sp.amount)}</span>)}
      {r.status==='undone' && <b>{s.undoneBadge}</b>}</span>;
  }
  return <div className="ac-stack">
    {!compact && <>
      <div className="ac-flex">{(['all','udhaar','payment'] as const).map(f=><button key={f} aria-pressed={filter===f} onClick={()=>select(f)}>{t[f]}</button>)}</div>
      <div className="ac-fields"><input type="search" value={query} aria-label={t.search} placeholder={t.search} onChange={e=>search(e.target.value)}/>
        <select aria-label={t.month} value={period} onChange={e=>choose(e.target.value)}><option value="">{t.month} · {t.all}</option>
          {[...new Set(rows.map(r=>month(r.at)))].map(m=><option key={m}>{m}</option>)}</select></div>
      {audit && <button onClick={()=>exportLedger(rows)} disabled={!rows.length}>{t.exportCsv}</button>}
    </>}
    {!list.length && <p className="ac-box">{t.empty}</p>}
    {list.map((r,i)=><div key={r.id}>
      {!compact && (!i||month(list[i-1].at)!==month(r.at)) && <h3 className="ac-month">{new Date(r.at).toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'Asia/Kolkata'})}</h3>}
      <button className="ac-row" data-entry="" onClick={()=>open(r)}>
        <span className={r.status==='undone'?'line-through':''}><b>{label(r)}</b><small>{day(r.at)}</small>
          {audit && <small>{[r.rawText,r.source,r.parsed_by].filter(Boolean).join(' · ')}</small>}{chips(r)}</span>
        <b className={r.kind==='payment_in'?'ac-in':'ac-out'}>{formatInr(r.total)}</b>
      </button>
    </div>)}
    <Sheet open={!!entry} onClose={()=>open(undefined)} labelledBy="ac-entry-title">
      {entry && <div className="ac-stack"><h2 id="ac-entry-title">{kind(entry)} · {formatInr(entry.total)}</h2>
        <p>{day(entry.at)}</p>{entry.text && <p>{entry.text}</p>}{chips(entry)}
        {audit && <p>{[t.source,entry.rawText || entry.text,entry.source,entry.parsed_by].filter(Boolean).join(' · ')}</p>}
        {contact && <a className="ac-button" href={'https://wa.me/'+contact+'?text='+encodeURIComponent([t.review,day(entry.at),kind(entry),formatInr(entry.total)].join(' · '))} target="_blank" rel="noreferrer">{t.issue}</a>}
        <button onClick={()=>open(undefined)}>{s.close}</button></div>}
    </Sheet>
  </div>;
}
