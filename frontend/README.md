# Frontend — NeoBanco (Angular)

SPA de NeoBanco construida con **Angular 22** (standalone components, signals,
control flow `@if`/`@for`) y **Angular Material**. Consume directamente los
tres microservicios backend (`ms-auth-users`, `ms-cuentas`, `ms-transacciones`)
y cubre el flujo completo de un usuario: registro, login, gestión de perfil,
cuentas y transferencias con historial de movimientos.

Es una reconstrucción completa de una primera iteración rápida (ver la "Hoja
de ruta" del [README raíz](../README.md)): ahora integra los tres
microservicios por completo en vez de solo autenticación.

## Stack técnico

- **Angular 22** con componentes *standalone* (sin `NgModule`) y
  `ChangeDetectionStrategy` basado en signals.
- **Angular Material** para los componentes de UI (`mat-card`, `mat-table`,
  `mat-form-field`, etc.).
- **RxJS** para las llamadas HTTP (`HttpClient`), combinado con signals para
  el estado de sesión.
- **Vitest** como test runner (en vez del Karma/Jasmine por defecto de
  Angular CLI).
- **Bun** como gestor de paquetes (`bun.lock`), aunque los scripts se invocan
  igual con `ng`/`npm` si se prefiere.

## Estructura de carpetas

```text
frontend/src/app/
├── core/
│   ├── auth/
│   │   ├── auth.service.ts       # Estado de sesión (signals) + llamadas a ms-auth-users
│   │   ├── auth.guard.ts         # canActivate: exige sesión iniciada
│   │   └── auth.service.spec.ts
│   └── interceptors/
│       ├── auth.interceptor.ts   # Adjunta "Authorization: Bearer <token>"
│       └── error.interceptor.ts  # 401 global -> logout + redirección a /login
├── features/
│   ├── auth/
│   │   ├── login/                # Formulario de login
│   │   └── register/             # Formulario de registro
│   ├── home/
│   │   └── dashboard/             # Pantalla de bienvenida tras iniciar sesión
│   ├── profile/                   # Ver/editar perfil y cambiar contraseña
│   ├── accounts/
│   │   ├── account.service.ts     # Llamadas a ms-cuentas
│   │   ├── list/                  # Listado de cuentas propias
│   │   ├── create/                # Alta de cuenta (tipo + moneda)
│   │   └── detail/                # Detalle de una cuenta (saldo, estado)
│   └── transactions/
│       ├── transaction.service.ts # Llamadas a ms-transacciones
│       ├── transfer/               # Formulario de transferencia + resultado
│       ├── list/                   # Historial de movimientos por cuenta
│       └── detail/                 # Detalle de una transacción
├── shared/
│   ├── models/                    # Interfaces TS alineadas con cada openapi.yaml
│   │   ├── user.model.ts
│   │   ├── account.model.ts
│   │   └── transaction.model.ts
│   └── utils/
│       └── api-error.util.ts      # Normaliza los distintos formatos de error de cada MS
├── app.routes.ts                  # Rutas lazy-loaded, protegidas con authGuard
├── app.config.ts                  # providers raíz (HttpClient + interceptores, Router)
├── app.html / app.ts / app.css    # Shell: navbar + <router-outlet>
└── ...
```

## Arquitectura de la SPA

### Sesión y autenticación

- `AuthService` guarda `token`, `email` y `nombre` en `localStorage` y expone
  signals de solo lectura (`email`, `nombre`, `displayName`, `isAuthenticated`).
  `displayName` usa el nombre si ya se cargó y cae de vuelta al email mientras
  tanto (el login de `ms-auth-users` no devuelve el nombre, así que tras
  autenticar se hace una llamada adicional a `GET /auth/me`).
- `authInterceptor` añade el header `Authorization: Bearer <token>` a toda
  petición saliente, excepto a `/auth/register` y `/auth/login` (donde aún no
  hay sesión).
- `errorInterceptor` intercepta cualquier `401` (salvo en login/register) y
  fuerza `logout()` + redirección a `/login`: evita manejar la expiración del
  JWT en cada componente por separado.
- `authGuard` protege todas las rutas salvo `/login` y `/register`.

### Rutas (`app.routes.ts`)

Todas las rutas usan `loadComponent` (lazy loading por componente). Rutas
públicas: `/login`, `/register`. Resto protegidas por `authGuard`:
`/home`, `/profile`, `/accounts`, `/accounts/create`, `/accounts/:numeroCuenta`,
`/transactions`, `/transactions/transfer`, `/transactions/:id`.

### Entornos y URLs del backend

Cada microservicio se llama por su propia base URL, definida en
`src/environments/`:

| | `authApiUrl` | `cuentasApiUrl` | `transaccionesApiUrl` |
| --- | --- | --- | --- |
| `environment.ts` (dev) | `http://localhost:8081` | `http://localhost:8082` | `http://localhost:8083` |
| `environment.production.ts` | `/api` | `/api/cuentas` | `/api/transacciones` |

En desarrollo se habla directo con cada microservicio en su puerto (todos
tienen CORS habilitado para `http://localhost:4200`). En producción las
peticiones son relativas y es Nginx (`vm-gateway`, ver
`gateway/nginx/neobanco.conf`) quien enruta cada prefijo al backend correcto.

### Manejo de errores

`shared/utils/api-error.util.ts` normaliza los distintos formatos de error que
devuelve cada microservicio (mensajes de validación de Bean Validation,
`{error, message}` de JWT inválido, `{error}` de reglas de negocio, etc.) en un
único mensaje de texto listo para mostrar en el formulario correspondiente.

## Funcionalidades implementadas

- **Registro** (`/register`) y **login** (`/login`), con validación de
  formulario, mensajes de error del backend y mostrar/ocultar contraseña.
- **Perfil** (`/profile`): ver datos del usuario autenticado, actualizar
  nombre/email y cambiar contraseña (verifica la actual).
- **Cuentas**:
  - Listado de cuentas propias (`/accounts`).
  - Alta de cuenta nueva, tipo `AHORRO`/`CORRIENTE` (`/accounts/create`).
  - Detalle de una cuenta: saldo, estado, moneda (`/accounts/:numeroCuenta`).
- **Transferencias**:
  - Formulario de transferencia entre cuenta propia (origen) y cualquier
    cuenta destino (`/transactions/transfer`), con clave de idempotencia
    generada en el cliente (`crypto.randomUUID()`). Al completarse con éxito
    se reemplaza el formulario por un panel de confirmación con opciones para
    volver al inicio o iniciar otra transferencia; si falla, muestra el motivo
    con opción de reintentar.
  - Historial de movimientos por cuenta (`/transactions`), con el monto en
    **negativo/rojo** cuando la cuenta seleccionada es el origen (dinero que
    sale) y en **positivo/verde** cuando es el destino (dinero que entra).
  - Detalle de una transacción puntual, incluyendo motivo de fallo o paso
    pendiente de conciliación si aplica (`/transactions/:id`).
- **Navbar** (`app.html`): icono + nombre de marca, y para usuarios
  autenticados, el nombre a mostrar (`displayName`) y logout.

## Puesta en marcha local

Requiere Bun (o Node + npm) y los tres microservicios backend corriendo
(ver la sección "Puesta en marcha" del README raíz para levantarlos con el
perfil `test`/H2).

```bash
cd frontend
bun install      # o: npm install

bun run start    # o: bunx ng serve  ->  http://localhost:4200
```

Por defecto apunta a `localhost:8081/8082/8083`
(`src/environments/environment.ts`); ajusta esas URLs si tus microservicios
corren en otros puertos/host.

## Scripts disponibles

| Script | Descripción |
| --- | --- |
| `bun run start` | `ng serve`, levanta el servidor de desarrollo en `:4200`. |
| `bun run build` | `ng build`, compila a `dist/frontend` (modo producción por defecto). |
| `bun run watch` | `ng build --watch --configuration development`. |
| `bun run test` | `ng test`, ejecuta la suite con Vitest (`--watch=false` para una sola pasada). |

## Pruebas

La suite actual cubre creación de componentes y el estado de `AuthService`
(login, logout, persistencia en `localStorage`). Se ejecuta con:

```bash
bunx ng test --watch=false
```

## CI/CD

El pipeline (`.github/workflows/deploy-frontend.yml`) valida build y pruebas
en cada Pull Request (`ubuntu-latest`) y, al hacer merge a `main`, construye
el bundle de producción y lo despliega vía SSH/SCP a `vm-gateway`, donde
Nginx lo sirve como archivos estáticos.
