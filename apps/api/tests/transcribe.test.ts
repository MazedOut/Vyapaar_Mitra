import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { createTranscribeRoute, parseAudioInput } from '../src/routes/transcribe';

describe('POST /api/transcribe (cross-browser voice fallback)', () => {
  it('parses base64 data URLs with codecs cleanly', () => {
    const res = parseAudioInput('data:audio/webm;codecs=opus;base64,UklGRgAAAABXQVZFZm10IBIAAA==', 'audio/webm');
    assert.ok(res);
    assert.equal(res.mimeType, 'audio/webm');
    assert.equal(res.data, 'UklGRgAAAABXQVZFZm10IBIAAA==');
  });

  it('transcribes valid audio via transcriber and returns text + latency', async () => {
    const testApp = new Hono();
    testApp.route(
      '/api/transcribe',
      createTranscribeRoute(async input => {
        assert.equal(input.mimeType, 'audio/webm');
        assert.equal(input.lang, 'hi-IN');
        return 'Ramesh ko 500 udhaar';
      }),
    );

    const res = await testApp.request('/api/transcribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        audio: 'data:audio/webm;codecs=opus;base64,UklGRgAAAABXQVZFZm10IBIAAA==',
        mimeType: 'audio/webm;codecs=opus',
        lang: 'hi-IN',
      }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as Record<string, any>;
    assert.equal(json.text, 'Ramesh ko 500 udhaar');
    assert.equal(typeof json.latencyMs, 'number');
  });

  it('rejects empty or invalid audio with 400', async () => {
    const testApp = new Hono();
    testApp.route('/api/transcribe', createTranscribeRoute(async () => 'unused'));

    const res = await testApp.request('/api/transcribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ audio: 'short' }),
    });
    assert.equal(res.status, 400);
  });

  it('returns 503 when Gemini key is missing and 502 on transcription error', async () => {
    const unconfApp = new Hono();
    unconfApp.route(
      '/api/transcribe',
      createTranscribeRoute(async () => {
        throw new Error('GEMINI_UNCONFIGURED');
      }),
    );
    const r503 = await unconfApp.request('/api/transcribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ audio: 'UklGRgAAAABXQVZFZm10IBIAAA==' }),
    });
    assert.equal(r503.status, 503);

    const errApp = new Hono();
    errApp.route(
      '/api/transcribe',
      createTranscribeRoute(async () => {
        throw new Error('network down');
      }),
    );
    const r502 = await errApp.request('/api/transcribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ audio: 'UklGRgAAAABXQVZFZm10IBIAAA==' }),
    });
    assert.equal(r502.status, 502);
  });
});
