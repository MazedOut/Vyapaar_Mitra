// OWNER: Tirth (apps/web). Core loop: text -> apps/api /message (L1 core -> L2 Gemma -> L3 Gemini -> validation -> data)
// -> card / answer / "pakka?". Never waits for animation or sound.
import { cardText, undoEnvelope, type CardEdits, type DaySummary, type Envelope, type ShopMemory } from '@vyapaar/core';
import type { FixInput, FixResponse, MessageApiResponse } from '@vyapaar/api-client';
import { sound } from '../../audio/sound';
import { api, data, SHOP_ID, USER_ID } from '../../config';
import { STRINGS } from '../../i18n/strings';
import { engineStore, type EngineMsg, type NameOption } from './store';
import { dropQueuedFix, queueFix, queuedFixes } from '../learning/cache';

let activeLangGetter: () => keyof typeof STRINGS = () => 'hinglish';
let activeToastSender: ((text: string) => void) | null = null;

export function bindEngineStrings(getter: () => keyof typeof STRINGS): void {
  activeLangGetter = getter;
}

export function bindEngineToast(sender: (text: string) => void): void {
  activeToastSender = sender;
}

const strings = () => STRINGS[activeLangGetter()];

let orbTimer: number | null = null;
function setOrbTransient(next: 'idle' | 'success' | 'error', holdMs = 1050): void {
  if (orbTimer !== null) window.clearTimeout(orbTimer);
  engineStore.set({ orbState: next });
  if (next === 'idle' || holdMs <= 0) {
    orbTimer = null;
    return;
  }
  orbTimer = window.setTimeout(() => {
    if (engineStore.get().orbState === next) engineStore.set({ orbState: 'idle' });
    orbTimer = null;
  }, holdMs);
}

const SAVED = new Set(['sale', 'payment_in', 'purchase', 'payment_out']);
// Saved without a money entry (price_history / stock_events). They still get a confirmation card (FR-7);
// the server can undo them (its audit log), and says so in `undone`.
const SAVED_NO_TX = new Set(['price_set', 'stock_signal']);
const DATA_CHANGING = new Set(['price_set', 'stock_signal']);
const READ_ONLY = new Set(['query_balance', 'query_summary', 'reminder']);

// Track server-assigned entry ids and snapshots so undo detection never parses reply text.
const serverEntryIds = new Map<string, string>();
let lastSummary: DaySummary | undefined;

interface UndoSnapshot {
  summary?: DaySummary;
  memory?: ShopMemory;
}

function summarySig(s: DaySummary): string {
  return `${s.date}|${s.total}|${s.upi}|${s.cash}|${s.card}|${s.udhaarGiven}|${s.udhaarBack}|${s.entries}`;
}

function pricesSig(m: ShopMemory): string {
  return m.items.map((it) => `${it.id}:${it.sellPrice ?? ''}:${it.buyPrice ?? ''}`).join('|');
}

async function safeSummary(): Promise<DaySummary | undefined> {
  try {
    return await data.todaySummary();
  } catch {
    return undefined;
  }
}

async function safeMemory(): Promise<ShopMemory | undefined> {
  try {
    return await data.loadMemory();
  } catch {
    return undefined;
  }
}

async function refreshMemory(): Promise<ShopMemory | undefined> {
  const fresh = await safeMemory();
  if (fresh) engineStore.set({ memory: fresh });
  return fresh;
}

async function verifyUndo(before?: UndoSnapshot): Promise<{ undid: boolean; undidEntry: boolean }> {
  const prevSummary = before?.summary ?? lastSummary;
  const prevMemory = before?.memory ?? engineStore.get().memory;
  const msgs = engineStore.get().msgs;
  let latestConfirmId: string | undefined;
  let latestPartyId: string | undefined;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m.kind === 'confirm' && !m.undone) {
      latestConfirmId = m.id;
      const act = m.env?.action;
      if (act && 'party' in act && act.party?.id) latestPartyId = act.party.id;
      break;
    }
  }

  const serverEntryId = latestConfirmId ? serverEntryIds.get(latestConfirmId) : undefined;
  const [afterSummary, afterMemory, partyLedger] = await Promise.all([
    safeSummary(),
    safeMemory(),
    latestPartyId && serverEntryId ? data.ledger(latestPartyId, 20).catch(() => undefined) : Promise.resolve(undefined),
  ]);

  if (afterSummary) lastSummary = afterSummary;
  if (afterMemory) engineStore.set({ memory: afterMemory });

  const ledgerUndone = Boolean(
    serverEntryId && partyLedger?.some((entry) => entry.id === serverEntryId && entry.status === 'undone'),
  );
  const summaryChanged = Boolean(prevSummary && afterSummary && summarySig(prevSummary) !== summarySig(afterSummary));
  const pricesChanged = Boolean(prevMemory && afterMemory && pricesSig(prevMemory) !== pricesSig(afterMemory));

  if (ledgerUndone || summaryChanged) return { undid: true, undidEntry: true };
  if (pricesChanged) return { undid: true, undidEntry: false };
  return { undid: false, undidEntry: false };
}

