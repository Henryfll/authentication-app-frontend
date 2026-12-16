import { defineConfig } from '@playwright/test';

/**
 * Pruebas de extremo a extremo (QA-04) contra un backend real.
 * Requisitos: backend en http://localhost:8080 con el origen http://localhost:4200 registrado en
 * `auth-admin-web`, y las variables E2E_EMAIL y E2E_PASSWORD de un administrador.
 */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  // Comparten la misma cuenta (y «Cerrar todas» cierra todas sus sesiones): nunca en paralelo.
  fullyParallel: false,
  workers: 1,
  // Los logins del administrador pueden esperar al límite de 10 por minuto del backend.
  timeout: 120_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4200',
    // En local se usa el Chrome instalado; en CI, `E2E_CHANNEL=chromium` tras `playwright install chromium`.
    channel: process.env['E2E_CHANNEL'] === 'chromium' ? undefined : (process.env['E2E_CHANNEL'] ?? 'chrome'),
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm start -- --port 4200',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
