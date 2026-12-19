import type { AuthClaims, AuthSession, AuthStatus } from '@vyapaar/core';
import type { SupabaseDataPort } from '@vyapaar/data';
import { DEMO_SHOP_ID, getShopState, wantsSupabase } from './store';
import { authMode } from './auth-config';
import { digest } from './auth-rate-limit';

export async function authStore() {
  const state = getShopState(DEMO_SHOP_ID);
  await state.ready;
  if (wantsSupabase() && state.mode !== 'supabase') throw new Error('Shop unavailable');
  return state.data;
}
export async function status(): Promise<AuthStatus> {
  const data = await authStore();
  const [memory, settings] = await Promise.all([data.loadMemory(), data.settings?.()]);
  if (!settings) throw new Error('Settings unavailable');
  const ready = !!data.listParties && await data.listParties('archived').then(() => true, () => false);
  return {
    mode: authMode(), signedSessions: true, hasPin: settings.hasPin, shopName: memory.shopName,
    capabilities: { createCustomer: ready && !!data.createParty, archiveCustomer: ready && !!data.archiveParty,
      invites: ready && !!data.createInvite, me: ready && !!data.customerHistory },
  };
}
let settingUp = false;
export async function owner(pin: string, setup: boolean) {
  const data = await authStore();
  if (!data.settings || !data.checkOwnerPin || !data.setOwnerPin || !data.ownerLockout) throw new Error();
  if (setup) {
    if (settingUp) return 'exists';
    settingUp = true;
    try {
      if ((await data.settings()).hasPin) return 'exists';
      if (data.setupOwner) return await data.setupOwner(pin) ? 'ok' : 'exists';
      return await data.setOwnerPin(undefined, pin) === 'ok' ? 'ok' : 'exists';
    } finally { settingUp = false; }
  }
  const result = await data.checkOwnerPin(pin);
  if (result === 'ok') return 'ok';
  if (result === 'no_pin') return 'unset';
  const lock = await data.ownerLockout();
  return { attemptsLeft: Math.max(0, 5 - lock.tries), retryAfter: Math.max(0, Math.ceil((lock.lockedUntil - Date.now()) / 1000)) };
}
export async function customer(invite: string, last4: string) {
  const data = await authStore();
  const memory = await data.loadMemory();
  let id: string | undefined;
  const hash = digest(invite.toUpperCase());
  const code = /^[a-f0-9]{12}$/i.test(invite);
  if (code) id = await data.verifyInvite?.(hash);
  else if ('client' in data) {
    const db = data as SupabaseDataPort;
    const record = await db.getKhataByToken(invite).catch(() => undefined);
    if (record?.shop.id === db.shopId) id = record.party.id;
  } else if (invite.startsWith('demo-')) id = invite.slice(5);
  const party = memory.parties.find(p => p.type === 'customer' && p.id === id);
  if (!party?.phone || party.phone.replace(/\D/g, '').slice(-4) !== last4) return;
  if ((await data.listParties?.('archived'))?.some(p => p.id === party.id)) return 'archived';
  if (code && !await data.verifyInvite?.(hash, party.id)) return;
  return party;
}
export async function describe(s: AuthClaims): Promise<AuthSession | undefined> {
  const memory = await (await authStore()).loadMemory();
  const party = memory.parties.find(p => p.id === s.partyId && p.type === 'customer');
  if (s.role === 'customer' && !party) return;
  if (party && (await (await authStore()).listParties?.('archived'))?.some(p => p.id === party.id)) return;
  return { role: s.role, shopId: s.shopId, shopName: memory.shopName, expiresAt: s.exp * 1000,
    partyId: s.partyId, partyName: party?.name, maskedPhone: party?.phone && '••••••' + party.phone.slice(-4) };
}
