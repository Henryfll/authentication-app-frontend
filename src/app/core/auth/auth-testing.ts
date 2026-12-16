import type { components } from '../../../api/schema';

type TokenResponse = components['schemas']['TokenResponse'];

function base64Url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

/** JWT falso (sin firma válida) para las pruebas. */
export function fakeJwt(claims: Record<string, unknown> = {}): string {
  return `${base64Url({ alg: 'RS256' })}.${base64Url({
    sub: 'user-1',
    email: 'admin@local.test',
    aud: 'auth-admin',
    sid: 'session-1',
    roles: ['SUPER_ADMIN'],
    permissions: ['users:read', 'audit:read'],
    ...claims,
  })}.firma`;
}

export function tokenResponse(overrides: Partial<TokenResponse> = {}, claims: Record<string, unknown> = {}): TokenResponse {
  return {
    accessToken: fakeJwt(claims),
    tokenType: 'Bearer',
    expiresIn: 900,
    expiresAt: '2026-12-16T12:15:00Z',
    refreshTokenExpiresAt: '2026-12-23T12:00:00Z',
    application: 'auth-admin',
    sessionId: 'session-1',
    ...overrides,
  };
}

export function problem(status: number, code: string, extra: Record<string, unknown> = {}) {
  return {
    status,
    body: { title: code, status, code, timestamp: '2026-12-16T12:00:00Z', ...extra },
  };
}
