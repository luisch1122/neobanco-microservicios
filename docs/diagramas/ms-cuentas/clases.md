# ms-cuentas — Diagrama de clases

Entidades y componentes principales del microservicio de cuentas.

```mermaid
classDiagram
    class Account {
        -Long id
        -String numeroCuenta
        -Long userId
        -TipoCuenta tipoCuenta
        -String moneda
        -BigDecimal saldo
        -EstadoCuenta estadoCuenta
        -LocalDateTime creadoEn
        -LocalDateTime actualizadoEn
    }

    class TipoCuenta {
        <<enumeration>>
        AHORRO
        CORRIENTE
    }

    class EstadoCuenta {
        <<enumeration>>
        ACTIVA
        INACTIVA
        BLOQUEADA
    }

    class AccountMovement {
        -Long id
        -String idempotencyKey
        -String cuenta
        -Tipo tipo
        -BigDecimal monto
        -LocalDateTime creadoEn
    }

    class Tipo {
        <<enumeration>>
        DEBITO
        CREDITO
        COMPENSACION
    }

    class AccountService {
        <<interface>>
        +create(AccountRequest, Long) Account
        +list(Long) List~Account~
        +detail(String, Long) Account
        +status(String, StatusRequest, Long) Account
        +debit(String, AmountRequest, Long, String) Account
        +credit(String, AmountRequest, String) Account
        +findMovement(String) Optional~AccountMovement~
    }

    class AccountController {
        <<público, protegido por JWT>>
        +create(...)
        +list(...)
        +detail(...)
        +status(...)
    }

    class InternalAccountController {
        <<interno, protegido por JWT + X-Internal-Api-Key>>
        +debit(...)
        +credit(...)
        +movement(...)
    }

    class InternalApiKeyFilter {
        <<Spring Security Filter>>
        +esApiKeyValida(String) boolean
    }

    Account "1" --> "many" AccountMovement : genera (por numeroCuenta)
    Account --> TipoCuenta
    Account --> EstadoCuenta
    AccountMovement --> Tipo
    AccountController --> AccountService : usa (create/list/detail/status)
    InternalAccountController --> AccountService : usa (debit/credit/movement)
    InternalApiKeyFilter --> InternalAccountController : protege sus rutas
```

## Notas

- `Account.estadoCuenta = BLOQUEADA` es un estado terminal que **no puede
  cambiarse en ninguna dirección** sin intervención administrativa (ver
  [ADR-0006](../../adr/0006-area-administrativa-pendiente.md), todavía
  pendiente de implementar).
- `AccountMovement` es el registro de idempotencia: una clave
  (`idempotencyKey`, de la forma `<idempotencyKey transacción>:<TIPO>`) solo
  puede aplicarse una vez; reintentos con la misma clave devuelven el estado
  actual sin repetir el movimiento.
- `AccountController` expone las rutas públicas (`/account/**`), con
  validación de propiedad (403 si la cuenta no es del usuario autenticado, 404
  si no existe). `InternalAccountController` expone `/internal/account/**`,
  bloqueado a nivel de Nginx para el exterior y protegido además por
  `InternalApiKeyFilter` (ver [ADR-0008](../../adr/0008-api-key-comunicacion-interna.md)).
