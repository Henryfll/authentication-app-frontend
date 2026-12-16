import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('Roles y permisos', () => {
  test('crear permisos y un rol, y reemplazar sus permisos', async ({ page }) => {
    await login(page);
    // Nada de esto se puede borrar (L5): cada ejecución deja una aplicación nueva en la base de desarrollo.
    const stamp = Date.now();
    const code = `e2e-roles-${stamp}`;

    await page.goto('/aplicaciones/nueva');
    await page.getByLabel('Código').fill(code);
    await page.getByLabel('Nombre', { exact: true }).fill('Prueba de roles');
    await page.getByRole('button', { name: 'Crear aplicación' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Prueba de roles');
    await page.getByRole('link', { name: 'Roles y permisos' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Roles y permisos');

    // Permisos: formato recurso:accion.
    await page.locator('#permission-code').fill('Mal');
    await page.getByRole('button', { name: 'Crear permiso' }).click();
    await expect(page.locator('#permission-code-error')).toContainText('formato recurso:accion');
    for (const permission of ['invoice:read', 'invoice:write']) {
      await page.locator('#permission-code').fill(permission);
      await page.getByRole('button', { name: 'Crear permiso' }).click();
      await expect(page.locator('tbody tr', { hasText: permission })).toBeVisible();
    }
    await page.locator('#permission-code').fill('invoice:read');
    await page.getByRole('button', { name: 'Crear permiso' }).click();
    await expect(page.locator('#permission-code-error')).toContainText('Ese código ya existe');

    // Rol con un permiso inicial.
    await page.locator('#role-code').fill('billing');
    await page.locator('#role-name').fill('Facturación');
    await page.getByRole('button', { name: 'Crear rol' }).click();
    await expect(page.locator('#role-code-error')).toContainText('no cumple las reglas');
    await page.locator('#role-code').fill('BILLING');
    await page.getByRole('group', { name: 'Permisos iniciales' }).getByLabel('invoice:read').check();
    await page.getByRole('button', { name: 'Crear rol' }).click();
    const row = page.locator('tbody tr', { hasText: 'BILLING' });
    await expect(row).toContainText('invoice:read');
    await expect(row).not.toContainText('invoice:write');

    // Añadir un permiso: se envía el conjunto completo.
    await row.getByRole('button', { name: 'Editar permisos' }).click();
    const editor = page.locator('.editor');
    await editor.getByLabel('invoice:write').check();
    await editor.getByRole('button', { name: 'Guardar permisos' }).click();
    await expect(row).toContainText('invoice:write');

    // Quitar uno pide confirmación; cancelar no cambia nada.
    await row.getByRole('button', { name: 'Editar permisos' }).click();
    await editor.getByLabel('invoice:read').uncheck();
    await editor.getByRole('button', { name: 'Guardar permisos' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('invoice:read');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(row).toContainText('invoice:read');
    await editor.getByRole('button', { name: 'Guardar permisos' }).click();
    await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(row).not.toContainText('invoice:read');
    await expect(row).toContainText('invoice:write');

    // El código de rol repetido se señala en el campo.
    await page.locator('#role-code').fill('BILLING');
    await page.locator('#role-name').fill('Otra');
    await page.getByRole('button', { name: 'Crear rol' }).click();
    await expect(page.locator('#role-code-error')).toContainText('Ese código ya existe');
  });
});
