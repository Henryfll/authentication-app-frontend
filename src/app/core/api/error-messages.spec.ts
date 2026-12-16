import { messageFor } from './error-messages';
import { ApiError, Problem } from './problem';

const err = (status: number, code: string, extra: Partial<Problem> = {}) =>
  new ApiError(status, { title: code, status, code, timestamp: '2026-12-16T12:00:00Z', ...extra } as Problem);

describe('messageFor', () => {
  it('traduce un code conocido', () => {
    expect(messageFor(err(409, 'USER_EMAIL_ALREADY_EXISTS'))).toBe('Ya existe un usuario con ese correo.');
  });

  it('un code desconocido cae en un mensaje según el estado (ERR-02)', () => {
    expect(messageFor(err(500, 'CODIGO_NUEVO'))).toContain('Inténtalo más tarde');
    expect(messageFor(err(403, 'CODIGO_NUEVO'))).toContain('permiso');
  });

  it('cualquier *_NOT_FOUND usa el mensaje de no encontrado', () => {
    expect(messageFor(err(404, 'ROLE_NOT_FOUND'))).toContain('No se ha encontrado');
  });

  it('un 429 usa retryAfterSeconds del cuerpo (ERR-06)', () => {
    expect(messageFor(err(429, 'TOO_MANY_REQUESTS', { retryAfterSeconds: 42 }))).toContain('42 segundos');
  });

  it('distingue la falta de conexión', () => {
    expect(messageFor(new ApiError(0, null))).toContain('No se pudo conectar');
  });

  it('no muestra el detail del servidor, que está en inglés', () => {
    expect(messageFor(err(401, 'AUTH_INVALID_CREDENTIALS', { detail: 'Bad credentials' }))).not.toContain('Bad');
  });
});
