// OWNER: Jaivin (apps/api). POST /confirm, POST /undo, POST /correction.
import { Hono } from 'hono';
import { z } from 'zod';
import { Envelope, learnAlias, learnFromCorrection, safetyCheck } from '@vyapaar/core';
import { linkBase } from './link-base';
import { executeAction } from '../services/pipeline';
import { metrics } from '../services/metrics';
import {
  getPendingConfirmation,
  loadShopMemory,
  persistCorrection,
  resolveUserRole,
} from '../services/store';

const ConfirmBodySchema = z.object({
  shopId: z.string().min(1).max(100),
  userId: z.string().min(1).max(100),
  confirmationId: z.string().min(1).max(100).optional(),
  envelope: Envelope.optional(),
  confirmed: z.boolean().default(true),
  role: z.enum(['owner', 'employee']).optional(),
  language: z.enum(['hinglish', 'hi', 'gu', 'en']).optional(),
});

export const confirm = new Hono().post('/', async c => {
  const t0 = performance.now();
  const rawBody = await c.req.json().catch(() => null);
  const parsed = ConfirmBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Invalid confirm payload', details: parsed.error.flatten() } },
      422,
    );
  }

  const { shopId, userId, confirmationId, envelope: rawEnv, confirmed, role: claimedRole, language } = parsed.data;
  const role = await resolveUserRole(shopId, userId, claimedRole);
  const memory = await loadShopMemory(shopId);

  let targetEnv = rawEnv;
  let layerUsed: Envelope['layer'] = rawEnv?.layer ?? 'L1';
  let pendingRecord = null as ReturnType<typeof getPendingConfirmation>;

  if (confirmationId) {
    pendingRecord = getPendingConfirmation(shopId, confirmationId);
    if (!pendingRecord) {
      return c.json({ error: { code: 'NOT_FOUND', message: 'Confirmation not found.' } }, 404);
    }
    if (pendingRecord.status === 'expired') {
      return c.json({ error: { code: 'EXPIRED', message: 'Confirmation expired. Kripya dubara bolein.' } }, 410);
    }
    if (pendingRecord.status !== 'pending') {
      return c.json({ error: { code: 'CONFLICT', message: `Confirmation already ${pendingRecord.status}.` } }, 409);
    }
    targetEnv = pendingRecord.envelope;
    layerUsed = pendingRecord.layerUsed;
  }

  if (!targetEnv) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'confirmationId or envelope is required.' } }, 422);
  }

  if (!confirmed) {
    if (pendingRecord) pendingRecord.status = 'cancelled';
    const latencyMs = Math.max(0, Math.round((performance.now() - t0) * 100) / 100);
    return c.json({
      reply: 'Theek hai, cancel kar diya. Kuch save nahi hua.',
      action: targetEnv.action,
      envelope: targetEnv,
      needsConfirmation: false,
      cancelled: true,
      layerUsed,
      latencyMs,
    });
  }

  // Re-run safety checks server-side — never trust client confirmation flags blindly.
  const checked = safetyCheck(targetEnv, memory, { role });
  if (role === 'employee' && checked.action.intent === 'undo') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Employees cannot undo or delete entries. Owner approval is required.' } },
      403,
    );
  }
  if (role === 'employee' && checked.confirmReasons.includes('employee_limit')) {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Amount exceeds employee limit. Owner approval is required.' } },
      403,
    );
  }

  if (pendingRecord) pendingRecord.status = 'confirmed';
  const execution = await executeAction({
    shopId,
    userId,
    role,
    env: checked,
    memory,
    layerUsed,
    latencyMs: Math.max(0, Math.round((performance.now() - t0) * 100) / 100),
    language,
    publicBaseUrl: linkBase(c),
  });

  const latencyMs = Math.max(0, Math.round((performance.now() - t0) * 100) / 100);
  metrics.record({
    endpoint: '/confirm',
    layerUsed,
    latencyMs,
    intent: checked.action.intent,
    route: checked.route,
  });

  return c.json({
    ...execution,
    action: checked.action,
    envelope: checked,
    needsConfirmation: false,
    layerUsed,
    latencyMs,
  });
});

const UndoBodySchema = z.object({
  shopId: z.string().min(1).max(100),
  userId: z.string().min(1).max(100),
  role: z.enum(['owner', 'employee']).optional(),
});

