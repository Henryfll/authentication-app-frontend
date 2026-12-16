import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** Ejecuta las pruebas de `e2e-secure/` contra la compilación servida con la CSP de despliegue. */
export default defineConfig({
  ...base,
  testDir: './e2e-secure',
  webServer: {
    command: 'node scripts/serve-secure.mjs',
    url: 'http://localhost:4200/login',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
