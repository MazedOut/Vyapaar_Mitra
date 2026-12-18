// OWNER: Yash (packages/core). Others: read-only.
// Layer 1: our own rule + fuzzy parser. One sentence in, one Envelope out, in a few milliseconds.
import Fuse from 'fuse.js';
import { normalize, fold, UNIT_SET, type Token } from './normalize';
import type { ShopMemory, ShopParty, ShopItem } from './memory';
import type { Action, Envelope, LineItem, PartyRef, ItemRef, PayMethod, Split } from './schema';
import { safetyCheck, type SafetyContext } from './safety';

const f = (words: string[]) => new Set(words.map(fold));

const POSTP = f(['ko', 'ne', 'se', 'ka', 'ki', 'ke', 'nu', 'na', 'ni', 'thi', 'pase', 'kaa']);
const METHOD_WORDS: Record<PayMethod, Set<string>> = {
  upi: f(['upi', 'yupiai', 'online', 'gpay', 'phonepe', 'paytm', 'qr', 'scan']),
  cash: f(['cash', 'kesh', 'kaish', 'nakad', 'nakd', 'rokda', 'rokad', 'rokdа', 'nagad']),
  card: f(['card', 'kard']),
  udhaar: f(['udhaar', 'udhar', 'udhari', 'khata', 'khate', 'khatey', 'likh', 'likho', 'likhdo', 'credit']),
};
const KW = {
  undo: f(['galat', 'cancel', 'hatao', 'hata', 'undo', 'mitao', 'wrong', 'khotu']),
  ask: f(['kitna', 'kitana', 'kitne', 'ketla', 'ketlu', 'kya', 'balance', 'hisaab', 'hisab', 'kaisa']),
  due: f(['baaki', 'baki', 'bakaya', 'dena', 'lena', 'udhaar', 'udhar', 'balance', 'hisaab', 'hisab', 'pending']),
  today: f(['aaj', 'aj', 'today', 'aaje', 'week', 'hafte', 'mahina', 'month']),
  summary: f(['bika', 'biki', 'summary', 'hisaab', 'hisab', 'collection', 'kamai', 'vechan', 'sale', 'aaya', 'aya', 'galla']),
  reminder: f(['yaad', 'yad', 'reminder', 'remind', 'yaaddilao', 'tagada', 'message', 'msg']),
  stock: f(['khatam', 'khatm', 'khalas', 'khali', 'puru', 'sold-out', 'nahi bacha']),
  price: f(['bhav', 'bhaav', 'rate', 'daam', 'dam', 'kimat', 'keemat', 'price']),
  order: f(['mangwao', 'mangvao', 'mangwa', 'mangva', 'mangwana', 'order', 'chahiye', 'chaiye', 'bhejo', 'bhej', 'mokal', 'mokalo']),
  purchase: f(['aaya', 'aayi', 'aai', 'aaye', 'aya', 'ayi', 'maal', 'bill', 'kharida', 'kharidi', 'liya', 'aavyo', 'aavyu']),
  pay: f(['diye', 'diya', 'die', 'de', 'diyo', 'dediye', 'payment', 'pay', 'chukaya', 'chuka', 'bheje', 'aapya', 'apya', 'jama', 'mile', 'mila', 'vapas', 'wapas', 'bhare', 'bharya', 'chukta']),
  payIn: f(['jama', 'mile', 'mila', 'vapas', 'wapas', 'chukta', 'bharya', 'bhare']),
  filler: f(['aur', 'ane', 'baaki', 'baki', 'bhi', 'ka', 'hai', 'he', 'tha', 'thi', 'the', 'kar', 'karo', 'kardo', 'do', 'dena', 'diye', 'ho', 'gaya', 'gayi', 'se', 'ko', 'ne', 'me', 'mein', 'per', 'par', 'wala', 'vala', 'last', 'aaj', 'ji', 'bhai', 'ben', 'please', 'plz', 'rupaye', 'rupay', 'rupees', 'rupiya', 'total', 'sab', 'saman', 'samaan', 'paise', 'paisa']),
};
const ALL_KEYWORDS = new Set<string>([...POSTP, ...Object.values(METHOD_WORDS).flatMap(s => [...s]), ...Object.values(KW).flatMap(s => [...s])]);
const has = (tokens: Token[], set: Set<string>) => tokens.some(t => set.has(t.t));
const methodOf = (t: string): PayMethod | undefined => (Object.keys(METHOD_WORDS) as PayMethod[]).find(m => METHOD_WORDS[m].has(t));

