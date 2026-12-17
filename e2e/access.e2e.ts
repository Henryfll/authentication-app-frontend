import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('Accesos', () => {
  test('conceder, suspender, revocar y volver a conceder un acceso', async ({ page }) => {
    await login(page);
    // Nada de esto se puede borrar (L5): cada ejecución deja un usuario y una aplicación nuevos.
    const stamp = Date.now();
    const email = `e2e-acc-${stamp}@example.test`;

    await page.goto('/usuarios/nuevo');
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByRole('button', { name: 'Generar' }).click();
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(page).toHaveURL(/\/usuarios$/);

    await page.goto('/aplicaciones/nueva');
    await page.getByLabel('Código').fill(`e2e-acc-${stamp}`);
    await page.getByLabel('Nombre', { exact: true }).fill('Prueba de accesos');
    await page.getByRole('button', { name: 'Crear aplicación' }).click();
    await page.getByRole('link', { name: 'Roles y permisos' }).click();
    await page.locator('#role-code').fill('READER');
    await page.locator('#role-name').fill('Lector');
    await page.getByRole('button', { name: 'Crear rol' }).click();
    await expect(page.locator('tbody tr', { hasText: 'READER' })).toBeVisible();

    await page.getByRole('link', { name: 'Prueba de accesos' }).click();
    await page.getByRole('link', { name: 'Accesos' }).click();
    await expect(page.getByText('No hay accesos que coincidan')).toBeVisible();

    // Conceder: buscar al usuario por correo y elegir un rol.
    await page.getByRole('button', { name: 'Conceder acceso' }).click();
    await page.locator('#user-search').fill(email);
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await page.getByRole('button', { name: email }).click();
    await page.getByLabel('Lector').check();
    await page.getByRole('button', { name: 'Guardar acceso' }).click();
    await expect(page.getByText(`Acceso concedido a ${email}`)).toBeVisible();
    const row = page.locator('tbody tr', { hasText: email });
    await expect(row).toContainText('READER');
    await expect(row).toContainText('Efectivo');

    // Suspender: confirma y deja de ser efectivo.
    await row.getByRole('button', { name: 'Editar' }).click();
    await page.locator('#grant-status').selectOption('SUSPENDED');
    await page.getByRole('button', { name: 'Guardar acceso' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('cierra las sesiones');
    await dialog.getByRole('button', { name: 'Suspender' }).click();
    await expect(page.getByText(`Acceso de ${email} actualizado`)).toBeVisible();
    await expect(row).toContainText('No efectivo');

    // Revocar y volver a conceder.
    await row.getByRole('button', { name: 'Revocar' }).click();
    await dialog.getByRole('button', { name: 'Revocar' }).click();
    await expect(row).toContainText('Revocado');
    await expect(row.getByRole('button', { name: 'Revocar' })).toHaveCount(0);
    await row.getByRole('button', { name: 'Editar' }).click();
    await page.getByLabel('Lector').check();
    await page.getByRole('button', { name: 'Guardar acceso' }).click();
    await expect(row).toContainText('Efectivo');

    // El filtro por estado.
    await page.locator('#filter-status').selectOption('REVOKED');
    await expect(page.getByText('No hay accesos que coincidan')).toBeVisible();

    // Desde la ficha del usuario: editar un acceso existente y conceder uno nuevo a otra aplicación.
    await page.goto(`/usuarios?email=${encodeURIComponent(email)}`);
    await page.locator('tbody tr', { hasText: email }).getByRole('link', { name: email }).click();
    const access = page.locator('section[aria-labelledby=access-title]');
    await access.getByRole('link', { name: /Editar acceso a Prueba de accesos/ }).click();
    await expect(page).toHaveURL(/\/accesos\?usuario=/);
    await expect(page.locator('#editor-title')).toContainText(`Editar acceso de ${email}`);
    await expect(page.getByLabel('Lector')).toBeChecked();

    await page.goBack();
    const options = access.locator('#grant-app option');
    await expect(options).not.toHaveCount(1); // la lista de aplicaciones carga después
    await access.locator('#grant-app').selectOption({ index: 1 });
    await access.getByRole('link', { name: 'Continuar' }).click();
    await expect(page).toHaveURL(/\/accesos\?usuario=/);
    await expect(page.locator('#editor-title')).toBeVisible();
  });

  test('administradores de la plataforma: el propio acceso no se puede revocar', async ({ page }) => {
    await login(page);
    await page.getByRole('navigation').getByRole('link', { name: 'Administradores' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Administradores de la plataforma');
    const own = page.locator('tbody tr', { hasText: 'Tú' });
    await expect(own).toContainText('SUPER_ADMIN');
    await expect(own).toContainText('Efectivo');
    await expect(own.getByRole('button', { name: 'Revocar' })).toHaveCount(0);
    await own.getByRole('button', { name: 'Editar' }).click();
    await expect(page.locator('#grant-status option')).toHaveText(['Activo']);
  });
});
