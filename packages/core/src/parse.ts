// OWNER: Yash (packages/core). Others: read-only.
// Layer 1: our own rule + fuzzy parser. One sentence in, one Envelope out, in a few milliseconds.
// Pipeline (SRS 5.7): normalise -> undo -> party -> items -> quantities -> prices -> splits -> intent rules -> confidence -> safety.
import Fuse from 'fuse.js';
import { normalize, transliterate, fold, UNIT_SET, PACK_SIZES, type Token } from './normalize';
import type { ShopMemory, ShopParty, ShopItem } from './memory';
import type { Action, Envelope, LineItem, PartyRef, ItemRef, PayMethod, Split } from './schema';
import { safetyCheck, type SafetyContext } from './safety';

/** Options for understand(). `now` fixes the timestamp (tests, replaying old entries); default: the current time. */
export interface ParseContext extends SafetyContext { now?: Date | string }

const f = (words: string[]) => new Set(words.map(fold));

// Postpositions. Hindi "ne" marks who did it (Suresh ne diye = Suresh paid us);
// Gujarati "ne" marks who received it (Sharma ne aapya = we paid Sharma). See direction() below.
const POSTP = f(['ko', 'ne', 'se', 'ka', 'ki', 'ke', 'nu', 'na', 'ni', 'no', 'thi', 'pase', 'kaa']);
const TO_HI = f(['ko']);
const FROM_HI = f(['se', 'ne']);
const TO_GU = f(['ko', 'ne']);
const FROM_GU = f(['se', 'thi', 'pase', 'e']);
const METHOD_WORDS: Record<PayMethod, Set<string>> = {
  upi: f(['upi', 'yupiai', 'online', 'onlain', 'gpay', 'gugal', 'googlepay', 'phonepe', 'paytm', 'qr', 'scan']),
  cash: f(['cash', 'kesh', 'kaish', 'nakad', 'nakd', 'rokda', 'rokad', 'nagad']),
  card: f(['card', 'kard']),
  udhaar: f(['udhaar', 'udhar', 'udhari', 'khata', 'khate', 'khatey', 'likh', 'likho', 'likhdo', 'credit', 'lakhi', 'lakho', 'lakhjo']),
};
const KW = {
  undo: f(['galat', 'galti', 'cancel', 'hatao', 'hata', 'undo', 'mitao', 'wrong', 'khotu', 'khoti', 'khota', 'radd', 'rad']),
  ask: f(['kitna', 'kitana', 'kitne', 'kitni', 'ketla', 'ketlu', 'kya', 'balance', 'hisaab', 'hisab', 'kaisa', 'kaise', 'kaun', 'kem', 'kyu', 'kyun', 'kyon']),
  due: f(['baaki', 'baki', 'bakaya', 'dena', 'lena', 'udhaar', 'udhar', 'balance', 'hisaab', 'hisab', 'pending']),
  today: f(['aaj', 'aj', 'today', 'aaje', 'week', 'hafte', 'mahina', 'month']),
  summary: f(['bika', 'biki', 'summary', 'hisaab', 'hisab', 'collection', 'kamai', 'vechan', 'sale', 'aaya', 'aya', 'galla', 'bikri', 'dhandha']),
  reminder: f(['yaad', 'yad', 'reminder', 'rimaindar', 'remind', 'yaaddilao', 'tagada', 'message', 'msg']),
  stock: f(['khatam', 'khatm', 'khalas', 'khali', 'puru', 'puri', 'sold-out', 'nahi bacha']),
  price: f(['bhav', 'bhaav', 'rate', 'daam', 'dam', 'kimat', 'keemat', 'price']),
  order: f(['mangwao', 'mangvao', 'mangwa', 'mangva', 'mangwana', 'order', 'chahiye', 'chaiye', 'bhejo', 'bhej', 'mokal', 'mokalo', 'moklo', 'mangavo', 'mangao', 'mangvo']),
  purchase: f(['aaya', 'aayi', 'aai', 'aaye', 'aya', 'ayi', 'maal', 'bill', 'kharida', 'kharidi', 'liya', 'aavyo', 'aavyu', 'aavi', 'aavya', 'lidhu', 'lidha']),
  pay: f(['diye', 'diya', 'die', 'de', 'diyo', 'dediye', 'payment', 'pay', 'chukaya', 'chuka', 'bheje', 'aapya', 'apya', 'aapyo', 'aapi', 'jama', 'mile', 'mila', 'vapas', 'wapas', 'bhare', 'bharya', 'chukta']),
  payIn: f(['jama', 'mile', 'mila', 'vapas', 'wapas', 'chukta', 'bharya', 'bhare', 'aavya', 'aavyo', 'malya']),
  // Gujarati-only words: any of these (or Gujarati script) switches "ne" to mean "to"
  gujarati: f(['aapya', 'aapyo', 'aapi', 'aavya', 'aavyo', 'aavi', 'aavyu', 'chhe', 'ketla', 'ketlu', 'pase', 'lakhi', 'lakho', 'lakhjo', 'malya', 'mokalo', 'moklo', 'mangavo', 'lidhu', 'lidha', 'thai', 'gayu', 'nathi']),
  newWords: f(['ab', 'naya', 'nayi', 'have']),     // "doodh ab 68" = new price
  filler: f(['aur', 'ane', 'baaki', 'baki', 'bhi', 'ka', 'hai', 'he', 'tha', 'thi', 'the', 'kar', 'karo', 'kardo', 'do', 'dena', 'diye', 'ho', 'gaya', 'gayi', 'gayu', 'thai', 'che', 'chhe', 'se', 'ko', 'ne', 'me', 'mein', 'per', 'par', 'wala', 'vala', 'vali', 'last', 'pichla', 'pichli', 'cheli', 'aaj', 'ji', 'bhai', 'ben', 'please', 'plz', 'rupaye', 'rupay', 'rupees', 'rupiya', 'total', 'sab', 'saman', 'samaan', 'paise', 'paisa', 'entry', 'ab', 'hone', 'vala', 'e', 'to',
    // common verbs and function words: never item or party candidates ("gaye" was fuzzy-matching "paste")
    'gaye', 'gai', 'gae', 'hua', 'hui', 'hue', 'raha', 'rahi', 'rahe', 'liye', 'lie', 'kuch', 'abhi', 'bas', 'haan', 'han', 'nahi', 'nahin', 'koi', 'aise', 'waise', 'tab', 'jab', 'gayo', 'gayi', 'thayu', 'aapo', 'lao', 'leke', 'dekar', 'wala', 'mein', 'hamne', 'maine', 'unhone', 'aapne']),
};
const ALL_KEYWORDS = new Set<string>([...POSTP, ...Object.values(METHOD_WORDS).flatMap(s => [...s]), ...Object.values(KW).flatMap(s => [...s])]);
const has = (tokens: Token[], set: Set<string>) => tokens.some(t => set.has(t.t));
const methodOf = (t: string): PayMethod | undefined => (Object.keys(METHOD_WORDS) as PayMethod[]).find(m => METHOD_WORDS[m].has(t));
const GU_SCRIPT = /[\u0A80-\u0AFF]/;
const GU_GLUED = /^([a-z]{3,}?)(ne|na|ni|nu|no|thi|e)$/;   // "રમેશને" -> "rameshne" -> "ramesh ne"

