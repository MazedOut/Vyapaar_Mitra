// OWNER: Tirth (apps/web). Central reactive engine store (useSyncExternalStore).
import { useSyncExternalStore } from 'react';
import type { Envelope, ShopMemory } from '@vyapaar/core';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'success' | 'error';

export type MsgKind = 'user' | 'confirm' | 'answer' | 'note' | 'error';

export interface NameOption {
  label: string;
  partyId: string;
  text: string;
}

export interface EngineMsg {
  id: string;
  kind: MsgKind;
  text: string;
  env?: Envelope;
  savedAt?: number;
  undone?: boolean;
  link?: string;
  /** Links the server built for this reply (WhatsApp reminder/order, UPI pay, khata page). */
  links?: { whatsapp?: string; upi?: string; khata?: string };
  label?: string;
  isAdvice?: boolean;
  ms?: number;
  options?: NameOption[];
}

export interface EngineState {
  msgs: EngineMsg[];
  pending?: Envelope;
  pendingMs?: number;
  /** Server-side "pakka?" id for the pending envelope (POST /api/confirm). */
  pendingId?: string;
  pendingOptions?: NameOption[];
  busy: boolean;
  memory?: ShopMemory;
  memoryLoading: boolean;
  memoryError: boolean;
  orbState: OrbState;
  dataVersion: number;
  lastSavedId?: string;
  online: boolean;
  burstKey: number;
}

let seq = 0;
export const nextId = () => `vm-${Date.now()}-${++seq}`;

let state: EngineState = {
  msgs: [],
  busy: false,
  memoryLoading: true,
  memoryError: false,
  orbState: 'idle',
  dataVersion: 0,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  burstKey: 0,
};

const listeners = new Set<() => void>();

export const engineStore = {
  get: () => state,
  set(patch: Partial<EngineState>) {
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn());
  },
  push(msg: Omit<EngineMsg, 'id'> & { id?: string }): EngineMsg {
    const full: EngineMsg = { ...msg, id: msg.id ?? nextId() };
    engineStore.set({
      msgs: [...state.msgs, full],
      ...(full.kind === 'confirm' ? { lastSavedId: full.id } : {}),
    });
    return full;
  },
  markLatestUndone() {
    let target: string | undefined;
    for (let i = state.msgs.length - 1; i >= 0; i--) {
      if (state.msgs[i].kind === 'confirm' && !state.msgs[i].undone) {
        target = state.msgs[i].id;
        break;
      }
    }
    if (!target) return;
    engineStore.set({
      msgs: state.msgs.map((m) => (m.id === target ? { ...m, undone: true } : m)),
      lastSavedId: undefined,
    });
  },
  /** A card the owner fixed: its entry was undone on the server and replaced by the corrected one. */
  markUndone(id: string) {
    engineStore.set({
      msgs: state.msgs.map((m) => (m.id === id ? { ...m, undone: true } : m)),
      ...(state.lastSavedId === id ? { lastSavedId: undefined } : {}),
    });
  },
  bumpData() {
    engineStore.set({ dataVersion: state.dataVersion + 1 });
  },
  triggerBurst() {
    engineStore.set({ burstKey: state.burstKey + 1 });
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};

export function useEngineState(): EngineState {
  return useSyncExternalStore(engineStore.subscribe, engineStore.get, () => state);
}
