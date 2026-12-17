import { expect, test } from '@playwright/test';
import { credentials, login } from './helpers';

test.describe('Usuarios', () => {
  test('la lista muestra al administrador y filtra por correo, con el filtro en la URL', async ({ page }) => {
    const { email } = credentials();
    await login(page);
    await page.getByRole('navigation').getByRole('link', { name: 'Usuarios' }).click();
    // Las pruebas acumulan usuarios (no se pueden borrar): el administrador puede no estar en la primera página.
    await expect(page.locator('tbody tr').first()).toBeVisible();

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

test.describe('Detalle de usuario', () => {
  /** Intenta iniciar sesión como otro usuario en un navegador aparte y devuelve el mensaje de error. */
  async function loginAttempt(browser: import('@playwright/test').Browser, email: string, password: string) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/login');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    const alert = page.locator('.form-error');
    await expect(alert).not.toBeEmpty();
    const text = (await alert.textContent()) ?? '';
    await context.close();
    return text;
  }

  test('bloquear, reactivar y restablecer la contraseña de un usuario', async ({ page, browser }) => {
    await login(page);
    const email = `e2e-detalle-${Date.now()}@example.test`;
    const first = 'Primera-Clave-Larga-1';
    const second = 'Segunda-Clave-Larga-2';

    // Alta por la interfaz y entrada al detalle desde la lista.
    await page.goto('/usuarios/nuevo');
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña inicial').fill(first);
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await page.getByLabel('Correo contiene').fill(email);
    await page.getByRole('button', { name: 'Buscar' }).click();
    await page.getByRole('link', { name: email }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(email);
    await expect(page.getByText('no tiene acceso a ninguna aplicación')).toBeVisible();

    // Con la contraseña correcta pero sin acceso a la consola.
    expect(await loginAttempt(browser, email, first)).toContain('No tienes acceso a esta aplicación');

    // Bloquear: confirmación con la consecuencia; cancelar no cambia nada.
    await page.getByLabel('Nuevo estado').selectOption('LOCKED');
    await page.getByRole('button', { name: 'Cambiar estado' }).click();
    await expect(page.getByRole('dialog')).toContainText('Se cerrarán todas sus sesiones');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.locator('dl')).toContainText('Activa');

    await page.getByRole('button', { name: 'Cambiar estado' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Bloquear' }).click();
    await expect(page.locator('dl')).toContainText('Bloqueada');
    expect(await loginAttempt(browser, email, first)).toContain('Tu cuenta no está activa');

    // Reactivar.
    await page.getByLabel('Nuevo estado').selectOption('ACTIVE');
    await page.getByRole('button', { name: 'Cambiar estado' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Activar' }).click();
    await expect(page.locator('dl')).toContainText('Activa');
    expect(await loginAttempt(browser, email, first)).toContain('No tienes acceso a esta aplicación');

    // Restablecer la contraseña: la anterior deja de valer y la nueva sí.
    await page.getByLabel('Nueva contraseña').fill(second);
    await page.getByRole('button', { name: 'Restablecer contraseña' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Restablecer' }).click();
    await expect(page.getByText('Contraseña restablecida')).toBeVisible();
    expect(await loginAttempt(browser, email, first)).toContain('incorrectos');
    expect(await loginAttempt(browser, email, second)).toContain('No tienes acceso a esta aplicación');

    // El listado refleja el estado.
    await page.goto(`/usuarios?email=${encodeURIComponent(email)}`);
    await expect(page.locator('tbody tr', { hasText: email })).toContainText('Activa');
  });

  test('un usuario inexistente muestra «no encontrado»', async ({ page }) => {
    await login(page);
    await page.goto('/usuarios/00000000-0000-0000-0000-00000000dead');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Usuario no encontrado');
  });

  test('en la propia cuenta no se puede bloquear', async ({ page }) => {
    await login(page);
    await page.goto(`/usuarios?email=${encodeURIComponent(credentials().email)}`);
    await page.locator('tbody tr', { hasText: credentials().email }).getByRole('link').click();
    await expect(page.getByText('Es tu propia cuenta')).toBeVisible();
    await expect(page.getByLabel('Nuevo estado').locator('option')).toHaveText(['Selecciona…']);
  });
});
