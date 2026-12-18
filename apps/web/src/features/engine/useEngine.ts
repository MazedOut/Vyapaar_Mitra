// OWNER: Tirth (apps/web). Core loop: text -> apps/api /message (L1 core -> L2 Gemma -> L3 Gemini -> validation -> data)
// -> card / answer / "pakka?". Never waits for animation or sound.
import { cardText, undoEnvelope, type Envelope } from '@vyapaar/core';
import type { MessageApiResponse } from '@vyapaar/api-client';
import { sound } from '../../audio/sound';
import { api, data, SHOP_ID, USER_ID } from '../../config';
import { STRINGS } from '../../i18n/strings';
import { engineStore } from './store';

let activeLangGetter: () => keyof typeof STRINGS = () => 'hinglish';

export function bindEngineStrings(getter: () => keyof typeof STRINGS): void {
  activeLangGetter = getter;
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

export async function loadShopMemory(): Promise<void> {
  engineStore.set({ memoryLoading: true, memoryError: false });
  try {
    const memory = await data.loadMemory();
    engineStore.set({ memory, memoryLoading: false, memoryError: false });
  } catch {
    engineStore.set({ memoryLoading: false, memoryError: true });
  }
}

export function requestUndo(): void {
  const memory = engineStore.get().memory;
  if (!memory) return;
  engineStore.set({ pending: undoEnvelope(memory), pendingMs: undefined, pendingId: undefined });
}

const SAVED = new Set(['sale', 'payment_in', 'purchase', 'payment_out']);
const DATA_CHANGING = new Set(['price_set', 'stock_signal']);

async function refreshMemory(): Promise<void> {
  try {
    engineStore.set({ memory: await data.loadMemory() });
  } catch {
    // Keep the current snapshot on a transient failure.
  }
}

/** Turn one server reply into a card, an answer, or a "pakka?" sheet. */
async function showResponse(res: MessageApiResponse, ms?: number): Promise<void> {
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
    engineStore.set({ pending: env, pendingMs: took, pendingId: res.confirmationId, orbState: 'idle' });
    return;
  }

  if (res.saved && SAVED.has(a.intent)) {
    if ('party' in a && a.party && !a.party.id) await refreshMemory(); // a new party was just created
    if (a.intent === 'payment_in') engineStore.triggerBurst();
    const hasUdhaar = 'splits' in a && a.splits.some((sp) => sp.method === 'udhaar' && sp.amount > 0);
    engineStore.push({ kind: 'confirm', text: cardText(env), env, savedAt: Date.now(), ms: took });
    engineStore.bumpData();
    setOrbTransient('success');
    if (a.intent === 'payment_in') sound.play('moneyIn');
    else if (hasUdhaar) sound.play('udhaar');
    else sound.play('success');
    return;
  }

  if (a.intent === 'undo') {
    const undid = !/koi active entry nahi/i.test(res.reply);
    // The server undoes the latest action of any kind; only a money entry has a card to stamp "undone".
    const undidEntry = undid && !/reorder|price/i.test(res.reply);
    if (undid) {
      if (undidEntry) engineStore.markLatestUndone();
      else void refreshMemory();
      engineStore.bumpData();
      sound.play('undo');
      setOrbTransient('success');
    } else {
      setOrbTransient('idle', 0);
    }
    engineStore.push({ kind: undid ? 'answer' : 'note', text: res.reply, env, ms: took });
    return;
  }

  if (DATA_CHANGING.has(a.intent)) {
    if (a.intent === 'price_set') await refreshMemory();
    engineStore.bumpData();
  }

  engineStore.push({ kind: 'answer', text: res.reply, env, ms: took, links: res.links });
  sound.play('success');
  setOrbTransient(a.intent === 'chat' ? 'idle' : 'success', a.intent === 'chat' ? 0 : 1050);
}

function language() {
  return activeLangGetter();
}

export async function processInput(raw: string): Promise<void> {
  const text = raw.trim();
  const s = strings();
  if (!text) return;

  engineStore.push({ kind: 'user', text });
  engineStore.set({ orbState: 'thinking' });
  const t0 = performance.now();
  const slow = window.setTimeout(() => sound.play('thinking'), 400); // only when L2/L3 is taking a while

  try {
    const res = await api.sendMessage({ shopId: SHOP_ID, userId: USER_ID, text, language: language() });
    window.clearTimeout(slow);
    await showResponse(res, Math.max(0, Math.round(performance.now() - t0)));
  } catch (e) {
    window.clearTimeout(slow);
    const offline = e instanceof TypeError || (e as Error)?.name === 'TimeoutError';
    engineStore.push({ kind: 'error', text: offline ? s.serverDown : s.engineFailed });
    sound.play('error');
    setOrbTransient('error');
  }
}

/** Called after "Haan / pakka" (PakkaSheet) or for the Undo button's confirmation. */
export async function commitEnvelope(env: Envelope, ms?: number): Promise<void> {
  const s = strings();
  const confirmationId = engineStore.get().pendingId;
  engineStore.set({ pendingId: undefined });

  try {
    if (env.action.intent === 'undo' && !confirmationId) {
      const res = await api.undo({ shopId: SHOP_ID, userId: USER_ID });
      await showResponse({
        reply: res.reply,
        action: env.action,
        envelope: env,
        needsConfirmation: false,
        layerUsed: res.layerUsed,
        latencyMs: res.latencyMs,
      });
      return;
    }
    const res = await api.confirmAction({
      shopId: SHOP_ID,
      userId: USER_ID,
      language: language(),
      ...(confirmationId ? { confirmationId } : { envelope: env }),
    });
    await showResponse(res, ms);
  } catch (e) {
    const offline = e instanceof TypeError || (e as Error)?.name === 'TimeoutError';
    engineStore.push({ kind: 'error', text: offline ? s.serverDown : s.saveFailed, env, ms });
    sound.play('error');
    setOrbTransient('error');
  }
}

export function useEngine() {
  return { processInput, commitEnvelope, requestUndo, loadShopMemory };
}
