import type { AuthLogin } from '@vyapaar/core';
import type { SessionOptions } from '@vyapaar/api-client';

const key = 'vm.auth.session';
export function storage(persistent: boolean, name: string, value?: string | null) {
  try {
    const store = persistent ? window.localStorage : window.sessionStorage;
    if (value === undefined) return store.getItem(name);
    if (value === null) store.removeItem(name);
    else store.setItem(name, value);
  } catch { /* The active session also lives in memory. */ }
  return null;
}
let token = storage(false, key) || storage(true, key);
let shop = false;
export const remembered = () => !!storage(true, key);
export const hasSession = () => !!token;
export const enableShop = (enabled: boolean) => { shop = enabled; };
export function saveSession(login?: AuthLogin, remember = false) {
  for (const persistent of [true, false]) storage(persistent, key, null);
  token = login?.token ?? null;
  if (token) storage(remember, key, token);
  if (!login) shop = false;
}
export const accessOptions: SessionOptions = {
  getAuthToken: () => token ?? undefined,
  onUnauthorized: () => { saveSession(); window.dispatchEvent(new Event('vm:expired')); },
};
export const shopOptions: SessionOptions = {
  ...accessOptions,
  getAuthToken: () => {
    if (!shop) throw new TypeError('Shop session unavailable');
    return token ?? undefined;
  },
};