interface Indexed<T> { fuse: Fuse<{ key: string; ref: T }> }
function buildIndex<T extends { name: string; aliases?: string[] }>(list: T[]): Indexed<T> {
  const docs = list.flatMap(ref => [ref.name, ...(ref.aliases ?? [])].map(k => ({ key: fold(k), ref })));
  return { fuse: new Fuse(docs, { keys: ['key'], includeScore: true, threshold: 0.35, ignoreLocation: true }) };
}
// cache indexes per memory object
const cache = new WeakMap<ShopMemory, { parties: Indexed<ShopParty>; items: Indexed<ShopItem> }>();
function indexes(mem: ShopMemory) {
  let c = cache.get(mem);
  if (!c) { c = { parties: buildIndex(mem.parties), items: buildIndex(mem.items) }; cache.set(mem, c); }
  return c;
}
function best<T>(idx: Indexed<T>, q: string, threshold: number): { ref: T; score: number } | undefined {
  if (q.length < 2) return;
  const r = idx.fuse.search(q, { limit: 1 })[0];
  if (!r || (r.score ?? 1) > threshold) return;
  // also guard very different lengths (e.g. "ko" vs "kopra")
  if (Math.abs(r.item.key.length - q.length) > Math.max(3, r.item.key.length * 0.6)) return;
  return { ref: r.item.ref, score: 1 - (r.score ?? 0) };
}
const isWordy = (t?: Token) => !!t && t.n === undefined && !t.unit && !ALL_KEYWORDS.has(t.t);
const title = (s: string) => s.replace(/\b\w/g, c => c.toUpperCase());

