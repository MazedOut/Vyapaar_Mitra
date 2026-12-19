// OWNER: Yash (packages/core). Others: read-only.
// Layer 1: our own rule + fuzzy parser. One sentence in, one Envelope out, in a few milliseconds.
// Pipeline (SRS 5.7): normalise -> undo -> party -> items -> quantities -> prices -> splits -> intent rules -> confidence -> safety.
// Alias layer (v1.2): the shop's TRUSTED learned words (learned.ts, 2+ identical corrections) are checked before
// fuzzy matching for parties and items, and trusted units and prices are applied; the Envelope lists them in
// `learned`. Words corrected once only become `suggestions` on the card.
import Fuse from 'fuse.js';
import { normalize, transliterate, fold, UNIT_SET, PACK_SIZES, type Token } from './normalize';
import type { ShopMemory, ShopParty, ShopItem } from './memory';
import type { Action, Envelope, LearnedUse, LineItem, PartyRef, ItemRef, PayMethod, Split } from './schema';
import { safetyCheck, entryBlock, amountSaid, NEGATION_WORDS, FUTURE_WORDS, type SafetyContext } from './safety';
import { learnedSuggestions, lookupLearned, parsePriceValue } from './learned';
import { takeSpokenDate } from './dates';

/**
 * Options for understand(). `now` fixes the timestamp (tests, replaying old entries); default: the current time.
 * v1.3: `fixedAt` keeps an entry's own time (re-parsing a saved card: its spoken date was already applied);
 * `orderDraftOpen` reads "atta hatao", "cheeni 5 kilo aur" as edits of the open supplier order draft.
 */
