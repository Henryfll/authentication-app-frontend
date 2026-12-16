/** Reglas de roles y permisos (sección 10). El servidor es la fuente de verdad. */

/** 2 a 50 caracteres: mayúsculas, dígitos y `_`; empieza por letra. */
export const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,49}$/;
/** `recurso:accion` (varios niveles): minúsculas, dígitos y guiones; 3 a 100 caracteres. */
export const PERMISSION_CODE_PATTERN = /^[a-z0-9-]+(:[a-z0-9-]+)+$/;
export const PERMISSION_CODE_MAX = 100;

export const isPermissionCode = (code: string): boolean =>
  code.length >= 3 && code.length <= PERMISSION_CODE_MAX && PERMISSION_CODE_PATTERN.test(code);
