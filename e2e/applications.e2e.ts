import { expect, Page, test } from '@playwright/test';
import { login } from './helpers';

/** Cierra el diálogo del secreto devolviendo el valor mostrado (solo se ve una vez). */
async function readAndCloseSecret(page: Page): Promise<string> {
  const dialog = page.getByRole('dialog', { name: 'Secreto del cliente' });
  await expect(dialog).toBeVisible();
  const secret = await dialog.getByLabel('Secreto del cliente').inputValue();
  expect(secret.length).toBeGreaterThan(10);
  await expect(dialog.getByRole('button', { name: 'Cerrar' })).toBeDisabled(); // obliga a confirmar
  await dialog.getByLabel('He guardado el secreto').check();
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(dialog).toBeHidden();
  return secret;
}

test.describe('Aplicaciones y clientes', () => {
  test('la aplicación de la plataforma se distingue y no se puede desactivar', async ({ page }) => {
    await login(page);
    await page.getByRole('navigation').getByRole('link', { name: 'Aplicaciones' }).click();
    const row = page.locator('tbody tr', { hasText: 'auth-admin' });
    await expect(row).toContainText('Plataforma');
    await row.getByRole('link', { name: 'auth-admin' }).click();

    await expect(page.getByText('aplicación de la propia plataforma')).toBeVisible();
    await expect(page.locator('#status option[value=INACTIVE]')).toBeDisabled();
    await expect(page.locator('tbody tr', { hasText: /auth-admin-web(?!-)/ })).toContainText('http://localhost:4200');
  });

  test('crear una aplicación y gestionar sus clientes, incluido el secreto de un servicio', async ({ page }) => {
    await login(page);
    // Las aplicaciones no se pueden borrar (L5): cada ejecución deja una en la base de desarrollo.
    const code = `e2e-app-${Date.now()}`;

    await page.goto('/aplicaciones/nueva');
    await page.getByLabel('Código').fill('Mal_Codigo');
    await page.getByLabel('Nombre', { exact: true }).fill('Aplicación de prueba');
    await page.getByRole('button', { name: 'Crear aplicación' }).click();
    await expect(page.locator('#code-error')).toContainText('no cumple las reglas');

    await page.getByLabel('Código').fill(code);
    await page.getByRole('button', { name: 'Crear aplicación' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Aplicación de prueba');
    await expect(page.getByText('Esta aplicación no tiene clientes')).toBeVisible();

    // El mismo código no se puede repetir.
    await page.goto('/aplicaciones/nueva');
    await page.getByLabel('Código').fill(code);
    await page.getByLabel('Nombre', { exact: true }).fill('Duplicada');
    await page.getByRole('button', { name: 'Crear aplicación' }).click();
    await expect(page.locator('#code-error')).toContainText('Ese código ya existe');

    // Cliente WEB con orígenes y TTL.
    await page.goto('/aplicaciones');
    await page.getByRole('link', { name: code }).click();
    await page.getByRole('link', { name: 'Nuevo cliente' }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('Web de prueba');
    await page.getByLabel('Orígenes permitidos').fill('HTTP://localhost:5173\nhttps://prueba.example.com/ruta');
    await page.getByRole('button', { name: 'Crear cliente' }).click();
    await expect(page.locator('#origins-error')).toContainText('https://prueba.example.com/ruta');

    await page.getByLabel('Orígenes permitidos').fill('HTTP://localhost:5173');
    await page.getByLabel('Duración del access token').fill('600');
    await page.getByRole('button', { name: 'Crear cliente' }).click();
    const webRow = page.locator('tbody tr', { hasText: 'Web de prueba' });
    await expect(webRow).toContainText('http://localhost:5173');
    await expect(webRow).toContainText('Cookie (mismo sitio)');

    // Editar los orígenes.
    await webRow.getByRole('link', { name: 'Editar' }).click();
    await expect(page.getByLabel('Plataforma')).toBeDisabled();
    await page.getByLabel('Orígenes permitidos').fill('http://localhost:5173\nhttps://nuevo.example.com');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.locator('tbody tr', { hasText: 'Web de prueba' })).toContainText('https://nuevo.example.com');

    // Cliente de servicio: el secreto se muestra una sola vez.
    await page.getByRole('link', { name: 'Nuevo cliente' }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('Servicio de prueba');
    await page.getByLabel('Plataforma').selectOption('SERVICE');
    await expect(page.getByLabel('Entrega del refresh token')).toHaveValue('BODY');
    await expect(page.getByLabel('Orígenes permitidos')).toHaveCount(0);
    await page.getByRole('button', { name: 'Crear cliente' }).click();
    const first = await readAndCloseSecret(page);
    const serviceRow = page.locator('tbody tr', { hasText: 'Servicio de prueba' });
    await expect(serviceRow).toBeVisible();
    expect(await page.content()).not.toContain(first);

    // Rotarlo: confirmación y un secreto distinto.
    await serviceRow.getByRole('button', { name: 'Rotar secreto' }).click();
    await expect(page.getByRole('dialog')).toContainText('El secreto anterior deja de valer ya');
    await page.getByRole('dialog').getByRole('button', { name: 'Rotar secreto' }).click();
    const second = await readAndCloseSecret(page);
    expect(second).not.toBe(first);
    expect(await page.content()).not.toContain(second);

    // Desactivar la aplicación con confirmación y verlo en la lista.
    await page.getByLabel('Estado').selectOption('INACTIVE');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByRole('dialog')).toContainText('impide iniciar sesión en todos sus clientes');
    await page.getByRole('dialog').getByRole('button', { name: 'Desactivar' }).click();
    await expect(page.getByText('Cambios guardados.')).toBeVisible();
    await page.goto('/aplicaciones');
    await expect(page.locator('tbody tr', { hasText: code })).toContainText('Inactiva');
  });

  test('una aplicación inexistente muestra «no encontrada»', async ({ page }) => {
    await login(page);
    await page.goto('/aplicaciones/00000000-0000-0000-0000-00000000dead');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aplicación no encontrada');
  });
});
