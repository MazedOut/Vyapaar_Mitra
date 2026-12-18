// OWNER: Jaivin (apps/api). Structured layerUsed + latency telemetry for every request.
// Logs no secrets and no PII (no phone numbers, no raw keys).
import type { Envelope } from '@vyapaar/core';

export type LayerUsed = Envelope['layer'];

export interface RequestMetricEvent {
  at: string;
  endpoint: string;
  layerUsed: LayerUsed;
  latencyMs: number;
  intent?: string;
  route?: string;
  fallbackReason?: string;
}

export interface MetricsSnapshot {
  totalRequests: number;
  byLayer: Record<LayerUsed, number>;
  l1HandledPct: number;
  localHandledPct: number; // L1 + L2 (no cloud call)
  medianLatencyMs: number;
  byLayerLatencyMs: Record<LayerUsed, { count: number; median: number; avg: number }>;
  headline: string;
  recent: RequestMetricEvent[];
}

const MAX_RECENT = 50;
const MAX_SAMPLES = 500;

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 100) / 100
    : Math.round(sorted[mid] * 100) / 100;
}

function avg(values: number[]): number {
  if (!values.length) return 0;
  return Math.round((values.reduce((s, n) => s + n, 0) / values.length) * 100) / 100;
}

function pct(part: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export class MetricsTracker {
  private readonly counts: Record<LayerUsed, number> = { L1: 0, L2: 0, L3: 0 };
  private readonly samples: Record<LayerUsed, number[]> = { L1: [], L2: [], L3: [] };
  private readonly recent: RequestMetricEvent[] = [];

  record(event: Omit<RequestMetricEvent, 'at'>): RequestMetricEvent {
    const entry: RequestMetricEvent = { ...event, at: new Date().toISOString() };
    this.counts[event.layerUsed] += 1;
    const bucket = this.samples[event.layerUsed];
    bucket.push(event.latencyMs);
    if (bucket.length > MAX_SAMPLES) bucket.shift();

    this.recent.push(entry);
    if (this.recent.length > MAX_RECENT) this.recent.shift();

    // Structured server log for demo visibility (no PII, no secrets).
    console.log(`[telemetry] ${JSON.stringify(entry)}`);
    return entry;
  }

  snapshot(): MetricsSnapshot {
    const total = this.counts.L1 + this.counts.L2 + this.counts.L3;
    const allSamples = [...this.samples.L1, ...this.samples.L2, ...this.samples.L3];
    const l1Pct = pct(this.counts.L1, total);
    const localPct = pct(this.counts.L1 + this.counts.L2, total);
    const l1Med = median(this.samples.L1);
    return {
      totalRequests: total,
      byLayer: { ...this.counts },
      l1HandledPct: l1Pct,
      localHandledPct: localPct,
      medianLatencyMs: median(allSamples),
      byLayerLatencyMs: {
        L1: { count: this.counts.L1, median: l1Med, avg: avg(this.samples.L1) },
        L2: { count: this.counts.L2, median: median(this.samples.L2), avg: avg(this.samples.L2) },
        L3: { count: this.counts.L3, median: median(this.samples.L3), avg: avg(this.samples.L3) },
      },
      headline: total === 0
        ? 'No requests recorded yet.'
        : `${localPct}% handled locally (${this.counts.L1}/${total} by L1 engine, median ${l1Med} ms)`,
      recent: [...this.recent].reverse(),
    };
  }

  reset(): void {
    this.counts.L1 = 0;
    this.counts.L2 = 0;
    this.counts.L3 = 0;
    this.samples.L1.length = 0;
    this.samples.L2.length = 0;
    this.samples.L3.length = 0;
    this.recent.length = 0;
  }
}

export const metrics = new MetricsTracker();
