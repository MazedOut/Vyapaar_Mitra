// OWNER: Tirth (apps/web). One customer or supplier with balance.
import { Link } from 'react-router';
import type { PartyBalance } from '@vyapaar/core';

export function PartyRow({ p }: { p: PartyBalance }) {
  return (
    <Link to={`/party/${p.id}`} className="flex justify-between border-b bg-white p-3">
      <span>{p.name}</span>
      <span className={p.balance > 0 ? 'font-semibold text-red-600' : 'text-gray-500'}>₹{p.balance.toLocaleString('en-IN')}</span>
    </Link>
  );
}
