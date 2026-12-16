import { AUDIT_TYPES, auditTypeLabel, formatDetails, loginFailedReason } from './audit-labels';

describe('audit-labels', () => {
  it('traduce todos los tipos del contrato', () => {
    expect(AUDIT_TYPES.length).toBe(22);
    for (const type of AUDIT_TYPES) expect(auditTypeLabel(type)).not.toBe(type);
  });
  it('un tipo desconocido se muestra tal cual', () => {
    expect(auditTypeLabel('NUEVO_TIPO')).toBe('NUEVO_TIPO');
  });
  it('traduce los motivos de LOGIN_FAILED y deja pasar los desconocidos', () => {
    expect(loginFailedReason('INVALID_PASSWORD')).toBe('Contraseña incorrecta');
    expect(loginFailedReason('OTRO')).toBe('OTRO');
  });
  it('formatea details como texto, sin interpretar HTML', () => {
    expect(formatDetails({})).toBe('');
    expect(formatDetails({ a: '<b>x</b>' })).toBe('{\n  "a": "<b>x</b>"\n}');
  });
});
