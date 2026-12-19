// OWNER: Tirth (apps/web). Written by Yash's agent for the learning task (19 Dec 2026), logged in docs/qa/BUGS.md.
// IndexedDB cache for offline use (no dependency):
//   learned: this shop's learned words, so Settings can show them without a network
//   outbox:  card fixes made while the server was unreachable; sent by flushFixOutbox() when back online
import type { FixInput, LearnedRow } from '@vyapaar/api-client';

const DB_NAME = 'vyapaar-mitra-learning';
const LEARNED = 'learned';
const OUTBOX = 'outbox';

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LEARNED)) db.createObjectStore(LEARNED);
      if (!db.objectStoreNames.contains(OUTBOX)) db.createObjectStore(OUTBOX, { autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null); // private mode or blocked: the app still works online
  });
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((resolve) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => { resolve(req.result); db.close(); };
    tx.onerror = () => { resolve(undefined); db.close(); };
  });
}

export function cacheLearned(shopId: string, rows: LearnedRow[]): Promise<unknown> {
  return run(LEARNED, 'readwrite', (s) => s.put({ rows, at: new Date().toISOString() }, shopId));
}

export async function cachedLearned(shopId: string): Promise<{ rows: LearnedRow[]; at: string } | undefined> {
  return (await run<{ rows: LearnedRow[]; at: string }>(LEARNED, 'readonly', (s) => s.get(shopId))) ?? undefined;
}

export function queueFix(input: FixInput): Promise<unknown> {
  return run(OUTBOX, 'readwrite', (s) => s.add(input));
}

export async function queuedFixes(): Promise<{ key: IDBValidKey; input: FixInput }[]> {
  const db = await open();
  if (!db) return [];
  return new Promise((resolve) => {
    const out: { key: IDBValidKey; input: FixInput }[] = [];
    const tx = db.transaction(OUTBOX, 'readonly');
    const req = tx.objectStore(OUTBOX).openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (cur) { out.push({ key: cur.key, input: cur.value as FixInput }); cur.continue(); }
    };
    tx.oncomplete = () => { resolve(out); db.close(); };
    tx.onerror = () => { resolve(out); db.close(); };
  });
}

export function dropQueuedFix(key: IDBValidKey): Promise<unknown> {
  return run(OUTBOX, 'readwrite', (s) => s.delete(key));
}
