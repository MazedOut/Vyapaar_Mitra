// OWNER: Hardik (packages/api-client). Browser client for apps/api. apps/web imports only this; never fetch("/api/..") directly.
import { Envelope, type AgentPort, type ShopMemory, type DaySummary } from '@vyapaar/core';

export function createAgent(baseUrl = ''): AgentPort {
  return {
    async parseL3(text: string, memory: ShopMemory) {
      try {
        const r = await fetch(`${baseUrl}/api/parse-l3`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, memory }) });
        return Envelope.parse(await r.json());
      } catch {
        return { action: { intent: 'chat', text }, confidence: 0, layer: 'L3', route: 'l3', needsConfirm: false, confirmReasons: [], raw: text };
      }
    },
    async advice(question: string, summary?: DaySummary) {
      try {
        const r = await fetch(`${baseUrl}/api/advice`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question, summary }) });
        return (await r.json()).answer as string;
      } catch {
        return 'Abhi jawab nahi de pa raha hu, thodi der me try karo.';
      }
    },
  };
}
