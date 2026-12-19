import { useState } from 'react';
import { LockKeyhole, UsersRound } from 'lucide-react';
import { Link } from 'react-router';
import { useApp } from '../../app/Providers';
import { Sheet } from '../../design/primitives';
import { LOGIN } from '../../i18n/strings';
import { useAuth } from './AuthProvider';
import './owner.css';

export function OwnerControls() {
  const {session,lock,logout,bypass}=useAuth();
  const {uiLang,strings:s}=useApp();
  const t=LOGIN[uiLang];
  const [menu,show]=useState(false);
  const [confirm,ask]=useState(false);
  if(!session && !bypass) return null;
  return <div className="ac ac-owner ac-flex">
    <button data-account="" aria-label={t.users} onClick={()=>show(true)}><UsersRound size={19}/>
      <span>{t.shopkeeper} · {session?.shopName ?? t.users}</span></button>
    {session && <button data-lock="" aria-label={t.lock} title={t.lock} onClick={lock}><LockKeyhole size={18}/></button>}
    <Sheet open={menu} labelledBy="ac-account" onClose={()=>{show(false);ask(false);}}>
      <div className="ac-stack">
        <h2 id="ac-account">{confirm?t.confirm:t.shopkeeper}</h2><b>{session?.shopName}</b>
        {!confirm && <Link data-users="" className="ac-button ac-primary" to="/users" onClick={()=>show(false)}>{t.users}</Link>}
        {session && <button onClick={()=>confirm?logout():ask(true)}>{t.logout}</button>}
        <button onClick={()=>{show(false);ask(false);}}>{s.cancel}</button>
      </div>
    </Sheet>
  </div>;
}
