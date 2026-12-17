import { expect, test } from '@playwright/test';
import { login } from './helpers';

/**
 * D4: la consola desplegada en un sitio distinto de la API tiene que usar `refreshDelivery=BODY`.
 * Requiere un cliente WEB de `auth-admin` con `refreshDelivery=BODY`, `accessTokenTtlSeconds=120` y el origen
 * http://localhost:4200, cuyo `client_id` se indica en E2E_BODY_CLIENT_ID. Sin esa variable, la prueba se omite.
 * Los clientes no se pueden borrar (L5): se crea uno una sola vez y se reutiliza.
 */
const bodyClient = process.env['E2E_BODY_CLIENT_ID'];

test.describe('Entrega del refresh token en el cuerpo (BODY)', () => {
  test.skip(!bodyClient, 'Define E2E_BODY_CLIENT_ID con un cliente WEB de auth-admin con refreshDelivery=BODY');

  test('no hay cookie, el token se renueva solo y la sesión no sobrevive a una recarga', async ({ page, context }) => {
    test.setTimeout(180_000);
    // La consola lee su configuración en tiempo de ejecución: se cambia el cliente solo en este navegador.
    await page.route('**/config.json', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), clientId: bodyClient } });
    });

    const refreshes: { body: string | null; status: number }[] = [];
    page.on('response', async (response) => {
      // Al cargar la página se intenta restaurar la sesión sin token (401 esperado): solo cuentan las que lo llevan.
      const body = response.request().postData();
      if (response.url().endsWith('/api/v1/auth/refresh') && body?.includes('refreshToken')) {
        refreshes.push({ body, status: response.status() });
      }
    });

    await login(page);

    // 1. El refresh token no está en ninguna cookie: viaja en el cuerpo.
    const cookies = await context.cookies();
    expect(cookies.filter((c) => /refresh/i.test(c.name))).toEqual([]);

    // 2. El access token dura 120 s y se renueva 60 s antes de caducar, enviando el refresh token en el cuerpo.
    await expect.poll(() => refreshes.length, { timeout: 90_000, intervals: [2_000] }).toBeGreaterThan(0);
    expect(refreshes[0].status).toBe(200);
    expect(JSON.parse(refreshes[0].body ?? '{}').refreshToken.length).toBeGreaterThan(20);

    // 3. Tras la renovación, la consola sigue funcionando con el token nuevo.
    await page.getByRole('navigation').getByRole('link', { name: 'Usuarios' }).click();
    await expect(page.locator('tbody tr').first()).toBeVisible();

    // 4. Una recarga pierde la sesión (el refresh token solo vive en memoria) y se vuelve al login.
    await page.reload();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('#email')).toBeVisible();
  });
});
