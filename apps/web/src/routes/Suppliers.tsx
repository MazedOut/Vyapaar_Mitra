// OWNER: Tirth (apps/web). List of suppliers with balances.
import { useEffect, useState } from 'react';
import type { PartyBalance } from '@vyapaar/core';
import { data } from '../config';
import { PartyRow } from '../components/PartyRow';

export default function Suppliers() {
  const [list, setList] = useState<PartyBalance[]>([]);
  useEffect(() => { data.balances('supplier').then(setList); }, []);
  return <div className="overflow-y-auto">{list.map(p => <PartyRow key={p.id} p={p} />)}</div>;
}
