// OWNER: Yash (packages/core). Others: read-only.
// Step 1 of the pipeline: turn whatever the mic gave us (Latin Hinglish, Devanagari, Gujarati script)
// into one folded Latin form the rules can read.
//   "रमेश को दो किलो चीनी उधार" -> "ramesh ko 2 kg chini udhar"

const DEV_START = 0x0900, GUJ_START = 0x0a80;

const CONS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
};
const NUKTA: Record<string, string> = { 'क': 'q', 'ख': 'kh', 'ग': 'g', 'ज': 'z', 'ड': 'r', 'ढ': 'rh', 'फ': 'f' };
const VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऋ': 'ri', 'ऑ': 'o', 'ऍ': 'e',
};
const MATRAS: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', 'ॅ': 'e', 'ॉ': 'o',
};
const VIRAMA = '्', NUKTA_SIGN = '़';

/** Gujarati script is laid out like Devanagari, 0x180 code points later. */
function gujaratiToDevanagari(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    out += c >= GUJ_START && c <= GUJ_START + 0x7f ? String.fromCodePoint(c - GUJ_START + DEV_START) : ch;
  }
  return out;
}

/** Rough Devanagari -> Latin, with simple schwa deletion. Good enough for keyword and fuzzy matching. */
export function transliterate(input: string): string {
  const s = gujaratiToDevanagari(input).normalize('NFC');
  const chars = [...s];
  let out = '';
  const isCons = (c?: string) => !!c && c in CONS;
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i];
    if (isCons(c)) {
      let latin = CONS[c];
      let j = i + 1;
      if (chars[j] === NUKTA_SIGN) { latin = NUKTA[c] ?? latin; j++; }
      const next = chars[j];
      if (next && next in MATRAS) { out += latin + MATRAS[next]; i = j; continue; }
      if (next === VIRAMA) { out += latin; i = j; continue; }
      // inherent 'a': drop at word end, and in V-C-CV patterns (kitna, kamla)
      const wordEnd = !next || !/[\u0900-\u097F]/.test(next) || next === ' ';
      const prev = out.slice(-1);
      const prevIsVowel = /[aeiou]/.test(prev);
      const nextHasVowel = isCons(next) && (chars[j + 1] in MATRAS);
      const atWordStart = i === 0 || !/[\u0900-\u097F]/.test(chars[i - 1]);
      if (wordEnd) out += latin;
      else if (!atWordStart && prevIsVowel && nextHasVowel) out += latin;
      else out += latin + 'a';
      i = j - 1;
      continue;
    }
    if (c in VOWELS) { out += VOWELS[c]; continue; }
    if (c === 'ं' || c === 'ँ') { out += 'n'; continue; }
    if (c === 'ः') { out += 'h'; continue; }
    if (c === '।' || c === '॥') { out += ' '; continue; }
    const code = c.codePointAt(0)!;
    if (code >= 0x0966 && code <= 0x096f) { out += String(code - 0x0966); continue; } // Devanagari digits
    out += c;
  }
  return out;
}

/** Fold spelling variants so "cheeni"/"chini", "udhaar"/"udhar", "baaki"/"baki" compare equal. */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/aa+/g, 'a').replace(/ee+/g, 'i').replace(/ii+/g, 'i').replace(/oo+/g, 'u').replace(/uu+/g, 'u')
    .replace(/w/g, 'v').replace(/'/g, '')
    .replace(/([a-z])\1+/g, '$1');      // "maggi" -> "magi", "chhe" -> "che"
}

// Keys are written as people spell them and folded once below, so "pachaas"/"pachas" both hit.
// "do" (2), "be" (Gujarati 2) and "so" (Gujarati 100) are context-dependent and handled in normalize().
const NUMBER_WORDS: Record<string, number> = Object.fromEntries(Object.entries({
  ek: 1, teen: 3, tran: 3, char: 4, chaar: 4, paanch: 5, panch: 5, pach: 5, saat: 7, aath: 8, nau: 9, nav: 9, das: 10,
  gyarah: 11, agiyar: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15, pandar: 15, solah: 16, bees: 20, vees: 20,
  pachees: 25, pachis: 25, pachchees: 25, pachchis: 25, tris: 30,
  tees: 30, chalees: 40, chalis: 40, pachaas: 50, pachas: 50, sattar: 70, assi: 80,
  sau: 100, hazaar: 1000, hajaar: 1000, hazar: 1000, hajar: 1000, lakh: 100000, lac: 100000,
  dedh: 1.5, derh: 1.5, dodh: 1.5, dhai: 2.5, aadha: 0.5, aadhi: 0.5, adha: 0.5, sava: 1.25, pav: 0.25, // pav = quarter
}).map(([k, v]) => [fold(k), v]));
const MULTIPLIERS = new Set([100, 1000, 100000]);
/** Honorifics people glue to names: "Rameshbhai" -> "ramesh bhai", "Meenaben" -> "mina ben". */
const GLUED_HONORIFIC = /^([a-z]{3,})(bhai|ben)$/;

