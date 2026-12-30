# ms-auth-users — Diagramas de secuencia

## Registro de usuario

```mermaid
sequenceDiagram
    actor U as Usuario
    participant C as AuthController
    participant S as AuthService
    participant R as UsersRepository
    participant DB as Postgres

    U->>C: POST /auth/register (nombre, email, password)
    C->>C: valida @Valid (campos, @ExistsByEmail)
    alt validación falla
        C-->>U: 400 Bad Request (errores por campo)
    else validación OK
        C->>S: register(users)
        S->>S: hash de password (BCrypt)
        S->>R: save(users)
        R->>DB: INSERT usuarios
        DB-->>R: usuario creado
        R-->>S: Users
        S-->>C: Users
        C-->>U: 201 Created (datos del usuario, sin password)
    end
```

## Login (emisión de JWT)

```mermaid
sequenceDiagram
    actor U as Usuario
    participant F as JwtAuthenticationFilter
    participant AM as AuthenticationManager
    participant UDS as JpaUserDetailsService
    participant R as UsersRepository

    U->>F: POST /auth/login (email, password)
    F->>F: attemptAuthentication(): lee body, arma UsernamePasswordAuthenticationToken
    F->>AM: authenticate(token)
    AM->>UDS: loadUserByUsername(email)
    UDS->>R: findByEmail(email)
    R-->>UDS: Users
    UDS-->>AM: UserDetails (password hash)
    AM->>AM: compara password con BCrypt
    alt credenciales inválidas
        AM-->>F: AuthenticationException
        F->>F: unsuccessfulAuthentication()
        F-->>U: 401 Unauthorized
    else credenciales válidas
        AM-->>F: Authentication OK
        F->>R: findByEmail(email) (para obtener userId)
        R-->>F: Users
        F->>F: successfulAuthentication():<br/>genera JWT (subject=email, claim userId, exp 1h)
        F-->>U: 200 OK (header Authorization: Bearer ..., body con token/email)
    end
```

## Consulta y actualización del perfil autenticado

```mermaid
sequenceDiagram
    actor U as Usuario
    participant JF as JwtValidationFilter (common-security)
    participant C as AuthController
    participant S as UserService / AuthService
    participant R as UsersRepository

    U->>JF: GET/PUT /auth/me (Authorization: Bearer <jwt>)
    JF->>JF: valida firma y expiración del JWT
    alt JWT inválido o ausente
        JF-->>U: 401 Unauthorized
    else JWT válido
        JF->>C: forward (Authentication con email como principal)
        C->>S: findByEmail / update(...) / updatePassword(...)
        S->>R: findByEmail(email)
        R-->>S: Users
        S-->>C: Optional~Users~
        alt usuario no encontrado
            C-->>U: 404 Not Found
        else OK
            C-->>U: 200 OK (datos actualizados, sin password)
        end
    end
```
