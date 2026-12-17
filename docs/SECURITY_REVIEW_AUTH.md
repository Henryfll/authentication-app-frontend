# Revisión de seguridad del módulo de autenticación (SEC-09)

**Fecha:** 2026-12-17 · **Alcance:** `src/app/core/auth`, `core/config`, `core/api`, `features/login`, el interceptor, las guardas, la cuenta y las sesiones, y las cabeceras de despliegue (`deploy/`). **Rama:** `developer`.

> Es una revisión del propio autor con ayuda de pruebas reales contra el backend. **No sustituye una revisión independiente ni una prueba de intrusión**, que se recomiendan antes de abrir la consola a un público más amplio.

## Método

1. Lectura completa del código de autenticación, del interceptor, las guardas, el login y la configuración.
2. Búsqueda de patrones peligrosos en todo `src/` (`innerHTML`, `bypassSecurityTrust*`, `eval`, `localStorage`/`sessionStorage`/`document.cookie`, tokens en la URL, `console.*`).
3. Pruebas contra el backend real (`localhost:8080`): cabeceras de respuesta, y revocación en servidor tras `logout` y `logout-all` con `refreshDelivery=BODY`.
4. Pruebas en navegador real (Playwright): almacenamiento, cookies, reutilización del refresh token, sincronización entre pestañas, CSP, accesibilidad.
5. `npm audit`.

## Hallazgos

| # | Gravedad | Hallazgo | Estado |
|---|---|---|---|
| 1 | Baja | `safeReturnUrl` aceptaba `/\sitio.com`, que algunos navegadores leen como `//sitio.com`. No era explotable (la navegación es del router de Angular, no una redirección del navegador), pero es la defensa equivocada | **Corregido** y con pruebas (`//`, `https://`, `\`, `javascript:`, `/login`) |
| 2 | Baja | El componente de login no tenía pruebas de componente (QA-03): validaciones, mensaje genérico, `429`, ruta de retorno | **Corregido** (`login.spec.ts`) |
| 3 | Media | **El access token sigue siendo válido tras cerrar sesión** hasta que caduca (comprobado: `GET /users/me` devuelve `200` después de `logout`). Es propio de un JWT sin estado y lo decide el backend | **Riesgo residual.** Mitigación: TTL corto en el cliente de la consola (el defecto es 900 s; el mínimo permitido, 60 s). Valorar 300 s |
| 4 | Media | Con `refreshDelivery=BODY` el refresh token está en memoria de JavaScript: un XSS podría robarlo (sesión de hasta 30 días). Con `COOKIE` no | **Riesgo residual.** Mitigado por la CSP estricta, la ausencia de `innerHTML`/`eval` y el nonce. Ver D4: preferir `COOKIE` para la consola |
| 5 | Baja | Si la llamada de `logout` falla (sin red), el estado local se borra pero la sesión del servidor sigue viva (AUTH-08, decisión de diseño) | **Aceptado.** La sesión se puede cerrar luego desde «Mis sesiones» o «Cerrar todas» |
| 6 | Baja | No se comprueba que el `aud` del token sea `auth-admin`. El login siempre va por un cliente de `auth-admin`, así que no es alcanzable sin un fallo del backend | **Recomendación**, no implementada (añade un caso de error que reintentaría en bucle en la renovación) |
| 7 | Baja | Cualquier script del mismo origen puede publicar en el `BroadcastChannel` y cerrar la sesión local de las demás pestañas | **Aceptado.** Solo permite molestar; un script del mismo origen ya tendría control total |
| 8 | Info | Tras un restablecimiento o una generación, la contraseña se queda visible en pantalla hasta salir de la página, para que el administrador pueda comunicarla | **Por diseño** (RF-23); el aviso pide usar un canal seguro |
| 9 | Info | Backend: el límite de 10 intentos por minuto y por correo permite a un tercero bloquear temporalmente a un administrador conocido; el backend no impide revocar el último `SUPER_ADMIN` (L19) | **Backend.** La interfaz muestra la cuenta atrás y pide confirmación reforzada, pero no puede sustituir esas reglas |

## Verificado y correcto

- **Access token solo en memoria.** Sin `localStorage`, `sessionStorage`, `indexedDB` ni `document.cookie` en ninguna parte (comprobado por búsqueda y en el navegador, `auth.e2e.ts`).
- **Refresh token** con `COOKIE`: `HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`, ilegible para JavaScript. Con `BODY`: solo en memoria, sin cookie (`body-delivery.e2e.ts`).
- **El `logout` y el `logout-all` revocan en el servidor** con `BODY` aunque la petición no lleve cuerpo: el refresh posterior da `401 INVALID_REFRESH_TOKEN`.
- **Un refresh a la vez** (promesa compartida y Web Locks) y **reutilización detectada**: el caso `REFRESH_TOKEN_REUSED` cierra la sesión (e2e).
- **El `Authorization` solo se adjunta a la API** (`base + /api/`); una URL como `https://api.example.com.evil.com/api/` no coincide.
- **Reintento único** ante `401 INVALID_TOKEN` o `403 INSUFFICIENT_PERMISSIONS`; sin bucles.
- **Mensaje de login genérico**: no revela si el correo existe ni si la cuenta está bloqueada.
- **Ningún texto del servidor se pinta como HTML**: los mensajes salen de un diccionario por `code`, y `details` de auditoría se enlaza como texto (prueba con `<img onerror>`).
- **Sin estado de usuario en servicios globales**: solo `AuthService` y `AppConfigService` guardan estado; al cerrar sesión no queda nada de otro administrador.
- **Secretos de cliente** (`clientSecret`) solo en el diálogo de un uso; nunca en almacenamiento, historial ni registros.
- **Atributos `autocomplete`** correctos (`username`, `current-password`, `new-password`).
- **Cabeceras de la API** (comprobadas): `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, CSP propia.
- **Dependencias:** `npm audit --omit=dev` → 0 vulnerabilidades. Las avisadas están en herramientas de desarrollo.

## No verificado (pendiente antes de abrir al público)

- La plantilla de **nginx** no se ha ejecutado con nginx; la política sí se probó en un navegador (`npm run e2e:secure`).
- **HTTPS y HSTS** (SEC-01): dependen de quien termine TLS.
- **Orígenes CORS y clientes de producción**: registrar solo los reales; recordar la caché de hasta 30 s.
- **Restringir la consola a una red privada** (SEC-10) y valorar restringir `/api/v1/admin/**` en el proxy.
- **Revisión independiente / prueba de intrusión**, y revisión manual de accesibilidad con lector de pantalla.
- Los avisos de herramientas de desarrollo (`npm audit` completo) no afectan al código que se despliega, pero conviene actualizarlos.

## Recomendaciones antes de producción

1. Decidir D4 para la consola; con `COOKIE`, mismo sitio que la API.
2. Fijar el TTL del access token de `auth-admin-web` en 300 s (hallazgo 3).
3. Registrar un cliente de consola solo con los orígenes de producción y retirar `http://localhost:4200` de producción.
4. Nunca dar el rol `SUPER_ADMIN` a cuentas compartidas; usar `AUDITOR` o `ACCESS_MANAGER` según la tarea.
5. Monitorizar en auditoría `LOGIN_FAILED`, `ACCOUNT_TEMPORARILY_LOCKED` y `REFRESH_TOKEN_REUSED`.
