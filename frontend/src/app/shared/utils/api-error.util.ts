import { HttpErrorResponse } from '@angular/common/http';

/**
 * Los 3 microservicios no comparten un único formato de error:
 * - ms-auth-users: { message, error } en 401, o un mapa { campo: mensaje } en 400,
 *   o { error } / { Error } en los endpoints de perfil.
 * - ms-cuentas / ms-transacciones: formato por defecto de Spring Boot
 *   { timestamp, status, error, path } para 401/403/404/409, o un mapa
 *   { campo: mensaje } en 400 (Bean Validation).
 * Esta función intenta extraer siempre un mensaje legible para mostrar en UI.
 */
export function extractErrorMessage(err: unknown, fallback = 'Ocurrió un error inesperado'): string {
  if (!(err instanceof HttpErrorResponse)) {
    return fallback;
  }

  const body = err.error;

  if (!body || typeof body !== 'object') {
    return typeof body === 'string' && body.trim() ? body : fallback;
  }

  // ms-auth-users: /auth/login (401) y la validación de JWT.
  if (typeof body.message === 'string') {
    return body.message;
  }

  // ms-cuentas / ms-transacciones: formato por defecto de Spring Boot.
  if (typeof body.error === 'string' && !isFieldErrorsMap(body)) {
    return body.error;
  }

  // ms-auth-users: /auth/me (404) usa la clave "Error" con mayúscula.
  if (typeof body.Error === 'string') {
    return body.Error;
  }

  // Mapa de errores de validación: { campo: mensaje, ... } -> se unen en una lista.
  if (isFieldErrorsMap(body)) {
    return Object.values(body as Record<string, string>).join(' ');
  }

  return fallback;
}

function isFieldErrorsMap(body: Record<string, unknown>): boolean {
  const knownKeys = ['message', 'error', 'Error', 'timestamp', 'status', 'path'];
  const keys = Object.keys(body);
  return keys.length > 0 && keys.every((key) => !knownKeys.includes(key) && typeof body[key] === 'string');
}
