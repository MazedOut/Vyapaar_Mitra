// OWNER: Jaivin (apps/api). Shop settings & owner PIN routes (employee mode enforcement).
import { Hono } from 'hono';
import { z } from 'zod';
import {
  checkShopOwnerPin,
  DEMO_SHOP_ID,
  getShopSettings,
  saveShopSettings,
  setShopOwnerPin,
} from '../services/store';

const SaveSettingsSchema = z.object({
  shopId: z.string().trim().min(1).max(100).default(DEMO_SHOP_ID),
  upiId: z.string().trim().max(120).optional(),
  employeeMode: z.boolean().optional(),
  pin: z.string().max(12).optional(),
});

const SetPinSchema = z.object({
  shopId: z.string().trim().min(1).max(100).default(DEMO_SHOP_ID),
  oldPin: z.string().max(12).optional(),
  newPin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits'),
});

const CheckPinSchema = z.object({
  shopId: z.string().trim().min(1).max(100).default(DEMO_SHOP_ID),
  pin: z.string().min(1).max(12),
});

export const settingsRoute = new Hono()
  .get('/', async c => {
    const shopId = c.req.query('shopId') ?? DEMO_SHOP_ID;
    return c.json(await getShopSettings(shopId));
  })
  .post('/', async c => {
    const parsed = SaveSettingsSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid settings payload.' } }, 422);
    }
    const { shopId, upiId, employeeMode, pin } = parsed.data;
    const result = await saveShopSettings(shopId, { upiId, employeeMode, pin });
    if (result === 'wrong') return c.json({ error: { code: 'WRONG_PIN', message: 'Galat PIN hai.' }, result }, 403);
    if (result === 'locked') return c.json({ error: { code: 'PIN_LOCKED', message: '5 galat koshish — 5 minute baad try karo.' }, result }, 429);
    if (result === 'bad_upi') return c.json({ error: { code: 'BAD_UPI', message: 'UPI ID format galat hai (e.g. shop@upi).' }, result }, 422);
    return c.json({ result, settings: await getShopSettings(shopId) });
  })
  .post('/pin', async c => {
    const parsed = SetPinSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: { code: 'VALIDATION_ERROR', message: 'PIN 4 se 6 digit ka number hona chahiye.' } }, 422);
    }
    const { shopId, oldPin, newPin } = parsed.data;
    const result = await setShopOwnerPin(shopId, oldPin, newPin);
    if (result === 'wrong') return c.json({ error: { code: 'WRONG_PIN', message: 'Purana PIN galat hai.' }, result }, 403);
    if (result === 'locked') return c.json({ error: { code: 'PIN_LOCKED', message: '5 galat koshish — 5 minute baad try karo.' }, result }, 429);
    if (result === 'bad_pin') return c.json({ error: { code: 'BAD_PIN', message: 'PIN 4 se 6 digit ka hona chahiye.' }, result }, 422);
    return c.json({ result, settings: await getShopSettings(shopId) });
  })
  .post('/pin/check', async c => {
    const parsed = CheckPinSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: { code: 'VALIDATION_ERROR', message: 'PIN required.' } }, 422);
    }
    const result = await checkShopOwnerPin(parsed.data.shopId, parsed.data.pin);
    return c.json({ result, ok: result === 'ok' || result === 'no_pin' });
  });
