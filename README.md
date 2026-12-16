# authentication-app-frontend

Consola de administración web (Angular) del servicio de autenticación. Requisitos en
[`docs-backend/FRONTEND_REQUIREMENTS.md`](docs-backend/FRONTEND_REQUIREMENTS.md).

## Desarrollo

```bash
npm ci
npm start          # http://localhost:4200
```

La URL de la API y el `client_id` se leen de `public/config.json` al arrancar (no hace falta recompilar para cambiarlos).

Antes de usar la consola contra un backend, hay que **registrar el origen** en el cliente `auth-admin-web`
(`allowedOrigins`, sección 4.4 del documento de requisitos). Los cambios tardan hasta 30 s en aplicarse.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm test -- --watch=false` | Pruebas unitarias y de componentes (Vitest) |
| `npm run lint` | ESLint |
| `npm run build` | Compilación de producción en `dist/` |
| `npm run api:generate` | Regenera `src/api/schema.d.ts` desde `docs-backend/openapi.json` |
| `npm run api:check` | Falla si los tipos generados no están al día (OA-03) |
| `npm run e2e` | Pruebas de extremo a extremo con Playwright (ver abajo) |

## Pruebas de extremo a extremo

Usan un navegador real contra un **backend real** en `http://localhost:8080` con el origen
`http://localhost:4200` registrado. Levantan `ng serve` solas si no está en marcha.

```bash
E2E_EMAIL=admin@ejemplo.com E2E_PASSWORD='...' npm run e2e
```

- Usan el Chrome instalado. Para otro navegador: `E2E_CHANNEL=msedge`, o `E2E_CHANNEL=chromium` tras `npx playwright install chromium`.
- Comparten una cuenta de administrador y «Cerrar todas» cierra **todas** sus sesiones: usa una cuenta de desarrollo y no las ejecutes en paralelo.
- Todavía no corren en la integración continua porque necesitan un backend accesible desde el runner.

## Contrato de la API

`docs-backend/openapi.json` es la copia versionada del contrato (OA-02). Al actualizarla, ejecuta `npm run api:generate`.
