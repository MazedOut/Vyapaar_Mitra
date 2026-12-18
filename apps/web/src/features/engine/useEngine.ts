// OWNER: Tirth (apps/web). Core loop: understand() -> route -> save/answer/L3 (never waits for animation/sound).
import {
  cardText,
  isSaved,
  safetyCheck,
  understand,
  undoEnvelope,
  whatsappReminder,
  type Envelope,
} from '@vyapaar/core';
import { sound } from '../../audio/sound';
import { data, agent } from '../../config';
import { formatInr, STRINGS } from '../../i18n/strings';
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
  engineStore.set({ pending: undoEnvelope(memory) });
}

export async function processInput(raw: string): Promise<void> {
  const text = raw.trim();
  const memory = engineStore.get().memory;
  const s = strings();
  if (!text || !memory) return;

  engineStore.push({ kind: 'user', text });
  const t0 = performance.now();

  try {
    let env = understand(text, memory);

    // Enrich udhaar saves with live credit-limit check
    if (
      env.route === 'card' &&
      'party' in env.action &&
      env.action.party?.id &&
      'splits' in env.action &&
      env.action.splits.some((sp) => sp.method === 'udhaar' && sp.amount > 0)
    ) {
      try {
        const b = await data.balanceOf(env.action.party.id);
        env = safetyCheck(env, memory, { currentBalance: b.balance });
      } catch {
        // Proceed with baseline safety check when offline/unavailable.
      }
    }

    if (env.route === 'l3') {
      engineStore.set({ orbState: 'thinking' });
      sound.play('thinking');
      env = await agent.parseL3(text, memory);
      env = safetyCheck(env, memory);
    }

    const ms = Math.max(0, Math.round(performance.now() - t0));

    if (env.action.intent === 'chat') {
      engineStore.set({ orbState: 'thinking' });
      let summary;
      try {
        summary = await data.todaySummary();
      } catch {
        summary = undefined;
      }
      const reply = await agent.advice(text, summary);
      engineStore.push({ kind: 'answer', text: reply, env, ms });
      setOrbTransient('idle', 0);
      return;
    }

    if (env.needsConfirm) {
      engineStore.set({ pending: env, orbState: 'idle' });
      return;
    }

    await commitEnvelope(env, ms);
  } catch {
    engineStore.push({ kind: 'error', text: s.engineFailed });
    sound.play('error');
    setOrbTransient('error');
  }
}

export async function commitEnvelope(env: Envelope, ms?: number): Promise<void> {
  const s = strings();
  const memory = engineStore.get().memory;
  const a = env.action;

  try {
    if (a.intent === 'undo') {
      const result = await data.undoLast();
      if (result) {
        engineStore.markLatestUndone();
        engineStore.bumpData();
        engineStore.push({ kind: 'answer', text: s.undone, env, ms });
        sound.play('undo');
        setOrbTransient('success');
      } else {
        engineStore.push({ kind: 'note', text: s.nothingToUndo, env, ms });
        setOrbTransient('idle', 0);
      }
      return;
    }

    if (a.intent === 'query_balance') {
      if (!a.party.id) {
        engineStore.push({ kind: 'error', text: s.partyLookupFailed, env, ms });
        sound.play('error');
        setOrbTransient('error');
        return;
      }
      const b = await data.balanceOf(a.party.id);
      engineStore.push({ kind: 'answer', text: s.balanceReply(b.name, formatInr(b.balance)), env, ms });
      sound.play('success');
      setOrbTransient('success');
      return;
    }

    if (a.intent === 'query_summary') {
      const sum = await data.todaySummary();
      engineStore.push({
        kind: 'answer',
        text: s.summaryReply(
          formatInr(sum.total),
          formatInr(sum.upi),
          formatInr(sum.cash),
          formatInr(sum.udhaarGiven),
          formatInr(sum.udhaarBack),
        ),
        env,
        ms,
      });
      sound.play('success');
      setOrbTransient('success');
      return;
    }

    if (a.intent === 'reminder') {
      if (!a.party.id || !memory) {
        engineStore.push({ kind: 'error', text: s.partyLookupFailed, env, ms });
        sound.play('error');
        setOrbTransient('error');
        return;
      }
      const b = await data.balanceOf(a.party.id);
      if (b.balance <= 0) {
        engineStore.push({ kind: 'note', text: s.reminderNoDue(b.name), env, ms });
        setOrbTransient('idle', 0);
        return;
      }
      if (!b.phone) {
        engineStore.push({ kind: 'note', text: s.reminderNoPhone(b.name), env, ms });
        setOrbTransient('idle', 0);
        return;
      }
      engineStore.push({
        kind: 'answer',
        text: s.reminderReply(b.name, formatInr(b.balance)),
        env,
        ms,
        link: whatsappReminder(memory, b.name, b.phone, b.balance),
      });
      sound.play('success');
      setOrbTransient('success');
      return;
    }

    if (isSaved(env)) {
      await data.saveAction(env);

      // Refresh memory when a new party was added
      if ('party' in a && a.party && !a.party.id) {
        try {
          const fresh = await data.loadMemory();
          engineStore.set({ memory: fresh });
        } catch {
          // Keep existing memory snapshot on transient failure.
        }
      }

      // Check if a balance just cleared to trigger celebratory crystal burst
      if (a.intent === 'payment_in' && a.party.id) {
        try {
          const updated = await data.balanceOf(a.party.id);
          if (updated.balance <= 0) engineStore.triggerBurst();
        } catch {
          // Non-critical visual delight.
        }
      }

      const hasUdhaar = 'splits' in a && a.splits.some((sp) => sp.method === 'udhaar' && sp.amount > 0);
      engineStore.push({
        kind: 'confirm',
        text: cardText(env),
        env,
        savedAt: Date.now(),
        ms,
      });
      engineStore.bumpData();
      setOrbTransient('success');

      if (a.intent === 'payment_in') sound.play('moneyIn');
      else if (hasUdhaar) sound.play('udhaar');
      else sound.play('success');
      return;
    }

    engineStore.push({ kind: 'note', text: `${cardText(env)} — ${s.round2Note}`, env, ms });
    sound.play('success');
    setOrbTransient('success');
  } catch {
    engineStore.push({ kind: 'error', text: s.saveFailed, env, ms });
    sound.play('error');
    setOrbTransient('error');
  }
}

export function useEngine() {
  return { processInput, commitEnvelope, requestUndo, loadShopMemory };
}
