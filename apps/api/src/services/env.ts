// OWNER: Jaivin (apps/api). Minimal dependency-free .env loader and server config.
// Secrets stay strictly server-side and are never logged or returned to clients.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
let envLoaded = false;

/** One `KEY=value` line. `KEY=   # comment` is an empty value (as in .env.example), not the comment. */
export function parseEnvLine(line: string): [string, string] | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const eq = trimmed.indexOf('=');
  if (eq <= 0) return null;
  const key = trimmed.slice(0, eq).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return null;
  let raw = trimmed.slice(eq + 1).trim();
  if (raw.startsWith('#')) return [key, ''];
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    raw = raw.slice(1, -1);
  } else {
    const hash = raw.indexOf(' #');
    if (hash >= 0) raw = raw.slice(0, hash).trim();
  }
  return [key, raw];
}

function loadEnvFile(filePath: string): void {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const entry = parseEnvLine(line);
    if (!entry) continue;
    const [key, value] = entry;
    // Never override variables explicitly provided by the shell or host platform.
    if (process.env[key] === undefined || process.env[key] === '') {
      process.env[key] = value;
    }
  }
}

export function loadEnv(): void {
  if (envLoaded) return;
  envLoaded = true;
  const apiRoot = resolve(here, '../..');
  const repoRoot = resolve(apiRoot, '../..');
  // Precedence: apps/api/.env.local > apps/api/.env > repo root .env.local > repo root .env
  loadEnvFile(resolve(apiRoot, '.env.local'));
  loadEnvFile(resolve(apiRoot, '.env'));
  loadEnvFile(resolve(repoRoot, '.env.local'));
  loadEnvFile(resolve(repoRoot, '.env'));
}

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function splitCsv(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

function parseDataMode(v: string | undefined): ApiConfig['dataMode'] {
  const m = (v ?? '').trim().toLowerCase();
  return m === 'supabase' || m === 'demo' ? m : 'auto';
}

export interface ApiConfig {
  port: number;
  geminiApiKey: string;
  geminiModel: string;
  geminiTimeoutMs: number;
  ollamaUrl: string;
  ollamaModel: string;
  ollamaTimeoutMs: number;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  supabaseAnonKey: string;
  /** Shop row the demo uses in Supabase (seed.sql: Shree Ganesh Kirana). */
  supabaseShopId: string;
  /** 'supabase' | 'demo' | 'auto' (default): auto = Supabase when keys are set and reachable, else seeded demo data. */
  dataMode: 'supabase' | 'demo' | 'auto';
  publicBaseUrl: string;
  allowedOrigins: string[];
  employeeUserIds: Set<string>;
}

export function getConfig(): ApiConfig {
  loadEnv();
  const port = positiveInt(process.env.PORT, 8787);
  const defaultOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173', `http://localhost:${port}`];
  const envOrigins = splitCsv(process.env.CORS_ORIGINS);
  const publicBaseUrl = (process.env.PUBLIC_BASE_URL ?? '').replace(/\/+$/, '');
  const ollamaUrl = (process.env.OLLAMA_URL ?? 'http://localhost:11434').replace(/\/+$/, '');
  return {
    port,
    geminiApiKey: (process.env.GEMINI_API_KEY ?? '').trim(),
    // Never hard-code a Gemini model id: always read from GEMINI_MODEL in env.
    geminiModel: (process.env.GEMINI_MODEL ?? '').trim(),
    geminiTimeoutMs: positiveInt(process.env.GEMINI_TIMEOUT_MS, 15000),
    ollamaUrl,
    ollamaModel: (process.env.OLLAMA_MODEL ?? 'gemma4:e2b').trim(),
    ollamaTimeoutMs: positiveInt(process.env.OLLAMA_TIMEOUT_MS, 4500),
    supabaseUrl: (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, ''),
    supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim(),
    supabaseAnonKey: (process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '').trim(),
    supabaseShopId: (process.env.SHOP_ID ?? process.env.VITE_SHOP_ID ?? '').trim() || '11111111-1111-4111-8111-111111111111',
    dataMode: parseDataMode(process.env.DATA_MODE),
    publicBaseUrl,
    allowedOrigins: envOrigins.length ? envOrigins : defaultOrigins,
    employeeUserIds: new Set(splitCsv(process.env.EMPLOYEE_USER_IDS)),
  };
}
