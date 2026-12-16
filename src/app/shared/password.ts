// Sin caracteres ambiguos (0/O, 1/l/I) para poder comunicarla por un canal seguro.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_!#$%';

/** Contraseña aleatoria con `crypto` (sin sesgo), de 20 caracteres: cumple el mínimo de 12 (sección 10). */
export function generatePassword(length = 20): string {
  const limit = 256 - (256 % ALPHABET.length);
  let result = '';
  while (result.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length))) {
      if (byte < limit && result.length < length) result += ALPHABET[byte % ALPHABET.length];
    }
  }
  return result;
}
