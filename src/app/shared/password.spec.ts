import { generatePassword } from './password';

describe('generatePassword', () => {
  it('genera 20 caracteres por defecto y la longitud pedida', () => {
    expect(generatePassword()).toHaveLength(20);
    expect(generatePassword(32)).toHaveLength(32);
  });

  it('no repite valores y no usa caracteres ambiguos', () => {
    const values = new Set(Array.from({ length: 50 }, () => generatePassword()));
    expect(values.size).toBe(50);
    expect([...values].join('')).not.toMatch(/[0OlI1]/);
  });
});
