/** Textos de dominio en español (I18N-01). */
const USER_STATUS: Readonly<Record<string, string>> = {
  ACTIVE: 'Activa',
  LOCKED: 'Bloqueada',
  DISABLED: 'Deshabilitada',
};

const PLATFORM: Readonly<Record<string, string>> = {
  WEB: 'Web',
  MOBILE: 'Móvil',
  SERVICE: 'Servicio',
};

export const userStatusLabel = (value: string): string => USER_STATUS[value] ?? value;
export const platformLabel = (value: string | null): string => (value === null ? '—' : (PLATFORM[value] ?? value));

/** Reglas de contraseña que se muestran al usuario (sección 10). */
export const PASSWORD_RULES =
  'Entre 12 y 128 caracteres. No puede ser una contraseña común, un solo carácter repetido ni contener la parte de tu correo anterior a la @.';

const ACCESS_STATUS: Readonly<Record<string, string>> = {
  ACTIVE: 'Activo',
  SUSPENDED: 'Suspendido',
  REVOKED: 'Revocado',
};
export const accessStatusLabel = (value: string): string => ACCESS_STATUS[value] ?? value;

/** Consecuencia de cambiar el estado de un usuario, para la confirmación (RF-23). */
export function statusChangeConsequence(status: string): { verb: string; message: string } {
  switch (status) {
    case 'LOCKED':
      return {
        verb: 'Bloquear',
        message: 'Se cerrarán todas sus sesiones y no podrá iniciar sesión hasta que lo actives de nuevo.',
      };
    case 'DISABLED':
      return {
        verb: 'Deshabilitar',
        message: 'Se cerrarán todas sus sesiones y no podrá iniciar sesión hasta que lo actives de nuevo.',
      };
    default:
      return {
        verb: 'Activar',
        message: 'La cuenta podrá iniciar sesión y se levantará cualquier bloqueo temporal por intentos fallidos.',
      };
  }
}

export const appStatusLabel = (value: string): string => (value === 'ACTIVE' ? 'Activa' : value === 'INACTIVE' ? 'Inactiva' : value);
export const clientStatusLabel = (value: string): string => (value === 'ACTIVE' ? 'Activo' : value === 'INACTIVE' ? 'Inactivo' : value);
export const deliveryLabel = (value: string): string =>
  value === 'COOKIE' ? 'Cookie (mismo sitio)' : value === 'BODY' ? 'Cuerpo (cualquier dominio)' : value;
