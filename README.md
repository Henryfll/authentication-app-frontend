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
| `npm run e2e` | Pruebas de extremo a extremo con Playwright, incluida la accesibilidad (ver abajo) |
| `npm run e2e:secure` | Compila y prueba la aplicación servida con la CSP y las cabeceras de despliegue (ver «Seguridad y despliegue») |

## Pruebas de extremo a extremo

Usan un navegador real contra un **backend real** en `http://localhost:8080` con el origen
`http://localhost:4200` registrado. Levantan `ng serve` solas si no está en marcha.

```bash
E2E_EMAIL=admin@ejemplo.com E2E_PASSWORD='...' npm run e2e
```

- Usan el Chrome instalado. Para otro navegador: `E2E_CHANNEL=msedge`, o `E2E_CHANNEL=chromium` tras `npx playwright install chromium`.
- Comparten una cuenta de administrador y «Cerrar todas» cierra **todas** sus sesiones: usa una cuenta de desarrollo y no las ejecutes en paralelo.
- El backend limita a 10 logins por minuto y por correo y toda la suite usa la misma cuenta: el helper `login` espera la cuenta atrás de la pantalla y reintenta, así que una ejecución completa tarda ~1 minuto.
- Los usuarios no se pueden borrar: cada ejecución deja usuarios `e2e-*@example.test` en la base de desarrollo (`docker compose down -v` en el backend para empezar de cero).
- `e2e/a11y.e2e.ts` recorre todas las pantallas con axe-core (WCAG 2.1 AA, ACC-01). axe no mide el orden del foco ni el sentido de los textos: no sustituye una revisión manual con teclado y lector de pantalla.
- `e2e/body-delivery.e2e.ts` prueba la consola con `refreshDelivery=BODY` (D4). Se omite sin `E2E_BODY_CLIENT_ID`: el `client_id` de un cliente WEB de `auth-admin` con `refreshDelivery=BODY`, `accessTokenTtlSeconds=120` y el origen `http://localhost:4200`. Los clientes no se pueden borrar: se crea uno una vez. Tarda ~1 minuto porque espera a la renovación automática.
- Todavía no corren en la integración continua porque necesitan un backend accesible desde el runner.

## Seguridad y despliegue

La compilación de producción no lleva scripts ni estilos en línea, así que admite una CSP sin `unsafe-inline` ni
`unsafe-eval` (SEC-02). Los estilos de componente que Angular inyecta al arrancar usan un **nonce** que el servidor
genera en cada respuesta y escribe en `index.html` (marcador `CSP_NONCE`).

- `deploy/security-headers.conf.template`: CSP, HSTS, `Referrer-Policy: no-referrer`, `nosniff`, `Permissions-Policy`
  y `Cross-Origin-Opener-Policy`. `${API_ORIGIN}` es el origen de la API (el de `apiBaseUrl`).
- `deploy/nginx.conf.template`: servidor estático de ejemplo (nonce con `sub_filter`, `config.json` sin caché,
  recursos con huella cacheables, `index.html` como respaldo de las rutas). **No se ha probado con nginx.**
- `npm run e2e:secure` sirve `dist/` con `scripts/serve-secure.mjs`, que lee las cabeceras del fragmento anterior,
  y comprueba en un navegador real que la consola funciona sin violaciones de la CSP y que un script en línea se bloquea.
- `config.json` se edita en el servidor, sin recompilar. Si cambia el origen de la API, cambia también `${API_ORIGIN}`.
- HTTPS y HSTS (SEC-01) dependen de quien termine TLS; la consola solo debería publicarse en una red restringida (SEC-10).

La revisión de seguridad del módulo de autenticación (SEC-09) está en `docs/SECURITY_REVIEW_AUTH.md`, con los hallazgos, lo verificado y lo que sigue pendiente.

## Contrato de la API

`docs-backend/openapi.json` es la copia versionada del contrato (OA-02). Al actualizarla, ejecuta `npm run api:generate`.
