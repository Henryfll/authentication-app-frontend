import { expect, Page } from '@playwright/test';

export const API = process.env['E2E_API'] ?? 'http://localhost:8080';

export function credentials(): { email: string; password: string } {
  const email = process.env['E2E_EMAIL'];
  const password = process.env['E2E_PASSWORD'];
  if (!email || !password) {
    throw new Error('Define E2E_EMAIL y E2E_PASSWORD con un administrador de auth-admin.');
  }
  return { email, password };
}

/**
 * Inicia sesión como el administrador. El backend limita a 10 logins por minuto y por correo y la suite
 * entera usa la misma cuenta: si la pantalla muestra la cuenta atrás de un 429, espera y reintenta.
 */
export async function login(page: Page): Promise<void> {
  const { email, password } = credentials();
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);

  const submit = page.getByRole('button', { name: 'Iniciar sesión' });
  const waiting = page.getByRole('button', { name: /^Espera \d+ s$/ });
  const home = page.locator('app-home');

  for (let attempt = 0; attempt < 4; attempt++) {
    await submit.click();
    const outcome = await Promise.race([
      home.waitFor({ timeout: 15_000 }).then(() => 'ok' as const),
      waiting.waitFor({ timeout: 15_000 }).then(() => 'limited' as const),
    ]);
    if (outcome === 'ok') return;
    await submit.waitFor({ timeout: 70_000 });
  }
  await expect(home).toBeVisible();
}
