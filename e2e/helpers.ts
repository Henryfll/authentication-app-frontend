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

export async function login(page: Page): Promise<void> {
  const { email, password } = credentials();
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.locator('app-home')).toBeVisible();
}
