/** Claims del access token que usa la interfaz. Solo para pintar la UI: la seguridad la impone el backend (AUTH-10). */
export interface AccessClaims {
  readonly sub: string;
  readonly email: string;
  readonly audience: readonly string[];
  readonly sessionId: string;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function list(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** Decodifica (sin verificar la firma) el payload de un JWT. */
export function decodeAccessToken(token: string): AccessClaims {
  const payload = token.split('.')[1];
  if (!payload) throw new Error('Token mal formado.');
  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  const json = new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  const raw = JSON.parse(json) as Record<string, unknown>;
  return {
    sub: text(raw['sub']),
    email: text(raw['email']),
    audience: list(raw['aud']),
    sessionId: text(raw['sid']),
    roles: list(raw['roles']),
    permissions: list(raw['permissions']),
  };
}
