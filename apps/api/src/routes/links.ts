// OWNER: Jaivin (apps/api). WhatsApp wa.me + UPI link generation endpoints.
import { Hono } from 'hono';
import { z } from 'zod';
import { getConfig } from '../services/env';
import { buildSupplierOrderDraft, buildUdhaarReminder } from '../services/links';
import {
  getActiveReorderList,
  getBalanceOf,
  getKhataToken,
  getLastPricesSnapshot,
  loadShopMemory,
} from '../services/store';

const ReminderSchema = z.object({
  shopId: z.string().min(1).default('demo-shop'),
  partyId: z.string().min(1).optional(),
  customerName: z.string().min(1).optional(),
  phone: z.string().optional(),
  amount: z.number().positive().optional(),
  language: z.enum(['hinglish', 'hi', 'gu', 'en']).default('hinglish'),
  note: z.string().max(120).optional(),
});

const OrderSchema = z.object({
  shopId: z.string().min(1).default('demo-shop'),
  supplierId: z.string().min(1).optional(),
  supplierName: z.string().min(1).optional(),
  phone: z.string().optional(),
  language: z.enum(['hinglish', 'hi', 'gu', 'en']).default('hinglish'),
  items: z.array(
    z.object({
      itemId: z.string().optional(),
      name: z.string().min(1),
      qty: z.number().positive(),
      unit: z.string().min(1),
      unitPrice: z.number().positive().optional(),
    }),
  ).min(1),
});

export const links = new Hono()
  .post('/reminder', async c => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = ReminderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Invalid reminder request', details: parsed.error.flatten() } },
        422,
      );
    }
    const cfg = getConfig();
    const { shopId, partyId, language, note } = parsed.data;
    const memory = await loadShopMemory(shopId);

    let name = parsed.data.customerName;
    let phone = parsed.data.phone;
    let amount = parsed.data.amount;
    let khataUrl: string | undefined;

    if (partyId) {
      const bal = await getBalanceOf(shopId, partyId);
      name ??= bal.name;
      phone ??= bal.phone;
      amount ??= bal.balance;
      const token = await getKhataToken(shopId, partyId).catch(() => '');
      if (cfg.publicBaseUrl && token) khataUrl = `${cfg.publicBaseUrl}/k/${encodeURIComponent(token)}`;
    }

    if (!name || !amount || amount <= 0) {
      return c.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Customer name and positive due amount are required.' } },
        422,
      );
    }

    return c.json(
      buildUdhaarReminder({
        memory,
        customerName: name,
        phone,
        balance: amount,
        language,
        note,
        khataUrl,
      }),
    );
  })
  .post('/order', async c => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = OrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Invalid supplier order request', details: parsed.error.flatten() } },
        422,
      );
    }
    const { shopId, supplierId, language, items } = parsed.data;
    const memory = await loadShopMemory(shopId);
    const supplier = supplierId ? memory.parties.find(p => p.id === supplierId) : undefined;
    const supplierName = supplier?.name ?? parsed.data.supplierName;
    if (!supplierName) {
      return c.json(
        { error: { code: 'VALIDATION_ERROR', message: 'supplierId or supplierName is required.' } },
        422,
      );
    }

    const lines = items.map(it => ({
      item: { id: it.itemId, name: it.name },
      qty: it.qty,
      unit: it.unit,
      unitPrice: it.unitPrice,
    }));

    return c.json(
      buildSupplierOrderDraft({
        memory,
        supplierName,
        phone: parsed.data.phone ?? supplier?.phone,
        lines,
        lastPrices: getLastPricesSnapshot(shopId, memory),
        reorderList: getActiveReorderList(shopId),
        language,
      }),
    );
  });
