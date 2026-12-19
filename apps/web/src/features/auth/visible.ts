import type { PartyBalance } from '@vyapaar/core';
import { access } from '../../config';
import type { AuthStatus } from '@vyapaar/core';

let canArchive = false;
export function setCapabilities(status: AuthStatus) { canArchive = status.capabilities.archiveCustomer; }

export async function visibleCustomers(rows: PartyBalance[], type: PartyBalance['type']) {
  if (type !== 'customer') return rows;
  const archived = new Set((canArchive ? await access.customers.list('archived') : []).map(p=>p.id));
  return rows.filter(p=>!archived.has(p.id) && !('archived' in p && p.archived));
}
