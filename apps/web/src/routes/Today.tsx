// OWNER: Tirth (apps/web). Today's summary.
import { useEffect, useState } from 'react';
import type { DaySummary } from '@vyapaar/core';
import { data } from '../config';

export default function Today() {
  const [s, setS] = useState<DaySummary>();
  useEffect(() => { data.todaySummary().then(setS); }, []);
  if (!s) return null;
  const row = (k: string, v: number) => <div className="flex justify-between border-b bg-white p-3"><span>{k}</span><b>₹{v.toLocaleString('en-IN')}</b></div>;
  return <div>{row('Total aaya', s.total)}{row('UPI', s.upi)}{row('Cash', s.cash)}{row('Udhaar diya', s.udhaarGiven)}{row('Udhaar wapas', s.udhaarBack)}</div>;
}
