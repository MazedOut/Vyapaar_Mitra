// OWNER: Tirth (apps/web). Basic "Bill scan" button, camera/gallery capture, editable review table, and >5% price alert.
import { useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Plus, Trash2, X } from 'lucide-react';
import { ApiHttpError } from '@vyapaar/api-client';
import { cardText, matchItem, matchSupplier, toBaseQty, type ShopMemory } from '@vyapaar/core';
import { api, SHOP_ID, USER_ID } from '../../config';
import { useApp } from '../../app/Providers';
import { loadShopMemory, showSavedCard } from '../engine/useEngine';
import { compressBillImage, type CompressedImage } from './compressImage';

const UNITS = ['kg', 'g', 'l', 'ml', 'pc', 'pkt', 'peti', 'bori', 'dozen'];
const PRICE_ALERT_PCT = 5;

interface EditableBillRow {
  rowId: string;
  name: string;
  matchedId?: string;
  matchedName?: string;
  isNew: boolean;
  /** matched by a word the shop taught us (learned-alias layer) */
  learned?: boolean;
  qty: string;
  unit: string;
  rate: string;
  amount: string;
  previousBuyPrice?: number;
  baseUnit?: string;
  priceChangePct?: number;
  priceAlert: boolean;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function computeRowPriceMeta(
  row: Pick<EditableBillRow, 'rate' | 'unit' | 'previousBuyPrice' | 'baseUnit'>,
): { priceChangePct?: number; priceAlert: boolean } {
  const rate = Number(row.rate);
  const prev = row.previousBuyPrice;
  if (!Number.isFinite(rate) || rate <= 0 || prev === undefined || prev <= 0) {
    return { priceChangePct: undefined, priceAlert: false };
  }
  const perUnit =
    row.baseUnit && row.unit.toLowerCase() !== row.baseUnit.toLowerCase()
      ? toBaseQty(1, row.unit.toLowerCase(), row.baseUnit.toLowerCase())
      : 1;
  const baseRate = perUnit && perUnit > 0 ? rate / perUnit : rate;
  const pct = Math.round(((baseRate - prev) / prev) * 1000) / 10;
  return { priceChangePct: pct, priceAlert: pct > PRICE_ALERT_PCT };
}

function formatKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function makeRowId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `row-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function BillScanButton({
  memory,
  disabled = false,
  triggerClassName,
  triggerLabel,
}: {
  memory: ShopMemory;
  disabled?: boolean;
  triggerClassName?: string;
  triggerLabel?: string;
}) {
  const { strings: s } = useApp();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<CompressedImage | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanned, setScanned] = useState(false);
  const [confidence, setConfidence] = useState(1);

  const [supplierName, setSupplierName] = useState('');
  // the supplier exactly as the bill says it: a fix on the saved card is learned under these words
  const [supplierRaw, setSupplierRaw] = useState<string | undefined>(undefined);
  const [supplierId, setSupplierId] = useState<string | undefined>(undefined);
  const [supplierIsNew, setSupplierIsNew] = useState(false);
  const [billDate, setBillDate] = useState('');
  const [rows, setRows] = useState<EditableBillRow[]>([]);
  const [totalText, setTotalText] = useState('0');

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const resetAll = () => {
    setPreview(null);
    setScanning(false);
    setSaving(false);
    setError(null);
    setScanned(false);
    setSupplierName('');
    setSupplierId(undefined);
    setSupplierIsNew(false);
    setBillDate('');
    setRows([]);
    setTotalText('0');
    setConfidence(1);
    if (cameraRef.current) cameraRef.current.value = '';
    if (galleryRef.current) galleryRef.current.value = '';
  };

  const closeModal = () => {
    setOpen(false);
    resetAll();
  };

  const recomputeTotal = (nextRows: EditableBillRow[]) => {
    const sum = nextRows.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
    setTotalText(String(round2(sum)));
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setScanned(false);

    if (!navigator.onLine) {
      setError('Internet nahi hai — bill scan ke liye online hona zaroori hai.');
      return;
    }

    setScanning(true);
    try {
      const compressed = await compressBillImage(file);
      setPreview(compressed);

      const res = await api.scanBill({
        shopId: SHOP_ID,
        image: compressed.dataUrl,
        mimeType: compressed.mimeType,
      });

      setSupplierName(res.supplier.isNew ? res.supplier_name : res.supplier.name);
      setSupplierRaw(res.supplier_name);
      setSupplierId(res.supplier.id);
      setSupplierIsNew(Boolean(res.supplier.isNew || !res.supplier.id));
      setBillDate(res.bill_date || new Date().toISOString().slice(0, 10));
      setConfidence(res.confidence);

      const mapped: EditableBillRow[] = res.items.map((it) => ({
        rowId: makeRowId(),
        name: it.name,
        matchedId: it.matchedItem.id,
        matchedName: it.isNew ? undefined : it.matchedItem.name,
        isNew: it.isNew,
        learned: Boolean(it.learned),
        qty: String(it.qty),
        unit: it.unit,
        rate: String(it.rate),
        amount: String(it.amount),
        previousBuyPrice: it.previousBuyPrice,
        baseUnit: it.baseUnit,
        priceChangePct: it.priceChangePct,
        priceAlert: it.priceAlert,
      }));
      setRows(mapped);
      setTotalText(String(res.total));
      setScanned(true);
    } catch (err) {
      if (err instanceof ApiHttpError) {
        setError(err.message);
      } else if (err instanceof TypeError || (err as Error)?.name === 'TimeoutError') {
        setError('Internet nahi hai ya server band hai. Dobara try karo.');
      } else {
        setError(err instanceof Error ? err.message : 'Bill read nahi hua. Dobara try karo.');
      }
    } finally {
      setScanning(false);
    }
  };

  const handleSupplierChange = (value: string) => {
    setSupplierName(value);
    const m = matchSupplier(value, memory);
    setSupplierId(m.id);
    setSupplierIsNew(Boolean(m.isNew || !m.id));
  };

  const updateRow = (rowId: string, patch: Partial<Pick<EditableBillRow, 'name' | 'qty' | 'unit' | 'rate' | 'amount'>>) => {
    setRows((prev) => {
      const next = prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const merged: EditableBillRow = { ...r, ...patch };

        if (patch.name !== undefined) {
          const m = matchItem(patch.name, memory);
          merged.matchedId = m.id;
          merged.matchedName = m.isNew ? undefined : m.name;
          merged.isNew = Boolean(m.isNew || !m.id);
          merged.learned = Boolean(m.learned);
          merged.previousBuyPrice = m.buyPrice;
          merged.baseUnit = m.unit ?? merged.unit;
        }

        if ((patch.qty !== undefined || patch.rate !== undefined) && patch.amount === undefined) {
          const q = Number(merged.qty);
          const rate = Number(merged.rate);
          if (Number.isFinite(q) && Number.isFinite(rate)) {
            merged.amount = String(round2(q * rate));
          }
        }

        const priceMeta = computeRowPriceMeta(merged);
        merged.priceChangePct = priceMeta.priceChangePct;
        merged.priceAlert = priceMeta.priceAlert;
        return merged;
      });
      recomputeTotal(next);
      return next;
    });
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowId: makeRowId(),
        name: '',
        isNew: true,
        qty: '1',
        unit: 'kg',
        rate: '0',
        amount: '0',
        priceAlert: false,
      },
    ]);
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => {
      const next = prev.filter((r) => r.rowId !== rowId);
      recomputeTotal(next);
      return next;
    });
  };

  const alertRows = rows.filter((r) => r.priceAlert && r.name.trim());

  const handleConfirm = async () => {
    setError(null);
    const cleanedSupplier = supplierName.trim();
    if (!cleanedSupplier) {
      setError('Supplier ka naam likho.');
      return;
    }
    const validRows = rows.filter((r) => r.name.trim() && Number(r.qty) > 0);
    if (!validRows.length) {
      setError('Kam se kam ek item aur qty add karo.');
      return;
    }

    if (!navigator.onLine) {
      setError('Internet nahi hai — bill save karne ke liye online hona zaroori hai.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.confirmBill({
        shopId: SHOP_ID,
        userId: USER_ID,
        supplier_name: cleanedSupplier,
        supplier_raw: supplierRaw,
        supplier_id: supplierId,
        bill_date: billDate,
        items: validRows.map((r) => ({
          name: r.name.trim(),
          matchedId: r.matchedId,
          isNew: r.isNew,
          qty: Number(r.qty),
          unit: r.unit.trim() || 'pc',
          rate: Math.max(0, Number(r.rate) || 0),
          amount: Math.max(0, Number(r.amount) || 0),
        })),
        total: Math.max(0, Number(totalText) || 0),
        confidence,
      });

      const alertSuffix = res.priceAlerts.length
        ? ` · Price badha: ${res.priceAlerts.map((a) => `${a.itemName} (+${a.changePct}%)`).join(', ')}`
        : '';
      const orderSuffix = res.orderMatch
        ? res.orderMatch.complete
          ? ' · Order poora mila'
          : ` · Order check: ${res.orderMatch.missing.length} missing, ${res.orderMatch.qtyDiff.length} qty diff`
        : '';
      // same card as a spoken entry: Undo, "Badlo", "Sikh liya ✓" and hints work on it
      showSavedCard(res.envelope, res.saved.id, `${cardText(res.envelope)}${alertSuffix}${orderSuffix}`, res.latencyMs);
      void loadShopMemory();
      closeModal();
    } catch (err) {
      if (err instanceof ApiHttpError) {
        setError(err.message);
      } else if (err instanceof TypeError || (err as Error)?.name === 'TimeoutError') {
        setError('Internet nahi hai ya server band hai. Dobara try karo.');
      } else {
        setError(err instanceof Error ? err.message : 'Bill save nahi ho paya.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={
          triggerClassName ??
          'ds-tap ds-surface-solid inline-flex items-center gap-1.5 rounded-full px-4 text-sm font-medium disabled:opacity-50'
        }
      >
        <Camera className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{triggerLabel ?? 'Bill scan'}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bill scan"
          className="fixed inset-0 z-50 flex items-end justify-center p-2 sm:items-center sm:p-4"
          style={{ background: 'rgba(0,0,0,0.45)' }}
        >
          <div
            className="ds-scroll max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-4"
            style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Bill scan</h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="ds-tap grid h-9 w-9 place-items-center rounded-full border"
                style={{ borderColor: 'var(--line)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-3 flex flex-wrap gap-2">
              <input
                ref={cameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => void handleFile(e.target.files?.[0])}
              />
              <input
                ref={galleryRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleFile(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={scanning || saving}
                onClick={() => cameraRef.current?.click()}
                className="ds-tap inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50"
                style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)', borderColor: 'transparent' }}
              >
                <Camera className="h-4 w-4" />
                Camera se photo
              </button>
              <button
                type="button"
                disabled={scanning || saving}
                onClick={() => galleryRef.current?.click()}
                className="ds-tap inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50"
                style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <ImageIcon className="h-4 w-4" />
                Gallery se chuno
              </button>
            </div>

            {preview && (
              <div className="mb-3 flex items-center gap-3 rounded-lg border p-2" style={{ borderColor: 'var(--line)' }}>
                <img
                  src={preview.dataUrl}
                  alt="Bill preview"
                  className="h-16 w-16 rounded object-cover"
                />
                <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  <div>Compressed: {preview.width}×{preview.height} JPEG · {formatKb(preview.compressedBytes)}</div>
                  <div>Original: {formatKb(preview.originalBytes)}</div>
                </div>
              </div>
            )}

            {scanning && (
              <p className="mb-3 text-sm" style={{ color: 'var(--ink-muted)' }}>
                Bill padh raha hu…
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="mb-3 rounded-lg border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--due)', background: 'var(--due-soft)', color: 'var(--due)' }}
              >
                {error}
              </p>
            )}

            {scanned && (
              <div className="space-y-3">
                {alertRows.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-lg border px-3 py-2 text-sm font-medium"
                    style={{ borderColor: 'var(--due)', background: 'var(--due-soft)', color: 'var(--due)' }}
                  >
                    Price badha alert (&gt;5%):{' '}
                    {alertRows.map((r) => `${r.matchedName || r.name} (+${r.priceChangePct}%)`).join(', ')}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="block text-xs">
                    <span className="mb-1 flex items-center gap-2 font-medium">
                      Supplier
                      <span
                        className="rounded px-1.5 py-0.5 text-[11px]"
                        style={{
                          border: '1px solid var(--line)',
                          color: supplierIsNew ? 'var(--due)' : 'var(--ink-muted)',
                          background: supplierIsNew ? 'var(--due-soft)' : 'transparent',
                        }}
                      >
                        {supplierIsNew ? 'New' : 'Matched'}
                      </span>
                    </span>
                    <input
                      type="text"
                      value={supplierName}
                      onChange={(e) => handleSupplierChange(e.target.value)}
                      className="w-full rounded border px-2 py-1.5 text-sm"
                      style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-medium">Bill date</span>
                    <input
                      type="date"
                      value={billDate}
                      onChange={(e) => setBillDate(e.target.value)}
                      className="w-full rounded border px-2 py-1.5 text-sm"
                      style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
                    />
                  </label>
                </div>

                <div className="overflow-x-auto rounded-lg border" style={{ borderColor: 'var(--line)' }}>
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--line)' }}>
                        <th className="p-2">Item</th>
                        <th className="w-16 p-2">Qty</th>
                        <th className="w-20 p-2">Unit</th>
                        <th className="w-20 p-2">Rate ₹</th>
                        <th className="w-24 p-2">Amount ₹</th>
                        <th className="p-2">Status</th>
                        <th className="w-8 p-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.rowId} style={{ borderBottom: '1px solid var(--line)' }}>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) => updateRow(row.rowId, { name: e.target.value })}
                              className="w-full rounded border px-1.5 py-1 text-xs"
                              style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
                            />
                            {!row.isNew && row.matchedName && (row.learned || row.matchedName.toLowerCase() !== row.name.trim().toLowerCase()) && (
                              <div className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                                → {row.matchedName}
                                {row.learned && ` · ${s.learnedBadge}`}
                              </div>
                            )}
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.qty}
                              onChange={(e) => updateRow(row.rowId, { qty: e.target.value })}
                              className="w-full rounded border px-1.5 py-1 text-xs"
                              style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
                            />
                          </td>
                          <td className="p-1.5">
                            <select
                              value={row.unit}
                              onChange={(e) => updateRow(row.rowId, { unit: e.target.value })}
                              className="w-full rounded border px-1 py-1 text-xs"
                              style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}
                            >
                              {UNITS.map((u) => (
                                <option key={u} value={u}>{u}</option>
                              ))}
                              {!UNITS.includes(row.unit) && <option value={row.unit}>{row.unit}</option>}
                            </select>
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.rate}
                              onChange={(e) => updateRow(row.rowId, { rate: e.target.value })}
                              className="w-full rounded border px-1.5 py-1 text-xs"
                              style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.amount}
                              onChange={(e) => updateRow(row.rowId, { amount: e.target.value })}
                              className="w-full rounded border px-1.5 py-1 text-xs"
                              style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
                            />
                          </td>
                          <td className="p-1.5">
                            <div className="flex flex-wrap gap-1">
                              {row.isNew && (
                                <span
                                  className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                                  style={{ border: '1px solid var(--line)', color: 'var(--ink-muted)' }}
                                >
                                  New
                                </span>
                              )}
                              {row.priceAlert && (
                                <span
                                  className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                                  style={{ background: 'var(--due-soft)', color: 'var(--due)' }}
                                >
                                  price badha (+{row.priceChangePct}%)
                                </span>
                              )}
                              {!row.isNew && !row.priceAlert && (
                                <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>OK</span>
                              )}
                            </div>
                          </td>
                          <td className="p-1.5">
                            <button
                              type="button"
                              onClick={() => removeRow(row.rowId)}
                              aria-label="Remove item"
                              className="grid h-7 w-7 place-items-center rounded border"
                              style={{ borderColor: 'var(--line)', color: 'var(--ink-muted)' }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={addRow}
                    className="inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs font-medium"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Item add karo
                  </button>
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    Total ₹
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={totalText}
                      onChange={(e) => setTotalText(e.target.value)}
                      className="w-28 rounded border px-2 py-1 text-right text-sm"
                      style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
                    />
                  </label>
                </div>

                <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  Confidence: {Math.round(confidence * 100)}% · Confirm karne par purchase save hoga, supplier payable add hoga aur price_history update hogi.
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirm()}
                    disabled={saving}
                    className="rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
                    style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)' }}
                  >
                    {saving ? 'Save ho raha hai…' : 'Confirm & Save'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
