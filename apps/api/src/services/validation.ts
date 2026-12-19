// OWNER: Jaivin (apps/api). Strict Zod validation + hallucinated-ID guard for every AI output.
// AI output is ALWAYS treated as untrusted input: validated against the shared Envelope schema
// from @vyapaar/core and passed through deterministic safetyCheck().
import { z } from 'zod';
import {
  Envelope,
  safetyCheck,
  type ItemRef,
  type PartyRef,
  type SafetyContext,
  type ShopMemory,
} from '@vyapaar/core';

let cachedJsonSchema: Record<string, unknown> | undefined;

/** JSON Schema derived directly from Yash's shared Zod Envelope contract. */
export function getEnvelopeJsonSchema(): Record<string, unknown> {
  if (!cachedJsonSchema) {
    cachedJsonSchema = z.toJSONSchema(Envelope) as Record<string, unknown>;
  }
  return cachedJsonSchema;
}

function stripJsonFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function sanitizePartyRef(ref: PartyRef, memory: ShopMemory): PartyRef {
  if (ref.id) {
    const match = memory.parties.find(p => p.id === ref.id);
    if (match) {
      return { ...ref, id: match.id, name: match.name, type: match.type, isNew: false };
    }
    // AI hallucinated an ID not in this shop's memory — force new_party confirmation.
    const { id: _dropped, ...rest } = ref;
    return { ...rest, isNew: true };
  }
  const byName = memory.parties.find(p => p.name.toLowerCase() === ref.name.trim().toLowerCase());
  if (byName) {
    return { ...ref, id: byName.id, name: byName.name, type: byName.type, isNew: false };
  }
  return { ...ref, isNew: true };
}

function sanitizeItemRef(ref: ItemRef, memory: ShopMemory): ItemRef {
  if (ref.id) {
    const match = memory.items.find(i => i.id === ref.id);
    if (match) {
      return { ...ref, id: match.id, name: match.name, isNew: false };
    }
    // AI hallucinated an ID not in this shop's memory — force new_item confirmation.
    const { id: _dropped, ...rest } = ref;
    return { ...rest, isNew: true };
  }
  const byName = memory.items.find(i => i.name.toLowerCase() === ref.name.trim().toLowerCase());
  if (byName) {
    return { ...ref, id: byName.id, name: byName.name, isNew: false };
  }
  return { ...ref, isNew: true };
}

function normalizeActionRefs(env: Envelope, memory: ShopMemory): Envelope {
  const at = env.at ?? new Date().toISOString();
  const action = structuredClone(env.action);

  if ('party' in action && action.party) {
    action.party = sanitizePartyRef(action.party, memory);
  }
  if ('item' in action && action.item) {
    action.item = sanitizeItemRef(action.item, memory);
  }
  if ('items' in action && Array.isArray(action.items)) {
    action.items = action.items.map(line => ({ ...line, item: sanitizeItemRef(line.item, memory) }));
  }
  if ('splits' in action && Array.isArray(action.splits)) {
    action.splits = action.splits.map(s => ({ ...s, paidAt: s.paidAt ?? at }));
  }

  const route: Envelope['route'] =
    action.intent === 'chat'
      ? 'l3'
      : action.intent === 'query_balance' || action.intent === 'query_summary'
        ? env.confidence >= 0.8 ? 'answer' : 'l3'
        : env.confidence >= 0.8 ? 'card' : 'l3';

  return { ...env, action, route, at };
}

export type ValidationResult =
  | { ok: true; envelope: Envelope }
  | { ok: false; reason: 'invalid_json' | 'invalid_schema'; error: string };

/** Parses, validates against Envelope schema, guards entity IDs, and runs deterministic safetyCheck(). */
export function validateAiEnvelope(
  rawText: string,
  originalText: string,
  memory: ShopMemory,
  layer: 'L2' | 'L3',
  safetyCtx: SafetyContext = {},
): ValidationResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonFences(rawText));
  } catch (err) {
    return { ok: false, reason: 'invalid_json', error: err instanceof Error ? err.message : 'Invalid JSON' };
  }

  if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
    return { ok: false, reason: 'invalid_schema', error: 'AI response must be a JSON object' };
  }

  // Stamp trustworthy metadata controlled by the server before strict Zod parsing.
  const obj = parsedJson as Record<string, unknown>;
  let action = obj.action;
  if (action && typeof action === 'object' && !Array.isArray(action)) {
    const a = action as Record<string, unknown>;
    if ((a.intent === 'sale' || a.intent === 'payment_in' || a.intent === 'payment_out') && a.splits == null) {
      // Leave empty so safetyCheck flags split_mismatch / asks "pakka?" rather than rejecting or guessing.
      action = { ...a, splits: [] };
    }
  }
  const candidate = {
    ...obj,
    action,
    layer,
    raw: typeof obj.raw === 'string' && obj.raw.trim() ? obj.raw : originalText,
    needsConfirm: false,
    confirmReasons: [],
    route: typeof obj.route === 'string' ? obj.route : 'l3',
  };

  const result = Envelope.safeParse(candidate);
  if (!result.success) {
    return {
      ok: false,
      reason: 'invalid_schema',
      error: result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }

  const guarded = normalizeActionRefs(result.data, memory);
  return { ok: true, envelope: safetyCheck(guarded, memory, safetyCtx) };
}

export function fallbackChatEnvelope(text: string, layer: 'L2' | 'L3' = 'L3'): Envelope {
  return {
    action: { intent: 'chat', text },
    confidence: 0,
    layer,
    route: 'l3',
    needsConfirm: false,
    confirmReasons: [],
    raw: text,
    at: new Date().toISOString(),
  };
}
