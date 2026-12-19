// OWNER: Yash (packages/core). Others: read-only.
// Spoken dates: "kal", "parson", "somvar", "15 tareekh" set the entry's date (Envelope.at). Never in the future:
// a shopkeeper records what already happened, so "kal" is yesterday and a weekday is the latest one up to today.
// Days are Indian days (IST). A past day is stored at 12:00 IST; today keeps the current time.
import { fold, type Token } from './normalize';

const IST_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const set = (words: string[]) => new Set(words.map(fold));

const YESTERDAY = set(['kal', 'kale', 'kalle', 'gaikal', 'gaikale', 'gaykal', 'yesterday']);
const DAY_BEFORE = set(['parson', 'parso', 'parsu', 'parsho', 'parmdivas', 'paramdivas', 'parme']);
// index = JS weekday (0 = Sunday). Hindi/Gujarati "-var"/"-vaar" names, Gujarati "-e" form ("somvare"), English.
const WEEKDAYS: Set<string>[] = [
  set(['ravivar', 'itvar', 'etvar', 'aitvar', 'sunday']),
  set(['somvar', 'monday']),
  set(['mangalvar', 'tuesday']),
  set(['budhvar', 'budhavar', 'wednesday']),
  set(['guruvar', 'brihaspativar', 'brihaspatvar', 'thursday']),
  set(['shukravar', 'sukravar', 'friday']),
  set(['shanivar', 'sanivar', 'saturday']),
];
const DATE_WORDS = set(['tarikh', 'tareekh', 'tarik', 'tariq', 'tarikhe', 'date']);
const LAST_WORDS = set(['pichle', 'pichla', 'pichli', 'last', 'gaye', 'gayi', 'gaya', 'gata', 'gate', 'bite', 'beete']);
const AFTER_WORDS = set(['ko', 'ke', 'e', 'na', 'ni', 'nu', 'din']);

/** The IST calendar day of a time, as UTC-midnight milliseconds (for day arithmetic). */
function istDay(d: Date): number {
  const ist = new Date(d.getTime() + IST_MS);
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
}
/** 12:00 IST on the day `daysAgo` days before `now` (today: `now` itself). */
export function daysAgo(now: Date, n: number): Date {
  if (n <= 0) return now;
  return new Date(istDay(now) - n * DAY_MS + 12 * 60 * 60 * 1000 - IST_MS);
}

function weekdayOf(t: string): number {
  const w = t.endsWith('e') && !WEEKDAYS.some(s => s.has(t)) ? t.slice(0, -1) : t;  // Gujarati "somvare"
  return WEEKDAYS.findIndex(s => s.has(w));
}

/** Days back to a day-of-month: this month if it has come, else last month (clamped to the month's length). */
function daysBackToDate(now: Date, dom: number): number | undefined {
  if (!Number.isInteger(dom) || dom < 1 || dom > 31) return;
  const today = new Date(istDay(now));
  let y = today.getUTCFullYear(), m = today.getUTCMonth();
  if (dom > today.getUTCDate()) { m -= 1; if (m < 0) { m = 11; y -= 1; } }
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const target = Date.UTC(y, m, Math.min(dom, last));
  return Math.round((today.getTime() - target) / DAY_MS);
}

export interface SpokenDate {
  tokens: Token[];        // the sentence without the date words
  at?: Date;              // the entry's time, when a date was said
  daysAgo?: number;
  said?: string;          // the words that set it, e.g. "15 tarikh"
}

/**
 * Find a spoken date in normalised tokens and remove it. Returns the tokens unchanged when none was said.
 * Only one date is taken (the first). "kal" always means yesterday (we never record the future).
 */
export function takeSpokenDate(tokens: Token[], now: Date = new Date()): SpokenDate {
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    let n: number | undefined;
    let start = i, end = i;
    if (t.n === undefined && YESTERDAY.has(t.t)) n = 1;
    else if (t.n === undefined && DAY_BEFORE.has(t.t)) n = 2;
    else if (t.n === undefined && weekdayOf(t.t) >= 0) {
      const today = new Date(istDay(now)).getUTCDay();
      n = (today - weekdayOf(t.t) + 7) % 7;
      if (i > 0 && LAST_WORDS.has(tokens[i - 1].t)) start = i - 1;
    } else if (t.n !== undefined && DATE_WORDS.has(tokens[i + 1]?.t ?? '')) {
      n = daysBackToDate(now, t.n);
      end = i + 1;
    } else if (t.n === undefined && DATE_WORDS.has(t.t) && tokens[i + 1]?.n !== undefined) {
      n = daysBackToDate(now, tokens[i + 1].n!);   // "tarikh 15", "date 15"
      end = i + 1;
    }
    if (n === undefined) continue;
    if (AFTER_WORDS.has(tokens[end + 1]?.t ?? '')) end += 1;     // "somvar ko", "15 tarikh ke din"
    if (tokens[end]?.t === 'ke' && tokens[end + 1]?.t === 'din') end += 1;
    const said = tokens.slice(start, end + 1).map(x => x.t).join(' ');
    return { tokens: [...tokens.slice(0, start), ...tokens.slice(end + 1)], at: daysAgo(now, n), daysAgo: n, said };
  }
  return { tokens };
}
