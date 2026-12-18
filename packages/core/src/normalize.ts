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

const NUMBER_WORDS: Record<string, number> = {
  ek: 1, tin: 3, char: 4, panch: 5, pach: 5, chh: 6, sat: 7, ath: 8, nau: 9, das: 10,
  gyarah: 11, barah: 12, pandrah: 15, bis: 20, pachis: 25, tis: 30, chalis: 40, pachas: 50,
  sau: 100, hazar: 1000, hajar: 1000, lakh: 100000, lak: 100000,
  dedh: 1.5, dodh: 1.5, dhai: 2.5, adha: 0.5, adhi: 0.5, pav: 0.25, // pav = quarter
};
const MULTIPLIERS = new Set([100, 1000, 100000]);

const UNIT_WORDS: Record<string, string> = {
  kilo: 'kg', kg: 'kg', kgs: 'kg', kilogram: 'kg',
  gram: 'g', gm: 'g', grams: 'g', g: 'g',
  litre: 'l', liter: 'l', ltr: 'l', l: 'l', litar: 'l',
  ml: 'ml', mili: 'ml',
  packet: 'pkt', paket: 'pkt', pkt: 'pkt', pack: 'pkt', pakit: 'pkt',
  piece: 'pc', pc: 'pc', pcs: 'pc', nag: 'pc', ped: 'pc',
  peti: 'peti', box: 'peti', bori: 'bori', bag: 'bori', dozen: 'dozen', darjan: 'dozen',
};
export const UNIT_SET = new Set(Object.values(UNIT_WORDS));

export interface Token { t: string; n?: number; unit?: string; compound?: boolean }

/** Full normaliser: script -> Latin, fold, numbers, units. Returns tokens. */
export function normalize(raw: string): { text: string; tokens: Token[] } {
  let s = transliterate(raw);
  s = s.replace(/[૦-૯]/g, d => String(d.charCodeAt(0) - 0x0ae6));
  s = s.replace(/(\d),(\d)/g, '$1$2');                   // 15,000 -> 15000
  s = s.replace(/₹\s*/g, ' ').replace(/\brs\.?\s*/gi, ' ');
  s = s.replace(/(\d+(?:\.\d+)?)\s*k\b/gi, (_, n) => String(Number(n) * 1000)); // 15k
  s = s.replace(/(\d)([a-z])/gi, '$1 $2');              // 2kg -> 2 kg
  s = s.replace(/[^\p{L}\p{N}.\s']/gu, ' ').replace(/\.(?!\d)/g, ' ');
  const words = fold(s).split(/\s+/).filter(Boolean);

  const tokens: Token[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = words[i + 1];
    let n: number | undefined;
    if (/^\d+(\.\d+)?$/.test(w)) n = Number(w);
    else if (w in NUMBER_WORDS) n = NUMBER_WORDS[w];
    // "do" means 2 only before a unit or multiplier ("do kilo", "do sau"), else it is "give"
    else if (w === 'do' && next && (next in UNIT_WORDS || NUMBER_WORDS[next] >= 100)) n = 2;
    else if (w === 'be' && next && (next in UNIT_WORDS || NUMBER_WORDS[next] >= 100)) n = 2; // Gujarati 2
    if (n !== undefined) {
      const prev = tokens[tokens.length - 1];
      if (prev?.n !== undefined && MULTIPLIERS.has(n)) { prev.n = prev.n * n; prev.t = String(prev.n); prev.compound = true; continue; } // dhai sau
      if (prev?.compound && prev.n !== undefined && n < 1000 && n < prev.n) { if (next && NUMBER_WORDS[next] === 100) { n *= 100; i++; } prev.n += n; prev.t = String(prev.n); prev.compound = false; continue; } // do hazar paanch sau
      tokens.push({ t: String(n), n });
      continue;
    }
    if (w in UNIT_WORDS) { tokens.push({ t: UNIT_WORDS[w], unit: UNIT_WORDS[w] }); continue; }
    tokens.push({ t: w });
  }
  return { text: tokens.map(t => t.t).join(' '), tokens };
}
