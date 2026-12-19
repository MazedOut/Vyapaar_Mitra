// OWNER: Yash (packages/core). Others: read-only.
// Text the app shows or sends. Hinglish by default.
import type { Envelope } from './schema';
import type { ShopMemory } from './memory';

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');
const methodName = { upi: 'UPI', cash: 'cash', card: 'card', udhaar: 'udhaar' } as const;

/** One-line confirmation card text, e.g. "Ramesh Patel: Sugar 2 kg ₹90 · UPI ₹50 + cash ₹40" */
export function cardText(env: Envelope): string {
  const a = env.action;
  const splits = 'splits' in a ? a.splits.map(s => `${methodName[s.method]} ${inr(s.amount)}`).join(' + ') : '';
  const items = 'items' in a ? a.items.map(l => `${l.item.name} ${l.qty} ${l.unit}${l.amount ? ' ' + inr(l.amount) : ''}`).join(', ') : '';
  switch (a.intent) {
    case 'sale': return `${a.party?.name ?? 'Walk-in'}: ${items || 'saman'} · total ${inr(a.total)} · ${splits}`;
    case 'payment_in': return `${a.party.name} ne ${inr(a.amount)} diye · ${splits}`;
    case 'payment_out': return `${a.party.name} ko ${inr(a.amount)} diye · ${splits}`;
    case 'purchase': return `${a.party.name} se maal aaya: ${items || 'saman'} · ${a.total ? inr(a.total) + ' dena hai' : 'rate batao'}`;
    case 'price_set': return `${a.item.name} ka rate ab ${inr(a.price)}/${a.unit}`;
    case 'stock_signal': return `${a.item.name} reorder list me add kiya`;
    case 'order_draft': return `${a.party.name} ko order: ${items}`;
    case 'query_balance': return `${a.party.name} ka hisaab dekh raha hu…`;
    case 'query_summary': return `Aaj ka hisaab…`;
    case 'reminder': return `${a.party.name} ko reminder bhejna hai`;
    case 'undo': return `Last entry undo karu?`;
    case 'chat': return a.text;
    case 'limit_set': return a.limit > 0 ? `${a.party.name} ki udhaar limit ${inr(a.limit)}` : `${a.party.name} ki udhaar limit hata di`;
    case 'query_data': return 'Hisaab dekh raha hu…';
    case 'order_edit': return 'Order badal raha hu: ' + a.changes.map(c => c.op === 'remove' ? `${c.item.name} hatao` : `${c.item.name} ${c.qty ?? ''} ${c.unit ?? ''}${c.op === 'add' ? ' aur' : ''}`.replace(/\s+/g, ' ').trim()).join(', ');
    case 'advice': return a.text;
  }
}

/** "pakka?" question for the confirm dialog (SRS 5.4). One question, most important reason first. */
export function confirmQuestion(env: Envelope): string | undefined {
  if (!env.needsConfirm) return;
  const r = env.confirmReasons;
  const a = env.action;
  const money = 'total' in a ? a.total : 'amount' in a ? a.amount : 0;
  const who = 'party' in a && a.party ? a.party.name : undefined;
  if (r.includes('undo')) return 'Last entry hata du, pakka?';
  if (r.includes('employee_limit')) return 'Owner ki permission chahiye.';
  if (r.includes('big_amount')) {
    const what = a.intent === 'payment_out' ? `${who} ko` : a.intent === 'payment_in' ? `${who} se mile` : a.intent === 'purchase' ? `ka maal ${who} se` : who ? `${who} ke khate me` : 'ki entry';
    return `${inr(money)} ${what}, pakka?`;
  }
  if (r.includes('over_credit_limit')) return `${who ?? 'Customer'} ki udhaar limit cross ho jayegi. Aur dena hai?`;
  if (r.includes('new_party')) return `Naya naam hai: ${who}. Save karu?`;
  if (r.includes('new_item')) {
    const item = 'item' in a ? a.item.name : 'items' in a ? a.items.find(l => l.item.isNew)?.item.name : undefined;
    return `Naya saman hai: ${item}. Save karu?`;
  }
  if (r.includes('split_mismatch') && 'splits' in a) {
    const diff = a.splits.reduce((s, x) => s + x.amount, 0) - money;
    return diff < 0 ? `${inr(-diff)} baaki udhaar likhu?` : `Payment total se ${inr(diff)} zyada hai. Check karo?`;
  }
  return 'Pakka?';
}

/** Time for the card, from Envelope.at (falls back to now), e.g. "3:45 pm"; an earlier day (v1.3 spoken date) shows "kal" or "15 Dec". */
export function cardTime(env: Envelope, now: Date | string = new Date()): string {
  const at = new Date(env.at ?? Date.now());
  const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const today = new Date(now);
  if (day(at) === day(today)) return at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  if (day(at) === day(new Date(today.getTime() - 86_400_000))) return 'kal';
  if (day(at) === day(new Date(today.getTime() - 2 * 86_400_000))) return 'parson';
  return at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
}

/** UPI deep link. Opens GPay/PhonePe/Paytm with the amount filled. */
export function upiLink(mem: ShopMemory, amount: number, note = 'Khata payment'): string {
  const p = new URLSearchParams({ pa: mem.upiId ?? '', pn: mem.shopName, am: amount.toFixed(2), cu: 'INR', tn: note });
  return `upi://pay?${p.toString()}`;
}

/** WhatsApp click-to-chat link with a polite reminder. Phone in international format without '+'. */
export function whatsappReminder(mem: ShopMemory, name: string, phone: string, balance: number, khataUrl?: string): string {
  const first = name.split(' ')[0];
  const text = `Namaste ${first} ji, ${mem.shopName} me aapka ${inr(balance)} baaki hai.` +
    (khataUrl ? ` Hisaab aur UPI se pay karne ke liye 👉 ${khataUrl}` : ` UPI ID: ${mem.upiId}`) + ` Dhanyavaad 🙏`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp supplier order draft. */
export function whatsappOrder(mem: ShopMemory, supplierName: string, phone: string, lines: { name: string; qty: number; unit: string }[]): string {
  const text = `Namaste ${supplierName.split(' ')[0]} ji, ${mem.shopName} se order:\n` +
    lines.map(l => `• ${l.name} ${l.qty} ${l.unit}`).join('\n') + `\nKal tak bhej dijiye. Dhanyavaad.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
