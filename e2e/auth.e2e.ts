import { expect, test } from '@playwright/test';
import { API, credentials, login } from './helpers';

test.describe('Autenticación', () => {
  test('sin sesión redirige a /login', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
  });

  test('credenciales incorrectas muestran un mensaje genérico', async ({ page }) => {
    await page.goto('/login');
    await page.locator('#email').fill(credentials().email);
    await page.locator('#password').fill('clave-incorrecta-123');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'incorrectos' })).toBeVisible();
  });

  test('login, almacenamiento seguro y restauración de la sesión al recargar', async ({ page, context }) => {
    await login(page);
    await expect(page.locator('app-home')).toContainText(credentials().email);

    // AUTH-02: ni tokens en el almacenamiento ni cookies legibles desde JavaScript.
    const exposed = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]) + document.cookie);
    expect(exposed).not.toMatch(/eyJ|refresh/i);

    const cookie = (await context.cookies()).find((c) => c.name === 'refresh_token');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/api/v1/auth' });

    await page.reload();
    await expect(page.locator('app-home')).toBeVisible(); // AUTH-04
  });

  test('dos pestañas recargando a la vez no cierran la sesión (AUTH-06)', async ({ page, context }) => {
    await login(page);
    const other = await context.newPage();
    await other.goto('/');
    await expect(other.locator('app-home')).toBeVisible();
    await Promise.all([page.reload(), other.reload()]);
    await expect(page.locator('app-home')).toBeVisible();
    await expect(other.locator('app-home')).toBeVisible();
  });

  test('el logout se refleja en la otra pestaña (AUTH-09)', async ({ page, context }) => {
    await login(page);
    const other = await context.newPage();
    await other.goto('/');
    await expect(other.locator('app-home')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(other).toHaveURL(/\/login/);
  });

  test('reutilizar un refresh token viejo revoca la sesión', async ({ page, context }) => {
    await login(page);
    const old = (await context.cookies()).find((c) => c.name === 'refresh_token')!.value;
    await page.reload(); // rota el token
    await expect(page.locator('app-home')).toBeVisible();

    const replay = await fetch(`${API}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'X-Client-Id': 'auth-admin-web', Origin: 'http://localhost:4200', Cookie: `refresh_token=${old}` },
    });
    expect(((await replay.json()) as { code: string }).code).toBe('REFRESH_TOKEN_REUSED');

    await page.reload();
    await expect(page).toHaveURL(/\/login/);
  });
});
