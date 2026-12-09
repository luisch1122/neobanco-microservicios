# 8. API key compartida para comunicación interna entre servicios

## Estado
Aceptada

## Contexto
Las rutas `/internal/**` de `ms-cuentas` (débito, crédito y verificación de movimientos, usadas exclusivamente por `ms-transacciones` durante el saga de transferencia y la conciliación distribuida, ver ADR-0007) solo estaban protegidas por dos capas:

1. El bloqueo de red en el API Gateway (Nginx devuelve 403 ante cualquier intento externo de alcanzar `/api/cuentas/internal/`).
2. La validación genérica de JWT (`anyRequest().authenticated()`), que no distingue *quién* llama — cualquier JWT válido (de un usuario real o del `SystemTokenProvider`) alcanza estas rutas si logra llegar a la red interna de `vm-backend`.

Si alguien obtiene acceso directo a la red interna (por ejemplo, otra VM comprometida, un contenedor mal aislado, o un error futuro de configuración de red), la única barrera restante sería un JWT válido — que no certifica que el llamador sea realmente `ms-transacciones`.

## Decisión
Se añade una segunda capa de defensa específica para `/internal/**`, independiente del JWT: una **API key compartida** enviada en la cabecera `X-Internal-Api-Key`.

- `ms-cuentas` (receptor) valida la cabecera en `InternalApiKeyFilter` (un `OncePerRequestFilter`), registrado con `addFilterBefore(..., JwtValidationFilter.class)` en `SecurityConfig`, de forma que se ejecuta **antes** que la validación JWT y solo actúa sobre rutas que empiezan con `/internal/`. La comparación usa `MessageDigest.isEqual` (tiempo constante) para evitar timing attacks.
- `ms-transacciones` (emisor) agrega la cabecera automáticamente a **todas** sus llamadas mediante `defaultHeader(...)` en el `RestClient.Builder` de `AccountClient`, construido con el valor de `internal.api-key`.
- La clave se gestiona igual que `jwt.secret`: una propiedad con valor por defecto solo para desarrollo local (`application.properties`), sobreescrita en producción por la variable de entorno `INTERNAL_API_KEY_MS_TRANSACCIONES` inyectada como secreto de GitHub Actions en los workflows de despliegue de ambos servicios.
- Es una key por **servicio emisor** (`internal.api-keys.ms-transacciones` en el receptor), no una global compartida por todos los servicios, para poder revocar/rotar la de un emisor sin afectar a otros cuando se agreguen más microservicios internos (`ms-notificaciones`, `ms-auditoria`).
- `ms-cuentas` admite una **rotación dual-key**: `InternalApiKeyFilter` acepta la clave actual (`internal.api-keys.ms-transacciones`) o, durante la ventana de rotación, la anterior (`internal.api-keys.ms-transacciones.previous`, vacía por defecto). Esto permite desplegar primero `ms-cuentas` con ambas claves vigentes y luego `ms-transacciones` con la nueva, sin ventana de 401. La clave previa se inyecta solo temporalmente mediante `INTERNAL_API_KEY_MS_TRANSACCIONES_PREVIOUS` y se retira del despliegue una vez terminada la rotación.

El resultado es un esquema de tres capas independientes para `/internal/**`: Nginx (red) → API key (identidad de servicio) → JWT (identidad/autorización de la operación).

## Consecuencias

**Positivas:**
- Defensa en profundidad real: si el bloqueo de Nginx fallara o se bypasseara, la API key sigue exigiendo que el llamador conozca un secreto que no es el JWT (que podría filtrarse por otras vías, p. ej. logs).
- No se mezcla la identidad del servicio con la identidad/autorización del usuario: el JWT sigue decidiendo *qué* puede hacerse (ownership checks, etc.), la API key solo decide *qué servicio* puede llamar.
- Es incremental: no modifica el comportamiento de `JwtValidationFilter` ni de `SystemTokenProvider`, que siguen funcionando igual.
- La rotación dual-key permite cambiar el secreto sin downtime (no hay que coordinar el despliegue exacto de `ms-cuentas` y `ms-transacciones` en el mismo instante).

**Negativas / costos aceptados:**
- Un secreto adicional que gestionar y rotar (junto a `JWT_SECRET`); la rotación dual-key requiere un paso manual extra para retirar `...previous` al finalizar la ventana, o la clave vieja queda aceptada indefinidamente.
- `InternalApiKeyFilter` ya cuenta con tests de integración en `AccountIntegrationTest` (`ms-cuentas`): rechazo con 401 sin cabecera, rechazo con 401 con clave incorrecta, aceptación de la clave anterior durante la rotación, y confirmación de que las rutas públicas (fuera de `/internal/**`) no exigen la cabecera. `AccountClient` (`ms-transacciones`) también cuenta con tests dedicados (`AccountClientTest`, contra un servidor HTTP real embebido) que confirman que la cabecera `X-Internal-Api-Key` se envía en cada llamada saliente (débito, crédito, verificación y verificación de movimiento).
- La cabecera `X-Internal-Api-Key` aún no está protegida ante fuga por logs de acceso u otras herramientas de observabilidad — no se ha auditado explícitamente que ningún log imprima cabeceras completas de request.
