import { expect, test } from '@playwright/test';
import { credentials, login } from './helpers';

test.describe('Usuarios', () => {
  test('la lista muestra al administrador y filtra por correo, con el filtro en la URL', async ({ page }) => {
    const { email } = credentials();
    await login(page);
    await page.getByRole('navigation').getByRole('link', { name: 'Usuarios' }).click();
    await expect(page.locator('tbody tr', { hasText: email })).toBeVisible();

    await page.getByLabel('Correo contiene').fill(email.split('@')[0]!.toUpperCase()); // sin distinguir mayúsculas
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page).toHaveURL(/email=/);
    await expect(page.locator('tbody tr', { hasText: email })).toBeVisible();

    await page.reload(); // el filtro sobrevive a la recarga
    await expect(page.getByLabel('Correo contiene')).toHaveValue(email.split('@')[0]!.toUpperCase());
    await expect(page.locator('tbody tr', { hasText: email })).toBeVisible();

    await page.getByLabel('Correo contiene').fill('no-existe-' + Date.now());
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page.getByText('No hay usuarios que coincidan')).toBeVisible();
  });

  test('crear un usuario con contraseña generada, verlo en la lista y rechazar el correo duplicado', async ({ page }) => {
    await login(page);
    await page.goto('/usuarios');
    await page.getByRole('link', { name: 'Crear usuario' }).click();

    // Los usuarios no se pueden borrar (L5): cada ejecución deja uno nuevo en la base de datos de desarrollo.
    const email = `e2e-${Date.now()}@example.test`;
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByRole('button', { name: 'Generar' }).click();
    await expect(page.getByLabel('Contraseña inicial')).toHaveValue(/^.{20}$/);
    await page.getByLabel('Nombre (opcional)').fill('Prueba');
    await page.getByRole('button', { name: 'Crear usuario' }).click();

    await expect(page).toHaveURL(/\/usuarios$/);
    await expect(page.getByRole('status').filter({ hasText: `Usuario ${email} creado` })).toBeVisible();

    await page.getByLabel('Correo contiene').fill(email);
    await page.getByRole('button', { name: 'Buscar' }).click();
    const row = page.locator('tbody tr', { hasText: email });
    await expect(row).toContainText('Prueba');
    await expect(row).toContainText('Activa');

    // Mismo correo en otra capitalización: el correo es único sin distinguir mayúsculas.
    await page.getByRole('link', { name: 'Crear usuario' }).click();
    await page.getByLabel('Correo electrónico').fill(email.toUpperCase());
    await page.getByLabel('Contraseña inicial').fill('una-contraseña-larga-1');
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(page.locator('#email-error')).toContainText('Ya existe un usuario con ese correo');
    await expect(page).toHaveURL(/\/usuarios\/nuevo/);
  });

  test('una contraseña de menos de 12 caracteres se rechaza antes de enviar', async ({ page }) => {
    await login(page);
    await page.goto('/usuarios/nuevo');
    await page.getByLabel('Correo electrónico').fill(`e2e-corta-${Date.now()}@example.test`);
    await page.getByLabel('Contraseña inicial').fill('corta');
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(page.locator('#password-error')).toContainText('entre 12 y 128');
  });
});
