// OWNER: Jaivin (apps/api). POST /api/fix: the owner fixed a field on a card or on the "pakka?" sheet.
// Written by Yash's agent for the learning task (19 Dec 2026), logged in docs/qa/BUGS.md.
//
// 1. core applyEdits(): corrected Envelope + one correction per changed field (party, item, qty, unit, amount)
// 2. a saved card: the wrong entry is undone by id (marked undone, never deleted); a pending one is cancelled
// 3. the corrected Envelope is saved like any confirmed entry (validation + safety rules re-run)
// 4. every field correction is counted for this shop: 1 = suggestion on the card, 2 = trusted ("Sikh liya ✓")
// The AI never writes here: only the owner's own edits, validated by core.
import { Hono } from 'hono';
import { z } from 'zod';
import { Envelope, LearnField, TRUST_AT, applyEdits, cardText, isLearnable, isTrusted, learnedLabel, type CorrectionEvent } from '@vyapaar/core';
import { linkBase } from './link-base';
import { executeAction } from '../services/pipeline';
import { metrics } from '../services/metrics';
import {
  getPendingConfirmation,
  loadShopMemory,
  persistLearned,
  persistUndoById,
  resolveUserRole,
} from '../services/store';

const FixBodySchema = z.object({
  shopId: z.string().min(1).max(100),
  userId: z.string().min(1).max(100),
  role: z.enum(['owner', 'employee']).optional(),
  language: z.enum(['hinglish', 'hi', 'gu', 'en']).optional(),
  wrong: Envelope,
  edits: z.object({
    partyId: z.string().min(1).max(100).optional(),
    lines: z.array(z.object({
      index: z.number().int().nonnegative().max(50),
      itemId: z.string().min(1).max(100).optional(),
      qty: z.number().positive().max(1_000_000).optional(),
      unit: z.string().min(1).max(10).optional(),
      amount: z.number().nonnegative().max(10_000_000).optional(),
    })).max(50).optional(),
    amount: z.number().nonnegative().max(10_000_000).optional(),
  }),
  /** Id of the saved entry this card shows (undone and replaced). Absent for a pending "pakka?" entry. */
  savedId: z.string().min(1).max(100).optional(),
  /** Pending "pakka?" confirmation the edit replaces. */
  confirmationId: z.string().min(1).max(100).optional(),
});

const MONEY = new Set(['sale', 'payment_in', 'purchase', 'payment_out']);

export const fix = new Hono().post('/', async c => {
  const t0 = performance.now();
  const parsed = FixBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid fix payload', details: parsed.error.flatten() } }, 422);
  }
  const { shopId, userId, role: claimedRole, language, wrong, edits, savedId, confirmationId } = parsed.data;
  const role = await resolveUserRole(shopId, userId, claimedRole);
  const memory = await loadShopMemory(shopId);

  const result = applyEdits(wrong, edits, memory, { role });
  if (!result) return c.json({ error: { code: 'NOT_FOUND', message: 'Edit names an unknown customer, item or line.' } }, 404);
  if (!result.corrections.length) return c.json({ error: { code: 'NO_CHANGE', message: 'Kuch badla nahi.' } }, 422);
  const fixed = result.fixed;
  if (role === 'employee' && fixed.confirmReasons.includes('employee_limit')) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Amount exceeds employee limit. Owner approval is required.' } }, 403);
  }
  if (savedId && !MONEY.has(wrong.action.intent)) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Only money entries can be fixed after saving; undo and say it again.' } }, 422);
  }

  if (confirmationId) {
    const pending = getPendingConfirmation(shopId, confirmationId);
    if (pending?.status === 'pending') pending.status = 'cancelled'; // replaced by the edited entry
  }
  if (savedId) {
    const undone = await persistUndoById(shopId, savedId);
    if (!undone) return c.json({ error: { code: 'CONFLICT', message: 'Ye entry mili nahi ya pehle hi undo ho chuki hai.' } }, 409);
  }

  const execution = await executeAction({
    shopId,
    userId,
    role,
    env: fixed,
    memory,
    layerUsed: fixed.layer,
    latencyMs: Math.max(0, Math.round((performance.now() - t0) * 100) / 100),
    language,
    publicBaseUrl: linkBase(c),
  });

  const events: CorrectionEvent[] = result.corrections.map(k => ({ ...k, raw: wrong.raw, wrong, fixed }));
  const stored = await persistLearned(shopId, events);
  const learned = stored.rows.map((r, i) => {
    const field = r.field as LearnField;
    return {
      field,
      phrase: r.phrase,
      value: r.value,
      label: result.corrections[i]?.label ?? learnedLabel(memory, field, r.value),
      count: r.count,
      learnable: isLearnable(field, r.value),
      trusted: isLearnable(field, r.value) && isTrusted(r),
    };
  });
  const words = learned.filter(l => l.learnable);
  const note = stored.error === 'needs_migration_005'
    ? ' Seekhna abhi band hai: database me supabase/migrations/005_learning.sql chalani hai.'
    : stored.error
      ? ' Seekhne me dikkat aayi, entry phir bhi theek ho gayi.'
      : words.length
        ? ' ' + words.map(l => l.trusted
          ? `Sikh liya ✓ "${l.phrase}" = ${l.label}.`
          : `Yaad rakha: "${l.phrase}" = ${l.label} (${TRUST_AT - l.count} baar aur sahi karoge to pakka seekh lunga).`).join(' ')
        : '';

  const latencyMs = Math.max(0, Math.round((performance.now() - t0) * 100) / 100);
  metrics.record({ endpoint: '/fix', layerUsed: fixed.layer, latencyMs, intent: fixed.action.intent, route: fixed.route });
  return c.json({
    ...execution,
    reply: `Theek kar diya: ${cardText(fixed)}.${note}`,
    action: fixed.action,
    envelope: fixed,
    needsConfirmation: false,
    layerUsed: fixed.layer,
    latencyMs,
    learned,
    ...(stored.error ? { learningError: stored.error } : {}),
  });
});