/** Main entry point. */
export function understand(raw: string, mem: ShopMemory, ctx: SafetyContext = {}): Envelope {
  const { text, tokens } = normalize(raw);
  const used = new Set<number>();
  const idx = indexes(mem);
  let kwHit = false;

  const finish = (action: Action, confidence: number): Envelope => {
    const route = action.intent === 'chat' ? 'l3'
      : action.intent === 'query_balance' || action.intent === 'query_summary' ? (confidence >= 0.8 ? 'answer' : 'l3')
      : confidence >= 0.8 ? 'card' : 'l3';
    const env: Envelope = { action, confidence: Math.max(0, Math.min(1, confidence)), layer: 'L1', route, needsConfirm: false, confirmReasons: [], raw, normalized: text };
    return safetyCheck(env, mem, ctx);
  };
  const chat = () => finish({ intent: 'chat', text: raw }, 0);
  if (!tokens.length) return chat();

  // ---------- undo ----------
  if (has(tokens, KW.undo)) return finish({ intent: 'undo' }, 0.95);

  // ---------- party ----------
  let party: (PartyRef & { span: number[] }) | undefined;
  let postp: string | undefined;
  for (let p = 0; p < tokens.length && !party; p++) {
    if (!POSTP.has(tokens[p].t)) continue;
    // try "first last ko" then "name ko"
    const spans = [[p - 2, p - 1], [p - 1]].filter(s => s.every(i => i >= 0 && isWordy(tokens[i]) || (i >= 0 && (tokens[i].t === 'bhai' || tokens[i].t === 'ji' || tokens[i].t === 'ben'))));
    for (const span of spans) {
      const q = span.map(i => tokens[i].t).join(' ');
      const m = best(idx.parties, q, 0.25);
      if (m) { party = { id: m.ref.id, name: m.ref.name, type: m.ref.type, score: m.score, span }; postp = tokens[p].t; break; }
    }
    if (!party && isWordy(tokens[p - 1]) && !best(idx.items, tokens[p - 1].t, 0.3)) {
      const span = isWordy(tokens[p - 2]) && !best(idx.items, tokens[p - 2].t, 0.3) ? [p - 2, p - 1] : [p - 1];
      party = { name: title(span.map(i => tokens[i].t).join(' ')), isNew: true, score: 0.6, span };
      postp = tokens[p].t;
    }
  }
  if (!party) {
    // no postposition: look for a known name anywhere, strictly
    for (let i = 0; i < tokens.length && !party; i++) {
      if (!isWordy(tokens[i])) continue;
      const m = best(idx.parties, tokens[i].t, 0.2);
      if (m && !best(idx.items, tokens[i].t, 0.1)) party = { id: m.ref.id, name: m.ref.name, type: m.ref.type, score: m.score, span: [i] };
    }
  }
  party?.span.forEach(i => used.add(i));

  // ---------- items ----------
  const lines: (LineItem & { at: number })[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (used.has(i) || !isWordy(tokens[i])) continue;
    let m: { ref: ShopItem; score: number } | undefined;
    let span = [i];
    if (isWordy(tokens[i + 1]) && !used.has(i + 1)) {
      m = best(idx.items, tokens[i].t + ' ' + tokens[i + 1].t, 0.25);
      if (m) span = [i, i + 1];
    }
    m ??= best(idx.items, tokens[i].t, 0.35);
    if (!m) continue;
    span.forEach(k => used.add(k));
    lines.push({ item: { id: m.ref.id, name: m.ref.name, score: m.score }, qty: 1, unit: m.ref.unit, at: i });
    i = span[span.length - 1];
  }
  const priceIntent = has(tokens, KW.price) || (tokens.some((t, i) => (t.t === 'aj' || t.t === 'aaj') && tokens[i + 1]?.t === 'se') && lines.length === 1 && !party);

  // quantities next to each item: "2 kg cheeni", "cheeni 2 kg", "2 maggi", "maggi 2"
  if (!priceIntent) for (const li of lines) {
    const start = li.at, end = li.at + (tokens[li.at + 1] && used.has(li.at + 1) && lines.every(l => l.at !== li.at + 1) ? 1 : 0);
    const a = tokens[start - 1], b = tokens[start - 2];
    const c = tokens[end + 1], d = tokens[end + 2];
    if (a?.unit && b?.n !== undefined && !used.has(start - 2)) { li.qty = b.n; li.unit = a.unit; used.add(start - 1); used.add(start - 2); }
    else if (a?.n !== undefined && !used.has(start - 1) && !methodOf(tokens[start]?.t ?? '')) { li.qty = a.n; used.add(start - 1); }
    else if (c?.n !== undefined && d?.unit && !used.has(end + 1)) { li.qty = c.n; li.unit = d.unit; used.add(end + 1); used.add(end + 2); }
    else if (c?.n !== undefined && !used.has(end + 1) && !methodOf(tokens[end + 2]?.t ?? '') && tokens[end + 2]?.n === undefined && lines.length > 1) { li.qty = c.n; used.add(end + 1); }
  }
  // price each line from the shop price list
  for (const li of lines) {
    const it = mem.items.find(x => x.id === li.item.id);
    if (!it?.sellPrice) continue;
    const q = toBaseQty(li.qty, li.unit, it.unit);
    if (q !== undefined) { li.unitPrice = it.sellPrice; li.amount = round(q * it.sellPrice); }
  }

  // ---------- payment splits ----------
  const explicit: Split[] = []; const amountless: PayMethod[] = [];
  tokens.forEach((t, i) => {
    const m = methodOf(t.t); if (!m) return;
    const before = tokens[i - 1], after = tokens[i + 1], after2 = tokens[i + 2];
    if (before?.n !== undefined && !used.has(i - 1)) { explicit.push({ method: m, amount: before.n }); used.add(i - 1); }
    else if (after?.n !== undefined && !used.has(i + 1)) { explicit.push({ method: m, amount: after.n }); used.add(i + 1); }
    else if (after?.t === 'se' && after2?.n !== undefined && !used.has(i + 2)) { explicit.push({ method: m, amount: after2.n }); used.add(i + 2); }
    else if (!amountless.includes(m)) amountless.push(m);
    used.add(i);
  });
  const free = tokens.map((t, i) => ({ t, i })).filter(x => x.t.n !== undefined && !used.has(x.i)).map(x => x.t.n!);

  // ---------- intent ----------
  const ask = has(tokens, KW.ask) || raw.includes('?');
  const fuzzyQ = avg([party?.score, ...lines.map(l => l.item.score)]);
  const pRef = party ? (({ span, ...p }) => p)(party) : undefined;
  const supplier = party?.type === 'supplier';
  const cleanLines = lines.map(({ at, ...l }) => l);

  // question: balance
  if (ask && has(tokens, KW.due) && party) return finish({ intent: 'query_balance', party: pRef! }, 0.75 + 0.2 * fuzzyQ);
  // question: summary
  if (has(tokens, KW.today) && (has(tokens, KW.summary) || ask) && !party && !lines.length) {
    const period = tokens.some(t => ['week', 'hafte', 'hafta'].includes(t.t)) ? 'week' : tokens.some(t => ['mahina', 'month'].includes(t.t)) ? 'month' : 'today';
    return finish({ intent: 'query_summary', period }, 0.9);
  }
  if (tokens.some(t => t.t === 'summary' || t.t === 'hisab') && !party) return finish({ intent: 'query_summary', period: 'today' }, 0.85);
  // reminder
  if (has(tokens, KW.reminder) && party) return finish({ intent: 'reminder', party: pRef! }, 0.8 + 0.15 * fuzzyQ);
  // stock signal
  if (has(tokens, KW.stock) && lines.length) return finish({ intent: 'stock_signal', item: lines[0].item }, 0.8 + 0.15 * fuzzyQ);
  // price set: "cheeni aaj se 46 kilo", "cheeni ka rate 46"
  if (priceIntent && lines.length === 1 && !ask) {
    const nums = tokens.filter(t => t.n !== undefined);
    const unit = tokens.find(t => t.unit)?.unit ?? mem.items.find(x => x.id === lines[0].item.id)?.unit ?? 'kg';
    if (nums.length) return finish({ intent: 'price_set', item: lines[0].item, price: nums[0].n!, unit }, 0.85 + 0.1 * fuzzyQ);
  }
  if (ask && !party && !lines.length) return chat();
  // supplier order draft
  if (party && (supplier || postp === 'se') && lines.length && has(tokens, KW.order) && !has(tokens, KW.purchase))
    return finish({ intent: 'order_draft', party: pRef!, items: cleanLines.map(l => ({ ...l, unitPrice: undefined, amount: undefined })) }, 0.8 + 0.15 * fuzzyQ);
  // purchase / stock in
  if (party && (supplier || postp === 'se') && has(tokens, KW.purchase)) {
    const total = free.length ? Math.max(...free) : sum(cleanLines.map(l => l.amount));
    // purchases use buy price; drop sell-price amounts
    const items = cleanLines.map(l => ({ ...l, unitPrice: undefined, amount: undefined }));
    return finish({ intent: 'purchase', party: pRef!, items, total }, (total > 0 ? 0.8 : 0.6) + 0.15 * fuzzyQ);
  }
  // supplier order without explicit verb: "Sharma se 20 kilo cheeni, 10 lays"
  if (party && supplier && postp === 'se' && lines.length && !has(tokens, KW.pay))
    return finish({ intent: 'order_draft', party: pRef!, items: cleanLines.map(l => ({ ...l, unitPrice: undefined, amount: undefined })) }, 0.8 + 0.1 * fuzzyQ);
  // payments
  const payWord = has(tokens, KW.pay);
  const udhaarSaid = amountless.includes('udhaar') || explicit.some(s => s.method === 'udhaar');
  if (party && !lines.length && !udhaarSaid && (payWord || explicit.length || amountless.length) && (free.length || explicit.length)) {
    const amount = free.length ? free[0] : sum(explicit.map(s => s.amount));
    const incoming = postp === 'ne' || postp === 'se' || has(tokens, KW.payIn) || (!supplier && postp !== 'ko');
    const outgoing = !incoming || (supplier && postp === 'ko');
    const splits = settle(amount, explicit, amountless, 'cash');
    const conf = 0.8 + 0.15 * fuzzyQ - (party.isNew ? 0.05 : 0);
    return outgoing
      ? finish({ intent: 'payment_out', party: pRef!, amount, splits: splits.splits }, conf)
      : finish({ intent: 'payment_in', party: pRef!, amount, splits: splits.splits }, conf - (splits.ok ? 0 : 0.2));
  }
  // sale (with or without customer)
  if (lines.length || (party && (amountless.includes('udhaar') || explicit.length))) {
    const itemsTotal = sum(cleanLines.map(l => l.amount));
    const total = free.length && (!lines.length || !itemsTotal) ? free[0] : itemsTotal || sum(explicit.map(s => s.amount));
    const def: PayMethod = party ? 'udhaar' : 'cash';
    const { splits, ok } = settle(total, explicit, amountless, def);
    const allPriced = cleanLines.every(l => l.amount !== undefined) || free.length > 0;
    let conf = 0.55 + (allPriced && total > 0 ? 0.25 : 0) + 0.15 * fuzzyQ + (party || !splits.some(s => s.method === 'udhaar') ? 0.05 : -0.3);
    if (!ok) conf -= 0.1;
    return finish({ intent: 'sale', party: pRef, items: cleanLines, total, splits }, conf);
  }
  return chat();
}

