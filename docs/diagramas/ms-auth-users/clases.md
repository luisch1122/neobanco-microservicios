# ms-auth-users — Diagrama de clases

Entidad principal y componentes de seguridad del microservicio de
autenticación y gestión de usuarios.

```mermaid
classDiagram
    class Users {
        -Long id
        -String nombre
        -String email
        -String password
        -LocalDateTime creadoEn
        -String estado
        +prePersist()
    }

    class UsersRequest {
        <<DTO>>
        -String nombre
        -String email
    }

    class PasswordRequest {
        <<DTO>>
        -String passwordActual
        -String passwordNueva
    }

    class UsersRepository {
        <<interface>>
        +findByEmail(String) Optional~Users~
        +existsByEmail(String) boolean
    }

    class AuthService {
        <<interface>>
        +register(Users) Users
        +updatePassword(PasswordRequest, String) Optional~Users~
    }

    class UserService {
        <<interface>>
        +findByEmail(String) Optional~Users~
        +update(UsersRequest, String) Optional~Users~
    }

    class AuthController {
        +showAuthenticatedUser(Authentication) ResponseEntity
        +updateUsers(UsersRequest, Authentication) ResponseEntity
        +updatePassword(PasswordRequest, Authentication) ResponseEntity
        +create(Users, BindingResult) ResponseEntity
    }

    class JwtAuthenticationFilter {
        <<Spring Security Filter>>
        +attemptAuthentication(HttpServletRequest, HttpServletResponse) Authentication
        +successfulAuthentication(...)
        +unsuccessfulAuthentication(...)
    }

    class ExistsByEmail {
        <<annotation>>
    }

    AuthController --> AuthService : usa
    AuthController --> UserService : usa
    AuthService ..> UsersRepository : implementación usa
    UserService ..> UsersRepository : implementación usa
    JwtAuthenticationFilter --> UsersRepository : resuelve userId para el claim del JWT
    Users --> ExistsByEmail : validado por
    AuthController ..> UsersRequest : recibe
    AuthController ..> PasswordRequest : recibe
```

## Notas

- `Users.estado` es un `String` libre (valor por defecto `"ACTIVO"`), no un
  enum — no hay todavía un flujo que lo cambie explícitamente.
- No existe un rol/permiso en el modelo (`Users` no tiene campo de rol): todo
  usuario autenticado tiene el mismo nivel de acceso sobre sus propios datos.
- `JwtAuthenticationFilter` extiende `UsernamePasswordAuthenticationFilter` de
  Spring Security y es quien efectivamente emite el JWT en el login (no hay un
  método explícito `login()` en `AuthController`; ver el diagrama de secuencia
  para el detalle).
