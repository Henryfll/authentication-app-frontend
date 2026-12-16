import { expect, Page, test } from '@playwright/test';
import { login } from '../e2e/helpers';

/** SEC-02: con la CSP de despliegue, la aplicación funciona y el navegador no registra ninguna violación. */
function watchViolations(page: Page): string[] {
  const found: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) found.push(m.text());
  });
  page.on('pageerror', (e) => found.push(`pageerror: ${e.message}`));
  return found;
}

test('las cabeceras de seguridad se envían con un nonce distinto en cada respuesta', async ({ request }) => {
  const a = await request.get('/login');
  const b = await request.get('/login');
  const csp = a.headers()['content-security-policy'];
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain('connect-src \'self\' http://localhost:8080');
  expect(csp).not.toMatch(/unsafe-inline|unsafe-eval/);
  expect(a.headers()['referrer-policy']).toBe('no-referrer');
  expect(a.headers()['x-content-type-options']).toBe('nosniff');
  const nonce = (r: string) => /nonce-([^']+)'/.exec(r)![1];
  expect(nonce(csp)).not.toBe(nonce(b.headers()['content-security-policy']));
  // El nonce del HTML es el de la cabecera y el marcador ya no está.
  const html = await a.text();
  expect(html).toContain(`nonce="${nonce(csp)}"`);
  expect(html).not.toContain('CSP_NONCE');
});

test('iniciar sesión y recorrer la consola no viola la CSP', async ({ page }) => {
  const violations = watchViolations(page);
  await login(page);
  for (const [path, ready] of [
    ['/usuarios', 'tbody tr'],
    ['/aplicaciones', 'tbody tr'],
    ['/auditoria', 'tbody tr'],
    ['/cuenta/sesiones', 'tbody tr'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator(ready).first()).toBeVisible();
  }
  // Los estilos de componente se inyectan en ejecución con el nonce: si la política los bloqueara, la barra
  // superior (estilo de componente, `display: flex`) perdería su maquetación.
  await expect(page.locator('header.bar')).toHaveCSS('display', 'flex');
  const styles = await page.locator('style[nonce]').count();
  expect(styles).toBeGreaterThan(0);
  expect(violations).toEqual([]);
});

test('un script en línea queda bloqueado por la política', async ({ page }) => {
  await page.goto('/login');
  const blocked = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        document.addEventListener('securitypolicyviolation', () => resolve(true), { once: true });
        const s = document.createElement('script');
        s.textContent = 'window.__ran = true';
        document.head.appendChild(s);
        setTimeout(() => resolve(false), 1000);
      }),
  );
  expect(blocked).toBe(true);
  expect(await page.evaluate(() => (window as unknown as Record<string, unknown>)['__ran'])).toBeUndefined();
});