interface Indexed<T> { fuse: Fuse<{ key: string; ref: T }> }
function buildIndex<T extends { name: string; aliases?: string[] }>(list: T[]): Indexed<T> {
  const docs = list.flatMap(ref => [ref.name, ...(ref.aliases ?? [])].map(k => ({ key: fold(k), ref })));
  return { fuse: new Fuse(docs, { keys: ['key'], includeScore: true, threshold: 0.35, ignoreLocation: true }) };
}
// Fuse indexes are cached per memory object and rebuilt when its names or aliases change
// (learnAlias, a new party saved by the data layer), so a learned alias works on the very next sentence.
const cache = new WeakMap<ShopMemory, { sig: string; parties: Indexed<ShopParty>; suppliers: Indexed<ShopParty>; items: Indexed<ShopItem> }>();
const signature = (mem: ShopMemory) => [...mem.parties, ...mem.items].map(x => x.id + ':' + x.name + ':' + (x.aliases?.join('|') ?? '')).join(';');
function indexes(mem: ShopMemory) {
  const sig = signature(mem);
  let c = cache.get(mem);
  if (!c || c.sig !== sig) {
    c = {
      sig,
      parties: buildIndex(mem.parties),
      suppliers: buildIndex(mem.parties.filter(p => p.type === 'supplier')),
      items: buildIndex(mem.items),
    };
    cache.set(mem, c);
  }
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

/** Fuzzy-match a supplier name from a bill/form against ShopMemory suppliers. Returns isNew: true when unmatched. */
export function matchSupplier(name: string, mem: ShopMemory, threshold = 0.35): PartyRef {
  const trimmed = name.trim();
  const q = fold(transliterate(trimmed)).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (q.length >= 2) {
    const idx = indexes(mem);
    const m = best(idx.suppliers, q, threshold);
    if (m) {
      return { id: m.ref.id, name: m.ref.name, type: 'supplier', isNew: false, score: round(m.score), heard: q };
    }
    // Strip common business suffixes and retry (e.g. "Sharma Traders Pvt Ltd").
    const cleaned = q.replace(/\b(pvt|ltd|private|limited|llp|co|company|enterprise|enterprises|distributors|distributor|agencies|agency)\b/g, '').replace(/\s+/g, ' ').trim();
    if (cleaned.length >= 2 && cleaned !== q) {
      const mc = best(idx.suppliers, cleaned, threshold);
      if (mc) {
        return { id: mc.ref.id, name: mc.ref.name, type: 'supplier', isNew: false, score: round(mc.score * 0.95), heard: q };
      }
    }
    // Try matching first significant word when it matches a multi-word supplier name (e.g. "Sharma Tredars Pune").
    const firstWord = q.split(' ')[0];
    if (firstWord && firstWord.length >= 4) {
      const mf = best(idx.suppliers, firstWord, 0.2);
      if (mf && mf.ref.name.split(/\s+/).length > 1) {
        return { id: mf.ref.id, name: mf.ref.name, type: 'supplier', isNew: false, score: round(mf.score * 0.9), heard: q };
      }
    }
  }
  return { name: trimmed || 'New Supplier', type: 'supplier', isNew: true, score: 0, heard: q || undefined };
}

/** Fuzzy-match an item name from a bill/form against ShopMemory items. Returns isNew: true when unmatched. */
export function matchItem(
  name: string,
  mem: ShopMemory,
  threshold = 0.35,
): ItemRef & { unit?: ShopItem['unit']; buyPrice?: number; sellPrice?: number } {
  const trimmed = name.trim();
  const q = fold(transliterate(trimmed)).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (q.length >= 2) {
    const idx = indexes(mem);
    const hit = best(idx.items, q, q.length <= 4 ? 0.2 : threshold);
    if (hit) {
      return {
        id: hit.ref.id,
        name: hit.ref.name,
        isNew: false,
        score: round(hit.score),
        heard: q,
        unit: hit.ref.unit,
        buyPrice: hit.ref.buyPrice,
        sellPrice: hit.ref.sellPrice,
      };
    }
    // Retry after stripping trailing pack/size tokens (e.g. "Sugar 50kg", "Fortune Oil 1L").
    const stripped = q
      .replace(/\b\d+(?:\.\d+)?\s*(?:kg|kgs|g|gm|gms|gram|l|ltr|litre|liter|ml|pkt|pk|pack|pc|pcs|bori|peti|box)\b/g, ' ')
      .replace(/\b(?:bori|peti|pack|packet|pouch|bag|box)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (stripped.length >= 2 && stripped !== q) {
      const ms = best(idx.items, stripped, stripped.length <= 4 ? 0.2 : threshold);
      if (ms) {
        return {
          id: ms.ref.id,
          name: ms.ref.name,
          isNew: false,
          score: round(ms.score * 0.95),
          heard: q,
          unit: ms.ref.unit,
          buyPrice: ms.ref.buyPrice,
          sellPrice: ms.ref.sellPrice,
        };
      }
    }
  }
  return { name: trimmed || 'New Item', isNew: true, score: 0, heard: q || undefined };
}

/** Main entry point: one sentence in any of our languages -> one Envelope (see schema.ts). Pure, no network. */
export function understand(raw: string, mem: ShopMemory, ctx: ParseContext = {}): Envelope {
  const idx = indexes(mem);
  const at = new Date(ctx.now ?? Date.now()).toISOString();
  const { text, tokens } = splitGlued(normalize(raw).tokens, idx);
  const used = new Set<number>();
  const gujarati = GU_SCRIPT.test(raw) || has(tokens, KW.gujarati);
  const TO = gujarati ? TO_GU : TO_HI;
  const FROM = gujarati ? FROM_GU : FROM_HI;
  const postps = gujarati ? new Set([...POSTP, 'e']) : POSTP;

  const finish = (action: Action, confidence: number): Envelope => {
    const route = action.intent === 'chat' ? 'l3'
      : action.intent === 'query_balance' || action.intent === 'query_summary' ? (confidence >= 0.8 ? 'answer' : 'l3')
      : confidence >= 0.8 ? 'card' : 'l3';
    if ('splits' in action) action.splits = action.splits.map(s => ({ ...s, paidAt: at }));
    const env: Envelope = { action, confidence: round(Math.max(0, Math.min(1, confidence))), layer: 'L1', route, needsConfirm: false, confirmReasons: [], raw, normalized: text, at };
    return safetyCheck(env, mem, ctx);
  };
  const chat = () => finish({ intent: 'chat', text: raw }, 0);
  if (!tokens.length) return chat();

  // ---------- undo ----------
  if (has(tokens, KW.undo)) return finish({ intent: 'undo' }, 0.95);

  // ---------- party ----------
  let party: (PartyRef & { span: number[] }) | undefined;
  let postp: string | undefined;
  const honorific = (t?: Token) => !!t && (t.t === 'bhai' || t.t === 'ji' || t.t === 'ben');
  for (let p = 0; p < tokens.length && !party; p++) {
    if (!postps.has(tokens[p].t)) continue;
    // try "first last ko" then "name ko"
    const spans = [[p - 2, p - 1], [p - 1]].filter(s => s.every(i => i >= 0 && (isWordy(tokens[i]) || honorific(tokens[i]))) && !honorific(tokens[s[0]]));
    for (const span of spans) {
      const q = span.map(i => tokens[i].t).join(' ');
      const m = best(idx.parties, q, 0.25);
      if (m) { party = { id: m.ref.id, name: m.ref.name, type: m.ref.type, score: m.score, heard: q, span }; postp = tokens[p].t; break; }
    }
    // "sharma tredars se": the first word is a known name and the second is not an item -> same party
    if (!party && isWordy(tokens[p - 2]) && isWordy(tokens[p - 1]) && !best(idx.items, tokens[p - 1].t, 0.3)) {
      const m = best(idx.parties, tokens[p - 2].t, 0.2);
      if (m && m.ref.name.split(/\s+/).length > 1) {
        party = { id: m.ref.id, name: m.ref.name, type: m.ref.type, score: m.score * 0.95, heard: tokens[p - 2].t + ' ' + tokens[p - 1].t, span: [p - 2, p - 1] };
        postp = tokens[p].t;
      }
    }
    if (!party && isWordy(tokens[p - 1]) && !best(idx.items, tokens[p - 1].t, 0.3)) {
      const span = isWordy(tokens[p - 2]) && !best(idx.items, tokens[p - 2].t, 0.3) ? [p - 2, p - 1] : [p - 1];
      const q = span.map(i => tokens[i].t).join(' ');
      party = { name: title(q), isNew: true, score: 0.6, heard: q, span };
      postp = tokens[p].t;
    }
  }
  if (!party) {
    // no postposition: look for a known name anywhere, strictly
    for (let i = 0; i < tokens.length && !party; i++) {
      if (!isWordy(tokens[i])) continue;
      const m = best(idx.parties, tokens[i].t, 0.2);
      if (m && !best(idx.items, tokens[i].t, 0.1)) party = { id: m.ref.id, name: m.ref.name, type: m.ref.type, score: m.score, heard: tokens[i].t, span: [i] };
    }
  }
  party?.span.forEach(i => used.add(i));
  if (party && honorific(tokens[party.span[party.span.length - 1] + 1])) used.add(party.span[party.span.length - 1] + 1);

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
    // short words need a near-exact match: 4-letter verbs look like aliases to a fuzzy matcher
    m ??= best(idx.items, tokens[i].t, tokens[i].t.length <= 4 ? 0.15 : 0.35);
    if (!m) continue;
    span.forEach(k => used.add(k));
    lines.push({ item: { id: m.ref.id, name: m.ref.name, score: m.score, heard: span.map(k => tokens[k].t).join(' ') }, qty: 1, unit: m.ref.unit, at: i });
    i = span[span.length - 1];
  }
  const newWord = has(tokens, KW.newWords) || tokens.some((t, i) => (t.t === 'aj' || t.t === 'aaj') && tokens[i + 1]?.t === 'se');
  const priceIntent = has(tokens, KW.price) || (newWord && lines.length === 1 && !party && tokens.some(t => t.n !== undefined));

  // quantities next to each item: "2 kg cheeni", "cheeni 2 kg", "2 maggi", "maggi 2", "do maggi"
  if (!priceIntent) for (const li of lines) {
    const start = li.at, end = li.at + (tokens[li.at + 1] && used.has(li.at + 1) && lines.every(l => l.at !== li.at + 1) ? 1 : 0);
    const a = tokens[start - 1], b = tokens[start - 2];
    const c = tokens[end + 1], d = tokens[end + 2];
    if (a?.unit && b?.n !== undefined && !used.has(start - 2)) { li.qty = b.n; li.unit = a.unit; used.add(start - 1); used.add(start - 2); }
    else if (a?.n !== undefined && !used.has(start - 1) && !methodOf(tokens[start]?.t ?? '')) { li.qty = a.n; used.add(start - 1); }
    else if ((a?.t === 'do' || a?.t === 'be') && !used.has(start - 1)) { li.qty = 2; used.add(start - 1); }
    else if (c?.n !== undefined && d?.unit && !used.has(end + 1)) { li.qty = c.n; li.unit = d.unit; used.add(end + 1); used.add(end + 2); }
    else if (c?.n !== undefined && !used.has(end + 1) && !methodOf(tokens[end + 2]?.t ?? '') && tokens[end + 2]?.n === undefined && lines.length > 1) { li.qty = c.n; used.add(end + 1); }
  }
  const priced = (side: 'sell' | 'buy') => lines.map(({ at: _at, ...l }) => {
    const it = mem.items.find(x => x.id === l.item.id);
    const price = side === 'sell' ? it?.sellPrice : it?.buyPrice;
    const q = it ? toBaseQty(l.qty, l.unit, it.unit) : undefined;
    return price !== undefined && q !== undefined ? { ...l, unitPrice: price, amount: round(q * price) } : { ...l };
  });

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

  // ---------- intent (fixed order, SRS 5.7) ----------
  const ask = has(tokens, KW.ask) || raw.includes('?');
  const fuzzyQ = avg([party?.score, ...lines.map(l => l.item.score)]);
  const pRef = party ? (({ span: _span, ...p }) => p)(party) : undefined;
  const supplier = party?.type === 'supplier';
  const from = postp !== undefined && FROM.has(postp);
  const bare = (ls: LineItem[]) => ls.map(l => ({ ...l, unitPrice: undefined, amount: undefined }));

  // question: balance
  if (ask && has(tokens, KW.due) && party) return finish({ intent: 'query_balance', party: pRef! }, 0.75 + 0.2 * fuzzyQ);
  // question: summary
  const anyNum = tokens.some(t => t.n !== undefined) || tokens.some(t => t.t === 'do' || t.t === 'be');
  if (has(tokens, KW.today) && (has(tokens, KW.summary) || has(tokens, KW.ask)) && !has(tokens, KW.price) && !party && (!lines.length || !anyNum)) {
    const period = tokens.some(t => ['week', 'hafte', 'hafta'].includes(t.t)) ? 'week' : tokens.some(t => ['mahina', 'month'].includes(t.t)) ? 'month' : 'today';
    return finish({ intent: 'query_summary', period }, 0.9);
  }
  if (tokens.some(t => t.t === 'summary' || t.t === 'hisab') && !party) return finish({ intent: 'query_summary', period: 'today' }, 0.85);
  // reminder
  if (has(tokens, KW.reminder) && party) return finish({ intent: 'reminder', party: pRef! }, 0.8 + 0.15 * fuzzyQ);
  // stock signal: "Maggi khatam"; an unknown item becomes a new item (asks "pakka?")
  if (has(tokens, KW.stock)) {
    if (lines.length) return finish({ intent: 'stock_signal', item: lines[0].item }, 0.8 + 0.15 * fuzzyQ);
    const words = tokens.filter((t, i) => isWordy(t) && !used.has(i)).map(t => t.t);
    if (words.length && words.length <= 3) return finish({ intent: 'stock_signal', item: { name: title(words.join(' ')), isNew: true, heard: words.join(' ') } }, 0.8);
  }
  // price set: "cheeni aaj se 46 kilo", "cheeni ka rate 46", "doodh ab 68 rupaye litre"
  if (priceIntent && lines.length === 1 && !ask) {
    const nums = tokens.filter(t => t.n !== undefined);
    const unit = tokens.find(t => t.unit)?.unit ?? mem.items.find(x => x.id === lines[0].item.id)?.unit ?? 'kg';
    if (nums.length && nums[0].n! > 0) return finish({ intent: 'price_set', item: lines[0].item, price: nums[0].n!, unit }, 0.85 + 0.1 * fuzzyQ);
  }
  if (ask && !party && !lines.length) return chat();
  // supplier order draft
  if (party && (supplier || from) && lines.length && has(tokens, KW.order) && !has(tokens, KW.purchase))
    return finish({ intent: 'order_draft', party: pRef!, items: bare(priced('sell')) }, 0.8 + 0.15 * fuzzyQ);
  // purchase / stock in: total spoken, else from buy prices (bori/peti converted)
  if (party && (supplier || from) && has(tokens, KW.purchase) && (lines.length || supplier)) {
    // a spoken bill total wins; then line amounts from the price list would only confuse the card
    const items = free.length ? bare(priced('buy')) : priced('buy');
    const fromPrices = items.length && items.every(l => l.amount !== undefined) ? sum(items.map(l => l.amount)) : 0;
    const total = free.length ? Math.max(...free) : fromPrices;
    return finish({ intent: 'purchase', party: pRef!, items, total }, (total > 0 ? 0.8 : 0.6) + 0.15 * fuzzyQ);
  }
  // supplier order without explicit verb: "Sharma se 20 kilo cheeni, 10 lays"
  if (party && supplier && from && lines.length && !has(tokens, KW.pay))
    return finish({ intent: 'order_draft', party: pRef!, items: bare(priced('sell')) }, 0.8 + 0.1 * fuzzyQ);
  // payments
  const payWord = has(tokens, KW.pay) || has(tokens, KW.payIn);
  const udhaarSaid = amountless.includes('udhaar') || explicit.some(s => s.method === 'udhaar');
  if (party && !lines.length && !udhaarSaid && (payWord || explicit.length || amountless.length) && (free.length || explicit.length)) {
    const amount = free.length ? free[0] : sum(explicit.map(s => s.amount));
    const incoming = direction(postp, from, TO, supplier, has(tokens, KW.payIn)) === 'in';
    const splits = settle(amount, explicit, amountless, 'cash');
    const conf = 0.8 + 0.15 * fuzzyQ - (party.isNew ? 0.05 : 0);
    return incoming
      ? finish({ intent: 'payment_in', party: pRef!, amount, splits: splits.splits }, conf - (splits.ok ? 0 : 0.2))
      : finish({ intent: 'payment_out', party: pRef!, amount, splits: splits.splits }, conf);
  }
  // A question or small talk with no number is not an entry: let L2/L3 answer it (never save from chit-chat).
  if (ask && !anyNum) return chat();
  if (!party && !anyNum && !explicit.length && !amountless.length) return chat();
  // sale (with or without customer)
  if (lines.length || (party && (amountless.includes('udhaar') || explicit.length))) {
    const cleanLines = priced('sell');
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

/** Who is paying whom. Hindi: "X ne diye" = X paid us, "X ko diye" = we paid X.
 *  Gujarati: "X ne aapya" = we paid X, "X e aapya" / "X pase thi" = X paid us. */
function direction(postp: string | undefined, from: boolean, TO: Set<string>, supplier: boolean, payInWord: boolean): 'in' | 'out' {
  if (supplier && postp !== undefined && TO.has(postp)) return 'out';   // "Sharma ko 2000 wapas" = we paid Sharma
  if (payInWord || from) return 'in';
  if (postp !== undefined && TO.has(postp)) return 'out';
  return supplier ? 'out' : 'in';     // no postposition: money from customers, to suppliers
}

/** Gujarati glues postpositions to names ("રમેશને" -> "rameshne"). Split them when the stem is a known party. */
function splitGlued(tokens: Token[], idx: ReturnType<typeof indexes>): { text: string; tokens: Token[] } {
  const out = tokens.flatMap(t => {
    const m = t.n === undefined && !t.unit ? GU_GLUED.exec(t.t) : null;
    if (!m || ALL_KEYWORDS.has(t.t) || best(idx.parties, t.t, 0.2) || best(idx.items, t.t, 0.2) || !best(idx.parties, m[1], 0.2)) return [t];
    return [{ t: m[1] }, { t: m[2] }];
  });
  return { text: out.map(t => t.t).join(' '), tokens: out };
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

/** Spoken quantity -> quantity in the item's own unit (2 bori sugar -> 100 kg). undefined if not convertible. */
export function toBaseQty(qty: number, spoken: string, base: string): number | undefined {
  if (spoken === base) return qty;
  if (spoken === 'g' && base === 'kg') return qty / 1000;
  if (spoken === 'ml' && base === 'l') return qty / 1000;
  const pack = PACK_SIZES[spoken];
  if (pack) return toBaseQty(qty * pack.qty, pack.unit, base);
  if ((spoken === 'pc' || spoken === 'pkt') && (base === 'pc' || base === 'pkt')) return qty;
  if (!UNIT_SET.has(spoken)) return qty;
  return undefined;
}
const sum = (xs: (number | undefined)[]) => round(xs.reduce<number>((a, b) => a + (b ?? 0), 0));
const avg = (xs: (number | undefined)[]) => { const v = xs.filter((x): x is number => x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0.5; };
const round = (n: number) => Math.round(n * 100) / 100;
