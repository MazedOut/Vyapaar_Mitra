// OWNER: Jaivin (apps/api). Smart reorder routes: due nudges (gap/khatam/standing), standing orders, pending orders, 45-day inactive sweep.
import { Hono } from 'hono';
import { z } from 'zod';
import {
  dueItems,
  INACTIVE_DAYS,
  inactiveItems,
  orderMessage,
  waLink,
  type StandingOrder,
} from '@vyapaar/core';
import { DEMO_SHOP_ID, getShopState, loadShopMemory } from '../services/store';

const StandingBodySchema = z.object({
  shopId: z.string().trim().min(1).max(100).default(DEMO_SHOP_ID),
  id: z.string().optional(),
  itemId: z.string().min(1),
  qty: z.number().positive(),
  unit: z.string().min(1),
  supplierId: z.string().optional(),
  everyDays: z.number().int().min(1).max(60).default(1),
  active: z.boolean().default(true),
});

const OrderStatusSchema = z.object({
  shopId: z.string().trim().min(1).max(100).default(DEMO_SHOP_ID),
  status: z.enum(['draft', 'pending', 'sent', 'received', 'partial', 'cancelled']),
});

async function safeStandingOrders(shopId: string): Promise<StandingOrder[]> {
  const state = getShopState(shopId);
  await state.ready;
  if (state.data.standingOrders) {
    try {
      return await state.data.standingOrders();
    } catch {
      // Migration 006 not run yet: fall back to server memory.
    }
  }
  return state.localStandingOrders;
}

export const reorderRoute = new Hono()
  .get('/', async c => {
    const shopId = c.req.query('shopId') ?? DEMO_SHOP_ID;
    const state = getShopState(shopId);
    await state.ready;
    const since = new Date(Date.now() - 180 * 86_400_000).toISOString();
    const [memory, purchases, khatam, standing, activity, pendingOrders] = await Promise.all([
      loadShopMemory(shopId),
      state.data.purchases?.(since).catch(() => []) ?? Promise.resolve([]),
      state.data.khatamSignals?.().catch(() => []) ?? Promise.resolve([]),
      safeStandingOrders(shopId),
      state.data.itemActivity?.().catch(() => []) ?? Promise.resolve([]),
      state.data.orders?.(['draft', 'pending', 'sent', 'partial']).catch(() => []) ?? Promise.resolve([]),
    ]);

    const lastUsed = new Map<string, string>();
    for (const act of activity) {
      if (act.lastUsedAt) lastUsed.set(act.id, act.lastUsedAt);
    }
    const inactiveSet = inactiveItems(
      activity.map(a => ({ id: a.id, createdAt: a.createdAt })),
      lastUsed,
      new Date(),
      INACTIVE_DAYS,
    );
    // Also honor items already marked inactive in DB/memory.
    for (const act of activity) if (!act.active) inactiveSet.add(act.id);

    const due = dueItems(memory, purchases, khatam, new Date(), {
      inactive: inactiveSet,
      standing,
    });

    const ordersWithLinks = pendingOrders.map(o => {
      const sup = memory.parties.find(p => p.id === o.supplierId);
      const msg = orderMessage(memory.shopName, o.supplierName ?? sup?.name ?? 'Supplier', o.lines);
      return {
        ...o,
        whatsappUrl: waLink(sup?.phone, msg),
      };
    });

    return c.json({
      due,
      standing,
      pendingOrders: ordersWithLinks,
      inactive: activity.filter(a => inactiveSet.has(a.id)),
      inactiveDays: INACTIVE_DAYS,
      items: memory.items.map(i => ({ id: i.id, name: i.name, unit: i.unit })),
      suppliers: memory.parties.filter(p => p.type === 'supplier').map(p => ({ id: p.id, name: p.name, phone: p.phone })),
    });
  })
  .post('/standing', async c => {
    const parsed = StandingBodySchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid standing order.' } }, 422);
    }
    const { shopId, ...payload } = parsed.data;
    const state = getShopState(shopId);
    await state.ready;
    const memory = await loadShopMemory(shopId);
    const item = memory.items.find(i => i.id === payload.itemId);
    const sup = payload.supplierId ? memory.parties.find(p => p.id === payload.supplierId) : undefined;
    const entry = {
      ...payload,
      itemName: item?.name,
      supplierName: sup?.name,
    };

    if (state.data.saveStandingOrder) {
      try {
        const saved = await state.data.saveStandingOrder(entry);
        return c.json({ standing: saved });
      } catch {
        // Fallback when migration 006 hasn't run yet.
      }
    }
    const existing = entry.id ? state.localStandingOrders.find(s => s.id === entry.id) : undefined;
    if (existing) {
      Object.assign(existing, entry);
      return c.json({ standing: existing });
    }
    const created: StandingOrder = { ...entry, id: crypto.randomUUID() };
    state.localStandingOrders.push(created);
    return c.json({ standing: created });
  })
  .post('/inactive/sweep', async c => {
    const body = (await c.req.json().catch(() => ({}))) as { shopId?: string };
    const shopId = body.shopId ?? DEMO_SHOP_ID;
    const state = getShopState(shopId);
    await state.ready;
    const activity = (await state.data.itemActivity?.().catch(() => [])) ?? [];
    const lastUsed = new Map<string, string>();
    for (const a of activity) if (a.lastUsedAt) lastUsed.set(a.id, a.lastUsedAt);
    const inactiveSet = inactiveItems(
      activity.map(a => ({ id: a.id, createdAt: a.createdAt })),
      lastUsed,
      new Date(),
      INACTIVE_DAYS,
    );
    const swept: string[] = [];
    for (const a of activity) {
      if (a.active && inactiveSet.has(a.id)) {
        await state.data.setItemActive?.(a.id, false).catch(() => {});
        swept.push(a.name);
      }
    }
    return c.json({ swept, inactiveCount: inactiveSet.size });
  })
  .post('/orders/:id/status', async c => {
    const orderId = c.req.param('id');
    const parsed = OrderStatusSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid order status.' } }, 422);
    }
    const state = getShopState(parsed.data.shopId);
    await state.ready;
    await state.data.setOrderStatus?.(orderId, parsed.data.status);
    return c.json({ ok: true, orderId, status: parsed.data.status });
  });
