// OWNER: Tirth (apps/web). Written by Yash's agent for the learning task (19 Dec 2026), logged in docs/qa/BUGS.md.
// Basic form to fix a card or a "pakka?" entry: customer, item, qty, unit, amount. Functional only; Tirth owns the design.
// Only changed fields are sent (CardEdits); the server re-prices, re-checks safety and learns from them.
import { useState } from 'react';
import type { CardEdits, Envelope, ShopMemory } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { Button } from '../../design/primitives';

const UNITS = ['kg', 'g', 'l', 'ml', 'pc', 'pkt', 'dozen', 'peti', 'bori'];
const SUPPLIER_SIDE = new Set(['purchase', 'payment_out', 'order_draft']);
const fieldStyle = { borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' };
const fieldClass = 'w-full rounded-xl border px-3 py-2 text-base';

interface Row { itemId: string; qty: string; unit: string; amount: string }

export function EditEntry({ env, memory, busy, onSave, onCancel }: {
  env: Envelope;
  memory: ShopMemory;
  busy?: boolean;
  onSave: (edits: CardEdits) => void;
  onCancel: () => void;
}) {
  const { strings: s } = useApp();
  const a = env.action;
  const party = 'party' in a ? a.party : undefined;
  const lines = 'items' in a ? a.items : [];
  const single = 'item' in a ? a.item : undefined;                       // price_set / stock_signal
  const wholeAmount =
    a.intent === 'payment_in' || a.intent === 'payment_out' ? a.amount
      : a.intent === 'price_set' ? a.price
        : (a.intent === 'sale' || a.intent === 'purchase') && !lines.length ? a.total
          : undefined;

  const [partyId, setPartyId] = useState(party?.id ?? '');
  const [rows, setRows] = useState<Row[]>(lines.map(l => ({
    itemId: l.item.id ?? '', qty: String(l.qty), unit: l.unit, amount: l.amount !== undefined ? String(l.amount) : '',
  })));
  const [itemId, setItemId] = useState(single?.id ?? '');
  const [amount, setAmount] = useState(wholeAmount !== undefined ? String(wholeAmount) : '');

  const parties = memory.parties
    .filter(p => (SUPPLIER_SIDE.has(a.intent) ? p.type === 'supplier' : p.type === 'customer'))
    .sort((x, y) => x.name.localeCompare(y.name));
  const items = [...memory.items].sort((x, y) => x.name.localeCompare(y.name));
  const setRow = (i: number, patch: Partial<Row>) => setRows(rs => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const save = () => {
    const edits: CardEdits = {};
    if (party && partyId && partyId !== (party.id ?? '')) edits.partyId = partyId;
    const changed = rows.flatMap((r, index) => {
      const o = lines[index];
      const e: NonNullable<CardEdits['lines']>[number] = { index };
      if (r.itemId && r.itemId !== (o.item.id ?? '')) e.itemId = r.itemId;
      const q = Number(r.qty);
      if (q > 0 && q !== o.qty) e.qty = q;
      if (r.unit && r.unit !== o.unit) e.unit = r.unit;
      if (r.amount !== '' && Number(r.amount) >= 0 && Number(r.amount) !== o.amount) e.amount = Number(r.amount);
      return Object.keys(e).length > 1 ? [e] : [];
    });
    if (single && itemId && itemId !== (single.id ?? '')) changed.push({ index: 0, itemId });
    if (changed.length) edits.lines = changed;
    if (wholeAmount !== undefined && amount !== '' && Number(amount) !== wholeAmount) edits.amount = Number(amount);
    if (Object.keys(edits).length) onSave(edits);
    else onCancel();
  };

  return (
    <form
      className="mt-3 space-y-3 border-t pt-3 text-sm"
      style={{ borderColor: 'var(--line-subtle)' }}
      onSubmit={e => { e.preventDefault(); save(); }}
    >
      {party && (
        <label className="block">
          <span className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>{s.fieldParty}</span>
          <select className={fieldClass} style={fieldStyle} value={partyId} onChange={e => setPartyId(e.target.value)}>
            {!party.id && <option value="">{s.newPartyOption(party.name)}</option>}
            {parties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}

      {rows.map((r, i) => (
        <fieldset key={i} className="grid grid-cols-2 gap-2">
          <label className="col-span-2 block">
            <span className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>{s.fieldItem}</span>
            <select className={fieldClass} style={fieldStyle} value={r.itemId} onChange={e => setRow(i, { itemId: e.target.value })}>
              {!lines[i].item.id && <option value="">{lines[i].item.name}</option>}
              {items.map(it => <option key={it.id} value={it.id}>{it.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>{s.fieldQty}</span>
            <input className={fieldClass} style={fieldStyle} type="number" inputMode="decimal" min="0" step="any" value={r.qty} onChange={e => setRow(i, { qty: e.target.value })} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>{s.fieldUnit}</span>
            <select className={fieldClass} style={fieldStyle} value={r.unit} onChange={e => setRow(i, { unit: e.target.value })}>
              {[...new Set([r.unit, ...UNITS])].map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </label>
          <label className="col-span-2 block">
            <span className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>{s.fieldAmount}</span>
            <input className={fieldClass} style={fieldStyle} type="number" inputMode="decimal" min="0" step="any" value={r.amount} onChange={e => setRow(i, { amount: e.target.value })} />
          </label>
        </fieldset>
      ))}

      {single && (
        <label className="block">
          <span className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>{s.fieldItem}</span>
          <select className={fieldClass} style={fieldStyle} value={itemId} onChange={e => setItemId(e.target.value)}>
            {!single.id && <option value="">{single.name}</option>}
            {items.map(it => <option key={it.id} value={it.id}>{it.name}</option>)}
          </select>
        </label>
      )}

      {wholeAmount !== undefined && (
        <label className="block">
          <span className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>{s.fieldAmount}</span>
          <input className={fieldClass} style={fieldStyle} type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={e => setAmount(e.target.value)} />
        </label>
      )}

      <div className="flex gap-2">
        <Button type="button" variant="outline" fullWidth onClick={onCancel} disabled={busy}>{s.cancel}</Button>
        <Button type="submit" variant="primary" fullWidth disabled={busy}>{s.fixSave}</Button>
      </div>
    </form>
  );
}
