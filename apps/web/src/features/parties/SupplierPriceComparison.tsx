// OWNER: Tirth (apps/web). Basic supplier price comparison table (cheapest supplier first per item).
import { useCallback, useEffect, useState } from 'react';
import { api, SHOP_ID } from '../../config';
import { formatInr } from '../../i18n/strings';
import { useEngineState } from '../engine/store';

interface PriceCompareItem {
  itemId: string;
  itemName: string;
  unit: string;
  suppliers: { supplierId?: string; supplierName: string; unitPrice: number; unit: string; at: string }[];
}

export function SupplierPriceComparison() {
  const { dataVersion } = useEngineState();
  const [items, setItems] = useState<PriceCompareItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.priceComparison({ shopId: SHOP_ID });
      setItems(res.items);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading || items.length === 0) return null;

  return (
    <section
      className="mx-auto mt-4 max-w-2xl rounded-xl border p-4 space-y-2"
      style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)', color: 'var(--ink)' }}
    >
      <h2 className="text-sm font-semibold">Supplier price comparison</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr style={{ borderBottom: '1px solid var(--line)' }}>
              <th className="py-1.5 pr-2">Item</th>
              <th className="py-1.5 pr-2">Cheapest</th>
              <th className="py-1.5">Others</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const best = it.suppliers[0];
              const rest = it.suppliers.slice(1);
              return (
                <tr key={it.itemId} style={{ borderBottom: '1px solid var(--line-subtle)' }}>
                  <td className="py-1.5 pr-2 font-medium">{it.itemName}</td>
                  <td className="py-1.5 pr-2" style={{ color: 'var(--received)' }}>
                    {best.supplierName}: {formatInr(best.unitPrice)}/{best.unit}
                  </td>
                  <td className="py-1.5" style={{ color: 'var(--ink-muted)' }}>
                    {rest.length
                      ? rest.map((s) => `${s.supplierName} ${formatInr(s.unitPrice)}/${s.unit}`).join(', ')
                      : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
