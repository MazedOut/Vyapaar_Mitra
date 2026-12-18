// OWNER: Tirth (apps/web). The core loop: text -> core (L1) -> api (L3 if needed) -> pakka? -> data.
import { useEffect, useState } from 'react';
import { understand, cardText, whatsappReminder, type Envelope, type ShopMemory } from '@vyapaar/core';
import { data, agent } from '../config';
import { store } from '../state/store';
import { t } from '../i18n/strings';

const SAVED = new Set(['sale', 'payment_in', 'purchase', 'payment_out']);
let memory: ShopMemory | undefined;

export function useEngine() {
  const [ready, setReady] = useState(!!memory);
  useEffect(() => { if (!memory) data.loadMemory().then(m => { memory = m; setReady(true); }); }, []);
  return { ready, handle, act };
}

export async function handle(text: string) {
  if (!memory || !text.trim()) return;
  store.push({ who: 'me', text });
  const t0 = performance.now();
  let env = understand(text, memory);
  if (env.route === 'l3') env = await agent.parseL3(text, memory);
  const ms = Math.round(performance.now() - t0);
  if (env.action.intent === 'chat') return store.push({ who: 'mitra', text: await agent.advice(text), ms });
  if (env.needsConfirm) return store.set({ pending: env });
  await act(env, ms);
}

export async function act(env: Envelope, ms?: number) {
  const a = env.action;
  const say = (text: string, extra: Partial<import('../state/store').Msg> = {}) => store.push({ who: 'mitra', text, ms, ...extra });
  if (a.intent === 'undo') { const r = await data.undoLast(); return say(r ? t.undone : t.nothingToUndo); }
  if (a.intent === 'query_balance' && a.party.id) { const b = await data.balanceOf(a.party.id); return say(`${b.name} ka ₹${b.balance.toLocaleString('en-IN')} baaki hai`); }
  if (a.intent === 'query_summary') {
    const s = await data.todaySummary();
    return say(`Aaj ₹${s.total} aaye: UPI ₹${s.upi}, cash ₹${s.cash}. Udhaar diya ₹${s.udhaarGiven}, wapas mila ₹${s.udhaarBack}.`);
  }
  if (a.intent === 'reminder' && a.party.id && memory) {
    const b = await data.balanceOf(a.party.id);
    return say(`${b.name} ko ₹${b.balance} ka reminder ready hai`, { link: whatsappReminder(memory, b.name, b.phone ?? '', b.balance) });
  }
  if (SAVED.has(a.intent)) { await data.saveAction(env); return say('✅ ' + cardText(env), { env, saved: true }); }
  say('📝 ' + cardText(env) + ' (Round 2)');
}