const UNIT_WORDS: Record<string, string> = Object.fromEntries(Object.entries({
  kilo: 'kg', kg: 'kg', kgs: 'kg', kilogram: 'kg',
  gram: 'g', gm: 'g', grams: 'g', g: 'g',
  litre: 'l', liter: 'l', ltr: 'l', l: 'l', litar: 'l',
  ml: 'ml', mili: 'ml',
  packet: 'pkt', paket: 'pkt', pkt: 'pkt', pack: 'pkt', pakit: 'pkt', peket: 'pkt', paiket: 'pkt',
  piece: 'pc', pc: 'pc', pcs: 'pc', nag: 'pc', ped: 'pc',
  peti: 'peti', box: 'peti', bori: 'bori', bag: 'bori', katta: 'bori', dozen: 'dozen', darjan: 'dozen',
}).map(([k, v]) => [fold(k), v]));  // keys folded like the input words
/** Pack sizes (TEAM_TASKS round 1): 1 bori = 50 kg, 1 peti = 24 pkt, 1 dozen = 12 pc. */
export const PACK_SIZES: Record<string, { qty: number; unit: string }> = {
  bori: { qty: 50, unit: 'kg' }, peti: { qty: 24, unit: 'pkt' }, dozen: { qty: 12, unit: 'pc' },
};
export const UNIT_SET = new Set(Object.values(UNIT_WORDS));

export interface Token { t: string; orig?: string; n?: number; unit?: string; compound?: boolean }

/** Full normaliser: script -> Latin, fold, numbers, units. Returns tokens. */
export function normalize(raw: string): { text: string; tokens: Token[] } {
  let s = transliterate(raw);
  s = s.replace(/[૦-૯]/g, d => String(d.charCodeAt(0) - 0x0ae6));
  s = s.replace(/(\d),(\d)/g, '$1$2');                   // 15,000 -> 15000
  s = s.replace(/₹\s*/g, ' ').replace(/\brs\.?\s*/gi, ' ');
  s = s.replace(/(\d+(?:\.\d+)?)\s*k\b/gi, (_, n) => String(Number(n) * 1000)); // 15k
  s = s.replace(/(\d)([a-z])/gi, '$1 $2');              // 2kg -> 2 kg
  s = s.replace(/[^\p{L}\p{N}.\s']/gu, ' ').replace(/\.(?!\d)/g, ' ');
  const pairs = s.split(/\s+/).filter(Boolean).flatMap(rawW => {
    const fw = fold(rawW);
    const m = GLUED_HONORIFIC.exec(fw);
    if (m) return [{ t: m[1], orig: m[1] }, { t: m[2], orig: m[2] }];
    if (fw === 'pasethi') return [{ t: 'pase', orig: 'pase' }, { t: 'thi', orig: 'thi' }];
    return [{ t: fw, orig: rawW.toLowerCase() }];
  });

  const tokens: Token[] = [];
  for (let i = 0; i < pairs.length; i++) {
    const { t: w, orig } = pairs[i];
    const next = pairs[i + 1]?.t;
    let n: number | undefined;
    if (/^\d+(\.\d+)?$/.test(w)) n = Number(w);
    else if (Object.hasOwn(NUMBER_WORDS, w)) n = NUMBER_WORDS[w];
    // "do" means 2 only before a unit or multiplier ("do kilo", "do sau"), else it is "give"
    else if (w === 'do' && next && (Object.hasOwn(UNIT_WORDS, next) || NUMBER_WORDS[next] >= 100)) n = 2;
    else if (w === 'be' && next && (Object.hasOwn(UNIT_WORDS, next) || NUMBER_WORDS[next] >= 100)) n = 2; // Gujarati 2
    else if (w === 'so' && tokens[tokens.length - 1]?.n !== undefined) n = 100;               // Gujarati "panch so" = 500
    if (n !== undefined) {
      const prev = tokens[tokens.length - 1];
      if (prev?.n !== undefined && MULTIPLIERS.has(n)) { prev.n = prev.n * n; prev.t = String(prev.n); prev.compound = true; continue; } // dhai sau
      if (prev?.compound && prev.n !== undefined && n < 1000 && n < prev.n) { if (next && NUMBER_WORDS[next] === 100) { n *= 100; i++; } prev.n += n; prev.t = String(prev.n); prev.compound = false; continue; } // do hazar paanch sau
      tokens.push({ t: String(n), n });
      continue;
    }
    if (Object.hasOwn(UNIT_WORDS, w)) { tokens.push({ t: UNIT_WORDS[w], unit: UNIT_WORDS[w] }); continue; }
    tokens.push({ t: w, ...(orig !== w ? { orig } : {}) });
  }
  return { text: tokens.map(t => t.t).join(' '), tokens };
}
