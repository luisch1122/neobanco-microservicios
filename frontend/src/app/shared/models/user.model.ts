// Modelos correspondientes a ms-auth-users/openapi.yaml

export interface UserRegisterRequest {
  nombre: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  email: string;
  message: string;
}

export type EstadoUsuario = 'ACTIVO' | 'INACTIVO' | 'BLOQUEADO';

export interface UserProfile {
  id: number;
  nombre: string;
  email: string;
  estado: EstadoUsuario;
  creadoEn: string;
}

export interface UserUpdateRequest {
  nombre: string;
  email: string;
}

export interface PasswordUpdateRequest {
  currentPassword: string;
  newPassword: string;
}

/** Formato de error de /auth/login y de la validación de JWT (401). */
export interface AuthErrorResponse {
  message: string;
  error: string;
}

/** Mapa de errores de validación de Bean Validation: campo -> mensaje. */
export type ValidationErrorResponse = Record<string, string>;

/** Formato de error de /auth/me y /auth/me/password (400/404). */
export interface GenericErrorResponse {
  error?: string;
  Error?: string;
}