export async function loadShopMemory(): Promise<void> {
  engineStore.set({ memoryLoading: true, memoryError: false });
  try {
    const [memory, summary] = await Promise.all([data.loadMemory(), safeSummary()]);
    if (summary) lastSummary = summary;
    engineStore.set({ memory, memoryLoading: false, memoryError: false });
    void flushFixOutbox(); // card fixes made offline
  } catch {
    engineStore.set({ memoryLoading: false, memoryError: true });
  }
}

export function requestUndo(): void {
  const { memory, busy, pending } = engineStore.get();
  if (!memory || busy || pending) return;
  engineStore.set({ pending: undoEnvelope(memory), pendingMs: undefined, pendingId: undefined, pendingOptions: undefined });
}

export function cancelPending(): void {
  const { pending, pendingId } = engineStore.get();
  if (!pending && !pendingId) return;
  const s = strings();
  engineStore.set({ pending: undefined, pendingMs: undefined, pendingId: undefined, pendingOptions: undefined, orbState: 'idle' });
  engineStore.push({ kind: 'note', text: s.cancelledNote });
}

/** Tap a suggested customer button from "Kya aapka matlab A ya B hai?" or a "pakka?" sheet. */
export async function pickNameOption(option: NameOption): Promise<void> {
  if (engineStore.get().busy) return;
  const { pending, pendingId } = engineStore.get();
  if (pending || pendingId) {
    engineStore.set({ pending: undefined, pendingMs: undefined, pendingId: undefined, pendingOptions: undefined, orbState: 'idle' });
  }
  await processInput(option.text, 'text');
}

/** Turn one server reply into a card, an answer, or a "pakka?" sheet. */
async function showResponse(res: MessageApiResponse, ms?: number, undoBefore?: UndoSnapshot): Promise<void> {
  const env = res.envelope;
  const a = env.action;
  const took = ms ?? Math.round(res.latencyMs);

  if (res.cancelled) {
    engineStore.push({ kind: 'note', text: res.reply, env, ms: took });
    setOrbTransient('idle', 0);
    return;
  }

  if (res.blocked) {
    engineStore.push({ kind: 'note', text: res.reply, env, ms: took });
    sound.play('error');
    setOrbTransient('error');
    return;
  }

  if (res.needsConfirmation && res.confirmationId) {
    engineStore.set({ pending: env, pendingMs: took, pendingId: res.confirmationId, pendingOptions: res.options, orbState: 'idle' });
    return;
  }

  if (res.saved && SAVED.has(a.intent)) {
    if ('party' in a && a.party && !a.party.id) await refreshMemory(); // a new party was just created
    if (a.intent === 'payment_in') engineStore.triggerBurst();
    const hasUdhaar = 'splits' in a && a.splits.some((sp) => sp.method === 'udhaar' && sp.amount > 0);
    const msg = engineStore.push({ kind: 'confirm', text: cardText(env), env, savedAt: Date.now(), ms: took });
    if (res.saved.id) serverEntryIds.set(msg.id, res.saved.id);
    activeToastSender?.(res.reply || cardText(env));
    engineStore.bumpData();
    void safeSummary().then((sum) => {
      if (sum) lastSummary = sum;
    });
    setOrbTransient('success');
    if (a.intent === 'payment_in') sound.play('moneyIn');
    else if (hasUdhaar) sound.play('udhaar');
    else sound.play('success');
    return;
  }

  if (SAVED_NO_TX.has(a.intent) && res.auditId) {
    if (a.intent === 'price_set') await refreshMemory();
    engineStore.push({ kind: 'confirm', text: cardText(env), env, savedAt: Date.now(), ms: took });
    engineStore.bumpData();
    setOrbTransient('success');
    sound.play('success');
    return;
  }

  if (a.intent === 'undo') {
    // Prefer the server's structured answer; fall back to comparing snapshots (older servers).
    let result: { undid: boolean; undidEntry: boolean };
    if (res.undone) {
      await refreshMemory(); // a price undo changes item rates
      result = { undid: true, undidEntry: true };
    } else {
      result = await verifyUndo(undoBefore);
    }
    const { undid, undidEntry } = result;
    if (undid) {
      if (undidEntry) engineStore.markLatestUndone();
      engineStore.bumpData();
      sound.play('undo');
      setOrbTransient('success');
    } else {
      setOrbTransient('idle', 0);
    }
    engineStore.push({ kind: undid ? 'answer' : 'note', text: res.reply, env, ms: took });
    if (undid) activeToastSender?.(res.reply);
    return;
  }

  if (DATA_CHANGING.has(a.intent)) {
    if (a.intent === 'price_set') await refreshMemory();
    engineStore.bumpData();
  }

  engineStore.push({ kind: 'answer', text: res.reply, env, ms: took, links: res.links, label: res.label, isAdvice: res.isAdvice, options: res.options });
  if (READ_ONLY.has(a.intent)) {
    sound.play('success');
    setOrbTransient('success');
  } else {
    setOrbTransient('idle', 0);
  }
}

