import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('Auditoría', () => {
  test('lista los eventos recientes, filtra por tipo y muestra el detalle', async ({ page }) => {
    await login(page);
    await page.getByRole('navigation').getByRole('link', { name: 'Auditoría' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Auditoría');

    // El inicio de sesión de esta misma prueba queda registrado, el más reciente primero.
    const first = page.locator('tbody tr').first();
    await expect(first).toContainText('Inicio de sesión correcto');

    await page.locator('#f-type').selectOption('LOGIN_SUCCEEDED');
    await page.getByRole('button', { name: 'Buscar' }).click();
    const rows = page.locator('tbody tr');
    await expect(rows.first()).toBeVisible();
    for (const text of await rows.allTextContents()) expect(text).toContain('Inicio de sesión correcto');

    await rows.first().getByRole('button', { name: 'Detalle' }).click();
    const detail = page.locator('section[aria-labelledby=detail-title]');
    await expect(detail).toContainText('Inicio de sesión correcto');
    await expect(detail).toContainText('Actor');

    // Un rango invertido no se envía.
    await page.locator('#f-from').fill('2026-12-02T00:00');
    await page.locator('#f-to').fill('2026-12-01T00:00');
    await expect(page.locator('#f-to-error')).toContainText('posterior');
    await expect(page.getByRole('button', { name: 'Buscar' })).toBeDisabled();
  });

  test('un evento de gestión aparece traducido con su detalle', async ({ page }) => {
    await login(page);
    const code = `e2e-aud-${Date.now()}`;
    await page.goto('/aplicaciones/nueva');
    await page.getByLabel('Código').fill(code);
    await page.getByLabel('Nombre', { exact: true }).fill('Prueba de auditoría');
    await page.getByRole('button', { name: 'Crear aplicación' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Prueba de auditoría');

    await page.goto('/auditoria');
    await page.locator('#f-type').selectOption('APPLICATION_CREATED');
    await page.getByRole('button', { name: 'Buscar' }).click();
    // La lista de aplicaciones del filtro es paginada: no se depende del nombre resuelto, solo de que sea el más reciente.
    const row = page.locator('tbody tr').first();
    await expect(row).toContainText('Aplicación creada');
    await row.getByRole('button', { name: 'Detalle' }).click();
    await expect(page.locator('section[aria-labelledby=detail-title]')).toContainText(code);
  });
});
