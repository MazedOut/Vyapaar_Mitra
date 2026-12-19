// OWNER: Tirth. Use the core click-to-chat link. Supplier balances go in the opposite direction.
import { whatsappReminder, type PartyBalance, type ShopMemory } from '@vyapaar/core';
import { formatInr, type Strings } from '../../i18n/strings';

export function reminderFor(party: PartyBalance, memory: ShopMemory | undefined, s: Strings) {
  if (!memory || !party.phone?.trim() || party.balance <= 0) return null;
  const href = whatsappReminder(memory, party.name, party.phone, party.balance);
  if (party.type === 'customer') return href;
  const url = new URL(href);
  url.searchParams.set('text', s.supplierDraft.replace('{name}', party.name)
    .replace('{shop}', memory.shopName).replace('{amount}', formatInr(party.balance)));
  return url.href;
}