export interface ParseContext extends SafetyContext { now?: Date | string; fixedAt?: string; orderDraftOpen?: boolean }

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
  ask: f(['kitna', 'kitana', 'kitne', 'kitni', 'ketla', 'ketlu', 'kya', 'balance', 'hisaab', 'hisab', 'kaisa', 'kaise', 'kaun', 'kem', 'kyu', 'kyun', 'kyon', 'how']),
  // shop-wide words: "kitne saare logon ka udhaar", "sab customers", "kul", "everyone". Never part of a name.
  shopWide: f(['saare', 'sare', 'saari', 'sari', 'saara', 'sara', 'sab', 'sabhi', 'sabka', 'sabke', 'sabki', 'sabko', 'sabse', 'kul', 'total', 'everyone', 'everybody', 'all',
    'log', 'logon', 'logo', 'logan', 'logo', 'customer', 'customers', 'grahak', 'grahakon', 'grahako', 'party', 'parties', 'badha', 'badhane', 'badhano', 'market', 'bazaar', 'bazar']),
  suppliersWord: f(['supplier', 'suppliers', 'vepari', 'vepariyon', 'vyapari', 'vyapariyon', 'wholesaler', 'wholesalers', 'dealer', 'dealers']),
  due: f(['baaki', 'baki', 'bakaya', 'dena', 'lena', 'udhaar', 'udhar', 'balance', 'hisaab', 'hisab', 'pending']),
  today: f(['aaj', 'aj', 'today', 'aaje', 'week', 'hafte', 'hafta', 'saptah', 'mahina', 'mahine', 'mahino', 'month']),
  summary: f(['bika', 'biki', 'summary', 'hisaab', 'hisab', 'collection', 'kamai', 'vechan', 'sale', 'aaya', 'aya', 'galla', 'bikri', 'dhandha']),
  reminder: f(['yaad', 'yad', 'reminder', 'rimaindar', 'remind', 'yaaddilao', 'tagada', 'message', 'msg']),
  stock: f(['khatam', 'khatm', 'khalas', 'khali', 'puru', 'puri', 'sold-out', 'nahi bacha']),
  price: f(['bhav', 'bhaav', 'rate', 'daam', 'dam', 'kimat', 'keemat', 'price']),
  order: f(['mangwao', 'mangvao', 'mangwa', 'mangva', 'mangwana', 'order', 'chahiye', 'chaiye', 'bhejo', 'bhej', 'mokal', 'mokalo', 'moklo', 'mangavo', 'mangao', 'mangvo']),
  purchase: f(['aaya', 'aayi', 'aai', 'aaye', 'aya', 'ayi', 'maal', 'bill', 'kharida', 'kharidi', 'liya', 'aavyo', 'aavyu', 'aavi', 'aavya', 'lidhu', 'lidha']),
  pay: f(['diye', 'diya', 'die', 'de', 'diyo', 'dediye', 'payment', 'pay', 'paid', 'chukaya', 'chuka', 'chukaye', 'chukai', 'chukane', 'chukata', 'mil', 'mili', 'bheje', 'aapya', 'apya', 'aapyo', 'aapi', 'jama', 'mile', 'mila', 'vapas', 'wapas', 'bhare', 'bharya', 'chukta']),
  payIn: f(['jama', 'mile', 'mila', 'mil', 'mili', 'vapas', 'wapas', 'chukta', 'bharya', 'bhare', 'aavya', 'aavyo', 'malya']),
  // paying back what was owed: "udhaar chuka diya 500", "khata clear kiya", "purana hisaab chukane ke liye"
  settle: f(['chuka', 'chukaya', 'chukaye', 'chukai', 'chukane', 'chukata', 'chukta', 'clear', 'saaf', 'barabar', 'bharpai', 'bhar', 'bhara', 'bhare', 'bharya', 'jama', 'vapas', 'wapas', 'paid']),
  // question words that make a sentence a question even when it has an amount and a payment verb
  strongAsk: f(['kitna', 'kitana', 'kitne', 'kitni', 'ketla', 'ketlu', 'kya', 'kaun', 'kon', 'kaise', 'kem', 'kyu', 'kyun', 'kyon', 'how', 'what', 'who', 'kab']),
  // Gujarati-only words: any of these (or Gujarati script) switches "ne" to mean "to"
  gujarati: f(['aapya', 'aapyo', 'aapi', 'aavya', 'aavyo', 'aavi', 'aavyu', 'chhe', 'ketla', 'ketlu', 'pase', 'lakhi', 'lakho', 'lakhjo', 'malya', 'mokalo', 'moklo', 'mangavo', 'lidhu', 'lidha', 'thai', 'gayu', 'nathi']),
  newWords: f(['ab', 'naya', 'nayi', 'have']),     // "doodh ab 68" = new price
  // v1.3
  dues: f(['baaki', 'baki', 'bakaya', 'bakki', 'udhaar', 'udhar', 'udhari', 'pending', 'dena', 'lena', 'levana', 'devana', 'owe', 'owes', 'owed', 'due', 'dues']),
  limit: f(['limit', 'limat', 'limmit', 'simit', 'maryada']),
  most: f(['sabse', 'sabsi', 'sauthi', 'sauthe', 'zyada', 'jyada', 'jada', 'jiyada', 'vadhu', 'vadhare', 'most', 'highest', 'maximum']),
  who: f(['kiska', 'kiski', 'kiske', 'kaun', 'kon', 'kaunsa', 'kona', 'konu', 'kone', 'kis', 'who']),
  bought: f(['kharida', 'kharidi', 'kharide', 'kharid', 'kharidari', 'kharidyu', 'kharidya', 'purchase', 'maal']),
  sold: f(['becha', 'bechi', 'beche', 'bika', 'biki', 'bike', 'bikri', 'vechyu', 'vechan', 'sales', 'sale']),
  // first-person "should I?" verbs and advice words: a question about what to do, not about data
  advice: f(['karu', 'karun', 'karoon', 'du', 'dun', 'doon', 'deu', 'rakhu', 'rakhun', 'mangau', 'mangvau', 'mangwau', 'badhau', 'badhaun', 'bechu', 'karvu', 'rakhvu', 'aapu', 'apu', 'salah', 'sujhav', 'sujav', 'advice', 'suggest', 'suggestion', 'chahiye', 'chaiye', 'joie', 'joiye', 'should']),
  orderRemove: f(['hatao', 'hata', 'nikalo', 'nikal', 'remove', 'mat', 'nahi', 'nahin', 'cancel', 'kadhi', 'kadho', 'radd']),
  orderAdd: f(['aur', 'or', 'plus', 'bhi', 'badhao', 'badha', 'extra', 'vadhare', 'ane']),
  orderSet: f(['karo', 'kardo', 'kar', 'bas', 'only', 'sirf', 'hi', 'karvo']),
  adviceEnd: f(['karu', 'karun', 'karoon', 'du', 'dun', 'doon', 'rakhu', 'rakhun', 'mangau', 'mangvau', 'mangwau', 'badhau', 'bechu', 'karvu', 'aapu', 'apu']),
  filler: f(['aur', 'ane', 'baaki', 'baki', 'bhi', 'ka', 'hai', 'he', 'tha', 'thi', 'the', 'kar', 'karo', 'kardo', 'do', 'dena', 'diye', 'ho', 'gaya', 'gayi', 'gayu', 'thai', 'che', 'chhe', 'se', 'ko', 'ne', 'me', 'mein', 'per', 'par', 'wala', 'vala', 'vali', 'last', 'pichla', 'pichli', 'cheli', 'aaj', 'ji', 'bhai', 'ben', 'please', 'plz', 'rupaye', 'rupay', 'rupees', 'rupiya', 'total', 'sab', 'saman', 'samaan', 'paise', 'paisa', 'entry', 'ab', 'hone', 'vala', 'e', 'to',
    // common verbs and function words: never item or party candidates ("gaye" was fuzzy-matching "paste")
    'gaye', 'gai', 'gae', 'hua', 'hui', 'hue', 'raha', 'rahi', 'rahe', 'liye', 'lie', 'kuch', 'abhi', 'bas', 'haan', 'han', 'nahi', 'nahin', 'koi', 'aise', 'waise', 'tab', 'jab', 'gayo', 'gayi', 'thayu', 'aapo', 'lao', 'leke', 'dekar', 'wala', 'mein', 'hamne', 'maine', 'unhone', 'aapne']),
};
/** Words that are never a person's name, and verb endings ("chukane", "karna", "dega", "liya"). */
const COMMON_NOT_NAMES = f(['purana', 'purane', 'purani', 'pichla', 'pichle', 'agla', 'agle', 'naya', 'nayi', 'wala', 'wale', 'wali', 'hisab', 'hisaab', 'paisa', 'paise', 'rupaye', 'saman', 'maal', 'mal', 'udhar', 'baki', 'liye', 'liya', 'lie', 'kal', 'aaj', 'subah', 'sham', 'raat', 'din', 'abhi', 'mujhe', 'humko', 'apna', 'apne', 'mera', 'mere', 'uska', 'uske', 'unka', 'unke', 'yeh', 'woh', 'wo', 'ye', 'is', 'us', 'jo', 'koi', 'kuch', 'matlab', 'yaar', 'arey', 'are', 'arre', 'haan', 'toh', 'to', 'bhi']);
/** "nahi diye", "nathi aapya", "did not pay": the sentence says something did NOT happen. */
const NEGATION = NEGATION_WORDS;
const VERB_ENDING = /^[a-z]{3,}(ne|na|ni|kar|ke|te|ta|ti|ya|ye|yi|ega|egi|enge|ogi|oge|unga|ungi)$/;
const ALL_KEYWORDS = new Set<string>([...POSTP, ...Object.values(METHOD_WORDS).flatMap(s => [...s]), ...Object.values(KW).flatMap(s => [...s])]);
const has = (tokens: Token[], set: Set<string>) => tokens.some(t => set.has(t.t));
const methodOf = (t: string): PayMethod | undefined => (Object.keys(METHOD_WORDS) as PayMethod[]).find(m => METHOD_WORDS[m].has(t));
const GU_SCRIPT = /[\u0A80-\u0AFF]/;
const INDIC_SCRIPT = /[\u0900-\u0AFF]/;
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