function language() {
  return activeLangGetter();
}

export async function processInput(raw: string, source: 'voice' | 'text' = 'text'): Promise<void> {
  const text = raw.trim();
  const s = strings();
  if (!text || engineStore.get().busy) return;

  engineStore.set({ busy: true });
  engineStore.push({ kind: 'user', text });
  engineStore.set({ orbState: 'thinking' });
  const t0 = performance.now();
  const slow = window.setTimeout(() => sound.play('thinking'), 400); // only when L2/L3 is taking a while

  try {
    const res = await api.sendMessage({ shopId: SHOP_ID, userId: USER_ID, text, language: language(), source });
    window.clearTimeout(slow);
    await showResponse(res, Math.max(0, Math.round(performance.now() - t0)));
  } catch (e) {
    window.clearTimeout(slow);
    engineStore.push({ kind: 'error', text: netErrorText(e, s.engineFailed, s) });
    sound.play('error');
    setOrbTransient('error');
  } finally {
    engineStore.set({ busy: false });
  }
}

/** Called after "Haan / pakka" (PakkaSheet) or for the Undo button's confirmation. */
export async function commitEnvelope(env: Envelope, ms?: number): Promise<void> {
  if (engineStore.get().busy) return;
  engineStore.set({ busy: true });
  try {
    await commitEnvelopeInternal(env, ms);
  } finally {
    engineStore.set({ busy: false });
  }
}

async function commitEnvelopeInternal(env: Envelope, ms?: number): Promise<void> {
  const s = strings();
  const confirmationId = engineStore.get().pendingId;
  engineStore.set({ pendingId: undefined, pendingOptions: undefined });

  try {
    if (env.action.intent === 'undo' && !confirmationId) {
      const undoBefore: UndoSnapshot = {
        summary: (await safeSummary()) ?? lastSummary,
        memory: engineStore.get().memory,
      };
      const res = await api.undo({ shopId: SHOP_ID, userId: USER_ID });
      await showResponse(
        {
          reply: res.reply,
          undone: res.undone,
          action: env.action,
          envelope: env,
          needsConfirmation: false,
          layerUsed: res.layerUsed,
          latencyMs: res.latencyMs,
        },
        ms,
        undoBefore,
      );
      return;
    }

    const undoBefore: UndoSnapshot | undefined =
      env.action.intent === 'undo'
        ? { summary: (await safeSummary()) ?? lastSummary, memory: engineStore.get().memory }
        : undefined;
    const res = await api.confirmAction({
      shopId: SHOP_ID,
      userId: USER_ID,
      language: language(),
      ...(confirmationId ? { confirmationId } : { envelope: env }),
    });
    await showResponse(res, ms, undoBefore);
  } catch (e) {
    engineStore.push({ kind: 'error', text: netErrorText(e, s.saveFailed, s), env, ms });
    sound.play('error');
    setOrbTransient('error');
  }
}

// ---------- fixing a card: the shop's language is learned from these (v1.2, learning task) ----------

const isTimeout = (e: unknown) => (e as Error)?.name === 'TimeoutError';
const isOffline = (e: unknown) => e instanceof TypeError || isTimeout(e);
const netErrorText = (e: unknown, fallback: string, s: ReturnType<typeof strings>) =>
  isTimeout(e) ? s.serverTimeout : e instanceof TypeError ? s.serverDown : fallback;

