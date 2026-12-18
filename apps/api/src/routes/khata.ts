// OWNER: Hardik (apps/api). GET /k/:token -> read-only "my khata" page for one customer.
import { Hono } from 'hono';
import { khataPage } from '../pages/khataPage';

export const khata = new Hono().get('/:token', async c => {
  const token = c.req.param('token');
  // TODO(Hardik): look up party + balance + last 10 entries by khata_token via services/supabaseAdmin.ts
  return c.html(khataPage({ shopName: 'Shree Ganesh Kirana', name: 'Demo', balance: 0, entries: [], upi: '', token }));
});
