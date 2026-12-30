# Arquitectura general

Vista de alto nivel de la infraestructura y la comunicación entre componentes.
Para el detalle interno de cada microservicio, ver las carpetas
`ms-auth-users/`, `ms-cuentas/` y `ms-transacciones/` dentro de este mismo
directorio (`docs/diagramas/`).

## Componentes e infraestructura

```mermaid
flowchart TB
    subgraph Cliente
        FE["Frontend Angular (SPA)"]
    end

    subgraph vm-gateway ["VM: vm-gateway"]
        NGINX["Nginx<br/>reverse proxy + estáticos"]
    end

    subgraph vm-backend ["VM: vm-backend"]
        AUTH["ms-auth-users<br/>:8081"]
        CUENTAS["ms-cuentas<br/>:8082"]
        TRANSAC["ms-transacciones<br/>:8083"]
    end

    subgraph vm-db ["VM: vm-db"]
        PG_AUTH[("Postgres<br/>usuarios")]
        PG_CUENTAS[("Postgres<br/>cuentas")]
        PG_TRANSAC[("Postgres<br/>transacciones")]
    end

    FE -->|HTTPS| NGINX
    NGINX -->|"/api/auth/**"| AUTH
    NGINX -->|"/api/cuentas/**"| CUENTAS
    NGINX -->|"/api/transacciones/**"| TRANSAC

    AUTH --> PG_AUTH
    CUENTAS --> PG_CUENTAS
    TRANSAC --> PG_TRANSAC

    TRANSAC -->|"JWT reenviado +<br/>X-Internal-Api-Key<br/>(/internal/account/**)"| CUENTAS

    NGINX -.->|"bloqueado:<br/>/internal/** no expuesto<br/>al exterior"| CUENTAS
```

## Puntos clave

- **`common-security`**: librería compartida (publicada en GitHub Packages) con
  el filtro de validación de JWT (`JwtValidationFilter`) y la configuración del
  secreto (`TokenJwtConfig`). La usan `ms-cuentas` y `ms-transacciones`; permite
  que cualquiera de los tres servicios valide un JWT emitido por
  `ms-auth-users` sin duplicar lógica.
- **Doble capa de seguridad para `ms-transacciones` → `ms-cuentas`**: el JWT
  del usuario se reenvía tal cual (para que `ms-cuentas` resuelva el
  *ownership* de la cuenta), y además se exige una API key interna
  (`X-Internal-Api-Key`) exclusiva de las rutas `/internal/account/**`, con
  soporte de rotación sin downtime (clave actual + anterior). Ver
  [ADR-0008](../adr/0008-api-key-comunicacion-interna.md).
- **Aislamiento de red**: las rutas `/internal/**` de `ms-cuentas` están
  bloqueadas en la configuración de Nginx (`gateway/nginx/neobanco.conf`), por
  lo que solo son alcanzables dentro de `vm-backend`, nunca desde el exterior.
- **Identidad de sistema para conciliación**: `ms-transacciones` genera un JWT
  propio de corta duración (`SystemTokenProvider`, *subject*
  `system:ms-transacciones`) para que el job de conciliación pueda llamar a
  `ms-cuentas` sin depender del JWT original del usuario (que ya pudo haber
  expirado). El endpoint `POST /transactions/reconciliation/run` en sí mismo
  todavía acepta cualquier JWT válido como disparador manual — pendiente de
  restringirlo a una identidad de sistema separada, no un rol admin (ver
  [ADR-0007](../adr/0007-recuperacion-operaciones-ambiguas-conciliacion.md)).
- **Servicios pendientes**: `ms-notificaciones` y `ms-auditoria` no están
  creados todavía; no aparecen en el diagrama porque no existen en el código.