/** A saved money card can be fixed: its server entry id is known and it is not undone. */
export function canFixCard(msg: EngineMsg): boolean {
  return msg.kind === 'confirm' && !msg.undone && !!msg.env && SAVED.has(msg.env.action.intent) && serverEntryIds.has(msg.id);
}

/**
 * A money entry saved outside the chat (bill scan): the same card as a spoken entry, with Undo, "Badlo",
 * "Sikh liya ✓" and one-tap hints, because its server entry id is registered here.
 */
export function showSavedCard(env: Envelope, savedId: string | undefined, text: string, ms?: number): EngineMsg {
  const msg = engineStore.push({ kind: 'confirm', text, env, savedAt: Date.now(), ms });
  if (savedId) serverEntryIds.set(msg.id, savedId);
  engineStore.bumpData();
  void safeSummary().then((sum) => {
    if (sum) lastSummary = sum;
  });
  setOrbTransient('success');
  sound.play('success');
  return msg;
}

async function afterFix(res: FixResponse, replacedMsgId?: string): Promise<void> {
  if (replacedMsgId) engineStore.markUndone(replacedMsgId);
  await refreshMemory();
  await showResponse(res);                                   // the corrected entry, as a new card (with Undo)
  // Home shows only the latest reply: put what was learned on that card, not in a note that would hide it
  const last = engineStore.get().msgs.at(-1);
  if (last?.kind === 'confirm') {
    engineStore.set({ msgs: engineStore.get().msgs.map((m) => (m.id === last.id ? { ...m, text: res.reply } : m)) });
  } else {
    engineStore.push({ kind: 'note', text: res.reply, env: res.envelope });
  }
}

/** The owner changed fields on a saved card: the server undoes that entry, saves the fixed one and learns. */
export async function fixCard(msg: EngineMsg, edits: CardEdits): Promise<boolean> {
  const savedId = serverEntryIds.get(msg.id);
  if (!msg.env || !savedId || engineStore.get().busy) return false;
  const s = strings();
  const input: FixInput = { shopId: SHOP_ID, userId: USER_ID, wrong: msg.env, edits, savedId, language: language() };
  engineStore.set({ busy: true });
  try {
    await afterFix(await api.fix(input), msg.id);
    return true;
  } catch (e) {
    if (isOffline(e)) {
      await queueFix(input);
      engineStore.push({ kind: 'note', text: s.fixQueued });
      return true;
    }
    engineStore.push({ kind: 'error', text: s.fixFailed((e as Error).message) });
    sound.play('error');
    return false;
  } finally {
    engineStore.set({ busy: false });
  }
}

/** The owner changed fields on the "pakka?" sheet: the edited entry replaces the pending one. */
export async function fixPending(edits: CardEdits): Promise<boolean> {
  const { pending, pendingId, busy } = engineStore.get();
  if (!pending || busy) return false;
  const s = strings();
  engineStore.set({ busy: true });
  try {
    const res = await api.fix({ shopId: SHOP_ID, userId: USER_ID, wrong: pending, edits, confirmationId: pendingId, language: language() });
    engineStore.set({ pending: undefined, pendingMs: undefined, pendingId: undefined, pendingOptions: undefined });
    await afterFix(res);
    return true;
  } catch (e) {
    engineStore.push({ kind: 'error', text: netErrorText(e, s.fixFailed((e as Error).message), s) });
    sound.play('error');
    return false;
  } finally {
    engineStore.set({ busy: false });
  }
}

/** Send card fixes that were made offline (IndexedDB outbox). */
let flushing = false;
export async function flushFixOutbox(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    let sent = 0;
    for (const q of await queuedFixes()) {
      try {
        await api.fix(q.input);
        sent++;
        await dropQueuedFix(q.key);
      } catch (e) {
        if (isOffline(e)) break;                              // still offline: keep the rest for later
        await dropQueuedFix(q.key);                           // the server refused it: do not retry forever
        engineStore.push({ kind: 'error', text: strings().fixFailed((e as Error).message) });
      }
    }
    if (sent) {
      engineStore.push({ kind: 'note', text: strings().fixSynced(sent) });
      engineStore.bumpData();
      void refreshMemory();
    }
  } finally {
    flushing = false;
  }
}
if (typeof window !== 'undefined') window.addEventListener('online', () => void flushFixOutbox());

export function useEngine() {
  return { processInput, commitEnvelope, requestUndo, cancelPending, pickNameOption, loadShopMemory, fixCard, fixPending };
}
