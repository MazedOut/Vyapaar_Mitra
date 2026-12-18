// OWNER: Tirth (apps/web). One party's entries + WhatsApp reminder.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { whatsappReminder, type LedgerEntry, type PartyBalance, type ShopMemory } from '@vyapaar/core';
import { data } from '../config';

export default function PartyLedger() {
  const { id = '' } = useParams();
  const [p, setP] = useState<PartyBalance>();
  const [rows, setRows] = useState<LedgerEntry[]>([]);
  const [mem, setMem] = useState<ShopMemory>();
  useEffect(() => { data.balanceOf(id).then(setP); data.ledger(id).then(setRows); data.loadMemory().then(setMem); }, [id]);
  if (!p) return null;
  return (
    <div className="overflow-y-auto p-3">
      <h2 className="text-xl font-bold">{p.name}</h2>
      <p className="text-lg">Baaki: ₹{p.balance.toLocaleString('en-IN')}</p>
      {mem && p.phone && p.balance > 0 && (
        <a className="my-3 block rounded bg-green-600 p-3 text-center text-white" href={whatsappReminder(mem, p.name, p.phone, p.balance)} target="_blank" rel="noreferrer">WhatsApp reminder bhejo</a>
      )}
      {rows.map(r => (
        <div key={r.id} className={`border-b bg-white p-2 ${r.status === 'undone' ? 'line-through opacity-50' : ''}`}>
          <div className="text-xs text-gray-500">{new Date(r.at).toLocaleString('en-IN')}</div>{r.text}
        </div>
      ))}
    </div>
  );
}
