// OWNER: Jaivin (apps/api). WhatsApp click-to-chat (wa.me) and UPI deep link generators.
// No WhatsApp Business API required.
import { toBaseQty, type LineItem, type ShopMemory } from '@vyapaar/core';

export type CustomerLanguage = 'hinglish' | 'hi' | 'gu' | 'en';

const inr = (n: number) => '₹' + Math.round(n * 100) / 100 === '₹' + Math.round(n)
  ? '₹' + Math.round(n).toLocaleString('en-IN')
  : '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Normalizes an Indian or international phone number to wa.me format (digits only, no '+'). */
export function normalizePhone(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D+/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function buildUpiLink(params: {
  upiId?: string;
  shopName: string;
  amount: number;
  note?: string;
}): string {
  const vpa = (params.upiId ?? '').trim();
  if (!vpa || !Number.isFinite(params.amount) || params.amount <= 0) return '';
  const q = new URLSearchParams({
    pa: vpa,
    pn: params.shopName,
    am: params.amount.toFixed(2),
    cu: 'INR',
    tn: params.note ?? `${params.shopName} khata payment`,
  });
  return `upi://pay?${q.toString().replaceAll('+', '%20')}`;
}

export interface UdhaarReminderResult {
  url: string;
  upiUrl: string;
  message: string;
  language: CustomerLanguage;
  phone: string | null;
}

export function buildUdhaarReminder(params: {
  memory: ShopMemory;
  customerName: string;
  phone?: string;
  balance: number;
  language?: CustomerLanguage;
  note?: string;
  khataUrl?: string;
}): UdhaarReminderResult {
  const lang: CustomerLanguage = params.language ?? 'hinglish';
  const first = params.customerName.trim().split(/\s+/)[0] || params.customerName;
  const amountText = inr(params.balance);
  const note = params.note ?? `Khata payment - ${first}`;
  const upiUrl = buildUpiLink({
    upiId: params.memory.upiId,
    shopName: params.memory.shopName,
    amount: params.balance,
    note,
  });

  const payHint = (labelUpi: string, labelLink: string) => {
    const parts: string[] = [];
    if (upiUrl) parts.push(`${labelUpi}: ${upiUrl}`);
    else if (params.memory.upiId) parts.push(`UPI ID: ${params.memory.upiId}`);
    if (params.khataUrl) parts.push(`${labelLink}: ${params.khataUrl}`);
    return parts.join('\n');
  };

  let message: string;
  switch (lang) {
    case 'hi':
      message = `नमस्ते ${first} जी, ${params.memory.shopName} में आपका ${amountText} बाकी है। सुविधा अनुसार भुगतान कर दें।` +
        (payHint('UPI से भुगतान', 'खाता देखें') ? `\n${payHint('UPI से भुगतान', 'खाता देखें')}` : '') +
        '\nधन्यवाद 🙏';
      break;
    case 'gu':
      message = `નમસ્તે ${first} ભાઈ/બેન, ${params.memory.shopName} માં તમારું ${amountText} બાકી છે. અનુકૂળ સમયે ચૂકવી આપશો.` +
        (payHint('UPI થી ચુકવણી', 'ખાતું જુઓ') ? `\n${payHint('UPI થી ચુકવણી', 'ખાતું જુઓ')}` : '') +
        '\nઆભાર 🙏';
      break;
    case 'en':
      message = `Hello ${first}, a polite reminder that ${amountText} is pending at ${params.memory.shopName}.` +
        (payHint('Pay via UPI', 'View ledger') ? `\n${payHint('Pay via UPI', 'View ledger')}` : '') +
        '\nThank you 🙏';
      break;
    default:
      message = `Namaste ${first} ji, ${params.memory.shopName} me aapka ${amountText} baaki hai. Suvidha anusaar payment kar dijiyega.` +
        (payHint('UPI se pay karein', 'Hisaab dekhein') ? `\n${payHint('UPI se pay karein', 'Hisaab dekhein')}` : '') +
        '\nDhanyavaad 🙏';
      break;
  }

  const normalizedPhone = normalizePhone(params.phone);
  const url = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  return { url, upiUrl, message, language: lang, phone: normalizedPhone };
}

export interface OrderDraftLine {
  name: string;
  itemId?: string;
  qty: number;
  unit: string;
  /** Unit the last rate is quoted in (the item's base unit). */
  rateUnit?: string;
  lastPrice?: number;
  estimatedAmount?: number;
}

export interface SupplierOrderDraftResult {
  url: string;
  message: string;
  phone: string | null;
  items: OrderDraftLine[];
  addOnSuggestions: { name: string; itemId?: string; lastPrice?: number; unit?: string }[];
  totalEstimate: number;
}

export function buildSupplierOrderDraft(params: {
  memory: ShopMemory;
  supplierName: string;
  phone?: string;
  lines: LineItem[];
  lastPrices: Record<string, number>;
  reorderList: { name: string; itemId?: string }[];
  language?: CustomerLanguage;
}): SupplierOrderDraftResult {
  const first = params.supplierName.trim().split(/\s+/)[0] || params.supplierName;
  const lang: CustomerLanguage = params.language ?? 'hinglish';

  const lookupPrice = (itemId: string | undefined, name: string): number | undefined => {
    if (itemId && params.lastPrices[itemId] !== undefined) return params.lastPrices[itemId];
    const key = name.trim().toLowerCase();
    if (params.lastPrices[key] !== undefined) return params.lastPrices[key];
    const item = params.memory.items.find(i => (itemId && i.id === itemId) || i.name.toLowerCase() === key);
    return item?.buyPrice ?? item?.sellPrice;
  };

  const items: OrderDraftLine[] = params.lines.map(l => {
    const lastPrice = l.unitPrice ?? lookupPrice(l.item.id, l.item.name);
    // Prices are per the item's base unit (kg, l, pkt); convert packs first (2 bori = 100 kg, 1 peti = 24 pkt).
    const ref = params.memory.items.find(i => (l.item.id && i.id === l.item.id) || i.name.toLowerCase() === l.item.name.toLowerCase());
    const rateUnit = ref?.unit ?? l.unit;
    const baseQty = toBaseQty(l.qty, l.unit, rateUnit) ?? l.qty;
    const estimatedAmount = lastPrice !== undefined ? Math.round(lastPrice * baseQty * 100) / 100 : undefined;
    return {
      name: l.item.name,
      itemId: l.item.id,
      qty: l.qty,
      unit: l.unit,
      rateUnit,
      lastPrice,
      estimatedAmount,
    };
  });

  const orderedNames = new Set(items.map(i => i.name.trim().toLowerCase()));
  const orderedIds = new Set(items.map(i => i.itemId).filter(Boolean));
  const addOnSuggestions = params.reorderList
    .filter(r => !orderedNames.has(r.name.trim().toLowerCase()) && (!r.itemId || !orderedIds.has(r.itemId)))
    .map(r => {
      const ref = params.memory.items.find(i => (r.itemId && i.id === r.itemId) || i.name.toLowerCase() === r.name.toLowerCase());
      return {
        name: ref?.name ?? r.name,
        itemId: ref?.id ?? r.itemId,
        lastPrice: lookupPrice(r.itemId, r.name),
        unit: ref?.unit,
      };
    });

  const totalEstimate = Math.round(items.reduce((s, i) => s + (i.estimatedAmount ?? 0), 0) * 100) / 100;

  const formatLine = (l: OrderDraftLine) =>
    l.lastPrice !== undefined
      ? `• ${l.name} - ${l.qty} ${l.unit} (last rate: ${inr(l.lastPrice)}/${l.rateUnit ?? l.unit})`
      : `• ${l.name} - ${l.qty} ${l.unit}`;

  const addOnBlock = addOnSuggestions.length
    ? `\n\n${lang === 'en' ? 'Also running low (please confirm availability)' : 'Saath me ye bhi kam hai (rate/stock confirm kar dena)'}:\n` +
      addOnSuggestions
        .map(a => `• ${a.name}${a.lastPrice !== undefined && a.unit ? ` (last: ${inr(a.lastPrice)}/${a.unit})` : ''}`)
        .join('\n')
    : '';

  const intro =
    lang === 'hi'
      ? `नमस्ते ${first} जी, ${params.memory.shopName} से नया ऑर्डर:`
      : lang === 'gu'
        ? `નમસ્તે ${first} જી, ${params.memory.shopName} તરફથી નવો ઓર્ડર:`
        : lang === 'en'
          ? `Hello ${first}, order from ${params.memory.shopName}:`
          : `Namaste ${first} ji, ${params.memory.shopName} se order:`;

  const outro =
    lang === 'hi'
      ? '\nकल तक भेज दीजिए और ताज़ा रेट बता दीजिए। धन्यवाद 🙏'
      : lang === 'gu'
        ? '\nકાલ સુધી મોકલી આપશો અને નવો ભાવ જણાવશો. આભાર 🙏'
        : lang === 'en'
          ? '\nPlease dispatch by tomorrow and confirm latest rates. Thank you 🙏'
          : '\nKal tak bhej dijiye aur rate confirm kar dijiye. Dhanyavaad 🙏';

  const estLine = totalEstimate > 0 ? `\nApprox estimate (last rates): ${inr(totalEstimate)}` : '';
  const message = `${intro}\n${items.map(formatLine).join('\n')}${estLine}${addOnBlock}${outro}`;

  const normalizedPhone = normalizePhone(params.phone);
  const url = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  return { url, message, phone: normalizedPhone, items, addOnSuggestions, totalEstimate };
}
