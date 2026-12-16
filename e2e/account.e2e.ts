import { expect, test } from '@playwright/test';
import { credentials, login } from './helpers';

test.describe('Mi cuenta y Mis sesiones', () => {
  test('Mi cuenta muestra los datos y valida el cambio de contraseña', async ({ page }) => {
    await login(page);
    await page.getByRole('navigation').getByRole('link', { name: 'Mi cuenta' }).click();
    await expect(page.locator('dl')).toContainText(credentials().email);
    await expect(page.locator('dl')).toContainText('Activa');

    // Con la contraseña actual incorrecta no se cambia nada.
    await page.locator('#currentPassword').fill('contraseña-incorrecta-1');
    await page.locator('#newPassword').fill('Otra-Clave-Nueva-2027!');
    await page.locator('#confirmPassword').fill('Otra-Clave-Nueva-2027!');
    await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
    await expect(page.locator('#currentPassword-error')).toContainText('no es correcta');

    await page.locator('#confirmPassword').fill('distinta-de-la-nueva-1');
    await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
    await expect(page.locator('#confirmPassword-error')).toContainText('no coinciden');
  });

  test('Mis sesiones: marca la actual, cierra otra y «Cerrar todas» pide confirmación', async ({ page, browser }) => {
    await login(page);
    const otherContext = await browser.newContext();
    await login(await otherContext.newPage());

    await page.getByRole('navigation').getByRole('link', { name: 'Mis sesiones' }).click();
    const rows = page.locator('tbody tr');
    await expect(rows.nth(1)).toBeVisible();

    const current = rows.filter({ hasText: 'Esta sesión' });
    await expect(current).toHaveCount(1);
    await expect(current.getByRole('button')).toHaveCount(0);

    const before = await rows.count();
    await rows.filter({ hasNotText: 'Esta sesión' }).first().getByRole('button', { name: 'Cerrar' }).click();
    await expect(rows).toHaveCount(before - 1);

    await page.getByRole('button', { name: 'Cerrar todas las sesiones' }).click();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/cuenta\/sesiones/);

    await page.getByRole('button', { name: 'Cerrar todas las sesiones' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar todas' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.reload();
    await expect(page.locator('#email')).toBeVisible(); // no se restaura
    await otherContext.close();
  });
});
