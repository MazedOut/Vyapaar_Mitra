// OWNER: Tirth (apps/web). Tiny app state: chat messages and the pending "pakka?" action.
import { useSyncExternalStore } from 'react';
import type { Envelope } from '@vyapaar/core';

export interface Msg { who: 'me' | 'mitra'; text: string; env?: Envelope; saved?: boolean; link?: string; ms?: number }
interface State { msgs: Msg[]; pending?: Envelope }

let state: State = { msgs: [] };
const subs = new Set<() => void>();
export const store = {
  get: () => state,
  set(patch: Partial<State>) { state = { ...state, ...patch }; subs.forEach(f => f()); },
  push(m: Msg) { store.set({ msgs: [...state.msgs, m] }); },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};
export const useStore = () => useSyncExternalStore(store.subscribe, store.get);