// Bill/form matching (bill scan). Words are cleaned the same way for lookup and for `heard`, so a fix on the saved
// card ("Badlo") is learned under the bill's own words and found again on the next bill. Order, as in understand():
// the shop's trusted learned words first (2 identical fixes), then fuzzy. One fix is only a hint on the card.
const billKey = (s: string) => fold(transliterate(s.trim())).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const SUPPLIER_SUFFIX = /\b(pvt|ltd|private|limited|llp|co|company|enterprise|enterprises|distributors|distributor|agencies|agency)\b/g;
const PACK_WORDS = [
  /\b\d+(?:\.\d+)?\s*(?:kg|kgs|g|gm|gms|gram|l|ltr|litre|liter|ml|pkt|pk|pack|pc|pcs|bori|peti|box)\b/g,
  /\b(?:bori|peti|pack|packet|pouch|bag|box)\b/g,
];
const variants = (q: string, strip: RegExp[]) => {
  const v = strip.reduce((acc, re) => acc.replace(re, ' '), q).replace(/\s+/g, ' ').trim();
  return v.length >= 2 && v !== q ? [q, v] : [q];
};
/** A trusted learned word for this field, if it names a party/item that still exists (and passes `ok`). */
function learnedRef<T extends { id: string; name: string }>(mem: ShopMemory, field: 'party' | 'item', keys: string[], list: T[], ok: (x: T) => boolean = () => true) {
  for (const k of keys) {
    const t = lookupLearned(mem, field, k).trusted;
    const ref = t && list.find(x => x.id === t.value && ok(x));
    if (t && ref) return { ref, use: { field, phrase: t.phrase, value: ref.id, label: ref.name } satisfies LearnedUse };
  }
  return undefined;
}

/**
 * Match a supplier name from a bill/form against this shop's suppliers: learned words first, then fuzzy.
 * Returns isNew: true when unmatched; `learned` when a trusted learned word decided it (card shows "Sikh liya ✓").
 */