export const undo = new Hono().post('/', async c => {
  const t0 = performance.now();
  const rawBody = await c.req.json().catch(() => null);
  const parsed = UndoBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: { code: 'VALIDATION_ERROR', message: 'shopId and userId are required', details: parsed.error.flatten() } },
      422,
    );
  }

  const { shopId, userId, role: claimedRole } = parsed.data;
  const role = await resolveUserRole(shopId, userId, claimedRole);
  if (role === 'employee') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Employee entry undo ya delete nahi kar sakta — owner required.' } },
      403,
    );
  }

  const memory = await loadShopMemory(shopId);
  const undoEnv: Envelope = {
    action: { intent: 'undo' },
    confidence: 1,
    layer: 'L1',
    route: 'card',
    needsConfirm: false,
    confirmReasons: ['undo'],
    raw: 'undo',
    at: new Date().toISOString(),
  };

  const execution = await executeAction({
    shopId,
    userId,
    role,
    env: undoEnv,
    memory,
    layerUsed: 'L1',
    latencyMs: Math.max(0, Math.round((performance.now() - t0) * 100) / 100),
  });

  const latencyMs = Math.max(0, Math.round((performance.now() - t0) * 100) / 100);
  metrics.record({
    endpoint: '/undo',
    layerUsed: 'L1',
    latencyMs,
    intent: 'undo',
    route: 'card',
  });

  return c.json({
    reply: execution.reply,
    ...(execution.undone ? { undone: execution.undone } : {}),
    action: undoEnv.action,
    needsConfirmation: false,
    layerUsed: 'L1',
    latencyMs,
  });
});

const CorrectionBodySchema = z.union([
  z.object({
    shopId: z.string().min(1).max(100),
    userId: z.string().min(1).max(100),
    wrong: Envelope,
    fix: z.object({
      partyId: z.string().min(1).optional(),
      items: z.array(z.object({ index: z.number().int().nonnegative(), itemId: z.string().min(1) })).optional(),
    }),
  }),
  z.object({
    shopId: z.string().min(1).max(100),
    userId: z.string().min(1).max(100),
    heard: z.string().trim().min(2).max(100),
    correct: z.string().trim().min(1).max(100),
  }),
]);

export const correction = new Hono().post('/', async c => {
  const t0 = performance.now();
  const rawBody = await c.req.json().catch(() => null);
  const parsed = CorrectionBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Invalid correction payload', details: parsed.error.flatten() } },
      422,
    );
  }

  const memory = await loadShopMemory(parsed.data.shopId);

  if ('heard' in parsed.data) {
    const { shopId, userId, heard, correct } = parsed.data;
    const partyMatch = memory.parties.find(p => p.id === correct || p.name.toLowerCase() === correct.toLowerCase());
    const itemMatch = memory.items.find(i => i.id === correct || i.name.toLowerCase() === correct.toLowerCase());
    const target = partyMatch ?? itemMatch;
    if (!target) {
      return c.json({ error: { code: 'NOT_FOUND', message: 'Target party or item not found in shop memory.' } }, 404);
    }
    const changed = learnAlias(memory, heard, target.id);
    const kind: 'party' | 'item' = partyMatch ? 'party' : 'item';
    const dummyEnv: Envelope = {
      action: { intent: 'chat', text: heard },
      confidence: 1,
      layer: 'L1',
      route: 'l3',
      needsConfirm: false,
      confirmReasons: [],
      raw: heard,
      at: new Date().toISOString(),
    };
    const record = {
      raw: heard,
      wrong: dummyEnv,
      fixed: dummyEnv,
      layer: 'L1' as const,
      learned: changed ? [{ kind, id: target.id, alias: heard.trim().toLowerCase() }] : [],
    };
    await persistCorrection(shopId, userId, record);
    const latencyMs = Math.max(0, Math.round((performance.now() - t0) * 100) / 100);
    return c.json({
      reply: changed
        ? `Yaad rakh liya! Ab "${heard}" ka matlab ${target.name} samjhunga.`
        : `"${heard}" pehle se ${target.name} ke liye saved hai.`,
      learned: record.learned,
      changed,
      latencyMs,
    });
  }

  const { shopId, userId, wrong, fix } = parsed.data;
  const result = learnFromCorrection(memory, wrong, fix);
  if (!result) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Correction references an unknown partyId or itemId.' } }, 404);
  }
  await persistCorrection(shopId, userId, result);
  const latencyMs = Math.max(0, Math.round((performance.now() - t0) * 100) / 100);
  return c.json({
    reply: 'Correction save ho gaya — agli baar se sahi naam apne aap samajh jaunga!',
    correction: result,
    learned: result.learned,
    latencyMs,
  });
});
