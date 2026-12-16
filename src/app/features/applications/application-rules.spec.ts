import { FormControl } from '@angular/forms';
import {
  APP_CODE_PATTERN,
  CLIENT_ID_PATTERN,
  appCodeValidator,
  defaultDelivery,
  defaultRefreshTtl,
  formatDuration,
  originsValidator,
  parseOrigins,
  rangeValidator,
} from './application-rules';

describe('código de aplicación', () => {
  it.each(['abc', 'auth-admin', 'mi-app-2', 'a1b'])('acepta %s', (code) => {
    expect(APP_CODE_PATTERN.test(code)).toBe(true);
  });
  it.each(['ab', '1abc', 'abc-', '-abc', 'ab_c', 'a'.repeat(51), 'ABC'])('rechaza %s', (code) => {
    expect(APP_CODE_PATTERN.test(code)).toBe(false);
  });
  it('acepta 50 caracteres y el validador tolera mayúsculas (se guardan en minúsculas)', () => {
    expect(APP_CODE_PATTERN.test('a'.repeat(50))).toBe(true);
    expect(appCodeValidator()(new FormControl(' Mi-App '))).toBeNull();
    expect(appCodeValidator()(new FormControl('mi_app'))).toEqual({ appCode: true });
  });
});

describe('client_id', () => {
  it('3 a 100 minúsculas, dígitos y guiones', () => {
    expect(CLIENT_ID_PATTERN.test('auth-admin-web')).toBe(true);
    expect(CLIENT_ID_PATTERN.test('ab')).toBe(false);
    expect(CLIENT_ID_PATTERN.test('Mayus')).toBe(false);
  });
});

describe('parseOrigins', () => {
  it('normaliza a minúsculas, separa por líneas o comas y quita duplicados', () => {
    expect(parseOrigins('HTTP://Localhost:4200\nhttps://app.example.com, http://localhost:4200\n\n')).toEqual({
      origins: ['http://localhost:4200', 'https://app.example.com'],
      invalid: [],
    });
  });
  it.each(['localhost:4200', 'ftp://x.com', 'https://x.com/ruta', 'https://x.com/', 'https://x.com?a=1', 'https://'])(
    'marca %s como no válido',
    (origin) => {
      expect(parseOrigins(origin).invalid).toEqual([origin]);
    },
  );
  it('admite IP y puerto', () => {
    expect(parseOrigins('http://127.0.0.1:8080').invalid).toEqual([]);
  });
  it('el validador limita a 20 orígenes', () => {
    const many = Array.from({ length: 21 }, (_, i) => `https://a${i}.example.com`).join('\n');
    expect(originsValidator()(new FormControl(many))).toEqual({ maxOrigins: true });
    expect(originsValidator()(new FormControl('https://a.example.com'))).toBeNull();
    expect(originsValidator()(new FormControl('mal'))).toEqual({ origins: { invalid: ['mal'] } });
  });
});

describe('rangeValidator', () => {
  const validator = rangeValidator(60, 3600);
  it('vacío es válido (usa el valor por defecto)', () => {
    expect(validator(new FormControl(null))).toBeNull();
  });
  it('comprueba los extremos y los enteros', () => {
    expect(validator(new FormControl(60))).toBeNull();
    expect(validator(new FormControl(3600))).toBeNull();
    expect(validator(new FormControl(59))).toEqual({ range: { min: 60, max: 3600 } });
    expect(validator(new FormControl(3601))).not.toBeNull();
    expect(validator(new FormControl(90.5))).not.toBeNull();
  });
});

describe('valores por defecto', () => {
  it('la entrega y el TTL del refresh dependen de la plataforma', () => {
    expect(defaultDelivery('WEB')).toBe('COOKIE');
    expect(defaultDelivery('MOBILE')).toBe('BODY');
    expect(defaultDelivery('SERVICE')).toBe('BODY');
    expect(defaultRefreshTtl('WEB')).toBe(604_800);
    expect(defaultRefreshTtl('MOBILE')).toBe(2_592_000);
  });
  it('formatea duraciones', () => {
    expect(formatDuration(900)).toBe('15 min');
    expect(formatDuration(3600)).toBe('1 h');
    expect(formatDuration(86_400)).toBe('1 día');
    expect(formatDuration(604_800)).toBe('7 días');
    expect(formatDuration(90)).toBe('90 s');
  });
});
