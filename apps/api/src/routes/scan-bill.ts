// OWNER: Jaivin (apps/api). POST /api/scan-bill, POST /api/scan-bill/confirm, GET /api/scan-bill/price-history.
import { Hono } from 'hono';
import { z } from 'zod';
import {
  BILL_RAW_PREFIX,
  cardText,
  learnedSuggestions,
  matchItem,
  matchOrder,
  matchSupplier,
  type Envelope,
  type LearnedUse,
  type LineItem,
  type OrderMatch,
} from '@vyapaar/core';
import {
  defaultGeminiVisionCall,
  enrichBillWithMatches,
  normalizeBuyRate,
  parseImageInput,
  PRICE_ALERT_THRESHOLD_PCT,
  scanBillImage,
  type VisionCaller,
} from '../services/billOcr';
import { metrics } from '../services/metrics';
import {
  DEMO_SHOP_ID,
  getBalanceOf,
  getLastPricesSnapshot,
  getPriceHistory,
  getShopState,
  loadShopMemory,
  persistPurchaseBill,
  recordAudit,
  resolveUserRole,
  type PriceHistoryEntry,
} from '../services/store';

const ScanBillRequestSchema = z.object({
  shopId: z.string().trim().min(1).max(100).default(DEMO_SHOP_ID),
  image: z.string().min(1),
  mimeType: z.string().optional(),
});

const ConfirmBillItemSchema = z.object({
  name: z.string().trim().min(1),
  matchedId: z.string().trim().min(1).optional(),
  isNew: z.boolean().optional(),
  qty: z.number().positive(),
  unit: z.string().trim().min(1),
  rate: z.number().nonnegative(),
  amount: z.number().nonnegative(),
});

const ConfirmBillRequestSchema = z.object({
  shopId: z.string().trim().min(1).max(100).default(DEMO_SHOP_ID),
  userId: z.string().trim().min(1).max(100).default('owner'),
  role: z.enum(['owner', 'employee']).optional(),
  supplier_name: z.string().trim().min(1),
  /** the supplier as the bill photo says it (scan response `supplier_name`); `supplier_name` may be the matched name */
  supplier_raw: z.string().trim().min(1).max(200).optional(),
  supplier_id: z.string().trim().min(1).optional(),
  bill_date: z.string().trim().default(''),
  items: z.array(ConfirmBillItemSchema).min(1),
  total: z.number().nonnegative(),
  confidence: z.number().min(0).max(1).default(1),
});

