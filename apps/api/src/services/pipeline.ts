// OWNER: Jaivin (apps/api). Core message orchestration pipeline:
// L1 (core parser) -> L2 (Ollama Gemma) -> L3 (Gemini Flash) -> Zod validate -> safetyCheck -> DataPort + Audit log.
import {
  answerDuesTotal,
  answerPayablesTotal,
  asksPayables,
  answerPrice,
  answerPurchases,
  answerSales,
  answerTopDebtor,
  applyOrderChanges,
  canRemind,
  cardText,
  closestParties,
  confirmQuestion,
  amountSaid,
  entryBlock,
  isSaved,
  orderMessage,
  periodStart,
  QUESTION_NEEDS,
  REMINDER_GAP_DAYS,
  safetyCheck,
  understand,
  waLink,
  withL1Hints,
  type Action,
  type DaySummary,
  type Envelope,
  type OrderLine,
  type SafetyContext,
  type ShopMemory,
} from '@vyapaar/core';
import { buildAnalyticsBundle } from './analyticsData';
import { getConfig } from './env';
import {
  FRIENDLY_ADVICE_FALLBACK,
  geminiAdviceDetailed,
  geminiParseDetailed,
  type GeminiAdviceOutcome,
  type GeminiParseOutcome,
} from './gemini';
import { buildSupplierOrderDraft, buildUdhaarReminder, type CustomerLanguage } from './links';
import { metrics, type LayerUsed } from './metrics';
import { ollamaParse, type OllamaParseResult } from './ollama';
import type { AdviceContext, ReorderHint } from './prompts';
import {
  addToReorderList,
  createPendingConfirmation,
  getActiveReorderList,
  getBalanceOf,
  getBalances,
  getKhataToken,
  getLastPricesSnapshot,
  getShopState,
  getTodaySummary,
  loadShopMemory,
  persistAction,
  persistReminder,
  persistSideEffect,
  persistUndoLast,
  recordAudit,
  recordLastPurchasePrices,
  resolveUserRole,
  type UserRole,
} from './store';
import { fallbackChatEnvelope } from './validation';
import { offlineAdvice } from './offlineAdvice';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export interface PipelineDeps {
  ollamaParse: (text: string, memory: ShopMemory, opts?: { reorderList?: ReorderHint[]; safetyCtx?: SafetyContext }) => Promise<OllamaParseResult>;
  geminiParse: (text: string, memory: ShopMemory, opts?: { reorderList?: ReorderHint[]; safetyCtx?: SafetyContext }) => Promise<GeminiParseOutcome>;
  geminiAdvice: (question: string, context?: AdviceContext | DaySummary) => Promise<GeminiAdviceOutcome>;
}

const defaultDeps: PipelineDeps = {
  ollamaParse: (text, memory, opts) => ollamaParse(text, memory, opts),
  geminiParse: (text, memory, opts) => geminiParseDetailed(text, memory, opts),
  geminiAdvice: (question, context) => geminiAdviceDetailed(question, context),
};

export interface MessageRequest {
  shopId: string;
  userId: string;
  text: string;
  role?: UserRole;
  language?: CustomerLanguage;
  publicBaseUrl?: string;
  source?: 'voice' | 'text' | 'photo';
}

export interface MessageLinks {
  whatsapp?: string;
  upi?: string;
  khata?: string;
}

export interface MessageResponse {
  reply: string;
  action: Action;
  envelope: Envelope;
  needsConfirmation: boolean;
  confirmQuestion?: string;
  confirmationId?: string;
  blocked?: boolean;
  layerUsed: LayerUsed;
  latencyMs: number;
  saved?: { id: string; savedAt: string };
  /** Set when an undo really undid something: which kind of entry it was. */
  undone?: { intent: string };
  auditId?: string;
  links?: MessageLinks;
  orderDraft?: ReturnType<typeof buildSupplierOrderDraft>;
  /**
   * A name that is in no khata: the 2 closest names as buttons. `text` is the sentence again with that name in it
   * (send it as the next message), `partyId` the khata it points to.
   */
  options?: { label: string; partyId: string; text: string }[];
  /** Label shown on the answer card (e.g. "Salah" for Gemini advice). */
  label?: string;
  isAdvice?: boolean;
  fallbackReason?: string;
}

