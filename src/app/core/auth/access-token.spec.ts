import { decodeAccessToken } from './access-token';
import { fakeJwt } from './auth-testing';

describe('decodeAccessToken', () => {
  it('lee los claims que usa la interfaz', () => {
    expect(decodeAccessToken(fakeJwt({ permissions: ['audit:read'], roles: ['AUDITOR'] }))).toMatchObject({
      sub: 'user-1',
      email: 'admin@local.test',
      audience: ['auth-admin'],
      roles: ['AUDITOR'],
      permissions: ['audit:read'],
    });
  });

  it('decodifica UTF-8 y tolera claims ausentes', () => {
    const claims = decodeAccessToken(fakeJwt({ email: 'ñandú@local.test', roles: undefined, permissions: undefined }));
    expect(claims.email).toBe('ñandú@local.test');
    expect(claims.roles).toEqual([]);
    expect(claims.permissions).toEqual([]);
  });

  it('rechaza un token mal formado', () => {
    expect(() => decodeAccessToken('no-es-un-jwt')).toThrow();
  });
});
