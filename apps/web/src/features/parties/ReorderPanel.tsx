// OWNER: Tirth (apps/web). Basic Smart Reorder panel: due nudges ("X mangwani hai?"), pending orders, standing orders, 45-day inactive sweep.
import { useCallback, useEffect, useState } from 'react';
import { api, SHOP_ID, USER_ID } from '../../config';
import { useEngineState } from '../engine/store';

type ReorderData = Awaited<ReturnType<ReturnType<typeof import('@vyapaar/api-client').createApiClient>['reorder']>>;

export function ReorderPanel() {
  const { dataVersion } = useEngineState();
  const [info, setInfo] = useState<ReorderData | null>(null);
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState('1');
  const [everyDays, setEveryDays] = useState('1');
  const [supplierId, setSupplierId] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.reorder({ shopId: SHOP_ID });
      setInfo(res);
      setItemId((p) => p || res.items[0]?.id || '');
      setSupplierId((p) => p || res.suppliers[0]?.id || '');
    } catch {
      // Ignore transient error
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const draftFromNudge = async (item: ReorderData['due'][number]) => {
    const sup = item.supplierName ?? info?.suppliers[0]?.name;
    if (!sup) return;
    const text = `${sup.split(' ')[0]} se ${item.lastQty ?? 1} ${item.lastUnit ?? item.unit} ${item.name} mangwao`;
    try {
      const res = await api.sendMessage({ shopId: SHOP_ID, userId: USER_ID, text, source: 'text' });
      setMsg(res.reply);
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Order draft nahi bana.');
    }
  };

  const addStanding = async () => {
    const it = info?.items.find((i) => i.id === itemId);
    if (!it) return;
    try {
      await api.saveStandingOrder({
        shopId: SHOP_ID,
        itemId: it.id,
        qty: Math.max(0.5, Number(qty) || 1),
        unit: it.unit,
        supplierId: supplierId || undefined,
        everyDays: Math.max(1, Math.min(60, Number(everyDays) || 1)),
        active: true,
      });
      setMsg(`Standing order saved: ${it.name} every ${everyDays}d.`);
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Standing order save nahi hua.');
    }
  };

  const sweepInactive = async () => {
    try {
      const res = await api.sweepInactiveItems({ shopId: SHOP_ID });
      setMsg(res.swept.length ? `Inactive marked: ${res.swept.join(', ')}` : 'Koi naya inactive item nahi mila.');
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Sweep fail ho gaya.');
    }
  };

  const markOrder = async (orderId: string, status: 'sent' | 'received' | 'cancelled') => {
    await api.setOrderStatus({ shopId: SHOP_ID, orderId, status }).catch(() => {});
    await load();
  };

  if (!info) return null;

  return (
    <section
      className="mx-auto mt-4 max-w-2xl rounded-xl border p-4 space-y-4"
      style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)', color: 'var(--ink)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Smart reorder (no stock count)</h2>
        <button
          type="button"
          onClick={() => void sweepInactive()}
          className="rounded border px-2.5 py-1 text-xs"
          style={{ borderColor: 'var(--line)', color: 'var(--ink-muted)' }}
        >
          Inactive sweep ({info.inactive.length} · {info.inactiveDays}d)
        </button>
      </div>

      {msg && <p className="text-xs" style={{ color: 'var(--received)' }}>{msg}</p>}

      {/* Due nudges */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold">Due today ({info.due.length})</div>
        {info.due.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>Abhi koi item due nahi hai.</p>
        ) : (
          <div className="space-y-1.5">
            {info.due.map((d) => (
              <div
                key={d.itemId}
                className="flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-2 text-xs"
                style={{ borderColor: 'var(--line-subtle)' }}
              >
                <div>
                  <span className="font-semibold">{d.nudge}</span>{' '}
                  <span style={{ color: 'var(--ink-muted)' }}>
                    ({d.reason}
                    {d.gapDays ? ` · gap ${d.gapDays}d` : ''}
                    {d.daysSince !== undefined ? ` · ${d.daysSince}d ago` : ''})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void draftFromNudge(d)}
                  className="rounded border px-2 py-1 font-medium"
                  style={{ borderColor: 'var(--line)' }}
                >
                  Order draft
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pending orders */}
      {info.pendingOrders.length > 0 && (
        <div className="space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--line-subtle)' }}>
          <div className="text-xs font-semibold">Pending orders ({info.pendingOrders.length})</div>
          {info.pendingOrders.map((o) => (
            <div key={o.id} className="rounded border p-2.5 text-xs space-y-1.5" style={{ borderColor: 'var(--line-subtle)' }}>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-semibold">{o.supplierName ?? 'Supplier'} · {o.status}</span>
                <span style={{ color: 'var(--ink-muted)' }}>
                  {o.lines.map((l) => `${l.name} ${l.qty} ${l.unit}`).join(', ')}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={o.whatsappUrl} target="_blank" rel="noreferrer" className="underline" style={{ color: 'var(--received)' }}>
                  WhatsApp
                </a>
                <button type="button" onClick={() => void markOrder(o.id, 'sent')} className="underline">Mark sent</button>
                <button type="button" onClick={() => void markOrder(o.id, 'received')} className="underline">Mark received</button>
                <button type="button" onClick={() => void markOrder(o.id, 'cancelled')} className="underline" style={{ color: 'var(--due)' }}>Cancel</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Standing orders */}
      <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--line-subtle)' }}>
        <div className="text-xs font-semibold">Standing orders ({info.standing.length})</div>
        {info.standing.map((st) => (
          <div key={st.id} className="flex justify-between text-xs">
            <span>{st.itemName ?? st.itemId} · {st.qty} {st.unit} every {st.everyDays}d</span>
            <span style={{ color: 'var(--ink-muted)' }}>{st.supplierName ?? ''}</span>
          </div>
        ))}
        <div className="flex flex-wrap gap-1.5 pt-1 text-xs">
          <select value={itemId} onChange={(e) => setItemId(e.target.value)} className="rounded border px-2 py-1" style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}>
            {info.items.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
          </select>
          <input type="number" min="0.5" step="any" value={qty} onChange={(e) => setQty(e.target.value)} className="w-16 rounded border px-2 py-1" style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }} />
          <input type="number" min="1" max="60" value={everyDays} onChange={(e) => setEveryDays(e.target.value)} className="w-14 rounded border px-2 py-1" style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }} title="Every N days" />
          <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="rounded border px-2 py-1" style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}>
            {info.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button type="button" onClick={() => void addStanding()} className="rounded px-2.5 py-1 font-semibold" style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)' }}>
            Add
          </button>
        </div>
      </div>
    </section>
  );
}
