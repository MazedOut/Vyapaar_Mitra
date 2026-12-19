export type AuthRole = 'shopkeeper' | 'customer';
export type AuthMode = 'off' | 'enforce';
export interface AuthClaims {
  sub: string;
  role: AuthRole;
  shopId: string;
  partyId?: string;
  iat: number;
  exp: number;
}
export interface AuthStatus {
  mode: AuthMode;
  signedSessions: true;
  hasPin: boolean;
  shopName: string;
  capabilities: { createCustomer: boolean; archiveCustomer: boolean; invites: boolean; me: boolean };
}
export interface AuthSession {
  role: AuthRole;
  shopId: string;
  shopName: string;
  partyId?: string;
  partyName?: string;
  maskedPhone?: string;
  expiresAt: number;
}
export type AuthLogin = AuthSession & { token: string };
