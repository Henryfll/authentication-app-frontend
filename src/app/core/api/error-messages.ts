import { ApiError } from './problem';

/** Único lugar donde un `code` del backend se convierte en un mensaje para el usuario (ERR-01). */
const BY_CODE: Readonly<Record<string, string>> = {
  AUTH_INVALID_CREDENTIALS: 'Correo o contraseña incorrectos, o la cuenta está bloqueada temporalmente.',
  AUTH_ACCOUNT_INACTIVE: 'Tu cuenta no está activa. Contacta con un administrador.',
  ACCESS_NOT_GRANTED: 'No tienes acceso a esta aplicación.',
  AUTH_INVALID_CLIENT:
    'La consola no está bien configurada (cliente o origen no válido). Avisa a soporte.',
  AUTHENTICATION_REQUIRED: 'Debes iniciar sesión.',
  INVALID_TOKEN: 'Tu sesión ha caducado. Inicia sesión de nuevo.',
  INVALID_REFRESH_TOKEN: 'Tu sesión ha caducado. Inicia sesión de nuevo.',
  REFRESH_TOKEN_REUSED: 'Por seguridad, tu sesión se ha cerrado. Inicia sesión de nuevo.',
  INSUFFICIENT_PERMISSIONS: 'No tienes permiso para esta acción.',
  VALIDATION_ERROR: 'Revisa los campos marcados.',
  MALFORMED_REQUEST: 'Ha ocurrido un error inesperado. Inténtalo más tarde.',
  PASSWORD_POLICY_VIOLATION: 'La contraseña no cumple la política.',
  INVALID_CURRENT_PASSWORD: 'La contraseña actual no es correcta.',
  USER_EMAIL_ALREADY_EXISTS: 'Ya existe un usuario con ese correo.',
  APPLICATION_CODE_ALREADY_EXISTS: 'Ese código ya existe.',
  CLIENT_ID_ALREADY_EXISTS: 'Ese código ya existe.',
  PERMISSION_ALREADY_EXISTS: 'Ese código ya existe.',
  ROLE_ALREADY_EXISTS: 'Ese código ya existe.',
  CONFLICT: 'Otro usuario ha cambiado este dato. Recarga e inténtalo de nuevo.',
  INVALID_CLIENT_CONFIGURATION: 'La combinación de valores del cliente no es válida.',
  INTERNAL_ERROR: 'Ha ocurrido un error. Inténtalo más tarde.',
};

const NOT_FOUND = 'No se ha encontrado el elemento. Es posible que otro administrador lo haya cambiado.';

function byStatus(status: number): string {
  if (status === 401) return 'Tu sesión ha caducado. Inicia sesión de nuevo.';
  if (status === 403) return BY_CODE['INSUFFICIENT_PERMISSIONS'] ?? '';
  if (status === 404) return NOT_FOUND;
  if (status === 409) return BY_CODE['CONFLICT'] ?? '';
  if (status === 429) return 'Demasiados intentos. Inténtalo de nuevo más tarde.';
  if (status >= 500) return BY_CODE['INTERNAL_ERROR'] ?? '';
  return 'Ha ocurrido un error inesperado. Inténtalo más tarde.';
}

/** Mensaje para el usuario. Un `code` desconocido cae en un mensaje según el estado HTTP (ERR-02). */
export function messageFor(error: ApiError): string {
  if (error.isNetwork) {
    return 'No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.';
  }
  const code = error.code;
  if (code === 'TOO_MANY_REQUESTS') {
    const seconds = error.retryAfterSeconds;
    return seconds === null
      ? byStatus(429)
      : `Demasiados intentos. Inténtalo de nuevo en ${seconds} segundos.`;
  }
  if (code !== null && code.endsWith('_NOT_FOUND')) return NOT_FOUND;
  return (code !== null ? BY_CODE[code] : undefined) ?? byStatus(error.status);
}

/** Mensaje de la pantalla de login cuando la sesión terminó sin que el usuario lo pidiera (RF-03). */
export function sessionEndedMessage(code: string): string {
  return BY_CODE[code] ?? 'Tu sesión ha caducado. Inicia sesión de nuevo.';
}
