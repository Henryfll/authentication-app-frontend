import type { AuditEventType } from './audit-api';

/** Tipos de evento de auditoría en español (I18N-03). */
export const AUDIT_TYPE_LABELS: Readonly<Record<AuditEventType, string>> = {
  LOGIN_SUCCEEDED: 'Inicio de sesión correcto',
  LOGIN_FAILED: 'Inicio de sesión fallido',
  ACCOUNT_TEMPORARILY_LOCKED: 'Cuenta bloqueada temporalmente',
  ACCOUNT_UNLOCKED: 'Cuenta desbloqueada',
  LOGOUT: 'Cierre de sesión',
  LOGOUT_ALL: 'Cierre de todas las sesiones',
  SESSION_REVOKED: 'Sesión revocada',
  REFRESH_TOKEN_REUSED: 'Reutilización de un refresh token',
  USER_CREATED: 'Usuario creado',
  USER_STATUS_CHANGED: 'Estado de usuario cambiado',
  PASSWORD_CHANGED: 'Contraseña cambiada',
  PASSWORD_RESET: 'Contraseña restablecida',
  ACCESS_GRANTED: 'Acceso concedido',
  ACCESS_REVOKED: 'Acceso revocado',
  APPLICATION_CREATED: 'Aplicación creada',
  APPLICATION_UPDATED: 'Aplicación modificada',
  CLIENT_CREATED: 'Cliente creado',
  CLIENT_UPDATED: 'Cliente modificado',
  CLIENT_SECRET_ROTATED: 'Secreto de cliente rotado',
  PERMISSION_CREATED: 'Permiso creado',
  ROLE_CREATED: 'Rol creado',
  ROLE_PERMISSIONS_CHANGED: 'Permisos de un rol cambiados',
};

export const AUDIT_TYPES = Object.keys(AUDIT_TYPE_LABELS) as AuditEventType[];

export const auditTypeLabel = (type: string): string => (AUDIT_TYPE_LABELS as Record<string, string>)[type] ?? type;

const LOGIN_FAILED_REASONS: Readonly<Record<string, string>> = {
  UNKNOWN_USER: 'El usuario no existe',
  INVALID_PASSWORD: 'Contraseña incorrecta',
  TEMPORARILY_LOCKED: 'La cuenta estaba bloqueada temporalmente',
  ACCOUNT_INACTIVE: 'La cuenta no está activa',
  ACCESS_NOT_GRANTED: 'El usuario no tiene acceso a la aplicación',
  INVALID_CLIENT: 'Cliente no válido',
};
export const loginFailedReason = (reason: string): string => LOGIN_FAILED_REASONS[reason] ?? reason;

/** `details` como texto con formato. Nunca HTML: se enlaza con interpolación. */
export function formatDetails(details: Record<string, unknown>): string {
  return Object.keys(details).length === 0 ? '' : JSON.stringify(details, null, 2);
}
