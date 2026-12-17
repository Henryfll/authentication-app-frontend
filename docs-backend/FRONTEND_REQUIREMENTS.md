# Requerimientos del frontend

> **Estado:** borrador para revisión · **Fecha:** 2026-11-28 · **Backend de referencia:** rama `developer` (v1, fases 0 a 5 y despliegue) · **Alcance:** consola de administración web, solo para administradores
>
> Este documento reúne lo que hace falta saber y decidir para construir un frontend que consuma este backend. Todo lo que se afirma sobre el comportamiento del servicio **se ha comprobado contra el backend en marcha** (secciones 3.1 y 4.4), salvo lo que se marca expresamente como supuesto o propuesta.
>
> Documentos relacionados: [ARCHITECTURE.md](ARCHITECTURE.md) (diseño del backend) · [DEPLOYMENT.md](DEPLOYMENT.md) (despliegue).

## Índice

1. [Qué es el backend y qué debe construir el frontend](#1-qué-es-el-backend-y-qué-debe-construir-el-frontend)
2. [Decisiones pendientes](#2-decisiones-pendientes)
3. [Contrato OpenAPI: verificación y huecos](#3-contrato-openapi-verificación-y-huecos)
4. [Entornos, conexión y CORS](#4-entornos-conexión-y-cors)
5. [Autenticación y sesión](#5-autenticación-y-sesión)
6. [Autorización en la interfaz](#6-autorización-en-la-interfaz)
7. [Catálogo de endpoints](#7-catálogo-de-endpoints)
8. [Manejo de errores](#8-manejo-de-errores)
9. [Requerimientos funcionales por pantalla](#9-requerimientos-funcionales-por-pantalla)
10. [Reglas de negocio que la interfaz debe respetar](#10-reglas-de-negocio-que-la-interfaz-debe-respetar)
11. [Requerimientos no funcionales](#11-requerimientos-no-funcionales)
12. [Limitaciones del backend que condicionan al frontend](#12-limitaciones-del-backend-que-condicionan-al-frontend)
13. [Plan de entrega propuesto](#13-plan-de-entrega-propuesto)
14. [Apéndice: datos de referencia](#14-apéndice-datos-de-referencia)

---

## 1. Qué es el backend y qué debe construir el frontend

El backend es un **servicio centralizado de identidad y control de acceso** (Java 25, Spring Boot 4, PostgreSQL). Gestiona usuarios y **N aplicaciones**; cada aplicación tiene sus propios clientes (web, móvil, servicio), roles y permisos. Un usuario puede tener acceso a varias aplicaciones, con roles distintos en cada una.

Puntos que condicionan todo el diseño del frontend:

- **No es un proveedor OAuth2/OIDC.** No hay `authorization_code`, PKCE ni redirecciones. El login es una llamada `POST` con email y contraseña, que devuelve un JWT. **No hay SSO**: cada aplicación tiene su propia pantalla de login, que habla directamente con este servicio.
- **El token es por aplicación.** Un access token lleva `aud` (código de la aplicación) y solo los roles y permisos de esa aplicación.
- **La propia plataforma es una aplicación** (`auth-admin`). Administrar usuarios, aplicaciones, roles y accesos exige un token emitido para `auth-admin` con los permisos correspondientes.

### Alcance

**Este frontend es una consola de administración web, de uso exclusivo para administradores.** Los usuarios finales no acceden a ella.

| Producto | Estado | Detalle |
|---|---|---|
| **Consola de administración** (web) | **En alcance** | Gestión de usuarios, aplicaciones, clientes, roles, permisos, accesos y auditoría, más la cuenta del propio administrador (cambiar su contraseña y ver sus sesiones) |
| Portal del usuario (perfil, aplicaciones y sesiones de usuarios finales) | Fuera de alcance | Los usuarios finales no usan este frontend |
| Pantalla de login para otras aplicaciones | Fuera de alcance | Cada aplicación implementa su propio login contra la API (sección 5) |
| Aplicación móvil | Fuera de alcance | La sección 5.4 se conserva solo como referencia |

#### Quién puede entrar a la consola

La consola no tiene un control de acceso propio: **es una aplicación más del servicio (`auth-admin`)** y se controla con los accesos de esa aplicación.

| Situación del usuario | Qué ocurre al iniciar sesión |
|---|---|
| Sin acceso efectivo a `auth-admin` (el caso de todos los usuarios finales) | `403 ACCESS_NOT_GRANTED`: «No tienes acceso a esta aplicación» |
| Con acceso a `auth-admin`, pero sin roles de administración | Inicia sesión, pero la interfaz muestra «Sin permisos» (AUTZ-04) |
| Con acceso y roles de administración | Ve las pantallas que sus permisos permiten (sección 6) |

Para que un usuario **no** pueda usar la consola basta con **no darle acceso a `auth-admin`**. Un administrador nuevo se da de alta creando el usuario y concediéndole acceso a `auth-admin` con uno de sus roles (RF-43).

### Qué el backend **no** ofrece (no se puede construir hoy)

| No existe | Consecuencia para el frontend |
|---|---|
| Registro público de usuarios | No hay pantalla "Crear cuenta". Los usuarios los crea un administrador. El indicador `selfRegistration` de las aplicaciones existe en los datos, pero **ningún endpoint lo usa todavía** |
| Recuperación de contraseña por email | No hay "He olvidado mi contraseña". Un administrador restablece la contraseña (`PUT /admin/users/{id}/password`) |
| Verificación de email | `emailVerified` es siempre `false`. No mostrar avisos de "verifica tu correo" |
| MFA, login social, SSO | No planificar pantallas para ello |
| Edición del perfil (nombre, apellidos, email) | `MeResponse` es de solo lectura |
| Borrado de usuarios, aplicaciones, clientes, roles o permisos | Solo se pueden desactivar o bloquear |

Ver la lista completa de limitaciones en la [sección 12](#12-limitaciones-del-backend-que-condicionan-al-frontend).

---

## 2. Decisiones pendientes

**Decididas:** D1, D2 (Angular), D3, D5, D6, D7 (solo español) y D8. **D4 decidida en parte** (ver su fila). Las recomendaciones son propuestas, no decisiones tomadas.

| # | Decisión | Opciones | Recomendación | Por qué importa |
|---|---|---|---|---|
| D1 | **Alcance** | Solo consola · consola + portal · + móvil | ✔ **Decidido: solo la consola de administración web** | Los usuarios finales no acceden a este frontend |
| D2 | **Framework** | — | ✔ **Decidido: Angular** (TypeScript estricto). Ver «Implicaciones de Angular» debajo | Los requisitos de este documento no dependen del framework, pero fijan cómo se implementan |
| D3 | **Stack móvil** | — | **No aplica** (D1) | — |
| D4 | **Topología de despliegue** | Mismo origen (proxy con `/api`) · Mismo sitio (`app.dominio.com` + `auth.dominio.com`) | ◐ **Decidido en parte.** Las aplicaciones cliente se despliegan en **dominios distintos** de la API, así que sus clientes `WEB` se registran con `refreshDelivery=BODY`. **Pendiente:** dónde se despliega la propia consola (`auth-admin-web`); la consola funciona en los dos modos (verificado en un navegador real contra el backend: con `BODY` no hay cookie, el token se renueva solo y una recarga vuelve al login). Se recomienda el mismo origen que la API (proxy `/api`) para conservar `COOKIE`. Regla general: **mismo sitio con `refreshDelivery=COOKIE`; para dominios distintos, `refreshDelivery=BODY`** | Con `COOKIE` (`SameSite=Strict`), si el frontend y la API están en **sitios distintos** el navegador **no enviará la cookie** y el login no se podrá renovar. Un cliente registrado con `refreshDelivery=BODY` recibe el refresh token en el cuerpo y funciona desde **cualquier dominio** (ver AUTH-03) |
| D5 | **Aplicación `portal`** | — | **No aplica** (D1): la consola usa solo `auth-admin-web` | — |
| D6 | **Login compartido para otras aplicaciones** | — | **No aplica** (D1) | — |
| D7 | **Idiomas** | Solo español · español + inglés | ✔ **Decidido: solo español.** Sin librería de traducción; los textos van en español, centralizados en un único módulo por tema (códigos de error, tipos de auditoría) | Los mensajes del backend están en inglés (sección 8): se traducen por `code` |
| D8 | **Huecos del contrato OpenAPI** | — | **Resuelto** (P0 y P1, sección 3.3) | — |

### Criterios que debe cumplir el framework

El framework es **Angular**. Lo que el backend exige al frontend no depende de él; el que se use debe permitir:

- Un **cliente HTTP con interceptores**, para adjuntar el token, reintentar tras un `401` y serializar los refresh (AUTH-05, AUTH-06).
- **Guardas de ruta** según los permisos (AUTZ-02).
- Mantener el access token **solo en memoria** y restaurar la sesión al cargar (AUTH-02, AUTH-04).
- Un **cliente tipado generado** desde el contrato OpenAPI 3.1 (OA-01). Hay generadores para la mayoría de frameworks y lenguajes, pero **solo se ha probado `openapi-typescript`** (sección 3.4): si el framework elegido usa otro, conviene probar su generador con `openapi.json` antes de decidir. TypeScript es lo recomendado.
- **Formularios con errores por campo** (ERR-03), textos en español (I18N-01) y accesibilidad AA (ACC).
- **Pruebas de extremo a extremo** con un navegador real (QA-04) y una compilación a **recursos estáticos** con configuración en tiempo de ejecución (DEL-01, sección 4.2).

### Implicaciones de Angular

| Requisito | Cómo se cubre en Angular |
|---|---|
| Interceptores HTTP (AUTH-05, AUTH-06) | `HttpInterceptorFn` con `provideHttpClient(withInterceptors([...]))`. El refresh se serializa con un único `Observable` compartido (`shareReplay`) y, entre pestañas, con `navigator.locks` |
| Guardas de ruta (AUTZ-02) | `CanActivateFn` / `CanMatchFn` según `permissions` del token |
| Token solo en memoria (AUTH-02) | Servicio `providedIn: 'root'` con una `signal`; restauración de sesión en `provideAppInitializer` (AUTH-04) |
| Cliente tipado (OA-01) | `openapi-typescript` genera los tipos; las llamadas pueden hacerse con `HttpClient` tipado a mano sobre esos tipos o con un generador específico de Angular (p. ej. `ng-openapi-gen`, **no probado**). Se mantiene OA-04: sin capa manual de tipos duplicados |
| Compatibilidad TypeScript | `openapi-typescript` 7.13 exige TypeScript 5.x; comprobar que la versión de TypeScript que exige la versión de Angular elegida sea compatible (sección 3.4) |
| Formularios con errores por campo (ERR-03) | Reactive Forms, con `setErrors` por `errors[].field` |
| Idioma (I18N-01) | Solo español: `LOCALE_ID` = `es` (registrando `localeEs`) para fechas y números, `lang="es"` en `index.html`. Sin `@angular/localize` ni librería de traducción |
| Carga por rutas (PERF-01) | `loadComponent` / `loadChildren` |
| Pruebas (QA-02 a QA-04) | Vitest o Jasmine/Karma para unidades, Playwright o Cypress para e2e |
| Entrega estática (DEL-01) | `ng build` (salida en `dist/`), con `config.json` en `assets`/`public` cargado antes del arranque |

---

## 3. Contrato OpenAPI: verificación y huecos

### 3.1 Verificación: el contrato existe y se sirve

Se arrancó el backend (`developer`, perfil `local`) y se analizó la especificación publicada.

| Comprobación | Resultado |
|---|---|
| `GET /v3/api-docs` | **200**, `application/json`, 28 KB, **sin autenticación** |
| `GET /swagger-ui.html` | **200** (redirige a la interfaz de Swagger) |
| `GET /v3/api-docs.yaml` | **200** (`application/vnd.oai.openapi`), público como el JSON |
| Versión del formato | **OpenAPI 3.1.0** |
| Contenido | **27 rutas** (**35 operaciones**), **33 esquemas**: 14 de petición, 17 de respuesta o auxiliares y los 2 de error (`Problem`, `ProblemFieldError`) |
| Seguridad | Esquema `bearer` (HTTP, JWT) |
| Etiquetas | Todas las operaciones tienen etiqueta (`Auth`, `Me`, `Admin · …`) |
| Identificadores de operación | **Explícitos, únicos y descriptivos** (`createUser`, `listClients`…), fijados por `OpenApiContractTest`. Lista completa en 14.4 |
| Tipo de contenido | Las respuestas con cuerpo declaran `application/json` |
| Versión | `info.version` es la versión de la compilación (por ejemplo `0.1.0-SNAPSHOT`), la misma que muestra `/actuator/info` |
| Parámetros | Rutas, consultas, cabecera `X-Client-Id` y cookie `refresh_token` documentados |
| Enumeraciones | Incluidas (`status`, `platform`, tipos de auditoría…) |
| Formatos | `uuid`, `date-time`, `email`, límites de longitud y de colección |

> **En producción el contrato está desactivado por defecto** (`OPENAPI_ENABLED=false`). El frontend debe generarse contra un backend local o de desarrollo, o contra una copia versionada del contrato.

**Conclusión: el OpenAPI existe y es utilizable.** La primera verificación encontró cuatro huecos graves (P0) que degradaban el cliente generado; **ya están corregidos** y los fija `OpenApiContractTest`. Los cuatro de prioridad menor (P1) **también están corregidos** (sección 3.3).

### 3.2 Qué está bien

- Cubre todos los endpoints actuales (comparado con la sección 7).
- Los cuerpos de petición declaran los campos obligatorios (`required`) y los límites de longitud.
- Los parámetros de ruta, consulta, cabecera y cookie están descritos.
- Los esquemas se nombran de forma estable y clara (`UserResponse`, `PageResponseUserResponse`…).
- **Los estados de éxito son los reales** (`201` al crear, `204` sin cuerpo, `200`/`201` al conceder un acceso) y las creaciones declaran la cabecera `Location`.
- **Los errores están documentados:** cada operación declara sus respuestas `400`, `401`, `403`, `404`, `409`, `422`, `429` y `500` según corresponda, con el esquema `Problem` y los códigos posibles de cada estado. `Problem.code` es una enumeración con los 33 códigos.
- **Los campos de respuesta son obligatorios por defecto.** Los que pueden valer `null` se declaran `T | null`, y los que el servidor omite cuando están vacíos (`TokenResponse.refreshToken`, `ClientResponse.clientSecret`) son opcionales.
- **Login, refresh y JWKS están marcados como públicos** (`security: []`).
- Las cabeceras `Set-Cookie` del login, el refresh y el logout están descritas.
- **Los `operationId` son descriptivos y estables** (`listUsers`, `createClient`, `revokeMySession`…). Son parte del contrato: cambiar uno es un cambio incompatible para el frontend.

### 3.3 Huecos detectados

| # | Hallazgo | Impacto en el frontend | Prioridad |
|---|---|---|---|
| 1 | **Todas las operaciones declaran la respuesta `200`**, pero varias devuelven **`201`** (crear usuario, aplicación, cliente, rol, permiso; conceder acceso nuevo) o **`204` sin cuerpo** (`logout`, `logout-all`, revocar acceso, cambiar o restablecer contraseña, cerrar una sesión) | Un cliente generado espera cuerpo JSON en un `204` y puede fallar al procesarlo. Los tipos de retorno de las creaciones son incorrectos | **P0** ✔ corregido |
| 2 | **Ningún error está documentado**: no hay respuestas `4xx`/`5xx` ni esquema del cuerpo de error (Problem Details) | El cliente generado no tipa los errores. Hay que escribir el tipo a mano (sección 8) | **P0** ✔ corregido |
| 3 | **Todos los campos de las respuestas son opcionales** (ninguno de los 17 esquemas de respuesta y auxiliares declara `required`) | En TypeScript, `accessToken?: string`, `id?: string`… Obliga a comprobar `undefined` en todas partes | **P0** ✔ corregido |
| 4 | **Login, refresh y JWKS aparecen como protegidos** (heredan la seguridad `bearer` global) aunque son públicos | Un cliente generado puede exigir un token para hacer login | **P0** ✔ corregido |
| 5 | **Los `operationId` son autogenerados** y poco claros: `list`, `list_1`, `list_2`, `list_3`, `list_4`, `get`, `get_1`, `get_2`, `create`, `create_1`, `create_2`, `update`, `update_1`, `revoke`, `revoke_1` | Los nombres de las funciones generadas serían ilegibles e **inestables**: añadir un controlador renumera los demás y rompe el código del frontend | P1 ✔ corregido |
| 6 | **Los tipos de contenido de respuesta son `*/*`** en lugar de `application/json` | Algunos generadores no reconocen el cuerpo como JSON | P1 ✔ corregido |
| 7 | **`/v3/api-docs.yaml` devolvía `401`** (la ruta no estaba en la lista pública) | Las herramientas que piden el YAML no pueden descargarlo sin token. El JSON sí funciona | P1 ✔ corregido |
| 8 | **`info.version` es `dev`** y la URL del servidor es `http://localhost:8080` («Generated server url») | El contrato no indica qué versión de la API es ni dónde está | P1 ✔ corregido |
| 9 | **La entrega del refresh token por cookie no se puede expresar en el esquema**: `TokenResponse.refreshToken` es **opcional** en el esquema: **para clientes web nunca viene en el cuerpo** (va en `Set-Cookie`, que ahora sí está descrita en las respuestas) | El cliente web debe ignorar ese campo. Se explica en la sección 5 | Informativo |
| 8b | **`servers[0].url` del contrato versionado es `http://localhost`** (sin puerto), porque indica desde dónde se descargó, no dónde está la API | Ningún generador debe usar esa URL: la base de la API se toma siempre de la configuración en tiempo de ejecución (sección 4.2) | Informativo |
| 10 | **`Retry-After` no es legible desde el navegador** (CORS no lo expone); `Set-Cookie` tampoco lo es nunca | Para el tiempo de espera de un `429`, usar `retryAfterSeconds` del cuerpo (sección 8) | Informativo |

**Estado.** Los huecos 1 a 4 (P0) están corregidos en el backend con anotaciones de OpenAPI en la capa web, sin cambiar la lógica de negocio. `OpenApiContractTest` los fija: compara el contrato con lo que la API devuelve de verdad (estados, errores reales frente al esquema `Problem`, campos obligatorios y anulables). Los P1 (5 a 8) también están corregidos: `operationId` explícitos (35 de 35, con una tabla fija en el test), respuestas declaradas como `application/json`, `.yaml` público, versión de la compilación en `info.version` y una descripción útil para el servidor. **El contrato ya no tiene huecos conocidos** más allá de los informativos (9 y 10).

### 3.4 Cómo obtener y usar el contrato

```bash
# Arrancar el backend en local (requiere Docker, ver sección 4.4)
./mvnw spring-boot:run

# Descargar el contrato
curl -s http://localhost:8080/v3/api-docs -o openapi.json
```

**Generación del cliente.** `openapi-typescript` 7.13.0 se ejecutó sobre el contrato corregido y genera tipos que **compilan con `tsc --strict`**: los campos obligatorios dejan de llevar `?`, los nullables son `string | null`, las creaciones tipan `201`, los errores tipan `Problem` y `Problem.code` es una unión de los 33 códigos. Las funciones generadas llevan los nombres de 14.4 (`createUser`, `listClients`…). Las demás herramientas (`openapi-fetch`, `orval`) no se han probado en este repositorio.

> **Aviso práctico:** `openapi-typescript` 7.13 exige **TypeScript 5.x**. Con TypeScript 7 (el paquete `typescript` más reciente) falla al arrancar (`ts.factory` no existe). Fijar la versión en el `package.json` del frontend.

```bash
# Tipos TypeScript a partir del contrato
npx openapi-typescript http://localhost:8080/v3/api-docs -o src/api/schema.d.ts
```

Alternativas: `openapi-fetch` para las llamadas tipadas, u `orval` para generar además hooks de TanStack Query.

**Requisitos sobre el contrato:**

| ID | Requisito |
|---|---|
| OA-01 | El frontend **no escribe a mano** los tipos de petición y respuesta: se generan del contrato |
| OA-02 | El contrato se **versiona en el repositorio del frontend** (copia de `openapi.json`) y se actualiza de forma explícita |
| OA-03 | La integración continua **falla si los tipos generados difieren** de los que hay en el repositorio (detecta cambios no regenerados) |
| OA-04 | **No hay capa manual de tipos** sobre el cliente generado. Si se detecta una discrepancia entre el contrato y el comportamiento real, se **corrige en el backend** (y se añade al test de contrato), no en el frontend |
| OA-05 | El cliente HTTP **no depende de los códigos de estado del contrato** para decidir el flujo; usa el estado real de la respuesta |

---

## 4. Entornos, conexión y CORS

### 4.1 URLs

| Entorno | API | Contrato |
|---|---|---|
| Local | `http://localhost:8080` | `/v3/api-docs`, `/swagger-ui.html` |
| Producción | Definida por el despliegue (por ejemplo `https://auth.example.com`) | **Desactivado** salvo `OPENAPI_ENABLED=true` |

### 4.2 Configuración del frontend

| Variable | Descripción |
|---|---|
| URL base de la API | Origen del backend. Si se sirve en el mismo origen, una ruta relativa (`/api/v1`) |
| `client_id` | Identificador público del cliente web registrado. Se envía en la cabecera `X-Client-Id` en **login y refresh** |

La configuración debe poder cambiarse **sin recompilar** (por ejemplo, un `config.json` cargado al arrancar) para usar la misma compilación en todos los entornos.

### 4.3 Clientes (`client_id`)

El `client_id` determina **a qué aplicación se hace login** y **cómo se entrega el refresh token**.

| Cliente | Aplicación | Plataforma | Uso |
|---|---|---|---|
| `auth-admin-web` | `auth-admin` | `WEB` | **Consola de administración.** Ya existe en la base de datos, **pero sin orígenes permitidos** (ver 4.4) |

La consola usa **un único cliente**, `auth-admin-web`. Cada entorno (desarrollo, pruebas, producción) tiene su propia base de datos y, por tanto, su propio `auth-admin-web`, con los orígenes de ese entorno.

### 4.4 CORS: el origen del frontend debe registrarse

El navegador solo puede llamar a la API desde orígenes registrados en el campo `allowedOrigins` de un cliente `WEB` activo. **El cliente `auth-admin-web` se crea con la lista vacía**, así que un frontend web **no puede hablar con la API hasta registrar su origen**.

Comprobado contra el backend en marcha:

| Situación | Resultado |
|---|---|
| Origen sin registrar | La preflight responde `200` **sin cabeceras `Access-Control-*`**: el navegador bloquea la petición |
| Origen registrado | `Access-Control-Allow-Origin` con ese origen y `Access-Control-Allow-Credentials: true` |
| Respuestas de error (`401`, `429`) | **También llevan cabeceras CORS**: el frontend puede leer su cuerpo |
| Cambio de la lista | **Tarda hasta 30 segundos en aplicarse** (la lista se cachea) |

**Cabeceras CORS actuales:**

| Cabecera | Valor |
|---|---|
| Métodos permitidos | `GET, POST, PUT, PATCH, DELETE, OPTIONS` |
| Cabeceras de petición permitidas | `Authorization`, `Content-Type`, `X-Client-Id` |
| Cabeceras de respuesta legibles | `Location`, `WWW-Authenticate` (**no** `Retry-After`) |
| Credenciales | Permitidas (necesario para la cookie del refresh token) |
| Caché de la preflight | 1 hora |

**Registrar el origen de desarrollo** (con el token de un administrador). La lista se **reemplaza completa**: incluye todos los orígenes:

```bash
curl -X PATCH http://localhost:8080/api/v1/admin/applications/00000000-0000-0000-0000-000000000001/clients/00000000-0000-0000-0000-000000000101 \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"allowedOrigins": ["http://localhost:5173"]}'
```

Los orígenes son `esquema://host[:puerto]`, sin ruta, y como máximo 20.

| ID | Requisito |
|---|---|
| ENV-01 | Con `refreshDelivery=COOKIE`, todas las peticiones a la API usan `credentials: 'include'` (o equivalente), porque el refresh token viaja en una cookie. Con `BODY` no es necesario |
| ENV-02 | La documentación del frontend incluye el paso de registrar el origen de cada entorno y avisa del retraso de hasta 30 s |
| ENV-03 | En producción se sirve por **HTTPS**. Con `refreshDelivery=COOKIE` el frontend y la API deben estar en el **mismo sitio** (decisión D4); con `BODY` pueden estar en dominios distintos, siempre que el origen esté registrado en `allowedOrigins` |

### 4.5 Levantar el backend para desarrollar

Requisitos: JDK 25 y Docker.

```bash
# Arranca la aplicación y PostgreSQL (Docker Compose automático en el perfil local)
AUTH_BOOTSTRAP_ADMIN_EMAIL=admin@local.test \
AUTH_BOOTSTRAP_ADMIN_PASSWORD='una contraseña de 12 o más caracteres' \
./mvnw spring-boot:run
```

- Crea el administrador inicial con rol `SUPER_ADMIN` en `auth-admin`.
- En local la cookie del refresh token **no** lleva `Secure` (se usa HTTP).
- Los datos persisten en un volumen de Docker entre arranques. Para empezar de cero: `docker compose down -v`.

---

## 5. Autenticación y sesión

Es la parte más delicada del frontend. Los requisitos nacen de cómo funciona el backend.

### 5.1 Flujo

```mermaid
sequenceDiagram
    participant U as Navegador (SPA)
    participant A as API
    U->>A: POST /auth/login (X-Client-Id, email, contraseña)
    A-->>U: 200 { accessToken, expiresAt, ... } + Set-Cookie refresh_token (HttpOnly)
    Note over U: accessToken solo en memoria
    U->>A: GET /... (Authorization: Bearer accessToken)
    A-->>U: 200
    Note over U: Antes de expirar, o tras un 401 INVALID_TOKEN
    U->>A: POST /auth/refresh (X-Client-Id, cookie automática)
    A-->>U: 200 { accessToken nuevo } + Set-Cookie refresh_token nuevo (rotado)
    Note over U: Al recargar la página: memoria vacía,<br/>se restaura la sesión con un refresh
```

- El **access token** es un JWT de vida corta (15 minutos por defecto, configurable por cliente).
- El **refresh token** es un valor opaco que **se usa una sola vez**: cada refresh devuelve uno nuevo.
- Si se presenta un refresh token **ya usado**, el backend asume que fue robado y **revoca la sesión entera** (`REFRESH_TOKEN_REUSED`).

### 5.2 Requisitos

| ID | Requisito | Motivo |
|---|---|---|
| AUTH-01 | **Login:** `POST /api/v1/auth/login` con cabecera `X-Client-Id` y cuerpo `{ email, password, deviceName? }`. Enviar `deviceName` (por ejemplo, navegador y sistema) para que el usuario reconozca sus sesiones | El nombre aparece en «Mis sesiones» |
| AUTH-02 | El **access token se guarda solo en memoria** (variable o estado de la aplicación). **Nunca** en `localStorage`, `sessionStorage`, cookies propias, IndexedDB ni en la URL | Un XSS no podría llevarse un token persistente |
| AUTH-03 | **`refreshDelivery=COOKIE`:** el frontend **nunca ve el refresh token** (cookie `HttpOnly`); no viene en el cuerpo y el código **no debe leerlo ni enviarlo en el cuerpo**. **`refreshDelivery=BODY`** (cualquier dominio): el login y el refresh devuelven `refreshToken` en el cuerpo, que se envía en `POST /auth/refresh` como `{ "refreshToken": "…" }`; hay que **sustituirlo por el nuevo en cada refresh** (rotación). Guardarlo en memoria o, mejor, en una cookie `HttpOnly` del propio backend de la aplicación (BFF); `localStorage` solo asumiendo el riesgo de XSS | El backend rechaza el transporte que no corresponde al cliente (`INVALID_REFRESH_TOKEN`) |
| AUTH-04 | **Restaurar la sesión al cargar:** al arrancar la aplicación, llamar a `POST /auth/refresh`. Si responde `200`, hay sesión; si responde `401`, mostrar el login. Mientras tanto, mostrar un estado de carga (sin parpadeo del login) | La memoria se pierde al recargar |
| AUTH-05 | **Renovación proactiva:** renovar unos 60 s antes de `expiresAt`. **Renovación reactiva:** ante un `401` con código `INVALID_TOKEN`, renovar una vez y repetir la petición; si vuelve a fallar, ir al login | Evita errores visibles al usuario |
| AUTH-06 | **Un solo refresh a la vez**, dentro de la pestaña (las llamadas simultáneas esperan al mismo) **y entre pestañas** (por ejemplo, con la Web Locks API, `navigator.locks`). Como el navegador comparte la cookie, la segunda pestaña enviará la ya rotada por la primera | **Dos refresh simultáneos con el mismo token se interpretan como reutilización y cierran la sesión** |
| AUTH-07 | **Fallos del refresh:** `INVALID_REFRESH_TOKEN`, `REFRESH_TOKEN_REUSED`, `AUTH_ACCOUNT_INACTIVE`, `ACCESS_NOT_GRANTED` o `AUTH_INVALID_CLIENT` → borrar el estado y llevar al login con el mensaje correspondiente. `429` → esperar `retryAfterSeconds`. Error de red o `5xx` → reintentar con espera creciente **sin cerrar la sesión** | No cerrar sesión por un fallo transitorio |
| AUTH-08 | **Logout:** `POST /auth/logout` (requiere un access token válido; si ha caducado, renovar antes). Borrar el estado local **siempre**, aunque la llamada falle. `POST /auth/logout-all` cierra todos los dispositivos | El backend borra la cookie en la respuesta |
| AUTH-09 | **Sincronizar pestañas:** un logout o una sesión caducada en una pestaña debe reflejarse en las demás (por ejemplo, con `BroadcastChannel`) | Evita pestañas con una sesión muerta |
| AUTH-10 | Los claims del token (nombre, roles, permisos) se decodifican **solo para pintar la interfaz**. La seguridad real la impone el backend | Cualquiera puede alterar lo que ve en su navegador |
| AUTH-11 | La cabecera `Authorization` se envía **solo a la URL de la API**, nunca a terceros | Evita filtrar el token |
| AUTH-12 | Los errores de login muestran mensajes **genéricos** (sección 8). No indicar si el email existe | El backend responde igual en ambos casos a propósito |
| AUTH-13 | Los campos de contraseña usan `autocomplete` correcto (`current-password`, `new-password`), permiten el gestor de contraseñas y **nunca se registran en logs ni en herramientas de errores** | |
| AUTH-14 | Tras un cambio de contraseña (`PUT /users/me/password`), el backend cierra **las demás** sesiones y mantiene la actual. La interfaz lo comunica | |

### 5.3 Contenido del access token

Claims del JWT (RS256). Las demás aplicaciones lo validan con la clave pública de `/.well-known/jwks.json`.

| Claim | Contenido |
|---|---|
| `iss` | URL pública del servicio |
| `sub` | Identificador del usuario (UUID) |
| `aud` | Código de la aplicación (**texto**, no lista, cuando hay un solo destinatario) |
| `azp` | `client_id` que pidió el token |
| `sid` | Identificador de la sesión |
| `jti` | Identificador único del token |
| `iat`, `exp` | Emisión y caducidad (segundos desde 1970) |
| `email` | Email del usuario |
| `roles` | Códigos de los roles en esa aplicación |
| `permissions` | Permisos de esa aplicación (unión de los de sus roles) |

La respuesta del login también trae `expiresIn` (segundos) y `expiresAt` (fecha ISO): usarlos para planificar la renovación en lugar de decodificar el token.

### 5.4 Cliente móvil (fuera del alcance actual; solo referencia)

Esta consola es solo web. Se conserva como referencia de cómo funciona un cliente móvil de cualquier aplicación. **La entrega del refresh token no depende de la plataforma sino del campo `refreshDelivery` del cliente registrado** (no de la petición): `COOKIE` (por defecto en `WEB`) o `BODY` (por defecto en `MOBILE` y `SERVICE`). Un cliente `WEB` puede configurarse con `BODY` (D4) y entonces se comporta como la columna `MOBILE` en lo relativo al token; un cliente `MOBILE` nunca debería usar `COOKIE`.

| Aspecto | `WEB` (`COOKIE`) | `MOBILE` (`BODY`) |
|---|---|---|
| Refresh token en el login | Cookie `HttpOnly` | **En el cuerpo** (`refreshToken`) |
| Enviar el refresh token | Automático (cookie) | Cuerpo `{ "refreshToken": "…" }` en `POST /auth/refresh` |
| Almacenamiento | Gestionado por el navegador | **Keychain (iOS) / Keystore (Android)**. Nunca en preferencias o ficheros sin cifrar |
| Validación de `Origin` | Sí (debe estar registrado) | No aplica |
| Duración por defecto del refresh token | 7 días | 30 días |

Se aplican las mismas reglas de rotación: un refresh token **se usa una sola vez**, así que hay que **guardar el nuevo antes de volver a usarlo** y serializar los refresh (AUTH-06). Si la app se cierra después de recibir el token nuevo y antes de guardarlo, el anterior ya está usado y la sesión se pierde.

### 5.5 Qué no hacer

- No guardar tokens en `localStorage` o `sessionStorage`.
- No lanzar dos refresh a la vez con el mismo token.
- No reintentar en bucle los `401` de login ni los `429`.
- No mostrar mensajes del servidor (`detail`) tal cual: están en inglés y pensados para desarrolladores.
- No ocultar un botón y dar la acción por protegida: el backend decide.

---

## 6. Autorización en la interfaz

### 6.1 Permisos de administración

La consola exige un token con `aud = auth-admin`. Un token de **otra aplicación** sirve para `/users/me/*`, pero **nunca** da acceso a la administración, aunque esa aplicación tenga un rol con el mismo nombre (responde `403 INSUFFICIENT_PERMISSIONS`).

| Pantalla / acción | Permiso necesario |
|---|---|
| Ver usuarios, ver un usuario | `users:read` |
| Crear usuario, cambiar estado, restablecer contraseña | `users:write` |
| Ver aplicaciones, clientes, roles y permisos | `applications:read` |
| Crear o editar aplicaciones, clientes, roles y permisos; rotar secretos | `applications:write` |
| Ver accesos (de una aplicación o de un usuario) | `access:read` |
| Conceder, modificar o revocar accesos | `access:write` |
| Ver la auditoría | `audit:read` |

**Roles de `auth-admin` creados de serie:**

| Rol | Permisos |
|---|---|
| `SUPER_ADMIN` | Todos los anteriores |
| `APP_MANAGER` | `applications:read`, `applications:write` |
| `ACCESS_MANAGER` | `applications:read`, `users:read`, `users:write`, `access:read`, `access:write` |
| `AUDITOR` | `audit:read` |

### 6.2 Requisitos

| ID | Requisito |
|---|---|
| AUTZ-01 | La navegación y las acciones se muestran según los **permisos del token** (`permissions`), no según los roles. Los roles pueden cambiar de significado; los permisos son lo que comprueba el backend |
| AUTZ-02 | Las rutas protegidas tienen **guardas** que redirigen a una pantalla «Sin permisos» (no al login) cuando el usuario está autenticado pero no tiene el permiso |
| AUTZ-03 | Ante un `403 INSUFFICIENT_PERMISSIONS`, mostrar «No tienes permiso para esta acción». **Una vez**, renovar el token y repetir: los permisos se recalculan en cada refresh, por si cambiaron |
| AUTZ-04 | Un usuario sin ningún permiso de administración que entra por `auth-admin-web` **debe ver «Sin permisos»**, no una consola vacía |
| AUTZ-05 | Un `AUDITOR` ve la auditoría pero **no puede resolver nombres** (no tiene `users:read`): mostrar los identificadores con opción de copiarlos |
| AUTZ-06 | Los permisos de las demás aplicaciones (`invoice:read`…) son **datos de esas aplicaciones**, no se usan para mostrar u ocultar nada de este frontend |

---

## 7. Catálogo de endpoints

Prefijo común: `/api/v1`. Los identificadores son UUID y las fechas, ISO-8601 en UTC (`2026-11-28T10:15:30Z`). Los cuerpos son `application/json`.

> **Fuente de verdad de los campos:** el contrato OpenAPI. Esta tabla da el **estado HTTP real**, que **coincide con el contrato**, y las reglas que el contrato no expresa.

### 7.1 Autenticación y sesión

| Operación | Permiso | Petición | Respuesta real |
|---|---|---|---|
| `POST /auth/login` | Público | Cabecera `X-Client-Id`. Cuerpo `{ email, password, deviceName? }` | `200` `TokenResponse`. Cliente con `refreshDelivery=COOKIE`: cookie `refresh_token`. Con `BODY`: `refreshToken` en el cuerpo |
| `POST /auth/refresh` | Público (cookie o cuerpo) | Cabecera `X-Client-Id`. `COOKIE`: cookie. `BODY`: `{ refreshToken }` | `200` `TokenResponse` (token rotado) |
| `POST /auth/logout` | Bearer | — | `204`. Borra la cookie |
| `POST /auth/logout-all` | Bearer | — | `204`. Borra la cookie |
| `GET /.well-known/jwks.json` (sin prefijo `/api/v1`) | Público | — | `200` claves públicas |
| `GET /actuator/health[/liveness\|/readiness]` (sin prefijo) | Público | — | `200` |

`TokenResponse`: `accessToken`, `tokenType` (`Bearer`), `expiresIn`, `expiresAt`, `refreshToken` (solo con `refreshDelivery=BODY`), `refreshTokenExpiresAt`, `application`, `sessionId`.

### 7.2 Usuario autenticado (token de cualquier aplicación)

La consola usa estos endpoints solo para la **cuenta del propio administrador** (`GET /users/me`, `PUT /users/me/password` y las sesiones). `GET /users/me/applications` (lanzador de aplicaciones para usuarios finales) queda **fuera de alcance**.

| Operación | Respuesta real | Notas |
|---|---|---|
| `GET /users/me` | `200` `MeResponse` (`id`, `email`, `firstName`, `lastName`, `status`, `emailVerified`, `createdAt`) | Solo lectura |
| `PUT /users/me/password` `{ currentPassword, newPassword }` | `204` | `400 INVALID_CURRENT_PASSWORD` o `PASSWORD_POLICY_VIOLATION`. Cierra las demás sesiones |
| `GET /users/me/applications` | `200` lista de `{ id, code, name, roles[] }` | Solo accesos **efectivos** a aplicaciones activas. No paginado |
| `GET /users/me/sessions` | `200` lista de `SessionResponse` | Incluye `current` (la sesión del token usado). No paginado |
| `DELETE /users/me/sessions/{sessionId}` | `204` | `404 SESSION_NOT_FOUND` si no existe, no es suya o ya estaba cerrada |

### 7.3 Administración de usuarios

| Operación | Permiso | Petición | Respuesta real |
|---|---|---|---|
| `GET /admin/users` | `users:read` | `email` (contiene, sin distinguir mayúsculas), `status`, `page`, `size` | `200` página de `UserResponse` |
| `POST /admin/users` | `users:write` | `{ email, password, firstName?, lastName? }` | **`201`** `UserResponse` + `Location` |
| `GET /admin/users/{userId}` | `users:read` | — | `200` `UserResponse` |
| `PATCH /admin/users/{userId}/status` | `users:write` | `{ status }` (`ACTIVE`, `LOCKED`, `DISABLED`) | `200` `UserResponse`. `LOCKED`/`DISABLED` cierra todas sus sesiones. `ACTIVE` también levanta un bloqueo temporal por intentos fallidos |
| `PUT /admin/users/{userId}/password` | `users:write` | `{ newPassword }` | `204`. Cierra todas las sesiones y levanta el bloqueo temporal |
| `GET /admin/users/{userId}/access` | `access:read` | — | `200` lista de `AccessResponse`. No paginado |

### 7.4 Administración de aplicaciones, clientes, permisos y roles

| Operación | Permiso | Petición | Respuesta real |
|---|---|---|---|
| `GET /admin/applications` | `applications:read` | `page`, `size` | `200` página de `ApplicationResponse` |
| `POST /admin/applications` | `applications:write` | `{ code, name, description? }` | **`201`** |
| `GET /admin/applications/{appId}` | `applications:read` | — | `200` |
| `PATCH /admin/applications/{appId}` | `applications:write` | `{ name?, description?, status?, selfRegistration?, defaultRoleId? }` | `200` |
| `GET /admin/applications/{appId}/clients` | `applications:read` | — | `200` lista de `ClientResponse`. No paginado |
| `POST /admin/applications/{appId}/clients` | `applications:write` | `{ clientId?, name, platform, refreshDelivery?, allowedOrigins?, accessTokenTtlSeconds?, refreshTokenTtlSeconds? }` | **`201`** `ClientResponse`. Para `SERVICE`, incluye `clientSecret` **una sola vez** |
| `PATCH /admin/applications/{appId}/clients/{clientId}` | `applications:write` | `{ name?, refreshDelivery?, allowedOrigins?, accessTokenTtlSeconds?, refreshTokenTtlSeconds?, status? }` | `200`. Aquí `{clientId}` es el **UUID interno** (campo `id`), no el `clientId` público |
| `POST /admin/applications/{appId}/clients/{clientId}/secret` | `applications:write` | — | `200` con el nuevo `clientSecret` (una sola vez). Solo clientes `SERVICE` (`422` en los demás). `{clientId}` es también el UUID interno |
| `GET /admin/applications/{appId}/permissions` | `applications:read` | — | `200` lista de `PermissionResponse`. No paginado |
| `POST /admin/applications/{appId}/permissions` | `applications:write` | `{ code, description? }` | **`201`** |
| `GET /admin/applications/{appId}/roles` | `applications:read` | — | `200` lista de `RoleResponse` (con sus permisos). No paginado |
| `POST /admin/applications/{appId}/roles` | `applications:write` | `{ code, name, description?, permissionIds? }` | **`201`** `RoleResponse` |
| `GET /admin/applications/{appId}/roles/{roleId}` | `applications:read` | — | `200` |
| `PUT /admin/applications/{appId}/roles/{roleId}/permissions` | `applications:write` | `{ permissionIds }` | `200`. **Reemplaza el conjunto completo** |

### 7.5 Accesos

| Operación | Permiso | Petición | Respuesta real |
|---|---|---|---|
| `PUT /admin/applications/{appId}/access/{userId}` | `access:write` | `{ roleIds, status?, validFrom?, validUntil? }` | **`201`** si el acceso es nuevo, **`200`** si ya existía. **Reemplaza la configuración completa** |
| `GET /admin/applications/{appId}/access/{userId}` | `access:read` | — | `200` `AccessResponse` |
| `DELETE /admin/applications/{appId}/access/{userId}` | `access:write` | — | `204`. El acceso queda en estado `REVOKED` (no se borra) |
| `GET /admin/applications/{appId}/access` | `access:read` | `status`, `page`, `size` | `200` página de `AccessResponse` |

### 7.6 Auditoría

| Operación | Permiso | Petición | Respuesta real |
|---|---|---|---|
| `GET /admin/audit-events` | `audit:read` | `type`, `userId` (como actor o destinatario), `applicationId`, `from` (inclusivo), `to` (exclusivo), `page`, `size` | `200` página de `AuditEventResponse`, del más reciente al más antiguo. `400` si `to` ≤ `from` |

### 7.7 Convenciones

- **Paginación:** `page` empieza en `0`; `size` vale `20` por defecto y **máximo `100`**. La respuesta es `{ content[], page, size, totalElements, totalPages }`.
- **PATCH:** solo se modifican los campos **enviados**. Un campo `null` o ausente significa «sin cambios»; **no se puede vaciar** un valor con `PATCH` (por ejemplo, borrar una descripción).
- **PUT:** reemplaza la configuración completa (roles de un acceso, permisos de un rol).
- **Campos nulos:** en general los campos sin valor (`firstName`, `description`, `validUntil`…) **se envían como `null`**. **Excepción:** `TokenResponse` y `ClientResponse` **omiten** los campos vacíos (por ejemplo, `refreshToken` en un cliente web o `clientSecret` en un cliente que no es `SERVICE`). El contrato lo refleja: los primeros son `T | null` y obligatorios; los omitidos son opcionales.
- **Operaciones que no existen:** borrar usuarios, aplicaciones, clientes, roles o permisos; editar un rol o un permiso; obtener **un solo** cliente o permiso (hay que filtrar la lista); editar el perfil propio.

---

## 8. Manejo de errores

### 8.1 Formato

Todos los errores son **Problem Details (RFC 9457)**, con `Content-Type: application/problem+json`. El contrato OpenAPI los declara con el esquema `Problem`:

```json
{
  "title": "Validation error",
  "status": 400,
  "detail": "Request validation failed",
  "instance": "/api/v1/admin/users",
  "code": "VALIDATION_ERROR",
  "timestamp": "2026-11-28T10:15:30.123Z",
  "errors": [{ "field": "email", "message": "must be a well-formed email address" }]
}
```

| Campo | Notas |
|---|---|
| `code` | **Identificador estable.** Es lo que debe usar el código para decidir |
| `status` | Estado HTTP |
| `title`, `detail` | **En inglés**, para desarrolladores. No mostrarlos al usuario |
| `instance` | Ruta de la petición |
| `timestamp` | Útil para soporte |
| `errors[]` | Solo en errores de validación (`VALIDATION_ERROR`, `PASSWORD_POLICY_VIOLATION`, `INVALID_CURRENT_PASSWORD`): `{ field, message }` por campo |
| `retryAfterSeconds` | Solo en `429` |
| `id` | Solo en los `404` de negocio: el identificador que no se encontró (un texto; en `ACCESS_NOT_FOUND` es `idUsuario@idAplicación`) |
| `type` | Puede venir (`about:blank`) o no |

### 8.2 Códigos y acción de la interfaz

**Autenticación**

| `code` | HTTP | Cuándo | Acción de la interfaz |
|---|---|---|---|
| `AUTH_INVALID_CREDENTIALS` | 401 | Email inexistente, contraseña incorrecta **o cuenta bloqueada temporalmente** | «Correo o contraseña incorrectos, o la cuenta está bloqueada temporalmente». No distinguir |
| `AUTH_ACCOUNT_INACTIVE` | 401 | Contraseña correcta, pero la cuenta está bloqueada o deshabilitada por un administrador | «Tu cuenta no está activa. Contacta con un administrador» |
| `ACCESS_NOT_GRANTED` | 403 | Credenciales correctas, pero sin acceso vigente a la aplicación del cliente | «No tienes acceso a esta aplicación» |
| `AUTH_INVALID_CLIENT` | 401 | `X-Client-Id` desconocido, inactivo, o de una aplicación inactiva; o `Origin` no permitido en un refresh | Error de configuración del frontend o de despliegue: mensaje técnico y aviso a soporte |
| `AUTHENTICATION_REQUIRED` | 401 | Falta el token | Ir al login |
| `INVALID_TOKEN` | 401 | Token mal formado, manipulado, caducado o de otro emisor | Renovar una vez (AUTH-05); si falla, login |
| `INVALID_REFRESH_TOKEN` | 401 | Refresh token ausente, desconocido, caducado, revocado, o enviado por el canal equivocado | Login |
| `REFRESH_TOKEN_REUSED` | 401 | Se reutilizó un refresh token: **la sesión se ha revocado** | Login, con aviso de seguridad: «Por seguridad, tu sesión se ha cerrado» |
| `INSUFFICIENT_PERMISSIONS` | 403 | Token válido sin permiso para la operación | Ver AUTZ-03 |
| `TOO_MANY_REQUESTS` | 429 | Límite de intentos superado | «Demasiados intentos. Inténtalo de nuevo en N segundos», con `retryAfterSeconds` |

**Datos y reglas de negocio**

| `code` | HTTP | Acción de la interfaz |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Marcar cada campo de `errors[].field` con su mensaje (traducido) |
| `MALFORMED_REQUEST` | 400 | Error de programación del frontend: mensaje genérico y registro |
| `PASSWORD_POLICY_VIOLATION` | 400 | Mostrar las reglas de la contraseña (sección 10) |
| `INVALID_CURRENT_PASSWORD` | 400 | «La contraseña actual no es correcta» en ese campo |
| `USER_NOT_FOUND`, `APPLICATION_NOT_FOUND`, `CLIENT_NOT_FOUND`, `PERMISSION_NOT_FOUND`, `ROLE_NOT_FOUND`, `ACCESS_NOT_FOUND`, `SESSION_NOT_FOUND`, `RESOURCE_NOT_FOUND` | 404 | «No se ha encontrado…»; refrescar la lista (pudo borrarlo otro administrador) |
| `USER_EMAIL_ALREADY_EXISTS` | 409 | «Ya existe un usuario con ese correo» en el campo |
| `APPLICATION_CODE_ALREADY_EXISTS`, `CLIENT_ID_ALREADY_EXISTS`, `PERMISSION_ALREADY_EXISTS`, `ROLE_ALREADY_EXISTS` | 409 | «Ese código ya existe» en el campo |
| `CONFLICT` | 409 | Modificación concurrente: «Otro usuario ha cambiado este dato. Recarga e inténtalo de nuevo» |
| `BUSINESS_RULE_VIOLATION` | 422 | Regla de negocio no cumplida. Mostrar un mensaje según la operación (ver sección 10) |
| `INVALID_CLIENT_CONFIGURATION` | 422 | Combinación no válida (orígenes en un cliente que no es web, secreto en un cliente público…) |
| `METHOD_NOT_ALLOWED`, `UNSUPPORTED_MEDIA_TYPE` | 405, 415 | Error de programación |
| `INTERNAL_ERROR` | 500 | «Ha ocurrido un error. Inténtalo más tarde». Mostrar `timestamp` para soporte |

### 8.3 Requisitos

| ID | Requisito |
|---|---|
| ERR-01 | Un **único** módulo traduce `code` → mensaje de usuario (en español) y acción. Los componentes no interpretan estados HTTP |
| ERR-02 | Un `code` desconocido (el backend puede añadir nuevos) cae en un mensaje genérico según el estado HTTP, **sin romper** |
| ERR-03 | Los errores de validación se asocian al campo concreto del formulario, no solo a un aviso global |
| ERR-04 | Los errores de red (sin respuesta) y los `5xx` se distinguen de los de negocio, con opción de reintentar |
| ERR-05 | **Nunca** se registran ni se envían a herramientas de seguimiento de errores: contraseñas, `Authorization`, cookies ni `clientSecret` |
| ERR-06 | Un `429` no genera reintentos automáticos hasta que pase `retryAfterSeconds`. **Se lee del cuerpo**: la cabecera `Retry-After` no es accesible desde el navegador |

---

## 9. Requerimientos funcionales por pantalla

Los criterios son comprobables. Las pantallas de A requieren los permisos de la sección 6.

### 9.1 Comunes

| ID | Pantalla | Requisitos |
|---|---|---|
| RF-01 | **Login** | Campos correo y contraseña. Mensajes de la sección 8. Botón desactivado durante la petición. Muestra el bloqueo por `429` con cuenta atrás. Sin «Crear cuenta» ni «Olvidé mi contraseña» (no existen en el backend; mostrar «Si has olvidado tu contraseña, contacta con un administrador» si se desea) |
| RF-02 | **Estructura general** | Menú según permisos, nombre del usuario, acceso a «Mi cuenta» y cierre de sesión |
| RF-03 | **Sesión caducada** | Mensaje claro y vuelta al login recordando la ruta de destino |
| RF-04 | **Sin permisos / no encontrada** | Pantallas diferenciadas (403 y 404) |
| RF-05 | **Estados de lista** | Cada lista tiene estado de carga, vacío y error con reintento |

### 9.2 Cuenta del administrador

Los administradores usan `/users/me/*` para gestionar su propia cuenta. En particular, **el primer administrador debe cambiar la contraseña con la que se creó** (ver [DEPLOYMENT.md](DEPLOYMENT.md)).

| ID | Pantalla | Requisitos |
|---|---|---|
| RF-10 | **Mi cuenta** | Muestra correo, nombre, estado y fecha de alta (solo lectura). Incluye el cambio de contraseña: contraseña actual, nueva y confirmación, con la política de la sección 10, el aviso «Se cerrarán tus demás sesiones» y los errores `INVALID_CURRENT_PASSWORD` y `PASSWORD_POLICY_VIOLATION` en su campo |
| RF-11 | **Mis sesiones** | Lista de dispositivos: aplicación, plataforma, dispositivo, IP, navegador, creación y último uso. La actual aparece marcada y sin botón de cerrar (para eso está «Cerrar sesión»). Botón por sesión y «Cerrar todas» con confirmación |

### 9.3 Gestión de la plataforma

**Usuarios** (`users:*`)

| ID | Pantalla | Requisitos |
|---|---|---|
| RF-20 | **Lista de usuarios** | Paginada (20 por defecto). Filtro por correo (contiene) y por estado. Muestra correo, nombre, estado y alta |
| RF-21 | **Crear usuario** | Correo, contraseña inicial (con la política y un generador opcional), nombre y apellidos. Aviso de que la contraseña debe comunicarse por un canal seguro. `USER_EMAIL_ALREADY_EXISTS` en el campo |
| RF-22 | **Detalle de usuario** | Datos, estado y **sus accesos** (`GET /admin/users/{id}/access`). Acciones: cambiar estado, restablecer contraseña |
| RF-23 | **Cambiar estado** | Selector `ACTIVE`/`LOCKED`/`DISABLED` con **confirmación que explique la consecuencia**: bloquear o deshabilitar **cierra todas sus sesiones**; activar levanta un bloqueo temporal |
| RF-24 | **Restablecer contraseña** | Nueva contraseña con la política. Confirmación: «Se cerrarán todas sus sesiones» |

**Aplicaciones, clientes, roles y permisos** (`applications:*`)

| ID | Pantalla | Requisitos |
|---|---|---|
| RF-30 | **Lista de aplicaciones** | Paginada. Código, nombre y estado. `auth-admin` se distingue como **aplicación de la plataforma** |
| RF-31 | **Crear aplicación** | `code` con las reglas de la sección 10 (**no se podrá cambiar después**: avisarlo) y nombre |
| RF-32 | **Detalle de aplicación** | Editar nombre, descripción y estado. Activar el auto-registro exige un rol por defecto (de esa aplicación). Aviso de que desactivar la aplicación impide el login en todos sus clientes |
| RF-33 | **Clientes** | Lista por aplicación. Crear con plataforma `WEB`/`MOBILE`/`SERVICE`. Selector de **entrega del refresh token** (`refreshDelivery`: `COOKIE` o `BODY`), con el valor por defecto según la plataforma y una explicación (`COOKIE` solo si la consola y la API están en el mismo sitio; `BODY` funciona desde cualquier dominio). Orígenes solo para `WEB`, con validación del formato. TTL con los rangos de la sección 10. Editar nombre, orígenes, TTL y estado |
| RF-34 | **Secreto de cliente** | Para `SERVICE`, el secreto se muestra **una sola vez** (al crear o rotar), en un diálogo que obliga a copiarlo y confirmar. **No se conserva en el estado ni en el historial** una vez cerrado. Rotar pide confirmación («el secreto anterior deja de valer ya») |
| RF-35 | **Permisos** | Catálogo por aplicación (lista y crear). Formato `recurso:accion` |
| RF-36 | **Roles** | Lista con sus permisos. Crear un rol con permisos iniciales. Asignar permisos con un selector múltiple que **reemplaza el conjunto completo** |

**Accesos** (`access:*`)

| ID | Pantalla | Requisitos |
|---|---|---|
| RF-40 | **Accesos de una aplicación** | Paginada, con filtro por estado. Muestra usuario, estado, roles, vigencia y la insignia **«Efectivo» / «No efectivo»** (campo `effective`) |
| RF-41 | **Conceder o editar acceso** | Estado, roles (solo los de esa aplicación), `validFrom` y `validUntil` (opcional, posterior al inicio). Distingue «concedido» (`201`) de «actualizado» (`200`). Aviso: suspender o revocar **cierra las sesiones del usuario en esa aplicación** |
| RF-42 | **Revocar acceso** | Confirmación. El acceso pasa a `REVOKED` y se puede volver a conceder |
| RF-43 | **Administradores de la plataforma** | Vista de los accesos a la aplicación `auth-admin`, que es la que decide quién entra a la consola: usuario, roles y «Efectivo»/«No efectivo». Atajo para dar de alta un administrador: crear el usuario y concederle acceso a `auth-admin` con un rol (`SUPER_ADMIN`, `APP_MANAGER`, `ACCESS_MANAGER` o `AUDITOR`). **El backend no impide que un administrador revoque o suspenda su propio acceso, ni el del último `SUPER_ADMIN`**: la interfaz debe pedir una confirmación reforzada (por ejemplo, escribir el correo) y no ofrecer esa acción sobre el propio usuario (ver L19) |

**Auditoría** (`audit:read`)

| ID | Pantalla | Requisitos |
|---|---|---|
| RF-50 | **Registro de auditoría** | Paginado, del más reciente al más antiguo. Filtros: tipo, usuario, aplicación, rango de fechas. Muestra tipo, fecha, actor, destinatario, aplicación e IP |
| RF-51 | **Detalle de un evento** | Muestra `details` como **texto con formato** (nunca como HTML). Tipos de evento traducidos |

---

## 10. Reglas de negocio que la interfaz debe respetar

El **servidor es la fuente de verdad**: el frontend las replica solo para dar mensajes inmediatos. Un cambio en el backend manda sobre esta tabla.

| Tema | Regla |
|---|---|
| **Contraseña** | De **12 a 128** caracteres. Sin reglas de composición (no exige mayúsculas ni símbolos). **No** puede ser una contraseña común, ni un solo carácter repetido, ni **contener la parte local del correo** (lo que va antes de `@`). Al cambiarla, debe ser **distinta de la actual** |
| **Correo** | Máximo 254 caracteres. Se guarda en minúsculas y es **único sin distinguir mayúsculas** |
| **Nombre y apellidos** | Máximo 100 caracteres, opcionales |
| **Código de aplicación** (`code`) | 3 a 50 caracteres: letras minúsculas, dígitos y guiones; **empieza por letra y no termina en guion**. Se guarda en minúsculas. **No se puede cambiar** (es el `aud` del token) |
| **`client_id`** | 3 a 100 caracteres: minúsculas, dígitos y guiones. Si no se indica, se genera como `<aplicación>-<plataforma>` |
| **Código de rol** | 2 a 50 caracteres: **mayúsculas**, dígitos y `_`; empieza por letra. Único por aplicación |
| **Código de permiso** | `recurso:accion` (varios niveles posibles, por ejemplo `reports:sales:export`): minúsculas, dígitos y guiones. 3 a 100 caracteres. Único por aplicación |
| **Nombres y descripciones** | Nombre: hasta 100. Descripción: hasta 1000 |
| **Plataforma de un cliente** | `WEB`, `MOBILE` o `SERVICE`. **No se puede cambiar** tras crearlo. Solo `SERVICE` es confidencial y tiene secreto |
| **Entrega del refresh token** (`refreshDelivery`) | `COOKIE` (solo mismo sitio) o `BODY` (cualquier dominio). Por defecto `COOKIE` en `WEB` y `BODY` en el resto. Se puede cambiar con `PATCH`. Cambiarlo en un cliente en uso invalida el transporte de las sesiones existentes (`INVALID_REFRESH_TOKEN`): avisarlo |
| **Orígenes** | Solo en clientes `WEB`. Formato `http(s)://host[:puerto]`, sin ruta ni parámetros. Máximo 20. Se normalizan a minúsculas y sin duplicados |
| **TTL del access token** | De **60 s a 3600 s** (1 min a 1 h). Por defecto 900 s |
| **TTL del refresh token** | De **3600 s a 7 776 000 s** (1 h a 90 días). Por defecto 7 días (web) y 30 días (móvil) |
| **Auto-registro** | Activarlo exige un **rol por defecto** que pertenezca a la misma aplicación (`422` si no). *Hoy ningún endpoint lo utiliza.* |
| **Permisos de un rol** | Todos deben ser **de la misma aplicación** que el rol |
| **Roles de un acceso** | Todos deben ser **de la misma aplicación** que el acceso |
| **Acceso** | Uno por usuario y aplicación. Estado por defecto `ACTIVE`. `validUntil` debe ser **posterior** a `validFrom`. Es **efectivo** solo si está `ACTIVE`, dentro de su vigencia **y** la aplicación está activa |
| **Revocar un acceso** | No se borra: queda `REVOKED` y puede volver a concederse |
| **Bloqueo temporal** | Tras **5 intentos fallidos seguidos** la cuenta se bloquea 15 minutos; cada fallo adicional **duplica** el tiempo, hasta 24 h. Un login correcto lo reinicia. Un administrador lo levanta activando la cuenta o restableciendo la contraseña |
| **Límite de intentos** | Login: 30 por minuto y por IP, 10 por minuto y por correo. Refresh: 120 por minuto y por IP. **Varios usuarios tras la misma IP (una oficina) comparten el límite por IP** |
| **Sesiones** | Cierre de todas las sesiones al: bloquear o deshabilitar al usuario, restablecer su contraseña, suspender o revocar un acceso (solo las de esa aplicación). Cambiar la contraseña propia cierra las demás |
| **Access token tras cerrar sesión** | Sigue siendo válido hasta que caduca (15 min por defecto). El frontend lo descarta, pero **otras aplicaciones lo aceptarán** hasta entonces |

---

## 11. Requerimientos no funcionales

### 11.1 Seguridad

| ID | Requisito |
|---|---|
| SEC-01 | Servir **solo por HTTPS**, con HSTS y redirección desde HTTP |
| SEC-02 | **Content-Security-Policy** estricta: sin `unsafe-inline` ni `unsafe-eval`, `frame-ancestors 'none'`, `connect-src` limitado a la API. Sin scripts de terceros en las pantallas de login y de contraseña |
| SEC-03 | **Nunca** renderizar datos del servidor como HTML (`dangerouslySetInnerHTML`, `innerHTML`). En especial los de la auditoría (`details`, correos, nombres) |
| SEC-04 | Dependencias con **auditoría automática de vulnerabilidades** en CI y archivo de bloqueo versionado |
| SEC-05 | Sin secretos en el código ni en la configuración pública del frontend: todo lo que llega al navegador es público |
| SEC-06 | `Referrer-Policy: no-referrer` o equivalente, y sin tokens ni identificadores sensibles en la URL |
| SEC-07 | Comprobación de integridad de los recursos de terceros si los hay (SRI), preferiblemente ninguno |
| SEC-08 | El `clientSecret` de un cliente `SERVICE` no se guarda en ningún almacén (estado global, caché de consultas, historial, registros) |
| SEC-09 | Revisión de seguridad específica del módulo de autenticación antes de abrir al público |
| SEC-10 | *(Recomendado)* Como solo la usan administradores, publicar la consola en una **red restringida** (VPN o lista de direcciones permitidas) y valorar restringir también `/api/v1/admin/**` en el proxy inverso. Es una medida de despliegue, no del backend: el login de la API sigue siendo público |

### 11.2 Accesibilidad

| ID | Requisito |
|---|---|
| ACC-01 | Cumplir **WCAG 2.1 nivel AA** |
| ACC-02 | Todo es operable con teclado, con foco visible y orden lógico |
| ACC-03 | Los errores de formulario se anuncian a lectores de pantalla (`aria-live`) y se asocian a su campo |
| ACC-04 | Contraste suficiente; la información no depende solo del color (los estados llevan texto) |
| ACC-05 | Tablas con cabeceras semánticas y paginación accesible |

### 11.3 Internacionalización

| ID | Requisito |
|---|---|
| I18N-01 | La aplicación funciona **solo en español** (D7). No se instala librería de traducción. Los textos de dominio (códigos de error, tipos de evento de auditoría, estados) viven en diccionarios únicos, no dispersos por los componentes |
| I18N-02 | El servidor devuelve fechas en **UTC**: mostrarlas en la zona horaria del usuario, con formato local (`Intl`). Al enviar `validFrom`/`validUntil`, convertir a UTC |
| I18N-03 | Los **códigos de error** y los **tipos de evento de auditoría** se traducen con diccionarios propios: el backend los devuelve en inglés o como constantes |

### 11.4 Rendimiento y compatibilidad

| ID | Requisito |
|---|---|
| PERF-01 | Carga por rutas (code splitting): la pantalla de login no descarga la consola de administración |
| PERF-02 | Las listas usan **paginación del servidor**; nunca se cargan todos los datos para filtrar en el navegador |
| PERF-03 | Caché de consultas con invalidación tras las modificaciones (por ejemplo, tras crear un usuario se recarga la lista) |
| PERF-04 | *(Propuesta)* Primera carga del login rápida en una conexión estándar. Fijar un presupuesto concreto de tamaño al iniciar el proyecto |
| COMP-01 | Navegadores actuales de escritorio (últimas dos versiones principales). Si se usa la Web Locks API (AUTH-06), prever una alternativa para los que no la tengan |
| COMP-02 | **Escritorio como objetivo principal**, usable en tableta. No se requiere soporte para móvil |

### 11.5 Calidad y entrega

| ID | Requisito |
|---|---|
| QA-01 | Si se usa TypeScript (recomendado para aprovechar el contrato tipado), en modo estricto; linter y formateo automáticos en cualquier caso |
| QA-02 | **Pruebas unitarias del cliente de autenticación**: un solo refresh a la vez, reintento tras `401`, restauración de sesión, fallos de refresh, sincronización entre pestañas. Es el código con más riesgo |
| QA-03 | **Pruebas de componentes** de los formularios (validaciones y mensajes de error por `code`) |
| QA-04 | **Pruebas de extremo a extremo** con un navegador real contra el backend real (puede levantarse con `compose.prod.yaml`; ver `scripts/smoke-test.sh` como modelo): login, refresh, logout, un flujo de cada pantalla de administración, y el caso de reutilización del refresh token |
| QA-05 | Integración continua: tipos, linter, pruebas, compilación, **comprobación de que los tipos generados están al día (OA-03)** y auditoría de dependencias |
| QA-06 | Cobertura mínima *(propuesta)* del 80 % en la capa de autenticación y de acceso a la API |
| DEL-01 | Entrega como **recursos estáticos** (CDN o servidor web) con *fallback* a `index.html` para las rutas de la SPA; opcionalmente una imagen de contenedor |
| DEL-02 | Caché larga para los recursos con huella y **sin caché** para `index.html` y `config.json` |
| DEL-03 | Cabeceras de seguridad (SEC-01, SEC-02) configuradas en el servidor del frontend |
| OBS-01 | Seguimiento de errores del frontend **sin datos personales ni tokens** (ERR-05) |

---

## 12. Limitaciones del backend que condicionan al frontend

Resumen de lo que el backend **no hace o hace de forma distinta a lo esperable**, y qué implica para la interfaz. Algunas son mejoras previstas para versiones futuras.

| # | Limitación | Implicación |
|---|---|---|
| L1 | **No hay registro público** de usuarios (el indicador `selfRegistration` existe, pero ningún endpoint lo usa) | Sin pantalla de alta. Los usuarios los crea un administrador |
| L2 | **No hay recuperación de contraseña ni verificación de correo** | Sin «Olvidé mi contraseña». Un administrador restablece la contraseña |
| L3 | **No hay SSO** | Cada aplicación tiene su login; entrar en una no inicia sesión en otra |
| L4 | **No hay edición del perfil propio** | «Mi perfil» es de solo lectura |
| L5 | **No hay borrado** de usuarios, aplicaciones, clientes, roles ni permisos | Solo desactivar o bloquear. Los datos erróneos no se pueden eliminar |
| L6 | **No hay `GET` de un cliente o permiso individual**; el `PATCH` de un cliente usa su UUID interno | Obtenerlos filtrando la lista |
| L7 | **Varias listas no están paginadas**: clientes, permisos, roles, sesiones y accesos de un usuario | Aceptable con pocos datos; atención si crecen |
| L8 | **Filtros limitados**: usuarios solo por correo y estado; aplicaciones sin búsqueda; auditoría sin búsqueda por nombre | Filtrar en el cliente solo sobre lo ya cargado |
| L9 | **Cambios de orígenes CORS: hasta 30 s** de retraso | Avisarlo en la documentación y en la interfaz de clientes |
| L10 | **`Retry-After` no es legible** desde el navegador | Usar `retryAfterSeconds` del cuerpo |
| L11 | **Dos refresh simultáneos con el mismo token cierran la sesión** | AUTH-06 es obligatorio |
| L12 | **Los access tokens no se pueden revocar**: tras cerrar sesión siguen válidos hasta caducar | Aceptable para 15 min; documentarlo |
| L13 | **Una sola clave de firma**. Cambiarla invalida los access tokens vigentes (los clientes se recuperan renovando) | Una oleada de `401 INVALID_TOKEN` se resuelve con AUTH-05 |
| L14 | **Límites de intentos por instancia** y por IP | Varios usuarios tras la misma IP comparten el límite |
| L15 | **El contrato OpenAPI está desactivado en producción** por defecto | Generar el cliente contra un backend local o una copia versionada (OA-02) |
| L16 | **Los mensajes (`title`, `detail`) están en inglés** | Traducir por `code` |
| L17 | **No hay notificaciones en tiempo real** | Sin actualización automática: botón de recarga y refresco al volver a la pestaña |
| L18 | El **refresh token web exige `Origin` registrado**. Con `refreshDelivery=COOKIE` la cookie es `SameSite=Strict` | Mismo sitio obligatorio solo con `COOKIE`; para otros dominios, registrar el cliente con `BODY` (D4) |
| L19 | **El backend no impide revocar el propio acceso ni el del último `SUPER_ADMIN`**, y arrancar con las variables del administrador inicial **no lo restaura** si el acceso ya existe, aunque esté revocado (*por lectura del código; no probado*). Se recupera arrancando con **otro** correo en `AUTH_BOOTSTRAP_ADMIN_EMAIL` | Confirmación reforzada en la interfaz (RF-43) |

---

## 13. Plan de entrega propuesto

| Fase | Contenido | Criterio de aceptación |
|---|---|---|
| **F0. Decisiones y contrato** | Resolver D4 (el resto ya está decidido; D2 = Angular, D7 = solo español). ~~Backend: corregir los huecos P0 del OpenAPI~~ (hecho, 3.3). Registrar los clientes y orígenes de desarrollo | Contrato regenerado con estados, errores, campos obligatorios y rutas públicas correctos |
| **F1. Base** | Proyecto, TypeScript estricto, cliente generado (OA-01 a OA-03), configuración en tiempo de ejecución, integración continua, sistema de diseño base y configuración regional en español | CI en verde, con la comprobación de tipos generados |
| **F2. Autenticación** | Login, restauración de sesión, refresh proactivo y reactivo, un solo refresh a la vez, logout, sincronización entre pestañas, guardas de rutas, manejo de errores (sección 8) y la cuenta del administrador (RF-10, RF-11) | Pruebas unitarias y e2e de QA-02 y QA-04 en verde, incluida la reutilización de un refresh token |
| **F3. Administración I** | Usuarios (RF-20 a RF-24), aplicaciones y clientes (RF-30 a RF-34) | Un administrador crea una aplicación y un cliente web y el origen se usa desde el propio frontend |
| **F4. Administración II** | Permisos y roles (RF-35, RF-36), accesos (RF-40 a RF-43), auditoría (RF-50, RF-51) | Un administrador da acceso a un usuario y el acceso aparece como «Efectivo»; los eventos quedan en la auditoría |
| **F5. Endurecimiento y entrega** | Accesibilidad (ACC), CSP y cabeceras (SEC), revisión de seguridad, rendimiento, documentación y despliegue | Lista de comprobación de la definición de terminado |

**Definición de terminado de cada fase:**

- Los requisitos de la fase se cumplen y están probados.
- No hay tipos manuales que dupliquen el contrato (OA-04).
- Accesibilidad y seguridad revisadas en lo que se añade.
- Textos en español, sin literales de dominio dispersos (I18N-01).
- Documentación actualizada (incluidas las decisiones nuevas).

---

## 14. Apéndice: datos de referencia

### 14.1 Datos de serie (`auth-admin`)

| Elemento | Valor |
|---|---|
| Aplicación `auth-admin` | `00000000-0000-0000-0000-000000000001` |
| Cliente `auth-admin-web` (UUID interno) | `00000000-0000-0000-0000-000000000101` (plataforma `WEB`, access 900 s, refresh 604 800 s, **sin orígenes**) |
| Permisos | `applications:read`, `applications:write`, `users:read`, `users:write`, `access:read`, `access:write`, `audit:read` |
| Roles | `SUPER_ADMIN` (`…0301`), `APP_MANAGER` (`…0302`), `ACCESS_MANAGER` (`…0303`), `AUDITOR` (`…0304`) |

### 14.2 Tipos de evento de auditoría

`LOGIN_SUCCEEDED`, `LOGIN_FAILED`, `ACCOUNT_TEMPORARILY_LOCKED`, `ACCOUNT_UNLOCKED`, `LOGOUT`, `LOGOUT_ALL`, `SESSION_REVOKED`, `REFRESH_TOKEN_REUSED`, `USER_CREATED`, `USER_STATUS_CHANGED`, `PASSWORD_CHANGED`, `PASSWORD_RESET`, `ACCESS_GRANTED`, `ACCESS_REVOKED`, `APPLICATION_CREATED`, `APPLICATION_UPDATED`, `CLIENT_CREATED`, `CLIENT_UPDATED`, `CLIENT_SECRET_ROTATED`, `PERMISSION_CREATED`, `ROLE_CREATED`, `ROLE_PERMISSIONS_CHANGED`.

`LOGIN_FAILED` incluye en `details.reason`: `UNKNOWN_USER`, `INVALID_PASSWORD`, `TEMPORARILY_LOCKED`, `ACCOUNT_INACTIVE`, `ACCESS_NOT_GRANTED` o `INVALID_CLIENT`.

### 14.3 Lista de comprobación del primer día

- [ ] Backend local en marcha con el administrador inicial (sección 4.5).
- [ ] Iniciar sesión con `auth-admin-web` desde `curl` y comprobar los claims del token.
- [ ] Registrar el origen del frontend en `auth-admin-web` y esperar 30 s (sección 4.4).
- [ ] Descargar `openapi.json` y versionarlo (OA-02).
- [ ] Comprobar en el navegador que la cookie del refresh token llega (`HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`).
- [ ] Decidir D4 y registrar la respuesta en este documento.

### 14.4 Identificadores de operación (`operationId`)

Nombres de las funciones que genera el cliente. Son parte del contrato y los fija `OpenApiContractTest`.

| Grupo | Operación | `operationId` |
|---|---|---|
| Me | `GET /api/v1/users/me` | `getMe` |
| Me | `GET /api/v1/users/me/applications` | `listMyApplications` |
| Me | `PUT /api/v1/users/me/password` | `changeMyPassword` |
| Me | `GET /api/v1/users/me/sessions` | `listMySessions` |
| Me | `DELETE /api/v1/users/me/sessions/{sessionId}` | `revokeMySession` |
| Admin · Users | `GET /api/v1/admin/users` | `listUsers` |
| Admin · Users | `POST /api/v1/admin/users` | `createUser` |
| Admin · Users | `GET /api/v1/admin/users/{userId}` | `getUser` |
| Admin · Users | `PUT /api/v1/admin/users/{userId}/password` | `resetUserPassword` |
| Admin · Users | `PATCH /api/v1/admin/users/{userId}/status` | `changeUserStatus` |
| Admin · Roles & permissions | `GET /api/v1/admin/applications/{appId}/permissions` | `listPermissions` |
| Admin · Roles & permissions | `POST /api/v1/admin/applications/{appId}/permissions` | `createPermission` |
| Admin · Roles & permissions | `GET /api/v1/admin/applications/{appId}/roles` | `listRoles` |
| Admin · Roles & permissions | `POST /api/v1/admin/applications/{appId}/roles` | `createRole` |
| Admin · Roles & permissions | `GET /api/v1/admin/applications/{appId}/roles/{roleId}` | `getRole` |
| Admin · Roles & permissions | `PUT /api/v1/admin/applications/{appId}/roles/{roleId}/permissions` | `replaceRolePermissions` |
| Admin · Access | `GET /api/v1/admin/applications/{appId}/access` | `listApplicationAccess` |
| Admin · Access | `DELETE /api/v1/admin/applications/{appId}/access/{userId}` | `revokeAccess` |
| Admin · Access | `GET /api/v1/admin/applications/{appId}/access/{userId}` | `getAccess` |
| Admin · Access | `PUT /api/v1/admin/applications/{appId}/access/{userId}` | `grantAccess` |
| Admin · Access | `GET /api/v1/admin/users/{userId}/access` | `listUserAccess` |
| Auth | `GET /.well-known/jwks.json` | `getJwks` |
| Auth | `POST /api/v1/auth/login` | `login` |
| Auth | `POST /api/v1/auth/logout` | `logout` |
| Auth | `POST /api/v1/auth/logout-all` | `logoutAll` |
| Auth | `POST /api/v1/auth/refresh` | `refreshTokens` |
| Admin · Applications | `GET /api/v1/admin/applications` | `listApplications` |
| Admin · Applications | `POST /api/v1/admin/applications` | `createApplication` |
| Admin · Applications | `GET /api/v1/admin/applications/{appId}` | `getApplication` |
| Admin · Applications | `PATCH /api/v1/admin/applications/{appId}` | `updateApplication` |
| Admin · Application clients | `GET /api/v1/admin/applications/{appId}/clients` | `listClients` |
| Admin · Application clients | `POST /api/v1/admin/applications/{appId}/clients` | `createClient` |
| Admin · Application clients | `PATCH /api/v1/admin/applications/{appId}/clients/{clientId}` | `updateClient` |
| Admin · Application clients | `POST /api/v1/admin/applications/{appId}/clients/{clientId}/secret` | `rotateClientSecret` |
| Admin · Audit | `GET /api/v1/admin/audit-events` | `searchAuditEvents` |
