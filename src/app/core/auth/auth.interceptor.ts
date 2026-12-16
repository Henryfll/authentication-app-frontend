import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { problemCode } from '../api/problem';
import { AppConfigService } from '../config/app-config';
import { AuthService } from './auth.service';

/** Marca una petición ya repetida tras renovar el token: solo se reintenta una vez. */
const RETRIED = new HttpContextToken<boolean>(() => false);

const PUBLIC_AUTH_PATHS = ['/api/v1/auth/login', '/api/v1/auth/refresh'];

/**
 * - Adjunta `Authorization` solo a la API, nunca a terceros (AUTH-11).
 * - Envía credenciales para la cookie del refresh token (ENV-01).
 * - Ante `401 INVALID_TOKEN` o `403 INSUFFICIENT_PERMISSIONS`, renueva una vez y repite (AUTH-05, AUTZ-03).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const base = inject(AppConfigService).config.apiBaseUrl;
  const auth = inject(AuthService);

  if (!req.url.startsWith(`${base}/api/`)) return next(req);

  const path = req.url.slice(base.length);
  const withCredentials = req.clone({ withCredentials: true });
  if (PUBLIC_AUTH_PATHS.includes(path)) return next(withCredentials);

  const withToken = (request: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> =>
    token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

  return next(withToken(withCredentials, auth.accessToken())).pipe(
    catchError((error: unknown) => {
      const retryable =
        error instanceof HttpErrorResponse &&
        !req.context.get(RETRIED) &&
        ((error.status === 401 && problemCode(error) === 'INVALID_TOKEN') ||
          (error.status === 403 && problemCode(error) === 'INSUFFICIENT_PERMISSIONS'));
      if (!retryable) return throwError(() => error);

      return from(auth.refresh()).pipe(
        switchMap(() => {
          const token = auth.accessToken();
          if (!token) return throwError(() => error);
          const retried = withCredentials.clone({ context: withCredentials.context.set(RETRIED, true) });
          return next(withToken(retried, token));
        }),
      );
    }),
  );
};
