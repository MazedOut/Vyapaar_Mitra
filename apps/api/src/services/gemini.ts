// OWNER: Hardik (apps/api). Gemini calls. Key and model id ONLY from env (never sent to the browser).
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { Envelope, type DaySummary, type ShopMemory } from '@vyapaar/core';
import { parsePrompt, advicePrompt } from './prompts';

const ai = () => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const model = () => process.env.GEMINI_MODEL ?? '';

export async function geminiParse(text: string, memory: ShopMemory): Promise<Envelope> {
  const res = await ai().models.generateContent({
    model: model(),
    contents: parsePrompt(text, memory),
    config: { responseMimeType: 'application/json', responseJsonSchema: z.toJSONSchema(Envelope) },
  });
  return Envelope.parse(JSON.parse(res.text ?? '{}'));
}

export async function geminiAdvice(question: string, summary?: DaySummary): Promise<string> {
  const res = await ai().models.generateContent({ model: model(), contents: advicePrompt(question, summary) });
  return res.text ?? '';
}
