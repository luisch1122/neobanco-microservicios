# ms-transacciones — Diagrama de clases

Entidad principal y componentes del patrón Saga con recuperación de
operaciones ambiguas y conciliación.

```mermaid
classDiagram
    class Transaction {
        -Long id
        -String idempotencyKey
        -String cuentaOrigen
        -String cuentaDestino
        -BigDecimal monto
        -EstadoTransaccion estado
        -TipoTransaccion tipo
        -String motivoFallo
        -PasoSaga pasoPendiente
        -Integer intentosConciliacion
        -LocalDateTime creadoEn
        -LocalDateTime actualizadoEn
    }

    class EstadoTransaccion {
        <<enumeration>>
        PENDIENTE
        COMPLETADA
        FALLIDA
        REVERTIDA
        FALLO_CRITICO_SIN_COMPENSAR
        PENDIENTE_VERIFICACION
    }

    class PasoSaga {
        <<enumeration>>
        DEBITO_ORIGEN
        CREDITO_DESTINO
        COMPENSACION_ORIGEN
    }

    class MovementStatus {
        <<enumeration>>
        EXISTE
        NO_EXISTE
        DESCONOCIDO
    }

    class ResultadoPaso {
        <<record>>
        -Resultado resultado
        -HttpStatusCode status
        -String mensaje
        +exito() ResultadoPaso
        +fallo(status, mensaje) ResultadoPaso
        +ambigua(mensaje) ResultadoPaso
    }

    class TransactionService {
        <<interface>>
        +transfer(TransactionRequest, String) Transaction
        +list(String, String) List~Transaction~
        +detail(Long, String) Transaction
    }

    class TransactionServiceImpl {
        -ejecutarPaso(Runnable, String, String) ResultadoPaso
    }

    class ReconciliationService {
        -MAX_INTENTOS int = 5
        +conciliar()
        +conciliarProgramado() «@Scheduled»
        -conciliarTransaccion(Transaction, String)
    }

    class AccountClient {
        +debit(cuenta, monto, auth, idempotencyKey)
        +credit(cuenta, monto, auth, idempotencyKey)
        +verify(cuenta, auth)
        +verifyMovement(idempotencyKey, auth) MovementStatus
    }

    class SystemTokenProvider {
        +generarTokenSistema() String
    }

    class TransactionController {
        <<público, protegido por JWT>>
        +transfer(...)
        +list(...)
        +detail(...)
    }

    class ReconciliationController {
        <<protegido por JWT; falta identidad de sistema dedicada>>
        +run()
    }

    Transaction --> EstadoTransaccion
    Transaction --> PasoSaga
    TransactionController --> TransactionServiceImpl : usa
    TransactionServiceImpl ..|> TransactionService
    TransactionServiceImpl --> AccountClient : débito/crédito/verify/verifyMovement
    TransactionServiceImpl --> ResultadoPaso : clasifica cada paso
    AccountClient --> MovementStatus : devuelve en verifyMovement
    ReconciliationController --> ReconciliationService : usa
    ReconciliationService --> AccountClient : reintenta/verifica pasos pendientes
    ReconciliationService --> SystemTokenProvider : genera JWT de sistema para llamar a ms-cuentas
```

## Notas

- `PasoSaga` indica en qué paso de la saga quedó una transacción
  `PENDIENTE_VERIFICACION` o `FALLO_CRITICO_SIN_COMPENSAR`, para que
  `ReconciliationService` sepa qué verificar/reintentar sin tener que
  re-derivarlo.
- `intentosConciliacion` limita a `MAX_INTENTOS = 5` los reintentos
  automáticos; superado ese límite, la transacción queda a la espera de
  revisión manual.
- `SystemTokenProvider` existe porque la conciliación puede ejecutarse mucho
  después de que el JWT original del usuario haya expirado: genera un JWT de
  corta duración (`subject = system:ms-transacciones`, `userId = 0`) para que
  `ReconciliationService` pueda seguir llamando a `ms-cuentas`.
- `ReconciliationController` (`POST /transactions/reconciliation/run`) hoy
  acepta cualquier JWT válido como disparador manual; el diseño objetivo es
  que solo una identidad de sistema separada (no un usuario con rol admin)
  pueda invocarlo — ver
  [ADR-0007](../../adr/0007-recuperacion-operaciones-ambiguas-conciliacion.md).
  Pendiente de implementar.
