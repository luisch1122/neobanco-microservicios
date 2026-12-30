import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

const PUBLIC_ENDPOINTS = ['/auth/register', '/auth/login'];

/**
 * Si cualquier llamada (salvo login/register) responde 401, el token ya no
 * es válido (expiró, fue manipulado, etc.): se cierra la sesión local y se
 * redirige a /login, en vez de dejar que cada componente lo maneje.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const isPublicEndpoint = PUBLIC_ENDPOINTS.some((endpoint) => req.url.includes(endpoint));

  return next(req).pipe(
    catchError((error) => {
      if (error.status === 401 && !isPublicEndpoint) {
        authService.logout();
        router.navigate(['/login']);
      }
      return throwError(() => error);
    }),
  );
};
