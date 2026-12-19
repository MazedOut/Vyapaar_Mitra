import type { AuthLogin, AuthSession, AuthStatus, Customer, CustomerInvite, CustomerSummary, LedgerPage, NewCustomer } from '@vyapaar/core';

export interface SessionOptions {
  getAuthToken?: () => string | undefined;
  onUnauthorized?: () => void;
}
export function sessionFetch(options?: SessionOptions) {
  return async (input: string, init?: RequestInit) => {
    const token = options?.getAuthToken?.();
    if (!token) return globalThis.fetch(input, init);
    const headers = new Headers(init?.headers);
    headers.set('Authorization', 'Bearer ' + token);
    const response = await globalThis.fetch(input, { ...init, headers, cache: 'no-store' });
    if (response.status === 401 && token === options?.getAuthToken?.()) options.onUnauthorized?.();
    return response;
  };
}

export class AccessError extends Error {
  constructor(public code: string, public status: number, public retryAfter?: number, public attemptsLeft?: number) {
    super(code);
  }
}
export function accessClient(base: string, fetch: ReturnType<typeof sessionFetch>) {
  async function request<T>(path: string, body?: object): Promise<T> {
    const r = await fetch(base + '/api/' + path, {
      signal: AbortSignal.timeout(15000), cache: 'no-store',
      ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    if (!r.ok) {
      const info = await r.json().catch(() => ({})) as { error?: { code?: string }; retryAfter?: number; attemptsLeft?: number };
      throw new AccessError(info.error?.code ?? 'UNAVAILABLE', r.status, info.retryAfter, info.attemptsLeft);
    }
    return await r.json() as T;
  }
  const query = (preview?: string, before?: string, limit?: number, beforeId?: string) => '?' + new URLSearchParams({
    ...(beforeId && {beforeId}),
    ...(preview && { preview }), ...(before && { before }), ...(limit && { limit: String(limit) }),
  });
  const party = (id: string) => 'customers/' + encodeURIComponent(id);
  return {
    auth: {
      status: () => request<AuthStatus>('auth/status'),
      owner: (pin: string, shopId?: string) => request<AuthLogin>('auth/owner', { pin, shopId }),
      setup: (pin: string) => request<AuthLogin>('auth/owner/setup', { pin }),
      customer: (invite: string, phoneLast4: string) => request<AuthLogin>('auth/customer', { invite, phoneLast4 }),
      me: () => request<AuthSession>('auth/me'),
      logout: () => request<{ ok: boolean }>('auth/logout', {}),
    },
    me: {
      summary: (preview?: string) => request<CustomerSummary>('me/summary' + query(preview)),
      ledger: (preview?: string, before?: string, limit = 200, beforeId?: string) => request<LedgerPage>('me/ledger' + query(preview, before, limit, beforeId)),
      payLink: (preview?: string) => request<{url: string}>('me/pay-link' + query(preview)),
    },
    customers: {
      list: (status: 'active' | 'archived' | 'all' = 'active') => request<Customer[]>('customers?status=' + status),
      create: (input: NewCustomer) => request<{id: string}>('customers', input),
      archive: (id: string) => request<{archived: boolean}>(party(id) + '/archive', {}),
      restore: (id: string) => request<{archived: boolean}>(party(id) + '/restore', {}),
      invite: (id: string) => request<CustomerInvite>(party(id) + '/invite', {}),
      history: (id: string, before?: string, limit = 200, beforeId?: string) => request<LedgerPage>(party(id) + '/history' + query(undefined, before, limit, beforeId)),
    },
  };
}
