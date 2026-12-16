import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Reglas de negocio de aplicaciones y clientes (sección 10). El servidor es la fuente de verdad. */

/** 3 a 50 caracteres: minúsculas, dígitos y guiones; empieza por letra y no termina en guion. */
export const APP_CODE_PATTERN = /^[a-z][a-z0-9-]{1,48}[a-z0-9]$/;
/** 3 a 100 caracteres: minúsculas, dígitos y guiones. */
export const CLIENT_ID_PATTERN = /^[a-z0-9-]{3,100}$/;
/** `http(s)://host[:puerto]`, sin ruta ni parámetros. */
const ORIGIN_PATTERN = /^https?:\/\/[a-z0-9]+([.-][a-z0-9]+)*(:\d{1,5})?$/;

export const MAX_ORIGINS = 20;
export const ACCESS_TTL = { min: 60, max: 3600, default: 900 } as const;
export const REFRESH_TTL = { min: 3600, max: 7_776_000, web: 604_800, other: 2_592_000 } as const;

export const PLATFORM_APP_CODE = 'auth-admin';
export const isPlatformApp = (app: { code: string }): boolean => app.code === PLATFORM_APP_CODE;

export type Platform = 'WEB' | 'MOBILE' | 'SERVICE';
export type RefreshDelivery = 'COOKIE' | 'BODY';

/** `COOKIE` en `WEB` y `BODY` en el resto (campo `refreshDelivery`). */
export const defaultDelivery = (platform: Platform): RefreshDelivery => (platform === 'WEB' ? 'COOKIE' : 'BODY');
export const defaultRefreshTtl = (platform: Platform): number =>
  platform === 'WEB' ? REFRESH_TTL.web : REFRESH_TTL.other;

/** Separa por líneas o comas, normaliza a minúsculas y quita duplicados. */
export function parseOrigins(text: string): { origins: string[]; invalid: string[] } {
  const all = text
    .split(/[\n,]+/)
    .map((o) => o.trim().toLowerCase())
    .filter(Boolean);
  const origins = [...new Set(all)];
  return { origins, invalid: origins.filter((o) => !ORIGIN_PATTERN.test(o)) };
}

export function formatDuration(seconds: number): string {
  if (seconds % 86_400 === 0) return `${seconds / 86_400} ${seconds === 86_400 ? 'día' : 'días'}`;
  if (seconds % 3600 === 0) return `${seconds / 3600} h`;
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${seconds} s`;
}

/** El código de la aplicación se guarda en minúsculas: se valida y se envía así. */
export function appCodeValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '')
      .trim()
      .toLowerCase();
    return value === '' || APP_CODE_PATTERN.test(value) ? null : { appCode: true };
  };
}

export function clientIdValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    return value === '' || CLIENT_ID_PATTERN.test(value) ? null : { clientId: true };
  };
}

/** Número opcional dentro de un rango; vacío = «usar el valor por defecto». */
export function rangeValidator(min: number, max: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value as number | null;
    if (value === null || value === undefined) return null;
    return Number.isInteger(value) && value >= min && value <= max ? null : { range: { min, max } };
  };
}

export function originsValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const { origins, invalid } = parseOrigins(String(control.value ?? ''));
    if (invalid.length > 0) return { origins: { invalid } };
    return origins.length > MAX_ORIGINS ? { maxOrigins: true } : null;
  };
}