/** Assign the remainder to the method said without an amount ("50 UPI baaki cash"). */
export function settle(total: number, explicit: Split[], amountless: PayMethod[], def: PayMethod): { splits: Split[]; ok: boolean } {
  const splits = explicit.map(s => ({ ...s }));
  const paid = sum(splits.map(s => s.amount));
  const rest = round(total - paid);
  if (rest > 0) {
    const m = amountless[0] ?? def;
    const ex = splits.find(s => s.method === m);
    if (ex) ex.amount += rest; else splits.push({ method: m, amount: rest });
  }
  if (!splits.length && total > 0) splits.push({ method: amountless[0] ?? def, amount: total });
  return { splits, ok: rest >= 0 };
}

function toBaseQty(qty: number, spoken: string, base: string): number | undefined {
  if (spoken === base) return qty;
  if (spoken === 'g' && base === 'kg') return qty / 1000;
  if (spoken === 'ml' && base === 'l') return qty / 1000;
  if (spoken === 'dozen' && (base === 'pc' || base === 'pkt')) return qty * 12;
  if ((spoken === 'pc' || spoken === 'pkt') && (base === 'pc' || base === 'pkt')) return qty;
  if (!UNIT_SET.has(spoken)) return qty;
  return undefined; // peti, bori: needs pack_sizes (Round 2)
}
const sum = (xs: (number | undefined)[]) => round(xs.reduce<number>((a, b) => a + (b ?? 0), 0));
const avg = (xs: (number | undefined)[]) => { const v = xs.filter((x): x is number => x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0.5; };
const round = (n: number) => Math.round(n * 100) / 100;
