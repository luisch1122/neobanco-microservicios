# ms-cuentas — Diagramas de secuencia

## Débito/crédito internos (invocados por ms-transacciones)

```mermaid
sequenceDiagram
    participant T as ms-transacciones<br/>(AccountClient)
    participant KF as InternalApiKeyFilter
    participant JF as JwtValidationFilter (common-security)
    participant C as InternalAccountController
    participant S as AccountServiceImpl
    participant AR as AccountRepository
    participant MR as AccountMovementRepository
    participant DB as Postgres

    T->>KF: POST /internal/account/{numeroCuenta}/debit<br/>(Authorization: Bearer <jwt>,<br/>X-Internal-Api-Key, Idempotency-Key)
    KF->>KF: esApiKeyValida(header)<br/>(acepta clave actual o anterior)
    alt API key ausente o inválida
        KF-->>T: 401 Unauthorized
    else API key válida
        KF->>JF: forward
        JF->>JF: valida firma/expiración del JWT
        alt JWT inválido
            JF-->>T: 401 Unauthorized
        else JWT válido
            JF->>C: forward (Authentication con userId)
            C->>S: debit(numeroCuenta, monto, userId, idempotencyKey)
            S->>AR: findByNumeroCuentaForUpdate(numeroCuenta)<br/>(bloqueo pesimista de fila)
            AR->>DB: SELECT ... FOR UPDATE
            DB-->>AR: Account
            S->>MR: findByIdempotencyKey(idempotencyKey)
            alt clave ya usada
                MR-->>S: AccountMovement existente
                S-->>C: Account (sin repetir el movimiento)
            else clave nueva
                S->>S: valida ownership, estado de cuenta y saldo suficiente
                alt validación falla
                    S-->>C: 403/404/409 (ResponseStatusException)
                else OK
                    S->>MR: save(nuevo AccountMovement)
                    MR->>DB: INSERT cuentas_movientos
                    S->>AR: save(Account con saldo actualizado)
                    AR->>DB: UPDATE cuentas
                    S-->>C: Account actualizado
                end
            end
            C-->>T: 200 OK (Account actualizado) / error correspondiente
        end
    end
```

## Verificación de movimiento (recuperación de operaciones ambiguas)

Usado por `ms-transacciones` cuando una llamada de débito/crédito falla sin
respuesta HTTP explícita (timeout, conexión rechazada) — ver
[ADR-0007](../../adr/0007-recuperacion-operaciones-ambiguas-conciliacion.md).

```mermaid
sequenceDiagram
    participant T as ms-transacciones
    participant C as InternalAccountController
    participant S as AccountServiceImpl
    participant MR as AccountMovementRepository

    T->>C: GET /internal/account/movement/{idempotencyKey}
    C->>S: findMovement(idempotencyKey)
    S->>MR: findByIdempotencyKey(idempotencyKey)
    alt movimiento encontrado
        MR-->>S: AccountMovement
        S-->>C: Optional presente
        C-->>T: 200 OK (el movimiento sí se aplicó, interpretado como EXISTE)
    else no encontrado
        MR-->>S: Optional vacío
        S-->>C: Optional vacío
        C-->>T: 404 Not Found (el movimiento no se aplicó, interpretado como NO_EXISTE)
    end
```

> Nota: si esta llamada de verificación también falla (timeout, 5xx), el
> cliente (`AccountClient.verifyMovement`) lo clasifica como `DESCONOCIDO`, y
> la transacción en `ms-transacciones` queda en `PENDIENTE_VERIFICACION` para
> que la conciliación programada lo reintente más tarde.
