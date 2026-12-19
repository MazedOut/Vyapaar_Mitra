// Cross-browser voice transcription fallback (POST /api/transcribe).
// Used automatically when a browser's Web Speech API is unavailable or returns "network" (e.g. Brave, Edge, Firefox, VPN).
import { GoogleGenAI } from '@google/genai';
import { Hono } from 'hono';
import { z } from 'zod';
import { getConfig } from '../services/env';

const TranscribeRequestSchema = z.object({
  audio: z.string().min(1),
  mimeType: z.string().optional(),
  lang: z.enum(['hi-IN', 'gu-IN', 'en-IN']).optional(),
});

const LANG_LABEL: Record<string, string> = {
  'hi-IN': 'Hindi or Hinglish',
  'gu-IN': 'Gujarati or Hinglish',
  'en-IN': 'Indian English or Hinglish',
};

const DATA_URL_RE = /^data:([^;,]+)(?:;[^,]*)?;base64,(.+)$/i;
const ALLOWED_MIME_RE = /^audio\/(?:webm|mp4|mpeg|mp3|ogg|wav|x-wav|aac|flac|m4a)$/i;
const MAX_BASE64_LEN = 5 * 1024 * 1024; // ~3.7 MB raw audio

export function parseAudioInput(raw: string, explicitMime?: string): { mimeType: string; data: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let mime = (explicitMime ?? 'audio/webm').split(';')[0].trim().toLowerCase();
  let data = trimmed;
  const m = DATA_URL_RE.exec(trimmed);
  if (m) {
    mime = m[1].trim().toLowerCase();
    data = m[2].replace(/\s+/g, '');
  } else {
    data = trimmed.replace(/\s+/g, '');
  }
  if (mime === 'audio/x-m4a') mime = 'audio/mp4';
  if (!ALLOWED_MIME_RE.test(mime)) mime = 'audio/webm';
  if (!data || data.length < 16 || data.length > MAX_BASE64_LEN) return null;
  return { mimeType: mime, data };
}

export type AudioTranscriber = (input: {
  data: string;
  mimeType: string;
  lang: string;
}) => Promise<string>;

export async function defaultGeminiAudioTranscribe(input: {
  data: string;
  mimeType: string;
  lang: string;
}): Promise<string> {
  const cfg = getConfig();
  if (!cfg.geminiApiKey || !cfg.geminiModel) {
    throw new Error('GEMINI_UNCONFIGURED');
  }
  const timeoutMs = Math.max(cfg.geminiTimeoutMs, 15_000);
  const ai = new GoogleGenAI({ apiKey: cfg.geminiApiKey, httpOptions: { timeout: timeoutMs } });
  const langHint = LANG_LABEL[input.lang] ?? 'Hindi, Gujarati, or Hinglish';
  const res = await ai.models.generateContent({
    model: cfg.geminiModel,
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType: input.mimeType, data: input.data } },
          {
            text: `Transcribe this short Indian kirana shop voice note verbatim in ${langHint}. Return ONLY the spoken words with no quotes, no explanation, and no extra punctuation. Keep numbers as digits when spoken (e.g. "500", "2 kilo"). If the audio is silent or unintelligible, return an empty string.`,
          },
        ],
      },
    ],
    config: {
      temperature: 0,
      abortSignal: AbortSignal.timeout(timeoutMs),
    },
  });
  return (res.text ?? '').trim().replace(/^["'`]+|["'`]+$/g, '').trim();
}

export function createTranscribeRoute(transcriber: AudioTranscriber = defaultGeminiAudioTranscribe) {
  const route = new Hono();

  route.post('/', async c => {
    const t0 = performance.now();
    const cfg = getConfig();
    if (!cfg.geminiApiKey || !cfg.geminiModel) {
      if (transcriber === defaultGeminiAudioTranscribe) {
        return c.json(
          { error: { code: 'GEMINI_UNCONFIGURED', message: 'Voice backup ke liye GEMINI_API_KEY set nahi hai.' } },
          503,
        );
      }
    }

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: { code: 'BAD_JSON', message: 'Invalid JSON body.' } }, 400);
    }

    const parsed = TranscribeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: { code: 'INVALID_REQUEST', message: 'Audio data missing hai.' } }, 400);
    }

    const audio = parseAudioInput(parsed.data.audio, parsed.data.mimeType);
    if (!audio) {
      return c.json({ error: { code: 'INVALID_AUDIO', message: 'Audio clip sahi nahi hai ya bahut bada hai.' } }, 400);
    }

    try {
      const lang = parsed.data.lang ?? 'hi-IN';
      const text = await transcriber({ data: audio.data, mimeType: audio.mimeType, lang });
      const latencyMs = Math.max(0, Math.round(performance.now() - t0));
      return c.json({ text, latencyMs, model: cfg.geminiModel || 'mock' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transcription failed';
      if (msg === 'GEMINI_UNCONFIGURED') {
        return c.json(
          { error: { code: 'GEMINI_UNCONFIGURED', message: 'Voice backup ke liye GEMINI_API_KEY set nahi hai.' } },
          503,
        );
      }
      console.error('[transcribe] failed:', msg);
      return c.json(
        { error: { code: 'TRANSCRIBE_FAILED', message: 'Voice samajh nahi aayi. Dobara bolo ya neeche type karo.' } },
        502,
      );
    }
  });

  return route;
}

export const transcribeRoute = createTranscribeRoute();
