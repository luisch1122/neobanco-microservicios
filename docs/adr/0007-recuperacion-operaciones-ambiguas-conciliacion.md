# 7. Recuperación de operaciones ambiguas y conciliación distribuida

## Estado
Aceptada

## Contexto
El saga de transferencia (`ms-transacciones`) ejecuta sus pasos (débito en origen, crédito en destino, compensación) mediante llamadas HTTP síncronas a `ms-cuentas`. Antes de esta decisión, cualquier `RestClientException` en un paso se trataba como un fallo definitivo: se marcaba la transacción como `FALLIDA` (o se intentaba compensar), sin distinguir **por qué** falló la llamada.

Esto es incorrecto para los errores de **red** (timeout, conexión rechazada, `ResourceAccessException`): en ese caso no se sabe si `ms-cuentas` llegó a aplicar el movimiento antes de que la respuesta se perdiera. Tratarlo como fallo seguro puede producir dos problemas graves:

- Si en realidad el débito **sí** se aplicó pero se interpretó como fallido, la transacción queda marcada `FALLIDA` sin que el dinero haya salido realmente de ningún lado reportado — inconsistencia de estado, no de dinero.
- Si el crédito **sí** se aplicó pero se interpretó como fallido, se dispara una compensación que devuelve fondos a origen que nunca salieron de ahí por esta llamada — riesgo de duplicar saldo.

Un `RestClientResponseException` (4xx/5xx con respuesta real del servidor) sí es un fallo **definitivo**: el servidor procesó la petición y la rechazó explícitamente. El problema es específico de la ausencia de respuesta.

## Decisión
Se introduce una clasificación de resultado de cada paso del saga (`ResultadoPaso`: `EXITO` / `FALLO` / `AMBIGUA`) y un flujo de dos niveles para resolver la ambigüedad:

1. **Recuperación en línea (inmediata):** si la excepción no es ambigua (`RestClientErrorUtils.esAmbigua`, es decir, es un `RestClientResponseException`), se trata como `FALLO` definitivo igual que antes. Si es ambigua (sin respuesta HTTP), se llama de inmediato a `GET /internal/account/movement/{idempotencyKey}` en `ms-cuentas` para verificar si el movimiento (identificado por la Idempotency-Key del paso) realmente se aplicó (`AccountClient.verifyMovement`, `MovementStatus`: `EXISTE` / `NO_EXISTE` / `DESCONOCIDO`).
2. **Conciliación distribuida (asíncrona):** si incluso la verificación en línea es inconclusa (`DESCONOCIDO`, p. ej. porque `ms-cuentas` también está inalcanzable en ese momento), la transacción se marca `PENDIENTE_VERIFICACION` con un `pasoPendiente` (`DEBITO_ORIGEN` / `CREDITO_DESTINO` / `COMPENSACION_ORIGEN`) y se devuelve normalmente (sin lanzar excepción) — el llamador original no queda bloqueado esperando una resolución que puede tardar. Un `ReconciliationService` resuelve estos casos más tarde:
   - Job programado (`@Scheduled`, cada 120 minutos, configurable vía `reconciliacion.intervalo-ms`) y un endpoint manual (`POST /transactions/reconciliation/run`) para forzar una corrida.
   - Reintentos acotados: cada transacción lleva un contador `intentosConciliacion` con un máximo de 5 intentos automáticos; superado ese límite, queda a la espera de revisión manual.
   - El paso de **débito nunca se reintenta**, solo se verifica: `debit()` en `ms-cuentas` valida ownership con el `userId` real del usuario, dato que el job de conciliación no tiene (corre fuera de cualquier request de usuario). Si se confirma que no se aplicó, se marca `FALLIDA`; si se confirma que sí, se continúa con el crédito.
   - Ante un crédito no confirmado, se prefiere **compensar** (devolver fondos a origen) en vez de reintentar el crédito original, por ser la opción más segura independientemente del estado actual de la cuenta destino.
   - Las llamadas del job usan un JWT de sistema (`SystemTokenProvider`, claim `userId=0` sentinel, subject `system:ms-transacciones`) ya que no hay un usuario real detrás de la ejecución programada.

## Consecuencias

**Positivas:**
- Se elimina el riesgo de marcar como fallida una operación que sí tuvo éxito (o viceversa) ante errores de red, que es el escenario más común en producción (timeouts, reinicios de instancia, partición de red breve).
- La resolución asíncrona evita que un fallo de red bloquee indefinidamente la respuesta al usuario: se devuelve un estado `PENDIENTE_VERIFICACION` y se resuelve en segundo plano.
- El tope de reintentos (`intentosConciliacion`) evita bucles infinitos sobre transacciones irrecuperables.

**Negativas / costos aceptados:**
- Aumenta la complejidad del modelo de estados de `Transaction` (`pasoPendiente`, `intentosConciliacion`, estado `PENDIENTE_VERIFICACION`).
- El endpoint manual de conciliación (`POST /transactions/reconciliation/run`) no tiene restricción de identidad — cualquier JWT válido puede dispararlo. **Nota de diseño**: la restricción correcta no es un rol admin dentro del mismo sistema de banca (en un banco real no hay una cuenta "cliente" y otra "admin" compartiendo el mismo servicio de cara al usuario); debe ser una identidad de sistema separada (análoga a la API key interna de ADR-0008), invocada por infraestructura de conciliación/back-office, no por ningún usuario humano. Pendiente de implementar.
- El flujo de verificación en línea (`ejecutarPaso`) ya cuenta con tests en `TransactionServiceImplTest`: operación ambigua resuelta como `EXISTE` (la saga continúa con normalidad) y como `DESCONOCIDO` (queda en `PENDIENTE_VERIFICACION`), además de los casos de ambigüedad resuelta como `NO_EXISTE`. `ReconciliationService` también cuenta ahora con tests (`ReconciliationServiceTest`) que cubren los tres pasos pendientes (`DEBITO_ORIGEN`, `CREDITO_DESTINO`, `COMPENSACION_ORIGEN`), el tope de reintentos y que un error en una transacción no interrumpe la conciliación del resto del lote.
- El `JwtValidationFilter` exige un claim `userId` en todo JWT, incluso el de sistema — se usa un valor sentinel (`0`) que no corresponde a ningún usuario real; cualquier intento de usarlo en una operación con ownership check (como `debit()`) fallaría, lo cual es intencional pero depende de que nadie reutilice ese token fuera del contexto de conciliación.