export async function parseWithLayers(
  text: string,
  memory: ShopMemory,
  opts: {
    reorderList?: ReorderHint[];
    role?: UserRole;
    employeeLimit?: number;
    currentBalance?: number;
    orderDraftOpen?: boolean;
    deps?: Partial<PipelineDeps>;
  } = {},
): Promise<{ envelope: Envelope; layerUsed: LayerUsed; latencyMs: number; fallbackReason?: string; nameGuess?: { id: string; name: string } }> {
  const deps: PipelineDeps = { ...defaultDeps, ...(opts.deps ?? {}) };
  const t0 = performance.now();
  const elapsed = () => Math.max(0, Math.round((performance.now() - t0) * 100) / 100);
  const safetyCtx = {
    role: opts.role,
    employeeLimit: opts.employeeLimit,
    currentBalance: opts.currentBalance,
    orderDraftOpen: opts.orderDraftOpen,
  };

  // Layer 1: deterministic core engine parser (~0.3 ms)
  const l1 = understand(text, memory, safetyCtx);
  // A name in no khata (fuzzy + learned words) is only L1's guess ("Bablu", "Chukane"): L2/L3 look at it first, with
  // the shop's party list, before anything says "nahi mila" or asks to add a new name.
  const unknownName = 'party' in l1.action && Boolean(l1.action.party?.isNew);
  if (l1.route !== 'l3' && l1.action.intent !== 'chat' && l1.confidence >= 0.8 && !unknownName) {
    return { envelope: l1, layerUsed: 'L1', latencyMs: elapsed() };
  }
  // an entry that may never be saved (₹0, minus, "nahi diye", "kal dega"): no AI can make it savable, so no AI call
  const l1Block = entryBlock(l1);
  if (amountSaid(text) || (l1Block && l1Block !== 'zero_amount')) return { envelope: l1, layerUsed: 'L1', latencyMs: elapsed() };
  // What L2/L3 made of a sentence whose name is in no khata. A question may use their reading of the name
  // ("Kaku ka kitna baaki" -> Kamla Devi). An entry may not: writing to a khata L1 could not find stays the owner's
  // choice, so L1's "new name, pakka?" card stands and the AI's guess becomes the first name button. Exception: a
  // "name" L1 itself doubted (verb or common word, confidence 0.6 or less) is replaced by the AI's reading.
  const READS = new Set(['query_balance', 'query_summary', 'query_data', 'advice']);
  const settleName = (ai: Envelope, layer: LayerUsed, fallbackReason?: string) => {
    const p = 'party' in ai.action ? ai.action.party : undefined;
    if (unknownName && l1.confidence > 0.6 && !READS.has(ai.action.intent) && p?.id && !p.isNew) {
      return { envelope: l1, layerUsed: 'L1' as LayerUsed, latencyMs: elapsed(), fallbackReason: `${fallbackReason ? fallbackReason + '|' : ''}${layer}:name_guess`, nameGuess: { id: p.id, name: p.name } };
    }
    return { envelope: ai, layerUsed: layer, latencyMs: elapsed(), ...(fallbackReason ? { fallbackReason } : {}) };
  };

  // Layer 2: local Gemma via Ollama
  const l2 = await deps.ollamaParse(text, memory, { reorderList: opts.reorderList, safetyCtx });
  if (l2.ok && l2.envelope.action.intent !== 'chat' && l2.envelope.confidence >= 0.8) {
    return settleName(safetyCheck(withL1Hints({ ...l2.envelope, layer: 'L2' }, l1, memory), memory, safetyCtx), 'L2');
  }
  const l2FailReason = l2.ok ? 'chat_intent' : l2.reason;

  // Layer 3: cloud Gemini Flash
  const l3 = await deps.geminiParse(text, memory, { reorderList: opts.reorderList, safetyCtx });
  if (l3.ok && unknownName && l3.envelope.action.intent === 'chat') {
    // L3 had nothing better for a sentence L1 understood except for the name: L1's reading stands ("pakka?" / buttons)
    return { envelope: l1, layerUsed: 'L1', latencyMs: elapsed(), fallbackReason: `L2:${l2FailReason}|L3:chat` };
  }
  if (l3.ok) {
    return settleName(safetyCheck(withL1Hints({ ...l3.envelope, layer: 'L3' }, l1, memory), memory, safetyCtx), 'L3', `L2:${l2FailReason}`);
  }

  // L2 and L3 both failed on a sentence L1 only escalated because of a name in no khata: L1's reading stands. Safe:
  // a write with a new name always asks "pakka?" (new_party), a question answers "not found" with name buttons.
  if (!l2.ok && unknownName) {
    return {
      envelope: l1,
      layerUsed: 'L1',
      latencyMs: elapsed(),
      fallbackReason: `L2:${l2FailReason}|L3:${l3.reason}`,
    };
  }

  // If Gemini is unavailable/invalid, preserve Ollama's valid chat envelope if we got one, else safe chat fallback.
  if (l2.ok) {
    return {
      envelope: safetyCheck(withL1Hints({ ...l2.envelope, layer: 'L2' }, l1, memory), memory, safetyCtx),
      layerUsed: 'L2',
      latencyMs: elapsed(),
      fallbackReason: `L3:${l3.reason}`,
    };
  }

  return {
    envelope: safetyCheck(fallbackChatEnvelope(text, 'L3'), memory, safetyCtx),
    layerUsed: 'L3',
    latencyMs: elapsed(),
    fallbackReason: `L2:${l2FailReason}|L3:${l3.reason}`,
  };
}

