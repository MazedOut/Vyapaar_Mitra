// OWNER: Jaivin (apps/api). Prompt text for Gemini.
import type { ShopMemory } from '@vyapaar/core';

export function parsePrompt(text: string, m: ShopMemory) {
  const parties = m.parties.map(p => `${p.id}|${p.name}|${p.type}|${(p.aliases ?? []).join(',')}`).join('\n');
  const items = m.items.map(i => `${i.id}|${i.name}|${i.unit}|${i.sellPrice ?? ''}|${(i.aliases ?? []).join(',')}`).join('\n');
  return `You read one message from an Indian kirana shop owner (Hindi, Gujarati or Hinglish) and return ONE JSON Envelope.
Use only these parties (id|name|type|aliases):\n${parties}\nand items (id|name|unit|price|aliases):\n${items}
If a name is not in the list, set isNew true and leave id empty. Amounts are rupees as numbers. Payment splits must add up to the total.
Questions about balance or today's sales use query_balance / query_summary. Anything else (advice, chit-chat) is intent "chat".
Message: """${text}"""`;
}

export function advicePrompt(q: string, stats: unknown) {
  return `You are Mitra, a friendly business friend to a kirana shop owner. Answer in simple Hinglish, max 3 sentences, using these shop numbers if useful: ${JSON.stringify(stats ?? {})}.\nQuestion: ${q}`;
}
