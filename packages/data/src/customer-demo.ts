import type { CustomerAccess, LedgerEntry, PartyBalance, ShopMemory } from '@vyapaar/core';

type Row = LedgerEntry & { partyId?: string; source?: string; layer?: string;
  lines?: { name: string; qty: number; unit: string }[] };
export function demoCustomers(memory: ShopMemory, rows: Row[], balance: (id: string) => PartyBalance): CustomerAccess {
  const archived = new Set<string>();
  const invites = new Map<string, { partyId: string; expiresAt: string; used: boolean }>();
  function history(id: string) {
    return rows.filter(r => r.partyId === id).sort((a, b) => b.at.localeCompare(a.at));
  }
  return {
    async createParty(input) {
      if (memory.parties.some(p => p.type === 'customer' && (p.name.trim().toLowerCase() === input.name.toLowerCase()
        || p.phone?.replace(/\D/g, '').slice(-10) === input.phone.slice(-10)))) return null;
      const id = crypto.randomUUID();
      memory.parties.push({ ...input, id, type: 'customer', aliases: [input.name.toLowerCase()] });
      return id;
    },
    async archiveParty(id) { archived.add(id); },
    async restoreParty(id) { archived.delete(id); },
    async listParties(status) {
      return memory.parties.filter(p => p.type === 'customer' && (status === 'all' || archived.has(p.id) === (status === 'archived')))
        .map(p => {
          const latest = [...invites.values()].reverse().find(i => i.partyId === p.id);
          return { ...balance(p.id), creditLimit: p.creditLimit, archived: archived.has(p.id),
            lastActivityAt: history(p.id)[0]?.at, inviteState: !latest ? 'none' : latest.used ? 'used'
              : Date.parse(latest.expiresAt) <= Date.now() ? 'expired' : 'pending' };
        });
    },
    async createInvite(partyId, hash, expiresAt) { invites.set(hash, { partyId, expiresAt, used: false }); },
    async verifyInvite(hash, consumeFor) {
      const row = invites.get(hash);
      if (!row || row.used || Date.parse(row.expiresAt) <= Date.now()) return;
      if (consumeFor) {
        if (row.partyId !== consumeFor) return;
        row.used = true;
      }
      return row.partyId;
    },
    async customerHistory(id) { return history(id).map(r => ({ ...r, parsed_by: r.layer })); },
    async purchaseText(id, ids) {
      return Object.fromEntries(history(id).filter(r => ids.includes(r.id)).map(r => [
        r.id, r.lines?.map(l => [l.name,l.qty,l.unit].join(' ')).join(', ') ?? '',
      ]));
    },
  };
}
