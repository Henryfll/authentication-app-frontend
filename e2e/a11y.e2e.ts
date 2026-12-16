import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import { login } from './helpers';

/** ACC-01: WCAG 2.1 AA, comprobado con axe-core sobre cada pantalla ya cargada. */
async function scan(page: Page, name: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const summary = results.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.help}\n   ${v.nodes.map((n) => n.target.join(' ')).join('\n   ')}`,
  );
  expect(summary, `Violaciones de accesibilidad en ${name}`).toEqual([]);
}

test.describe('Accesibilidad (WCAG 2.1 AA)', () => {
  test('el detector funciona: una imagen sin texto alternativo y un botón sin nombre se detectan', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<img src="data:," width="10" height="10"><button></button>');
    });
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(results.violations.map((v) => v.id)).toEqual(expect.arrayContaining(['image-alt', 'button-name']));
  });

  test('pantalla de inicio de sesión', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('#email')).toBeVisible();
    await scan(page, 'login');
    // Con errores de validación visibles.
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await scan(page, 'login con errores');
  });

  test('todas las pantallas de la consola', async ({ page }) => {
    test.setTimeout(180_000);
    await login(page);
    await scan(page, 'inicio');

    const open = async (path: string, ready: string) => {
      await page.goto(path);
      await expect(page.locator(ready).first()).toBeVisible();
      await scan(page, path);
    };

    await open('/usuarios', 'tbody tr');
    await open('/usuarios/nuevo', '#email');
    await page.goto('/usuarios');
    await page.locator('tbody tr').first().getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('Cargando…')).toHaveCount(0);
    await scan(page, 'detalle de usuario');

    await open('/aplicaciones', 'tbody tr');
    await open('/aplicaciones/nueva', '#code');
    await page.goto('/aplicaciones');
    await page.locator('tbody tr', { hasText: 'auth-admin' }).getByRole('link', { name: 'auth-admin' }).click();
    await expect(page.getByText('Clientes').first()).toBeVisible();
    await expect(page.locator('#clients-title ~ *, .table-wrap').first()).toBeVisible();
    await scan(page, 'detalle de aplicación');

    const url = page.url();
    await page.goto(`${url}/roles`);
    await expect(page.getByRole('heading', { name: 'Roles', exact: true })).toBeVisible();
    await expect(page.locator('.chips').first()).toBeVisible();
    await scan(page, 'roles y permisos');

    await page.goto(`${url}/accesos`);
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await scan(page, 'administradores');
    await page.locator('tbody tr').first().getByRole('button', { name: /Editar/ }).click();
    await expect(page.locator('#grant-status')).toBeVisible();
    await scan(page, 'editor de acceso');

    await page.goto(`${url}/clientes/nuevo`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await scan(page, 'nuevo cliente');

    await open('/auditoria', 'tbody tr');
    await page.locator('tbody tr').first().getByRole('button', { name: /Detalle/ }).click();
    await expect(page.locator('pre.details, #detail-title').first()).toBeVisible();
    await scan(page, 'auditoría con detalle');

    await open('/cuenta', '#currentPassword');
    await open('/cuenta/sesiones', 'tbody tr');
    await open('/ruta-que-no-existe', 'h1');
  });
});
