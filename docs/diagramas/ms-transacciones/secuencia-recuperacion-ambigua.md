# ms-transacciones — Secuencia: recuperación de operaciones ambiguas y conciliación

Ver [ADR-0007](../../adr/0007-recuperacion-operaciones-ambiguas-conciliacion.md)
para el razonamiento completo. Cubre el caso en que una llamada a
`ms-cuentas` falla **sin respuesta HTTP** (timeout, conexión rechazada): no se
sabe si el movimiento se aplicó o no, así que no se asume ni éxito ni fallo.

## Verificación en línea durante la saga (`ejecutarPaso`)

```mermaid
sequenceDiagram
    participant TS as TransactionServiceImpl
    participant AC as AccountClient
    participant MSC as ms-cuentas
    participant TR as TransactionRepository

    TS->>AC: debit/credit(..., idempotencyKey)
    AC->>MSC: POST /internal/account/.../debit o /credit
    Note over AC,MSC: timeout / conexión rechazada (sin respuesta HTTP)
    MSC--xAC: (sin respuesta)
    AC-->>TS: RestClientException (sin status HTTP)
    TS->>TS: ejecutarPaso detecta error ambiguo (no RestClientResponseException)
    TS->>AC: verifyMovement(idempotencyKey, auth)
    AC->>MSC: GET /internal/account/movement/{idempotencyKey}
    alt movimiento sí existe (200 OK)
        MSC-->>AC: 200 OK
        AC-->>TS: MovementStatus.EXISTE
        Note over TS: se trata como ÉXITO, la saga continúa<br/>con el siguiente paso normalmente
    else movimiento no existe (404)
        MSC-->>AC: 404 Not Found
        AC-->>TS: MovementStatus.NO_EXISTE
        Note over TS: se trata como FALLO definitivo<br/>(sigue el flujo normal de fallo/compensación)
    else la verificación también falla (timeout/5xx)
        MSC--xAC: (sin respuesta) / 5xx
        AC-->>TS: MovementStatus.DESCONOCIDO
        TS->>TR: save(Transaction PENDIENTE_VERIFICACION,<br/>pasoPendiente = paso actual)
        Note over TS: no se lanza excepción:<br/>se devuelve la transacción al usuario<br/>tal cual, para resolver después
    end
```

## Conciliación asíncrona (`ReconciliationService`)

Disparada por el job programado (`@Scheduled`) o por
`POST /transactions/reconciliation/run`.

```mermaid
sequenceDiagram
    participant Trigger as Job programado /<br/>POST /reconciliation/run
    participant RS as ReconciliationService
    participant STP as SystemTokenProvider
    participant TR as TransactionRepository
    participant AC as AccountClient
    participant MSC as ms-cuentas

    Trigger->>RS: conciliar()
    RS->>STP: generarTokenSistema()
    STP-->>RS: JWT de sistema (subject=system:ms-transacciones)
    RS->>TR: findByEstadoIn([PENDIENTE_VERIFICACION, FALLO_CRITICO_SIN_COMPENSAR])
    TR-->>RS: lista de transacciones pendientes

    loop por cada transacción pendiente
        alt intentosConciliacion >= MAX_INTENTOS (5)
            RS->>RS: se omite (requiere revisión manual)
        else dentro del límite
            RS->>RS: intentosConciliacion++
            RS->>AC: verifyMovement(idempotencyKey:<paso>, authSistema)
            AC->>MSC: GET /internal/account/movement/{idempotencyKey}
            MSC-->>AC: 200 (EXISTE) / 404 (NO_EXISTE) / error (DESCONOCIDO)
            AC-->>RS: MovementStatus

            alt paso = DEBITO_ORIGEN
                Note over RS: EXISTE -> intenta el crédito a destino<br/>NO_EXISTE -> FALLIDA<br/>DESCONOCIDO -> se reintentará en el próximo ciclo
            else paso = CREDITO_DESTINO
                Note over RS: EXISTE -> COMPLETADA<br/>NO_EXISTE -> intenta compensar (crédito a origen)<br/>DESCONOCIDO -> se reintentará
            else paso = COMPENSACION_ORIGEN
                Note over RS: EXISTE -> REVERTIDA<br/>NO_EXISTE -> reintenta la compensación<br/>DESCONOCIDO -> se reintentará
            end

            RS->>TR: save(Transaction con el nuevo estado)
        end
    end
```

## Notas

- Una excepción en una transacción individual **no interrumpe** la
  conciliación del resto del lote (`try/catch` por transacción dentro del
  bucle).
- `paso = null` (estado crítico heredado sin paso explícito) se trata como
  `COMPENSACION_ORIGEN` por seguridad (se prioriza intentar devolver el
  dinero a origen).
- El endpoint manual (`POST /transactions/reconciliation/run`) comparte
  exactamente la misma lógica (`conciliar()`) que el job programado; la única
  diferencia es quién lo dispara.
