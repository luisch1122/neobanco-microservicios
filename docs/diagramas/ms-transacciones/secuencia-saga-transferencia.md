# ms-transacciones — Secuencia: saga de transferencia

Caso feliz completo (débito → crédito) y la rama de compensación cuando el
crédito falla de forma **definitiva** (con respuesta HTTP explícita de
`ms-cuentas`, no ambigua). La rama de operaciones ambiguas se documenta por
separado en `secuencia-recuperacion-ambigua.md`.

## Caso feliz: débito + crédito exitosos

```mermaid
sequenceDiagram
    actor U as Usuario
    participant TC as TransactionController
    participant TS as TransactionServiceImpl
    participant TR as TransactionRepository
    participant AC as AccountClient
    participant MSC as ms-cuentas

    U->>TC: POST /transactions/transfer<br/>(cuentaOrigen, cuentaDestino, monto, idempotencyKey)
    TC->>TS: transfer(request, auth)
    TS->>TR: findByIdempotencyKey(idempotencyKey)
    alt clave ya usada
        TR-->>TS: Transaction existente
        TS-->>TC: Transaction previa (sin repetir la saga)
    else clave nueva
        TS->>TR: save(Transaction PENDIENTE)
        TS->>AC: debit(cuentaOrigen, monto, auth, key:DEBITO)
        AC->>MSC: POST /internal/account/{cuentaOrigen}/debit
        MSC-->>AC: 200 OK
        AC-->>TS: éxito
        TS->>AC: credit(cuentaDestino, monto, auth, key:CREDITO)
        AC->>MSC: POST /internal/account/{cuentaDestino}/credit
        MSC-->>AC: 200 OK
        AC-->>TS: éxito
        TS->>TR: save(Transaction COMPLETADA)
        TS-->>TC: Transaction COMPLETADA
    end
    TC-->>U: 201 Created (Transaction)
```

## Crédito falla de forma definitiva -> compensación

```mermaid
sequenceDiagram
    participant TS as TransactionServiceImpl
    participant AC as AccountClient
    participant MSC as ms-cuentas
    participant TR as TransactionRepository

    Note over TS: Débito a origen ya se aplicó con éxito
    TS->>AC: credit(cuentaDestino, monto, auth, key:CREDITO)
    AC->>MSC: POST /internal/account/{cuentaDestino}/credit
    MSC-->>AC: 403/404/409 (fallo explícito, p. ej. cuenta bloqueada)
    AC-->>TS: RestClientResponseException
    TS->>TS: ejecutarPaso detecta fallo NO ambiguo
    Note over TS: Se intenta revertir el débito original
    TS->>AC: credit(cuentaOrigen, monto, auth, key:COMPENSACION)
    AC->>MSC: POST /internal/account/{cuentaOrigen}/credit
    MSC-->>AC: 200 OK
    AC-->>TS: éxito
    TS->>TR: save(Transaction REVERTIDA, motivoFallo = error del crédito)
    TS-->>TS: throw ResponseStatusException(status del crédito original)
```

> Si la propia compensación también falla de forma definitiva, la
> transacción pasa a `FALLO_CRITICO_SIN_COMPENSAR` (requiere intervención
> manual / conciliación). Si cualquiera de los pasos anteriores falla de
> forma **ambigua** (sin respuesta HTTP), el flujo es distinto — ver
> `secuencia-recuperacion-ambigua.md`.