export function matchSupplier(name: string, mem: ShopMemory, threshold = 0.35): PartyRef & { learned?: LearnedUse } {
  const trimmed = name.trim();
  const q = billKey(trimmed);
  if (q.length >= 2) {
    const keys = variants(q, [SUPPLIER_SUFFIX]);
    const l = learnedRef(mem, 'party', keys, mem.parties, p => p.type === 'supplier');
    if (l) return { id: l.ref.id, name: l.ref.name, type: 'supplier', isNew: false, score: 1, heard: q, learned: l.use };
    const idx = indexes(mem);
    const m = best(idx.suppliers, q, threshold);
    if (m) {
      return { id: m.ref.id, name: m.ref.name, type: 'supplier', isNew: false, score: round(m.score), heard: q };
    }
    // Strip common business suffixes and retry (e.g. "Sharma Traders Pvt Ltd").
    const cleaned = keys[1];
    if (cleaned) {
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

/**
 * Match an item name from a bill/form against this shop's items: learned words first, then fuzzy.
 * Returns isNew: true when unmatched; `learned` when a trusted learned word decided it.
 */
export function matchItem(
  name: string,
  mem: ShopMemory,
  threshold = 0.35,
): ItemRef & { unit?: ShopItem['unit']; buyPrice?: number; sellPrice?: number; learned?: LearnedUse } {
  const trimmed = name.trim();
  const q = billKey(trimmed);
  if (q.length >= 2) {
    const found = (ref: ShopItem, score: number, learned?: LearnedUse) => ({
      id: ref.id,
      name: ref.name,
      isNew: false,
      score,
      heard: q,
      unit: ref.unit,
      buyPrice: ref.buyPrice,
      sellPrice: ref.sellPrice,
      ...(learned ? { learned } : {}),
    });
    // "Sugar 50kg", "Fortune Oil 1L": also try without the pack/size words.
    const keys = variants(q, PACK_WORDS);
    const l = learnedRef(mem, 'item', keys, mem.items);
    if (l) return found(l.ref, 1, l.use);
    const idx = indexes(mem);
    const hit = best(idx.items, q, q.length <= 4 ? 0.2 : threshold);
    if (hit) return found(hit.ref, round(hit.score));
    const stripped = keys[1];
    if (stripped) {
      const ms = best(idx.items, stripped, stripped.length <= 4 ? 0.2 : threshold);
      if (ms) return found(ms.ref, round(ms.score * 0.95));
    }
    // Longer bill names ("Cheeni (Sugar)", "Maggi Noodles"): word by word, as understand() matches tokens.
    // Only a clear hit counts, and only when every word that hits names the same item.
    const words = (stripped ?? q).split(' ').filter(w => w.length >= 3 && !/^\d/.test(w));
    if (words.length > 1) {
      const hits = words.flatMap(w => { const h = best(idx.items, w, 0.2); return h && h.score >= 0.8 ? [h] : []; });
      if (hits.length && hits.every(h => h.ref.id === hits[0].ref.id)) {
        return found(hits[0].ref, round(Math.max(...hits.map(h => h.score)) * 0.9));
      }
    }
  }
  return { name: trimmed || 'New Item', isNew: true, score: 0, heard: q || undefined };
}

/** Main entry point: one sentence in any of our languages -> one Envelope (see schema.ts). Pure, no network. */
export function understand(raw: string, mem: ShopMemory, ctx: ParseContext = {}): Envelope {
  const idx = indexes(mem);
  const now = new Date(ctx.now ?? Date.now());
  const glued = splitGlued(normalize(raw).tokens, idx);
  const text = glued.text;
  // v1.3: "kal", "parson", "somvar", "15 tareekh" set the entry's date (never the future) and are not names
  const spoken = takeSpokenDate(glued.tokens, now);
  const tokens = spoken.tokens;
  const at = ctx.fixedAt ?? (spoken.at ?? now).toISOString();
  const used = new Set<number>();
  const gujarati = GU_SCRIPT.test(raw) || has(tokens, KW.gujarati);
  const TO = gujarati ? TO_GU : TO_HI;
  const FROM = gujarati ? FROM_GU : FROM_HI;
  const postps = gujarati ? new Set([...POSTP, 'e']) : POSTP;

  // learned facts this parse used, keyed so repeated pricing passes count once
  const uses = new Map<string, LearnedUse>();
  const useLearned = (u: LearnedUse) => uses.set(`${u.field}:${u.index ?? ''}`, u);
  const learnedParty = (q: string) => {
    const t = lookupLearned(mem, 'party', q).trusted;
    const p = t && mem.parties.find(x => x.id === t.value);
    if (p) useLearned({ field: 'party', phrase: t.phrase, value: p.id, label: p.name });
    return p ? { ref: p, score: 1 } : undefined;
  };
  const learnedItem = (q: string) => {
    const t = lookupLearned(mem, 'item', q).trusted;
    const it = t && mem.items.find(x => x.id === t.value);
    return it ? { ref: it, score: 1, phrase: t.phrase } : undefined;
  };

  const finish = (action: Action, confidence: number): Envelope => {
    // A "name" that looks like a verb or a common word is a guess: below 0.8 L2/L3 get a look with the party list.
    // (Any other name in no khata keeps its card here; apps/api still asks L2/L3 before using it: parseWithLayers.)
    if ('party' in action && action.party?.isNew && verbLike) confidence = Math.min(confidence, 0.6);
    // "Ramesh ne paise nahi diye", "kal Ramesh 500 dega": no entry. A known party gets their balance instead.
    const block = entryBlock({ action, raw } as Envelope);
    if ((block === 'negation' || block === 'future') && 'party' in action && action.party?.id)
      return finish({ intent: 'query_balance', party: action.party }, 0.9);
    const route = action.intent === 'chat' ? 'l3'
      : action.intent === 'advice' || action.intent === 'query_data' || action.intent === 'order_edit' ? 'answer'
      : action.intent === 'query_balance' || action.intent === 'query_summary' ? (confidence >= 0.8 ? 'answer' : 'l3')
      : confidence >= 0.8 ? 'card' : 'l3';
    if ('splits' in action) action.splits = action.splits.map(s => ({ ...s, paidAt: at }));
    const env: Envelope = { action, confidence: round(Math.max(0, Math.min(1, confidence))), layer: 'L1', route, needsConfirm: false, confirmReasons: [], raw, normalized: text, at };
    const learned = [...uses.values()].filter(u => stillApplies(u, action));
    if (learned.length) env.learned = learned;
    const suggestions = learnedSuggestions(action, mem);
    if (suggestions.length) env.suggestions = suggestions;
    return safetyCheck(env, mem, ctx);
  };
  const chat = () => finish({ intent: 'chat', text: raw }, 0);
  if (!tokens.length) return chat();
  // "Suresh ne 0 rupaye diye", "Meena ne -500 diye": never an entry (and a ₹0 payment is not even a valid Envelope);
  // apps/api answers these itself (amountSaid) without asking L2/L3
  if (amountSaid(raw)) return chat();

  // ---------- undo ----------
  // ("Ramesh ki limit hatao" removes a limit; with an order draft open, "atta hatao" removes a line: both below)
  const limitWord = has(tokens, KW.limit);
  if (has(tokens, KW.undo) && !limitWord && !ctx.orderDraftOpen) return finish({ intent: 'undo' }, 0.95);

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
      const m = learnedParty(q) ?? best(idx.parties, q, 0.25);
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
      // a new name keeps the spelling as said ("Pappu", "Chhotu"; folding would make them "Papu", "Chotu")
      const said = INDIC_SCRIPT.test(raw) ? q : span.map(i => tokens[i].orig ?? tokens[i].t).join(' ');
      party = { name: title(said), isNew: true, score: 0.6, heard: q, span };
      postp = tokens[p].t;
    }
  }
  if (!party || party.isNew) {
    // no postposition (or the word before it is no known name, e.g. "hisaab chukane ke liye"): a known name anywhere, strictly
    const guess = party;
    for (let i = 0; i < tokens.length && (!party || party.isNew); i++) {
      if (!isWordy(tokens[i]) || guess?.span.includes(i)) continue;
      const lp = learnedParty(tokens[i].t);
      const m = lp ?? best(idx.parties, tokens[i].t, 0.2);
      if (m && (lp || !best(idx.items, tokens[i].t, 0.1))) { party = { id: m.ref.id, name: m.ref.name, type: m.ref.type, score: m.score, heard: tokens[i].t, span: [i] }; postp = undefined; }
    }
  }
  // a new "name" that is really a verb or a common word ("chukane ke liye", "purane wala") must not be trusted
  const verbLike = !!party?.isNew && party.heard!.split(' ').some(w => COMMON_NOT_NAMES.has(w) || VERB_ENDING.test(w));
  party?.span.forEach(i => used.add(i));
  if (party && honorific(tokens[party.span[party.span.length - 1] + 1])) used.add(party.span[party.span.length - 1] + 1);

  // ---------- items ----------
  const lines: (LineItem & { at: number; unitSaid?: boolean })[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (used.has(i) || !isWordy(tokens[i])) continue;
    let m: { ref: ShopItem; score: number; phrase?: string } | undefined;
    let span = [i];
    const two = isWordy(tokens[i + 1]) && !used.has(i + 1) ? tokens[i].t + ' ' + tokens[i + 1].t : undefined;
    // the shop's learned words first (trusted after 2 identical corrections), then fuzzy matching
    if (two) { m = learnedItem(two); if (m) span = [i, i + 1]; }
    m ??= learnedItem(tokens[i].t);
    if (!m && two) { m = best(idx.items, two, 0.25); if (m) span = [i, i + 1]; }
    // short words need a near-exact match: 4-letter verbs look like aliases to a fuzzy matcher
    m ??= best(idx.items, tokens[i].t, tokens[i].t.length <= 4 ? 0.15 : 0.35);
    if (!m) continue;
    span.forEach(k => used.add(k));
    if (m.phrase) useLearned({ field: 'item', phrase: m.phrase, value: m.ref.id, label: m.ref.name, index: lines.length });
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
    if (a?.unit && b?.n !== undefined && !used.has(start - 2)) { li.qty = b.n; li.unit = a.unit; li.unitSaid = true; used.add(start - 1); used.add(start - 2); }
    else if (a?.n !== undefined && !used.has(start - 1) && !methodOf(tokens[start]?.t ?? '')) { li.qty = a.n; used.add(start - 1); }
    else if ((a?.t === 'do' || a?.t === 'be') && !used.has(start - 1)) { li.qty = 2; used.add(start - 1); }
    else if (c?.n !== undefined && d?.unit && !used.has(end + 1)) { li.qty = c.n; li.unit = d.unit; li.unitSaid = true; used.add(end + 1); used.add(end + 2); }
    else if (c?.n !== undefined && !used.has(end + 1) && !methodOf(tokens[end + 2]?.t ?? '') && tokens[end + 2]?.n === undefined && lines.length > 1) { li.qty = c.n; used.add(end + 1); }
    // multi-word modifier before single item: "50 kilo gehun ka atta" (qty+unit separated by 1-3 words)
    else if (lines.length === 1) {
      for (let j = start - 2; j >= Math.max(0, start - 5); j--) {
        if (tokens[j]?.n !== undefined && tokens[j + 1]?.unit && !used.has(j) && !used.has(j + 1)) {
          li.qty = tokens[j].n!; li.unit = tokens[j + 1].unit!; li.unitSaid = true;
          used.add(j); used.add(j + 1); break;
        }
      }
    }
  }
  // learned unit: "ek doodh" means a packet in this shop (only when no unit was spoken)
  if (!priceIntent) lines.forEach((li, k) => {
    const t = li.unitSaid ? undefined : lookupLearned(mem, 'unit', li.item.heard).trusted;
    if (t && t.value !== li.unit) { li.unit = t.value; useLearned({ field: 'unit', phrase: t.phrase, value: t.value, label: t.value, index: k }); }
  });
  const priced = (side: 'sell' | 'buy') => lines.map(({ at: _at, unitSaid: _u, ...l }, k) => {
    const it = mem.items.find(x => x.id === l.item.id);
    // learned selling price per spoken unit: "ek packet doodh" = ₹30 in this shop
    const lt = side === 'sell' ? lookupLearned(mem, 'amount', l.item.heard).trusted : undefined;
    const lp = lt && parsePriceValue(lt.value);
    if (lt && lp && lp.unit === l.unit) {
      useLearned({ field: 'amount', phrase: lt.phrase, value: lt.value, label: `₹${lp.price}/${lp.unit}`, index: k });
      const base = it ? toBaseQty(l.qty, l.unit, it.unit) : undefined;
      return { ...l, unitPrice: base ? round((l.qty * lp.price) / base) : undefined, amount: round(l.qty * lp.price) };
    }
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
  // An amount and a payment verb make it a statement ("hisaab chukane ke liye teen sau de gaye"), unless a real
  // question word or "?" says otherwise ("Ramesh ne 500 diye kya?").
  const paid = (has(tokens, KW.pay) || has(tokens, KW.payIn)) && tokens.some(t => t.n !== undefined && t.n > 0);
  const strongAsk = has(tokens, KW.strongAsk) || raw.includes('?');
  const ask = (has(tokens, KW.ask) || raw.includes('?')) && !(paid && !strongAsk);
  const fuzzyQ = avg([party?.score, ...lines.map(l => l.item.score)]);
  const pRef = party ? (({ span: _span, ...p }) => p)(party) : undefined;
  const supplier = party?.type === 'supplier';
  const from = postp !== undefined && FROM.has(postp);
  const bare = (ls: LineItem[]) => ls.map(l => ({ ...l, unitPrice: undefined, amount: undefined }));
  const nums = tokens.filter(t => t.n !== undefined);
  const period = (): 'today' | 'week' | 'month' | undefined =>
    tokens.some(t => ['week', 'hafte', 'hafta', 'saptah', 'athvadiyu', 'athvadiye'].includes(t.t)) ? 'week'
      : tokens.some(t => ['mahina', 'mahine', 'mahino', 'month', 'mahinu', 'mahine'].includes(t.t)) ? 'month'
      : tokens.some(t => ['aaj', 'aj', 'aje', 'today'].includes(t.t)) ? 'today' : undefined;

  // v1.3 open order draft: "atta hatao", "cheeni 5 kilo aur", "dal 10 kilo karo" edit it (nothing is saved)
  if (ctx.orderDraftOpen && lines.length && !party && !ask) {
    const changes = lines.map((l, k) => {
      const prevAt = k > 0 ? lines[k - 1].at : -1;
      const seg = tokens.slice(l.at + 1, lines[k + 1]?.at ?? tokens.length);
      const before = tokens.slice(Math.max(prevAt + 1, l.at - 3), l.at);
      const spokenQty = l.qty !== 1 || l.unitSaid || before.some(t => t.n !== undefined) || seg.some(t => t.n !== undefined);
      const op = has(seg, KW.orderRemove) || (!spokenQty && has(before, KW.orderRemove)) ? 'remove' as const
        : has(seg, KW.orderAdd) || has(before, KW.orderAdd) ? 'add' as const : 'set' as const;
      return op === 'remove' ? { item: l.item, op } : { item: l.item, op, qty: l.qty, unit: l.unit };
    });
    return finish({ intent: 'order_edit', changes }, 0.85 + 0.1 * fuzzyQ);
  }
  if (ctx.orderDraftOpen && has(tokens, KW.undo) && !limitWord) return finish({ intent: 'undo' }, 0.95);

  // v1.3 credit limit: "Ramesh ki limit 2000", "Ramesh ki limit hatao" (0 = no limit)
  if (limitWord && party) {
    if (nums.length && nums[0].n! >= 0) return finish({ intent: 'limit_set', party: pRef!, limit: nums[0].n! }, 0.85 + 0.1 * fuzzyQ);
    if (has(tokens, KW.undo) || has(tokens, KW.orderRemove)) return finish({ intent: 'limit_set', party: pRef!, limit: 0 }, 0.85 + 0.1 * fuzzyQ);
  }
  // v1.3 advice: "Diwali ke liye kya stock karu?", "Ramesh ko aur udhaar du?" -> Gemini with this shop's data ("Salah")
  const adviceAsked = ask || (!nums.length && KW.adviceEnd.has(tokens[tokens.length - 1].t));
  if (adviceAsked && has(tokens, KW.advice) && !has(tokens, KW.reminder)) return finish({ intent: 'advice', text: raw, ...(pRef && !pRef.isNew ? { about: pRef } : {}) }, 1);
  // v1.3 data questions, answered from the shop's own data (no AI)
  if ((ask || has(tokens, KW.who)) && has(tokens, KW.most) && (has(tokens, KW.due) || has(tokens, KW.who)) && !lines.length)
    return finish({ intent: 'query_data', question: 'top_debtor' }, 0.95);
  const why = tokens.some(t => ['kyu', 'kyun', 'kyon', 'kem', 'why'].includes(t.t));   // "bhav kem vadhyo?" is not our rate
  if (ask && !why && lines.length === 1 && !party && !nums.length && (has(tokens, KW.price) || tokens.some((t, i) => KW.ask.has(t.t) && ['ki', 'ka', 'ke', 'nu', 'no', 'ni'].includes(tokens[i + 1]?.t ?? ''))))
    return finish({ intent: 'query_data', question: 'price', subject: lines[0].item }, 0.9 + 0.05 * fuzzyQ);
  if (ask && has(tokens, KW.bought) && !party && !lines.length && !nums.length)
    return finish({ intent: 'query_data', question: 'purchases', period: period() ?? 'today' }, 0.9);
  // "kitne suppliers ko dena hai" is a dues_total question too: the answer side is picked by asksPayables()
  const shopWide = has(tokens, KW.shopWide) || has(tokens, KW.suppliersWord);
  if (ask && has(tokens, KW.dues) && !party && !lines.length && !nums.length && !has(tokens, KW.sold) && !has(tokens, KW.pay))
    return finish({ intent: 'query_data', question: 'dues_total' }, 0.9);
  // a shop-wide word makes it a question about everyone, never about a customer called "Sare Logon"
  const tell = tokens.some(t => ['batao', 'bata', 'batana', 'batav', 'batavo', 'kaho', 'bolo', 'dikhao', 'tell', 'show', 'list'].includes(t.t));
  if ((ask || tell) && shopWide && has(tokens, KW.dues) && (!party || party.isNew) && !lines.length && !nums.length && !has(tokens, KW.sold))
    return finish({ intent: 'query_data', question: 'dues_total' }, 0.9);

  // question: balance
  if (ask && has(tokens, KW.due) && party) return finish({ intent: 'query_balance', party: pRef! }, 0.75 + 0.2 * fuzzyQ);
  // question: summary (requires a summary word so "Aaj barish hogi kya?" goes to L3 chat)
  const anyNum = tokens.some(t => t.n !== undefined) || tokens.some(t => t.t === 'do' || t.t === 'be');
  if (has(tokens, KW.today) && has(tokens, KW.summary) && !has(tokens, KW.price) && !party && (!lines.length || !anyNum)) {
    return finish({ intent: 'query_summary', period: period() ?? 'today' }, 0.9);
  }
  if (tokens.some(t => t.t === 'summary' || t.t === 'hisab') && !party) return finish({ intent: 'query_summary', period: period() ?? 'today' }, 0.85);
  // reminder
  if (has(tokens, KW.reminder) && party) return finish({ intent: 'reminder', party: pRef! }, 0.8 + 0.15 * fuzzyQ);
  // stock signal: "Maggi khatam"; an unknown item becomes a new item (asks "pakka?")
  if (has(tokens, KW.stock)) {
    if (lines.length) return finish({ intent: 'stock_signal', item: lines[0].item }, 0.8 + 0.15 * fuzzyQ);
    const wordTokens = tokens.filter((t, i) => isWordy(t) && !used.has(i));
    if (wordTokens.length && wordTokens.length <= 3) {
      const display = wordTokens.map(t => t.orig ?? t.t).join(' ');
      const heard = wordTokens.map(t => t.t).join(' ');
      return finish({ intent: 'stock_signal', item: { name: title(display), isNew: true, heard } }, 0.8);
    }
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
  const negated = tokens.some(t => NEGATION.has(t.t));
  const settling = has(tokens, KW.settle) && !lines.length && !negated;
  const udhaarSaid = (amountless.includes('udhaar') || explicit.some(s => s.method === 'udhaar')) && !settling;
  // "Kamla aunty ka 100 aa gaya": money in from a customer ("aaya" alone with a supplier is a purchase, above)
  const cameIn = !supplier && !lines.length && !negated && tokens.some((t, i) => (t.t === 'a' && ['gaya', 'gya', 'gayi', 'gai'].includes(tokens[i + 1]?.t ?? '')) || ['aya', 'agaya', 'agya'].includes(t.t));
  if (party && !lines.length && !udhaarSaid && (payWord || settling || cameIn || explicit.length || amountless.length) && (free.length || explicit.length)) {
    // "Ramesh ne 500 diye kya?" asks whether he paid: answer with the balance, save nothing
    if (strongAsk && !party.isNew) return finish({ intent: 'query_balance', party: pRef! }, 0.9);
    const amount = free.length ? free[0] : sum(explicit.map(s => s.amount));
    const incoming = direction(postp, from, TO, supplier, has(tokens, KW.payIn) || (settling && !supplier) || cameIn) === 'in';
    // paying back udhaar is cash unless a method was said ("khata" / "udhaar" is what is being paid, not how)
    const splits = settle(amount, explicit.filter(s => s.method !== 'udhaar'), amountless.filter(m => m !== 'udhaar'), 'cash');
    const conf = 0.8 + 0.15 * fuzzyQ - (party.isNew ? 0.05 : 0);
    return incoming
      ? finish({ intent: 'payment_in', party: pRef!, amount, splits: splits.splits }, conf - (splits.ok ? 0 : 0.2))
      : finish({ intent: 'payment_out', party: pRef!, amount, splits: splits.splits }, conf);
  }
  // "Ramesh ne paise nahi diye", "kal Ramesh 500 dega", "Suresh did not pay today": no entry; their balance instead
  const futureSaid = tokens.some(t => FUTURE_WORDS.has(t.t)) && (payWord || tokens.some(t => ['de', 'dega', 'degi', 'denge', 'pay'].includes(t.t)) || has(tokens, KW.settle));
  if (party && !party.isNew && !lines.length && ((negated && (payWord || settling || has(tokens, KW.purchase) || tokens.some(t => t.t === 'pay'))) || futureSaid))
    return finish({ intent: 'query_balance', party: pRef! }, 0.9);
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

/**
 * The shop's parties whose names sound most like `heard` ("Ramu" -> Ramesh Patel, Kamla Devi), best first.
 * Used to offer name buttons when a name is in no khata, instead of a bare "nahi mila".
 */
export function closestParties(heard: string, mem: ShopMemory, n = 2, type?: 'customer' | 'supplier'): ShopParty[] {
  const q = fold(transliterate(heard.trim().toLowerCase())).replace(/\b(bhai|ben|ji|aunty|uncle|seth|sheth)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return [];
  const sim = (a: string, b: string) => 1 - editDistance(a, b) / Math.max(a.length, b.length, 1);
  return mem.parties
    .filter(p => !type || p.type === type)
    .map(p => {
      const keys = [p.name, ...(p.aliases ?? []), p.name.split(/\s+/)[0]].map(k => fold(k.toLowerCase()));
      return { p, score: Math.max(...keys.map(k => sim(q, k))) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map(x => x.p);
}
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}

/**
 * A dues question about what the SHOP owes ("kitne suppliers ko dena hai", "sabko kitna dena hai") rather than what
 * customers owe it. The contract keeps one question, dues_total; the API answers it with answerPayablesTotal() when true.
 */
export function asksPayables(raw: string): boolean {
  const tokens = normalize(raw).tokens;
  if (has(tokens, KW.suppliersWord)) return true;
  return has(tokens, KW.shopWide) && tokens.some(t => t.t === 'dena' || t.t === 'devana') && !tokens.some(t => ['lena', 'levana', 'udhar', 'udhari'].includes(t.t));
}

/** A learned fact still describes the final action (a party/line may have been dropped or re-priced). */
function stillApplies(u: LearnedUse, a: Action): boolean {
  if (u.field === 'party') return 'party' in a && a.party?.id === u.value;
  const lines: { item: ItemRef; unit?: string; amount?: number }[] = 'items' in a ? a.items : 'item' in a ? [{ item: a.item, unit: 'unit' in a ? a.unit : undefined }] : [];
  const l = lines[u.index ?? -1];
  if (!l) return false;
  if (u.field === 'item') return l.item.id === u.value;
  if (u.field === 'unit') return l.unit === u.value;
  if (u.field === 'amount') return l.amount !== undefined;
  return false;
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