/** Name buttons for a name that is in no khata: the 2 closest parties, each with the sentence re-said with that name. */
function nameOptions(env: Envelope, memory: ShopMemory, guess?: { id: string; name: string }): MessageResponse['options'] {
  const a = env.action;
  if (!('party' in a) || !a.party || a.party.id) return undefined;
  const heard = a.party.heard ?? a.party.name;
  const type = a.intent === 'purchase' || a.intent === 'payment_out' || a.intent === 'order_draft' ? 'supplier' : a.intent === 'sale' || a.intent === 'payment_in' ? 'customer' : undefined;
  const said = env.raw ?? '';
  const first = guess ? memory.parties.filter(p => p.id === guess.id) : [];
  const rest = closestParties(heard, memory, 3, type).filter(p => !first.some(f => f.id === p.id));
  return [...first, ...rest].slice(0, 2).map(p => {
    const re = new RegExp([heard, a.party!.name].filter(Boolean).map(x => x!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
    return { label: p.name, partyId: p.id, text: re.test(said) ? said.replace(re, p.name) : `${p.name}: ${said}` };
  });
}
const orNames = (opts: MessageResponse['options']) => (opts?.length ? ` Kya aapka matlab ${opts.map(o => o.label).join(' ya ')} hai?` : '');

async function buildAdviceContext(shopId: string, memory: ShopMemory): Promise<AdviceContext> {
  const [summary, balances] = await Promise.all([
    getTodaySummary(shopId).catch(() => undefined),
    getBalances(shopId).catch(() => []),
  ]);
  const topDues = balances
    .filter(b => b.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 5)
    .map(({ name, type, balance }) => ({ name, type, balance }));
  return {
    shopName: memory.shopName,
    summary,
    topDues,
    reorderList: getActiveReorderList(shopId).map(r => r.name),
    items: memory.items.map(i => ({ name: i.name, unit: i.unit, sellPrice: i.sellPrice, buyPrice: i.buyPrice })),
  };
}

export async function handleMessage(req: MessageRequest, depsOverride?: Partial<PipelineDeps>): Promise<MessageResponse> {
  const deps: PipelineDeps = { ...defaultDeps, ...(depsOverride ?? {}) };
  const t0 = performance.now();
  const elapsed = () => Math.max(0, Math.round((performance.now() - t0) * 100) / 100);
  const cfg = getConfig();
  const shopId = req.shopId.trim() || 'demo-shop';
  const userId = req.userId.trim() || 'owner';
  const text = req.text.trim();
  const baseUrl = (req.publicBaseUrl ?? cfg.publicBaseUrl).replace(/\/+$/, '');

  const [memory, role] = await Promise.all([
    loadShopMemory(shopId),
    resolveUserRole(shopId, userId, req.role),
  ]);
  const reorderList = getActiveReorderList(shopId);
  const orderDraftOpen = Boolean(getShopState(shopId).openOrderDraft);

  const parsed = await parseWithLayers(text, memory, { reorderList, role, orderDraftOpen, deps });
  let env = req.source ? { ...parsed.envelope, source: req.source } : parsed.envelope;
  const layerUsed = parsed.layerUsed;
  let fallbackReason = parsed.fallbackReason;

  // Last word on what may be written, whichever layer read it: never a ₹0 or minus entry, never "nahi diye" /
  // "kal dega" as a payment. A known party gets their balance instead; nothing is saved either way.
  const block = entryBlock(env) ?? amountSaid(text);
  let blockNote = '';
  if (block) {
    const a0 = env.action;
    const party = 'party' in a0 && a0.party?.id ? a0.party : undefined;
    fallbackReason = fallbackReason ? `${fallbackReason}|blocked:${block}` : `blocked:${block}`;
    if ((block === 'negation' || block === 'future') && party) {
      blockNote = block === 'future' ? 'Abhi entry nahi ki (paise aane par bolna). ' : 'Theek hai, koi entry nahi ki. ';
      env = { ...env, action: { intent: 'query_balance', party }, route: 'answer', needsConfirm: false, confirmReasons: [] };
    } else {
      const reply = block === 'negative_amount' ? 'Minus amount ki entry nahi hoti. Entry save nahi ki: sahi amount bolo.'
        : block === 'zero_amount' ? '₹0 ki entry nahi hoti. Entry save nahi ki: sahi amount bolo.'
        : 'Theek hai, koi entry nahi ki.';
      const chat = { ...env, action: { intent: 'chat' as const, text }, route: 'l3' as const, needsConfirm: false, confirmReasons: [] };
      metrics.record({ endpoint: '/message', layerUsed, latencyMs: elapsed(), intent: 'chat', route: 'l3', fallbackReason });
      return { reply, action: chat.action, envelope: chat, needsConfirmation: false, blocked: true, layerUsed, latencyMs: elapsed(), fallbackReason };
    }
  }

  // Enrich safetyCheck with live party balance for udhaar credit-limit enforcement.
  if (
    'party' in env.action &&
    env.action.party?.id &&
    'splits' in env.action &&
    env.action.splits.some(s => s.method === 'udhaar' && s.amount > 0)
  ) {
    try {
      const b = await getBalanceOf(shopId, env.action.party.id);
      env = safetyCheck(env, memory, { role, currentBalance: b.balance });
    } catch {
      env = safetyCheck(env, memory, { role });
    }
  } else {
    env = safetyCheck(env, memory, { role });
  }

  const recordAndReturn = (res: Omit<MessageResponse, 'latencyMs'>): MessageResponse => {
    const latencyMs = elapsed();
    metrics.record({
      endpoint: '/message',
      layerUsed: res.layerUsed,
      latencyMs,
      intent: res.action.intent,
      route: res.envelope.route,
      fallbackReason: res.fallbackReason,
    });
    return { ...res, latencyMs };
  };

  // Advice / chat -> friendly Hinglish "mitra" reply grounded in shop data, labelled "Salah" (never written to DB)
  if (env.action.intent === 'chat' || env.action.intent === 'advice') {
    const isAdvice = env.action.intent === 'advice' || env.action.intent === 'chat';
    // Avoid doubling latency with a second cloud call if Gemini parse just failed in this same request.
    if (fallbackReason && /(?:^|\|)L3:(?:unconfigured|timeout|api_error)(?:\||$)/.test(fallbackReason)) {
      const ctx = await buildAdviceContext(shopId, memory).catch(() => undefined);
      return recordAndReturn({
        reply: offlineAdvice(text, ctx) || FRIENDLY_ADVICE_FALLBACK,
        action: env.action,
        envelope: env,
        needsConfirmation: false,
        layerUsed: 'L3',
        isAdvice,
        label: 'Salah',
        fallbackReason,
      });
    }
    const ctx = await buildAdviceContext(shopId, memory);
    const advice = await deps.geminiAdvice(text, ctx);
    if (advice.fallbackReason) {
      fallbackReason = fallbackReason ? `${fallbackReason}|advice:${advice.fallbackReason}` : `advice:${advice.fallbackReason}`;
    }
    return recordAndReturn({
      reply: advice.ok ? advice.answer : offlineAdvice(text, ctx),
      action: env.action,
      envelope: env,
      needsConfirmation: false,
      layerUsed: 'L3',
      isAdvice,
      label: 'Salah',
      fallbackReason,
    });
  }

  // Hard RBAC: employees can NEVER undo/delete.
  if (role === 'employee' && env.action.intent === 'undo') {
    return recordAndReturn({
      reply: 'Employee entry undo ya delete nahi kar sakta — owner se permission chahiye.',
      action: env.action,
      envelope: env,
      needsConfirmation: true,
      confirmQuestion: 'Owner ki permission chahiye.',
      blocked: true,
      layerUsed,
      fallbackReason,
    });
  }

  // Hard RBAC: employees cannot view shop totals (SRS 5.5).
  if (role === 'employee' && (env.action.intent === 'query_summary' || (env.action.intent === 'query_data' && env.action.question !== 'price'))) {
    return recordAndReturn({
      reply: 'Total aur udhaar ka summary sirf shop owner dekh sakta hai.',
      action: env.action,
      envelope: env,
      needsConfirmation: false,
      blocked: true,
      layerUsed,
      fallbackReason,
    });
  }

  // Confirmation gate ("pakka?"): big amounts, undo/edits/deletes, new party/item, split mismatch, over credit limit, employee limit
  const mustConfirm = env.needsConfirm || env.action.intent === 'undo';
  if (mustConfirm) {
    const pending = createPendingConfirmation({
      shopId,
      userId,
      role,
      envelope: env,
      layerUsed,
      latencyMs: elapsed(),
    });
    const options = env.confirmReasons.includes('new_party') ? nameOptions(env, memory, parsed.nameGuess) : undefined;
    const question = (confirmQuestion(env) ?? 'Pakka?') + orNames(options);
    return recordAndReturn({
      ...(options?.length ? { options } : {}),
      reply: question,
      action: env.action,
      envelope: env,
      needsConfirmation: true,
      confirmQuestion: question,
      confirmationId: pending.confirmationId,
      layerUsed,
      fallbackReason,
    });
  }

  const execution0 = await executeAction({
    shopId,
    userId,
    role,
    env,
    memory,
    layerUsed,
    latencyMs: elapsed(),
    language: req.language,
    publicBaseUrl: baseUrl,
  });

  const execution = blockNote ? { ...execution0, reply: blockNote + execution0.reply } : execution0;
  return recordAndReturn({
    ...execution,
    action: env.action,
    envelope: env,
    needsConfirmation: false,
    layerUsed,
    fallbackReason,
  });
}

export async function executeAction(params: {
  shopId: string;
  userId: string;
  role: UserRole;
  env: Envelope;
  memory: ShopMemory;
  layerUsed: LayerUsed;
  latencyMs: number;
  language?: CustomerLanguage;
  publicBaseUrl?: string;
}): Promise<{
  reply: string;
  saved?: { id: string; savedAt: string };
  undone?: { intent: string };
  auditId?: string;
  links?: MessageLinks;
  orderDraft?: ReturnType<typeof buildSupplierOrderDraft>;
  options?: MessageResponse['options'];
}> {
  const { shopId, userId, role, env, memory, layerUsed, latencyMs, publicBaseUrl } = params;
  const state = getShopState(shopId);
  const a = env.action;

  if (a.intent === 'undo') {
    const lastAudit = [...state.auditLog].reverse().find(x => x.status === 'active');
    if (lastAudit && lastAudit.intent === 'price_set') {
      const undoneViaPort = state.data.undoPriceSet
        ? await state.data.undoPriceSet(lastAudit.txId ?? '', lastAudit.meta?.itemId, lastAudit.meta?.previousPrice)
        : false;
      if (!undoneViaPort && lastAudit.meta?.itemId && lastAudit.meta.previousPrice !== undefined) {
        const item = memory.items.find(i => i.id === lastAudit.meta!.itemId);
        if (item) {
          item.sellPrice = lastAudit.meta.previousPrice;
          const a0 = lastAudit.action;
          // Fallback where undo_price isn't available: write the old price back (nothing is deleted).
          await persistSideEffect(shopId, {
            ...lastAudit.envelope,
            action: { intent: 'price_set', item: { id: item.id, name: item.name }, price: item.sellPrice, unit: a0.intent === 'price_set' ? a0.unit : item.unit },
            raw: `undo: ${lastAudit.envelope.raw}`,
          });
        }
      } else if (undoneViaPort && lastAudit.meta?.itemId && lastAudit.meta.previousPrice !== undefined) {
        const item = memory.items.find(i => i.id === lastAudit.meta!.itemId);
        if (item) item.sellPrice = lastAudit.meta.previousPrice;
      }
      lastAudit.status = 'undone';
      lastAudit.undoneAt = new Date().toISOString();
      lastAudit.undoneBy = userId;
      return { reply: 'Last price update undo kar diya hai (record safe hai, delete nahi hua).', undone: { intent: 'price_set' } };
    }
    if (lastAudit && lastAudit.intent === 'limit_set') {
      if (lastAudit.meta?.itemId) {
        await state.data.setCreditLimit?.(lastAudit.meta.itemId, lastAudit.meta.previousPrice ?? null);
        const p = memory.parties.find(x => x.id === lastAudit.meta!.itemId);
        if (p) {
          if (lastAudit.meta.previousPrice && lastAudit.meta.previousPrice > 0) p.creditLimit = lastAudit.meta.previousPrice;
          else delete p.creditLimit;
        }
      }
      lastAudit.status = 'undone';
      lastAudit.undoneAt = new Date().toISOString();
      lastAudit.undoneBy = userId;
      return { reply: 'Credit limit change undo kar diya hai.', undone: { intent: 'limit_set' } };
    }
    if (lastAudit && lastAudit.intent === 'reminder') {
      if (lastAudit.txId) await state.data.dismissReminder?.(lastAudit.txId).catch(() => {});
      lastAudit.status = 'undone';
      lastAudit.undoneAt = new Date().toISOString();
      lastAudit.undoneBy = userId;
      return { reply: 'Reminder entry undo kar di hai.', undone: { intent: 'reminder' } };
    }
    if (lastAudit && lastAudit.intent === 'stock_signal') {
      if (state.data.undoStockSignal && lastAudit.txId) {
        await state.data.undoStockSignal(lastAudit.txId).catch(() => false);
      }
      if (lastAudit.meta?.reorderName) {
        const reorder = state.reorderList.find(
          r => r.active && r.name.toLowerCase() === lastAudit.meta!.reorderName!.toLowerCase(),
        );
        if (reorder) reorder.active = false;
      }
      lastAudit.status = 'undone';
      lastAudit.undoneAt = new Date().toISOString();
      lastAudit.undoneBy = userId;
      return { reply: 'Last reorder list entry undo kar di hai (record safe hai, delete nahi hua).', undone: { intent: 'stock_signal' } };
    }
    const undone = await persistUndoLast(shopId);
    if (!undone) return { reply: 'Undo karne ke liye koi active entry nahi mili.' };
    // Mark matching active audit entry as undone (never delete).
    const matchAudit =
      [...state.auditLog].reverse().find(x => x.status === 'active' && x.txId === undone.undoneId) ??
      [...state.auditLog].reverse().find(x => x.status === 'active');
    if (matchAudit) {
      matchAudit.status = 'undone';
      matchAudit.undoneAt = new Date().toISOString();
      matchAudit.undoneBy = userId;
    }
    return {
      reply: 'Last entry undo kar di hai (record safe hai, delete nahi hua).',
      undone: { intent: matchAudit?.intent ?? 'entry' },
    };
  }

  if (a.intent === 'query_balance') {
    if (!a.party.id) {
      const options = nameOptions(env, memory);
      return { reply: `${a.party.name} khate me nahi mila.${orNames(options)}`, ...(options?.length ? { options } : {}) };
    }
    const b = await getBalanceOf(shopId, a.party.id);
    if (b.balance <= 0) {
      return { reply: `${b.name} ka koi baaki nahi hai (${inr(0)}).` };
    }
    const token = await getKhataToken(shopId, b.id).catch(() => '');
    const khataUrl = publicBaseUrl && token ? `${publicBaseUrl}/k/${encodeURIComponent(token)}` : undefined;
    const lang = params.language ?? state.partyLanguages[b.id] ?? 'hinglish';
    const rem = buildUdhaarReminder({
      memory,
      customerName: b.name,
      phone: b.phone,
      balance: b.balance,
      language: lang,
      khataUrl,
    });
    return {
      reply: `${b.name} ka ${inr(b.balance)} baaki hai.`,
      links: { whatsapp: rem.url, upi: rem.upiUrl || undefined, khata: khataUrl },
    };
  }

  if (a.intent === 'query_summary') {
    const sum = await getTodaySummary(shopId);
    return {
      reply: `Aaj ka hisaab: total ${inr(sum.total)} (${sum.entries} entries) · UPI ${inr(sum.upi)}, cash ${inr(sum.cash)}, udhaar diya ${inr(sum.udhaarGiven)}, udhaar wapas ${inr(sum.udhaarBack)}.`,
    };
  }

  // v1.3: Data questions answered locally from DataPort — ZERO AI calls.
  if (a.intent === 'query_data') {
    const needs = QUESTION_NEEDS[a.question];
    const period = a.period ?? 'week';
    const since = a.question === 'price' ? new Date(Date.now() - 180 * 86_400_000).toISOString() : periodStart(period);
    const [balances, purchases] = await Promise.all([
      needs.includes('balances') ? getBalances(shopId) : Promise.resolve([]),
      needs.includes('purchases') ? (state.data.purchases?.(since) ?? Promise.resolve([])) : Promise.resolve([]),
    ]);
    if (a.question === 'dues_total') return { reply: asksPayables(env.raw) ? answerPayablesTotal(balances) : answerDuesTotal(balances) };
    if (a.question === 'top_debtor') return { reply: answerTopDebtor(balances) };
    if (a.question === 'purchases') return { reply: answerPurchases(purchases, period) };
    if (a.question === 'sales') {
      const daysCount = period === 'today' ? 1 : period === 'week' ? 7 : 30;
      const bundle = await buildAnalyticsBundle(shopId, daysCount);
      const daySummaries: DaySummary[] = bundle.collectionTrend.map(d => ({
        date: d.date,
        total: d.total,
        upi: d.upi,
        cash: d.cash,
        card: d.card,
        udhaarGiven: d.udhaarGiven,
        udhaarBack: d.udhaarCollected,
        entries: d.total > 0 || d.udhaarGiven > 0 ? 1 : 0,
      }));
      return { reply: answerSales(daySummaries, period) };
    }
    if (a.question === 'price' && a.subject) {
      const item = a.subject.id
        ? memory.items.find(i => i.id === a.subject!.id)
        : memory.items.find(i => i.name.toLowerCase() === a.subject!.name.toLowerCase());
      return { reply: answerPrice(a.subject, item, purchases) };
    }
    return { reply: 'Is sawal ka data abhi nahi mila.' };
  }

  if (a.intent === 'reminder') {
    if (!a.party.id) {
      const options = nameOptions(env, memory);
      return { reply: `${a.party.name} khate me nahi mila.${orNames(options)}`, ...(options?.length ? { options } : {}) };
    }
    const b = await getBalanceOf(shopId, a.party.id);
    if (b.balance <= 0) {
      return { reply: `${b.name} ka abhi koi baaki nahi hai, reminder ki zarurat nahi.` };
    }
    // 3-day no-repeat throttle
    const since = new Date(Date.now() - REMINDER_GAP_DAYS * 86_400_000).toISOString();
    const recent = (await state.data.reminders?.(since).catch(() => [])) ?? [];
    const lastSent = recent.find(r => r.partyId === b.id && r.status === 'sent');
    const throttle = canRemind(lastSent?.at);
    if (!throttle.ok) {
      const nextStr = throttle.nextAt ? new Date(throttle.nextAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '3 din baad';
      return {
        reply: `${b.name} ko pichhla reminder 3 din ke andar bheja gaya tha. Agla reminder ${nextStr} ko bhej sakte ho.`,
      };
    }
    const token = await getKhataToken(shopId, b.id).catch(() => '');
    const khataUrl = publicBaseUrl && token ? `${publicBaseUrl}/k/${encodeURIComponent(token)}` : undefined;
    const lang = params.language ?? state.partyLanguages[b.id] ?? 'hinglish';
    const rem = buildUdhaarReminder({
      memory,
      customerName: b.name,
      phone: b.phone,
      balance: b.balance,
      language: lang,
      khataUrl,
    });
    let remId: string | undefined;
    if (state.data.logReminder) {
      remId = await state.data.logReminder(b.id, b.balance).catch(() => undefined);
    } else {
      await persistReminder(shopId, b.id, b.balance);
    }
    const audit = recordAudit({
      shopId,
      userId,
      role,
      intent: a.intent,
      action: a,
      envelope: env,
      layerUsed,
      latencyMs,
      txId: remId,
    });
    return {
      reply: `${b.name} ke liye ${inr(b.balance)} ka WhatsApp reminder aur UPI link ready hai.`,
      links: { whatsapp: rem.url, upi: rem.upiUrl || undefined, khata: khataUrl },
      auditId: audit.auditId,
    };
  }

  if (a.intent === 'limit_set') {
    if (!a.party.id) {
      const options = nameOptions(env, memory);
      return { reply: `${a.party.name} khate me nahi mila.${orNames(options)}`, ...(options?.length ? { options } : {}) };
    }
    const p = memory.parties.find(x => x.id === a.party.id);
    const prevLimit = p?.creditLimit;
    const nextLimit = a.limit > 0 ? a.limit : null;
    await state.data.setCreditLimit?.(a.party.id, nextLimit);
    if (p) {
      if (nextLimit !== null) p.creditLimit = nextLimit;
      else delete p.creditLimit;
    }
    const audit = recordAudit({
      shopId,
      userId,
      role,
      intent: a.intent,
      action: a,
      envelope: env,
      layerUsed,
      latencyMs,
      meta: { itemId: a.party.id, previousPrice: prevLimit },
    });
    return {
      reply: nextLimit !== null
        ? `${a.party.name} ki credit limit ${inr(nextLimit)} set ho gayi.`
        : `${a.party.name} ki credit limit hata di gayi.`,
      auditId: audit.auditId,
    };
  }

  if (a.intent === 'order_draft') {
    const party = a.party.id ? memory.parties.find(p => p.id === a.party.id) : undefined;
    const supplierName = party?.name ?? a.party.name;
    const orderDraft = buildSupplierOrderDraft({
      memory,
      supplierName,
      phone: party?.phone,
      lines: a.items,
      lastPrices: getLastPricesSnapshot(shopId, memory),
      reorderList: getActiveReorderList(shopId),
      language: params.language,
    });
    let orderId: string | undefined;
    if (a.party.id) {
      const savedOrder = state.mode === 'supabase'
        ? await persistSideEffect(shopId, env)
        : await state.data.saveAction(env).catch(() => null);
      orderId = savedOrder?.id;
    }
    state.openOrderDraft = {
      orderId,
      supplierId: party?.id ?? a.party.id,
      supplierName,
      phone: party?.phone,
      lines: a.items.map((l): OrderLine => ({
        itemId: l.item.id,
        name: l.item.name,
        qty: l.qty,
        unit: l.unit,
        lastPrice: l.unitPrice,
      })),
    };
    const addOnNote = orderDraft.addOnSuggestions.length
      ? ` (${orderDraft.addOnSuggestions.length} reorder suggestion add kiye: ${orderDraft.addOnSuggestions.map(x => x.name).join(', ')})`
      : '';
    return {
      reply: `${orderDraft.items.length} item ka WhatsApp order draft ${supplierName} ke liye ready hai${addOnNote}.`,
      links: { whatsapp: orderDraft.url },
      orderDraft,
    };
  }

  if (a.intent === 'order_edit') {
    const draft = state.openOrderDraft;
    if (!draft) {
      return { reply: 'Abhi koi open order draft nahi hai. Pehle bolo: "Sharma se 20 kilo cheeni mangwao".' };
    }
    draft.lines = applyOrderChanges(draft.lines, a.changes, memory);
    const msg = orderMessage(memory.shopName, draft.supplierName, draft.lines);
    const url = waLink(draft.phone, msg);
    const summaryList = draft.lines.length
      ? draft.lines.map(l => `${l.name} ${l.qty} ${l.unit}`).join(', ')
      : '(order khali hai)';
    return {
      reply: `${draft.supplierName} order update ho gaya: ${summaryList}.`,
      links: { whatsapp: url },
    };
  }

  if (a.intent === 'stock_signal') {
    const savedSide = await persistSideEffect(shopId, env); // stock_events 'khatam' closes the reorder cycle
    addToReorderList(shopId, a.item.id, a.item.name, userId);
    const audit = recordAudit({
      shopId,
      userId,
      role,
      intent: a.intent,
      action: a,
      envelope: env,
      layerUsed,
      latencyMs,
      txId: savedSide?.id,
      meta: { reorderName: a.item.name },
    });
    return {
      reply: `${a.item.name} reorder list me add kar diya. Agle supplier order me yaad dila dunga!`,
      auditId: audit.auditId,
    };
  }

  if (a.intent === 'price_set') {
    let previousPrice: number | undefined;
    if (a.item.id) {
      const target = memory.items.find(i => i.id === a.item.id);
      if (target) {
        previousPrice = target.sellPrice;
        target.sellPrice = a.price;
      }
    } else {
      memory.items.push({
        id: 'i' + (memory.items.length + 1),
        name: a.item.name,
        unit: (['kg', 'l', 'pc', 'pkt'].includes(a.unit) ? a.unit : 'pc') as 'kg' | 'l' | 'pc' | 'pkt',
        aliases: [a.item.name.toLowerCase()],
        sellPrice: a.price,
      });
    }
    const savedSide = await persistSideEffect(shopId, env); // items.sell_price + price_history
    const audit = recordAudit({
      shopId,
      userId,
      role,
      intent: a.intent,
      action: a,
      envelope: env,
      layerUsed,
      latencyMs,
      txId: savedSide?.id,
      meta: { itemId: a.item.id, previousPrice },
    });
    return {
      reply: `${a.item.name} ka naya rate ${inr(a.price)}/${a.unit} save kar diya.`,
      auditId: audit.auditId,
    };
  }

  if (isSaved(env)) {
    const saved = await persistAction(shopId, env);
    recordLastPurchasePrices(shopId, env);
    const audit = recordAudit({
      shopId,
      userId,
      role,
      intent: a.intent,
      action: a,
      envelope: env,
      layerUsed,
      latencyMs,
      txId: saved.id,
    });
    return {
      reply: `Save ho gaya: ${cardText(env)}`,
      saved,
      auditId: audit.auditId,
    };
  }

  return { reply: cardText(env) };
}