function toBillTimestamp(billDate: string): string {
  const trimmed = billDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T12:00:00+05:30`);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

export function createScanBillRoute(deps: { visionCaller?: VisionCaller } = {}) {
  const visionCaller = deps.visionCaller ?? defaultGeminiVisionCall;
  const router = new Hono();

  router.post('/', async c => {
    const t0 = performance.now();
    const rawBody = await c.req.json().catch(() => null);
    const parsed = ScanBillRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Bill photo required hai.',
            details: parsed.error.flatten(),
          },
        },
        422,
      );
    }

    const imageParsed = parseImageInput(parsed.data.image, parsed.data.mimeType);
    if (!imageParsed.ok) {
      return c.json({ error: { code: 'INVALID_IMAGE', message: imageParsed.message } }, 422);
    }

    const ocr = await scanBillImage(
      { imageBase64: imageParsed.base64, mimeType: imageParsed.mimeType },
      visionCaller,
    );

    if (!ocr.ok) {
      const status =
        ocr.code === 'GEMINI_NOT_CONFIGURED'
          ? 503
          : ocr.code === 'TIMEOUT'
            ? 504
            : ocr.code === 'API_ERROR'
              ? 502
              : 422;
      return c.json(
        {
          error: {
            code: ocr.code,
            message: ocr.message,
            details: ocr.details,
          },
          attempts: ocr.attempts,
          latencyMs: ocr.latencyMs,
        },
        status,
      );
    }

    const memory = await loadShopMemory(parsed.data.shopId);
    const lastPrices = getLastPricesSnapshot(parsed.data.shopId, memory);
    const enriched = enrichBillWithMatches(ocr.data, memory, lastPrices);
    const latencyMs = Math.max(0, Math.round(performance.now() - t0));

    metrics.record({
      endpoint: '/api/scan-bill',
      layerUsed: 'L3',
      latencyMs,
      intent: 'purchase',
      route: 'card',
    });

    return c.json({
      ...enriched,
      attempts: ocr.attempts,
      latencyMs,
    });
  });

  router.post('/confirm', async c => {
    const t0 = performance.now();
    const rawBody = await c.req.json().catch(() => null);
    const parsed = ConfirmBillRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Bill data invalid hai. Supplier aur kam se kam ek item check karo.',
            details: parsed.error.flatten(),
          },
        },
        422,
      );
    }

    const { shopId, userId, role: claimedRole, supplier_name, supplier_raw, supplier_id, bill_date, items, total, confidence } =
      parsed.data;
    const role = await resolveUserRole(shopId, userId, claimedRole);
    const memory = await loadShopMemory(shopId);
    const lastPrices = getLastPricesSnapshot(shopId, memory);
    const at = toBillTimestamp(bill_date);

    // Resolve supplier strictly against shop memory (never trust an arbitrary ID). The bill's own words are kept
    // as `heard` either way, so a "Badlo" fix on the saved card is learned under them (learned-alias layer, v1.2).
    const learned: LearnedUse[] = [];
    const fromBill = matchSupplier(supplier_raw ?? supplier_name, memory);
    // the owner may have retyped the supplier in the review table: match what they typed, keep the bill's words
    const typed = supplier_raw && supplier_raw !== supplier_name ? matchSupplier(supplier_name, memory) : fromBill;
    const knownSupplier = supplier_id
      ? memory.parties.find(p => p.id === supplier_id && p.type === 'supplier')
      : undefined;
    const matchedSupplier = knownSupplier
      ? { id: knownSupplier.id, name: knownSupplier.name, type: 'supplier' as const, isNew: false, score: 1, heard: fromBill.heard }
      : { ...typed, heard: fromBill.heard };
    if (fromBill.learned && fromBill.id === matchedSupplier.id) learned.push(fromBill.learned);

    const priceAlerts: { itemName: string; previousBuyPrice: number; newBuyPrice: number; unit: string; changePct: number }[] = [];
    const priceEntries: PriceHistoryEntry[] = [];

    const lineItems: LineItem[] = items.map((line, index) => {
      const itemMatch = matchItem(line.name, memory);
      const knownItem = line.matchedId ? memory.items.find(i => i.id === line.matchedId) : undefined;
      const matched = knownItem
        ? {
            id: knownItem.id,
            name: knownItem.name,
            isNew: false,
            score: 1,
            unit: knownItem.unit,
            buyPrice: knownItem.buyPrice,
          }
        : itemMatch;
      if (itemMatch.learned && itemMatch.id === matched.id) learned.push({ ...itemMatch.learned, index });

      const baseUnit = matched.unit ?? line.unit;
      const baseUnitRate = normalizeBuyRate(line.rate, line.unit, matched.unit);
      const prevBuyPrice = matched.id
        ? lastPrices[matched.id]
        : lastPrices[line.name.trim().toLowerCase()];

      if (prevBuyPrice !== undefined && prevBuyPrice > 0 && baseUnitRate > 0) {
        const changePct = Math.round(((baseUnitRate - prevBuyPrice) / prevBuyPrice) * 1000) / 10;
        if (changePct > PRICE_ALERT_THRESHOLD_PCT) {
          priceAlerts.push({
            itemName: matched.name,
            previousBuyPrice: prevBuyPrice,
            newBuyPrice: baseUnitRate,
            unit: baseUnit,
            changePct,
          });
        }
      }

      if (baseUnitRate > 0) {
        priceEntries.push({
          itemId: matched.id,
          itemName: matched.isNew ? line.name : matched.name,
          supplierId: matchedSupplier.id,
          supplierName: matchedSupplier.isNew ? supplier_name : matchedSupplier.name,
          side: 'buy',
          price: baseUnitRate,
          unit: baseUnit,
          source: 'bill',
          at,
        });
      }

      return {
        item: {
          ...(matched.id ? { id: matched.id } : {}),
          name: matched.isNew ? line.name : matched.name,
          isNew: Boolean(matched.isNew),
          score: matched.score,
          ...(itemMatch.heard ? { heard: itemMatch.heard } : {}),
        },
        qty: line.qty,
        unit: line.unit,
        unitPrice: baseUnitRate,
        amount: line.amount,
      };
    });

    const computedTotal = Math.round((total > 0 ? total : lineItems.reduce((s, l) => s + (l.amount ?? 0), 0)) * 100) / 100;

    const envelope: Envelope = {
      action: {
        intent: 'purchase',
        party: {
          ...(matchedSupplier.id ? { id: matchedSupplier.id } : {}),
          name: matchedSupplier.isNew ? supplier_name : matchedSupplier.name,
          type: 'supplier',
          isNew: Boolean(matchedSupplier.isNew),
          score: matchedSupplier.score,
          ...(matchedSupplier.heard ? { heard: matchedSupplier.heard } : {}),
        },
        items: lineItems,
        total: computedTotal,
      },
      confidence,
      layer: 'L3',
      route: 'card',
      needsConfirm: false,
      confirmReasons: [],
      raw: `${BILL_RAW_PREFIX}${supplier_name}${bill_date ? ` (${bill_date})` : ''} — ₹${computedTotal}`,
      at,
    };
    // "Sikh liya ✓" for words the shop taught us; one-tap hints for words fixed once (same card as voice entries)
    if (learned.length) envelope.learned = learned;
    const suggestions = learnedSuggestions(envelope.action, memory);
    if (suggestions.length) envelope.suggestions = suggestions;

    const saved = await persistPurchaseBill(shopId, envelope, memory, priceEntries);
    const latencyMs = Math.max(0, Math.round(performance.now() - t0));

    // Match scanned bill against pending/sent orders from the same supplier (no stock counting).
    let orderMatch: OrderMatch | undefined;
    if (matchedSupplier.id) {
      const state = getShopState(shopId);
      await state.ready;
      const openOrders = (await state.data.orders?.(['draft', 'pending', 'sent', 'partial']).catch(() => [])) ?? [];
      const matchingOrder = openOrders.find(o => o.supplierId === matchedSupplier.id);
      if (matchingOrder) {
        orderMatch = matchOrder(
          matchingOrder.lines,
          lineItems.map(l => ({ itemId: l.item.id, name: l.item.name, qty: l.qty, unit: l.unit })),
          memory,
          matchingOrder.id,
        );
        await state.data
          .setOrderStatus?.(matchingOrder.id, orderMatch.complete ? 'received' : 'partial')
          .catch(() => {});
      }
    }

    const audit = recordAudit({
      shopId,
      userId,
      role,
      intent: 'purchase',
      action: envelope.action,
      envelope,
      layerUsed: 'L3',
      latencyMs,
      txId: saved.id,
    });

    // Resolve the supplier balance after adding the payable.
    const refreshedMem = await loadShopMemory(shopId);
    const resolvedParty = matchedSupplier.id
      ? refreshedMem.parties.find(p => p.id === matchedSupplier.id)
      : refreshedMem.parties.find(p => p.type === 'supplier' && p.name.toLowerCase() === supplier_name.toLowerCase());
    const supplierBalance = resolvedParty ? await getBalanceOf(shopId, resolvedParty.id).catch(() => undefined) : undefined;

    const alertText = priceAlerts.length
      ? ` Price badha: ${priceAlerts.map(a => `${a.itemName} (+${a.changePct}%)`).join(', ')}.`
      : '';
    const orderText = orderMatch
      ? orderMatch.complete
        ? ' Pending order poora mil gaya!'
        : ` Order check: ${orderMatch.missing.length} missing, ${orderMatch.qtyDiff.length} qty diff.`
      : '';

    return c.json({
      reply: `Bill save ho gaya: ${cardText(envelope)}.${alertText}${orderText}`,
      saved,
      auditId: audit.auditId,
      envelope,
      supplier: matchedSupplier,
      supplierBalance,
      priceAlerts,
      orderMatch,
      priceHistoryAdded: priceEntries.length,
      latencyMs,
    });
  });

  router.get('/price-history', c => {
    const shopId = c.req.query('shopId') ?? DEMO_SHOP_ID;
    return c.json({ entries: getPriceHistory(shopId) });
  });

  return router;
}

export const scanBill = createScanBillRoute();
