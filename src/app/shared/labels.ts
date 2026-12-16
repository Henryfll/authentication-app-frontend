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
